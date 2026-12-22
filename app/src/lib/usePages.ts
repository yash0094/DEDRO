import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { reportError } from './errors';
import { errorText } from './supabase';

/**
 * A long list, loaded page by page ("Show more"). `fn(from, to)` fetches rows from..to (both included), newest or best first.
 * Coming back to the screen refreshes as many rows as were already open, so nobody loses their place.
 */
export function usePages<T extends { id: string }>(fn: (from: number, to: number) => Promise<T[]>, deps: unknown[], size = 40) {
  const [list, setList] = useState<T[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState(false);
  const run = useRef(0), have = useRef(0), key = useRef('');
  const load = useCallback(async (more: boolean) => {
    const k = JSON.stringify(deps); if (k !== key.current) { key.current = k; have.current = 0; more = false; }
    const n = ++run.current, from = more ? have.current : 0, to = more ? from + size - 1 : Math.max(size, have.current) - 1;
    setBusy(true);
    try {
      const got = await fn(from, to); if (n !== run.current) return;
      setEnd(got.length < to - from + 1); setErr(null);
      setList((old) => { const base = more ? old ?? [] : []; const seen = new Set(base.map((x) => x.id)); const next = [...base, ...got.filter((x) => !seen.has(x.id))]; have.current = from + got.length; return next; });
    } catch (e) { reportError('api', e); if (n === run.current) setErr(errorText(e)); }
    finally { if (n === run.current) setBusy(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useFocusEffect(useCallback(() => { load(false); }, [load]));
  return { list, err, busy, end, more: () => load(true), reload: () => load(false) };
}
/** Letters that mean something to the search engine are taken out of what people type. */
export const plain = (s: string) => s.trim().replace(/[%_,()*\\"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
/** The text a person typed, half a second after they stopped typing. */
export function useSettled(v: string, ms = 400) {
  const [s, setS] = useState(v);
  useEffect(() => { const t = setTimeout(() => setS(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return s;
}
