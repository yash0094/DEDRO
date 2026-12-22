# DEDRO test report, 22 December 2026

Everything here was run on a **private copy** of DEDRO: a real Postgres database, the real API program, the real app in a real browser. It was **not** run on your live Supabase project, which cannot be reached from the workspace.

## 1. In one table (updated in the evening run of 22 December, after the launch-readiness work)

| Test | Checks | Passed | Failed |
|---|---|---|---|
| Database rules (18 suites) | 3,294 | 3,294 | 0 |
| Small code tests | 244 | 244 | 0 |
| Screen tests with a pretend server | 70 | 70 | 0 |
| Whole journeys through the API | 128 | 128 | 0 |
| Who may do what (real attempts, `ACCESS_MATRIX.md`) | 312 | 312 | 0 |
| Whole journeys by tapping the screens | 58 | 58 | 0 |
| 50 made-up people using every feature | 4,015 actions | 4,015 | 0 |
| Load, check and remove the 50 people | 21 | 21 | 0 |
| Every button on every screen, as 4 kinds of people | 2,990 presses | 2,990 | 0 |
| Every screen (96) as 12 people | 1,152 screens | 1,152 | 0 |
| 100 people at the same moment | 4,020 calls | 4,020 | 0 |

**Correction:** the first version of this report said the button test made 2,364 presses with 0 problems. The real result of that run was 2,429 presses and 2 problems (the Archive page was missing from the older build). The row above is the new run on the new build.

"Failed 0" is the state **after** the fixes. What went wrong first is in section 4.

## 2. The 50 test accounts

**A. Accounts**

| | |
|---|---|
| Created | 50 |
| By kind | 20 members, 15 investors (5 of them also switched on Founder), 15 founders |
| By plan | 26 Member, 14 Pro, 10 Business |
| Full profiles / unfinished | 45 / 5 |
| Verified / waiting / refused / not asked | 22 / 2 / 2 / 24 |
| Special cases | 1 paused account, 1 frozen wallet, 1 reset wallet, 2 ended plans, 3 plans ending within 3 days, 3 renewing by themselves, 1 failed renewal, 1 cancelled to its last day, 1 going down from Business to Pro, 1 free plan from the admin, 1 hidden investor profile, 1 company refused with a reason |

Your list names five plans (Access, Plus, Premium, Elite, Signature). **DEDRO has three: Member, Pro, Business.** You also asked for no new plans, so the three real ones were used.

**B. What they made**

| | | | |
|---|---|---|---|
| Posts | 199 (149 own, 50 shares) | Comments and replies | 178 |
| Reactions | 356 | Saved posts | 30 |
| People followed | 126 | Connections | 81 |
| Communities | 10, with 161 members | Discussions and replies | 63 |
| Companies | 20 (17 approved, 2 waiting, 1 rejected) | Products and services | 17 |
| Events | 12 | Bookings | 132 |
| Ideas | 10, with 21 interested | Funding rounds | 15: 10 public with 29 pledges, and 1 each draft, sent, being read, question asked, refused; 8 "want to know more" |
| Investor deals | 43, with 129 checks | Practice investments | 45 |
| Jobs | 20 | Applications | 33 |
| Private messages | 93 | Notifications | 1,039 |
| Simulated money movements | 294 | All records | 4,920 |

**C. Features**

| Feature | Result | What was tested |
|---|---|---|
| Sign-in | Pass | Register, wrong password, same e-mail twice, sign out, refresh |
| Member mode | Pass | 96 screens, profile, posts, booking, jobs |
| Investor mode | Pass | Profile, deals, checks, notes, portfolio total, privacy |
| Founder mode | Pass | Books, customers, invoices, team, tasks, share list, two companies |
| CORE (feed) | Pass | Posts, polls, reactions, comments, shares, reports, hidden posts |
| CIRCLE | Pass | Join, leave, owner, moderators, removing posts |
| VAULT (wallet) | Pass | Exact balances, limits, freeze, reset, 5 kinds of refused transfers |
| CREDO (profile) | Pass | Edit, badge, unfinished profiles, others cannot edit |
| EXPLORE | Pass | Search, filters, no result, near me (with a pretend location) |
| Events | Pass | Free, paid, sold out, double booking, cancelling, refund |
| Ideas and funding | Pass | Pledge, take back, goal reached, goal missed, refused cases |
| Work & Earn | Pass | Six stages, double application, closed job, demo pay |
| Messages | Pass | Connections only, block, read marks |
| Notifications | Pass | 15 kinds, read and unread, each opens a page |
| Memberships | Pass | Up, down, ended, ending soon, gift from admin |
| Academy, support, highlights | Pass | Progress, question and answer |
| Admin | Pass | People, pause, checks, wallets, reports, log, closed to others |
| AI assistant | **Partly** | Only that a plain message appears when it is off. Real answers were not tested |

**D. Not in DEDRO today** (from your list; nothing new was built, as you asked)

