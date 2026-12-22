import * as DocumentPicker from 'expo-document-picker';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Chats (database update 0016): files, voice and video messages, reactions. Files go to the private "chat-files" folder of the sender;
// only people who can read the message can open them, through a link that works for one hour.

export * from './chatText';
import { fileProblem, kindOf, FILE_TYPES, VIDEO_SECONDS, VOICE_SECONDS, type Outgoing } from './chatText';

const safe = (s: string) => s.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/-+/g, '-').slice(-60) || 'file';

/** Choose a file or photo from the device. Null when the person cancels. Throws a plain sentence when the file cannot be sent. */
export async function pickChatFile(): Promise<Outgoing | null> {
  const res = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: FILE_TYPES });
  if (res.canceled || !res.assets?.length) return null;
  const a = res.assets[0], type = (a.mimeType ?? '').split(';')[0], size = a.size ?? 0;
  const bad = fileProblem(type, size); if (bad) throw new Error(bad);
  const body = a.file ?? (await (await fetch(a.uri)).arrayBuffer());
  return { body, type, name: a.name ?? 'file', size: size || (body as ArrayBuffer).byteLength || (body as Blob).size, kind: kindOf(type) };
}

/** Upload into chat-files/<your id>/chat/… and return the path the message stores. */
export async function uploadChatFile(uid: string, f: Outgoing): Promise<string> {
  const ext = f.name.includes('.') ? '' : `.${f.type.split('/')[1]?.replace('jpeg', 'jpg').replace('quicktime', 'mov') ?? 'bin'}`;
  const path = `${uid}/chat/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe(f.name)}${ext}`;
  const { error } = await supabase.storage.from('chat-files').upload(path, f.body, { contentType: f.type, upsert: false });
  if (error) throw error;
  return path;
}

const urls = new Map<string, { url: string; until: number }>();
/** A link to open one file for the next hour (kept for 50 minutes, so nothing is asked twice). */
export async function fileUrl(path: string): Promise<string> {
  const had = urls.get(path); if (had && had.until > Date.now()) return had.url;
  const { data, error } = await supabase.storage.from('chat-files').createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) throw error ?? new Error('not_found');
  urls.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

/** Recording works in browsers that can record (most). The phone app records once it is built with microphone access. */
export function canRecord(): boolean {
  const g = globalThis as unknown as { navigator?: { mediaDevices?: { getUserMedia?: unknown } }; MediaRecorder?: unknown };
  return Platform.OS === 'web' && !!g.navigator?.mediaDevices?.getUserMedia && typeof g.MediaRecorder === 'function';
}
export type Recording = { stream: MediaStream; stop: () => Promise<Outgoing>; cancel: () => void; started: number };
/** Start recording your voice (up to 60 s) or a short video (up to 30 s). It stops by itself at the limit. */
export async function startRecording(kind: 'voice' | 'video', onAutoStop: () => void): Promise<Recording> {
  const g = globalThis as unknown as { navigator: Navigator; MediaRecorder: typeof MediaRecorder };
  const stream = await g.navigator.mediaDevices.getUserMedia(kind === 'video' ? { audio: true, video: { width: 480, height: 480, facingMode: 'user' } } : { audio: true });
  const want = kind === 'video' ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
  const mime = want.find((t) => g.MediaRecorder.isTypeSupported?.(t)) ?? '';
  const rec = new g.MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), ...(kind === 'video' ? { videoBitsPerSecond: 900_000 } : { audioBitsPerSecond: 48_000 }) });
  const parts: Blob[] = []; rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const started = Date.now(), end = () => stream.getTracks().forEach((t) => t.stop());
  const limit = setTimeout(() => { if (rec.state === 'recording') onAutoStop(); }, (kind === 'video' ? VIDEO_SECONDS : VOICE_SECONDS) * 1000);
  rec.start(500);
  return {
    stream, started,
    stop: () => new Promise<Outgoing>((resolve, reject) => {
      clearTimeout(limit);
      rec.onstop = () => {
        end(); const type = (rec.mimeType || mime || (kind === 'video' ? 'video/webm' : 'audio/webm')).split(';')[0];
        const blob = new Blob(parts, { type }), seconds = Math.min(kind === 'video' ? VIDEO_SECONDS : VOICE_SECONDS, Math.round((Date.now() - started) / 1000));
        if (seconds < 1 || !blob.size) return reject(new Error('That was too short. Hold on a little longer.'));
        const bad = fileProblem(type, blob.size); if (bad) return reject(new Error(bad));
        resolve({ body: blob, type, name: `${kind}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${type.split('/')[1]}`, size: blob.size, kind: kind === 'video' ? 'video' : 'voice', seconds });
      };
      try { rec.stop(); } catch (e) { end(); reject(e); }
    }),
    cancel: () => { clearTimeout(limit); try { rec.onstop = null; rec.stop(); } catch { /* already stopped */ } end(); },
  };
}

