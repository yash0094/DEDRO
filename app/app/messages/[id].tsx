import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bubble, Composer, MessageMenu, ReportMessage } from '../../src/components/ChatParts';
import { Header } from '../../src/components/Header';
import { Avatar, dayTime } from '../../src/components/kit';
import { Button, ErrorText } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { uploadChatFile, type ChatMsg, type Outgoing, type Reaction } from '../../src/lib/chat';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, MAX_W, sp } from '../../src/theme';

const PAGE = 200;
type M = ChatMsg & { recipient_id: string; read_at: string | null };

/** One conversation. Sent and seen marks; new messages arrive every few seconds while open.
 *  Since update 0017: replies, reactions, files, voice and video messages, deleting your own message and reporting one. */
export default function Thread() {
  const { id, m: jump } = useLocalSearchParams<{ id: string; m?: string }>();
  const { uid, isGuest } = useAuth();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const spots = useRef<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [replying, setReplying] = useState<M | null>(null);
  const [menu, setMenu] = useState<M | null>(null);
  const [reporting, setReporting] = useState<M | null>(null);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [lit, setLit] = useState<string | null>(jump ?? null);
  // Reactions on the newest 100 messages (before update 0017 there are none, and nothing breaks).
  const loadReactions = async (list: M[]) => { const ids = list.slice(-100).map((x) => x.id); if (!ids.length) return; const res = await supabase.from('chat_reactions').select('id,user_id,emoji,dm_id').in('dm_id', ids); if (!res.error) { const set = new Set(ids); setReactions((old) => [...old.filter((x) => !set.has(x.dm_id ?? '')), ...((res.data ?? []) as Reaction[])]); } };
  const [take, setTake] = useState(PAGE);          // newest first from the database, so a long chat always opens at its end
  const pair = `and(sender_id.eq.${uid},recipient_id.eq.${id}),and(sender_id.eq.${id},recipient_id.eq.${uid})`;
  const seen = async (list: M[]) => { if (list.some((x) => x.recipient_id === uid && !x.read_at)) await supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('sender_id', id).eq('recipient_id', uid).is('read_at', null); };
  const d = useLoad(async () => {
    const [p, m] = await Promise.all([
      supabase.from('profiles').select('full_name,avatar_path,headline').eq('id', id).maybeSingle(),
      supabase.from('messages').select('*').or(pair).order('created_at', { ascending: false }).order('id').limit(take),
    ]);
    const list = (rows(m) as M[]).reverse(); await seen(list); loadReactions(list);
    return { p: p.data as { full_name: string; avatar_path: string | null; headline: string } | null, list, more: list.length >= take };
  }, [id, uid, take]);
  // While the chat is open only the last 30 are asked again, not the whole conversation.
  const tail = useCallback(async () => {
    const res = await supabase.from('messages').select('*').or(pair).order('created_at', { ascending: false }).order('id').limit(30);
    if (res.error || !res.data) return;
    const fresh = (res.data as M[]).reverse(); await seen(fresh); loadReactions(fresh);
    d.setData((old) => { if (!old) return old; const by = new Map(old.list.map((x) => [x.id, x])); let changed = false; for (const x of fresh) { const had = by.get(x.id); if (!had || had.read_at !== x.read_at) { by.set(x.id, x); changed = true; } }
      // A message the other person deleted disappears too (only among the newest 30, which is what was asked again).
      const since = fresh.length >= 30 ? fresh[0].created_at : '', ids = new Set(fresh.map((x) => x.id)); for (const x of old.list) if (x.created_at >= since && !ids.has(x.id)) { by.delete(x.id); changed = true; }
      return changed ? { ...old, list: [...by.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)) } : old; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair]);
  useEffect(() => { const t = setInterval(tail, 5000); return () => clearInterval(t); }, [tail]);
  const last = d.data?.list[d.data.list.length - 1]?.id;
  useEffect(() => { if (lit && spots.current[lit] != null) return; setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [last]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!lit) return; const t = setTimeout(() => { const y = spots.current[lit]; if (y != null) scroll.current?.scrollTo({ y: Math.max(0, y - 80), animated: true }); }, 300); const off = setTimeout(() => setLit(null), 4000); return () => { clearTimeout(t); clearTimeout(off); }; }, [lit, d.data?.list.length]);

  async function send(file?: Outgoing) {
    const body = text.trim(); if (!body && !file) return;
    if (!file) setText('');
    setBusy(true);
    try {
      const row: Record<string, unknown> = { recipient_id: id, body: file ? '' : body };
      if (replying) row.reply_to = replying.id;
      if (file) Object.assign(row, { file_path: await uploadChatFile(uid, file), file_kind: file.kind, file_name: file.name.slice(-120), file_size: file.size, file_seconds: file.seconds ?? null });
      const { error } = await supabase.from('messages').insert(row);
      if (error) throw error;
      setErr(null); setReplying(null); tail();
    } catch (e) { setErr(errorText(e)); if (!file) setText(body); }
    setBusy(false);
  }
  const react = async (m: M, emoji: string, had?: boolean) => {
    const mine = had ?? reactions.some((x) => x.dm_id === m.id && x.user_id === uid && x.emoji === emoji);
    const res = mine ? await supabase.from('chat_reactions').delete().eq('dm_id', m.id).eq('user_id', uid).eq('emoji', emoji) : await supabase.from('chat_reactions').insert({ dm_id: m.id, emoji });
    if (res.error) setErr(errorText(res.error)); else loadReactions(d.data?.list ?? []);
  };
  const remove = async (m: M) => {
    const res = await supabase.from('messages').delete().eq('id', m.id).select('id');
    if (res.error || !res.data?.length) return setErr(res.error ? errorText(res.error) : 'That message could not be deleted.');
    d.setData((old) => old && ({ ...old, list: old.list.filter((x) => x.id !== m.id) }));
  };
  const who = (u: string) => (u === uid ? 'You' : d.data?.p?.full_name ?? 'Them');
  return (
    <View style={{ flex: 1, backgroundColor: c.obsidian }}>
      <View style={{ paddingTop: insets.top, backgroundColor: c.midnight }}><Header variant="inner" /></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.lg, borderBottomWidth: 0, borderBottomColor: c.lineSubtle, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        <Avatar name={d.data?.p?.full_name ?? '?'} path={d.data?.p?.avatar_path} size={38} />
        <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>{d.data?.p?.full_name ?? 'Conversation'}</Text><Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={1}>{d.data?.p?.headline}</Text></View>
      </View>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: sp.lg, gap: sp.sm, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>
        {d.data?.more ? <Button title="Show earlier messages" size="sm" kind="secondary" style={{ alignSelf: 'center' }} onPress={() => setTake(take + PAGE)} /> : null}
        {(d.data?.list ?? []).map((m) => {
          const me = m.sender_id === uid;
          const q = m.reply_to ? d.data!.list.find((x) => x.id === m.reply_to) : undefined;
          return (
            <View key={m.id} onLayout={(e) => { spots.current[m.id] = e.nativeEvent.layout.y; }}>
              <Bubble m={m} mine={me} uid={uid} highlight={lit === m.id} foot={`${dayTime(m.created_at)}${me ? (m.read_at ? ' · Seen' : ' · Sent') : ''}`}
                quoted={m.reply_to ? { m: q, name: q ? who(q.sender_id) : 'Reply', onPress: q ? () => setLit(q.id) : undefined } : null}
                reactions={reactions.filter((x) => x.dm_id === m.id)} onReact={(e, had) => react(m, e, had)} onMenu={() => setMenu(m)} />
            </View>
          );
        })}
        {d.data && d.data.list.length === 0 ? <Text style={{ color: c.faint, textAlign: 'center', marginTop: sp.xl }}>No messages yet. Say hello.</Text> : null}
      </ScrollView>
      <ErrorText text={err || d.err} />
      <View style={{ paddingBottom: insets.bottom, backgroundColor: c.midnight }}>
        <Composer text={text} setText={setText} onSend={() => send()} busy={busy} canAttach={!isGuest} disabled={null}
          replying={replying ? { name: who(replying.sender_id), m: replying } : null} onCancelReply={() => setReplying(null)} onFile={(f) => send(f)} />
      </View>
      <MessageMenu open={!!menu} onClose={() => setMenu(null)} m={menu} actions={{
        react: (e) => { if (menu) react(menu, e); },
        items: menu ? [
          ['Reply', () => setReplying(menu)] as [string, () => void],
          ...(menu.sender_id === uid ? [['Delete for both of you', () => remove(menu), true] as [string, () => void, boolean]] : []),
          ...(menu.sender_id !== uid && !isGuest ? [['Report', () => setReporting(menu)] as [string, () => void]] : []),
        ] : [],
      }} />
      <ReportMessage m={reporting} onClose={() => setReporting(null)} onSent={() => setReporting(null)} />
    </View>
  );
}
