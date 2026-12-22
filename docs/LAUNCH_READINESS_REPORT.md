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
| Product completeness | **READY** for a demo, **NEEDS IMPROVEMENT** for launch | 27 of 39 features verified. Group chats and private communities are missing (section D) |
| UI/UX | **NEEDS IMPROVEMENT** | Every screen opens and fits a phone. No designer and no screen-reader user has checked it |
| Functionality | **READY** | 2,990 button presses, 1,152 screen visits, 58 tapped and 128 API whole journeys: see section B |
| Backend | **READY** for demo size | Every rule sits in the database. 312 access attempts as intended |
| Database | **READY** for demo size, **NEEDS IMPROVEMENT** for launch | Updates keep data and were tried from older versions. The free plan stops at 500 MB and has no automatic backups |
| Security | **NEEDS IMPROVEMENT** | No open critical or high finding in our code. Missing: check of the live site, outside expert, admin second step |
| Crowdfunding compliance | **BLOCKED** | Demo and "interest only" work. Real fundraising needs written legal approval |
| Membership system | **READY** without payment, **BLOCKED** for payment | Plans, limits, renewal, cancelling, failed renewal and receipts work with ₹0 |
| Administration | **READY** | People, moderators, companies, rounds, plans, numbers, log, maintenance |
| Performance | **NEEDS IMPROVEMENT** | With 100,000 members on the private copy every main screen was ready in about 1.2 s or less. Search took 5 s; fixed today to 0.4 s. The database then weighs 810 MB, more than the free plan's 500 MB |
| Mobile experience | **NEEDS IMPROVEMENT** | Phone-sized Chrome is tested. No real phone, no iPhone |
| Operational readiness | **BLOCKED** | Needs you: backups, e-mail sender, alarm when the site is down, support person |

**Recommendation: go for the demo. Do not open to the public yet.** After the five blocked points in section F are done, start with 50 to 100 invited people in Bengaluru, still with demo money.

## A. Product audit

**How DEDRO is built:** one app (Expo, React Native, TypeScript) for website and phone. Supabase holds sign-in, database, files and two small AI programs. Render serves the website. Cloudflare Turnstile checks for bots. No payment provider is connected. 96 screens, 99 tables, 527 access rules.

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
| | Academy | A | 6 courses |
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

**Counted: 39 features: 27 in class A, 3 in class B, 3 in class F, 6 in class G.** Nothing was found that is only a screen without a backend (C, D). One broken button was found and fixed (E): "Close round" on the company page never worked.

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

