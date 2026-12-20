import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { PageTitle, Screen } from '../../src/components/ui';
import { useMode, useNav } from '../../src/lib/mode';
import { c, r, sp } from '../../src/theme';

const PICK = { user: ['Discover', 'Work and learn', 'Network'], investor: ['Discover', 'Deal flow', 'Research'], founder: ['My businesses', 'Operations', 'Hiring', 'Funding', 'Grow'] } as const;

/** The second main tab. Investor: Discover (find and research). Founder: Business (run, hire, fund, grow). */
export default function Hub() {
  const mode = useMode();
  const groups = useNav().filter((g) => (PICK[mode] as readonly string[]).includes(g.title));
  return (
    <Screen header={<Header />}>
      <PageTitle title={mode === 'founder' ? 'Business' : 'Discover'}
        subtitle={mode === 'founder' ? 'Run your companies, hire, raise and grow.' : mode === 'user' ? 'Companies, jobs, learning and people.' : 'Find businesses and rounds, then research them.'} />
      {groups.map((g) => (
        <View key={g.title} style={{ gap: sp.sm }}>
          <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>{g.title.toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {g.items.map((it) => (
              <Pressable key={it.label} onPress={() => router.push(it.href)} accessibilityRole="link"
                style={({ pressed }) => ({ flexBasis: 150, flexGrow: 1, minHeight: 72, padding: sp.md, gap: 3, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, backgroundColor: pressed ? c.elevated : c.surface })}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>{it.label}</Text>
                <Text style={{ color: c.faint, fontSize: 12, lineHeight: 16 }} numberOfLines={2}>{it.desc}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}
