import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 2 * 1024 * 1024, SIDE = 1440;

/** Web only: shrink big photos to 1440 px JPEG so uploads stay small. */
async function shrink(uri: string, type: string): Promise<{ body: ArrayBuffer; type: string }> {
  const raw = await (await fetch(uri)).arrayBuffer();
  const g = globalThis as unknown as { document?: Document; createImageBitmap?: (b: Blob) => Promise<ImageBitmap> };
  if (!g.document || !g.createImageBitmap) return { body: raw, type };
  try {
    const bmp = await g.createImageBitmap(new Blob([raw], { type }));
    const k = Math.min(1, SIDE / Math.max(bmp.width, bmp.height));
    const cv = g.document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext('2d')?.drawImage(bmp, 0, 0, cv.width, cv.height);
    const blob: Blob | null = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.82));
    return blob ? { body: await blob.arrayBuffer(), type: 'image/jpeg' } : { body: raw, type };
  } catch { return { body: raw, type }; }
}

/** Pick one image and upload it to public-media/<your id>/… (the database only allows your own folder). */
export async function pickImage(uid: string, aspect?: [number, number]): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: !!aspect, aspect, quality: 0.7 });
  if (res.canceled) return null;
  const a = res.assets[0];
  const t = a.mimeType ?? 'image/jpeg';
  if (!TYPES.includes(t)) throw new Error('Please choose a JPG, PNG or WebP image.');
  const { body, type } = await shrink(a.uri, t);
  if (body.byteLength > MAX) throw new Error('Images must be 2 MB or smaller.');
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${type.split('/')[1].replace('jpeg', 'jpg')}`;
  const { error } = await supabase.storage.from('public-media').upload(path, body, { contentType: type });
  if (error) throw error;
  return path;
}

/** Delete every file you uploaded (both buckets, all sub-folders) before the account is deleted.
 *  Deleting database rows alone can leave the stored file behind, so this uses the Storage API. Best effort: it never throws. */
export async function removeMyFiles(uid: string): Promise<number> {
  let removed = 0;
  async function walk(bucket: string, folder: string, depth: number) {
    const { data } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
    if (!data?.length) return;
    const files = data.filter((x) => x.id).map((x) => `${folder}/${x.name}`);
    if (files.length) { const { error } = await supabase.storage.from(bucket).remove(files); if (!error) removed += files.length; }
    if (depth < 3) for (const d of data.filter((x) => !x.id)) await walk(bucket, `${folder}/${d.name}`, depth + 1);
  }
  for (const bucket of ['public-media', 'private-docs', 'motion-media', 'chat-files']) { try { await walk(bucket, uid, 0); } catch { /* keep going */ } }
  return removed;
}

/** Pick one short video (up to 45 s, 40 MB), check it, and upload it to motion-media/<your id>/… Returns the path and length. */
export async function pickVideo(uid: string): Promise<{ path: string; seconds: number } | null> {
  const { videoProblem, MAX_VIDEO_SECONDS } = await import('./feed');
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], allowsEditing: false, videoMaxDuration: MAX_VIDEO_SECONDS, quality: 1 });
  if (res.canceled) return null;
  const a = res.assets[0];
  const seconds = a.duration != null ? a.duration / 1000 : null;       // the picker reports milliseconds
  const mime = a.mimeType ?? (a.uri.endsWith('.webm') ? 'video/webm' : a.uri.endsWith('.mov') ? 'video/quicktime' : 'video/mp4');
  const bad = videoProblem({ mime, bytes: a.fileSize, seconds });
  if (bad) throw new Error(bad);
  const blob = await (await fetch(a.uri)).blob();
  const bad2 = videoProblem({ mime, bytes: blob.size, seconds });     // the real size, in case the picker did not know it
  if (bad2) throw new Error(bad2);
  const ext = mime === 'video/webm' ? 'webm' : mime === 'video/quicktime' ? 'mov' : 'mp4';
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('motion-media').upload(path, blob, { contentType: mime });
  if (error) throw error;
  return { path, seconds: Math.max(1, Math.min(60, Math.round(seconds ?? 1))) };
}
