import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE = 5 * 1024 * 1024;
const MAX_PDF = 10 * 1024 * 1024;

/** Pick one image and upload it to public-media/<userId>/… Returns the storage path, or null if cancelled. */
export async function pickAndUploadImage(userId: string, aspect: [number, number] = [4, 5]): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsEditing: true, aspect, quality: 0.8,
  });
  if (res.canceled) return null;
  const a = res.assets[0];
  const type = a.mimeType ?? 'image/jpeg';
  if (!IMAGE_TYPES.includes(type)) throw new Error('Please choose a JPG, PNG or WebP image.');
  const body = await (await fetch(a.uri)).arrayBuffer();
  if (body.byteLength > MAX_IMAGE) throw new Error('Images must be 5 MB or smaller.');
  const ext = type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from('public-media').upload(path, body, { contentType: type });
  if (error) throw error;
  return path;
}

/** Pick one PDF (resume or pitch deck) and upload it privately. */
export async function pickAndUploadPdf(userId: string): Promise<{ path: string; name: string } | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  if (res.canceled) return null;
  const a = res.assets[0];
  if (a.mimeType && a.mimeType !== 'application/pdf') throw new Error('Please choose a PDF.');
  const body = await (await fetch(a.uri)).arrayBuffer();
  if (body.byteLength > MAX_PDF) throw new Error('PDFs must be 10 MB or smaller.');
  const path = `${userId}/${Date.now()}.pdf`;
  const { error } = await supabase.storage.from('private-docs').upload(path, body, { contentType: 'application/pdf' });
  if (error) throw error;
  return { path, name: a.name };
}
