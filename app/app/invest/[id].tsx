import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, ErrorText, Field, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

/** "Invest & Earn": like a public IPO enquiry. No money moves through DEDRO. */
export default function Invest() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const [co, setCo] = useState<{ name: string; share_value_info: string; contact_email: string; contact_phone: string } | null>(null);
  const [v, setV] = useState({ full_name: '', email: '', phone: '', amount: '', message: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('companies').select('name,share_value_info,contact_email,contact_phone').eq('id', id).single().then(({ data }) => setCo(data));
  }, [id]);

  async function send() {
    const amount = v.amount ? Number(v.amount.replace(/,/g, '')) : null;
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return setErr('Enter a valid amount.');
    setBusy(true); setErr(null);
    const { error } = await supabase.from('investment_interests').insert({
      user_id: uid, company_id: id, full_name: v.full_name.trim(), email: v.email.trim(), phone: v.phone.trim(),
      intended_amount: amount, message: v.message.trim(),
    });
    setBusy(false);
    if (error) setErr(errorText(error)); else setSent(true);
  }

  return (
    <Screen header={<Header variant="inner" title="Invest & Earn" />} withNav={false}>
      <Card style={{ borderColor: c.amethyst }}>
        <Text style={{ color: c.ink, fontWeight: '700' }}>DEDRO never takes payments.</Text>
        <Text style={{ color: c.muted, lineHeight: 18.5 }}>Send your details to {co?.name ?? 'the company'}. They contact you and handle the investment directly. Afterwards, record what you invested under Portfolio so DEDRO can track it.</Text>
      </Card>
      {co?.share_value_info ? <Card><Text style={{ color: c.muted, fontSize: 11 }}>Company's statement on share value and returns</Text><Text style={{ color: c.ink }}>{co.share_value_info}</Text></Card> : null}
      {sent ? (
        <Card><Text style={{ color: c.gain, fontWeight: '600' }}>Sent. {co?.name} has been notified.</Text>
          <Text style={{ color: c.muted }}>Company contact: {[co?.contact_email, co?.contact_phone].filter(Boolean).join(' · ') || 'shared once they respond'}</Text></Card>
      ) : (
        <>
          <Field label="Full name" value={v.full_name} onChangeText={(t) => setV({ ...v, full_name: t })} autoComplete="name" />
          <Field label="Email" value={v.email} onChangeText={(t) => setV({ ...v, email: t })} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Phone" value={v.phone} onChangeText={(t) => setV({ ...v, phone: t })} keyboardType="phone-pad" />
          <Field label="Amount you're considering (₹, optional)" value={v.amount} onChangeText={(t) => setV({ ...v, amount: t })} keyboardType="numeric" />
          <Field label="Message" value={v.message} onChangeText={(t) => setV({ ...v, message: t })} multiline />
          <ErrorText text={err} />
          <Button title="Send to company" onPress={send} busy={busy} disabled={v.full_name.length < 2 || !v.email.includes('@')} />
          <Text style={{ color: c.muted, fontSize: 11 }}>Investing carries risk. This is not investment advice.</Text>
        </>
      )}
    </Screen>
  );
}
