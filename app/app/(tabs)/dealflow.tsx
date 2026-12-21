import { Header } from '../../src/components/Header';
import { HubGrid, type HubGroup } from '../../src/components/Hub';
import { PageTitle, Screen } from '../../src/components/ui';

const GROUPS: HubGroup[] = [
  { title: 'Deal flow', tiles: [
    { label: 'Deals', desc: 'Pipeline, diligence, compare', href: '/deals', icon: 'target' },
    { label: 'Fundraising', desc: 'Rounds open for interest', href: '/capital', icon: 'coins' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures', icon: 'rocket' },
    { label: 'Businesses', desc: 'Company directory', href: '/businesses', icon: 'building' },
  ] },
  { title: 'Diligence', tiles: [
    { label: 'Document analysis', desc: 'Paste text, get key points', href: '/ai?ws=documents', icon: 'doc' },
    { label: 'AI finance', desc: 'Ratios and valuation', href: '/ai?ws=finance', icon: 'scale' },
    { label: 'Company updates', desc: 'From companies you follow', href: '/updates', icon: 'mail' },
  ] },
  { title: 'People', tiles: [
    { label: 'Messages', desc: 'Chats with founders and co-investors', href: '/messages', icon: 'chat' },
    { label: 'People', desc: 'Founders and investors', href: '/network', icon: 'users' },
    { label: 'Investors', desc: 'Co-investors', href: '/investors', icon: 'pie' },
    { label: 'Partnerships', desc: 'Between companies', href: '/partnerships', icon: 'handshake' },
  ] },
];

/** DEALS (investor): find a deal, check it, talk to the founders. */
export default function DealFlow() {
  return (
    <Screen header={<Header />}>
      <PageTitle title="DEALS" icon="handshake" subtitle="Find companies raising, check them, and talk to the founders." />
      <HubGrid groups={GROUPS} />
    </Screen>
  );
}