| Missing | Smallest way to add it later |
|---|---|
| Group chats | A chat with a member list, inside Messages |
| Private communities, removing a member | One switch and one button on the community page |
| Booking that the host accepts or refuses, booking deadline | One setting per event |
| Funding steps "draft, under review, more information". Today the **company** is approved, then it can open a round | One status and one admin list |
| Moderation of comments by a report list per community | Uses the reports that exist |
| Drafts for posts and events | Save on the phone |

**E. Is it safe, and can it be removed?**

- Every record is on a list (`test_records`: batch, table, record, kind, time) and marked `is_demo` where the table has that mark.
- The remove command was tested: 50 accounts and all their records gone, every other table exactly as before, real people got their demo money back.
- It refuses: a production database, wrong words, an unknown batch, or an account that does not look like a test account.
- Loading twice is refused.
- E-mails end in `example.com`, so nothing can be delivered. Faces are drawings. No real person, company, phone or address is used.

## 3. Many people at once

100 people signed in at the same moment and each did about 40 things (4,020 calls), on a small 2-processor computer that also ran the test itself, with the full demo data.

| | |
|---|---|
| Errors | 0 |
| Speed | 256 calls a second |
| Typical wait: feed, wallet, booking | 0.7 s, 0.3 s, 0.5 s |
| 95 of 100 waits were under: feed, wallet, booking | 2.9 s, 0.7 s, 0.8 s |
| Show with 30 seats, 100 buyers | exactly 30 sold, 70 told "full" |
| Wallets that did not match their history | 0 |

This shows the numbers stay right under pressure. It does **not** tell you the speed of your live site. The live reading test of 20 December (100 people, 2,500 reads) had 0 errors and 95 of 100 reads under 0.34 s. A live test **with writing** has not been done.

## 4. Problems found by the 50 people

| # | Where | Problem | How to see it | Should be | How serious | Now |
|---|---|---|---|---|---|---|
| 1 | Notifications | Nobody was told about comments, replies, reactions, followers or chats | Comment on a post, look at the writer's bell | A message | High | Fixed, retested |
| 2 | Events | Guests were not told that an event was cancelled. The money came back silently | Host deletes a booked event | A message with the refund | High | Fixed, retested |
| 3 | Funding | Investors were not told that a round closed | Close a round below its goal | A message | High | Fixed, retested |
| 4 | Funding | A company that was not approved could prepare a round. It stayed hidden and could not take pledges, but would go live by itself | Open a round for a waiting company | Refused | Medium | Fixed, retested |
| 5 | Privacy | Deleting a post left its photos on the server | Delete a post with a photo | Photo removed too | High | Fixed, retested |
| 6 | Posts | The address of someone else's photo could be used in a post | Send another person's photo path | Refused | Medium | Fixed, retested |
| 7 | Company page | Any person who knew the address saw another company's "Owner tools". Every change was refused by the database, nothing private was shown | Open `/company/manage/…` of another company | "Not yours" | Medium | Fixed, retested |
| 8 | Pictures | A missing picture left an empty box | A person whose photo was deleted | Initials | Low | Fixed |
| 9 | Events | The place was cut off and could not be read in full | A long address | Full address | Low | Fixed, retested |
| 10 | Links | A wrong link showed a technical sentence | Open `/person/abc` | A plain sentence | Low | Fixed, retested |
| 11 | Finance | The ledger rounded amounts (₹1,234 shown as ₹1.2k) | Add ₹1,234 | The exact amount | Low | Fixed, retested |
| 12 | Small phones | On a 320-pixel phone the top bar was 6 pixels too wide | Open Careers | Fits | Cosmetic | Fixed, retested |
| 13 | Loader | A test community could clash with a name that exists | Load after the big demo data | Gets "(T50)" added | High for the demo | Fixed, retested |

No critical problem was found in this round. The 20 problems of the earlier audit are in `AUDIT.md`.

## 5. Not tested, and why

| What | Why | Who |
|---|---|---|
| Your live Supabase project | Blocked from the workspace | You: run the update, then the 5-minute script |
| Google sign-in, the Cloudflare check, real e-mails | Need the live site | You |
| A real phone: camera, fingerprint, location | No phone here | You |
| Real AI answers | Needs the live functions and key | You |
| 100 people writing on the live project | Would fill your live data | After the demo, on a spare project |
| Safari and Firefox | Only Chrome was used | A friend with an iPhone, 5 minutes |
| A screen reader user | Only names of buttons were checked | Before public launch |

## 6. Do it again

```bash
cd app && npm run staging:build && cd ..
DEMO_SCALE=0 bash scripts/staging/up.sh && node scripts/testers/populate.mjs      # 50 people use everything
node scripts/testers/spread.mjs && node scripts/testers/export.mjs                # writes supabase/test-data/T50.sql
DEMO_SCALE=0.05 bash scripts/staging/up.sh && node scripts/testers/verify.mjs     # load, check, remove
KEEP=1 node scripts/testers/verify.mjs && node scripts/testers/world.mjs          # keep them, for the browser tests
cd app && WORLD_OUT=/tmp/world50.json npx playwright test -c playwright.staging.config.ts fifty
PEOPLE=100 node ../scripts/staging/load.mjs                                       # 100 people at once
```
Licence check of all packages: `cd app && npx --yes license-checker --production --summary`.
