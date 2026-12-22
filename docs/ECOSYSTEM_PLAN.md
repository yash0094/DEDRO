# DEDRO ecosystem expansion: audit, preservation and placement plan

22 December 2026. **For your approval. Nothing in the app has changed.**

The baseline is the app on the `readiness` branch (commit `6379cef`), because that is what goes live when you say "publish". If you want the baseline to be the older live version instead, say so.

---

## 0. In one minute

- **About 60% of the 12 divisions already exists.** It is spread over CORE, CIRCLE, EXPLORE, CREDO, INTEL, DEALS, CAPITAL, PULSE, VENTURE and EXECUTE. Most of the work is filling gaps inside those places, not building a second app.
- **No new tab, no new header button, no renamed label.** Every new feature goes into an existing screen, a sub-tab, a contextual button, or one new line in the existing More menu.
- **The 12 division names stay inside the code and the documents, not on screen.** Five of them already mean something else in DEDRO: CORE is the member feed, CAPITAL is the investor's portfolio tab, VENTURE is a founder tab, STUDIO is the poster tool, and INTEL is an investor tab. Showing them with a second meaning would confuse people.
- **What needs outside services:**
  - Video and audio meetings need a meeting service (LiveKit, free tier).
  - E-mails need an e-mail sender.
  - Meeting recording and transcription cost money.
- **What stays blocked:** investing real money, crowdfunding with money, payments, real tax invoices and paying salaries. These need a lawyer and licensed partners.
- **Suggested start: after the demo on 24 December**, on a separate branch (`ecosystem`), so nothing touches the demo.

---

## 1. Audit: what DEDRO is today

| Part | Today |
|---|---|
| Screens | 96 screen files: 91 behind sign-in, 5 for signing in |
| Environments | Member (user), Investor, Founder. One account, switch from the header. 4 bottom tabs each |
| Bottom tabs | **Member:** CORE · CIRCLE · EXPLORE · CREDO. **Investor:** INTEL · DEALS · CAPITAL · CREDO. **Founder:** PULSE · VENTURE · EXECUTE · CREDO |
| Header | DEDRO logo (home) · environment switch · Search · Notifications · More |
| More menu | Per environment: shortcuts, environment switch, Contact support, menu search, then groups (for example Founder: Home, My businesses, Operations, Hiring, Funding, Grow, Network, Founder profile, Shared, Settings) |
| Theme | One dark theme, "Quantum Nexus" (`app/src/theme.ts`): obsidian backgrounds, electric cyan and blue accents. Times New Roman everywhere. There is **no light mode**; Appearance says "A light theme is planned". I will not add one |
| Shared components | 46 (`ui.tsx`, `kit.tsx`, `icons.tsx`, Header, BottomNav, Sidebar, PostCard, charts and so on) |
| Database | 99 tables, 527 access rules, every rule in the database (Supabase Postgres) |
| Sign-in | Supabase Auth: e-mail and password, Google, guest. Cloudflare Turnstile bot check |
| Server programs | 2: `ai-assistant` and `ai-poster` (Google Gemini) |
| Outside services | Supabase, Render (website), Cloudflare Turnstile, Google sign-in, Google Gemini. No payment provider |
| Live updates | None yet. Chats and lists ask the database again every few seconds. Supabase Realtime is free but unused |
| Parked work | Branch `phase3-founder-ops`: database for HR, payroll records, stock and approvals (1,460 lines, 314 tests). It needs renumbering to 0016 |
| Working | See `LAUNCH_READINESS_REPORT.md`: 27 of 39 features fully verified, the rest partly done or waiting for an outside service; 0 broken |

---

## 2. Preservation register

### 2.1 What is protected

