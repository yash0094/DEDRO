import { Header } from '../../src/components/Header';
import { HubGrid, type HubGroup } from '../../src/components/Hub';
import { Notice, PageTitle, Screen } from '../../src/components/ui';

const GROUPS: HubGroup[] = [
  { title: 'Markets', tiles: [
    { label: 'Markets', desc: 'Simulated indices and movers', href: '/markets', icon: 'trend' },
    { label: 'Watchlist', desc: 'Lists and alerts', href: '/watchlist', icon: 'eye' },
    { label: 'Analytics', desc: 'Performance and risk', href: '/analytics', icon: 'pie' },
  ] },
  { title: 'Research and analysis', tiles: [
    { label: 'AI research', desc: 'Briefs on a topic', href: '/ai?ws=research', icon: 'spark' },
    { label: 'AI finance', desc: 'Ratios and valuation', href: '/ai?ws=finance', icon: 'scale' },
    { label: 'Document analysis', desc: 'Paste text, get key points', href: '/ai?ws=documents', icon: 'doc' },
    { label: 'Assistant', desc: 'Chat with saved history', href: '/ai', icon: 'chat' },
  ] },
  { title: 'Company intelligence', tiles: [
    { label: 'Businesses', desc: 'Company directory', href: '/businesses', icon: 'building' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures', icon: 'rocket' },
    { label: 'Company updates', desc: 'From companies you follow', href: '/updates', icon: 'mail' },
    { label: 'Investors', desc: 'Who else is investing', href: '/investors', icon: 'users' },
  ] },
];

/** INTEL (investor): research, markets and analysis. Market data in DEDRO is simulated or historical and is labelled so. */
export default function Intel() {
  return (
    <Screen header={<Header />}>
      <PageTitle title="INTEL" icon="trend" subtitle="Research the market and the companies before you decide." />
      <Notice text="Prices and indices in DEDRO are simulated or historical, never live. AI only drafts and explains." />
      <HubGrid groups={GROUPS} />
    </Screen>
  );
}