**Your 15 critical workflows**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 1 | Register and sign in | New member, investor and founder register from zero; agree to terms; choose a kind; skip the ID check | They reach the app, the name shows on the profile | They reach the app, the name shows on the profile | **PASS** | journeys |
| 1b | Wrong password, same e-mail twice | Type a wrong password; register the same e-mail again | Both refused in plain words | Both refused in plain words | **PASS** | fifty 1, populate |
| 2 | Create a profile | Fill in headline, skills, photo, work and education; another person opens it | The other person sees it; nobody else can edit it | The other person sees it; nobody else can edit it | **PASS** | fifty 2, launch 15 |
| 3 | Switch mode | Member, Investor, Founder in the header | Four tabs change, you stay signed in, private things stay private | Four tabs change, you stay signed in, private things stay private | **PASS** | e2e, access matrix |
| 4 | Founder makes a company | Register, admin approves; second company refused with a reason, corrected and sent again | Public only after approval; the founder reads the reason | Public only after approval; the founder reads the reason | **PASS** | journeys, launch 17 |
| 5 | Investor finds companies and founders | Filter by industry, city, verified; near me; open a company; add to pipeline | Right results, added once | Right results, added once | **PASS** | fifty, launch 13 |
| 6 | Publish to the feed | Write a post, publish, open as somebody else | The post appears | The post appears | **PASS** | fifty 3 |
| 7 | Appreciate and discuss | Second person appreciates and comments | Counted, and the writer is told | Counted, and the writer is told | **PASS** | fifty 3 |
| 8 | Search | Type a name, a city, a community | Matching people, companies, roles, events, rounds, posts, communities | Matching people, companies, roles, events, rounds, posts, communities | **PASS** | launch 14, crawl |
| 9 | Start a membership | Founder switches to Pro (₹0) | Limits rise at once, a numbered ₹0 receipt appears | Limits rise at once, a numbered ₹0 receipt appears | **PASS** | launch 4 |
| 10 | A membership ends | Time passes (set in the database) | Back to Member, history says so, limits fall | Back to Member, history says so, limits fall | **PASS** | launch 5 |
| 11 | Apply with a funding round | Unfinished form; then complete; admin asks a question; founder answers; six checks; approve | Told what is missing; hidden until approved; then visible | Told what is missing; hidden until approved; then visible | **PASS** | launch 1, 2 |
| 12 | Moderation | Report a post, person, company, comment; helper removes the post | The helper sees only reports; the post is gone | The helper sees only reports; the post is gone | **PASS** | launch 10, 11 |
| 13 | Sign out and expired session | Sign out; open the app with an expired sign-in | Sent to the start page | Sent to the start page | **PASS** | fifty 1, launch 16 |
| 14 | No entry without rights | 312 tries by 8 kinds of people | Only the intended ones work | Only the intended ones work | **PASS** | access matrix |
| 15 | Data stays after a refresh | Save, reload the page | Still there | Still there | **PASS** | fifty 1, 2 |

**CORE**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 16 | Every screen opens | All screens as 12 different people on a small phone (360 pixels) | No crash, no broken words, no sideways scrolling, every button has a name | 96 screens × 12 people = 1,152 visits, 0 problems | **PASS** | crawl |
| 17 | Every button | Press each button, tab, switch and link once as 4 people | App stays alive, no server error | 2,990 presses (member 710, investor 755, founder 770, admin 755), 0 problems | **PASS** | buttons |
| 18 | Feed "Show more" | Open older posts | More posts below, nothing jumps | More posts below, nothing jumps | **PASS** | launch 13 |
| 19 | Polls, shares, bookmarks, hide | 50 people use them | Counts are right, one vote each | Counts are right, one vote each | **PASS** | populate |
| 20 | Stories | Post a photo story | Shown, gone after a day | Shown, gone after a day | **PASS** | populate |
| 21 | Video in Motion | Upload up to 45 seconds | Plays full screen | Tested with a pretend file only | **NOT TESTED** | real phone needed |

**VAULT**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 22 | Demo wallet | Add, send, withdraw; too much; to yourself; frozen | Exact balance; wrong cases refused | Exact balance; wrong cases refused | **PASS** | populate, money (2,006 random checks) |
| 23 | Portfolio, watchlist, goals | Add and change entries | Totals and charts follow | Totals and charts follow | **PASS** | populate, unit |
| 24 | CSV and PDF | Export | File with safe text, no formulas | File with safe text, no formulas | **PASS** | e2e |
| 25 | Live prices | Open markets | Simulated prices, marked as simulated | Marked as simulated | **BLOCKED** | licence needed |

**CREDO**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 26 | Fake badge | A member writes "verified" or a plan into the database | Refused | Refused | **PASS** | access matrix, attacks |
| 27 | Privacy | Hidden investor profile, blocked person | Not visible | Not visible | **PASS** | investors, fifty |
| 28 | Delete the account | Type DELETE | Account, files and demo money holds are gone; pledges refunded | Account, files and demo money holds are gone; pledges refunded | **PASS** | journeys |

