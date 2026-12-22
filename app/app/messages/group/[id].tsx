import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bubble, Composer, MessageMenu, ReportMessage } from '../../../src/components/ChatParts';
import { Header } from '../../../src/components/Header';
import { Avatar, dayTime, Pills, Progress, Sheet } from '../../../src/components/kit';
import { TextAction } from '../../../src/components/TextAction';
import { Badge, Button, Empty, ErrorText, Field, Notice } from '../../../src/components/ui';
import { useAuth } from '../../../src/lib/auth';
import { uploadChatFile, type ChatMsg, type Outgoing, type Reaction } from '../../../src/lib/chat';
import { errorText, rpcOk, supabase } from '../../../src/lib/supabase';
import { rows, useLoad } from '../../../src/lib/useLoad';
import { c, MAX_W, sp } from '../../../src/theme';

const PAGE = 200;
type Conv = { id: string; title: string; about: string; only_admins_post: boolean; created_by: string | null };
type Member = { user_id: string; role: 'owner' | 'admin' | 'member'; last_read_at: string; muted: boolean; joined_at: string; p: { full_name: string; avatar_path: string | null } | null };
type Poll = { message_id: string; options: string[]; multiple: boolean; closes_at: string | null };
type Vote = { message_id: string; user_id: string; option: number };
const chunks = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** A group chat (update 0016): names on messages, replies, reactions, polls, files, voice and video messages. New messages arrive every few seconds. */
export default function GroupChat() {
  const { id, m: jump } = useLocalSearchParams<{ id: string; m?: string }>();
  const { uid, isGuest } = useAuth();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const spots = useRef<Record<string, number>>({});
  const [take, setTake] = useState(PAGE);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [replying, setReplying] = useState<ChatMsg | null>(null);
  const [menu, setMenu] = useState<ChatMsg | null>(null);
  const [reporting, setReporting] = useState<ChatMsg | null>(null);
  const [people, setPeople] = useState(false);
  const [poll, setPoll] = useState(false);
  const [lit, setLit] = useState<string | null>(jump ?? null);

  const extras = async (ids: string[], pollIds: string[]) => {
    const [re, po, vo] = await Promise.all([
      Promise.all(chunks(ids, 100).map((x) => supabase.from('chat_reactions').select('id,user_id,emoji,group_message_id').in('group_message_id', x))),
      pollIds.length ? supabase.from('chat_polls').select('*').in('message_id', pollIds) : Promise.resolve({ data: [], error: null }),
      pollIds.length ? supabase.from('chat_poll_votes').select('message_id,user_id,option').in('message_id', pollIds) : Promise.resolve({ data: [], error: null }),
    ]);
    return { reactions: re.flatMap((x) => (x.data ?? []) as Reaction[]), polls: (po.data ?? []) as Poll[], votes: (vo.data ?? []) as Vote[] };
  };
  const d = useLoad(async () => {
    const [cv, ms, gm] = await Promise.all([
      supabase.from('conversations').select('id,title,about,only_admins_post,created_by').eq('id', id).maybeSingle(),
      supabase.from('conversation_members').select('user_id,role,last_read_at,muted,joined_at,p:profiles!conversation_members_user_id_fkey(full_name,avatar_path)').eq('conversation_id', id).order('joined_at'),
      supabase.from('group_messages').select('*').eq('conversation_id', id).order('created_at', { ascending: false }).order('id').limit(take),
    ]);
    if (cv.error) throw cv.error;
    const list = (rows(gm) as ChatMsg[]).reverse();
    const x = await extras(list.map((y) => y.id), list.filter((y) => y.kind === 'poll').map((y) => y.id));
    return { conv: cv.data as Conv | null, members: rows(ms) as unknown as Member[], list, more: list.length >= take, ...x };
  }, [id, uid, take]);

  const me = d.data?.members.find((x) => x.user_id === uid);
  const admin = me?.role === 'owner' || me?.role === 'admin';
  // Mark the group as read when something newer than your last visit is on screen.
  const newest = d.data?.list[d.data.list.length - 1];
  useEffect(() => {
    if (!me || !newest || newest.created_at <= me.last_read_at) return;
    supabase.from('conversation_members').update({ last_read_at: new Date().toISOString() }).eq('conversation_id', id).eq('user_id', uid).then(() => {});
  }, [newest?.id, me?.last_read_at, id, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // While the group is open: the last 30 messages, and reactions and votes on the last 60, every 4 seconds.
  const tail = useCallback(async () => {
    const res = await supabase.from('group_messages').select('*').eq('conversation_id', id).order('created_at', { ascending: false }).order('id').limit(30);
    if (res.error || !res.data) return;
    const fresh = (res.data as ChatMsg[]).reverse();
    d.setData((old) => {
      if (!old) return old;
      const by = new Map(old.list.map((x) => [x.id, x])); for (const x of fresh) by.set(x.id, x);
      // A message deleted by someone else disappears too (only within the newest 30, which is what was asked again).
      const since = fresh.length >= 30 ? fresh[0].created_at : '';
      const list = [...by.values()].filter((x) => x.created_at < since || fresh.some((f) => f.id === x.id)).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
      return { ...old, list };
    });
    const recent = [...new Map([...(d.data?.list ?? []), ...fresh].map((x) => [x.id, x])).values()].slice(-60);
    const x = await extras(recent.map((y) => y.id), recent.filter((y) => y.kind === 'poll').map((y) => y.id));
    const ids = new Set(recent.map((y) => y.id));
    d.setData((old) => old && ({ ...old,
      reactions: [...old.reactions.filter((r) => !ids.has(r.group_message_id ?? '')), ...x.reactions],
      polls: [...old.polls.filter((p) => !ids.has(p.message_id)), ...x.polls],
      votes: [...old.votes.filter((v) => !ids.has(v.message_id)), ...x.votes] }));
  }, [id, d.data?.list.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(tail, 4000); return () => clearInterval(t); }, [tail]);
  const last = newest?.id;
  useEffect(() => { if (lit && spots.current[lit] != null) return; setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [last]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!lit) return; const t = setTimeout(() => { const y = spots.current[lit]; if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 80), animated: true }); }, 300); const off = setTimeout(() => setLit(null), 4000); return () => { clearTimeout(t); clearTimeout(off); }; }, [lit, d.data?.list.length]);

  const nameOf = (u: string) => (u === uid ? 'You' : d.data?.members.find((x) => x.user_id === u)?.p?.full_name ?? 'Former member');
  async function send(file?: Outgoing) {
    const body = text.trim(); if (!body && !file) return;
    setBusy(true); setErr(null);
    try {
      const row: Record<string, unknown> = { conversation_id: id, body: file ? '' : body, reply_to: replying?.id ?? null };
      if (file) Object.assign(row, { file_path: await uploadChatFile(uid, file), file_kind: file.kind, file_name: file.name.slice(-120), file_size: file.size, file_seconds: file.seconds ?? null });
      const { error } = await supabase.from('group_messages').insert(row);
      if (error) throw error;
      if (!file) setText(''); setReplying(null); await tail();
    } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  }
  const react = async (m: ChatMsg, emoji: string, mine?: boolean) => {
    const had = mine ?? d.data?.reactions.some((r) => r.group_message_id === m.id && r.user_id === uid && r.emoji === emoji);
    const res = had ? await supabase.from('chat_reactions').delete().eq('group_message_id', m.id).eq('user_id', uid).eq('emoji', emoji) : await supabase.from('chat_reactions').insert({ group_message_id: m.id, emoji });
    if (res.error) setErr(errorText(res.error)); else tail();
  };
  const remove = async (m: ChatMsg) => {
    const res = await supabase.from('group_messages').delete().eq('id', m.id).select('id');
    if (res.error || !res.data?.length) return setErr(res.error ? errorText(res.error) : 'That message could not be deleted.');
    d.setData((old) => old && ({ ...old, list: old.list.filter((x) => x.id !== m.id) }));
  };

  if (!d.data) return <View style={{ flex: 1, backgroundColor: c.obsidian }}><View style={{ paddingTop: insets.top, backgroundColor: c.midnight }}><Header variant="inner" /></View><ErrorText text={d.err} /></View>;
  if (!d.data.conv || !me) return (
    <View style={{ flex: 1, backgroundColor: c.obsidian }}><View style={{ paddingTop: insets.top, backgroundColor: c.midnight }}><Header variant="inner" /></View>
      <View style={{ padding: sp.xl }}><Empty title="Group not found" body="You may have left it, or it was removed." /></View></View>
  );
  const { conv, members, list } = d.data;
  const blocked = isGuest ? 'Guests can read only. Sign in to write.' : conv.only_admins_post && !admin ? 'Only the group admins can post here.' : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.obsidian }}>
      <View style={{ paddingTop: insets.top, backgroundColor: c.midnight }}><Header variant="inner" /></View>
      <Pressable onPress={() => setPeople(true)} accessibilityRole="button" accessibilityLabel={`${conv.title}, ${members.length} people. Open the group details`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.lg, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        <Avatar name={conv.title} size={38} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{conv.title}</Text>
          <Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={1}>{members.length} people{me.muted ? ' · muted' : ''}{conv.only_admins_post ? ' · only admins post' : ''} · Group details</Text>
        </View>
      </Pressable>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: sp.lg, gap: sp.sm, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        {d.data.more ? <Button title="Show earlier messages" size="sm" kind="secondary" style={{ alignSelf: 'center' }} onPress={() => setTake(take + PAGE)} /> : null}
        {list.map((m, i) => {
          if (m.kind === 'system') return <Text key={m.id} style={{ color: c.faint, fontSize: 12, textAlign: 'center', marginVertical: 4 }}>{m.body} · {dayTime(m.created_at)}</Text>;
          const mine = m.sender_id === uid, prev = list[i - 1];
          const showName = !mine && (!prev || prev.sender_id !== m.sender_id || prev.kind === 'system');
          const q = m.reply_to ? list.find((x) => x.id === m.reply_to) : undefined;
          return (
            <View key={m.id} onLayout={(e) => { spots.current[m.id] = e.nativeEvent.layout.y; }}>
              <Bubble m={m} mine={mine} uid={uid} name={showName ? nameOf(m.sender_id) : undefined} highlight={lit === m.id}
                quoted={m.reply_to ? { m: q, name: q ? nameOf(q.sender_id) : 'Reply', onPress: q ? () => setLit(q.id) : undefined } : null}
                reactions={d.data!.reactions.filter((r) => r.group_message_id === m.id)} onReact={(e, had) => react(m, e, had)} onMenu={() => setMenu(m)} foot={dayTime(m.created_at)}>
                {m.kind === 'poll' ? <PollCard m={m} poll={d.data!.polls.find((p) => p.message_id === m.id)} votes={d.data!.votes.filter((v) => v.message_id === m.id)} uid={uid} members={members.length} onVoted={tail} onErr={setErr} /> : null}
              </Bubble>
            </View>
          );
        })}
        {list.length === 0 ? <Text style={{ color: c.faint, textAlign: 'center', marginTop: sp.xl }}>No messages yet. Say hello.</Text> : null}
      </ScrollView>
      <ErrorText text={err || d.err} />
      <View style={{ paddingBottom: insets.bottom, backgroundColor: c.midnight }}>
        <Composer text={text} setText={setText} onSend={() => send()} busy={busy} disabled={blocked} canAttach={!isGuest}
          replying={replying ? { name: nameOf(replying.sender_id), m: replying } : null} onCancelReply={() => setReplying(null)} onFile={(f) => send(f)} onPoll={() => setPoll(true)} />
      </View>
      <MessageMenu open={!!menu} onClose={() => setMenu(null)} m={menu} actions={{
        react: (e) => { if (menu) react(menu, e); },
        items: menu ? [
          ...(blocked ? [] : [['Reply', () => setReplying(menu)] as [string, () => void]]),
          ...(menu.sender_id === uid || admin ? [[menu.sender_id === uid ? 'Delete for everyone' : 'Delete (group admin)', () => remove(menu), true] as [string, () => void, boolean]] : []),
          ...(menu.sender_id !== uid && !isGuest ? [['Report', () => setReporting(menu)] as [string, () => void]] : []),
        ] : [],
      }} />
      <ReportMessage m={reporting} onClose={() => setReporting(null)} onSent={() => { setReporting(null); setErr(null); }} />
      <PollSheet open={poll} onClose={() => setPoll(false)} conv={id} onSent={() => { setPoll(false); tail(); }} />
      <GroupDetails open={people} onClose={() => setPeople(false)} conv={conv} members={members} me={me} uid={uid} onChanged={() => d.reload()} />
    </View>
  );
}

