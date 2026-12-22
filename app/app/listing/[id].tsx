import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Badge, Button, Card, Empty, ErrorText, Field, PageTitle, Screen, SectionHeader, Shimmer } from '../../src/components/ui';
import { ReportLink } from '../../src/components/ReportLink';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c } from '../../src/theme';

export default function Listing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [l, e] = await Promise.all([
      supabase.from('listings').select('*, company:companies(id,name,owner_id)').eq('id', id).maybeSingle(),
      supabase.from('enquiries').select('id,message,reply').eq('listing_id', id).eq('user_id', uid),
    ]);
    if (l.error) throw l.error;
    return { l: l.data, mine: rows(e) as { id: string; message: string; reply: string }[] };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { l, mine } = d.data;
  if (!l) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Listing not found" body="It may be paused." /></Screen>;
  const own = l.company?.owner_id === uid;
  async function send() { const { error } = await supabase.from('enquiries').insert({ listing_id: id, message: msg.trim() }); if (error) setErr(errorText(error)); else { setMsg(''); d.reload(); } }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={l.title} badge={l.category} subtitle={l.company?.name}><Button title="Company" size="sm" kind="secondary" onPress={() => router.push(`/company/${l.company?.id}`)} /></PageTitle>
      <Card><SectionHeader title={l.price || 'Ask for price'} /><Text style={{ color: c.muted, lineHeight: 21 }}>{l.description || 'No description.'}</Text></Card>
      {mine.map((x) => <Card key={x.id}><Text style={{ color: c.muted }}>You asked: “{x.message}”</Text>{x.reply ? <Text style={{ color: c.gain }}>Reply: {x.reply}</Text> : <Badge label="Waiting for a reply" />}</Card>)}
      {own ? <Button title="Manage in owner tools" onPress={() => router.push(`/company/manage/${l.company?.id}`)} /> : (
        <Card>
          <SectionHeader title="Send an enquiry" caption="The seller replies here and you get a notification." />
          <Field label="Message" value={msg} onChangeText={setMsg} multiline maxLength={1000} />
          <ErrorText text={err} />
          <Button title="Send enquiry" disabled={msg.trim().length < 2} onPress={send} />
        </Card>
      )}
      {own ? null : <ReportLink type="listing" id={String(id)} what="this listing" label="Report this listing" />}
    </Screen>
  );
}
