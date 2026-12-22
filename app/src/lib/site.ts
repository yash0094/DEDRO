import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { site, supabase } from './supabase';

/** Is DEDRO being worked on right now? Asked when the app opens, when you come back to it, and every 5 minutes. Null = everything works. */
export function useMaintenance(): string | null {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let on = true, known = true, last = 0;
    const ask = async () => {
      if (!known || Date.now() - last < 30000) return; last = Date.now();
      try { const { data, error } = await supabase.rpc('site_status'); if (!on) return; if (error) { if (/PGRST202|schema cache/i.test(`${error.code} ${error.message}`)) known = false; return; } site.working = !!data?.maintenance; setNote(data?.maintenance ? String(data.note ?? '') : null); } catch { /* offline: say nothing */ }
    };
    ask(); const t = setInterval(ask, 300000), sub = AppState.addEventListener('change', (s) => { if (s === 'active') ask(); });
    return () => { on = false; clearInterval(t); sub.remove(); };
  }, []);
  return note;
}
