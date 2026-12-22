# DEDRO launch readiness report, 22 December 2026

Written for the founder, in plain words. Every number comes from a run on 22 December on a **private copy** of DEDRO: a real Postgres database, the real API program and the real app in a real browser (Chrome). The live Supabase project, Google sign-in, Cloudflare, e-mails, real AI answers and real phones cannot be reached from the workspace. They are marked **BLOCKED** or **NOT TESTED**, never "passed".

**Nothing in this report is live yet.** You asked not to publish by itself. The work waits on the branch `readiness`.

## In one minute

| Question | Answer |
|---|---|
| Can DEDRO be shown on 24 December? | **Yes**, after you run one database file and publish |
| Can DEDRO be opened to the public with demo money? | **Not yet.** The code is close. What is missing is outside the code: company, lawyer, own e-mail sender, paid Supabase plan with backups, a second sign-in step for the admin |
| Can DEDRO take real money or real investments? | **No.** Not before written approval from a lawyer (SEBI, RBI) and licensed partners. No code for real money exists, on purpose |

## H. Scorecard

| Area | Mark | Why |
|---|---|---|
| Product completeness | **READY** for a demo, **NEEDS IMPROVEMENT** for launch | {{INV_A}} of {{INV_ALL}} features verified. Group chats and private communities are missing (section D) |
| UI/UX | **NEEDS IMPROVEMENT** | Every screen opens and fits a phone. No designer and no screen-reader user has checked it |
| Functionality | **READY** | {{BTN}} button presses, {{CRAWL}} screen visits, {{JOURN}} whole journeys: see section B |
| Backend | **READY** for demo size | Every rule sits in the database. 312 access attempts as intended |
| Database | **READY** for demo size, **NEEDS IMPROVEMENT** for launch | Updates keep data and were tried from older versions. The free plan stops at 500 MB and has no automatic backups |
| Security | **NEEDS IMPROVEMENT** | No open critical or high finding in our code. Missing: check of the live site, outside expert, admin second step |
| Crowdfunding compliance | **BLOCKED** | Demo and "interest only" work. Real fundraising needs written legal approval |
| Membership system | **READY** without payment, **BLOCKED** for payment | Plans, limits, renewal, cancelling, failed renewal and receipts work with ₹0 |
| Administration | **READY** | People, moderators, companies, rounds, plans, numbers, log, maintenance |
| Performance | **NEEDS IMPROVEMENT** | {{PERF_ONE}} |
| Mobile experience | **NEEDS IMPROVEMENT** | Phone-sized Chrome is tested. No real phone, no iPhone |
| Operational readiness | **BLOCKED** | Needs you: backups, e-mail sender, alarm when the site is down, support person |

**Recommendation: go for the demo. Do not open to the public yet.** After the five blocked points in section F are done, start with 50 to 100 invited people in Bengaluru, still with demo money.

## A. Product audit

**How DEDRO is built:** one app (Expo, React Native, TypeScript) for website and phone. Supabase holds sign-in, database, files and two small AI programs. Render serves the website. Cloudflare Turnstile checks for bots. No payment provider is connected. {{SCREENS}} screens, {{TABLES}} tables, {{POLICIES}} access rules.

Classes: **A** works and verified · **B** partly there · **C** only a screen · **D** no backend · **E** broken · **F** missing · **G** waits for something outside.

| Part | Feature | Class | Note |
|---|---|---|---|
| Account | Register, sign in, sign out, refresh, expired session | A | |
| | Forgot password | G | Works here; the live redirect address and a real e-mail are untested |
| | Google sign-in, bot check | G | Cannot be reached from here |
| | 18+ and terms, delete account, download data, blocked people list | A | |
| | Second sign-in step (2FA) | F | Before launch, at least for the admin |
| CORE | Feed with ranking and reasons, categories, "Show more" | A | Older posts could not be reached before: fixed |
| | Posts, photos, polls, video, drafts, edit history | A | Video needs a real phone test |
| | Stories, highlights | A | |
| | Appreciate, discuss, circulate, bookmark, report, hide | A | Comments, people, companies and listings can now be reported too |
| | Historical business information | A | 200 Bengaluru companies with sources; 106 posts wait for a person |
| | News | B | Sample news, marked as sample |
| VAULT | Demo wallet, transfers, limits, activity, receipts | A | Demo money only |
| | Portfolio, watchlist, goals, charts and tables, CSV and PDF | A | Your own entries; prices are simulated |
| | Live market prices | G | Needs a licence |
| CREDO | Profile, photo, skills, work, education, links | A | Education is new |
| | Identity badge after a person checked it | A | A person looks at a picture; no licensed check |
| | Professional qualifications | B | People can write them; DEDRO marks them "not checked" |
| ECOSYSTEM (CIRCLE) | People, connections, follow, block | A | |
| | Direct messages | A | Long chats lost the newest messages: fixed |
| | Group chats | F | |
| | Communities, owners, moderators, discussions | A | |
| | Private communities | F | |
| | Events, tickets, refunds | A | |
| | Partnerships, marketplace, careers, hiring steps | A | |
| | Academy | A | {{COURSES}} courses |
| | AI assistant, AI posters | G | The app side and limits work; a real answer was not tested |
| Investor | Investor profile, interests, deals, checks, notes, portfolio, risk | A | |
| Founder | Company, several companies, team with rights | A | A refused company now hears why and can be sent again |
| | Books, invoices, customers, tasks, share list, documents | A | Notes only, no real invoices |
| | HR, payroll, stock, approvals | B | Database part on its own branch, no screens |
| Funding | Application, papers, review, approval, progress, interest, history | A | New: nothing is public before a person read it |
| | Real investments | G | Law first |
| Membership | Three kinds, limits, month and year, renew, cancel, failed renewal, receipts | A | New, with ₹0 |
| | Real payment | G | Company, bank and law first |
| Admin | People, moderators, companies, KYC, rounds, reports, support, wallets, plans, numbers, log, errors, maintenance | A | Rounds, plans, numbers, moderators, maintenance are new |
| Whole app | Search | A | Now also finds communities, and never shows an old answer |
| | Notifications | A | In the app. No e-mail and no phone messages (F) |
| | Saved, companies you follow, recently viewed | A | "Recently viewed" stays on the device |
| | Help and FAQ, contact, privacy, terms, refunds | A | Text is a draft until a lawyer read it |

