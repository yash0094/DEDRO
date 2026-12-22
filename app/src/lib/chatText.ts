// The parts of chats that are plain rules and words, with no app or server parts, so they can be tested on their own.

export const REACTIONS = ['👍', '❤️', '😂', '🎉', '🙏', '👀'] as const;
export type FileKind = 'image' | 'file' | 'voice' | 'video';
export type ChatMsg = {
  id: string; sender_id: string; body: string; created_at: string; recipient_id?: string; read_at?: string | null; kind?: 'text' | 'poll' | 'system';
  reply_to?: string | null; file_path?: string | null; file_kind?: FileKind | null; file_name?: string | null; file_size?: number | null; file_seconds?: number | null;
};
export type Reaction = { id: number; user_id: string; emoji: string; dm_id?: string | null; group_message_id?: string | null };
export type Outgoing = { body: ArrayBuffer | Blob; type: string; name: string; size: number; kind: FileKind; seconds?: number };

export const MAX_FILE = 15 * 1024 * 1024;
export const VOICE_SECONDS = 60, VIDEO_SECONDS = 30;
export const FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf', 'text/plain', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/aac', 'video/mp4', 'video/webm', 'video/quicktime'];
export const kindOf = (mime: string): FileKind => (mime.startsWith('image/') ? 'image' : mime.startsWith('audio/') ? 'voice' : mime.startsWith('video/') ? 'video' : 'file');
export const sizeText = (n?: number | null) => (!n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const clock = (s?: number | null) => (s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
/** What a message says in a list or a quote. */
export const preview = (m: Pick<ChatMsg, 'body' | 'file_kind' | 'kind'>) =>
  m.kind === 'poll' ? `Poll: ${m.body}` : m.body?.trim() ? m.body : m.file_kind === 'voice' ? 'Voice message' : m.file_kind === 'video' ? 'Video' : m.file_kind === 'image' ? 'Photo' : m.file_kind ? 'File' : '';
/** A problem with a file before it is sent, in plain words, or null. */
export function fileProblem(type: string, size: number): string | null {
  if (!FILE_TYPES.includes(type)) return 'This kind of file cannot be sent. Photos, PDF, Word, Excel, PowerPoint, text, audio and video work.';
  if (size > MAX_FILE) return 'Files can be up to 15 MB.';
  return null;
}
/** Reactions grouped for one message: [emoji, how many, did I react]. */
export function tally(list: Reaction[], uid: string): [string, number, boolean][] {
  const m = new Map<string, [number, boolean]>();
  for (const r of list) { const x = m.get(r.emoji) ?? [0, false]; m.set(r.emoji, [x[0] + 1, x[1] || r.user_id === uid]); }
  return REACTIONS.filter((e) => m.has(e)).map((e) => [e, m.get(e)![0], m.get(e)![1]]);
}
