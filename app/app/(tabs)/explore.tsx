import { Header } from '../../src/components/Header';
import { HubGrid, type HubGroup } from '../../src/components/Hub';
import { PageTitle, Screen } from '../../src/components/ui';

const GROUPS: HubGroup[] = [
  { title: 'Discover', tiles: [
    { label: 'Businesses', desc: 'Company directory', href: '/businesses', icon: 'building' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures', icon: 'rocket' },
    { label: 'Investors', desc: 'Investors open to founders', href: '/investors', icon: 'pie' },
    { label: 'Opportunities', desc: 'Roles, events, funding', href: '/opportunities', icon: 'target' },
    { label: 'Marketplace', desc: 'Products and services', href: '/marketplace', icon: 'cart' },
  ] },
  { title: 'People and community', tiles: [
    { label: 'People', desc: 'Founders, investors, members', href: '/network', icon: 'users' },
    { label: 'Communities', desc: 'Groups and threads', href: '/communities', icon: 'chat' },
    { label: 'Events', desc: 'Upcoming, booked, past', href: '/events', icon: 'cal' },
    { label: 'Ideas', desc: 'Pitch and explore ideas', href: '/ideas', icon: 'bulb' },
    { label: 'Partnerships', desc: 'Between companies', href: '/partnerships', icon: 'handshake' },
  ] },
  { title: 'Work and learn', tiles: [
    { label: 'Careers', desc: 'Open roles on DEDRO', href: '/careers', icon: 'brief' },
    { label: 'Applications', desc: 'Roles you applied for', href: '/applications', icon: 'doc' },
    { label: 'Academy', desc: 'Courses and progress', href: '/academy', icon: 'book' },
    { label: 'Certificates', desc: 'What you completed', href: '/certificates', icon: 'star' },
  ] },
  { title: 'Ask', tiles: [
    { label: 'Search', desc: 'Search everything', href: '/search', icon: 'search' },
    { label: 'AI assistant', desc: 'Chat with saved history', href: '/ai', icon: 'spark' },
  ] },
];

/** EXPLORE (member): everything there is to discover on DEDRO, in one place. */
export default function Explore() {
  return (
    <Screen header={<Header />}>
      <PageTitle title="EXPLORE" icon="search" subtitle="Find businesses, people, jobs, events and courses." />
      <HubGrid groups={GROUPS} />
    </Screen>
  );
}
