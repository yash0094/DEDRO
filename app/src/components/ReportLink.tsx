import { useState } from 'react';
import { Text } from 'react-native';
import { useAuth } from '../lib/auth';
import { errorText, supabase } from '../lib/supabase';
import { c, sp } from '../theme';
import { Sheet } from './kit';
import { Button, ErrorText, Field } from './ui';

/** "Report" for a person, company, listing or comment. It goes to DEDRO's helpers; the person who is reported is not told who did it. */
export function ReportLink({ type, id, what, label = 'Report' }: { type: 'profile' | 'company' | 'listing' | 'comment'; id: string; what: string; label?: string }) {
  const { isGuest } = useAuth();
  const [open, setOpen] = useState(false); const [why, setWhy] = useState(''); const [err, setErr] = useState<string | null>(null); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  if (isGuest) return null;
  return (
    <>
      <Text accessibilityRole="button" accessibilityLabel={sent ? 'Reported' : `Report ${what}`} onPress={() => { if (!sent) { setErr(null); setOpen(true); } }} style={{ color: c.faint, fontSize: 12.5, fontWeight: '600', paddingVertical: sp.sm }}>{sent ? 'Reported. Thank you.' : label}</Text>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Report ${what}?`} subtitle="DEDRO's team reads it. They are not told who reported.">
        <Field label="What is wrong?" value={why} onChangeText={setWhy} multiline maxLength={500} placeholder="Spam, false claims, pretending to be someone, abuse, …" />
        <ErrorText text={err} />
        <Button title="Send report" busy={busy} disabled={why.trim().length < 3} onPress={async () => { setBusy(true); const res = await supabase.from('reports').insert({ target_type: type, target_id: id, reason: why.trim() }); setBusy(false); if (res.error) return setErr(errorText(res.error)); setSent(true); setOpen(false); }} />
      </Sheet>
    </>
  );
}
