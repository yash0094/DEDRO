import { useState } from 'react';
import { Text } from 'react-native';
import { useUpdate20 } from '../lib/ready';
import { errorText, supabase } from '../lib/supabase';
import { c } from '../theme';
import { Pills, Sheet } from './kit';
import { Button, ErrorText, Field, Notice } from './ui';

const CATS = ['Private company', 'Equity', 'Mutual fund', 'Bonds', 'Commodity', 'Other'] as const;
/** Record an investment made directly with a company or elsewhere. A record only: DEDRO moves no money. */
export function InvestmentForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: '', category: 'Private company' as string, sector: '', stage: '', amount: '', invested_on: new Date().toISOString().slice(0, 10), risk: 'medium', notes: '' });
  const ready20 = useUpdate20() === true;
  const [region, setRegion] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  async function save() {
    const amount = Number(f.amount.replace(/[^0-9.]/g, ''));
    if (f.name.trim().length < 2 || !amount || !/^\d{4}-\d{2}-\d{2}$/.test(f.invested_on)) return setErr('Fill in a name, an amount and a date like 2026-06-30.');
    setBusy(true); setErr(null);
    const { error } = await supabase.from('investments').insert({ ...f, name: f.name.trim(), amount, ...(ready20 && region.trim() ? { region: region.trim() } : {}) });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setF({ ...f, name: '', amount: '', notes: '' }); setRegion(''); onSaved(); onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title="New investment" subtitle="A record of money you invested. DEDRO moves no money.">
      <Field label="Name" value={f.name} onChangeText={set('name')} placeholder="e.g. Orbit Mobility seed round" maxLength={80} />
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Category</Text>
      <Pills value={f.category} onChange={set('category')} options={CATS.map((x) => [x, x])} />
      <Field label="Amount invested (₹)" value={f.amount} onChangeText={set('amount')} keyboardType="decimal-pad" />
      <Field label="Date invested" value={f.invested_on} onChangeText={set('invested_on')} placeholder="YYYY-MM-DD" />
      <Field label="Sector (optional)" value={f.sector} onChangeText={set('sector')} maxLength={40} placeholder="e.g. Fintech" />
      <Field label="Stage (optional)" value={f.stage} onChangeText={set('stage')} maxLength={30} placeholder="e.g. Seed" />
      {ready20 ? <Field label="Where it is (optional)" value={region} onChangeText={setRegion} maxLength={60} placeholder="e.g. Karnataka" /> : null}
      <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Risk</Text>
      <Pills value={f.risk} onChange={set('risk')} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]} />
      <Field label="Notes (optional)" value={f.notes} onChangeText={set('notes')} multiline maxLength={1000} />
      <ErrorText text={err} />
      <Button title="Save investment" busy={busy} onPress={save} />
      <Notice text="Nothing here is investment advice." />
    </Sheet>
  );
}
