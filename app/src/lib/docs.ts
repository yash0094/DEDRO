import * as DocumentPicker from 'expo-document-picker';
import { safeName } from './parse';
import { supabase } from './supabase';

export const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'];
export const DOC_MAX = 10 * 1024 * 1024;

export type Picked = { path: string; size: number; name: string };

/** Pick one file and upload it to the private bucket under <your id>/… (the database allows only your own folder). */
export async function pickAndUpload(uid: string): Promise<Picked | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: DOC_TYPES, copyToCacheDirectory: true, multiple: false });
  if (res.canceled) return null;
  const a = res.assets[0];
  const type = a.mimeType ?? '';
  if (!DOC_TYPES.includes(type)) throw new Error('Choose a PDF, Word, Excel, PowerPoint, text or image file.');
  const body = await (await fetch(a.uri)).arrayBuffer();
  if (body.byteLength === 0) throw new Error('That file is empty.');
  if (body.byteLength > DOC_MAX) throw new Error('Files must be 10 MB or smaller.');
  const path = `${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName(a.name)}`;
  const { error } = await supabase.storage.from('private-docs').upload(path, body, { contentType: type });
  if (error) throw error;
  return { path, size: body.byteLength, name: a.name };
}

/** A link that works for 60 seconds, so the file is never public. */
export async function openDoc(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('private-docs').createSignedUrl(path, 60);
  if (error || !data) throw error ?? new Error('Could not open the file.');
  return data.signedUrl;
}
