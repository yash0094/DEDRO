import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Header } from '../../src/components/Header';
import { InvestorCard } from '../../src/components/InvestorCard';
import { ReportLink } from '../../src/components/ReportLink';
import { ProfileView } from '../../src/components/ProfileView';
import { Button, Empty, ErrorText, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { loadProfile } from '../../src/lib/profileData';
import { errorText, supabase } from '../../src/lib/supabase';
import { useSeen } from '../../src/lib/recent';
import { useLoad } from '../../src/lib/useLoad';
import { connectState } from '../../src/lib/credo';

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
  useSeen(uid, 'person', id === uid ? undefined : id, d.data?.profile?.full_name);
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
  const state = connectState(con, uid);
  const onConnect = () => (state === 'incoming' ? accept() : state === 'connect' ? connect() : undefined);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={err || d.err} />
      {!d.data ? <Shimmer width="100%" height={320} radius={12} /> : !d.data.profile ? <Empty title="Profile not found" body="This person may have deleted their account." />
        : <><InvestorCard userId={String(id)} own={false} /><ProfileView own={false} p={d.data.profile} exp={d.data.exp} stats={d.data.stats} connect={{ state }} onConnect={onConnect} onChanged={d.reload} /></>}
      {d.data?.profile ? <Button title={d.data.blocked ? 'Unblock this person' : 'Block this person'} size="sm" kind="secondary" onPress={toggleBlock} /> : null}
      {d.data?.profile ? <ReportLink type="profile" id={String(id)} what="this person" label="Report this person" /> : null}
    </Screen>
  );
}
