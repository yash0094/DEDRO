import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { rows, useLoad } from '../lib/useLoad';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';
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

/** Home, top part: Pitch your idea, then upcoming events (DEDRO Special meetups marked). Real data only. */
export function Priorities() {
  const { uid } = useAuth();
  const d = useLoad(async () => {
    const [ev, rg] = await Promise.all([
      supabase.from('events').select('id,title,starts_at,venue,online,kind').gte('starts_at', new Date().toISOString()).order('starts_at').limit(4),
      supabase.from('registrations').select('event_id').eq('user_id', uid),
    ]);
    return { events: rows(ev) as Ev[], mine: new Set(rows(rg).map((x) => x.event_id as string)) };
  }, [uid]);
  const x = d.data;
  const pitch = (
    <Pressable onPress={() => router.push('/idea/new')} accessibilityRole="button" accessibilityLabel="Pitch your idea"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.lg, borderRadius: 18, backgroundColor: pressed ? c.elevated : c.active })}>
      <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: c.amethyst, alignItems: 'center', justifyContent: 'center' }}><Glyph name="bulb" size={24} color={c.obsidian} sw={2} /></View>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontWeight: '800', fontSize: 18 }}>Pitch your idea</Text>
        <Text style={{ color: c.muted, fontSize: 13 }}>Problem and solution. Two minutes.</Text>
      </View>
      <Glyph name="plus" size={22} color={c.amethystBright} sw={2.2} />
    </Pressable>
  );
  return (
    <>
      {pitch}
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
            const meetup = e.kind === 'meetup';
            return (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="button" accessibilityLabel={`${meetup ? 'DEDRO Special. ' : ''}${e.title}, ${when(e.starts_at)}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingHorizontal: sp.md, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ width: 46, alignItems: 'center', paddingVertical: 5, borderRadius: 11, backgroundColor: meetup ? 'rgba(251,211,141,0.12)' : c.active }}>
                  <Text style={{ color: meetup ? c.gold : c.amethystBright, fontSize: 10, fontWeight: '800' }}>{t.toLocaleDateString('en-IN', { month: 'short' }).toUpperCase()}</Text>
                  <Text style={{ color: c.ink, fontSize: 17, fontWeight: '800' }}>{t.getDate()}</Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.ink, fontWeight: '700' }} numberOfLines={1}>{e.title}</Text>
                  <Text style={{ color: c.faint, fontSize: 12.5 }} numberOfLines={1}>{meetup ? 'DEDRO Special · ' : ''}{when(e.starts_at)} · {e.online ? 'Online' : e.venue || 'Venue TBA'}</Text>
                </View>
                {x.mine.has(e.id) ? <Badge label="Booked" tone="gain" /> : <Glyph name="next" size={15} color={c.faint} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </>
  );
}

/** Contact support shortcut for Home. */
export function SupportTile() {
  return (
    <Pressable onPress={() => router.push('/support')} accessibilityRole="button" accessibilityLabel="Contact DEDRO support"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name="help" size={21} color={c.amethystBright} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14.5 }}>Contact DEDRO support</Text>
        <Text style={{ color: c.faint, fontSize: 12 }}>Questions, issues, partnerships</Text>
      </View>
      <Glyph name="next" size={16} color={c.faint} />
    </Pressable>
  );
}
