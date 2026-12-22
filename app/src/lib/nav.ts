import type { Href } from 'expo-router';
import type { Mode } from './mode';

/**
 * Every DEDRO page, in eight sections. One list drives the menu, the desktop sidebar
 * and the section tabs under the app bar, so nothing is listed twice.
 */
export type NavItem = { label: string; desc: string; href: Href };
export type NavGroup = { title: string; items: NavItem[] };

const SHARED: NavGroup[] = [
  { title: 'Shared', items: [
    { label: 'Notifications', desc: 'Alerts', href: '/notifications' },
    { label: 'Academy', desc: 'Courses and progress', href: '/academy' },
    { label: 'Marketplace', desc: 'Products and services', href: '/marketplace' },
    { label: 'Saved', desc: 'Bookmarks and saved roles', href: '/saved' },
    { label: 'Search', desc: 'Search everything', href: '/search' },
  ] },
  { title: 'Settings', items: [
    { label: 'Account', desc: 'Profile details', href: '/settings' },
    { label: 'Appearance', desc: 'Motion and sound', href: '/appearance' },
    { label: 'Security', desc: 'Sign out, delete', href: '/security' },
    { label: 'Privacy', desc: 'What we collect', href: '/privacy' },
    { label: 'Terms', desc: 'Rules of use', href: '/terms' },
    { label: 'Refunds', desc: 'How refunds and cancelling work', href: '/refunds' },
    { label: 'Complaints', desc: 'How to reach us and complain', href: '/contact' },
  ] },
];

/** The five things DEDRO is about. First in every view, and the bottom bar. */
const ESSENTIALS: NavGroup = { title: 'Essentials', items: [
  { label: 'Events', desc: 'Upcoming, booked, past', href: '/events' },
  { label: 'DEDRO Special', desc: 'Founder meetups by DEDRO', href: '/events?view=special' },
  { label: 'Ideas', desc: 'Pitch and explore ideas', href: '/ideas' },
  { label: 'Wallet', desc: 'Balance and history', href: '/portfolio?view=wallet' },
  { label: 'Contact support', desc: 'Questions, issues, partnerships', href: '/support' },
] };

