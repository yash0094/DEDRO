import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '../../src/components/Header';
import { Avatar, dayTime } from '../../src/components/kit';
import { Button, ErrorText } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, MAX_W, r, sp } from '../../src/theme';

const PAGE = 200;
type M = { id: string; sender_id: string; recipient_id: string; body: string; read_at: string | null; created_at: string };

/** One conversation. Sent and seen marks; new messages arrive every few seconds while open. */
export default function Thread() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const scroll = useRef<ScrollView>(null);
  const [take, setTake] = useState(PAGE);          // newest first from the database, so a long chat always opens at its end
  const pair = `and(sender_id.eq.${uid},recipient_id.eq.${id}),and(sender_id.eq.${id},recipient_id.eq.${uid})`;
  const seen = async (list: M[]) => { if (list.some((x) => x.recipient_id === uid && !x.read_at)) await supabase.from('messages').update({ read_at: new Date().toISOString() }).eq('sender_id', id).eq('recipient_id', uid).is('read_at', null); };
  const d = useLoad(async () => {
    const [p, m] = await Promise.all([
      supabase.from('profiles').select('full_name,avatar_path,headline').eq('id', id).maybeSingle(),
      supabase.from('messages').select('*').or(pair).order('created_at', { ascending: false }).order('id').limit(take),
    ]);
    const list = (rows(m) as M[]).reverse(); await seen(list);
    return { p: p.data as { full_name: string; avatar_path: string | null; headline: string } | null, list, more: list.length >= take };
  }, [id, uid, take]);
  // While the chat is open only the last 30 are asked again, not the whole conversation.
  const tail = useCallback(async () => {
    const res = await supabase.from('messages').select('*').or(pair).order('created_at', { ascending: false }).order('id').limit(30);
    if (res.error || !res.data) return;
    const fresh = (res.data as M[]).reverse(); await seen(fresh);
    d.setData((old) => { if (!old) return old; const by = new Map(old.list.map((x) => [x.id, x])); let changed = false; for (const x of fresh) { const had = by.get(x.id); if (!had || had.read_at !== x.read_at) { by.set(x.id, x); changed = true; } } return changed ? { ...old, list: [...by.values()].sort((a, b) => a.created_at.localeCompare(b.created_at)) } : old; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pair]);
  useEffect(() => { const t = setInterval(tail, 5000); return () => clearInterval(t); }, [tail]);
  const last = d.data?.list[d.data.list.length - 1]?.id;
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50); }, [last]);

  async function send() {
    const body = text.trim(); if (!body) return;
    setText('');
    const { error } = await supabase.from('messages').insert({ recipient_id: id, body });
    if (error) { setErr(errorText(error)); setText(body); } else { setErr(null); tail(); }
  }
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
          return (
            <View key={m.id} style={{ alignSelf: me ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 2 }}>
              <View style={{ backgroundColor: me ? c.amethystDeep : c.surface, borderRadius: r.md, borderWidth: 0, borderColor: me ? c.amethyst : c.lineSubtle, padding: 12 }}>
                <Text style={{ color: c.ink, lineHeight: 20 }}>{m.body}</Text>
              </View>
              <Text style={{ color: c.faint, fontSize: 10.5, alignSelf: me ? 'flex-end' : 'flex-start' }}>{dayTime(m.created_at)}{me ? (m.read_at ? ' · Seen' : ' · Sent') : ''}</Text>
            </View>
          );
        })}
        {d.data && d.data.list.length === 0 ? <Text style={{ color: c.faint, textAlign: 'center', marginTop: sp.xl }}>No messages yet. Say hello.</Text> : null}
      </ScrollView>
      <ErrorText text={err || d.err} />
      <View style={{ flexDirection: 'row', gap: sp.sm, padding: sp.md, paddingBottom: insets.bottom + sp.md, borderTopWidth: 0, borderTopColor: c.lineSubtle, backgroundColor: c.midnight }}>
        <TextInput value={text} onChangeText={setText} placeholder="Write a message" placeholderTextColor={c.faint} multiline maxLength={2000} onSubmitEditing={send} accessibilityLabel="Message"
          style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }} />
        <Button title="Send" onPress={send} disabled={!text.trim()} />
      </View>
    </View>
  );
}
