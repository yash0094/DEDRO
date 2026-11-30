import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, ErrorText, Loading, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import type { EventRow } from '../../src/lib/types';
import { c } from '../../src/theme';

export default function EventInfo() {
  const { id } = useLocalSearchParams<{ id: string; book?: string }>();
  const uid = useUserId();
  const [e, setE] = useState<EventRow | null>(null);
  const [booked, setBooked] = useState(false);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [ev, mine, n] = await Promise.all([
        supabase.from('events').select('*').eq('id', id).single(),
        supabase.from('event_bookings').select('id').eq('event_id', id).eq('user_id', uid).maybeSingle(),
        supabase.rpc('event_booking_count', { eid: id }),
      ]);
      setE(ev.data as EventRow); setBooked(!!mine.data); setCount(Number(n.data ?? 0));
    })();
  }, [id, uid]);

  async function toggle() {
    setBusy(true); setErr(null);
    const { error } = booked
      ? await supabase.from('event_bookings').delete().eq('event_id', id).eq('user_id', uid)
      : await supabase.from('event_bookings').insert({ event_id: id, user_id: uid });
    setBusy(false);
    if (error) return setErr(errorText(error));
    setBooked(!booked); setCount((n) => n + (booked ? -1 : 1));
  }

  if (!e) return <Screen header={<Header variant="inner" />}><Loading /></Screen>;
  const full = e.capacity != null && count >= e.capacity && !booked;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      {e.cover_path ? <Image source={{ uri: mediaUrl(e.cover_path) }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} /> : null}
      <Text style={{ color: c.ink, fontSize: 24, fontWeight: '800' }}>{e.title}</Text>
      <Text style={{ color: c.muted }}>Organised by {e.organizer_name}{e.category === 'dedro_special' ? ' · DEDRO Special' : ''}</Text>
      <Card>
        <Text style={{ color: c.amethystBright }}>{new Date(e.starts_at).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}</Text>
        {e.venue ? <Text style={{ color: c.ink }}>{e.venue}</Text> : null}
        <Text style={{ color: c.muted }}>{count} booked{e.capacity ? ` of ${e.capacity}` : ''}</Text>
      </Card>
      <Text style={{ color: c.ink, lineHeight: 22 }}>{e.details || e.short_description}</Text>
      <ErrorText text={err} />
      <Button title={booked ? 'Cancel my slot' : full ? 'Event is full' : 'Book a slot'} kind={booked ? 'ghost' : 'primary'} onPress={toggle} busy={busy} disabled={full} />
    </Screen>
  );
}
