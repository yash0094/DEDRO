import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Badge, PageTitle, Screen } from '../../src/components/ui';
import { c, r, sp } from '../../src/theme';

/** Discover: the ten parts of the DEDRO ecosystem. "Live" ones read the database; "Demo" ones use labelled sample data. */
const CATS: { key: string; title: string; desc: string; href: string; live: boolean }[] = [
  { key: 'businesses', title: 'Businesses', desc: 'Approved companies. Search, verified-only, sort.', href: '/discover/businesses', live: true },
  { key: 'ventures', title: 'Ventures', desc: 'Startups by stage with funding progress.', href: '/s/ventures', live: false },
  { key: 'careers', title: 'Careers', desc: 'Open roles. Filter by remote, onsite, hybrid.', href: '/discover/careers', live: true },
  { key: 'marketplace', title: 'Marketplace', desc: 'Products and services from companies.', href: '/s/marketplace', live: false },
  { key: 'network', title: 'Network', desc: 'Connections, requests and messages.', href: '/connections', live: true },
  { key: 'partnerships', title: 'Partnerships', desc: 'Requests and proposals between companies.', href: '/s/partnerships', live: false },
  { key: 'events', title: 'Events', desc: 'Upcoming events. Book a place.', href: '/discover/events', live: true },
  { key: 'academy', title: 'Academy', desc: 'Short courses on startup finance.', href: '/s/academy', live: false },
  { key: 'ai', title: 'AI Studio', desc: 'Ask DEDRO AI and make posters.', href: '/ai', live: true },
  { key: 'investors', title: 'Investors', desc: 'Open demo fundraising campaigns.', href: '/discover/investors', live: true },
];

export default function Discover() {
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Discover" subtitle="Companies, roles, events, capital and tools across DEDRO." />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
        {CATS.map((x) => (
          <Pressable key={x.key} onPress={() => router.push(x.href as never)} accessibilityRole="button"
            style={({ pressed }) => ({ flexGrow: 1, flexBasis: 160, minHeight: 112, padding: sp.lg, gap: 6, borderRadius: r.md, borderWidth: 1, borderColor: c.lineSubtle, backgroundColor: pressed ? c.elevated : c.surface })}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: sp.sm }}>
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15.5 }}>{x.title}</Text>
              <Badge label={x.live ? 'Live' : 'Demo'} tone={x.live ? 'gain' : 'neutral'} />
            </View>
            <Text style={{ color: c.faint, fontSize: 12.5, lineHeight: 17 }}>{x.desc}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
