import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { MeetupsSection } from '../../src/components/MeetupsSection';
import { Badge, Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { download } from '../../src/lib/download';
import { ics } from '../../src/lib/ics';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, r, sp } from '../../src/theme';

type E = { id: string; title: string; starts_at: string; venue: string; online: boolean; description: string; kind: 'event' | 'meetup'; recap: string; recording_url: string; capacity: number | null; created_by: string; cover_path: string | null };
/** Events tab: upcoming as a list or calendar, your bookings, and past events with highlights. DEDRO Special meetups are marked. */
export default function Events() {
  const { uid } = useAuth();
  const params = useLocalSearchParams<{ view?: string }>();
  const [view, setView] = useState<'list' | 'special' | 'calendar' | 'mine' | 'past'>(params.view === 'special' ? 'special' : 'list');
  useEffect(() => { if (params.view === 'special') setView('special'); }, [params.view]);
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const d = useLoad(async () => {
    const now = new Date().toISOString();
    const [ev, rg, past] = await Promise.all([
      supabase.from('events').select('*').gte('starts_at', now).order('starts_at').limit(200),
      supabase.from('registrations').select('event_id').eq('user_id', uid),
      supabase.from('events').select('*').lt('starts_at', now).order('starts_at', { ascending: false }).limit(50),
    ]);
    return { list: rows(ev) as E[], mine: new Set(rows(rg).map((x) => x.event_id as string)), past: rows(past) as E[] };
  }, [uid]);
  const list = view === 'past' ? (d.data?.past ?? []) : (d.data?.list ?? []).filter((e) => view !== 'mine' || d.data!.mine.has(e.id));
  const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const lead = (month.getDay() + 6) % 7;
  const onDay = (n: number) => (d.data?.list ?? []).filter((e) => { const t = new Date(e.starts_at); return t.getFullYear() === month.getFullYear() && t.getMonth() === month.getMonth() && t.getDate() === n; });
  return (
    <Screen header={<Header />}>
      <PageTitle title="Events" icon="cal" subtitle="Meetups, pitch nights and webinars. Book free, get a reminder.">
        <Button title="Host an event" size="sm" onPress={() => router.push('/event/new')} />
        <Button title="Export my events" size="sm" kind="secondary" disabled={!d.data?.mine.size} onPress={() => download('dedro-events.ics', ics((d.data?.list ?? []).filter((e) => d.data!.mine.has(e.id))), 'text/calendar')} />
      </PageTitle>
      <Segmented value={view} onChange={setView} options={[['list', 'Upcoming'], ['special', 'DEDRO Special'], ['mine', `My events ${d.data?.mine.size ?? 0}`], ['past', 'Past'], ['calendar', 'Calendar']]} />
      <ErrorText text={d.err} />
      {view === 'special' ? <MeetupsSection /> : !d.data ? <Shimmer width="100%" height={200} radius={12} /> : view === 'calendar' ? (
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
      ) : list.length === 0 ? <Empty icon="cal" title={view === 'mine' ? 'Nothing booked yet' : view === 'past' ? 'No past events yet' : 'No upcoming events'} body={view === 'mine' ? 'Book an event and it shows here with its reminder.' : 'Host one, or check back soon.'} /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          {list.map((e, i) => <ListRow key={e.id} first={i === 0} lead={String(new Date(e.starts_at).getDate())} title={e.title} onPress={() => router.push(`/event/${e.id}`)}
            subtitle={view === 'past' ? [fmt(e.starts_at), e.recording_url ? 'Recording' : '', e.recap ? 'Highlights' : ''].filter(Boolean).join(' · ') : `${fmt(e.starts_at)} · ${e.online ? 'Online' : e.venue || 'Venue to be shared'}`}
            right={e.kind === 'meetup' ? <Badge label="DEDRO Special" tone="caution" /> : d.data!.mine.has(e.id) && view !== 'past' ? <Badge label="Booked" tone="gain" /> : undefined} />)}
        </Card>
      )}
    </Screen>
  );
}
