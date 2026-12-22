import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';

/** The last 30 people, companies, rounds and roles you opened. Kept on this device only, per account; DEDRO's servers never see it. */
export type Seen = { kind: 'person' | 'company' | 'campaign' | 'job'; id: string; title: string; at: number };
const key = (uid: string) => `dedro.recent.${uid}`;
export async function recent(uid: string): Promise<Seen[]> { try { const v = await AsyncStorage.getItem(key(uid)); return v ? (JSON.parse(v) as Seen[]) : []; } catch { return []; } }
export async function clearRecent(uid: string) { try { await AsyncStorage.removeItem(key(uid)); } catch { /* nothing stored */ } }
/** Put this in a page: it notes the visit once the title is known. */
export function useSeen(uid: string, kind: Seen['kind'], id?: string, title?: string | null) {
  useEffect(() => {
    if (!uid || !id || !title) return;
    recent(uid).then((l) => AsyncStorage.setItem(key(uid), JSON.stringify([{ kind, id, title, at: Date.now() }, ...l.filter((x) => x.id !== id)].slice(0, 30)))).catch(() => {});
  }, [uid, kind, id, title]);
}
