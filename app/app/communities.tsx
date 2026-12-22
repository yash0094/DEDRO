import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

/** Groups people can join, with threaded discussions. */
export default function Communities() {
  const { uid, isGuest } = useAuth();
  const [q, setQ] = useState('');
  const [make, setMake] = useState(false);
  const [f, setF] = useState({ name: '', description: '', visibility: 'public' as 'public' | 'private', topic: '' });
  const [topic, setTopic] = useState('');
  const [err, setErr] = useState<string | null>(null);
  type C = { id: string; name: string; description: string; visibility?: 'public' | 'private'; topic?: string; company_id?: string | null; community_members: { count: number }[] };
  const d = useLoad(async () => {
    // Private communities, topics and company channels come with database update 0016; before it, the old list still shows.
    let cs: { data: unknown; error: unknown } = await supabase.from('communities').select('id,name,description,visibility,topic,company_id,community_members(count)').order('created_at', { ascending: false });
    if (cs.error) cs = await supabase.from('communities').select('id,name,description,community_members(count)').order('created_at', { ascending: false });
    const [ms, rq] = await Promise.all([supabase.from('community_members').select('community_id').eq('user_id', uid), supabase.from('community_requests').select('community_id').eq('user_id', uid)]);
    return { list: rows(cs) as unknown as C[], mine: new Set(rows(ms).map((x) => x.community_id as string)), asked: new Set((rq.data ?? []).map((x) => x.community_id as string)) };
  }, [uid]);
  const topics = [...new Set((d.data?.list ?? []).map((x) => x.topic?.trim()).filter((x): x is string => !!x))].slice(0, 8);
  const shown = (d.data?.list ?? []).filter((x) => (!topic || x.topic === topic) && (!q.trim() || `${x.name} ${x.description} ${x.topic ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())));
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else d.reload(); };
  async function create() {
    const row = f.visibility === 'private' || f.topic.trim() ? { ...f, topic: f.topic.trim() } : { name: f.name, description: f.description };
    const { data, error } = await supabase.from('communities').insert(row).select('id').single();
    if (error) return setErr(errorText(error));
    await supabase.from('community_members').insert({ community_id: data.id });
    setMake(false); router.push(`/community/${data.id}`);
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Communities" subtitle="Join groups and talk in threads.">{!isGuest ? <Button title="Create a community" size="sm" onPress={() => setMake(true)} /> : null}</PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search communities" placeholderTextColor={c.faint} accessibilityLabel="Search communities"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      {topics.length ? <Pills options={[['', 'All'], ...topics.map((t) => [t, t] as [string, string])]} value={topic} onChange={setTopic} /> : null}
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : shown.length === 0 ? <Empty title="No communities yet" body="Start one for your college, city or industry." /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
          {shown.map((x) => {
            const joined = d.data!.mine.has(x.id), closed = x.visibility === 'private' && !joined, asked = d.data!.asked.has(x.id);
            return (
              <Card key={x.id} style={{ flexBasis: 260, flexGrow: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15.5, flex: 1 }} onPress={() => router.push(`/community/${x.id}`)}>{x.name}</Text>
                  {x.company_id ? <Badge label="Channel" tone="blue" /> : null}
                  {x.visibility === 'private' ? <Badge label="🔒 Private" /> : null}
                  {joined ? <Badge label="Joined" tone="gain" /> : null}
                </View>
                <Text style={{ color: c.muted }} numberOfLines={2}>{x.description || 'No description.'}</Text>
                <Text style={{ color: c.faint, fontSize: 12 }}>{closed ? 'Members only' : `${x.community_members?.[0]?.count ?? 0} members`}{x.topic ? ` · ${x.topic}` : ''}</Text>
                <View style={{ flexDirection: 'row', gap: sp.sm }}>
                  <Button title="Open" size="sm" kind="secondary" onPress={() => router.push(`/community/${x.id}`)} style={{ flex: 1 }} />
                  {closed ? (
                    <Button title={asked ? 'Asked · take back' : 'Ask to join'} size="sm" kind={asked ? 'secondary' : 'primary'} style={{ flex: 1 }} disabled={isGuest}
                      onPress={() => act(asked ? supabase.from('community_requests').delete().eq('community_id', x.id).eq('user_id', uid) : supabase.from('community_requests').insert({ community_id: x.id }))} />
                  ) : (
                    <Button title={joined ? 'Leave' : 'Join'} size="sm" kind={joined ? 'secondary' : 'primary'} style={{ flex: 1 }}
                      onPress={() => act(joined ? supabase.from('community_members').delete().eq('community_id', x.id).eq('user_id', uid) : supabase.from('community_members').insert({ community_id: x.id }))} />
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}
      <Sheet open={make} onClose={() => setMake(false)} title="New community">
        <Field label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={60} />
        <Field label="What is it about?" value={f.description} onChangeText={(v) => setF({ ...f, description: v })} multiline maxLength={500} />
        <Field label="Topic (optional)" value={f.topic} onChangeText={(v) => setF({ ...f, topic: v })} maxLength={40} placeholder="For example: Fintech, Bengaluru, Students" />
        <Pills options={[['public', 'Public: anyone can join'], ['private', 'Private: people ask to join']]} value={f.visibility} onChange={(v) => setF({ ...f, visibility: v as 'public' | 'private' })} />
        {f.visibility === 'private' ? <Text style={{ color: c.faint, fontSize: 12.5 }}>Everyone sees the name and description. Only members read the discussions. You (and moderators) say yes to each request.</Text> : null}
        <ErrorText text={err} />
        <Button title="Create" disabled={f.name.trim().length < 3} onPress={create} />
      </Sheet>
    </Screen>
  );
}