| Kind | Where it lives | How it is protected |
|---|---|---|
| Colours, sizes, corners, spacing, font | `app/src/theme.ts` | Guard script |
| Shared components | `ui.tsx`, `kit.tsx`, `icons.tsx`, `SectionTabs.tsx` | Guard script. New screens use them, never change them |
| Navigation | `tabs.ts`, `nav.ts`, `mode.ts`, `menu.tsx`, `Header.tsx`, `BottomNav.tsx`, `Sidebar.tsx`, `ModeSheet.tsx`, `ModeSwitch.tsx`, both `_layout.tsx` | Guard script |
| Branding | `Logo.tsx`, `app.json`, `app/assets` | Guard script |
| Legal and membership wording | `legal.ts` | Guard script |
| Words on every screen | 6,197 labels (buttons, tabs, links, headings) on 91 screens × 4 environments; a fresh copy compared against it lost 0 | Baseline comparison |
| Look of every screen | 364 pictures, one per screen and environment | Kept for side-by-side checks |
| Everything working | 3,294 database checks, 70 screen tests, 58 journeys, 2,990 button presses | Rerun after every phase |

### 2.2 Terms that will not be renamed (examples)

- **Tab labels:** CORE, CIRCLE, EXPLORE, CREDO, INTEL, DEALS, CAPITAL, PULSE, VENTURE, EXECUTE
- **Environment names:** Member, Investor, Founder. The More screen calls them "Environment"
- **Feed actions:** Appreciate, Discuss, Circulate, Amplify, Bookmark, Hide
- **Plans:** Member, Pro, Business
- **Founder menu groups:** Money, Customers, People and projects, Company, AI assistants (drafts only)
- **Menu labels:** Studio, Academy, Marketplace, Careers, Opportunities, Ventures, Fundraising, Deals, Research Centre and the rest of `nav.ts`

### 2.3 The tools that enforce it

- **`scripts/preserve-check.mjs`** fails when a protected file changes and `docs/APPROVED_CHANGES.md` does not name it with your approval. It also lists every existing screen file that changed. It will run in the GitHub checks.
- **`app/e2e-staging/baseline.spec.ts`** records the labels of every screen. In compare mode it fails when an existing label disappears or changes. New labels are allowed; lost ones are not.

---

## 3. The 12 divisions: what exists, what is missing

Legend: ✅ exists and works · ➕ to build · 🔌 needs an outside service · ⚖️ needs a lawyer or licence first, not built.

