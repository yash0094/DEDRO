import type { Href } from 'expo-router';

/**
 * Every DEDRO page, in eight sections. One list drives the menu, the desktop sidebar
 * and the section tabs under the app bar, so nothing is listed twice.
 */
export type NavItem = { label: string; desc: string; href: Href };
export type NavGroup = { title: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { title: 'Home', items: [
    { label: 'Dashboard', desc: 'Summary, tiles and shortcuts', href: '/' },
    { label: 'Feed', desc: 'Stories and posts', href: '/?tab=feed' },
    { label: 'Discover', desc: 'Search everything', href: '/search' },
    { label: 'Markets', desc: 'Simulated indices and movers', href: '/markets' },
    { label: 'Opportunities', desc: 'Roles, events, funding', href: '/opportunities' },
  ] },
  { title: 'Finance', items: [
    { label: 'Portfolio', desc: 'Net worth and allocation', href: '/portfolio' },
    { label: 'Wallet', desc: 'Demo money', href: '/portfolio?view=wallet' },
    { label: 'Investments', desc: 'Your positions', href: '/portfolio?view=investments' },
    { label: 'Holdings', desc: 'By category', href: '/holdings' },
    { label: 'Transactions', desc: 'Wallet history', href: '/transactions' },
    { label: 'Watchlist', desc: 'Lists and alerts', href: '/watchlist' },
    { label: 'Analytics', desc: 'Performance and risk', href: '/analytics' },
    { label: 'Reports', desc: 'Statements', href: '/reports' },
    { label: 'Goals', desc: 'Targets', href: '/goals' },
  ] },
  { title: 'Business', items: [
    { label: 'Businesses', desc: 'Company directory', href: '/businesses' },
    { label: 'Ventures', desc: 'Startups by stage', href: '/ventures' },
    { label: 'Capital', desc: 'Raising money', href: '/capital' },
    { label: 'Marketplace', desc: 'Products and services', href: '/marketplace' },
    { label: 'Careers', desc: 'Open roles', href: '/careers' },
    { label: 'Partnerships', desc: 'Between companies', href: '/partnerships' },
    { label: 'Applications', desc: 'Your tracker', href: '/applications' },
    { label: 'My companies', desc: 'Register, hire, sell', href: '/companies' },
  ] },
  { title: 'Network', items: [
    { label: 'People', desc: 'Connections and requests', href: '/network' },
    { label: 'Messages', desc: 'Chats', href: '/messages' },
    { label: 'Communities', desc: 'Groups and threads', href: '/communities' },
    { label: 'Events', desc: 'Book or host', href: '/events' },
    { label: 'Notifications', desc: 'Alerts', href: '/notifications' },
  ] },
  { title: 'AI', items: [
    { label: 'Assistant', desc: 'Chat with saved history', href: '/ai' },
    { label: 'Research', desc: 'Briefs on a topic', href: '/ai?ws=research' },
    { label: 'Documents', desc: 'Paste text, get key points', href: '/ai?ws=documents' },
    { label: 'Finance', desc: 'Ratios and valuation', href: '/ai?ws=finance' },
    { label: 'Business', desc: 'Plans and pitches', href: '/ai?ws=business' },
    { label: 'Studio', desc: 'Posters and brand tools', href: '/studio' },
  ] },
  { title: 'Learning', items: [
    { label: 'Academy', desc: 'Courses and progress', href: '/academy' },
    { label: 'Certificates', desc: 'Finished courses', href: '/certificates' },
  ] },
  { title: 'Personal', items: [
    { label: 'Profile', desc: 'Your view and public view', href: '/profile' },
    { label: 'Membership', desc: 'Plans, never charged', href: '/membership' },
    { label: 'Verification', desc: 'Simulated checks', href: '/verification' },
    { label: 'Saved', desc: 'Bookmarks and saved roles', href: '/saved' },
  ] },
  { title: 'Settings', items: [
    { label: 'Account', desc: 'Profile details', href: '/settings' },
    { label: 'Appearance', desc: 'Motion and sound', href: '/appearance' },
    { label: 'Security', desc: 'Sign out, delete', href: '/security' },
    { label: 'Support', desc: 'Help and tickets', href: '/support' },
    { label: 'Privacy', desc: 'What we collect', href: '/privacy' },
    { label: 'Terms', desc: 'Rules of use', href: '/terms' },
  ] },
];

export function splitHref(href: string) {
  const [path, q = ''] = href.split('?');
  return { path, query: Object.fromEntries(q.split('&').filter(Boolean).map((kv) => kv.split('=').map(decodeURIComponent) as [string, string])) };
}
/** Section and item for the current page; an exact query match wins over a bare path. */
export function findCurrent(path: string, params: Record<string, unknown>) {
  let best: { group: NavGroup; item: NavItem; score: number } | null = null;
  for (const group of NAV) for (const item of group.items) {
    const h = splitHref(String(item.href));
    if (h.path !== path) continue;
    const keys = Object.keys(h.query);
    if (keys.some((k) => String(params[k] ?? '') !== h.query[k])) continue;
    if (!best || keys.length + 1 > best.score) best = { group, item, score: keys.length + 1 };
  }
  return best;
}
