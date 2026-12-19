import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Badge, Button, Card, Chip, Empty, ErrorText, ListRow, Loading, PageTitle, Screen } from '../../src/components/ui';
import { errorText, supabase } from '../../src/lib/supabase';
import { c, r, sp } from '../../src/theme';

type Row = { id: string; title: string; subtitle: string; badge?: string; href: string; lead: string };
type Cat = 'businesses' | 'careers' | 'events' | 'investors';
type Cfg = { title: string; subtitle: string; filters: [string, string][]; sorts: [string, string][]; empty: string; actions?: [string, string][] };

const CFG: Record<Cat, Cfg> = {
  businesses: { title: 'Businesses', subtitle: 'Companies approved by DEDRO admins.', filters: [['all', 'All'], ['verified', 'Verified only']], sorts: [['new', 'Newest'], ['name', 'A to Z']], empty: 'No approved companies match.', actions: [['Near me', '/nearby'], ['Register a company', '/company/register']] },
  careers: { title: 'Careers', subtitle: 'Open roles at companies on DEDRO.', filters: [['all', 'All'], ['remote', 'Remote'], ['onsite', 'Onsite'], ['hybrid', 'Hybrid']], sorts: [['new', 'Newest'], ['name', 'A to Z']], empty: 'No open roles match.', actions: [['My applications', '/my-work'], ['Post a job', '/company/job']] },
  events: { title: 'Events', subtitle: 'Upcoming events. Booking places is free in the demo.', filters: [['all', 'All'], ['dedro_special', 'DEDRO Special'], ['trending', 'Trending']], sorts: [['soon', 'Soonest'], ['new', 'Newest']], empty: 'No upcoming events match.', actions: [['Host an event', '/event/new']] },
  investors: { title: 'Investors', subtitle: 'Open fundraising campaigns, pledged with demo money.', filters: [['open', 'Open'], ['funded', 'Funded']], sorts: [['ending', 'Ending soon'], ['new', 'Newest']], empty: 'No campaigns match.', actions: [['Start a campaign', '/fundraise']] },
};
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** One list screen for the live Discover categories: search, filter, sort, open the detail. Reads the database under its normal security rules. */
export default function DiscoverList() {
  const { cat, filter: f0 } = useLocalSearchParams<{ cat: string; filter?: string }>();
  const k = (Object.keys(CFG).includes(String(cat)) ? cat : 'businesses') as Cat;
  const cfg = CFG[k];
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState(cfg.filters.some(([v]) => v === f0) ? String(f0) : cfg.filters[0][0]);
  const [sort, setSort] = useState(cfg.sorts[0][0]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const term = q.trim().replace(/[%,()]/g, '');
    const t = setTimeout(async () => {
      setErr(null);
      let out: Row[] = [];
      if (k === 'businesses') {
        let qb = supabase.from('companies').select('id,name,tagline,location,verified').eq('status', 'approved');
        if (filter === 'verified') qb = qb.eq('verified', true);
        if (term) qb = qb.or(`name.ilike.%${term}%,tagline.ilike.%${term}%`);
        qb = sort === 'name' ? qb.order('name') : qb.order('created_at', { ascending: false });
        const { data, error } = await qb.limit(60);
        if (error) return setErr(errorText(error));
        out = (data ?? []).map((x) => ({ id: x.id, lead: x.name, title: x.name, subtitle: [x.tagline, x.location].filter(Boolean).join(' · '), badge: x.verified ? 'Verified' : undefined, href: `/company/${x.id}` }));
      } else if (k === 'careers') {
        let qb = supabase.from('jobs').select('id,title,work_mode,location,stipend,company:companies(name)').eq('is_open', true);
        if (filter !== 'all') qb = qb.eq('work_mode', filter);
        if (term) qb = qb.ilike('title', `%${term}%`);
        qb = sort === 'name' ? qb.order('title') : qb.order('created_at', { ascending: false });
        const { data, error } = await qb.limit(60);
        if (error) return setErr(errorText(error));
        out = ((data ?? []) as unknown as { id: string; title: string; work_mode: string; location: string | null; stipend: string | null; company: { name: string } | null }[])
          .map((x) => ({ id: x.id, lead: x.company?.name ?? 'J', title: x.title, subtitle: [x.company?.name, x.work_mode, x.location, x.stipend].filter(Boolean).join(' · '), badge: x.work_mode, href: `/apply/${x.id}` }));
      } else if (k === 'events') {
        let qb = supabase.from('events').select('id,title,starts_at,venue,category,is_trending').gte('starts_at', new Date().toISOString());
        if (filter === 'dedro_special') qb = qb.eq('category', 'dedro_special');
        if (filter === 'trending') qb = qb.eq('is_trending', true);
        if (term) qb = qb.ilike('title', `%${term}%`);
        qb = sort === 'new' ? qb.order('created_at', { ascending: false }) : qb.order('starts_at');
        const { data, error } = await qb.limit(60);
        if (error) return setErr(errorText(error));
        out = (data ?? []).map((x) => ({ id: x.id, lead: new Date(x.starts_at).getDate().toString(), title: x.title, subtitle: [day(x.starts_at), x.venue].filter(Boolean).join(' · '), badge: x.category === 'dedro_special' ? 'DEDRO Special' : x.is_trending ? 'Trending' : undefined, href: `/event/${x.id}` }));
      } else {
        let qb = supabase.from('campaigns').select('id,title,target_rupees,ends_at,status').eq('status', filter);
        if (term) qb = qb.ilike('title', `%${term}%`);
        qb = sort === 'new' ? qb.order('created_at', { ascending: false }) : qb.order('ends_at');
        const { data, error } = await qb.limit(60);
        if (error) return setErr(errorText(error));
        out = (data ?? []).map((x) => ({ id: x.id, lead: x.title, title: x.title, subtitle: `Target ₹${Number(x.target_rupees).toLocaleString('en-IN')} · ends ${day(x.ends_at)}`, badge: x.status === 'funded' ? 'Funded' : 'Open', href: '/fundraise' }));
      }
      setRows(out);
    }, term ? 300 : 0);
    return () => clearTimeout(t);
  }, [k, q, filter, sort]);

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={cfg.title} badge="Live" subtitle={cfg.subtitle}>
        {cfg.actions?.map(([l, h], i) => <Button key={l} title={l} size="sm" kind={i === 0 ? 'primary' : 'secondary'} onPress={() => router.push(h as never)} />)}
      </PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder={`Search ${cfg.title.toLowerCase()}`} placeholderTextColor={c.faint} accessibilityLabel={`Search ${cfg.title}`}
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm, alignItems: 'center' }}>
        {cfg.filters.map(([v, l]) => <Chip key={v} label={l} active={filter === v} onPress={() => setFilter(v)} />)}
        <View style={{ flex: 1 }} />
        <Text style={{ color: c.faint, fontSize: 12 }}>Sort</Text>
        {cfg.sorts.map(([v, l]) => <Chip key={v} label={l} active={sort === v} onPress={() => setSort(v)} />)}
      </View>
      <ErrorText text={err} />
      {rows === null ? <Loading /> : rows.length === 0 ? <Empty title="Nothing here yet" body={cfg.empty} /> : (
        <Card style={{ gap: 0, paddingVertical: sp.sm }}>
          <Text style={{ color: c.faint, fontSize: 12, paddingBottom: sp.sm }}>{rows.length} result{rows.length === 1 ? '' : 's'}</Text>
          {rows.map((x, i) => (
            <ListRow key={x.id} first={i === 0} lead={x.lead} title={x.title} subtitle={x.subtitle} onPress={() => router.push(x.href as never)}
              right={x.badge ? <Badge label={x.badge} tone={x.badge === 'Verified' || x.badge === 'Funded' ? 'gain' : 'blue'} /> : undefined} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
