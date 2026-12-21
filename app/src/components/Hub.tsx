import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';

/** One tile on a hub page. A tile with `locked` is shown greyed with the reason, so people see it exists but their role does not open it. */
export type Tile = { label: string; desc: string; href: Href; icon: string; locked?: string };
export type HubGroup = { title: string; tiles: Tile[] };

/** Hub pages (EXPLORE, INTEL, DEALS, EXECUTE) are grids of tiles that open the working screens. Nothing is listed that is not built. */
export function HubGrid({ groups }: { groups: HubGroup[] }) {
  return (
    <>
      {groups.map((g) => (
        <View key={g.title} style={{ gap: sp.sm }}>
          <Text accessibilityRole="header" style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1.6, textTransform: 'uppercase' }}>{g.title}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {g.tiles.map((t) => (
              <Pressable key={g.title + t.label} disabled={!!t.locked} onPress={() => router.push(t.href)} accessibilityRole="link" accessibilityState={{ disabled: !!t.locked }}
                accessibilityLabel={t.locked ? `${t.label}. ${t.locked}` : `${t.label}. ${t.desc}`}
                style={({ pressed }) => ({ flexBasis: 150, flexGrow: 1, minHeight: 92, padding: sp.md, gap: 8, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface, opacity: t.locked ? 0.5 : 1 })}>
                <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
                  <Glyph name={t.locked ? 'lock' : t.icon} size={19} color={c.amethystBright} />
                </View>
                <View style={{ gap: 1 }}>
                  <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>{t.label}</Text>
                  <Text style={{ color: c.faint, fontSize: 11.5, lineHeight: 15 }} numberOfLines={2}>{t.locked ?? t.desc}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </>
  );
}
