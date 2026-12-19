import type { DemoPage } from './demoContent';

/**
 * Sample pages for the business lifecycle. Fictional names and numbers, labelled Demo on screen.
 * Each becomes a real feature only when it has its own database table (see docs/BUSINESS-OS-ROADMAP.md).
 */
export const DEMO_BUSINESS: Record<string, DemoPage> = {
  'idea-lab': { title: 'Business Idea Lab', intro: 'Develop, score and compare ideas before you commit.', rows: [
    { t: 'Cloud kitchen for office parks', s: 'Demand: high · Startup cost: medium', v: '78/100', tone: 'gain' },
    { t: 'Coffee subscription box', s: 'Demand: medium · Startup cost: low', v: '66/100' },
    { t: 'B2B invoice-reminder tool', s: 'Demand: medium · Startup cost: low', v: '61/100' },
    { t: 'Idea checklist', s: 'Customer, competitors, market size, revenue model, risks', v: '5 steps' } ],
    foot: 'Scores are sample values. AI-written analysis must be checked against real market research.' },
  'business-plan': { title: 'Business plan builder', intro: 'Structured sections you edit. AI can draft a first version.', rows: [
    { t: 'Executive summary', s: 'Draft', v: '60%' }, { t: 'Company and product', s: 'Draft', v: '40%' }, { t: 'Target market and competitors', s: 'Not started', v: '0%' },
    { t: 'Pricing, marketing and sales', s: 'Not started', v: '0%' }, { t: 'Operations plan', s: 'Not started', v: '0%' },
    { t: 'Financial projections and break-even', s: 'Uses the Cash flow page', v: '0%' }, { t: 'SWOT and risks', s: 'Not started', v: '0%' } ],
    foot: 'Export to PDF arrives in a later version.' },
  formation: { title: 'Company formation', intro: 'Compare structures and track your registration checklist.', rows: [
    { t: 'Sole proprietorship', s: 'Simplest · owner has unlimited liability' }, { t: 'Partnership', s: 'Two or more owners · written deed advised' },
    { t: 'Limited liability partnership', s: 'Liability limited to contribution' }, { t: 'Private limited company', s: 'Separate legal entity · easiest to raise equity' },
    { t: 'Checklist: choose and check the name', s: 'Step 1', v: 'To do' }, { t: 'Checklist: founder agreement', s: 'Step 2', v: 'To do' }, { t: 'Checklist: filings and tax registration', s: 'Step 3', v: 'To do' } ],
    foot: 'General information only, for India and the UAE. DEDRO does not register companies and gives no legal advice. Confirm every step with the official registry and a qualified professional.' },
  workspace: { title: 'Business workspace', intro: 'One workspace per company: overview, team, tasks, documents and permissions.', rows: [
    { t: 'Orbit Mobility (sample)', s: 'Owner · 6 members', v: 'Active', tone: 'gain' }, { t: 'Kaveri Foods (sample)', s: 'Co-founder · 3 members', v: 'Active', tone: 'gain' },
    { t: 'Roles', s: 'Owner, co-founder, admin, finance manager, employee, external accountant, consultant' } ],
    foot: 'Real workspaces need company-level access rules in the database. Register a real company under My companies.' },
  accounting: { title: 'Accounting and bookkeeping', intro: 'Ledger, invoices, bills and statements. Double-entry rules apply in the real version.', rows: [
    { t: 'Chart of accounts', s: 'Assets, liabilities, equity, income, expenses', v: '42' }, { t: 'Invoices sent', s: 'This month', v: '₹3.2 L' },
    { t: 'Bills to pay', s: '4 due this week', v: '₹1.1 L', tone: 'loss' }, { t: 'Receivable', s: 'Not yet paid by customers', v: '₹2.4 L' },
    { t: 'Profit and loss', s: 'This quarter', v: '+₹4.8 L', tone: 'gain' }, { t: 'Balance sheet', s: 'As of today', v: 'Balanced' } ],
    foot: 'Sample numbers. The real version calculates with tested code and an append-only ledger; AI only explains the results.' },
  invoices: { title: 'Invoices', intro: 'Create, send and track invoices.', rows: [
    { t: 'INV-0042 · Kaveri Foods', s: 'Due in 6 days', v: '₹84,000' }, { t: 'INV-0041 · Nimbus Labs', s: 'Paid', v: '₹1,20,000', tone: 'gain' },
    { t: 'INV-0040 · Blue Harbor', s: 'Overdue 9 days', v: '₹36,500', tone: 'loss' } ], foot: 'Sample invoices. Sending and payment collection are not connected.' },
  expenses: { title: 'Expenses', intro: 'Record and categorise what the business spends.', rows: [
    { t: 'Rent', s: 'Monthly, recurring', v: '₹45,000', tone: 'loss' }, { t: 'Software subscriptions', s: 'Monthly', v: '₹8,400', tone: 'loss' },
    { t: 'Marketing', s: 'This month', v: '₹22,000', tone: 'loss' }, { t: 'Travel', s: 'This month', v: '₹6,300', tone: 'loss' } ] },
  cashflow: { title: 'Cash flow and runway', intro: 'Where money comes from, where it goes, how long it lasts.', rows: [
    { t: 'Cash in (month)', v: '₹6.2 L', tone: 'gain' }, { t: 'Cash out (month)', v: '₹4.1 L', tone: 'loss' }, { t: 'Net cash flow', v: '+₹2.1 L', tone: 'gain' },
    { t: 'Burn rate', s: 'Average monthly spend', v: '₹4.1 L' }, { t: 'Runway', s: 'Cash balance ÷ burn rate', v: '9.3 months' }, { t: 'Break-even', s: 'Fixed costs ÷ margin per sale', v: '212 sales' } ],
    foot: 'Sample numbers. Runway and break-even are simple formulas, not forecasts.' },
  budgets: { title: 'Budgets', intro: 'Set monthly targets and see variance.', rows: [
    { t: 'Marketing', s: 'Budget ₹25,000', v: '88%' }, { t: 'Operations', s: 'Budget ₹1,50,000', v: '97%', tone: 'loss' }, { t: 'Salaries', s: 'Budget ₹3,00,000', v: '100%' } ] },
  crm: { title: 'Customers and sales pipeline', intro: 'Leads to completed sales, stage by stage.', rows: [
    { t: 'Lead', s: '14 contacts', v: '₹6.0 L' }, { t: 'Contacted', s: '9 contacts', v: '₹4.2 L' }, { t: 'Proposal sent', s: '5 contacts', v: '₹3.1 L' },
    { t: 'Negotiation', s: '2 contacts', v: '₹1.8 L' }, { t: 'Won', s: 'This month', v: '₹2.4 L', tone: 'gain' }, { t: 'Lost', s: 'This month', v: '₹0.9 L', tone: 'loss' } ] },
  marketing: { title: 'Marketing and brand', intro: 'Campaigns, content calendar and brand kit.', rows: [
    { t: 'Brand profile', s: 'Name, logo, colours, voice' }, { t: 'Campaign: Diwali offer', s: 'Running', v: '2.8% conversion', tone: 'gain' },
    { t: 'Content calendar', s: '12 posts planned' }, { t: 'Customer acquisition cost', s: 'Spend ÷ new customers', v: '₹640' } ], foot: 'Poster and image creation is in AI Studio.' },
  inventory: { title: 'Products and inventory', intro: 'Optional. Service businesses can leave this off.', rows: [
    { t: 'Cold brew bottle 250 ml', s: 'SKU CB-250 · reorder at 40', v: '112 in stock' }, { t: 'Filter coffee 500 g', s: 'SKU FC-500', v: '28 in stock', tone: 'loss' },
    { t: 'Purchase order PO-17', s: 'Supplier: Hill Beans', v: 'Sent' } ] },
  hr: { title: 'People and HR', intro: 'Employees, hiring, leave and reviews.', rows: [
    { t: 'Employees', s: 'Sample team', v: '6' }, { t: 'Open roles', s: 'Posted under Careers', v: '2' }, { t: 'Leave requests', s: 'Waiting for approval', v: '1' },
    { t: 'Payroll preparation', s: 'Salary records only. Statutory deductions need local validation.' } ],
    foot: 'DEDRO does not calculate payroll tax. A payroll provider or accountant must confirm deductions.' },
  projects: { title: 'Projects and tasks', intro: 'Kanban board, milestones and approvals.', rows: [
    { t: 'To do', s: '5 tasks' }, { t: 'In progress', s: '3 tasks' }, { t: 'In review', s: '2 tasks' }, { t: 'Done', s: '11 tasks', tone: 'gain' } ] },
  documents: { title: 'Documents and compliance', intro: 'Contracts, licences, expiry reminders and a compliance calendar.', rows: [
    { t: 'Founder agreement', s: 'Signed', v: 'Active', tone: 'gain' }, { t: 'Trade licence', s: 'Expires in 41 days', v: 'Renew', tone: 'loss' },
    { t: 'Insurance policy', s: 'Expires in 200 days' }, { t: 'Trademark application', s: 'Pending' } ],
    foot: 'AI can summarise documents. Legal documents must be reviewed by a qualified professional.' },
  support: { title: 'Customer support', intro: 'Tickets, knowledge base and feedback.', rows: [
    { t: 'Open tickets', v: '7' }, { t: 'Average first reply', v: '3.2 h' }, { t: 'Satisfaction', v: '4.4 / 5', tone: 'gain' } ] },
  growth: { title: 'Growth and expansion', intro: 'New markets, locations, partners and benchmarks.', rows: [
    { t: 'New market: UAE', s: 'Research checklist', v: 'Draft' }, { t: 'New location: Mysuru', s: 'Budget and timeline', v: 'Idea' },
    { t: 'Franchise plan', s: 'Not started' }, { t: 'Competitor monitor', s: '3 tracked', v: 'Weekly' } ] },
  'funding-room': { title: 'Fundraising and cap table', intro: 'Pipeline, pitch deck, investor updates and ownership.', rows: [
    { t: 'Founders', s: 'Sample cap table', v: '72%' }, { t: 'Employee pool', v: '8%' }, { t: 'Seed investors', v: '20%' },
    { t: 'Pipeline: Seed round', s: '6 investors contacted', v: '₹1 Cr target' }, { t: 'Due diligence room', s: 'Financials, contracts, cap table' } ],
    foot: 'Sample. Real fundraising for equity is regulated; DEDRO never handles investment payments. Open campaigns are under Capital.' },
  exit: { title: 'Sell or close a business', intro: 'Valuation, buyer search, due diligence and an orderly closure.', rows: [
    { t: 'Valuation estimate', s: 'Revenue multiple method (sample)', v: '₹3.5–4.2 Cr' }, { t: 'Sale checklist', s: 'Financials, contracts, staff, handover', v: '0 of 9' },
    { t: 'Closure checklist', s: 'Invoices, liabilities, staff exit, contracts, tax, archive', v: '0 of 8' } ],
    foot: 'Estimates are not valuations. Sale and closure need a lawyer and an accountant.' },
  agents: { title: 'AI agents', intro: 'Specialists with their own instructions and limits.', rows: [
    { t: 'Business Startup Agent', s: 'Idea to plan' }, { t: 'Finance Agent', s: 'Explains your numbers' }, { t: 'Marketing Agent', s: 'Positioning and content' },
    { t: 'Recruitment Agent', s: 'Job descriptions and screening' }, { t: 'Legal Document Assistant', s: 'Drafts for professional review' } ],
    foot: 'Today the Assistant has four workspaces (Research, Documents, Finance, Business). Separate agents and teams of agents are planned.' },
  automation: { title: 'Automation', intro: 'Scheduled reports, reminders and alerts.', rows: [
    { t: 'Weekly financial summary', s: 'Every Monday', v: 'Off' }, { t: 'Invoice reminder', s: '3 days before due', v: 'Off' }, { t: 'Follow-up reminder', s: 'No reply in 5 days', v: 'Off' } ],
    foot: 'Needs background jobs. Not connected yet; nothing runs.' },
  knowledge: { title: 'Knowledge base', intro: 'Company documents the AI can search, with sources shown.', rows: [
    { t: 'Upload documents', s: 'PDF, spreadsheet, notes' }, { t: 'Permission-aware search', s: 'Only what each person may see' } ],
    foot: 'Needs private storage and vector search. Not connected yet.' },
  'ai-market': { title: 'AI marketplace', intro: 'Agents and tools from other developers.', rows: [
    { t: 'Browse agents', s: 'Ratings and reviews' }, { t: 'Publish an agent', s: 'Versions and permissions' } ], foot: 'Planned for a later version.' },
  developer: { title: 'Developer tools', intro: 'API keys, webhooks and integrations.', rows: [
    { t: 'API access', s: 'Planned' }, { t: 'Webhooks', s: 'Planned' } ], foot: 'Planned for a later version.' },
};
