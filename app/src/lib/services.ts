import type { Href } from 'expo-router';

/**
 * The DEDRO menu: every screen in the app, in one of eight sections. Used by All services (phone),
 * the desktop sidebar and the section tabs at the top of each page. Each item opens a different place.
 * "demo" marks pages that use labelled sample data because the database has no table for them yet.
 */
export type Service = { label: string; desc: string; href: Href; demo?: boolean };
export type ServiceGroup = { title: string; items: Service[] };

const s = (slug: string) => `/s/${slug}` as Href;

export const SERVICES: ServiceGroup[] = [
  { title: 'Home', items: [
    { label: 'Dashboard', desc: 'Your summary, tiles and shortcuts', href: '/' },
    { label: 'Discover', desc: 'All ten parts of DEDRO', href: '/discover' },
    { label: 'Stories and feed', desc: 'Posts from companies you follow', href: '/?mode=feed' },
    { label: 'Trending', desc: 'Trending searches and quick actions', href: '/search' },
    { label: 'Market insights', desc: 'Indices, movers, news', href: s('markets'), demo: true },
    { label: 'Featured businesses', desc: 'Verified companies', href: '/discover/businesses?filter=verified' },
    { label: 'Opportunities', desc: 'Paid work from companies', href: '/work' },
    { label: 'Recent activity', desc: 'What you did lately', href: '/profile?tab=activity' },
  ] },
  { title: 'Finance', items: [
    { label: 'Portfolio overview', desc: 'Value, chart and allocation', href: '/portfolio' },
    { label: 'Wallet', desc: 'Add, send and withdraw demo money', href: '/portfolio?view=wallet' },
    { label: 'Investments', desc: 'Holdings, profit and loss', href: '/portfolio?view=investments' },
    { label: 'Record an investment', desc: 'Add what you invested', href: '/portfolio-record' },
    { label: 'Holdings', desc: 'Allocation by category', href: s('holdings'), demo: true },
    { label: 'Watchlist', desc: 'Lists and price alerts', href: s('watchlist'), demo: true },
    { label: 'Transactions', desc: 'Search, filter, export', href: s('transactions'), demo: true },
    { label: 'Analytics', desc: 'Performance and risk', href: s('analytics'), demo: true },
    { label: 'Reports', desc: 'Statements and summaries', href: s('reports'), demo: true },
    { label: 'Goals', desc: 'Savings and investment targets', href: s('goals'), demo: true },
  ] },
  { title: 'Business', items: [
    { label: 'Businesses', desc: 'Approved company directory', href: '/discover/businesses' },
    { label: 'Near me', desc: 'Businesses around you', href: '/nearby' },
    { label: 'Ventures', desc: 'Startups by funding stage', href: s('ventures'), demo: true },
    { label: 'Capital', desc: 'Back or start a campaign', href: '/fundraise' },
    { label: 'Investors', desc: 'Open campaigns, by end date', href: '/discover/investors' },
    { label: 'Pitch a startup', desc: 'Send your idea to DEDRO', href: '/pitch' },
    { label: 'Marketplace', desc: 'Products and services', href: s('marketplace'), demo: true },
    { label: 'Careers', desc: 'Open roles, apply', href: '/discover/careers' },
    { label: 'Applications', desc: 'Everything you applied to', href: '/my-work' },
    { label: 'Partnerships', desc: 'Requests and proposals', href: s('partnerships'), demo: true },
    { label: 'My companies', desc: 'Register, post, hire', href: '/company/mine' },
    { label: 'Post a job', desc: 'Open a role at your company', href: '/company/job' },
    { label: 'Applicants', desc: 'People who applied to you', href: '/applicants' },
  ] },
  { title: 'Network', items: [
    { label: 'People and connections', desc: 'Find people, requests, your network', href: '/connections' },
    { label: 'Messages', desc: 'Chats with connections', href: '/notifications?tab=messages' },
    { label: 'Communities', desc: 'Groups and discussions', href: '/community?tab=groups' },
    { label: 'Posts and ideas', desc: 'Ideas and replies', href: '/community?tab=ideas' },
    { label: 'Events', desc: 'Upcoming events, book a place', href: '/discover/events' },
    { label: 'Host an event', desc: 'Create your own event', href: '/event/new' },
    { label: 'DEDRO Special', desc: 'Appointments with the DEDRO team', href: '/community?tab=special' },
  ] },
  { title: 'AI & Intelligence', items: [
    { label: 'AI Assistant', desc: 'Ask anything about DEDRO and startups', href: '/ai' },
    { label: 'Research', desc: 'Briefs on a topic', href: '/ai?ws=research' },
    { label: 'Document analysis', desc: 'Paste text, get a summary', href: '/ai?ws=documents' },
    { label: 'Business tools', desc: 'Plans, pitches, pricing', href: '/ai?ws=business' },
    { label: 'Financial analysis', desc: 'Ratios, valuation, returns', href: '/ai?ws=finance' },
    { label: 'Creative tools', desc: 'Make a poster', href: '/poster' },
    { label: 'AI Studio', desc: 'Saved outputs and tool list', href: s('studio'), demo: true },
  ] },
  { title: 'Learning', items: [
    { label: 'Academy', desc: 'Start here', href: s('academy'), demo: true },
    { label: 'Courses', desc: 'All courses', href: s('courses'), demo: true },
    { label: 'Learning paths', desc: 'Courses in order', href: s('paths'), demo: true },
    { label: 'Certificates', desc: 'Finished courses', href: s('certificates'), demo: true },
    { label: 'Progress', desc: 'Lessons done this month', href: s('progress'), demo: true },
  ] },
  { title: 'Personal', items: [
    { label: 'Profile', desc: 'Your public and private view', href: '/profile' },
    { label: 'Membership', desc: 'Plans. Nothing is charged', href: '/premium' },
    { label: 'Verification', desc: 'Identity, work, business', href: s('verification'), demo: true },
    { label: 'Saved items', desc: 'Bookmarks', href: s('saved'), demo: true },
    { label: 'Activity history', desc: 'Searches and views', href: s('activity'), demo: true },
    { label: 'Notifications', desc: 'Alerts and requests', href: '/notifications' },
  ] },
  { title: 'Settings & Support', items: [
    { label: 'Account settings', desc: 'Name, photo, links', href: '/edit-profile' },
    { label: 'Preferences and security', desc: 'Sound, log out, delete account', href: '/menu' },
    { label: 'Help centre', desc: 'Ask a question', href: '/support' },
    { label: 'Report a problem', desc: 'Tell us what broke', href: '/support?kind=bug' },
    { label: 'Privacy', desc: 'What we collect and why', href: '/privacy' },
    { label: 'Community rules', desc: 'How to behave on DEDRO', href: '/terms' },
    { label: 'Terms and conditions', desc: 'Terms of use', href: '/terms-of-use' },
  ] },
];

/** Splits "/a/b?x=1" into its path and query values. */
export function splitHref(href: string): { path: string; query: Record<string, string> } {
  const [path, q = ''] = href.split('?');
  return { path, query: Object.fromEntries(q.split('&').filter(Boolean).map((kv) => kv.split('=').map(decodeURIComponent) as [string, string])) };
}

/** Which section and item the current screen belongs to (exact query match wins over a bare path). */
export function findCurrent(path: string, params: Record<string, unknown>) {
  let best: { group: ServiceGroup; item: Service; score: number } | null = null;
  for (const group of SERVICES) for (const item of group.items) {
    const h = splitHref(String(item.href));
    if (h.path !== path) continue;
    const keys = Object.keys(h.query);
    if (keys.some((k) => String(params[k] ?? '') !== h.query[k])) continue;
    const score = keys.length + 1;
    if (!best || score > best.score) best = { group, item, score };
  }
  return best;
}
