import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { reportError } from './errors';
import { errorText } from './supabase';

/** Loads data when the screen opens or comes back into view. `reload()` runs it again. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    const n = ++run.current;
    try { const d = await fn(); if (n === run.current) { setData(d); setErr(null); } }
    catch (e) { reportError('api', e); if (n === run.current) setErr(errorText(e)); }
  }, deps);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return { data, err, reload: load, setData };
}

/** Throws the error from a Supabase reply so useLoad can show it; returns the rows. */
export function rows<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error;
  return (res.data ?? ([] as unknown)) as T;
}
