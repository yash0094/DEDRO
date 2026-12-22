import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { ago, Avatar } from '../../src/components/kit';
import { TextAction } from '../../src/components/TextAction';
import { Badge, Button, Card, Empty, ErrorText, Field, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, rpcOk, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

type T = { id: string; parent_id: string | null; author_id: string; title: string; body: string; created_at: string; author: { full_name: string; avatar_path: string | null } | null };

/** One community: start discussions and reply in threads. Only members can post. */
export default function Community() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, profile } = useAuth();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [reply, setReply] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [cm, th, me, n, mo] = await Promise.all([
      supabase.from('communities').select('*').eq('id', id).maybeSingle(),
      supabase.from('threads').select('*, author:profiles(full_name,avatar_path)').eq('community_id', id).order('created_at'),
      supabase.from('community_members').select('user_id').eq('community_id', id).eq('user_id', uid),
      supabase.from('community_members').select('user_id', { count: 'exact', head: true }).eq('community_id', id),
      supabase.from('community_members').select('user_id').eq('community_id', id).eq('role', 'moderator'),   // before database update 0011 this is an error: no moderators yet
    ]);
    // Private communities, company channels and join requests (update 0017). Before it these all answer "nothing", and the page is as before.
    const [mine, asks, start] = await Promise.all([
      supabase.from('community_requests').select('community_id').eq('community_id', id).eq('user_id', uid),
      supabase.from('community_requests').select('user_id,note,created_at,p:profiles(full_name,avatar_path)').eq('community_id', id).neq('user_id', uid).order('created_at'),
      supabase.rpc('can_start_thread', { p: id }),
    ]);
    return { cm: cm.data, threads: rows(th) as unknown as T[], member: rows(me).length > 0, members: n.count ?? 0, mods: mo.error ? null : new Set((mo.data ?? []).map((x) => x.user_id as string)),
      asked: (mine.data ?? []).length > 0, asks: (asks.data ?? []) as unknown as { user_id: string; note: string; created_at: string; p: { full_name: string; avatar_path: string | null } | null }[], canStart: start.error ? true : start.data !== false };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  if (!d.data.cm) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Community not found" body="It may have been removed." /></Screen>;
  const top = d.data.threads.filter((x) => !x.parent_id).reverse();
  const replies = (pid: string) => d.data!.threads.filter((x) => x.parent_id === pid);
  const post = async (row: Record<string, unknown>, done: () => void) => { const { error } = await supabase.from('threads').insert({ community_id: id, ...row }); if (error) setErr(errorText(error)); else { done(); d.reload(); } };
  const join = async () => { const res = d.data!.member ? await supabase.from('community_members').delete().eq('community_id', id).eq('user_id', uid) : await supabase.from('community_members').insert({ community_id: id }); if (res.error) setErr(errorText(res.error)); else d.reload(); };
  const mods = d.data.mods, owner = d.data.cm.created_by === uid || profile?.role === 'admin';
  const closed = d.data.cm.visibility === 'private' && !d.data.member, channel = !!d.data.cm.company_id;
  const ask = async () => { const res = d.data!.asked ? await supabase.from('community_requests').delete().eq('community_id', id).eq('user_id', uid) : await supabase.from('community_requests').insert({ community_id: id }); if (res.error) setErr(errorText(res.error)); else d.reload(); };
  // The database decides; this only hides links that would be refused. A moderator cannot remove the owner's posts.
  const canRemove = (x: T) => x.author_id === uid || owner || (!!mods?.has(uid) && x.author_id !== d.data!.cm!.created_by);
  const Item = ({ x }: { x: T }) => (
    <View style={{ flexDirection: 'row', gap: sp.md }}>
      <Avatar name={x.author?.full_name ?? '?'} path={x.author?.avatar_path} size={32} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13.5 }} onPress={() => router.push(`/person/${x.author_id}`)}>{x.author?.full_name ?? 'Member'} <Text style={{ color: c.faint, fontWeight: '500' }}>· {ago(x.created_at)}{x.author_id === d.data!.cm!.created_by ? ' · owner' : mods?.has(x.author_id) ? ' · moderator' : ''}</Text></Text>
        {x.title ? <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }}>{x.title}</Text> : null}
        <Text style={{ color: c.muted, lineHeight: 20 }}>{x.body}</Text>
        <View style={{ flexDirection: 'row', gap: sp.md }}>
          {canRemove(x) ? <TextAction label={x.author_id === uid ? 'Delete' : 'Remove (moderator)'} style={{ color: c.faint, fontSize: 12 }} onPress={async () => { const res = await supabase.from('threads').delete().eq('id', x.id).select('id'); setErr(res.error ? errorText(res.error) : res.data?.length ? null : 'You are not allowed to remove this.'); d.reload(); }} /> : null}
          {owner && mods && x.author_id !== uid && x.author_id !== d.data!.cm!.created_by ? <TextAction label={mods.has(x.author_id) ? 'Remove as moderator' : 'Make moderator'} style={{ color: c.faint, fontSize: 12 }} onPress={async () => { setErr(await rpcOk('set_community_moderator', { p_community: id, p_user: x.author_id, p_on: !mods.has(x.author_id) })); d.reload(); }} /> : null}
        </View>
      </View>
    </View>
  );
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={d.data.cm.name} subtitle={closed ? `Private · ${d.data.cm.description}` : `${d.data.members} members · ${d.data.cm.description}`}>
        {closed ? <Button title={d.data.asked ? 'Asked · take back' : 'Ask to join'} size="sm" kind={d.data.asked ? 'secondary' : 'primary'} onPress={ask} />
          : <Button title={d.data.member ? 'Leave' : 'Join'} size="sm" kind={d.data.member ? 'secondary' : 'primary'} onPress={join} />}
      </PageTitle>
      {channel || d.data.cm.visibility === 'private' || d.data.cm.topic ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
          {channel ? <Badge label="Company channel" tone="blue" /> : null}
          {d.data.cm.visibility === 'private' ? <Badge label="🔒 Private" /> : null}
          {d.data.cm.topic ? <Badge label={d.data.cm.topic} /> : null}
          {channel ? <TextAction label="Open the company" confirm={false} style={{ color: c.amethystBright, fontSize: 12.5, fontWeight: '600' }} onPress={() => router.push(`/company/${d.data!.cm!.company_id}`)} /> : null}
        </View>
      ) : null}
      <ErrorText text={err} />
      {d.data.asks.length ? (
        <Card style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800' }}>Asking to join · {d.data.asks.length}</Text>
          {d.data.asks.map((a) => (
            <View key={a.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
              <Avatar name={a.p?.full_name ?? '?'} path={a.p?.avatar_path} size={32} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.ink, fontWeight: '600' }} onPress={() => router.push(`/person/${a.user_id}`)}>{a.p?.full_name ?? 'Member'}</Text>
                <Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={2}>{a.note ? `${a.note} · ` : ''}{ago(a.created_at)}</Text>
              </View>
              <Button title="Let in" size="sm" onPress={async () => { setErr(await rpcOk('answer_join_request', { p_community: id, p_user: a.user_id, p_yes: true })); d.reload(); }} />
              <Button title="Decline" size="sm" kind="secondary" onPress={async () => { setErr(await rpcOk('answer_join_request', { p_community: id, p_user: a.user_id, p_yes: false })); d.reload(); }} />
            </View>
          ))}
        </Card>
      ) : null}
      {closed ? <Notice text={d.data.asked ? 'You asked to join. The owner or a moderator will answer; you get a notification.' : 'This community is private. Only members read the discussions. Ask to join.'} /> : d.data.member && !d.data.canStart ? (
        <Notice text="Only the company's team starts discussions in this channel. You can reply to them." />
      ) : d.data.member ? (
        <Card style={{ gap: sp.sm }}>
          <Field label="Start a discussion" value={title} onChangeText={setTitle} maxLength={140} placeholder="Title" />
          <Field label="Details" value={body} onChangeText={setBody} multiline maxLength={3000} />
          <Button title="Post" size="sm" disabled={!body.trim()} onPress={() => post({ title: title.trim(), body: body.trim() }, () => { setTitle(''); setBody(''); })} />
        </Card>
      ) : <Notice text="Join to start discussions and reply." />}
      {closed ? null : top.length === 0 ? <Empty title="No discussions yet" body="Start the first one." /> : top.map((x) => (
        <Card key={x.id} style={{ gap: sp.md }}>
          <Item x={x} />
          {replies(x.id).map((y) => <View key={y.id} style={{ paddingLeft: sp.xl, borderLeftWidth: 0, borderLeftColor: c.lineSubtle, marginLeft: 14 }}><Item x={y} /></View>)}
          {d.data!.member ? (
            <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}><Field label="Reply" value={reply[x.id] ?? ''} onChangeText={(v) => setReply({ ...reply, [x.id]: v })} maxLength={3000} /></View>
              <Button title="Reply" size="sm" disabled={!(reply[x.id] ?? '').trim()} onPress={() => post({ parent_id: x.id, body: reply[x.id].trim() }, () => setReply({ ...reply, [x.id]: '' }))} />
            </View>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
