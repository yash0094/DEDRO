/** Fictional sample data for the demo screens. Nothing here is real, live or advice. */
export type DemoRow = { t: string; s?: string; v?: string; tone?: 'gain' | 'loss' };
export type DemoPage = { title: string; intro: string; rows: DemoRow[]; foot?: string };

export const DEMO: Record<string, DemoPage> = {
  saved: { title: 'Saved and activity', intro: 'Everything you bookmarked, plus history and searches.', rows: [
    { t: 'Saved companies', s: 'Orbit Mobility, Kaveri Foods', v: '2' }, { t: 'Saved posts', s: 'Bookmarked from the feed', v: '5' },
    { t: 'Saved jobs', s: 'Waiting for your application', v: '3' }, { t: 'Recently viewed', s: 'Last 7 days', v: '12' },
    { t: 'Search history', s: 'Clear or export any time', v: '8' } ] },
  courses: { title: 'Courses', intro: 'Short courses on startup finance and careers.', rows: [
    { t: 'Startup finance basics', s: '8 lessons · beginner', v: '62%' }, { t: 'Reading a balance sheet', s: '6 lessons · beginner', v: '100%', tone: 'gain' },
    { t: 'Pitching to investors', s: '5 lessons · intermediate', v: '0%' }, { t: 'Valuation in plain words', s: '7 lessons · intermediate', v: '0%' },
    { t: 'Your first job offer', s: '4 lessons · beginner', v: '25%' } ] },
  paths: { title: 'Learning paths', intro: 'Courses in a sensible order for one goal.', rows: [
    { t: 'First-time investor', s: 'Finance basics → Balance sheets → Valuation', v: '3 courses' },
    { t: 'Founder', s: 'Finance basics → Pitching → Valuation', v: '3 courses' },
    { t: 'Job seeker', s: 'Your first job offer → Reading a balance sheet', v: '2 courses' } ] },
  progress: { title: 'Progress', intro: 'Lessons finished and time spent. Sample numbers.', rows: [
    { t: 'Lessons finished this month', v: '11', tone: 'gain' }, { t: 'Time spent', s: 'This month', v: '3 h 20 m' },
    { t: 'Current streak', v: '4 days' }, { t: 'Courses completed', v: '1' } ] },
  activity: { title: 'Activity history', intro: 'Searches and pages you viewed. Clear or export any time.', rows: [
    { t: 'Searched "seed investors"', s: 'Today' }, { t: 'Viewed Orbit Mobility', s: 'Yesterday' },
    { t: 'Viewed Product analyst role', s: '2 days ago' }, { t: 'Searched "Bengaluru events"', s: 'Last week' } ] },
  holdings: { title: 'Holdings', intro: 'Allocation by category. Sample values.', rows: [
    { t: 'Startups', s: '38% of portfolio', v: '₹25.9 L', tone: 'gain' }, { t: 'Listed companies', s: '27%', v: '₹18.4 L', tone: 'gain' },
    { t: 'Funds', s: '20%', v: '₹13.6 L' }, { t: 'Cash (demo wallet)', s: '12%', v: '₹8.4 L' }, { t: 'Other', s: '3%', v: '₹2.0 L', tone: 'loss' } ],
    foot: 'Prices in this demo are simulated and not live.' },
  transactions: { title: 'Transactions', intro: 'Search and filter your activity. Demo money only.', rows: [
    { t: 'Added to wallet', s: 'Today, bank transfer', v: '+₹10,000', tone: 'gain' }, { t: 'Sent to Priya', s: 'Yesterday', v: '−₹2,500', tone: 'loss' },
    { t: 'Event ticket', s: '3 days ago', v: '−₹499', tone: 'loss' }, { t: 'Work payout', s: '5 days ago', v: '+₹4,200', tone: 'gain' },
    { t: 'Withdrawal to own bank', s: 'Last week', v: '−₹5,000', tone: 'loss' } ] },
  watchlist: { title: 'Watchlist', intro: 'Lists and price alerts. Simulated prices.', rows: [
    { t: 'Orbit Mobility', s: 'Alert above ₹120', v: '₹112.4', tone: 'gain' }, { t: 'Kaveri Foods', s: 'No alert', v: '₹84.1', tone: 'loss' },
    { t: 'Nimbus Labs', s: 'Alert below ₹60', v: '₹63.8', tone: 'gain' }, { t: 'Blue Harbor Energy', s: 'No alert', v: '₹201.0', tone: 'gain' } ] },
  markets: { title: 'Markets', intro: 'Indices, movers and news. Not live market information.', rows: [
    { t: 'Index A', s: '1 day', v: '+0.42%', tone: 'gain' }, { t: 'Index B', s: '1 day', v: '−0.18%', tone: 'loss' },
    { t: 'Top mover', s: 'Nimbus Labs', v: '+4.6%', tone: 'gain' }, { t: 'Top loser', s: 'Kaveri Foods', v: '−2.1%', tone: 'loss' },
    { t: 'Economic calendar', s: 'Sample: policy meeting this week' } ], foot: 'Marked: not live market information.' },
  analytics: { title: 'Analytics', intro: 'Performance, volatility and drawdown. Sample numbers.', rows: [
    { t: 'Return, 1 year', v: '+33.45%', tone: 'gain' }, { t: 'Volatility', s: 'Annualised', v: '11.2%' }, { t: 'Max drawdown', v: '−6.8%', tone: 'loss' },
    { t: 'Income vs expenses', s: 'This month', v: '₹62k / ₹41k' }, { t: 'Best month', v: 'March', tone: 'gain' } ] },
  reports: { title: 'Reports', intro: 'Financial summary and statements as PDF or CSV.', rows: [
    { t: 'Financial summary', s: 'This quarter', v: 'PDF' }, { t: 'Portfolio report', s: 'Allocation and returns', v: 'PDF' },
    { t: 'Investment report', s: 'All positions', v: 'CSV' }, { t: 'Transaction report', s: 'Custom date range', v: 'CSV' },
    { t: 'Monthly statement', s: 'November', v: 'PDF' } ], foot: 'Downloads arrive in a later version.' },
  goals: { title: 'Goals', intro: 'Savings, investment and portfolio goals with a target and date.', rows: [
    { t: 'Emergency fund', s: 'Target ₹3 L by Jun 2027', v: '64%', tone: 'gain' }, { t: 'First startup investment', s: 'Target ₹1 L by Mar 2027', v: '40%' },
    { t: 'Portfolio ₹80 L', s: 'By Dec 2027', v: '85%', tone: 'gain' } ] },
  ventures: { title: 'Ventures', intro: 'Startups by stage, with funding progress and interested investors.', rows: [
    { t: 'Nimbus Labs', s: 'Seed · team of 9 · 14 investors', v: '72%' }, { t: 'Kaveri Foods', s: 'Pre-seed · team of 5 · 6 investors', v: '35%' },
    { t: 'Blue Harbor Energy', s: 'Series A · team of 31 · 22 investors', v: '88%' } ], foot: 'Fictional companies. Not an offer or advice.' },
  marketplace: { title: 'Marketplace', intro: 'Browse products and services, save, list your own and reply to enquiries.', rows: [
    { t: 'Brand identity package', s: 'Studio Lumen', v: '₹18,000' }, { t: 'Accounting for startups', s: 'Ledger & Co', v: '₹6,000/mo' },
    { t: 'Cloud credits bundle', s: 'Nimbus Labs', v: '₹9,500' }, { t: 'Packaging design', s: 'Kaveri Foods', v: '₹12,000' } ] },
  partnerships: { title: 'Partnerships', intro: 'Browse requests, post yours, accept or decline proposals.', rows: [
    { t: 'Distribution partner wanted', s: 'Kaveri Foods · open', v: 'Open' }, { t: 'Co-marketing campaign', s: 'Orbit Mobility · received', v: 'New' },
    { t: 'Logistics integration', s: 'Your request · sent', v: 'Pending' } ] },
  opportunities: { title: 'Opportunities', intro: 'Jobs, collaborations and programmes with closing dates.', rows: [
    { t: 'Product analyst', s: 'Orbit Mobility · closes 30 Dec', v: 'Job' }, { t: 'Founder programme', s: 'Applications close 15 Jan', v: 'Programme' },
    { t: 'Design collaboration', s: 'Studio Lumen · closes 10 Jan', v: 'Collab' } ] },
  studio: { title: 'Studio', intro: 'AI tools for documents, spreadsheets, models and plans.', rows: [
    { t: 'Revenue model', s: 'Build a 3-year forecast' }, { t: 'Valuation model', s: 'Sample method comparison' },
    { t: 'Business plan', s: 'Outline and sections' }, { t: 'Interview prep', s: 'Practice questions' }, { t: 'Spreadsheet analysis', s: 'Upload a file and ask' } ],
    foot: 'Answers are labelled "Live AI" or "Sample mode". Sample answers never pretend a real model ran.' },
  research: { title: 'Research', intro: 'Enter a topic, scope and depth, get a brief with sources.', rows: [
    { t: 'EV charging in India', s: 'Saved brief · 6 sources' }, { t: 'Food-tech funding trends', s: 'Saved brief · 4 sources' },
    { t: 'New brief', s: 'Choose topic, scope, depth' } ] },
  academy: { title: 'Academy', intro: 'Courses with lessons and progress. Save, continue, complete.', rows: [
    { t: 'Startup finance basics', s: '8 lessons', v: '62%' }, { t: 'Reading a balance sheet', s: '6 lessons', v: '100%', tone: 'gain' },
    { t: 'Pitching to investors', s: '5 lessons', v: '0%' } ] },
  certificates: { title: 'Certificates', intro: 'Demo certificates for finished courses.', rows: [
    { t: 'Reading a balance sheet', s: 'Completed · demo certificate', v: 'View' } ], foot: 'Demo certificates. Not accredited.' },
  verification: { title: 'Verification', intro: 'Simulated identity, work and business checks.', rows: [
    { t: 'Identity check', s: 'Simulated · no documents collected', v: 'Demo' }, { t: 'Work check', s: 'Simulated', v: 'Demo' }, { t: 'Business check', s: 'Simulated', v: 'Demo' } ],
    foot: 'Nothing is really verified in this demo.' },
};
