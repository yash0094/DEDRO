import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Glyph } from '../../src/components/icons';
import { Button, ErrorText, Notice, Screen, SectionHeader, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { countdown } from '../../src/lib/parse';
import { errorText, mediaUrl, supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { c, r, sp } from '../../src/theme';

type M = { id: string; title: string; description: string; starts_at: string; venue: string; online: boolean; capacity: number | null; cover_path: string | null; recap: string; recording_url: string };
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const WHAT: [string, string, string][] = [
  ['users', 'Meet founders', 'Builders, operators and early investors in one room.'],
  ['bulb', 'Pitch your idea', 'Shortlisted ideas from Ideas get a few minutes on stage.'],
  ['handshake', 'Leave with people', 'Co-founders, mentors, first customers.'],
];

/** DEDRO Special: founder meetups organised by DEDRO. Only DEDRO admins can create them (enforced in the database). */
export default function Meetups() {
  const { uid, isGuest, profile } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const now = new Date().toISOString();
    const [up, past, mine] = await Promise.all([
      supabase.from('events').select('*').eq('kind', 'meetup').gte('starts_at', now).order('starts_at').limit(20),
      supabase.from('events').select('*').eq('kind', 'meetup').lt('starts_at', now).order('starts_at', { ascending: false }).limit(12),
      supabase.from('registrations').select('event_id').eq('user_id', uid),
    ]);
    return { up: rows(up) as M[], past: rows(past) as M[], mine: new Set(rows(mine).map((x) => x.event_id as string)) };
  }, [uid]);
  const next = d.data?.up[0];
  const register = async (id: string) => {
    const { error } = await supabase.from('registrations').insert({ event_id: id });
    if (error) setErr(errorText(error)); else { setErr(null); d.reload(); }
  };
  const admin = profile?.role === 'admin';

  return (
    <Screen header={<Header />}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Glyph name="star" size={16} color={c.gold} sw={2} />
          <Text style={{ color: c.gold, fontSize: 11.5, fontWeight: '800', letterSpacing: 2.4 }}>DEDRO SPECIAL</Text>
        </View>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 24, fontWeight: '800', letterSpacing: -0.4 }}>Founder Meetups</Text>
        <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }}>Organised by the DEDRO team. Meet founders, entrepreneurs and innovators in person.</Text>
      </View>
      <ErrorText text={err ?? d.err} />

      {!d.data ? <Shimmer width="100%" height={220} radius={16} /> : next ? (
        <View style={{ borderRadius: 18, overflow: 'hidden', backgroundColor: '#14182E' }}>
          {next.cover_path ? <Image source={{ uri: mediaUrl(next.cover_path) }} style={{ width: '100%', aspectRatio: 16 / 7 }} accessibilityLabel="Meetup photo" /> : null}
          <View style={{ height: 3, backgroundColor: c.gold }} />
          <View style={{ padding: sp.lg, gap: sp.sm }}>
            <Text style={{ color: c.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 }}>NEXT MEETUP · {countdown(next.starts_at).toUpperCase()}</Text>
            <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>{next.title}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Glyph name="cal" size={15} color={c.faint} /><Text style={{ color: c.muted, fontSize: 13 }}>{when(next.starts_at)}</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Glyph name="building" size={15} color={c.faint} /><Text style={{ color: c.muted, fontSize: 13 }}>{next.online ? 'Online' : next.venue || 'Venue shared with registered people'}</Text></View>
            {next.description ? <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }} numberOfLines={3}>{next.description}</Text> : null}
            <View style={{ flexDirection: 'row', gap: sp.sm, marginTop: 4 }}>
              {d.data.mine.has(next.id) ? <View style={{ flex: 1, minHeight: 44, borderRadius: r.sm + 2, backgroundColor: 'rgba(61,220,151,0.12)', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.gain, fontWeight: '800' }}>You're registered ✓</Text></View>
                : isGuest ? <Text style={{ color: c.faint, flex: 1 }}>Sign in to register.</Text>
                : <Button title="Register, it's free" onPress={() => register(next.id)} style={{ flex: 1 }} />}
              <Button title="Details" kind="secondary" onPress={() => router.push(`/event/${next.id}`)} />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ borderRadius: 18, backgroundColor: '#14182E', padding: sp.lg, gap: 6 }}>
          <Text style={{ color: c.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 }}>NEXT MEETUP</Text>
          <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }}>Dates coming soon</Text>
          <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }}>Turn on notifications and pitch your idea now. Shortlisted ideas get invited first.</Text>
          <Button title="Pitch your idea" kind="secondary" onPress={() => router.push('/idea/new')} style={{ marginTop: 6 }} />
        </View>
      )}

      <View style={{ gap: sp.sm }}>
        {WHAT.map(([ic, t, s]) => (
          <View key={t} style={{ flexDirection: 'row', gap: sp.md, alignItems: 'center' }}>
            <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(251,211,141,0.12)', alignItems: 'center', justifyContent: 'center' }}><Glyph name={ic} size={19} color={c.gold} /></View>
            <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }}>{t}</Text><Text style={{ color: c.faint, fontSize: 12.5 }}>{s}</Text></View>
          </View>
        ))}
      </View>

      {d.data && d.data.up.length > 1 ? (<>
        <SectionHeader title="Upcoming meetups" caption="Calendar" />
        {d.data.up.slice(1).map((m) => {
          const t = new Date(m.starts_at);
          return (
            <Pressable key={m.id} onPress={() => router.push(`/event/${m.id}`)} accessibilityRole="button" accessibilityLabel={`${m.title}, ${when(m.starts_at)}`}
              style={({ pressed }) => ({ flexDirection: 'row', gap: sp.md, alignItems: 'center', padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
              <View style={{ width: 52, alignItems: 'center', paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(251,211,141,0.10)' }}>
                <Text style={{ color: c.gold, fontSize: 11, fontWeight: '800' }}>{t.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</Text>
                <Text style={{ color: c.ink, fontSize: 20, fontWeight: '800' }}>{t.getDate()}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.ink, fontWeight: '700' }} numberOfLines={1}>{m.title}</Text>
                <Text style={{ color: c.faint, fontSize: 12.5 }} numberOfLines={1}>{when(m.starts_at)} · {m.online ? 'Online' : m.venue || 'Venue TBA'}</Text>
              </View>
              {d.data!.mine.has(m.id) ? <Text style={{ color: c.gain, fontSize: 12, fontWeight: '700' }}>Registered</Text> : <Glyph name="next" size={15} color={c.faint} />}
            </Pressable>
          );
        })}
      </>) : null}

      {d.data && d.data.past.length ? (<>
        <SectionHeader title="Previous meetups" caption="Highlights, photos and recordings" />
        {d.data.past.map((m) => (
          <Pressable key={m.id} onPress={() => router.push(`/event/${m.id}`)} accessibilityRole="button" style={({ pressed }) => ({ borderRadius: r.md, overflow: 'hidden', backgroundColor: pressed ? c.elevated : c.surface })}>
            {m.cover_path ? <Image source={{ uri: mediaUrl(m.cover_path) }} style={{ width: '100%', aspectRatio: 16 / 7 }} accessibilityLabel={`${m.title} photo`} /> : null}
            <View style={{ padding: sp.md, gap: 4 }}>
              <Text style={{ color: c.ink, fontWeight: '700' }}>{m.title}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{new Date(m.starts_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}{m.recording_url ? ' · Recording' : ''}</Text>
              {m.recap ? <Text style={{ color: c.muted, fontSize: 13, lineHeight: 19 }} numberOfLines={3}>{m.recap}</Text> : null}
            </View>
          </Pressable>
        ))}
      </>) : null}

      {admin ? <Button title="Create a DEDRO meetup" kind="secondary" onPress={() => router.push('/event/new?kind=meetup')} /> : null}
      <Notice text="Only the DEDRO team can create meetups here, so every meetup on this page is official." />
    </Screen>
  );
}
