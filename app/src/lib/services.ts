import type { Href } from 'expo-router';
import { HUBS } from './hubs';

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
    { label: 'Dashboard', desc: 'Your summary and shortcuts', href: '/' },
    { label: 'Feed', desc: 'Stories and posts from companies', href: '/?mode=feed' },
    { label: 'Discover', desc: 'Every part of DEDRO', href: '/discover' },
    { label: 'Search', desc: 'People, companies, jobs, events', href: '/search' },
    { label: 'Market insights', desc: 'Indices and movers', href: s('markets'), demo: true },
    { label: 'Opportunities', desc: 'Paid work from companies', href: '/work' },
  ] },
  ...HUBS.map((h) => ({
    title: h.title,
    items: [
      { label: `${h.title} overview`, desc: h.blurb, href: `/hub/${h.id}` as Href },
      ...h.groups.flatMap((g) => g.items).map((i) => ({ label: i.label, desc: i.desc, href: i.href, demo: i.status === 'demo' })),
    ],
  })),
  { title: 'Learning', items: [
    { label: 'Academy', desc: 'Start here', href: s('academy'), demo: true },
    { label: 'Courses', desc: 'All courses', href: s('courses'), demo: true },
    { label: 'Certificates', desc: 'Finished courses', href: s('certificates'), demo: true },
  ] },
  { title: 'Personal', items: [
    { label: 'Profile', desc: 'Your public and private view', href: '/profile' },
    { label: 'Membership', desc: 'Plans. Nothing is charged', href: '/premium' },
    { label: 'Verification', desc: 'Identity, work, business', href: s('verification'), demo: true },
    { label: 'Saved', desc: 'Bookmarks and history', href: s('saved'), demo: true },
    { label: 'Notifications', desc: 'Alerts and requests', href: '/notifications' },
  ] },
  { title: 'Settings', items: [
    { label: 'Account', desc: 'Name, photo, links', href: '/edit-profile' },
    { label: 'Appearance', desc: 'Motion and sound', href: '/appearance' },
    { label: 'Security', desc: 'Log out, delete account', href: '/menu' },
    { label: 'Privacy', desc: 'What we collect', href: '/privacy' },
    { label: 'Support', desc: 'Ask or report a problem', href: '/support' },
    { label: 'Terms', desc: 'Terms and community rules', href: '/terms-of-use' },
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
