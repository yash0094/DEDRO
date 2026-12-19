# DEDRO feature inventory and simplification (20 Dec 2026)

Built from the code (the live site could not be opened from the build workspace). Menu source: `app/src/lib/services.ts`.
Live = reads and writes the database. Demo = labelled sample data, no database table yet.

| Feature | Screen | Data | Class | What was done |
|---|---|---|---|---|
| Home dashboard | `/` | Live | Essential | Real tiles that count up, skeletons, collapsible panels |
| Feed and stories | `/?mode=feed` | Live | Essential | Stories + feed combined into one item |
| Portfolio, wallet, investments | `/portfolio` | Live | Essential | One page, three views via section tabs; record investment inside |
| Profile | `/profile` | Live | Essential | Strength checklist, verification, tabs |
| Notifications and messages | `/notifications` | Live | Essential | Mark all read, filters |
| Search | `/search` | Live | Essential | Unified: people, businesses, jobs, events, campaigns; recent searches; Ask AI |
| Discover hub | `/discover` | Mixed | Supporting | 10 categories, Live/Demo labels |
| Businesses | `/discover/businesses` | Live | Essential | Search, verified filter, sort; Near me and Register inside |
| Near me | `/nearby` | Live | Supporting | Combined into Businesses (button) |
| Careers | `/discover/careers` | Live | Essential | Filters by work mode; My applications and Post a job inside |
| Work and Earn | `/work` | Live | Essential | Listed as Home › Opportunities |
| Applications | `/my-work` | Live | Essential | Unchanged |
| My companies, post, job, applicants | `/company/*`, `/applicants` | Live | Essential (owners) | Combined under My companies |
| Capital / fundraising | `/fundraise` | Live | Supporting | Investors list = open campaigns |
| Pitch a startup | `/pitch` | Live | Supporting | Inside Communities |
| Communities, ideas, DEDRO Special | `/community` | Live | Supporting | One item, tabs inside |
| Events | `/discover/events` | Live | Supporting | Host an event inside |
| People and connections | `/connections` | Live | Essential | Discover people + connections + profiles combined |
| AI assistant and workspaces | `/ai` | Live (Gemini) | Supporting | 5 workspaces, saved conversations on device |
| AI Studio (posters) | `/poster` | Live (Gemini) | Supporting | Renamed from AI Poster |
| Membership | `/premium` | Static | Supporting | Nothing is charged; crash on web fixed |
| Appearance | `/appearance` | Device | New | Reduce motion and intro sound |
| Security and account | `/menu` | Live | Essential | Log out, delete account, admin; duplicate feature list removed |
| Holdings, Watchlist, Transactions, Analytics, Reports, Goals | `/s/*` | Demo | Need tables | Kept, labelled Demo |
| Ventures, Marketplace, Partnerships | `/s/*` | Demo | Need tables | Kept, labelled Demo |
| Academy, Courses, Certificates, Verification, Saved | `/s/*` | Demo | Need tables | Kept, labelled Demo |
| Removed as duplicates | — | — | Duplicate | Demo Events, Opportunities, Research, Studio, Learning paths, Progress, Activity history pages (real or merged versions exist) |

## External dependencies
- Supabase (database, auth, storage, edge functions): connected through Render settings.
- Cloudflare Turnstile: sign-in check.
- Gemini: AI assistant and poster maker (server-side key, 20 questions a day).
- Not connected: live market data, payments, PDF generation, document upload to AI. Screens that would need them are labelled Demo or say so.
