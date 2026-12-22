import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Avatar } from '../../src/components/kit';
import { Button, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, r, sp } from '../../src/theme';

type P = { id: string; full_name: string; avatar_path: string | null; headline: string | null };

/** Start a group chat with some of your connections (update 0016). You become its owner. */
export default function NewGroup() {
  const { uid, isGuest } = useAuth();
  const [title, setTitle] = useState('');
  const [about, setAbout] = useState('');
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const cn = rows(await supabase.from('connections').select('requester_id,addressee_id').eq('status', 'accepted').limit(500)) as { requester_id: string; addressee_id: string }[];
    const ids = [...new Set(cn.flatMap((x) => [x.requester_id, x.addressee_id]))].filter((x) => x !== uid).slice(0, 300);
    return ids.length ? (rows(await supabase.from('profiles').select('id,full_name,avatar_path,headline').in('id', ids).order('full_name')) as P[]) : [];
  }, [uid]);
  const shown = (d.data ?? []).filter((p) => !q.trim() || `${p.full_name} ${p.headline ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  async function create() {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.rpc('create_group', { p_title: title.trim(), p_members: [...pick], p_about: about.trim() });
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.replace(`/messages/group/${data}`);
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="New group" subtitle="Choose connections to chat with together. You can add more people later." />
      {isGuest ? <Notice text="Guests can read only. Sign in with email or Google to start a group." /> : null}
      <Card style={{ gap: sp.sm }}>
        <Field label="Group name" value={title} onChangeText={setTitle} maxLength={80} placeholder="For example: Seed round, Koramangala founders" />
        <Field label="About (optional)" value={about} onChangeText={setAbout} maxLength={300} multiline />
      </Card>
      <Text style={{ color: c.ink, fontWeight: '800' }}>People · {pick.size} chosen</Text>
      <TextInput value={q} onChangeText={setQ} placeholder="Search your connections" placeholderTextColor={c.faint} accessibilityLabel="Search your connections"
        style={{ minHeight: 46, borderRadius: r.sm + 2, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : d.data.length === 0 ? <Empty title="No connections yet" body="Connect with people first, then start a group with them." /> : (
        <Card style={{ gap: 2, paddingVertical: sp.sm }}>
          {shown.map((p) => {
            const on = pick.has(p.id);
            return (
              <Pressable key={p.id} onPress={() => { const n = new Set(pick); if (on) n.delete(p.id); else n.add(p.id); setPick(n); }} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={p.full_name}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingVertical: 8, paddingHorizontal: 4, borderRadius: r.sm, backgroundColor: pressed ? c.elevated : on ? c.active : 'transparent' })}>
                <Avatar name={p.full_name} path={p.avatar_path} size={34} />
                <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '600' }}>{p.full_name}</Text>{p.headline ? <Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={1}>{p.headline}</Text> : null}</View>
                <Text style={{ color: on ? c.amethystBright : c.faint, fontWeight: '800', fontSize: 16 }}>{on ? '✓' : '+'}</Text>
              </Pressable>
            );
          })}
          {shown.length === 0 ? <Text style={{ color: c.faint, padding: sp.sm }}>No one matches.</Text> : null}
        </Card>
      )}
      <ErrorText text={err || d.err} />
      <Button title="Create group" busy={busy} disabled={isGuest || title.trim().length < 2 || pick.size === 0} onPress={create} />
    </Screen>
  );
}
