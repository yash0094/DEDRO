import { createElement, useEffect, useState, type ReactNode } from 'react';
import { Image, Linking, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { canRecord, clock, fileUrl, pickChatFile, preview, REACTIONS, sizeText, startRecording, tally, type ChatMsg, type Outgoing, type Reaction, type Recording } from '../lib/chat';
import { errorText, supabase } from '../lib/supabase';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';
import { Sheet } from './kit';
import { Button, ErrorText, Field } from './ui';

// The parts of a chat that one-to-one chats and group chats share. Built only from DEDRO's existing parts and colours.

/** A photo, voice message, video or file inside a message. Opened through a link that works for one hour. */
export function ChatFile({ m, mine }: { m: ChatMsg; mine: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => { let on = true; if (m.file_path) fileUrl(m.file_path).then((u) => on && setUrl(u)).catch(() => on && setErr(true)); return () => { on = false; }; }, [m.file_path]);
  if (!m.file_path) return null;
  const open = () => { if (url) Linking.openURL(url); };
  if (err) return <Text style={{ color: c.faint, fontSize: 12.5 }}>This file is not available any more.</Text>;
  if (m.file_kind === 'image') return (
    <Pressable onPress={open} accessibilityRole="imagebutton" accessibilityLabel={`Photo${m.file_name ? `: ${m.file_name}` : ''}. Open it`}>
      {url ? <Image source={{ uri: url }} style={{ width: 220, height: 165, borderRadius: r.sm, backgroundColor: c.input }} resizeMode="cover" /> : <View style={{ width: 220, height: 165, borderRadius: r.sm, backgroundColor: c.input }} />}
    </Pressable>
  );
  if ((m.file_kind === 'voice' || m.file_kind === 'video') && Platform.OS === 'web') {
    const label = `${m.file_kind === 'voice' ? 'Voice recording' : 'Video recording'}${m.file_seconds ? `, ${clock(m.file_seconds)}` : ''}`;
    return url ? createElement(m.file_kind === 'voice' ? 'audio' : 'video', { src: url, controls: true, preload: 'metadata', playsInline: true, 'aria-label': label,
      style: m.file_kind === 'voice' ? { width: 240, height: 40, colorScheme: 'dark' } : { width: 240, maxHeight: 320, borderRadius: 10, background: c.input, colorScheme: 'dark' } })
      : <Text style={{ color: c.faint }}>{label}</Text>;
  }
  const what = m.file_kind === 'voice' ? 'Voice message' : m.file_kind === 'video' ? 'Video message' : m.file_name || 'File';
  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${what}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: r.sm, backgroundColor: mine ? 'rgba(0,0,0,0.18)' : c.input, minWidth: 200 }}>
      <Glyph name="doc" size={20} color={c.amethystBright} />
      <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '600' }} numberOfLines={1}>{what}</Text><Text style={{ color: c.faint, fontSize: 11.5 }}>{[m.file_seconds ? clock(m.file_seconds) : '', sizeText(m.file_size), 'Open'].filter(Boolean).join(' · ')}</Text></View>
    </Pressable>
  );
}

