import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

const today = () => new Date().toISOString().slice(0, 10);
const validDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(d).getTime()) && d <= today();

/**
 * Two modes:
 *  - no ?investment → record an investment you made directly with a company
 *  - ?investment=ID → add a value update for it (moves the portfolio graph)
 */
export default function RecordInvestment() {
  const uid = useUserId();
  const { investment } = useLocalSearchParams<{ investment?: string }>();
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [companyId, setCompanyId] = useState('');
  const [v, setV] = useState({ amount: '', date: today(), method: '', reference: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof v) => (t: string) => setV({ ...v, [k]: t });

  useEffect(() => {
    if (!investment) supabase.from('companies').select('id,name').eq('status', 'approved').order('name').then(({ data }) => setCompanies(data ?? []));
  }, [investment]);

  async function save() {
    const amount = Number(v.amount.replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount < 0 || (!investment && amount === 0)) return setErr('Enter a valid amount in ₹.');
    if (!validDate(v.date)) return setErr('Use a date in YYYY-MM-DD format, not in the future.');
    setBusy(true); setErr(null);
    const { error } = investment
      ? await supabase.from('investment_valuations').upsert({ investment_id: investment, valued_on: v.date, value: amount }, { onConflict: 'investment_id,valued_on' })
      : await supabase.from('investments').insert({
          user_id: uid, company_id: companyId, amount_invested: amount, invested_on: v.date,
          payment_method: v.method, payment_reference: v.reference, notes: v.notes,
        });
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.back();
  }

  return (
    <Screen header={<Header variant="inner" title={investment ? 'Value update' : 'Record an investment'} />} withNav={false}>
      <Card><Text style={{ color: c.muted, lineHeight: 18.5 }}>
        {investment ? 'Enter what this holding is worth now (for example from the company\'s latest statement).'
          : 'Payments happen directly between you and the company. Record the details here so your portfolio shows them.'}
      </Text></Card>
      {!investment && <>
        <Text style={{ color: c.muted }}>Company</Text>
        {companies.map((co) => <Chip key={co.id} label={co.name} active={companyId === co.id} onPress={() => setCompanyId(co.id)} />)}
      </>}
      <Field label={investment ? 'Current value (₹)' : 'Amount invested (₹)'} value={v.amount} onChangeText={set('amount')} keyboardType="numeric" />
      <Field label={investment ? 'Valued on (YYYY-MM-DD)' : 'Invested on (YYYY-MM-DD)'} value={v.date} onChangeText={set('date')} keyboardType="numbers-and-punctuation" />
      {!investment && <>
        <Field label="Payment method" value={v.method} onChangeText={set('method')} placeholder="e.g. Bank transfer, UPI" />
        <Field label="Payment reference / receipt no." value={v.reference} onChangeText={set('reference')} />
        <Field label="Notes" value={v.notes} onChangeText={set('notes')} multiline />
      </>}
      <ErrorText text={err} />
      <Button title="Save" onPress={save} busy={busy} disabled={!v.amount || (!investment && !companyId)} />
    </Screen>
  );
}
