import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { HUBS } from '../lib/hubs';
import { c, r, sp } from '../theme';

/** The four primary options, always first on Home: Networking, Business, Finance, AI & Tools. */
export function HomePrimary() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
      {HUBS.map((h) => (
        <Pressable key={h.id} onPress={() => router.push({ pathname: '/hub/[id]', params: { id: h.id } })} accessibilityRole="button" accessibilityLabel={`${h.title}. ${h.short}`}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ flexGrow: 1, flexBasis: 140, minHeight: 92, padding: sp.md, gap: 6, borderRadius: r.md, borderWidth: 1, borderColor: hovered ? c.amethyst : c.line, backgroundColor: pressed ? c.active : c.surface2 })}>
          <View style={{ width: 34, height: 34, borderRadius: r.sm, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: c.amethystBright, fontSize: 17 }}>{h.glyph}</Text>
          </View>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14.5 }} numberOfLines={1}>{h.title.toUpperCase()}</Text>
          <Text style={{ color: c.faint, fontSize: 11.5 }} numberOfLines={1}>{h.short}</Text>
        </Pressable>
      ))}
    </View>
  );
}
