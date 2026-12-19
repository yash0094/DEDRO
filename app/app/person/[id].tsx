import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Header } from '../../src/components/Header';
import { ProfileView } from '../../src/components/ProfileView';
import { Button, Empty, ErrorText, Screen, Shimmer } from '../../src/components/ui';
import { View } from 'react-native';
import { useAuth } from '../../src/lib/auth';
import { loadProfile } from '../../src/lib/profileData';
import { errorText, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { sp } from '../../src/theme';

/** Someone else's profile, with Connect / Message. */
export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const base = await loadProfile(String(id));
    const con = await supabase.from('connections').select('*').or(`and(requester_id.eq.${uid},addressee_id.eq.${id}),and(requester_id.eq.${id},addressee_id.eq.${uid})`).maybeSingle();
    const blk = await supabase.from('blocks').select('blocked_id').eq('blocked_id', String(id)).maybeSingle();
    return { ...base, con: con.data as { id: string; status: string; requester_id: string } | null, blocked: !!blk.data };
  }, [id, uid]);
  if (id === uid) { router.replace('/profile'); return null; }
  const con = d.data?.con;
  async function connect() {
    const { error } = await supabase.from('connections').insert({ addressee_id: id });
    if (error) setErr(errorText(error)); else d.reload();
  }
  async function toggleBlock() {
    const { error } = d.data?.blocked ? await supabase.from('blocks').delete().eq('blocked_id', String(id)) : await supabase.from('blocks').insert({ blocked_id: String(id) });
    if (error) setErr(errorText(error)); else d.reload();
  }
  async function accept() { const { error } = await supabase.from('connections').update({ status: 'accepted' }).eq('id', con!.id); if (error) setErr(errorText(error)); else d.reload(); }
  const actions = (
    <View style={{ flexDirection: 'row', gap: sp.sm }}>
      {!con ? <Button title="Connect" size="sm" onPress={connect} style={{ flex: 1 }} />
        : con.status === 'accepted' ? <Button title="Message" size="sm" onPress={() => router.push(`/messages/${id}`)} style={{ flex: 1 }} />
        : con.status === 'pending' && con.requester_id !== uid ? <Button title="Accept request" size="sm" onPress={accept} style={{ flex: 1 }} />
        : <Button title={con.status === 'pending' ? 'Request sent' : 'Not connected'} size="sm" kind="secondary" disabled onPress={() => {}} style={{ flex: 1 }} />}
      <Button title={d.data?.blocked ? 'Unblock' : 'Block'} size="sm" kind="secondary" onPress={toggleBlock} />
    </View>
  );
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={320} radius={12} /> : !d.data.profile ? <Empty title="Profile not found" body="This person may have deleted their account." />
        : <ProfileView own={false} p={d.data.profile} exp={d.data.exp} posts={d.data.posts} stats={d.data.stats} actions={actions} onChanged={d.reload} />}
    </Screen>
  );
}
