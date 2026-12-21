import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, Chip, Empty, ErrorText, ListRow, Notice, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { archiveDate, PROOF, type ArchivePost, type Stat } from '../src/lib/archive';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

/** Real business events of Bengaluru since 2021, each with its date and a link to the source. An admin approved every line. */
export default function Archive() {
  const [tab, setTab] = useState<'news' | 'numbers'>('news');
  const [year, setYear] = useState('All');
  const [cat, setCat] = useState('All');
  const d = useLoad(async () => {
    const [p, s] = await Promise.all([
      supabase.from('bi_feed_posts').select('id,headline,summary,category,event_date,date_precision,source_url,verification_status,company:bi_companies(company_name,industry)').eq('publication_status', 'approved').order('event_date', { ascending: false }).limit(500),
      supabase.from('bi_annual_statistics').select('id,year,geography,metric_name,metric_value,metric_unit,reporting_period,source_url,methodology').eq('publication_status', 'approved').order('year', { ascending: false }).limit(200),
    ]);
    if (p.error && /schema cache|does not exist/i.test(p.error.message)) return { posts: [], stats: [] };       // database update 0012 has not been run yet
    return { posts: rows(p) as unknown as ArchivePost[], stats: rows(s) as unknown as Stat[] };
  }, []);
  const posts = d.data?.posts ?? [], years = ['All', ...new Set(posts.map((x) => x.event_date.slice(0, 4)))], cats = ['All', ...new Set(posts.map((x) => x.category))];
  const shown = posts.filter((x) => (year === 'All' || x.event_date.startsWith(year)) && (cat === 'All' || x.category === cat));
  const open = (u: string) => Linking.openURL(u).catch(() => {});
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Bengaluru business archive" subtitle="What happened, when, and where it was reported." />
      <Notice text="These are past events, not today's news. The businesses named here have not joined DEDRO, and nothing here is investment advice. Tell us in Support if a line is wrong." />
      <Segmented value={tab} onChange={setTab} options={[['news', 'Events'], ['numbers', 'Yearly numbers']]} />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : tab === 'news' ? (posts.length === 0 ? <Empty title="Nothing published yet" body="Past business events appear here after an admin has checked them." /> : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{years.map((x) => <Chip key={x} label={x === 'All' ? 'All years' : x} active={year === x} onPress={() => setYear(x)} />)}</View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{cats.map((x) => <Chip key={x} label={x === 'All' ? 'All topics' : x} active={cat === x} onPress={() => setCat(x)} />)}</View>
          {shown.length === 0 ? <Empty title="No events match" body="Try another year or topic." /> : shown.map((x) => (
            <Card key={x.id} style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}><Text style={{ color: c.caution, fontWeight: '700', fontSize: 12.5, flex: 1 }}>ARCHIVE · {archiveDate(x.event_date, x.date_precision)}</Text><Badge label={PROOF[x.verification_status] ?? 'One source'} /></View>
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{x.headline}</Text>
              <Text style={{ color: c.muted, lineHeight: 20 }}>{x.summary}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{[x.company?.company_name, x.company?.industry, x.category].filter(Boolean).join(' · ')}</Text>
              <View style={{ alignItems: 'flex-start' }}><Button title="Read the source" size="sm" kind="secondary" onPress={() => open(x.source_url)} /></View>
            </Card>
          ))}
        </>
      )) : d.data.stats.length === 0 ? <Empty title="Nothing published yet" body="Yearly numbers appear here after an admin has checked them." /> : (
        <Card style={{ gap: 0 }}>{d.data.stats.map((x, i) => <ListRow key={x.id} first={i === 0} title={`${x.metric_name}: ${Number(x.metric_value).toLocaleString('en-IN')} ${x.metric_unit}`} subtitle={`${x.geography} · ${x.reporting_period}${x.methodology ? ' · ' + x.methodology : ''}`} onPress={() => open(x.source_url)} />)}</Card>
      )}
    </Screen>
  );
}