| Division | Already in DEDRO | To build |
|---|---|---|
| **A. CORE** (identity) | ✅ Profiles (CREDO), work and education, KYC by a person, security page, delete account, download data, membership, notifications in the app, roles (admin, moderator), company team rights | ➕ 2FA for everyone (admins first) · ➕ notification settings per kind · ➕ "sign out on all devices" · 🔌 e-mail copies of important notifications |
| **B. SOCIAL** | ✅ Posts, photos, polls, stories, highlights, video (Motion), communities, company pages, networking, events, discussions, creator page, Explore, feed ranking | ➕ Industry topics for communities · 🔌 live broadcasting (with meetings, later) |
| **C. EXCHANGE** | ✅ One-to-one messages, blocking, reports | ➕ Group chats with admins · ➕ message threads (replies) · ➕ reactions · ➕ polls in chats · ➕ files (with size limits) · ➕ voice messages (up to 60 s) · ➕ short video messages · ➕ message search · ➕ private communities (invite or approval) · ➕ company channels · ➕ live delivery (Supabase Realtime) |
| **D. BOARDROOM** | Nothing yet | 🔌 Video and audio meetings, instant and scheduled, screen sharing, meeting chat, waiting room, invitations, attendance, history (LiveKit free tier) · ➕ meeting notes and minutes typed by people · 🔌 recording with consent, transcription, AI minutes (paid service, later) · ➕ shared whiteboard in a meeting (with STUDIO) · 🔌 breakout rooms (later) |
| **E. COMMAND** | ✅ Finance (ledger, invoices as records, profit), Customers (CRM, pipeline), Projects and tasks, Team and access, Legal, Documents, Cap table, Launch tools, PULSE dashboard | ➕ Departments and employees, approvals, stock, payroll *records* (the parked database) · ➕ budgets · ➕ milestones and deadlines · ➕ business calendar (tasks, milestones, meetings, events together) · ➕ simple automations ("when X, then Y") · ➕ business reports (PDF) · ⚖️ paying salaries |
| **F. VENTURES** | ✅ Company directory, company pages, founder profiles, Ventures by stage, 200 Bengaluru companies with history and sources, company updates, partnerships, opportunities, ideas | ➕ Compare companies (for everyone, not only in Deals) · ➕ "Launch" announcement on a company page · ➕ industry pages |
| **G. CAPITAL** | ✅ Investor directory and profiles, funding rounds with review, demo pledges, deal flow and checks, notes, portfolio, analytics, simulated markets and charts, Research Centre, interest without money | ➕ Due-diligence **data rooms** (a founder lets one investor see chosen documents, with a log of who opened what) · ➕ round page "Ask a question" and "Book a meeting" · ➕ investment courses in Academy · 🔌 financial news headlines with links · ⚖️ real investing, real crowdfunding, live prices |
| **H. CAREERS** | ✅ Jobs, internships and gigs, applications with six steps, hiring dashboard, employer pages, private CVs during an application, certificates | ➕ CV builder (from CREDO to PDF) · ➕ portfolio section on CREDO · ➕ skills checked by Academy tests · ➕ interview scheduling · 🔌 video interviews (Boardroom) · ➕ freelancing as offers on Marketplace · ⚖️ paying freelancers |
| **I. MARKETPLACE** | ✅ Listings (products, services), enquiries, partnerships | ➕ Vendor page on the company page · ➕ quotations (reply to an enquiry with prices) · ➕ orders and invoices as **records** · ➕ reviews after a finished order · ➕ order status tracking · ➕ wholesale and B2B filters · ⚖️ taking payments, real GST invoices |
| **J. ACADEMY** | ✅ 6 courses, progress, certificates | ➕ Tests with marks · ➕ workshops and webinars (events with a meeting link) · ➕ a community for each course · ➕ more courses (business, finance, marketing, sales, leadership, technology) |
| **K. STUDIO** | ✅ Posters and brand tools · ✅ company Documents (private files up to 10 MB, shared with investors) | ➕ Document editor · ➕ simple spreadsheet · ➕ slides · ➕ PDF viewer with notes · ➕ whiteboard, mind map and flowchart · ➕ business plan and pitch deck templates · ➕ financial model template · ➕ version history · ➕ editing together live · ➕ research library (saved pages and notes) |
| **L. INTELLIGENCE** | ✅ Assistant with saved chats, AI research, finance, business and documents (drafts and explanations only), AI posters, daily limits per plan | ➕ More assistants on the same screen: career, marketing, developer, meeting, data, workflow · ➕ AI search inside DEDRO ONE · ➕ one assistant that hands a question to the right specialist · ➕ the AI may *prepare* actions (a draft invoice, a task), and a person always presses "Confirm" · ➕ the AI only reads what that person may read |
| **DEDRO ONE** | ✅ Search (people, companies, roles, events, rounds, posts, communities), menu search | ➕ The same Search button also finds your conversations, documents, projects and tasks, offers "Ask AI" and "Start…" (new post, meeting, invoice, round and so on), and opens with Ctrl+K or ⌘K on a computer |

---

## 4. Architecture: built around what is there

**Same backbone.** One Supabase project: one sign-in, one database with rules on every table, one file store, and the same `notify()` for all notifications. New features get their own tables and screens, so nothing existing is rewritten.

| Need | Choice | Why |
|---|---|---|
| Live chat, typing, "online" | Supabase Realtime | Already included in Supabase, no new account. The app falls back to asking every few seconds |
| Group chats, threads, reactions | New tables `conversations`, `conversation_members`, `conversation_messages` | The existing one-to-one `messages` table stays as it is, so nothing breaks. Old chats show next to the new ones |
| Files, voice, video messages | Supabase Storage, one folder per conversation, size limits per plan | The free plan has 1 GB of files in total, so the limits are needed from day one |
| Video and audio meetings, screen sharing | LiveKit Cloud, free "Build" plan | Free up to 5,000 minutes a month, up to 100 people at once; the allowance is a hard stop, so no surprise bills |
| Meeting access | A small server program gives a one-meeting pass only to people who may join | The LiveKit secret key never reaches the app |
| Editing together (docs, boards) | Shared editing over Supabase Realtime, saved as versions | Free, works on the website first |
| Editors | Proven open-source pieces (text editor, whiteboard, PDF viewer) inside the existing design | Loaded only when opened, so the first visit does not get bigger |
| Search (DEDRO ONE) | One database function that asks each part and applies the same rules | Nobody can find what they may not open |
| AI | The existing `ai-assistant` program with more workspaces. It gets only what the person may read | AI prepares, people confirm |
| E-mail | An e-mail service with a free tier (for example Resend), key stored in Supabase | You create the account |
| Monitoring | Existing error log + a free GitHub check every 5 minutes that tells you when the site is down | No new account |
| Backups | By hand today (`OPERATIONS.md`); daily with Supabase Pro | Your decision |

