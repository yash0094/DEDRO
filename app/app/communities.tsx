import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Sheet } from '../src/components/kit';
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
  const [f, setF] = useState({ name: '', description: '' });
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [cs, ms] = await Promise.all([supabase.from('communities').select('id,name,description,community_members(count)').order('created_at', { ascending: false }), supabase.from('community_members').select('community_id').eq('user_id', uid)]);
    return { list: rows(cs) as unknown as { id: string; name: string; description: string; community_members: { count: number }[] }[], mine: new Set(rows(ms).map((x) => x.community_id as string)) };
  }, [uid]);
  const shown = (d.data?.list ?? []).filter((x) => !q.trim() || `${x.name} ${x.description}`.toLowerCase().includes(q.trim().toLowerCase()));
  const act = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else d.reload(); };
  async function create() {
    const { data, error } = await supabase.from('communities').insert(f).select('id').single();
    if (error) return setErr(errorText(error));
    await supabase.from('community_members').insert({ community_id: data.id });
    setMake(false); router.push(`/community/${data.id}`);
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Communities" subtitle="Join groups and talk in threads.">{!isGuest ? <Button title="Create a community" size="sm" onPress={() => setMake(true)} /> : null}</PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search communities" placeholderTextColor={c.faint} accessibilityLabel="Search communities"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : shown.length === 0 ? <Empty title="No communities yet" body="Start one for your college, city or industry." /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
          {shown.map((x) => {
            const joined = d.data!.mine.has(x.id);
            return (
              <Card key={x.id} style={{ flexBasis: 260, flexGrow: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15.5, flex: 1 }} onPress={() => router.push(`/community/${x.id}`)}>{x.name}</Text>
                  {joined ? <Badge label="Joined" tone="gain" /> : null}
                </View>
                <Text style={{ color: c.muted }} numberOfLines={2}>{x.description || 'No description.'}</Text>
                <Text style={{ color: c.faint, fontSize: 12 }}>{x.community_members?.[0]?.count ?? 0} members</Text>
                <View style={{ flexDirection: 'row', gap: sp.sm }}>
                  <Button title="Open" size="sm" kind="secondary" onPress={() => router.push(`/community/${x.id}`)} style={{ flex: 1 }} />
                  <Button title={joined ? 'Leave' : 'Join'} size="sm" kind={joined ? 'secondary' : 'primary'} style={{ flex: 1 }}
                    onPress={() => act(joined ? supabase.from('community_members').delete().eq('community_id', x.id).eq('user_id', uid) : supabase.from('community_members').insert({ community_id: x.id }))} />
                </View>
              </Card>
            );
          })}
        </View>
      )}
      <Sheet open={make} onClose={() => setMake(false)} title="New community">
        <Field label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} maxLength={60} />
        <Field label="What is it about?" value={f.description} onChangeText={(v) => setF({ ...f, description: v })} multiline maxLength={500} />
        <ErrorText text={err} />
        <Button title="Create" disabled={f.name.trim().length < 3} onPress={create} />
      </Sheet>
    </Screen>
  );
}
