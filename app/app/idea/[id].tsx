import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { IDEA_SELECT } from '../../src/components/IdeaCard';
import { ago, Avatar } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, Screen, SectionHeader, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { STATUS_LABEL, type Idea } from '../../src/lib/ideas';
import { errorText, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

type Fan = { user_id: string; note: string; created_at: string; who: { full_name: string; headline: string } | null };

/** One idea: the pitch, who made it, interest. The creator sees who is interested; DEDRO admins can shortlist. */
export default function IdeaPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, isGuest, profile } = useAuth();
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [i, mine, cnt] = await Promise.all([
      supabase.from('ideas').select(IDEA_SELECT).eq('id', id).maybeSingle(),
      supabase.from('idea_interests').select('idea_id').eq('idea_id', id).eq('user_id', uid).maybeSingle(),
      supabase.rpc('idea_interest_counts'),
    ]);
    if (i.error) throw i.error;
    const idea = i.data as unknown as Idea | null;
    const fans = idea && idea.created_by === uid
      ? rows(await supabase.from('idea_interests').select('user_id,note,created_at,who:profiles!idea_interests_user_id_fkey(full_name,headline)').eq('idea_id', id).order('created_at', { ascending: false })) as unknown as Fan[]
      : [];
    const n = Number(((cnt.data ?? []) as { idea_id: string; n: number }[]).find((x) => x.idea_id === id)?.n ?? 0);
    return { idea, interested: !!mine.data, n, fans };
  }, [id, uid]);
  const run = async (p: PromiseLike<{ error: unknown }>) => { const { error } = await p; if (error) setErr(errorText(error)); else { setErr(null); d.reload(); } };

  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={240} radius={12} /></Screen>;
  const { idea: x, interested, n, fans } = d.data;
  if (!x) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Idea not found" body="It may have been removed." /></Screen>;
  const own = x.created_by === uid;
  const admin = profile?.role === 'admin';
  const block = (t: string, b: string) => <Card style={{ gap: 6 }}><Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>{t.toUpperCase()}</Text><Text style={{ color: c.ink, fontSize: 14.5, lineHeight: 21 }}>{b}</Text></Card>;

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Text style={{ color: c.amethystBright, fontSize: 12, fontWeight: '800', letterSpacing: 0.8 }}>{x.category.toUpperCase()}</Text>
          <Badge label={STATUS_LABEL[x.status]} tone={x.status === 'shortlisted' ? 'caution' : x.status === 'open' ? 'gain' : 'neutral'} />
        </View>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 23, fontWeight: '800', letterSpacing: -0.3 }}>{x.title}</Text>
        <Text style={{ color: c.faint, fontSize: 12.5 }}>{n} interested · pitched {ago(x.created_at)}</Text>
      </View>
      {block('Problem', x.problem)}
      {block('Solution', x.solution)}
      {x.details ? block('More', x.details) : null}
      {x.needs.length ? <Card style={{ gap: 8 }}><Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>HELP WANTED</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{x.needs.map((t) => <Badge key={t} label={t} tone="blue" />)}</View></Card> : null}

      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
        <Avatar name={x.author?.full_name || 'Member'} path={x.author?.avatar_path ?? null} size={44} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '700' }}>{own ? 'You' : x.author?.full_name || 'Member'}</Text>
          <Text style={{ color: c.faint, fontSize: 12 }}>{x.author?.kyc_verified ? 'KYC verified · ' : ''}Idea creator</Text>
        </View>
        {!own ? <Button title="Connect" size="sm" kind="secondary" onPress={() => router.push(`/person/${x.created_by}`)} /> : null}
      </Card>

      <ErrorText text={err ?? d.err} />
      {own ? (<>
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <Button title="Edit" kind="secondary" onPress={() => router.push(`/idea/new?id=${x.id}`)} style={{ flex: 1 }} />
          <Button title={x.status === 'closed' ? 'Reopen' : 'Close idea'} kind="secondary" onPress={() => run(supabase.from('ideas').update({ status: x.status === 'closed' ? 'open' : 'closed' }).eq('id', x.id))} style={{ flex: 1 }} />
        </View>
        <Card style={{ gap: 0 }}>
          <SectionHeader title={`Interested people (${fans.length})`} caption="Only you can see this list. Open a profile to connect." />
          {fans.length === 0 ? <Text style={{ color: c.faint, marginTop: sp.sm }}>No one yet. Share your idea in the Feed or at a meetup.</Text> : fans.map((f, i) => (
            <ListRow key={f.user_id} first={i === 0} lead={f.who?.full_name || 'M'} title={f.who?.full_name || 'Member'} subtitle={[f.note, f.who?.headline, ago(f.created_at)].filter(Boolean).join(' · ')} onPress={() => router.push(`/person/${f.user_id}`)} />))}
        </Card>
        <Button title="Delete idea" kind="danger" onPress={async () => { const { error } = await supabase.from('ideas').delete().eq('id', x.id); if (error) setErr(errorText(error)); else router.back(); }} />
      </>) : isGuest ? <Notice text="Sign in to show interest." /> : interested ? (
        <Card style={{ gap: sp.sm }}>
          <Text style={{ color: c.gain, fontWeight: '800' }}>You are interested ✓</Text>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>The creator can see your name and note. Connect from their profile to talk.</Text>
          <Button title="Withdraw interest" kind="secondary" onPress={() => run(supabase.from('idea_interests').delete().eq('idea_id', x.id).eq('user_id', uid))} />
        </Card>
      ) : x.status === 'closed' ? <Notice text="The creator closed this idea." /> : (
        <Card style={{ gap: sp.sm }}>
          <Field label="Note to the creator (optional)" value={note} onChangeText={setNote} maxLength={300} placeholder="I can help with marketing" />
          <Button title="I'm interested" onPress={() => run(supabase.from('idea_interests').insert({ idea_id: x.id, note: note.trim() }))} />
        </Card>
      )}
      {admin && !own ? (
        <View style={{ flexDirection: 'row', gap: sp.sm }}>
          <Button title={x.status === 'shortlisted' ? 'Remove from shortlist' : 'Shortlist for a meetup'} kind="secondary" onPress={() => run(supabase.from('ideas').update({ status: x.status === 'shortlisted' ? 'open' : 'shortlisted' }).eq('id', x.id))} style={{ flex: 1 }} />
          <Button title="Remove" kind="danger" onPress={async () => { const { error } = await supabase.from('ideas').delete().eq('id', x.id); if (error) setErr(errorText(error)); else router.back(); }} />
        </View>
      ) : null}
    </Screen>
  );
}