**Known limits (honest):**
- **Phone app:** editors, whiteboards and meetings come to the website first. In the phone app they open in a web view at first, so they will feel less smooth there.
- **Free plans:**
  - Supabase stops at 500 MB of data and 1 GB of files.
  - LiveKit stops at 5,000 minutes a month, which is about 40 one-hour meetings of two people.
- **Not Zoom, Notion or Slack:** DEDRO gets solid, useful versions of these tools, connected to everything else, but not equal to each of those products.

**Security:** every new table gets the same rules as today (the owner, or the members of that conversation, company or meeting, and nobody else). Files can only be opened by members, and limits stop spam. Every new feature is added to the access-control test (`ACCESS_MATRIX.md`), the attack tests and the button test before it is called done.

---

## 5. Placement map: where every new thing lives

**Rule: the 4 tabs × 3 environments and the 5 header buttons stay exactly as they are.** New things go:
1. **inside an existing screen**: a sub-tab, a button or a section;
2. **as one new line in an existing More group**, only where a feature needs its own screen (marked **NEW LINE**); each of these needs your approval because it touches `nav.ts`.

| New capability | Where it lives | Why there |
|---|---|---|
| Group chats, threads, reactions, polls, files, voice and video messages | Inside **Messages** (button "New group", search box, a ⋯ menu on each message) | People already go there to talk |
| Message search | Search box at the top of **Messages**, and in DEDRO ONE | Where people look for old messages |
| Private communities, industry topics | **Communities**: "Private" choice when creating one; topic filter | Same place as public communities |
| Company channels | **Company page**: "Channel" button, which opens a community the company owns | It belongs to the company |
| Meetings (Boardroom) | Started from the context: a **call button in a chat or group**, "Book a meeting" on a **person**, a **round**, a **deal** and a **hiring** step. The list of your meetings: **NEW LINE "Meetings"** in the Network group (all environments) | Meetings happen with someone about something |
| Meeting notes and minutes | Inside each meeting, kept in **Meetings** history | Next to the meeting |
| Departments, employees, approvals, payroll records, stock, budgets | **EXECUTE**: new tiles in its existing groups (People and projects: Departments, Approvals; Money: Budgets, Payroll; Company: Stock). **NEW LINES** in the Operations group of More | EXECUTE already "runs the open company" |
| Business calendar | **EXECUTE** tile "Calendar" (tasks, milestones, meetings); for members, the existing **Events > Calendar** view also shows their meetings | One calendar per context, not a second calendar app |
| Automations | **EXECUTE** tile "Automations" | Company tools |
| Business reports | **PULSE**: "Download report" button | PULSE already shows the numbers |
| Compare companies | **Businesses**: tick 2 to 4 companies, then "Compare" | Where companies are listed |
| Launch announcement | **Company page** owner tools: "Announce a launch" (it becomes a post) | It is the company's news |
| Data rooms | Founder: **Documents**, "Share with an investor" (choose files, who, until when). Investor: **DEALS** > the deal > "Data room" | Documents are already there, and DEALS is where an investor checks a company |
| Financial news headlines | **INTEL**, new section "News" | INTEL is research |
| CV builder, portfolio | **CREDO**: "Download CV", new section "Portfolio" | It is your profile |
| Skills checked | **Academy** tests: a passed test adds a "Checked" mark to a skill on **CREDO** | Earned where it is learned |
| Interview scheduling | **Hiring** (applicant step "Interview": pick a time, a meeting is created) | Part of hiring |
| Freelancing | **Marketplace**: listing type "Freelance service"; **Careers**: filter "Gigs" (exists) | Services are sold on Marketplace |
| Quotations, orders, reviews, tracking | **Marketplace**: reply to an enquiry with a quote, "My orders", review after an order; vendors see the same on their **company page** | One place for buying and selling |
| Tests, workshops, webinars, course communities | **Academy**: on each course, a "Test" section, "Workshops" view, "Community" link | Learning stays together |
| Document editor, sheets, slides, whiteboard, mind map, flowchart, PDF notes, templates, version history | **Studio**, next to Posters: sub-tabs "Posters" (today's, unchanged) · "Docs" · "Sheets" · "Slides" · "Boards". Files made there can be saved to **Documents**. Members get **NEW LINE "Studio"** in "Work and learn"; Investors get it in "Research" | Studio already means "making things" in DEDRO |
| Research library | **INTEL** > Research Centre (exists) for investors; **Saved** for everyone ("Pages" tab) | Saved already keeps things |
| More AI assistants | **Assistant** screen (`/ai`), new workspaces next to the existing ones | The same assistant, more skills |
| AI that prepares actions | Inside each tool: "Draft with AI", then a "Confirm" button | The action stays where it belongs |
| DEDRO ONE | Same **Search** button in the header; same screen, more sections. Ctrl+K or ⌘K on a computer | No new button |
| 2FA, sessions, notification settings | **Security** and **Settings** (existing) | Where people expect them |
| Complaints officer | **Complaints** page (exists in Settings) gets the officer's name and a form | Exists already |

Mobile and desktop use the same placement. The desktop sidebar shows the same groups as More.

---

## 6. Order of work (after 24 December)

| Phase | Contents | Needs from you | Size |
|---|---|---|---|
| **1. Talk** | Group chats, threads, reactions, polls, files, voice messages, message search, live delivery, private communities, company channels | Nothing | Large |
| **2. Find and trust** | DEDRO ONE, 2FA, notification settings, status check, complaints page | Officer's name and e-mail | Medium |
| **3. Run the company** | Parked HR, payroll records, stock and approvals database (renumbered), budgets, milestones, calendar, automations, reports, data rooms | Nothing | Large |
| **4. Work and trade** | CV builder, portfolio, Academy tests, interview scheduling, quotations, orders, reviews, workshops, compare companies, launches | Nothing | Large |
| **5. Studio** | Docs, sheets, slides, boards, PDF notes, templates, versions, editing together | Nothing | Very large |
| **6. Boardroom** | Meetings, screen sharing, waiting room, invitations, attendance, history, video interviews, webinars | A free LiveKit account; you add its key to Supabase yourself | Large |
| **7. Intelligence** | More assistants, AI search, AI drafts with Confirm, meeting minutes from notes | Nothing (the Gemini key exists) | Medium |
| Later, paid | Recording, transcription, live broadcasting, e-mails at volume, breakout rooms | Paid plans | — |
| Not built | Real investing, crowdfunding with money, payments, real tax invoices, paying salaries or freelancers | Lawyer, licences, company | — |

Every phase ends with:
1. The preservation guard.
2. The baseline comparison (no existing label lost).
3. All existing tests.
4. New tests for the new feature, including who may and may not use it.
5. A short report.

Nothing reaches the live site without you saying "publish".

---

## 7. Decisions I need from you

1. **Placement:** approve the map in section 5, including the new lines in More marked NEW LINE?
2. **Name for meetings on screen:** "Meetings" (plain) or "Boardroom" (your term)?
3. **DEDRO ONE:** keep the Search button and screen title as they are and only make it smarter, or call the screen "DEDRO ONE"? (The second is a wording change.)
4. **Start:** after the demo with phase 1, or another phase first?
5. **Division names:** OK to keep the 12 names in the code and documents, but not as new labels on screen? CORE, CAPITAL, VENTURE(S), STUDIO and INTEL already mean something else there.