**CIRCLE (community)**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 29 | Join, leave, start a discussion, moderator | 50 people, 10 communities | Rights as described | Rights as described | **PASS** | fifty 4, journeys |
| 30 | Direct messages | Two connected people write; 450 messages; block | Newest shown first, older ones load, blocked words hidden | Same after the fix | **PASS** | fifty 15, launch 12 |
| 31 | Events | Free, paid, sold out, cancelled | Seats never oversold; refund when cancelled | Seats never oversold; refund when cancelled | **PASS** | fifty 6, load |
| 32 | Careers and hiring | Search, apply, six steps, demo pay | Each step tells the applicant | Each step tells the applicant | **PASS** | fifty 12, launch 13 |
| 33 | Partnerships, marketplace, academy | Offer, answer, enquire, learn | Saved and shown to the right side | Saved and shown to the right side | **PASS** | populate |
| 34 | AI assistant | Ask a question while it is switched off | A plain sentence, no broken screen | A plain sentence, no broken screen | **PASS** | journeys |
| 35 | AI assistant, real answer | Ask a question on the live site | A useful answer | Could not be reached | **BLOCKED** | key and live site |

**Funding**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 36 | Pledge, take back, goal reached, goal missed | Investors pledge demo money, founder closes | Paid out or fully refunded | Paid out or fully refunded | **PASS** | populate, launch 3 |
| 37 | Interest without money | "I want to know more" with a question | The founder sees who asked | The founder sees who asked | **PASS** | launch 3 |
| 38 | Cheating | Founder approves own round; changes text after approval; pledge to a draft | All refused | All refused | **PASS** | launch.mjs |

**Membership**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 39 | Renew by itself, cancel, keep, change down | Tap each | Dates and next plan are right | Dates and next plan are right | **PASS** | launch 4 |
| 40 | Failed renewal | Admin practises a failure | 7 extra days, a notice, "Try again" works | 7 extra days, a notice, "Try again" works | **PASS** | launch 5 |
| 41 | Limits in the database | Sixth portfolio, third open round, 21st AI question | Refused by the database, in plain words | Refused by the database, in plain words | **PASS** | launch.mjs, launch 6 |
| 42 | Yearly price | Admin sets a price, investor chooses the year | Offered only when a price exists | Offered only when a price exists | **PASS** | launch 7 |
| 43 | Real payment | Pay with a card | — | No payment exists, on purpose | **BLOCKED** | law, company |

**Admin and running**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 44 | People, pause, admin and moderator rights | Give and take rights with a reason | Works, is logged, the person is told | Works, is logged, the person is told | **PASS** | journeys, launch 10 |
| 45 | Numbers | Open the page | Numbers add up | Numbers add up | **PASS** | launch 8 |
| 46 | Maintenance | Switch on; a member tries to save | Everybody is told, nothing is saved, admins can work | Everybody is told, nothing is saved, admins can work | **PASS** | launch 9 |
| 47 | Emergency stop for demo money | Pause and start | All money actions stop, refunds work | All money actions stop, refunds work | **PASS** | journeys |
| 48 | Database update file | Run it on older versions, twice, and with an error in the middle | Keeps data, second run changes nothing, an error leaves everything as it was | Keeps data, second run changes nothing, an error leaves everything as it was | **PASS** | update.mjs |
| 49 | Backup and restore | Make a backup, load it into an empty database | Same rows | Same (tried earlier today) | **PASS** | OPERATIONS.md |
| 50 | App before the database update | Open the new app on older databases | No crash; new parts are quiet | Database at 0014, 3 people × 96 screens: no crash, no broken words, new parts quiet | **PASS** | old database run |

**Outside this workspace**

| # | Test | Steps | Expected | Actual | Result | Where |
|---|---|---|---|---|---|---|
| 51 | Google sign-in, bot check | Sign in on the live site | Works | Could not be reached | **BLOCKED** | you |
| 52 | Forgot password with a real e-mail | Ask for a link | The link opens the page | Could not be reached | **BLOCKED** | you |
| 53 | Android phone, iPhone, Safari, Firefox | Main journeys | Work | Only Chrome was used | **NOT TESTED** | you |
| 54 | 100 people on the live system | Everybody acts at once | Under 1% errors | Only on the private copy | **NOT TESTED** | spare project |

### Totals

55 tests above: **44 PASS, 0 FAIL, 5 BLOCKED, 3 NOT TESTED.** Behind them:

