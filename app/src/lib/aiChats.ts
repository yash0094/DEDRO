import AsyncStorage from '@react-native-async-storage/async-storage';

// Saved AI conversations. Kept only on this device, separately for each signed-in account, newest first, at most 30.
export type ChatMsg = { role: 'user' | 'assistant'; content: string };
export type SavedChat = { id: string; title: string; ws: string; msgs: ChatMsg[]; at: number };
const key = (uid: string) => `dedro.aiChats.${uid}`;
const MAX = 30;

export async function listChats(uid: string): Promise<SavedChat[]> {
  if (!uid) return [];
  try { const raw = await AsyncStorage.getItem(key(uid)); return raw ? (JSON.parse(raw) as SavedChat[]) : []; } catch { return []; }
}
export async function saveChat(uid: string, chat: SavedChat) {
  if (!uid) return;
  const all = (await listChats(uid)).filter((x) => x.id !== chat.id);
  try { await AsyncStorage.setItem(key(uid), JSON.stringify([chat, ...all].slice(0, MAX))); } catch { /* storage full: skip */ }
}
export async function deleteChat(uid: string, id: string) {
  const all = (await listChats(uid)).filter((x) => x.id !== id);
  try { await AsyncStorage.setItem(key(uid), JSON.stringify(all)); } catch { /* ignore */ }
}