/** The quoted message above a reply. */
export function Quote({ m, name, onPress }: { m: ChatMsg | undefined; name: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Reply to ${name}: ${m ? preview(m) : 'an earlier message'}`} style={{ borderLeftWidth: 3, borderLeftColor: c.amethyst, paddingLeft: 8, paddingVertical: 2, marginBottom: 4 }}>
      <Text style={{ color: c.amethystBright, fontSize: 12, fontWeight: '700' }}>{name}</Text>
      <Text style={{ color: c.muted, fontSize: 12.5 }} numberOfLines={2}>{m ? preview(m) : 'An earlier message'}</Text>
    </Pressable>
  );
}

/** Reaction chips under a message. Tap one to add or take back yours. */
export function ReactionRow({ list, uid, onToggle, alignEnd }: { list: Reaction[]; uid: string; onToggle: (emoji: string, mine: boolean) => void; alignEnd: boolean }) {
  const t = tally(list, uid);
  if (!t.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignSelf: alignEnd ? 'flex-end' : 'flex-start' }}>
      {t.map(([e, n, mine]) => (
        <Pressable key={e} onPress={() => onToggle(e, mine)} accessibilityRole="button" accessibilityLabel={`${e} ${n}${mine ? ', yours. Tap to take it back' : '. Tap to add yours'}`} aria-pressed={mine}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingVertical: 3, borderRadius: r.pill, backgroundColor: mine ? c.active : c.surface }}>
          <Text style={{ fontSize: 13 }}>{e}</Text><Text style={{ color: c.muted, fontSize: 11.5, fontWeight: '700' }}>{n}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** What can be done with one message: react, reply, see the replies, delete, report. */
export function MessageMenu({ open, onClose, m, actions }: { open: boolean; onClose: () => void; m: ChatMsg | null; actions: { react: (e: string) => void; items: [string, () => void, boolean?][] } }) {
  return (
    <Sheet open={open} onClose={onClose} title="Message" subtitle={m ? preview(m).slice(0, 120) : undefined}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
        {REACTIONS.map((e) => <Pressable key={e} onPress={() => { actions.react(e); onClose(); }} accessibilityRole="button" accessibilityLabel={`React with ${e}`}
          style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.elevated : c.surface2 })}><Text style={{ fontSize: 22 }}>{e}</Text></Pressable>)}
      </View>
      {actions.items.map(([label, run, danger]) => <Button key={label} title={label} kind={danger ? 'danger' : 'secondary'} onPress={() => { onClose(); run(); }} />)}
    </Sheet>
  );
}

/** The writing bar: text, a reply being written, and "+" for a file, a voice or video message, or a poll. */
export function Composer({ text, setText, onSend, replying, onCancelReply, onFile, onPoll, disabled, busy, canAttach }: {
  text: string; setText: (s: string) => void; onSend: () => void; replying: { name: string; m: ChatMsg } | null; onCancelReply: () => void;
  onFile: (f: Outgoing) => Promise<void>; onPoll?: () => void; disabled?: string | null; busy: boolean; canAttach: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const [rec, setRec] = useState<{ kind: 'voice' | 'video'; r: Recording } | null>(null);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!rec) return; const t = setInterval(() => setSecs(Math.round((Date.now() - rec.r.started) / 1000)), 500); return () => clearInterval(t); }, [rec]);
  const finish = async (cur = rec) => { if (!cur) return; setRec(null); try { await onFile(await cur.r.stop()); } catch (e) { setErr(errorText(e)); } };
  const begin = async (kind: 'voice' | 'video') => {
    setMenu(false); setErr(null); setSecs(0);
    try { const holder: { v: { kind: 'voice' | 'video'; r: Recording } | null } = { v: null }; const r0 = await startRecording(kind, () => finish(holder.v)); holder.v = { kind, r: r0 }; setRec(holder.v); }
    catch (e) { setErr(/denied|NotAllowed|Permission/i.test(String((e as Error)?.message ?? e)) ? 'DEDRO may not use your microphone or camera. Allow it in the browser and try again.' : errorText(e)); }
  };
  if (disabled) return <View style={{ padding: sp.md, backgroundColor: c.midnight }}><Text style={{ color: c.faint, textAlign: 'center' }}>{disabled}</Text></View>;
  return (
    <View style={{ backgroundColor: c.midnight }}>
      {replying ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, paddingHorizontal: sp.md, paddingTop: sp.sm }}>
          <View style={{ flex: 1 }}><Quote m={replying.m} name={`Replying to ${replying.name}`} /></View>
          <Pressable onPress={onCancelReply} accessibilityRole="button" accessibilityLabel="Cancel the reply" hitSlop={8}><Glyph name="x" size={18} color={c.faint} /></Pressable>
        </View>
      ) : null}
      {rec ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md }}>
          {rec.kind === 'video' && Platform.OS === 'web' ? createElement('video', { ref: (el: HTMLVideoElement | null) => { if (el && el.srcObject !== rec.r.stream) { el.srcObject = rec.r.stream; el.play().catch(() => {}); } }, muted: true, playsInline: true, style: { width: 72, height: 72, borderRadius: 36, objectFit: 'cover', background: c.input } }) : null}
          <Text style={{ color: c.loss, fontWeight: '800', flex: 1 }} accessibilityLiveRegion="polite">● Recording {rec.kind === 'video' ? 'video' : 'voice'} · {clock(secs)} of {rec.kind === 'video' ? '0:30' : '1:00'}</Text>
          <Button title="Cancel" size="sm" kind="secondary" onPress={() => { rec.r.cancel(); setRec(null); }} />
          <Button title="Send recording" size="sm" onPress={() => finish()} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: sp.sm, padding: sp.md, alignItems: 'flex-end' }}>
          {canAttach ? <Pressable onPress={() => { setErr(null); setMenu(true); }} accessibilityRole="button" accessibilityLabel="Attach a file, recording or poll"
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: r.sm + 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.elevated : c.input })}><Glyph name="plus" size={20} color={c.amethystBright} /></Pressable> : null}
          <TextInput value={text} onChangeText={setText} placeholder="Write a message" placeholderTextColor={c.faint} multiline maxLength={2000} accessibilityLabel="Message"
            onSubmitEditing={onSend}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 }} />
          <Button title="Send" onPress={onSend} disabled={!text.trim() || busy} />
        </View>
      )}
      <ErrorText text={err} />
      <Sheet open={menu} onClose={() => setMenu(false)} title="Add to the message" subtitle="Files up to 15 MB. Voice up to 1 minute, video up to 30 seconds.">
        <Button title="File or photo" kind="secondary" onPress={async () => { setMenu(false); try { const f = await pickChatFile(); if (f) await onFile(f); } catch (e) { setErr(errorText(e)); } }} />
        {canRecord() ? <Button title="Record a voice message" kind="secondary" onPress={() => begin('voice')} /> : <Text style={{ color: c.faint, fontSize: 12.5 }}>Voice and video messages can be recorded on the website for now.</Text>}
        {canRecord() ? <Button title="Record a video message" kind="secondary" onPress={() => begin('video')} /> : null}
        {onPoll ? <Button title="Poll" kind="secondary" onPress={() => { setMenu(false); onPoll(); }} /> : null}
      </Sheet>
    </View>
  );
}

/** Report one chat message. Its words are copied into the report, because DEDRO's team cannot read private chats. */
export function ReportMessage({ m, onClose, onSent }: { m: ChatMsg | null; onClose: () => void; onSent: () => void }) {
  const [why, setWhy] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { setWhy(''); setErr(null); }, [m?.id]);
  return (
    <Sheet open={!!m} onClose={onClose} title="Report this message?" subtitle="DEDRO's team reads it, with a copy of this one message. They are not told who reported.">
      <Text style={{ color: c.muted, fontStyle: 'italic' }} numberOfLines={3}>{m ? preview(m) : ''}</Text>
      <Field label="What is wrong?" value={why} onChangeText={setWhy} multiline maxLength={500} placeholder="Spam, abuse, threats, scams, …" />
      <ErrorText text={err} />
      <Button title="Send report" busy={busy} disabled={why.trim().length < 3} onPress={async () => {
        if (!m) return; setBusy(true);
        const res = await supabase.from('reports').insert({ target_type: 'message', target_id: m.id, reason: why.trim() }); setBusy(false);
        if (res.error) return setErr(errorText(res.error)); onSent();
      }} />
    </Sheet>
  );
}

/** One message, in the same bubble style as before, with its reply quote, file, reactions and a "⋯" for what can be done with it. */
export function Bubble({ m, mine, name, quoted, reactions, uid, onReact, onMenu, foot, highlight, children }: {
  m: ChatMsg; mine: boolean; name?: string; quoted?: { m: ChatMsg | undefined; name: string; onPress?: () => void } | null; reactions: Reaction[]; uid: string;
  onReact: (emoji: string, mine: boolean) => void; onMenu: () => void; foot: string; highlight?: boolean; children?: ReactNode;
}) {
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', gap: 2 }}>
      {name ? <Text style={{ color: c.amethystBright, fontSize: 12, fontWeight: '700', marginLeft: 4 }}>{name}</Text> : null}
      <Pressable onLongPress={onMenu} delayLongPress={350} accessibilityHint="Hold for reply, reactions and more"
        style={{ backgroundColor: mine ? c.amethystDeep : c.surface, borderRadius: r.md, borderWidth: highlight ? 2 : 0, borderColor: highlight ? c.amethystBright : mine ? c.amethyst : c.lineSubtle, padding: 12, gap: 6 }}>
        {quoted ? <Quote m={quoted.m} name={quoted.name} onPress={quoted.onPress} /> : null}
        {m.file_path ? <ChatFile m={m} mine={mine} /> : null}
        {m.body && m.kind !== 'poll' ? <Text style={{ color: c.ink, lineHeight: 20 }} selectable>{m.body}</Text> : null}
        {children}
      </Pressable>
      <ReactionRow list={reactions} uid={uid} onToggle={onReact} alignEnd={mine} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: mine ? 'flex-end' : 'flex-start' }}>
        <Text style={{ color: c.faint, fontSize: 10.5 }}>{foot}</Text>
        <Pressable onPress={onMenu} hitSlop={10} accessibilityRole="button" accessibilityLabel="Reply, react and more"><Text style={{ color: c.faint, fontSize: 14, fontWeight: '800', lineHeight: 14 }}>⋯</Text></Pressable>
      </View>
    </View>
  );
}
