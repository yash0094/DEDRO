import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { inrShort } from '../lib/format';
import type { Idea } from '../lib/ideas';
import { countdown } from '../lib/parse';
import { supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';
import { IDEA_SELECT, IdeaCard } from './IdeaCard';
import { Badge, ErrorText, Shimmer } from './ui';

type Ev = { id: string; title: string; starts_at: string; venue: string; online: boolean; kind: 'event' | 'meetup' };
const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function Head({ title, icon, action, go, tint = c.amethystBright }: { title: string; icon: string; action?: string; go?: () => void; tint?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: sp.sm }}>
      <Glyph name={icon} size={18} color={tint} />
      <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 16.5, fontWeight: '800', flex: 1 }}>{title}</Text>
      {action && go ? <Text onPress={go} accessibilityRole="link" style={{ color: c.amethystBright, fontWeight: '700', fontSize: 13 }}>{action}</Text> : null}
    </View>
  );
}

/** Home, top part: upcoming events, the next DEDRO meetup, ideas, then Wallet and Contact support. Real data only. */
export function Priorities() {
  const { uid } = useAuth();
  const d = useLoad(async () => {
    const now = new Date().toISOString();
    const [ev, mt, rg, ideas, cnt, w] = await Promise.all([
      supabase.from('events').select('id,title,starts_at,venue,online,kind').eq('kind', 'event').gte('starts_at', now).order('starts_at').limit(3),
      supabase.from('events').select('id,title,starts_at,venue,online,kind').eq('kind', 'meetup').gte('starts_at', now).order('starts_at').limit(1),
      supabase.from('registrations').select('event_id').eq('user_id', uid),
      supabase.from('ideas').select(IDEA_SELECT).neq('status', 'closed').order('created_at', { ascending: false }).limit(2),
      supabase.rpc('idea_interest_counts'),
      supabase.rpc('wallet_status'),
    ]);
    const wal = w.data as { open?: boolean; balance?: number } | null;
    return {
      events: rows(ev) as Ev[], meetup: (rows(mt) as Ev[])[0] ?? null, mine: new Set(rows(rg).map((x) => x.event_id as string)),
      ideas: rows(ideas) as unknown as Idea[], counts: new Map<string, number>(((cnt.data ?? []) as { idea_id: string; n: number }[]).map((x) => [x.idea_id, Number(x.n)])),
      wallet: wal?.open ? (wal.balance ?? 0) / 100 : null,
    };
  }, [uid]);
  const x = d.data;
  const tile = (label: string, sub: string, icon: string, href: string, value?: string) => (
    <Pressable onPress={() => router.push(href as never)} accessibilityRole="button" accessibilityLabel={`${label}. ${value ?? sub}`}
      style={({ pressed }) => ({ flex: 1, padding: sp.md, gap: 8, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface, minHeight: 110 })}>
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name={icon} size={19} color={c.amethystBright} /></View>
      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14.5 }}>{label}</Text>
      {value ? <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] }} numberOfLines={1}>{value}</Text> : null}
      <Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={2}>{sub}</Text>
    </Pressable>
  );

  return (
    <>
      <ErrorText text={d.err} />
      <Head title="Upcoming events" icon="cal" action="See all" go={() => router.push('/events')} />
      {!x ? <Shimmer width="100%" height={120} radius={12} /> : x.events.length === 0 ? (
        <Pressable onPress={() => router.push('/events')} style={{ padding: sp.lg, borderRadius: r.md, backgroundColor: c.surface }}>
          <Text style={{ color: c.muted }}>No events coming up yet. <Text style={{ color: c.amethystBright, fontWeight: '700' }}>Browse or host one</Text></Text>
        </Pressable>
      ) : (
        <View style={{ borderRadius: r.md, backgroundColor: c.surface, paddingVertical: 4 }}>
          {x.events.map((e) => {
            const t = new Date(e.starts_at);
            return (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="button" accessibilityLabel={`${e.title}, ${when(e.starts_at)}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingHorizontal: sp.md, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: 46, alignItems: 'center', paddingVertical: 5, borderRadius: 11, backgroundColor: c.active }}>
                  <Text style={{ color: c.amethystBright, fontSize: 10, fontWeight: '800' }}>{t.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</Text>
                  <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }}>{t.getDate()}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.ink, fontWeight: '700' }} numberOfLines={1}>{e.title}</Text>
                  <Text style={{ color: c.faint, fontSize: 12.5 }} numberOfLines={1}>{when(e.starts_at)} · {e.online ? 'Online' : e.venue || 'Venue TBA'}</Text>
                </View>
                {x.mine.has(e.id) ? <Badge label="Booked" tone="gain" /> : <Glyph name="next" size={15} color={c.faint} />}
              </Pressable>
            );
          })}
        </View>
      )}

      <Head title="DEDRO Special" icon="star" tint={c.gold} action="Meetups" go={() => router.push('/meetups')} />
      <Pressable onPress={() => router.push(x?.meetup ? `/event/${x.meetup.id}` : '/meetups')} accessibilityRole="button"
        style={({ pressed }) => ({ borderRadius: 16, overflow: 'hidden', backgroundColor: pressed ? '#1A1F3A' : '#14182E' })}>
        <View style={{ height: 3, backgroundColor: c.gold }} />
        <View style={{ padding: sp.lg, gap: 6 }}>
          <Text style={{ color: c.gold, fontSize: 11, fontWeight: '800', letterSpacing: 1.6 }}>FOUNDER MEETUP{x?.meetup ? ` · ${countdown(x.meetup.starts_at).toUpperCase()}` : ''}</Text>
          {!x ? <Shimmer width={200} height={18} /> : x.meetup ? (<>
            <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }} numberOfLines={2}>{x.meetup.title}</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>{when(x.meetup.starts_at)} · {x.meetup.online ? 'Online' : x.meetup.venue || 'Venue TBA'}</Text>
            <Text style={{ color: x.mine.has(x.meetup.id) ? c.gain : c.amethystBright, fontWeight: '800', marginTop: 4 }}>{x.mine.has(x.meetup.id) ? "You're registered ✓" : 'Register free →'}</Text>
          </>) : (<>
            <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }}>Next meetup dates coming soon</Text>
            <Text style={{ color: c.muted, fontSize: 13 }}>Meet founders in person. Shortlisted ideas get to pitch.</Text>
          </>)}
        </View>
      </Pressable>

      <Head title="Ideas" icon="bulb" action="Explore" go={() => router.push('/ideas')} />
      <Pressable onPress={() => router.push('/idea/new')} accessibilityRole="button" accessibilityLabel="Pitch your idea"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.active })}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}><Glyph name="plus" size={22} color={c.obsidian} sw={2.4} /></View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }}>Pitch your idea</Text>
          <Text style={{ color: c.muted, fontSize: 12.5 }}>Problem and solution. Two minutes.</Text>
        </View>
      </Pressable>
      {x?.ideas.map((i) => <IdeaCard key={i.id} x={i} n={x.counts.get(i.id) ?? 0} mine={i.created_by === uid} />)}

      <View style={{ flexDirection: 'row', gap: sp.sm, marginTop: sp.sm }}>
        {tile('Wallet', x?.wallet === null ? 'Open your demo wallet' : 'Demo money · history', 'wallet', '/wallet', x && x.wallet !== null ? inrShort(x.wallet) : undefined)}
        {tile('Contact support', 'Questions, issues, partnerships', 'help', '/support')}
      </View>
    </>
  );
}
