import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, ErrorText, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

const RULES = [
  'Be respectful. No harassment, hate or threats.',
  'No spam, scams or fake offers. Never ask people to send you money.',
  'Share real ideas. Do not post misleading business or investment claims.',
  'DEDRO does not hold or move money, and ideas here are not financial advice.',
  'Do not share private details such as phone numbers, bank or ID details.',
  'You must be 18 or older to invest or pay on DEDRO.',
  'Report anything that breaks these rules. Our team reviews every report and can remove content and accounts.',
];

export default function Terms() {
  const uid = useUserId();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ terms_accepted_at: new Date().toISOString() }).eq('id', uid);
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.back();
  }

  return (
    <Screen header={<Header variant="inner" title="Community rules" />} withNav={false}>
      <Text style={{ color: c.muted }}>To post in Explore Ideas, please agree to these rules.</Text>
      <Card>
        {RULES.map((r) => <Text key={r} style={{ color: c.ink, lineHeight: 19.5 }}>• {r}</Text>)}
      </Card>
      <ErrorText text={err} />
      <Button title="I agree" onPress={accept} busy={busy} />
    </Screen>
  );
}
