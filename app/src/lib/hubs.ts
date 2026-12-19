import type { Href } from 'expo-router';

/**
 * The four primary DEDRO areas shown first on Home. Each opens a hub that groups its features.
 * status: live = reads/writes the database today; demo = labelled sample data (no table yet).
 */
export type HubStatus = 'live' | 'demo';
export type HubItem = { label: string; desc: string; href: Href; status: HubStatus };
export type HubGroup = { title: string; items: HubItem[] };
export type Hub = { id: HubId; title: string; short: string; glyph: string; blurb: string; groups: HubGroup[] };
export type HubId = 'networking' | 'business' | 'finance' | 'ai';

const s = (slug: string) => `/s/${slug}` as Href;
const live = (label: string, desc: string, href: string): HubItem => ({ label, desc, href: href as Href, status: 'live' });
const demo = (label: string, desc: string, slug: string): HubItem => ({ label, desc, href: s(slug), status: 'demo' });

export const HUBS: Hub[] = [
  { id: 'networking', title: 'Networking', short: 'People, partners, investors', glyph: '◎', blurb: 'Find founders, professionals, investors and partners.', groups: [
    { title: 'People', items: [
      live('People and connections', 'Find people, send requests, chat', '/connections'),
      live('Messages', 'Your chats', '/notifications?tab=messages'),
      live('Profile', 'Your public and private view', '/profile'),
    ] },
    { title: 'Content and communities', items: [
      live('Feed', 'Stories and posts from companies', '/?mode=feed'),
      live('Communities', 'Groups, ideas and pitches', '/community'),
      live('Search', 'People, companies, jobs, events', '/search'),
    ] },
    { title: 'Opportunities', items: [
      live('Events', 'Book or host', '/discover/events'),
      live('Careers', 'Open roles and applications', '/discover/careers'),
      live('Investors', 'Open campaigns', '/discover/investors'),
      demo('Partnerships', 'Requests and proposals', 'partnerships'),
      demo('Marketplace', 'Products, services, suppliers', 'marketplace'),
    ] },
  ] },
  { id: 'business', title: 'Business', short: 'Idea to exit', glyph: '▤', blurb: 'Start, run, grow, sell or close a company.', groups: [
    { title: '1. Idea and plan', items: [
      demo('Idea Lab', 'Develop, score and compare ideas', 'idea-lab'),
      demo('Business plan', 'Structured plan with AI first draft', 'business-plan'),
      demo('Company formation', 'Structures, checklist, compliance', 'formation'),
    ] },
    { title: '2. Run the business', items: [
      live('My companies', 'Register, post, hire, applicants', '/company/mine'),
      demo('Workspace', 'Team, roles and company overview', 'workspace'),
      demo('Customers and sales', 'Pipeline from lead to sale', 'crm'),
      demo('Marketing', 'Campaigns, brand, content calendar', 'marketing'),
      demo('Products and inventory', 'Catalogue, stock, suppliers', 'inventory'),
      demo('People and HR', 'Employees, hiring, leave', 'hr'),
      demo('Projects', 'Tasks, boards, milestones', 'projects'),
      demo('Documents and compliance', 'Contracts, licences, reminders', 'documents'),
      demo('Customer support', 'Tickets and feedback', 'support'),
    ] },
    { title: '3. Grow and fund', items: [
      demo('Growth', 'New markets, locations, benchmarks', 'growth'),
      live('Capital', 'Back or start a campaign', '/fundraise'),
      live('Pitch a startup', 'Share your startup with investors', '/pitch'),
      demo('Fundraising and cap table', 'Pipeline, ownership, data room', 'funding-room'),
    ] },
    { title: '4. Sell or close', items: [
      demo('Exit and closure', 'Valuation, sale and closure checklists', 'exit'),
    ] },
  ] },
  { id: 'finance', title: 'Finance', short: 'Money and accounts', glyph: '◈', blurb: 'Personal and business money in one place. Demo money only.', groups: [
    { title: 'Personal', items: [
      live('Portfolio', 'Value, chart and allocation', '/portfolio'),
      live('Wallet', 'Demo money: add, send, withdraw', '/portfolio?view=wallet'),
      live('Investments', 'Holdings, profit and loss', '/portfolio?view=investments'),
      live('Record an investment', 'Add what you invested', '/portfolio-record'),
      demo('Goals', 'Targets and dates', 'goals'),
    ] },
    { title: 'Business accounts', items: [
      demo('Accounting', 'Ledger, statements, balance sheet', 'accounting'),
      demo('Invoices', 'Create and track', 'invoices'),
      demo('Expenses', 'Record and categorise', 'expenses'),
      demo('Cash flow', 'Burn rate, runway, break-even', 'cashflow'),
      demo('Budgets', 'Monthly targets and variance', 'budgets'),
    ] },
    { title: 'Insight', items: [
      demo('Transactions', 'Search and export', 'transactions'),
      demo('Analytics', 'Performance and risk', 'analytics'),
      demo('Reports', 'Statements', 'reports'),
      demo('Holdings', 'By category', 'holdings'),
      demo('Watchlist', 'Price alerts', 'watchlist'),
      demo('Markets', 'Sample market strip', 'markets'),
    ] },
  ] },
  { id: 'ai', title: 'AI & Tools', short: 'Assistants and automation', glyph: '✦', blurb: 'Ask, draft, analyse and create.', groups: [
    { title: 'Assistant', items: [
      live('AI Assistant', 'Ask anything, saved chats', '/ai'),
      live('Research', 'Briefs on a topic', '/ai?ws=research'),
      live('Documents', 'Paste text, get key points', '/ai?ws=documents'),
      live('Finance help', 'Ratios and valuation', '/ai?ws=finance'),
      live('Business help', 'Plans, pitches, pricing', '/ai?ws=business'),
    ] },
    { title: 'Create', items: [
      live('AI Studio', 'Posters and creative tools', '/poster'),
    ] },
    { title: 'Coming later', items: [
      demo('AI agents', 'Specialists and teams of agents', 'agents'),
      demo('Automation', 'Reports and reminders', 'automation'),
      demo('Knowledge base', 'Search your documents', 'knowledge'),
      demo('AI marketplace', 'Agents from developers', 'ai-market'),
      demo('Developer tools', 'API and integrations', 'developer'),
    ] },
  ] },
];

export const hubById = (id: string) => HUBS.find((h) => h.id === id);