/** A poll inside the chat: tap an answer to vote; tap it again to take your vote back. */
function PollCard({ m, poll, votes, uid, members, onVoted, onErr }: { m: ChatMsg; poll?: Poll; votes: Vote[]; uid: string; members: number; onVoted: () => void; onErr: (s: string | null) => void }) {
  if (!poll) return <Text style={{ color: c.ink, fontWeight: '700' }}>Poll: {m.body}</Text>;
  const mine = new Set(votes.filter((v) => v.user_id === uid).map((v) => v.option));
  const voters = new Set(votes.map((v) => v.user_id)).size;
  const closed = !!poll.closes_at && new Date(poll.closes_at) < new Date();
  const vote = async (i: number) => {
    if (closed) return;
    const next = poll.multiple ? (mine.has(i) ? [...mine].filter((x) => x !== i) : [...mine, i]) : mine.has(i) ? [] : [i];
    onErr(await rpcOk('vote_chat_poll', { p_message: m.id, p_options: next })); onVoted();
  };
  return (
    <View style={{ gap: sp.sm, minWidth: 230 }}>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }}>{m.body}</Text>
      <Text style={{ color: c.faint, fontSize: 11.5 }}>{poll.multiple ? 'Choose one or more' : 'Choose one'} · {voters} of {members} voted{poll.closes_at ? ` · ${closed ? 'closed' : 'closes'} ${dayTime(poll.closes_at)}` : ''}</Text>
      {poll.options.map((o, i) => {
        const n = votes.filter((v) => v.option === i).length;
        return (
          <Pressable key={i} onPress={() => vote(i)} disabled={closed} accessibilityRole={poll.multiple ? 'checkbox' : 'radio'} accessibilityState={{ checked: mine.has(i), disabled: closed }} accessibilityLabel={`${o}, ${n} vote${n === 1 ? '' : 's'}`}>
            <Progress value={voters ? n / voters : 0} label={`${mine.has(i) ? '✓ ' : ''}${o}`} right={String(n)} />
          </Pressable>
        );
      })}
    </View>
  );
}

