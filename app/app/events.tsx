import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { download } from '../src/lib/download';
import { ics } from '../src/lib/ics';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

type E = { id: string; title: string; starts_at: string; venue: string; online: boolean; description: string };
/** Upcoming events as a list or a month calendar. Export the ones you booked to your calendar. */
export default function Events() {
  const { uid } = useAuth();
  const [view, setView] = useState<'list' | 'calendar' | 'mine'>('list');
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const d = useLoad(async () => {
    const [ev, rg] = await Promise.all([supabase.from('events').select('*').gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at').limit(200), supabase.from('registrations').select('event_id').eq('user_id', uid)]);
    return { list: rows(ev) as E[], mine: new Set(rows(rg).map((x) => x.event_id as string)) };
  }, [uid]);
  const list = (d.data?.list ?? []).filter((e) => view !== 'mine' || d.data!.mine.has(e.id));
  const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lead = (month.getDay() + 6) % 7;
  const onDay = (n: number) => (d.data?.list ?? []).filter((e) => { const t = new Date(e.starts_at); return t.getFullYear() === month.getFullYear() && t.getMonth() === month.getMonth() && t.getDate() === n; });
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Events" subtitle="Meetups, pitch nights and webinars.">
        <Button title="Host an event" size="sm" onPress={() => router.push('/event/new')} />
        <Button title="Export my events" size="sm" kind="secondary" disabled={!d.data?.mine.size} onPress={() => download('dedro-events.ics', ics((d.data?.list ?? []).filter((e) => d.data!.mine.has(e.id))), 'text/calendar')} />
      </PageTitle>
      <Segmented value={view} onChange={setView} options={[['list', 'Upcoming'], ['calendar', 'Calendar'], ['mine', `Booked ${d.data?.mine.size ?? 0}`]]} />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : view === 'calendar' ? (
        <Card style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={{ color: c.muted, fontSize: 18, padding: 6 }} accessibilityLabel="Previous month">‹</Text>
            <Text style={{ color: c.ink, fontWeight: '800', flex: 1, textAlign: 'center' }}>{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</Text>
            <Text onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={{ color: c.muted, fontSize: 18, padding: 6 }} accessibilityLabel="Next month">›</Text>
          </View>
          <View style={{ flexDirection: 'row' }}>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <Text key={i} style={{ flex: 1, textAlign: 'center', color: c.faint, fontSize: 11, fontWeight: '700' }}>{x}</Text>)}</View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {Array.from({ length: lead + days }, (_, i) => i - lead + 1).map((n, i) => {
              const evs = n > 0 ? onDay(n) : [];
              return (
                <View key={i} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
                  {n > 0 ? (
                    <View style={{ flex: 1, borderRadius: r.sm, backgroundColor: evs.length ? c.active : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                      <Text onPress={evs.length ? () => router.push(`/event/${evs[0].id}`) : undefined} style={{ color: evs.length ? c.ink : c.muted, fontWeight: evs.length ? '800' : '500' }}>{n}</Text>
                      {evs.length ? <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.amethystBright, marginTop: 2 }} /> : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </Card>
      ) : list.length === 0 ? <Empty title={view === 'mine' ? 'Nothing booked' : 'No upcoming events'} body="Host one, or check back soon." /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {list.map((e, i) => <ListRow key={e.id} first={i === 0} lead={String(new Date(e.starts_at).getDate())} title={e.title} subtitle={`${fmt(e.starts_at)} · ${e.online ? 'Online' : e.venue || 'Venue to be shared'}`} onPress={() => router.push(`/event/${e.id}`)}
            right={d.data!.mine.has(e.id) ? <Badge label="Booked" tone="gain" /> : undefined} />)}
        </Card>
      )}
    </Screen>
  );
}