| Kind of test | Checks | Passed | Failed |
|---|---|---|---|
| Database rules (18 suites, on a real Postgres engine) | 3,294 | 3,294 | 0 |
| Small code tests | 244 | 244 | 0 |
| Screens with a pretend server | 70 | 70 | 0 |
| Journeys through the API | 128 | 128 | 0 |
| Who may do what (real attempts) | 312 | 312 | 0 |
| Journeys by tapping the screens (16 demo + 25 by the 50 people + 17 new) | 58 | 58 | 0 |
| 50 made-up people use every feature | 4,015 actions | 4,015 | 0 |
| Load, check and remove the 50 people | 21 | 21 | 0 |
| Every button, 4 kinds of people | 2,990 presses | 2,990 | 0 |
| Every screen, 12 people | 1,152 | 1,152 | 0 |
| 100 people at the same time | 4,020 calls | 4,020 | 0 errors |

**A correction.** My report this morning said the button test made 2,364 presses with 0 problems. That was wrong. The real numbers were 2,429 presses and 2 problems (both: the Archive page was missing from the build that was tested). Today's run on the new build is the one above.

**Bugs found and fixed in this round:**

| Bug | Steps | Expected | Before | Now |
|---|---|---|---|---|
| Closing a round from the company page | Owner tools > Fundraising > Close | The round closes | Always refused | The button is gone; "Close round" on the round page works |
| Long chats | Chat with more than 300 messages | The newest is shown | The newest were missing | Newest first, "Show earlier messages" |
| Long lists | More than 300 companies, 200 roles, 150 notifications, 60 posts | All can be reached | The rest was unreachable | "Show more", search runs in the database |
| Old search answer | Type fast | Results for the last word | An older, slower answer could replace it | Only the newest answer is shown |
| Refused company | Admin refuses | The founder learns why | Only "was not approved" | Reason, "I fixed it, send it again" |
| Screen readers on the website | Tick a box, choose a tab | It says "ticked", "selected" | Nothing | Said |
| Search with many posts | 200,000 posts, search a word | Quick | 4.4 s | 0.4 s |
| Chat refresh | Open a chat | Small updates | The whole chat every 5 s | Only the last 30 messages |


## C. Security report

Checked on the private copy: 43 attacks (`attacks.mjs`), 312 access attempts by 8 kinds of people (`docs/ACCESS_MATRIX.md`), 7 browser attacks (`security.spec.ts`) and a search for leaked keys in the code. Earlier rounds are in `docs/SECURITY_REPORT.md`.

**Found and fixed in this round**

| # | Finding | Severity | Fix |
|---|---|---|---|
| 1 | A funding round became public the moment it was written. Nobody at DEDRO had read it | High (for a platform that shows fundraising) | It is a draft until an admin ticks six points and approves. Afterwards the text is locked |
| 2 | Signed-out visitors could read every column of a company: address, map point, registration number, owner | Medium | They see only name, short line, industry, city, logo and badge |
| 3 | Post search read every post one by one: 4.4 s with 200,000 posts. Many searches at once could slow the database for everybody | Medium | Quick index first, same rules after: 0.4 s |
| 4 | Plan limits existed only as words on the page | Medium | The database counts and refuses (for example the 6th portfolio on the free plan) |
| 5 | An admin could write a plan straight into a profile: no end date, no receipt, no log line | Low | Refused. Plans change only through the membership functions |
| 6 | A blocked person's last message still showed in your chat list | Low | Hidden |
| 7 | Only "admin" existed: anybody helping with reports would get every right | Low | New role "moderator": reports about posts and comments only |
| 8 | The maintenance question told visitors the name of the setting (demo or production) | Info | It says only "on" or "off" and the note |