function PollSheet({ open, onClose, conv, onSent }: { open: boolean; onClose: () => void; conv: string; onSent: () => void }) {
  const [q, setQ] = useState(''); const [opts, setOpts] = useState(['', '']); const [multi, setMulti] = useState<0 | 1>(0); const [ends, setEnds] = useState<0 | 1 | 24 | 168>(0);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setQ(''); setOpts(['', '']); setMulti(0); setEnds(0); setErr(null); } }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="New poll" subtitle="Everyone in the group can vote and see the counts.">
      <Field label="Question" value={q} onChangeText={setQ} maxLength={200} />
      {opts.map((o, i) => <Field key={i} label={`Answer ${i + 1}`} value={o} maxLength={100} onChangeText={(v) => { const n = [...opts]; n[i] = v; if (i === n.length - 1 && v && n.length < 10) n.push(''); setOpts(n); }} />)}
      <Pills options={[[0, 'One answer'], [1, 'Several answers']]} value={multi} onChange={(v) => setMulti(v as 0 | 1)} />
      <Text style={{ color: c.muted, fontSize: 12.5 }}>Closes</Text>
      <Pills options={[[0, 'Never'], [1, 'In 1 hour'], [24, 'In 1 day'], [168, 'In 1 week']]} value={ends} onChange={(v) => setEnds(v as 0 | 1 | 24 | 168)} />
      <ErrorText text={err} />
      <Button title="Send poll" busy={busy} disabled={q.trim().length < 3 || opts.filter((o) => o.trim()).length < 2} onPress={async () => {
        setBusy(true);
        const { error } = await supabase.rpc('send_chat_poll', { p_conversation: conv, p_question: q.trim(), p_options: opts.map((o) => o.trim()).filter(Boolean), p_multiple: multi === 1, p_closes_at: ends ? new Date(Date.now() + ends * 3600_000).toISOString() : null });
        setBusy(false); if (error) setErr(errorText(error)); else onSent();
      }} />
    </Sheet>
  );
}

