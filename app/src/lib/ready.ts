import { useEffect, useState } from 'react';
import { isMissing } from './missing';
import { supabase } from './supabase';

/**
 * Has the investor workspace update (migration 0010) been run? Checked once per visit by reading one row of a table that update creates.
 * Only a "table not found" answer means no. Any other error (network, permissions) counts as "unknown", which behaves as yes so real errors show.
 */
let known: boolean | null = null;
let asking: Promise<boolean> | null = null;

export function workspaceReady(): Promise<boolean> {
  if (known !== null) return Promise.resolve(known);
  asking ??= Promise.resolve(supabase.from('research_notes').select('id').limit(1)).then(({ error }) => {
    if (isMissing(error)) { known = false; return false; }
    if (!error) known = true;
    return true;
  }, () => true).finally(() => { asking = null; });
  return asking;
}

/** null while checking, then true or false. */
export function useWorkspaceReady(): boolean | null {
  const [v, setV] = useState<boolean | null>(known);
  useEffect(() => { let on = true; workspaceReady().then((x) => on && setV(x)); return () => { on = false; }; }, []);
  return v;
}

/** Has update 20 (the investor deal room, regions and sale cost) been run? Only "table not found" means no. */
let known20: boolean | null = null;
export function useUpdate20(): boolean | null {
  const [v, setV] = useState<boolean | null>(known20);
  useEffect(() => {
    let on = true;
    if (known20 === null) Promise.resolve(supabase.from('deal_records').select('id').limit(1)).then(({ error }) => {
      const ok = !isMissing(error);
      if (!error || !ok) known20 = ok;
      if (on) setV(ok);
    }, () => on && setV(true));
    return () => { on = false; };
  }, []);
  return v;
}

/** Has update 19 (the Founder operations tables) been run? Only "table not found" means no. */
let known19: boolean | null = null;
export function useUpdate19(): boolean | null {
  const [v, setV] = useState<boolean | null>(known19);
  useEffect(() => {
    let on = true;
    if (known19 === null) Promise.resolve(supabase.from('departments').select('id').limit(1)).then(({ error }) => {
      const ok = !isMissing(error);
      if (!error || !ok) known19 = ok;
      if (on) setV(ok);
    }, () => on && setV(true));
    return () => { on = false; };
  }, []);
  return v;
}
export const NEEDS_FOUNDER_UPDATE = 'This tool needs the latest database update (step 17). Until it is run, the rest of DEDRO works as before.';
