import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { errorText, mediaUrl, supabase } from '../lib/supabase';
import { pickImage } from '../lib/upload';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import { Sheet } from './kit';
import { Button, ErrorText, Field } from './ui';

type H = { id: string; title: string; cover_path: string | null; items: { id: string; caption: string; image_path: string | null }[] };
type Story = { id: string; caption: string; image_path: string | null };

/** Highlights: stories you keep on your profile. Anyone can view them; only the owner can create, edit or delete. */
export function Highlights({ userId, own, uid }: { userId: string; own: boolean; uid: string }) {
  const q = useLoad(async () => {
    const res = await supabase.from('highlights').select('id,title,cover_path,items:highlight_items(id,caption,image_path,created_at)').eq('user_id', userId).order('created_at');
    return (rows(res) as unknown as H[]).map((h) => ({ ...h, items: [...h.items] }));
  }, [userId]);
  const [view, setView] = useState<string | null>(null);   // highlight id being viewed
  const [make, setMake] = useState(false);
  const [title, setTitle] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [stories, setStories] = useState<Story[] | null>(null);
  const [cap, setCap] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const cur = (q.data ?? []).find((h) => h.id === view) ?? null;
  const list = q.data ?? [];
  if (!own && list.length === 0) return null;

  const run = async (fn: () => PromiseLike<{ error: unknown }>, after?: () => void) => { setErr(null); const { error } = await fn(); if (error) setErr(errorText(error)); else { after?.(); q.reload(); } };
  const create = () => run(() => supabase.from('highlights').insert({ title: title.trim() }), () => { setMake(false); setTitle(''); });
  const loadStories = async () => { const res = await supabase.from('stories').select('id,caption,image_path').eq('user_id', uid).order('created_at', { ascending: false }); setStories(rows(res) as Story[]); };
  const cover = (h: H) => h.cover_path ?? h.items.find((i) => i.image_path)?.image_path ?? null;
  const pick = async (fn: (p: string) => void) => { try { const p = await pickImage(uid, [1, 1]); if (p) fn(p); } catch (e) { setErr(errorText(e)); } };

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: sp.lg, paddingVertical: 2 }}>
        {own ? (
          <Pressable onPress={() => { setErr(null); setMake(true); }} accessibilityRole="button" accessibilityLabel="New highlight" style={{ width: 68, alignItems: 'center', gap: 6 }}>
            <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.amethystBright, fontSize: 26 }}>+</Text></View>
            <Text style={{ color: c.muted, fontSize: 11.5 }}>New</Text>
          </Pressable>
        ) : null}
        {list.map((h) => (
          <Pressable key={h.id} onPress={() => { setErr(null); setView(h.id); }} accessibilityRole="button" accessibilityLabel={`Highlight ${h.title}`} style={{ width: 68, alignItems: 'center', gap: 6 }}>
            <View style={{ width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: c.amethyst, overflow: 'hidden', backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
              {cover(h) ? <Image source={{ uri: mediaUrl(cover(h)!) }} style={{ width: 60, height: 60 }} /> : <Text style={{ color: c.amethystBright, fontWeight: '800', fontSize: 20 }}>{h.title.slice(0, 1).toUpperCase()}</Text>}
            </View>
            <Text style={{ color: c.muted, fontSize: 11.5 }} numberOfLines={1}>{h.title}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Sheet open={make} onClose={() => setMake(false)} title="New highlight" subtitle="A group of stories you keep on your profile">
        <Field label="Title" value={title} onChangeText={setTitle} maxLength={24} placeholder="e.g. Launch day" />
        <ErrorText text={err} />
        <Button title="Create" disabled={!title.trim()} onPress={create} />
      </Sheet>

      <Sheet open={!!cur} onClose={() => { setView(null); setStories(null); setPhoto(null); setCap(''); }} title={cur?.title ?? ''} subtitle={cur ? `${cur.items.length} item${cur.items.length === 1 ? '' : 's'}` : ''}>
        <ErrorText text={err} />
        {cur && cur.items.length === 0 ? <Text style={{ color: c.faint }}>Nothing here yet.</Text> : null}
        {cur?.items.map((it) => (
          <View key={it.id} style={{ gap: 8 }}>
            {it.image_path ? <Image source={{ uri: mediaUrl(it.image_path) }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: r.md, backgroundColor: c.surface2 }} /> : null}
            {it.caption ? <Text style={{ color: c.ink, fontSize: 15, lineHeight: 22 }}>{it.caption}</Text> : null}
            {own ? <Button title="Remove from highlight" size="sm" kind="secondary" onPress={() => run(() => supabase.from('highlight_items').delete().eq('id', it.id))} /> : null}
          </View>
        ))}
        {own && cur ? (<>
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1, marginTop: sp.md }}>EDIT</Text>
          <Field label="Title" defaultValue={cur.title} maxLength={24} onEndEditing={(e) => { const t = e.nativeEvent.text.trim(); if (t && t !== cur.title) run(() => supabase.from('highlights').update({ title: t }).eq('id', cur.id)); }} />
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Change cover" size="sm" kind="secondary" style={{ flex: 1 }} onPress={() => pick((p) => run(() => supabase.from('highlights').update({ cover_path: p }).eq('id', cur.id)))} />
            <Button title="Add my stories" size="sm" kind="secondary" style={{ flex: 1 }} onPress={loadStories} />
          </View>
          {stories ? (stories.length === 0 ? <Text style={{ color: c.faint }}>You have no active stories. Stories last 24 hours. Add a photo below instead.</Text> : stories.map((s) => (
            <Pressable key={s.id} onPress={() => run(() => supabase.from('highlight_items').insert({ highlight_id: cur.id, caption: s.caption ?? '', image_path: s.image_path }), () => setStories(null))}
              accessibilityRole="button" style={{ flexDirection: 'row', gap: sp.md, alignItems: 'center', padding: sp.sm, borderRadius: 12, backgroundColor: c.input }}>
              {s.image_path ? <Image source={{ uri: mediaUrl(s.image_path) }} style={{ width: 44, height: 44, borderRadius: 8 }} /> : null}
              <Text style={{ color: c.ink, flex: 1 }} numberOfLines={2}>{s.caption || 'Photo story'}</Text><Text style={{ color: c.amethystBright, fontWeight: '700' }}>Add</Text>
            </Pressable>
          ))) : null}
          <Field label="Caption for a new photo" value={cap} onChangeText={setCap} maxLength={200} />
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title={photo ? 'Change photo' : 'Choose photo'} size="sm" kind="secondary" style={{ flex: 1 }} onPress={() => pick(setPhoto)} />
            <Button title="Add to highlight" size="sm" style={{ flex: 1 }} disabled={!cap.trim() && !photo} onPress={() => run(() => supabase.from('highlight_items').insert({ highlight_id: cur.id, caption: cap.trim(), image_path: photo }), () => { setCap(''); setPhoto(null); })} />
          </View>
          <Button title="Delete highlight" kind="danger" onPress={() => run(() => supabase.from('highlights').delete().eq('id', cur.id), () => setView(null))} />
        </>) : null}
      </Sheet>
    </>
  );
}
