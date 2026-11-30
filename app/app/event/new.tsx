import { router } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, ErrorText, Field, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { pickAndUploadImage } from '../../src/lib/upload';

export default function NewEvent() {
  const uid = useUserId();
  const [v, setV] = useState({ title: '', organizer_name: '', short_description: '', details: '', venue: '', date: '', time: '', capacity: '' });
  const [cover, setCover] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    const starts = new Date(`${v.date}T${v.time || '10:00'}:00`);
    if (Number.isNaN(starts.getTime()) || starts < new Date()) return setErr('Enter a future date as YYYY-MM-DD and time as HH:MM.');
    const capacity = v.capacity ? parseInt(v.capacity, 10) : null;
    setBusy(true);
    const { error } = await supabase.from('events').insert({
      created_by: uid, title: v.title, organizer_name: v.organizer_name, short_description: v.short_description,
      details: v.details, venue: v.venue, starts_at: starts.toISOString(), capacity, cover_path: cover,
    });
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.replace('/community');
  }

  const set = (k: keyof typeof v) => (t: string) => setV({ ...v, [k]: t });
  return (
    <Screen header={<Header variant="inner" title="Host an event" />} withNav={false}>
      <Field label="Event name" value={v.title} onChangeText={set('title')} />
      <Field label="Organised by" value={v.organizer_name} onChangeText={set('organizer_name')} />
      <Field label="Short description" value={v.short_description} onChangeText={set('short_description')} multiline maxLength={300} />
      <Field label="Full details" value={v.details} onChangeText={set('details')} multiline />
      <Field label="Venue or online link" value={v.venue} onChangeText={set('venue')} />
      <Field label="Date (YYYY-MM-DD)" value={v.date} onChangeText={set('date')} keyboardType="numbers-and-punctuation" />
      <Field label="Start time (HH:MM, 24h)" value={v.time} onChangeText={set('time')} keyboardType="numbers-and-punctuation" />
      <Field label="Capacity (optional)" value={v.capacity} onChangeText={set('capacity')} keyboardType="number-pad" />
      {cover ? <Image source={{ uri: mediaUrl(cover) }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 14 }} /> : null}
      <Button title={cover ? 'Change cover' : 'Add cover image'} kind="ghost" onPress={async () => { try { setCover(await pickAndUploadImage(uid, [16, 9])); } catch (e) { setErr(errorText(e)); } }} />
      <ErrorText text={err} />
      <Button title="Publish event" onPress={save} busy={busy} disabled={!v.title || !v.organizer_name || !v.short_description || !v.date} />
    </Screen>
  );
}