**Checked and fine:** another person's private rows cannot be read by changing an ID in the request (wallets, portfolios, messages, receipts, identity checks, books, customers: section B row 14). Investor, founder and admin rights cannot be given by the app: the database refuses (attacks 26 to 30). Text that looks like code is stored and shown as plain text. Files are checked by type and size; nobody can write into another person's folder. Rate limits exist for posts (20 an hour), comments (60), messages (100), connection requests (30 a day), reports (20 a day) and "know more" (60 a day). Sessions expire and an expired one goes back to the start page (row 13).

**Packages:** `npm audit` lists 25 warnings (18 high, 7 moderate). Almost all are in the tools that build the app (Expo's command line, Xcode files, tar, image-size), not in what reaches people. Two reach the browser: `decode-uri-component` (a crafted address can slow your own page) and `css-select` inside the SVG library (we only draw our own pictures). They go away with the Expo update after the demo (checklist row 40). No fix was forced now, because it would change the build two days before the demo.

**Still open:** the read-only check of the live site (`scripts/live-attack.mjs`, run by you), a second sign-in step for admins, an outside expert's test, Supabase's own sign-in limits and leaked-password check (dashboard settings), and keys you may have pasted in chats earlier (make new ones in their dashboards if you did).

## D. Missing features, most important first

| # | Missing | Why it matters | When |
|---|---|---|---|
| 1 | Second sign-in step for admins (2FA) | One stolen password would open everything | Before launch |
| 2 | Alarm when the site is down, daily backups | Nobody is told today; the free plan has no automatic backup | Before launch |
| 3 | E-mail for important messages (own sender) | Today people see news only inside the app | Before launch |
| 4 | A page for complaints with a named officer | Required in India for platforms | Before launch |
| 5 | Load the app in parts | The first visit downloads 2.4 MB of program (0.6 MB compressed) at once | Soon after the demo |
| 6 | Real identity checks by a licensed company | A person looks at a picture today | Before real money |
| 7 | Phone messages (push) | Brings people back | After launch |
| 8 | Group chats, private communities | Asked for in your lists | After launch |
| 9 | Founder: HR, payroll, stock, approvals | Database part is ready | After launch |
| 10 | Checked qualifications | "Not checked" is shown today | After launch |

## E. Fixes and additions in this round

| Area | What changed | Main files |
|---|---|---|
| Funding rounds | Application form (what the money is for, who pays, what could go wrong, papers), send, take back, answer a question, review with six points, decision history, interest without money, "who is behind it" | `0015` part 1, `RoundTools.tsx`, `campaign/[id].tsx`, `company/manage/[id].tsx`, `campaigns.ts`, `capital.tsx` |
| Membership | Three kinds (Member, Investor, Founder), monthly and yearly prices, limits table with use, renew by itself, cancel to the last day, change down at the end, failed renewal with 7 days, numbered ₹0 receipts, one limits table enforced by the database | `0015` part 2, `membership.tsx`, `AdminOps.tsx` |
| Admin | Tabs Rounds, Plans, Numbers; moderators; maintenance switch; reasons for refused companies | `admin.tsx`, `AdminTools.tsx`, `AdminOps.tsx`, `_layout.tsx`, `site.ts` |
| Lists | Show more for feed, discussions, companies, roles, notifications, chats, rounds; search in the database | `usePages.ts`, `index.tsx`, `circle.tsx`, `businesses.tsx`, `careers.tsx`, `notifications.tsx`, `messages/*` |
| Safety | Report people, companies, listings and comments; blocked people list; visitors see less of a company | `ReportLink.tsx`, `security.tsx`, `0015` part 7 |
| Profile and saved | Education, companies you follow, recently viewed (on the device) | `settings.tsx`, `ProfileView.tsx`, `saved.tsx`, `recent.ts` |
| Words | Terms version 2026-12c: funding rounds, membership, moderators | `legal.ts` |
| Speed | Quick post search; an index for every link between tables | `0015` parts 6b and 7aa |
| Tests | 135 new database checks, 17 new browser journeys, access matrix, size test, 50 people in every state | `launch.mjs`, `launch.spec.ts`, `access.mjs`, `scale.*`, `scripts/testers/*` |

The app works on a database that does not have update 0015 yet: the new parts stay quiet (tested on a 0014 copy, section B row 50).

Files: `git diff 265f54d..readiness --stat` lists all 87 of them. Before this work the branch `checkpoint-2026-12-22` was made, so everything can be taken back.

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

**Measured on the private copy** (this computer, 2 processors, everything on one machine). The live site runs on Supabase's free plan in Singapore and on Render's free plan; from India each call there adds roughly 50 to 150 ms. **Treat these numbers as "how the design behaves when the data grows", not as the speed of the live site.**

**1. Size: the same screens with 1,000 to 100,000 members.** Each size was filled with members, 2 posts and 5 reactions each, comments, connections, messages, 10 notifications each, wallets and one company per 20 members. A signed-in person opened each screen 4 times; the middle value is shown. "Ready" = the page has stopped loading.

| Screen | 1,000 | 10,000 | 50,000 | 100,000 |
|---|---|---|---|---|
| Home feed | 1.0 s | 0.9 s | 1.0 s | 1.2 s |
| Community | 0.7 s | 0.7 s | 1.0 s | 1.0 s |
| Companies | 0.6 s | 0.5 s | 0.6 s | 0.6 s |
| Careers | 0.6 s | 0.6 s | 0.6 s | 0.6 s |
| Messages | 0.6 s | 0.9 s | 0.6 s | 0.5 s |
| Notifications | 0.5 s | 0.5 s | 0.5 s | 0.5 s |
| Profile | 0.7 s | 1.0 s | 0.6 s | 0.5 s |
| Investor deals | 0.6 s | 0.7 s | 0.6 s | 0.6 s |
| Founder venture | 0.6 s | 0.6 s | 0.6 s | 0.6 s |
| Admin | 0.6 s | 0.7 s | 0.6 s | 1.1 s |
| **Search, before the fix** | 0.8 s | 1.5 s | **3.3 s** | **5.0 s** |
| Search, after the fix (the post part alone) | | | | 0.4 s (was 4.4 s) |
| **Size of the database** | 27 MB | 103 MB | **417 MB** | **810 MB** |

What this means: the screens stay about as fast as the data grows, because every list is limited and has an index. The limit is **space**: the free Supabase plan stops at 500 MB, which this activity reaches at about 60,000 members. The free plan also counts at most 50,000 people signing in per month; Pro counts 100,000 and charges for more (supabase.com/pricing, checked 22 December 2026). Photos are counted separately (1 GB of files on the free plan). The home page makes about 48 small calls at once; that is fine on a computer, slower on a weak phone network.

**2. Pressure: 100 people at the same moment**, on a copy with 10,109 members (sign in, feed, profile, events, notifications, companies, book the same show, send demo money, comment, publish, pledge, search): 4,020 calls in 17.5 s (229 a second), **0 errors**. Middle wait 0.2 to 1.0 s; 95 out of 100 under 2.9 s (feed). 30 seats, 30 sold, 70 told "full". Every wallet equals its own history.

**3. The app file:** the first visit downloads 2.4 MB of program (0.6 MB compressed) before anything shows. A second visit is quick only if Render tells the browser to keep it (section F, row 4).

**What was not load-tested:** the live Supabase project and Render; Google sign-in and the bot check under load; uploads of many photos or videos at once; the AI programs; e-mail sending; real phones on mobile networks; more than 100 people at the same moment; a database larger than 810 MB.

**What each size needs (estimate, not measured on the live system):**

| Members | What to have |
|---|---|
| 1,000 | Today's setup works, if backups are made by hand |
| 10,000 | Supabase Pro (from $25 a month: daily backups kept 7 days, 8 GB database, 100 GB files, no pausing), own e-mail sender, load the app in parts |
| 50,000 | Pro with a bigger computer, a picture service that shrinks photos, an alarm when the site is slow, move old notifications out |
| 100,000 | All of that, plus payment for sign-ins above 100,000 a month, and a test with 1,000 people at once on a copy of the live system before you promise anything |