/** Name, description, the people in the group, and what the owner and admins can change. */
function GroupDetails({ open, onClose, conv, members, me, uid, onChanged }: { open: boolean; onClose: () => void; conv: Conv; members: Member[]; me: Member; uid: string; onChanged: () => void }) {
  const admin = me.role === 'owner' || me.role === 'admin';
  const [title, setTitle] = useState(conv.title); const [about, setAbout] = useState(conv.about);
  const [adding, setAdding] = useState(false); const [pick, setPick] = useState<Set<string>>(new Set());
  const [cands, setCands] = useState<{ id: string; full_name: string; avatar_path: string | null }[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setTitle(conv.title); setAbout(conv.about); }, [conv.title, conv.about]);
  const run = async (p: Promise<string | null> | PromiseLike<{ error: unknown }>) => { const out = await p; const e = typeof out === 'string' || out === null ? out : out.error ? errorText(out.error) : null; setErr(e); if (!e) onChanged(); return !e; };
  const loadCands = async () => {
    setAdding(true); setPick(new Set());
    const cn = rows(await supabase.from('connections').select('requester_id,addressee_id').eq('status', 'accepted').limit(500)) as { requester_id: string; addressee_id: string }[];
    const inside = new Set(members.map((x) => x.user_id));
    const ids = [...new Set(cn.flatMap((x) => [x.requester_id, x.addressee_id]))].filter((x) => x !== uid && !inside.has(x)).slice(0, 300);
    setCands(ids.length ? (rows(await supabase.from('profiles').select('id,full_name,avatar_path').in('id', ids).order('full_name')) as { id: string; full_name: string; avatar_path: string | null }[]) : []);
  };
  return (
    <Sheet open={open} onClose={onClose} title={conv.title} subtitle={conv.about || `${members.length} people`}>
      {admin ? (
        <>
          <Field label="Group name" value={title} onChangeText={setTitle} maxLength={80} />
          <Field label="About" value={about} onChangeText={setAbout} maxLength={300} multiline />
          {title.trim() !== conv.title || about.trim() !== conv.about ? <Button title="Save" size="sm" disabled={title.trim().length < 2} onPress={() => run(supabase.from('conversations').update({ title: title.trim(), about: about.trim() }).eq('id', conv.id))} /> : null}
          <Pills options={[[0, 'Everyone can post'], [1, 'Only admins post']]} value={conv.only_admins_post ? 1 : 0} onChange={(v) => run(supabase.from('conversations').update({ only_admins_post: v === 1 }).eq('id', conv.id))} />
        </>
      ) : null}
      <Pills options={[[0, 'Notifications on'], [1, 'Muted']]} value={me.muted ? 1 : 0} onChange={(v) => run(supabase.from('conversation_members').update({ muted: v === 1 }).eq('conversation_id', conv.id).eq('user_id', uid))} />
      <ErrorText text={err} />
      <Text style={{ color: c.ink, fontWeight: '800', marginTop: sp.sm }}>{members.length} people</Text>
      {members.map((x) => (
        <View key={x.user_id} style={{ gap: 4, paddingVertical: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
            <Avatar name={x.p?.full_name ?? '?'} path={x.p?.avatar_path} size={32} />
            <Text style={{ color: c.ink, fontWeight: '600', flex: 1 }} onPress={() => { onClose(); router.push(`/person/${x.user_id}`); }}>{x.user_id === uid ? 'You' : x.p?.full_name ?? 'Member'}</Text>
            {x.role !== 'member' ? <Badge label={x.role === 'owner' ? 'Owner' : 'Admin'} tone="blue" /> : null}
          </View>
          {x.user_id !== uid && (me.role === 'owner' || (me.role === 'admin' && x.role === 'member')) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md, paddingLeft: 44 }}>
              <TextAction label="Remove from group" style={{ color: c.faint, fontSize: 12 }} onPress={() => run(rpcOk('remove_group_member', { p_conversation: conv.id, p_user: x.user_id }))} />
              {me.role === 'owner' ? <TextAction label={x.role === 'admin' ? 'Make member' : 'Make admin'} confirm={false} style={{ color: c.faint, fontSize: 12 }} onPress={() => run(rpcOk('set_group_role', { p_conversation: conv.id, p_user: x.user_id, p_role: x.role === 'admin' ? 'member' : 'admin' }))} /> : null}
              {me.role === 'owner' ? <TextAction label="Make owner" again="Tap again: you become an admin" style={{ color: c.faint, fontSize: 12 }} onPress={() => run(rpcOk('set_group_role', { p_conversation: conv.id, p_user: x.user_id, p_role: 'owner' }))} /> : null}
            </View>
          ) : null}
        </View>
      ))}
      {admin ? (adding ? (
        <View style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800' }}>Add people</Text>
          {cands === null ? <Text style={{ color: c.faint }}>Loading your connections…</Text> : cands.length === 0 ? <Notice text="All your connections are already here, or you have none yet." /> : cands.map((p) => (
            <Pressable key={p.id} onPress={() => { const n = new Set(pick); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); setPick(n); }} accessibilityRole="checkbox" accessibilityState={{ checked: pick.has(p.id) }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingVertical: 4 }}>
              <Avatar name={p.full_name} path={p.avatar_path} size={28} /><Text style={{ color: c.ink, flex: 1 }}>{p.full_name}</Text><Text style={{ color: pick.has(p.id) ? c.amethystBright : c.faint, fontWeight: '800' }}>{pick.has(p.id) ? '✓' : '+'}</Text>
            </Pressable>
          ))}
          <Button title={`Add ${pick.size || ''}`.trim()} size="sm" disabled={!pick.size} onPress={async () => { const { error } = await supabase.rpc('add_group_members', { p_conversation: conv.id, p_members: [...pick] }); if (error) setErr(errorText(error)); else { setAdding(false); onChanged(); } }} />
        </View>
      ) : <Button title="Add people" kind="secondary" size="sm" onPress={loadCands} />) : null}
      <Button title="Leave group" kind="danger" size="sm" onPress={async () => { const e = await rpcOk('leave_group', { p_conversation: conv.id }); if (e) setErr(e); else { onClose(); router.replace('/messages'); } }} />
      {me.role === 'owner' && members.length > 1 ? <Text style={{ color: c.faint, fontSize: 12 }}>If you leave, the longest-standing admin (or member) becomes the owner.</Text> : null}
    </Sheet>
  );
}