/** INVESTOR: find, track and allocate capital. */
export const NAV_INVESTOR: NavGroup[] = [
  ESSENTIALS,
  { title: 'Home', items: [
    { label: 'Intel', desc: 'Research, markets and analysis', href: '/intel' },
    { label: 'Deals hub', desc: 'Deal flow, diligence, fundraising', href: '/dealflow' },
    { label: 'Community feed', desc: 'Posts, events, ideas, community', href: '/' },
    { label: 'My dashboard', desc: 'Net worth, cash and markets', href: '/?tab=dashboard' },
    { label: 'Markets', desc: 'Simulated indices and movers', href: '/markets' },
  ] },
  { title: 'Discover', items: [
    { label: 'Businesses', desc: 'Company directory', href: '/businesses' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures' },
    { label: 'Fundraising', desc: 'Rounds open for interest', href: '/capital' },
    { label: 'Opportunities', desc: 'Roles, events, funding', href: '/opportunities' },
  ] },
  { title: 'Deal flow', items: [
    { label: 'Deals', desc: 'Pipeline, diligence, compare', href: '/deals' },
    { label: 'Company updates', desc: 'From companies you follow', href: '/updates' },
  ] },
  { title: 'Portfolio', items: [
    { label: 'Overview', desc: 'Net worth and allocation', href: '/portfolio' },
    { label: 'Investments', desc: 'Your positions', href: '/portfolio?view=investments' },
    { label: 'Holdings', desc: 'By category', href: '/holdings' },
    { label: 'Watchlist', desc: 'Lists and alerts', href: '/watchlist' },
    { label: 'Transactions', desc: 'Wallet history', href: '/transactions' },
    { label: 'Goals', desc: 'Targets', href: '/goals' },
  ] },
  { title: 'Research', items: [
    { label: 'Analytics', desc: 'Performance and risk', href: '/analytics' },
    { label: 'Reports', desc: 'Statements', href: '/reports' },
    { label: 'AI research', desc: 'Briefs on a topic', href: '/ai?ws=research' },
    { label: 'AI finance', desc: 'Ratios and valuation', href: '/ai?ws=finance' },
    { label: 'Documents', desc: 'Paste text, get key points', href: '/ai?ws=documents' },
    { label: 'Assistant', desc: 'Chat with saved history', href: '/ai' },
  ] },
  { title: 'Network', items: [
    { label: 'People', desc: 'Founders and investors', href: '/network' },
    { label: 'Messages', desc: 'Chats', href: '/messages' },
    { label: 'Communities', desc: 'Groups and threads', href: '/communities' },
  ] },
  { title: 'Investor profile', items: [
    { label: 'Investor profile', desc: 'Thesis, ticket, visibility', href: '/investor-profile' },
    { label: 'Profile', desc: 'Your view and public view', href: '/profile' },
    { label: 'KYC', desc: 'Verify your identity', href: '/kyc' },
    { label: 'Membership', desc: 'Plans, never charged', href: '/membership' },
  ] },
  ...SHARED,
];

/** FOUNDER: start, run, hire and finance companies. */
export const NAV_FOUNDER: NavGroup[] = [
  ESSENTIALS,
  { title: 'Home', items: [
    { label: 'Pulse', desc: 'Command centre for your companies', href: '/pulse' },
    { label: 'Venture', desc: 'Your companies and group structure', href: '/venture' },
    { label: 'Execute', desc: 'Run the open company', href: '/execute' },
    { label: 'Community feed', desc: 'Posts, events, ideas, community', href: '/' },
    { label: 'My dashboard', desc: 'Companies, hiring, replies', href: '/?tab=dashboard' },
  ] },
  { title: 'My businesses', items: [
    { label: 'My companies', desc: 'Manage, hire, sell', href: '/companies' },
    { label: 'Add business', desc: 'Create, join or connect a company', href: '/add-business' },
    { label: 'Team and access', desc: 'Roles, requests, activity log', href: '/team' },
    { label: 'Launch tools', desc: 'Costs, runway, formation steps', href: '/launch' },
    { label: 'Directory', desc: 'Other companies', href: '/businesses' },
  ] },
  { title: 'Operations', items: [
    { label: 'Finance', desc: 'Ledger, invoices, profit', href: '/books' },
    { label: 'Customers', desc: 'CRM and sales pipeline', href: '/crm' },
    { label: 'Projects', desc: 'Tasks and projects', href: '/work' },
    { label: 'Cap table', desc: 'Ownership and new rounds', href: '/cap' },
    { label: 'Legal', desc: 'Contracts and renewals', href: '/legal' },
    { label: 'Documents', desc: 'Private files, share with investors', href: '/documents' },
    { label: 'Departments', desc: 'Teams in the company', href: '/ws/departments' },
    { label: 'Approvals', desc: 'Ask and decide', href: '/ws/approvals' },
    { label: 'Budgets', desc: 'Plan by month', href: '/ws/budgets' },
    { label: 'Payroll', desc: 'Records and approval', href: '/ws/payroll' },
    { label: 'Stock', desc: 'Items and levels', href: '/ws/inventory' },
  ] },
  { title: 'Hiring', items: [
    { label: 'Hiring', desc: 'Roles and applicants', href: '/employer' },
    { label: 'Careers', desc: 'Open roles on DEDRO', href: '/careers' },
  ] },
  { title: 'Funding', items: [
    { label: 'Capital', desc: 'Raise and track interest', href: '/capital' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures' },
    { label: 'Find investors', desc: 'Investors open to founders', href: '/investors' },
    { label: 'Investor updates', desc: 'Send progress to investors', href: '/updates' },
    { label: 'Partnerships', desc: 'Between companies', href: '/partnerships' },
  ] },
  { title: 'Grow', items: [
    { label: 'Studio', desc: 'Posters and brand tools', href: '/studio' },
    { label: 'AI business', desc: 'Plans and pitches', href: '/ai?ws=business' },
    { label: 'AI finance', desc: 'Ratios and valuation', href: '/ai?ws=finance' },
    { label: 'Documents', desc: 'Paste text, get key points', href: '/ai?ws=documents' },
    { label: 'Assistant', desc: 'Chat with saved history', href: '/ai' },
    { label: 'Host an event', desc: 'Create an event', href: '/event/new' },
  ] },
  { title: 'Network', items: [
    { label: 'People', desc: 'Team, partners, investors', href: '/network' },
    { label: 'Messages', desc: 'Chats', href: '/messages' },
    { label: 'Communities', desc: 'Groups and threads', href: '/communities' },
  ] },
  { title: 'Founder profile', items: [
    { label: 'Profile', desc: 'Your view and public view', href: '/profile' },
    { label: 'KYC', desc: 'Verify your identity', href: '/kyc' },
    { label: 'Applications', desc: 'Roles you applied for', href: '/applications' },
  ] },
  ...SHARED,
];

/** USER: explore, work, learn, meet people. */
export const NAV_USER: NavGroup[] = [
  ESSENTIALS,
  { title: 'Home', items: [
    { label: 'Core', desc: 'Posts, events, ideas, community', href: '/' },
    { label: 'My dashboard', desc: 'Your day on DEDRO', href: '/?tab=dashboard' },
  ] },
  { title: 'Discover', items: [
    { label: 'Explore', desc: 'Businesses, people, jobs, learning', href: '/explore' },
    { label: 'Businesses', desc: 'Company directory', href: '/businesses' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures' },
    { label: 'Opportunities', desc: 'Roles, events, funding', href: '/opportunities' },
    { label: 'Marketplace', desc: 'Products and services', href: '/marketplace' },
  ] },
  { title: 'Work and learn', items: [
    { label: 'Careers', desc: 'Open roles on DEDRO', href: '/careers' },
    { label: 'Applications', desc: 'Roles you applied for', href: '/applications' },
    { label: 'Academy', desc: 'Courses and progress', href: '/academy' },
    { label: 'Certificates', desc: 'What you completed', href: '/certificates' },
  ] },
  { title: 'Money', items: [
    { label: 'Transactions', desc: 'Wallet history', href: '/transactions' },
    { label: 'Goals', desc: 'Targets', href: '/goals' },
  ] },
  { title: 'Network', items: [
    { label: 'People', desc: 'Founders, investors, members', href: '/network' },
    { label: 'Messages', desc: 'Chats', href: '/messages' },
    { label: 'Communities', desc: 'Groups and threads', href: '/communities' },
  ] },
  { title: 'My profile', items: [
    { label: 'Profile', desc: 'Your view and public view', href: '/profile' },
    { label: 'KYC', desc: 'Verify your identity', href: '/kyc' },
    { label: 'Membership', desc: 'Plans, never charged', href: '/membership' },
  ] },
  ...SHARED.map((g) => g.title === 'Shared' ? { ...g, items: g.items.filter((i) => !['/academy', '/marketplace'].includes(String(i.href))) } : g),
];

export const navFor = (m: Mode): NavGroup[] => (m === 'founder' ? NAV_FOUNDER : m === 'user' ? NAV_USER : NAV_INVESTOR);
/** Every page of both modes, for search and for pages that belong to neither list. */
const seen = new Set<string>();
export const NAV: NavGroup[] = [...NAV_INVESTOR, ...[...NAV_FOUNDER, ...NAV_USER].filter((g) => !['Essentials', 'Home', 'Network', 'Shared', 'Settings'].includes(g.title))]
  .map((g) => ({ ...g, items: g.items.filter((i) => { const k = String(i.href); if (seen.has(k)) return false; seen.add(k); return true; }) }))
  .filter((g) => g.items.length);

export function splitHref(href: string) {
  const [path, q = ''] = href.split('?');
  return { path, query: Object.fromEntries(q.split('&').filter(Boolean).map((kv) => kv.split('=').map(decodeURIComponent) as [string, string])) };
}
/** Section and item for the current page; an exact query match wins over a bare path. */
export function findCurrent(path: string, params: Record<string, unknown>, groups: NavGroup[] = NAV) {
  let best: { group: NavGroup; item: NavItem; score: number } | null = null;
  for (const group of groups) for (const item of group.items) {
    const h = splitHref(String(item.href));
    if (h.path !== path) continue;
    const keys = Object.keys(h.query);
    if (keys.some((k) => String(params[k] ?? '') !== h.query[k])) continue;
    if (!best || keys.length + 1 > best.score) best = { group, item, score: keys.length + 1 };
  }
  return best;
}
