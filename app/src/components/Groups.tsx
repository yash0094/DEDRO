import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useUserId } from '../lib/auth';
import { needsPremium, usePremium } from '../lib/premium';
import { hasAcceptedTerms } from '../lib/safety';
import { errorText, supabase } from '../lib/supabase';
import type { Community } from '../lib/types';
import { c } from '../theme';
import { Button, Card, Empty, ErrorText, Field, Loading } from './ui';
import { GuestNotice, useIsGuest } from './GuestNotice';

/** Communities (Discord-style groups): browse, join, create. */
export function Groups() {
  const uid = useUserId();
  const isGuest = useIsGuest();
  const { premium } = usePremium();
  const [list, setList] = useState<Community[] | null>(null);
  const [mine, setMine] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const term = q.trim().replace(/[%,()]/g, ' ');
    let query = supabase.from('communities').select('*').order('member_count', { ascending: false }).order('created_at', { ascending: false }).limit(40);
    if (term) query = query.ilike('name', `%${term}%`);
    const [cs, ms] = await Promise.all([query, supabase.from('community_members').select('community_id').eq('user_id', uid)]);
    if (cs.error || ms.error) return setErr(errorText(cs.error || ms.error));
    setList((cs.data as Community[]) ?? []);
    setMine(new Set((ms.data ?? []).map((m) => m.community_id as string)));
  }, [q, uid]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  async function join(cm: Community) {
    setErr(null);
    // Joining someone else's community is a Premium action (visible now, enforced later).
    if (needsPremium(premium)) return router.push('/premium');
    if (!(await hasAcceptedTerms(uid))) return router.push('/terms');
    const { error } = await supabase.from('community_members').insert({ community_id: cm.id });
    if (error) return setErr(errorText(error));
    load();
  }

  async function create() {
    setBusy(true); setErr(null);
    if (!(await hasAcceptedTerms(uid))) { setBusy(false); return router.push('/terms'); }
    const { data, error } = await supabase.from('communities').insert({ name: name.trim(), description: desc.trim() }).select('id').single();
    setBusy(false);
    if (error) return setErr(error.code === '23505' ? 'A community with this name already exists. Try another name.' : errorText(error));
    setName(''); setDesc(''); setCreating(false);
    router.push(`/group/${data.id}`);
  }

  const mineList = (list ?? []).filter((x) => mine.has(x.id));
  const others = (list ?? []).filter((x) => !mine.has(x.id));
  const row = (cm: Community, joined: boolean) => (
    <Card key={cm.id}>
      <Text style={{ color: c.ink, fontSize: 15.5, fontWeight: '700' }}>{cm.name}</Text>
      {cm.description ? <Text style={{ color: c.muted, lineHeight: 18.5 }}>{cm.description}</Text> : null}
      <Text style={{ color: c.muted }}>{cm.member_count} {cm.member_count === 1 ? 'member' : 'members'}</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Open" onPress={() => router.push(`/group/${cm.id}`)} style={{ flex: 1 }} />
        {!joined && !isGuest ? <Button title={needsPremium(premium) ? '🔒 Join (Premium)' : 'Join'} kind="ghost" onPress={() => join(cm)} style={{ flex: 1 }} /> : null}
      </View>
    </Card>
  );

  return (
    <View style={{ gap: 12 }}>
      {isGuest ? <GuestNotice what="create or join communities" /> : creating ? (
        <Card>
          <Text style={{ color: c.ink, fontWeight: '700' }}>Create a community</Text>
          <Field label="Name" value={name} onChangeText={setName} maxLength={40} placeholder="e.g. Bannerghatta Road Founders" />
          <Field label="What is it about?" value={desc} onChangeText={setDesc} multiline maxLength={300} hint={`${desc.length}/300`} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Create" onPress={create} busy={busy} disabled={name.trim().length < 3} style={{ flex: 1 }} />
            <Button title="Cancel" kind="ghost" onPress={() => setCreating(false)} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : <Button title="Create a community" onPress={() => setCreating(true)} />}
      <Field label="Search communities" value={q} onChangeText={setQ} placeholder="Type a name" />
      <ErrorText text={err} />
      {list === null ? <Loading /> : list.length === 0 ? (
        <Empty title={q ? 'No community found' : 'No communities yet'} body={q ? 'Try another name, or create it.' : 'Create the first one for your college, city or interest.'} />
      ) : (
        <>
          {mineList.length ? <Text style={{ color: c.muted, fontWeight: '600' }}>Your communities</Text> : null}
          {mineList.map((x) => row(x, true))}
          {others.length ? <Text style={{ color: c.muted, fontWeight: '600' }}>{mineList.length ? 'Discover' : 'All communities'}</Text> : null}
          {others.map((x) => row(x, false))}
        </>
      )}
    </View>
  );
}