**Counted: {{INV}}.** Nothing was found that is only a screen without a backend (C, D). One broken button was found and fixed (E): "Close round" on the company page never worked.

### Funding in three groups

| 1. Demo, works today | 2. Could go public without moving money | 3. Needs law and licensed partners |
|---|---|---|
| Pledging demo money, holding it, paying it out, refunding it | Company page, round application, review by DEDRO, history of decisions | Real pledges, real payouts, escrow |
| Demo wallet | "I want to know more", messages between founder and investor | Selling shares or any other security |
| Practice receipts | Deal list, notes and checks of an investor | Holding customers' money, KYC and AML duties, tax papers |

Group 2 is a product view, **not a legal opinion**. A lawyer must confirm in writing that showing rounds to the public is allowed (section F). Things the lawyer should look at: SEBI rules on private placement and on platforms that bring investors together, the Companies Act rules on offering shares to more than a limited number of people, RBI rules on wallets and payment aggregators, the anti-money-laundering law (PMLA) with KYC, and the data protection law (DPDP).

### Who may do what

`docs/ACCESS_MATRIX.md`: 8 kinds of people tried 39 actions, 312 real attempts, all as intended. Switching the mode changes the tools you see. It does not give any right: private rows belong to their owner.

## B. Functional test report

Run with a program that taps the real screens, or calls the real API with that person's sign-in. "PASS" means the actual result was the expected one.

{{TABLE_B}}

### Totals

{{TOTALS}}

## C. Security report

{{SECURITY}}

## D. Missing features, most important first

| # | Missing | Why it matters | When |
|---|---|---|---|
| 1 | Second sign-in step for admins (2FA) | One stolen password would open everything | Before launch |
| 2 | Alarm when the site is down, daily backups | Nobody is told today; the free plan has no automatic backup | Before launch |
| 3 | E-mail for important messages (own sender) | Today people see news only inside the app | Before launch |
| 4 | A page for complaints with a named officer | Required in India for platforms | Before launch |
| 5 | Load the app in parts | The first visit downloads {{BUNDLE}} at once | Soon after the demo |
| 6 | Real identity checks by a licensed company | A person looks at a picture today | Before real money |
| 7 | Phone messages (push) | Brings people back | After launch |
| 8 | Group chats, private communities | Asked for in your lists | After launch |
| 9 | Founder: HR, payroll, stock, approvals | Database part is ready | After launch |
| 10 | Checked qualifications | "Not checked" is shown today | After launch |

## E. Fixes and additions in this round

{{FIXES}}

Files: `git diff 265f54d..readiness --stat` lists all {{FILES}} of them. Before this work the branch `checkpoint-2026-12-22` was made, so everything can be taken back.

## F. Remaining work that needs you or somebody else

| # | What | Who |
|---|---|---|
| 1 | Run the database file `step11_update.sql` in Supabase, after a backup | You |
| 2 | Say "publish" (or merge `readiness` into `main`). Database first, then the app | You |
| 3 | Render: Settings > Build & Deploy > only deploy after the checks pass | You |
| 4 | Render: add the header `Cache-Control: public, max-age=31536000, immutable` for `/_expo/static/*`, so a second visit is quick | You |
| 5 | Supabase: redirect address for "forgot password", own e-mail sender, second sign-in step for the admin | You |
| 6 | Paid Supabase plan (automatic backups, no pausing), and one separate project for real people | You |
| 7 | Register the company, name a grievance officer | You, accountant |
| 8 | Lawyer: funding rounds, membership terms, privacy, refunds, trademark | Lawyer |
| 9 | Run `scripts/live-attack.mjs` against the live site (read-only) | You |
| 10 | Outside security test | Expert |
| 11 | Test on a real Android phone, an iPhone, Safari and Firefox, and with a screen reader | You, friends |
| 12 | Ask the AI assistant one real question on the live site | You |

## G. Performance report

{{PERF}}
