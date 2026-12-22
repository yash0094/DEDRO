import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Switch, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { ReceiptButton, Sheet } from '../../src/components/kit';
import { Badge, Button, DemoMoney, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { download } from '../../src/lib/download';
import { ics } from '../../src/lib/ics';
import { errorText, mediaUrl, rpcOk, supabase } from '../../src/lib/supabase';
import { pickImage } from '../../src/lib/upload';
import { useLoad } from '../../src/lib/useLoad';
import { c, r, sp } from '../../src/theme';

/** One event: details, booking with reminder, calendar file. Hosts (and admins for DEDRO meetups) add highlights after it. */
export default function EventPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, profile, isGuest } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [h, setH] = useState({ recap: '', url: '', photo: null as string | null });
  const d = useLoad(async () => {
    const [e, me, seats] = await Promise.all([
      supabase.from('events').select('*').eq('id', id).maybeSingle(),
      supabase.from('registrations').select('remind,ticket_code,paid_paise').eq('event_id', id).eq('user_id', uid).maybeSingle(),
      supabase.rpc('event_seats', { p: id }),
    ]);
    if (e.error) throw e.error;
    return { e: e.data, me: me.data as { remind: boolean; ticket_code: string | null; paid_paise: number } | null, seats: Number(seats.data ?? 0) };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { e, me, seats } = d.data;
  if (!e) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Event not found" body="It may have been removed." /></Screen>;
  const full = e.capacity && seats >= e.capacity;
  const over = new Date(e.starts_at).getTime() < Date.now();
  const meetup = e.kind === 'meetup';
  const canEdit = e.created_by === uid || (meetup && profile?.role === 'admin');
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else { setErr(null); d.reload(); } };
  const price = Number(e.price_rupees ?? 0);
  const book = async () => {
    if (price > 0 && !confirm) { setConfirm(true); return; }
    setBusy(true); const m = await rpcOk('book_event', { p_event: id }); setBusy(false); setConfirm(false);
    if (m) setErr(m); else { setErr(null); d.reload(); }
  };
  const openEdit = () => { setH({ recap: e.recap ?? '', url: e.recording_url ?? '', photo: e.cover_path ?? null }); setErr(null); setEdit(true); };
  const photo = async () => { try { const p = await pickImage(uid, [16, 9]); if (p) setH((o) => ({ ...o, photo: p })); } catch (x) { setErr(errorText(x)); } };
  const saveHighlights = async () => {
    const url = h.url.trim();
    if (url && !/^https:\/\/\S{3,}$/.test(url)) return setErr('The recording link must start with https://');
    const { error } = await supabase.from('events').update({ recap: h.recap.trim(), recording_url: url, cover_path: h.photo }).eq('id', id);
    if (error) return setErr(errorText(error));
    setEdit(false); d.reload();
  };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      {e.cover_path ? <Image source={{ uri: mediaUrl(e.cover_path) }} accessibilityLabel={`${e.title} photo`} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: r.md, backgroundColor: c.active }} /> : null}
      {meetup ? <View style={{ alignSelf: 'flex-start' }}><Badge label="DEDRO Special · Founder meetup" tone="caution" /></View> : null}
      <PageTitle title={e.title} icon={false} subtitle={new Date(e.starts_at).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }) + (!e.online && e.venue ? ` · ${e.venue}` : '')} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <StatTile label="Where" value={e.online ? 'Online' : e.venue || 'TBA'} style={{ minWidth: 0 }} />
        <StatTile label="Ticket" value={price > 0 ? `₹${price.toLocaleString('en-IN')}` : 'Free'} style={{ minWidth: 0 }} />
        <StatTile label={over ? 'Went' : 'Booked'} value={e.capacity ? `${seats} / ${e.capacity}` : String(seats)} style={{ minWidth: 0 }} />
      </View>
      <Card><SectionHeader title="About" /><Text style={{ color: c.muted, lineHeight: 21 }}>{e.description || 'No details yet.'}</Text></Card>
      {e.recap || e.recording_url ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Highlights" />
          {e.recap ? <Text style={{ color: c.muted, lineHeight: 21 }}>{e.recap}</Text> : null}
          {e.recording_url ? <Button title="Watch the recording" kind="secondary" onPress={() => Linking.openURL(e.recording_url).catch(() => setErr('Could not open the link.'))} /> : null}
        </Card>
      ) : null}
      <ErrorText text={err} />
      {over ? null : me ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="You are booked" caption={me.ticket_code ? `Ticket ${me.ticket_code}${me.paid_paise > 0 ? ` · paid ₹${(me.paid_paise / 100).toLocaleString('en-IN')} (demo money)` : ''}` : undefined} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: c.ink, flex: 1 }}>Remind me before it starts</Text>
            <Switch accessibilityLabel="Remind me" value={me.remind} onValueChange={(v) => act(supabase.from('registrations').update({ remind: v }).eq('event_id', id).eq('user_id', uid))} trackColor={{ true: c.amethyst, false: c.active }} />
          </View>
          <Button title="Add to my calendar" kind="secondary" onPress={() => download(`${e.title}.ics`, ics([e]), 'text/calendar')} />
          {me.paid_paise > 0 && me.ticket_code ? <ReceiptButton title="Event ticket" lines={[['Event', e.title], ['Ticket', me.ticket_code], ['Paid', `₹${(me.paid_paise / 100).toLocaleString('en-IN')}`]]} /> : null}
          {me.paid_paise > 0 ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Paid tickets are not cancelled. If the host cancels the event, you are refunded automatically.</Text> : <Button title="Cancel booking" kind="danger" onPress={() => act(supabase.from('registrations').delete().eq('event_id', id).eq('user_id', uid))} />}
        </Card>
      ) : isGuest ? <Notice text="Sign in with an account to book." /> : <>{price > 0 ? <DemoMoney /> : null}<Button title={full ? 'Full' : price > 0 ? (confirm ? `Confirm: pay ₹${price.toLocaleString('en-IN')} from my wallet` : `Buy a ticket · ₹${price.toLocaleString('en-IN')}`) : meetup ? 'Register for this meetup' : 'Book a place'} busy={busy} disabled={!!full} onPress={book} /></>}
      {canEdit ? <Button title={e.recap || e.recording_url || e.cover_path ? 'Edit highlights' : 'Add highlights (photo, recap, recording)'} kind="secondary" onPress={openEdit} /> : null}
      {e.created_by === uid ? <Button title="Delete event" kind="danger" onPress={async () => { const { error } = await supabase.from('events').delete().eq('id', id); if (error) setErr(errorText(error)); else router.back(); }} /> : null}
      <Notice text={price > 0 ? 'Tickets are paid with demo wallet money (no real payment). The host receives it straight away. Add demo money in Portfolio › Wallet.' : 'Booking is free. Reminders are saved with your booking.'} />
      <Sheet open={edit} onClose={() => setEdit(false)} title="Highlights" subtitle="Shown on the event and, for DEDRO meetups, under Previous meetups.">
        <Button title={h.photo ? 'Change photo' : 'Add a photo'} kind="secondary" onPress={photo} />
        <Field label="Recap" value={h.recap} onChangeText={(x) => setH({ ...h, recap: x })} multiline maxLength={2000} placeholder="Who came, what was pitched, what happened next" />
        <Field label="Recording link (optional)" value={h.url} onChangeText={(x) => setH({ ...h, url: x })} autoCapitalize="none" placeholder="https://" maxLength={300} />
        <ErrorText text={err} />
        <Button title="Save" onPress={saveHighlights} />
      </Sheet>
    </Screen>
  );
}
