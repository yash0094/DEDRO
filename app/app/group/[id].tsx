import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { IdeasFeed } from '../../src/components/IdeasFeed';
import { Button, Card, ErrorText, Loading, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { needsPremium, usePremium } from '../../src/lib/premium';
import { hasAcceptedTerms } from '../../src/lib/safety';
import { errorText, supabase } from '../../src/lib/supabase';
import type { Community } from '../../src/lib/types';
import { c } from '../../src/theme';

export default function GroupPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const { premium } = usePremium();
  const [cm, setCm] = useState<Community | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([
      supabase.from('communities').select('*').eq('id', id).maybeSingle(),
      supabase.from('community_members').select('role').eq('community_id', id).eq('user_id', uid).maybeSingle(),
    ]);
    if (a.error || b.error) return setErr(errorText(a.error || b.error));
    if (!a.data) return setGone(true);
    setCm(a.data as Community);
    setRole((b.data?.role as string) ?? null);
  }, [id, uid]);

  useEffect(() => { load(); }, [load]);

  async function join() {
    if (needsPremium(premium)) return router.push('/premium');
    if (!(await hasAcceptedTerms(uid))) return router.push('/terms');
    setBusy(true); setErr(null);
    const { error } = await supabase.from('community_members').insert({ community_id: id });
    setBusy(false);
    if (error) return setErr(errorText(error));
    load();
  }
  async function leave() {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('community_members').delete().eq('community_id', id).eq('user_id', uid);
    setBusy(false);
    if (error) return setErr(errorText(error));
    load();
  }
  async function remove() {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('communities').delete().eq('id', id);
    setBusy(false);
    if (error) return setErr(errorText(error));
    router.replace('/community');
  }

  if (gone) return <Screen header={<Header variant="inner" title="Community" />} withNav={false}><Text style={{ color: c.muted }}>This community no longer exists.</Text></Screen>;
  if (!cm) return <Screen header={<Header variant="inner" title="Community" />} withNav={false}><ErrorText text={err} /><Loading /></Screen>;

  return (
    <Screen header={<Header variant="inner" title={cm.name} />} withNav={false}>
      <Card>
        {cm.description ? <Text style={{ color: c.ink, lineHeight: 19.5 }}>{cm.description}</Text> : null}
        <Text style={{ color: c.muted }}>{cm.member_count} {cm.member_count === 1 ? 'member' : 'members'}{role ? ` · You are ${role === 'owner' ? 'the owner' : role === 'mod' ? 'a moderator' : 'a member'}` : ''}</Text>
        {role === null ? <Button title={needsPremium(premium) ? '🔒 Join (Premium)' : 'Join this community'} onPress={join} busy={busy} />
          : role === 'owner' ? (sure
            ? <View style={{ gap: 8 }}>
                <Text style={{ color: c.ink }}>Delete this community and all its posts? This cannot be undone.</Text>
                <Button title="Yes, delete it" kind="danger" onPress={remove} busy={busy} />
                <Button title="Keep it" kind="ghost" onPress={() => setSure(false)} />
              </View>
            : <Button title="Delete community" kind="ghost" onPress={() => setSure(true)} />)
          : <Button title="Leave community" kind="ghost" onPress={leave} busy={busy} />}
      </Card>
      <ErrorText text={err} />
      <IdeasFeed communityId={id} canPostHere={role !== null} canModerate={role === 'owner' || role === 'mod'} />
    </Screen>
  );
}
