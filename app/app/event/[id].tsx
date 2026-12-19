import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, Empty, ErrorText, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { download } from '../../src/lib/download';
import { ics } from '../../src/lib/ics';
import { errorText, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

export default function EventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [e, me, seats] = await Promise.all([
      supabase.from('events').select('*').eq('id', id).maybeSingle(),
      supabase.from('registrations').select('remind').eq('event_id', id).eq('user_id', uid).maybeSingle(),
      supabase.rpc('event_seats', { p: id }),
    ]);
    if (e.error) throw e.error;
    return { e: e.data, me: me.data as { remind: boolean } | null, seats: Number(seats.data ?? 0) };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { e, me, seats } = d.data;
  if (!e) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Event not found" body="It may have been removed." /></Screen>;
  const full = e.capacity && seats >= e.capacity;
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else d.reload(); };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={e.title} subtitle={new Date(e.starts_at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <StatTile label="Where" value={e.online ? 'Online' : e.venue || 'TBA'} style={{ minWidth: 0 }} />
        <StatTile label="Booked" value={e.capacity ? `${seats} / ${e.capacity}` : String(seats)} style={{ minWidth: 0 }} />
      </View>
      <Card><SectionHeader title="About" /><Text style={{ color: c.muted, lineHeight: 21 }}>{e.description || 'No details yet.'}</Text></Card>
      <ErrorText text={err} />
      {me ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="You are booked" />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: c.ink, flex: 1 }}>Remind me before it starts</Text>
            <Switch value={me.remind} onValueChange={(v) => act(supabase.from('registrations').update({ remind: v }).eq('event_id', id).eq('user_id', uid))} trackColor={{ true: c.amethyst, false: c.line }} />
          </View>
          <Button title="Add to my calendar" kind="secondary" onPress={() => download(`${e.title}.ics`, ics([e]), 'text/calendar')} />
          <Button title="Cancel booking" kind="danger" onPress={() => act(supabase.from('registrations').delete().eq('event_id', id).eq('user_id', uid))} />
        </Card>
      ) : <Button title={full ? 'Full' : 'Book a place'} disabled={!!full} onPress={() => act(supabase.from('registrations').insert({ event_id: id }))} />}
      {e.created_by === uid ? <Button title="Delete event" kind="danger" onPress={() => act(supabase.from('events').delete().eq('id', id))} /> : null}
      <Notice text="Booking is free in the demo. Reminders are saved with your booking." />
    </Screen>
  );
}
