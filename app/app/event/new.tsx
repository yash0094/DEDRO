import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, ErrorText, Field, PageTitle, Screen } from '../../src/components/ui';
import { errorText, supabase } from '../../src/lib/supabase';
import { useAuth } from '../../src/lib/auth';
import { c } from '../../src/theme';

export default function NewEvent() {
  const { profile } = useAuth();
  const admin = profile?.role === 'admin';
  const [meetup, setMeetup] = useState(useLocalSearchParams<{ kind?: string }>().kind === 'meetup');
  const [f, setF] = useState({ title: '', description: '', date: '', time: '18:00', venue: '', capacity: '', price: '' });
  const [online, setOnline] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  async function save() {
    const when = new Date(`${f.date}T${f.time}:00`);
    if (isNaN(when.getTime()) || when < new Date()) return setErr('Enter a future date (YYYY-MM-DD) and time (HH:MM).');
    const { data, error } = await supabase.from('events').insert({ title: f.title.trim(), description: f.description.trim(), starts_at: when.toISOString(), venue: f.venue.trim(), online, kind: admin && meetup ? 'meetup' : 'event', capacity: f.capacity ? Number(f.capacity) : null, price_rupees: Math.min(100000, Math.max(0, Math.floor(Number(f.price.replace(/[^0-9]/g, '')) || 0))) }).select('id').single();
    if (error) return setErr(errorText(error));
    router.replace(`/event/${data.id}`);
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={admin && meetup ? 'New DEDRO meetup' : 'Host an event'} />
      {admin ? <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.ink, flex: 1 }}>DEDRO Special founder meetup (admins only)</Text><Switch accessibilityLabel="DEDRO Special founder meetup" value={meetup} onValueChange={setMeetup} trackColor={{ true: c.gold, false: c.active }} /></View> : null}
      <Field label="Title" value={f.title} onChangeText={set('title')} maxLength={120} />
      <Field label="Details" value={f.description} onChangeText={set('description')} multiline maxLength={2000} />
      <Field label="Date" value={f.date} onChangeText={set('date')} placeholder="YYYY-MM-DD" />
      <Field label="Time" value={f.time} onChangeText={set('time')} placeholder="HH:MM (24-hour)" />
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ color: c.ink, flex: 1 }}>Online event</Text><Switch accessibilityLabel="Online event" value={online} onValueChange={setOnline} trackColor={{ true: c.amethyst, false: c.line }} /></View>
      {!online ? <Field label="Venue" value={f.venue} onChangeText={set('venue')} maxLength={120} /> : null}
      <Field label="Capacity (optional)" value={f.capacity} onChangeText={set('capacity')} keyboardType="number-pad" />
      <Field label="Ticket price in ₹ (leave empty for free)" value={f.price} onChangeText={set('price')} keyboardType="number-pad" />
      {f.price ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Buyers pay with demo wallet money and you receive it straight away. You need an open wallet. If you delete the event before it starts, everyone is refunded.</Text> : null}
      <ErrorText text={err} />
      <Button title="Publish event" disabled={f.title.trim().length < 3} onPress={save} />
    </Screen>
  );
}
