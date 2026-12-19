import type { Href } from 'expo-router';

/** Every DEDRO feature, grouped like the DEDRO demo's "All services" launcher. */
export type Service = { label: string; desc: string; href: Href };
export type ServiceGroup = { title: string; items: Service[] };

const s = (slug: string) => `/s/${slug}` as Href;

export const SERVICES: ServiceGroup[] = [
  { title: 'Personal', items: [
    { label: 'Home', desc: 'Your dashboard and feed', href: '/' },
    { label: 'Discover', desc: 'All ten parts of DEDRO', href: '/discover' },
    { label: 'Portfolio', desc: 'Net worth, wallet and goals', href: '/portfolio' },
    { label: 'Profile', desc: 'Your public and private view', href: '/profile' },
    { label: 'Notifications', desc: 'Alerts, messages, requests', href: '/notifications' },
    { label: 'Saved and activity', desc: 'Bookmarks, history, searches', href: s('saved') },
  ] },
  { title: 'Finance', items: [
    { label: 'Wallet', desc: 'Add money, send, withdraw', href: '/portfolio' },
    { label: 'Investments', desc: 'Your company positions', href: '/portfolio-record' },
    { label: 'Holdings', desc: 'Allocation by category', href: s('holdings') },
    { label: 'Transactions', desc: 'Search, filter, download', href: s('transactions') },
    { label: 'Watchlist', desc: 'Lists and price alerts', href: s('watchlist') },
    { label: 'Markets', desc: 'Indices, movers, news', href: s('markets') },
    { label: 'Analytics', desc: 'Performance and risk', href: s('analytics') },
    { label: 'Reports', desc: 'Statements as PDF or CSV', href: s('reports') },
    { label: 'Goals', desc: 'Savings and investment targets', href: s('goals') },
  ] },
  { title: 'Business', items: [
    { label: 'Businesses', desc: 'Approved company directory', href: '/discover/businesses' },
    { label: 'Near me', desc: 'Businesses around you', href: '/nearby' },
    { label: 'Ventures', desc: 'Startups by funding stage', href: s('ventures') },
    { label: 'Capital', desc: 'Open fundraising campaigns', href: '/discover/investors' },
    { label: 'Marketplace', desc: 'Products and services', href: s('marketplace') },
    { label: 'Careers', desc: 'Open roles, apply, track', href: '/discover/careers' },
    { label: 'Work and Earn', desc: 'Day-to-day paid work', href: '/work' },
    { label: 'Employer tools', desc: 'Post jobs, hire', href: '/company/job' },
    { label: 'Partnerships', desc: 'Requests and proposals', href: s('partnerships') },
    { label: 'Applications', desc: 'One tracker for everything', href: '/my-work' },
    { label: 'Opportunities', desc: 'Jobs, collaborations, programmes', href: s('opportunities') },
  ] },
  { title: 'Network', items: [
    { label: 'Discover', desc: 'Search everything', href: '/search' },
    { label: 'Network', desc: 'Connections and requests', href: '/connections' },
    { label: 'Communities', desc: 'Groups and discussions', href: '/community' },
    { label: 'Messages', desc: 'Chats with connections', href: '/notifications?tab=messages' },
  ] },
  { title: 'AI and tools', items: [
    { label: 'Assistant', desc: 'Chat with DEDRO AI', href: '/ai' },
    { label: 'Studio', desc: 'Documents, models, plans', href: s('studio') },
    { label: 'Research', desc: 'Briefs with sources', href: s('research') },
    { label: 'Creative', desc: 'Posters and social cards', href: '/poster' },
  ] },
  { title: 'Learning', items: [
    { label: 'Academy', desc: 'Courses and progress', href: s('academy') },
    { label: 'Certificates', desc: 'Demo certificates', href: s('certificates') },
    { label: 'Events', desc: 'Upcoming events, book a place', href: '/discover/events' },
    { label: 'Membership', desc: 'Plans and billing history', href: '/premium' },
    { label: 'Verification', desc: 'Identity, work and business', href: s('verification') },
  ] },
  { title: 'Support', items: [
    { label: 'Settings', desc: 'Account, privacy, voice', href: '/menu' },
    { label: 'Help and support', desc: 'FAQ and tickets', href: '/support' },
    { label: 'Privacy and terms', desc: 'Legal and demo notice', href: '/privacy' },
  ] },
];
