import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';

type Role = 'member' | 'founder' | 'investor';
const content: Record<Role, { eyebrow: string; title: string; body: string; actions: [string, string, Href][] }> = {
  member: { eyebrow: 'YOUR DEDRO ECOSYSTEM', title: 'Find your next opportunity.', body: 'Discover businesses, meet people and find ways to contribute and grow.', actions: [['Find work', 'brief', '/careers'], ['Explore ideas', 'bulb', '/ideas'], ['Meet people', 'users', '/network'], ['Events', 'calendar', '/events']] },
  founder: { eyebrow: 'BUILD YOUR BUSINESS', title: 'Move your business forward.', body: 'Manage your company, share your idea and find the people who can help you build.', actions: [['Add business', 'plus', '/add-business'], ['Pitch an idea', 'bulb', '/idea/new'], ['Find talent', 'users', '/careers'], ['Find partners', 'handshake', '/partnerships']] },
  investor: { eyebrow: 'DISCOVER OPPORTUNITIES', title: 'Find businesses worth exploring.', body: 'Explore companies, review opportunities and organise your investment research.', actions: [['Discover companies', 'building', '/businesses'], ['Open rounds', 'coins', '/capital'], ['Your pipeline', 'list', '/deals'], ['Founder pitches', 'presentation', '/ideas']] },
};
export function EcosystemStart({ role }: { role: Role }) {
  const x = content[role];
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: r.lg, padding: sp.xl, gap: sp.lg }}>
      <View style={{ gap: sp.sm }}>
        <Text style={{ color: c.amethystBright, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }}>{x.eyebrow}</Text>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 25, lineHeight: 32, fontWeight: '700', letterSpacing: -0.45 }}>{x.title}</Text>
        <Text style={{ color: c.muted, fontSize: 14.5, lineHeight: 22 }}>{x.body}</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
        {x.actions.map(([label, icon, href]) => (
          <Pressable key={label} onPress={() => router.push(href)} accessibilityRole="link" accessibilityLabel={label}
            style={({ pressed }) => ({ flexGrow: 1, flexBasis: '46%', minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface2 })}>
            <View style={{ width: 34, height: 34, borderRadius: r.sm, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name={icon} size={18} color={c.amethystBright} /></View>
            <Text style={{ flex: 1, color: c.ink, fontSize: 13.5, lineHeight: 18, fontWeight: '600' }}>{label}</Text>
            <Glyph name="chevron" size={14} color={c.faint} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
