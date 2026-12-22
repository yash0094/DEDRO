import { useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { archiveDate, PROOF, type ArchivePost } from '../lib/archive';
import { errorText, rpcOk, supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import { ago, Sheet } from './kit';
import { TextAction } from './TextAction';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, Segmented, Shimmer, StatTile } from './ui';

type Co = { id: string; ext_id: string; company_name: string; cin: string | null; industry: string; incorporation_date: string | null; founded_year: number | null; location_type: string; location_evidence: string; verification_status: string; publication_status: string; source_url: string };
type Quality = Record<string, number> & { by_year: Record<string, number>; possible_doubles: { name: string; ids: string[] }[] };
const open = (u: string) => Linking.openURL(u).catch(() => {});

/** Admin > Business data: check each past event against its source, approve or reject it, correct lines, see licences and imports. */
export function AdminBusiness() {
  const [k, setK] = useState<'posts' | 'companies' | 'numbers' | 'sources' | 'quality'>('posts');
  const [st, setSt] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [typed, setTyped] = useState(''); const [q, setQ] = useState('');
  const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState<string | null>(null);
  const [no, setNo] = useState<ArchivePost | null>(null); const [ed, setEd] = useState<ArchivePost | null>(null); const [f, setF] = useState({ headline: '', summary: '', why: '' });
  const d = useLoad(async () => {
    const like = `%${q.replace(/[%_,()\\]/g, ' ').trim()}%`;
    const [p, co, s, so, im, ql] = await Promise.all([
      supabase.from('bi_feed_posts').select('id,headline,summary,category,event_date,date_precision,source_url,verification_status,publication_status,company:bi_companies(company_name,industry,location_evidence)').eq('publication_status', st).order('event_date', { ascending: false }).limit(200),
      supabase.from('bi_companies').select('id,ext_id,company_name,cin,industry,incorporation_date,founded_year,location_type,location_evidence,verification_status,publication_status,source_url').ilike('company_name', like).order('company_name').limit(60),
      supabase.from('bi_annual_statistics').select('id,year,geography,metric_name,metric_value,metric_unit,reporting_period,source_url,publication_status,verification_status').order('year', { ascending: false }).limit(200),
      supabase.from('bi_sources').select('id,source_name,source_type,source_url,licence_name,commercial_reuse_allowed,usage_restrictions,notes').order('source_name'), supabase.from('bi_import_logs').select('*').order('id', { ascending: false }).limit(20), supabase.rpc('bi_quality'),
    ]);
    if (p.error && /schema cache|does not exist/i.test(p.error.message)) return 'later' as const;
    return { p: rows(p) as unknown as ArchivePost[], co: rows(co) as Co[], s: rows(s) as { id: string; year: number; geography: string; metric_name: string; metric_value: number; metric_unit: string; reporting_period: string; source_url: string; publication_status: string; verification_status: string }[], so: rows(so) as { id: string; source_name: string; source_type: string; source_url: string; licence_name: string; commercial_reuse_allowed: boolean | null; usage_restrictions: string; notes: string }[], im: rows(im) as { id: number; source: string; collected_on: string; records_found: number; imported: number; rejected: number; needs_review: number; duplicates: number }[], ql: ql.data as Quality | null };
  }, [st, q]);
  const say = (e: string | null, ok: string) => { setErr(e); setDone(e ? null : ok); if (!e) d.reload(); };
  if (d.data === 'later') return <Notice text="This needs the latest database update and the business data file. Until then there is nothing to check." />;
  const x = d.data;
  return (
    <>
      <Segmented value={k} onChange={setK} options={[['posts', 'Posts to check'], ['companies', 'Companies'], ['numbers', 'Yearly numbers'], ['sources', 'Sources'], ['quality', 'Quality']]} />
      <ErrorText text={err || d.err} />{done ? <Text style={{ color: c.gain, fontWeight: '700' }}>{done}</Text> : null}
      {!x ? <Shimmer width="100%" height={160} radius={12} /> : k === 'posts' ? (
        <>
          <Segmented value={st} onChange={setSt} options={[['pending', 'Waiting'], ['approved', 'Published'], ['rejected', 'Rejected']]} />
          {x.p.length === 0 ? <Empty title={st === 'pending' ? 'Nothing waiting' : 'Nothing here'} body="Posts arrive here from the import file. Members see a post only after you approve it." /> : x.p.map((p) => (
            <Card key={p.id} style={{ gap: sp.sm }}>
              <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'center' }}><Text style={{ color: c.faint, fontSize: 12.5, flex: 1 }}>{archiveDate(p.event_date, p.date_precision)} · {p.category}</Text><Badge label={PROOF[p.verification_status] ?? p.verification_status} tone={p.verification_status === 'multiple_sources' || p.verification_status === 'officially_verified' ? 'gain' : 'caution'} /></View>
              <Text style={{ color: c.ink, fontWeight: '800' }}>{p.headline}</Text><Text style={{ color: c.muted }}>{p.summary}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>Bengaluru: {p.company?.location_evidence || 'no evidence'}</Text>
              <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
                <Button title="Open source" size="sm" kind="secondary" onPress={() => open(p.source_url)} />
                {st !== 'approved' ? <Button title="Approve" size="sm" onPress={async () => say(await rpcOk('bi_review_post', { p_post: p.id, p_approve: true, p_note: '' }), 'Published in the archive.')} /> : null}
                {st !== 'rejected' ? <Button title={st === 'approved' ? 'Take down' : 'Reject'} size="sm" kind="danger" onPress={() => { setF({ headline: '', summary: '', why: '' }); setErr(null); setNo(p); }} /> : null}
                <Button title="Correct" size="sm" kind="secondary" onPress={() => { setF({ headline: p.headline, summary: p.summary, why: '' }); setErr(null); setEd(p); }} />
              </View>
            </Card>
          ))}
        </>
      ) : k === 'companies' ? (
        <>
          <TextInput value={typed} onChangeText={setTyped} onSubmitEditing={() => setQ(typed)} onBlur={() => setQ(typed)} placeholder="Search companies" placeholderTextColor={c.faint} accessibilityLabel="Search business data" style={{ minHeight: 46, borderRadius: r.sm + 2, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
          {(x.ql?.possible_doubles ?? []).map((g) => <Card key={g.ids.join()} style={{ gap: 6 }}><Text style={{ color: c.caution }}>Possible double: {g.name} ({g.ids.length} records)</Text><TextAction label="Merge into the first one" style={{ color: c.loss, fontWeight: '600' }} onPress={async () => { for (const id of g.ids.slice(1)) { const e = await rpcOk('bi_merge_companies', { p_keep: g.ids[0], p_drop: id, p_note: 'Same company twice' }); if (e) return say(e, ''); } say(null, 'Merged. All events were kept.'); }} /></Card>)}
          <Card style={{ gap: 0 }}>{x.co.length === 0 ? <Text style={{ color: c.faint }}>No company matches.</Text> : x.co.map((p, i) => <ListRow key={p.id} first={i === 0} title={p.company_name} subtitle={[p.industry, p.cin ?? 'no CIN found', p.incorporation_date ? `registered ${p.incorporation_date}` : p.founded_year ? `founded ${p.founded_year}` : '', p.location_type.replace(/_/g, ' '), PROOF[p.verification_status], p.publication_status].filter(Boolean).join(' · ')} onPress={() => open(p.source_url)}
            right={p.publication_status !== 'archived' ? <TextAction label="Archive" style={{ color: c.loss, fontSize: 12.5, fontWeight: '600' }} onPress={async () => { const res = await supabase.from('bi_companies').update({ publication_status: 'archived' }).eq('id', p.id).select('id'); say(res.error ? errorText(res.error) : null, 'Hidden from members.'); }} /> : undefined} />)}</Card>
        </>
      ) : k === 'numbers' ? (
        <Card style={{ gap: 0 }}>{x.s.map((p, i) => <ListRow key={p.id} first={i === 0} title={`${p.year}: ${p.metric_name}, ${Number(p.metric_value).toLocaleString('en-IN')} ${p.metric_unit}`} subtitle={`${p.geography} · ${p.reporting_period} · ${PROOF[p.verification_status]} · ${p.publication_status}`} onPress={() => open(p.source_url)}
          right={<TextAction confirm={false} label={p.publication_status === 'approved' ? 'Take down' : 'Approve'} style={{ color: p.publication_status === 'approved' ? c.loss : c.gain, fontSize: 12.5, fontWeight: '700' }} onPress={async () => { const res = await supabase.from('bi_annual_statistics').update({ publication_status: p.publication_status === 'approved' ? 'pending' : 'approved' }).eq('id', p.id).select('id'); say(res.error ? errorText(res.error) : null, 'Saved.'); }} />} />)}</Card>
      ) : k === 'sources' ? (
        <Card style={{ gap: 0 }}>{x.so.map((p, i) => <ListRow key={p.id} first={i === 0} title={p.source_name} subtitle={`${p.licence_name} · business use: ${p.commercial_reuse_allowed === null ? 'not clear, ask a lawyer' : p.commercial_reuse_allowed ? 'allowed' : 'not allowed'} · ${p.usage_restrictions} ${p.notes}`} onPress={() => open(p.source_url)} right={<Badge label={p.commercial_reuse_allowed ? 'Open' : p.commercial_reuse_allowed === null ? 'Unclear' : 'Closed'} tone={p.commercial_reuse_allowed ? 'gain' : 'caution'} />} />)}</Card>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>{([['Companies', 'companies'], ['With a CIN', 'with_cin'], ['Place not confirmed', 'location_not_confirmed'], ['Events', 'events'], ['Events without a date', 'events_without_date'], ['Funding rounds', 'funding'], ['Waiting', 'posts_pending'], ['Published', 'posts_approved'], ['Reuse not clear', 'sources_reuse_unclear']] as const).map(([l, key]) => <StatTile key={key} label={l} value={String(x.ql?.[key] ?? '—')} />)}</View>
          <Card style={{ gap: 0 }}>{Object.entries(x.ql?.by_year ?? {}).map(([y, v], i) => <ListRow key={y} first={i === 0} title={y} value={`${v} events`} />)}</Card>
          <Card style={{ gap: 0 }}>{x.im.map((p, i) => <ListRow key={p.id} first={i === 0} title={p.source} subtitle={`${ago(p.collected_on)} · found ${p.records_found}, imported ${p.imported}, rejected ${p.rejected}, to check by hand ${p.needs_review}, doubles ${p.duplicates}`} />)}</Card>
        </>
      )}
      <Sheet open={!!no} onClose={() => setNo(null)} title="Why not?" subtitle={no?.headline ?? ''}>
        <Field label="Reason (kept in the log)" value={f.why} onChangeText={(t) => setF({ ...f, why: t })} maxLength={200} /><ErrorText text={err} />
        <Button title="Confirm" kind="danger" disabled={f.why.trim().length < 3} onPress={async () => { const e = await rpcOk('bi_review_post', { p_post: no!.id, p_approve: false, p_note: f.why.trim() }); if (!e) setNo(null); say(e, 'Members do not see it.'); }} />
      </Sheet>
      <Sheet open={!!ed} onClose={() => setEd(null)} title="Correct this post" subtitle="Write only what the source says, in your own words.">
        <Field label="Headline" value={f.headline} onChangeText={(t) => setF({ ...f, headline: t })} maxLength={160} /><Field label="Summary" value={f.summary} onChangeText={(t) => setF({ ...f, summary: t })} multiline maxLength={600} /><ErrorText text={err} />
        <Button title="Save" disabled={f.headline.trim().length < 5 || f.summary.trim().length < 10} onPress={async () => { const res = await supabase.from('bi_feed_posts').update({ headline: f.headline.trim(), summary: f.summary.trim() }).eq('id', ed!.id).select('id'); const e = res.error ? errorText(res.error) : null; if (!e) setEd(null); say(e, 'Saved.'); }} />
      </Sheet>
    </>
  );
}
