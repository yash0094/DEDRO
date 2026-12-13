import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, Text } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, ErrorText, Loading, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { moneyMessage } from '../../src/lib/money';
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
  const [ok, setOk] = useState<string | null>(null);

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
    setBusy(true); setErr(null); setOk(null);
    const { data, error } = await supabase.rpc(booked ? 'event_cancel_booking' : 'event_book', { p_event: id });
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (data !== 'ok') return setErr(moneyMessage(String(data)));
    setOk(booked ? (price > 0 ? 'Slot cancelled. Your money was returned to your wallet.' : 'Slot cancelled.') : (price > 0 ? `Booked. ₹${price} is held safely until the event starts.` : 'Booked.'));
    setBooked(!booked); setCount((n) => n + (booked ? -1 : 1));
  }

  async function collect() {
    setBusy(true); setErr(null); setOk(null);
    const { data, error } = await supabase.rpc('event_collect', { p_event: id });
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (data !== 'ok') return setErr(moneyMessage(String(data)));
    setOk('Ticket money collected into your wallet.');
  }

  if (!e) return <Screen header={<Header variant="inner" />}><Loading /></Screen>;
  const price = e.ticket_price_rupees ?? 0;
  const mine = e.created_by === uid;
  const started = new Date(e.starts_at) <= new Date();
  const full = e.capacity != null && count >= e.capacity && !booked;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      {e.cover_path ? <Image source={{ uri: mediaUrl(e.cover_path) }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} /> : null}
      <Text style={{ color: c.ink, fontSize: 24, fontWeight: '700' }}>{e.title}</Text>
      <Text style={{ color: c.muted }}>Organised by {e.organizer_name}{e.category === 'dedro_special' ? ' · DEDRO Special' : ''}</Text>
      <Card>
        <Text style={{ color: c.amethystBright }}>{new Date(e.starts_at).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}</Text>
        {e.venue ? <Text style={{ color: c.ink }}>{e.venue}</Text> : null}
        <Text style={{ color: c.muted }}>{count} booked{e.capacity ? ` of ${e.capacity}` : ''}</Text>
        <Text style={{ color: c.ink, fontWeight: '600' }}>{price > 0 ? `Ticket ₹${price} (demo money)` : 'Free'}</Text>
      </Card>
      <Text style={{ color: c.ink, lineHeight: 22 }}>{e.details || e.short_description}</Text>
      <ErrorText text={err} />
      {ok ? <Text style={{ color: c.gain, fontWeight: '600' }}>{ok}</Text> : null}
      {mine ? (
        price > 0 ? <Button title={started ? 'Collect ticket money' : 'Ticket money can be collected after the event starts'} onPress={collect} busy={busy} disabled={!started} /> : null
      ) : (
        <Button title={booked ? 'Cancel my slot' : full ? 'Event is full' : price > 0 ? `Book for ₹${price}` : 'Book a slot'} kind={booked ? 'ghost' : 'primary'} onPress={toggle} busy={busy} disabled={full || (started && !booked)} />
      )}
    </Screen>
  );
}
