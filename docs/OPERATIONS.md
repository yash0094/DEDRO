# Running DEDRO: the owner's guide

Simple steps for the things you, the owner, will need. No coding knowledge needed.

## 1. Admin guide (what each tab is for)
Open DEDRO signed in as an admin, then Menu > Admin.

| Tab | Use it for |
|---|---|
| Companies | Approve, approve and verify, or reject new companies. Rejecting needs a reason: the founder reads it, corrects the company and sends it again |
| KYC | Look at the ID photo (the link lasts 1 minute), approve or reject with a note |
| Rounds | Read a funding round, open its papers, tick six points, then approve, ask a question or refuse. You cannot review your own company's round: a second admin must |
| Plans | Prices and limits of the memberships, and practising a failed renewal |
| Numbers | How many people, how active, what waits for you, database size and errors, and the **maintenance switch** |
| Wallets | See entries, freeze, unfreeze, reset to ₹0. The **red switch at the top pauses all demo money for everybody** |
| Reports | Reported posts, comments, people, companies and listings: open, release or delete, then mark resolved |
| Support | Answer people. They get a notification |
| People | Search, make or remove an admin or a **moderator** (a helper who sees only reports about posts and comments), pause or resume an account, give a free plan |
| Live content | Verify or take down companies, cancel events (buyers are refunded), delete communities, close funding rounds |
| Activity log | What every admin did, and what broke in the app. Nobody can edit or delete it |
| Screen time | Only people who switched sharing on |

Rules built into the database: every action checks that you are an admin, needs a reason where it matters, is logged, and tells the person. You cannot change your own role, reset your own wallet or approve your own KYC.

**The very first admin** is made in Supabase > SQL Editor (the setup SQL does this). After that use the People tab.

## 2. Putting out a new version
1. Changes go to a side branch first (for example `readiness`). GitHub runs all checks. All must be green.
2. Test on the private staging copy: `bash scripts/staging/up.sh`, `node scripts/staging/journeys.mjs`, then `cd app && npm run staging:build && npm run staging:test`.
3. Save a backup (section 4). If there is a database step, switch **maintenance** on (Admin > Numbers), run it **before** the new app goes live, then switch maintenance off. The app also works when the step has not been run yet: the new parts just stay hidden or say so.
4. Merge to `main`. Render builds it by itself in about 2 minutes. Open the site and try sign-in, Home, Wallet, Events.
5. Write one line in `docs/CHANGES.md`.

Setting worth changing: Render > dedro > Settings > Auto-Deploy > "After CI Checks Pass". Today Render publishes every push to `main` even if a check is red.

## 3. Going back (rollback)
- **Website:** Render > dedro > Events > find the last good deploy > Rollback. It takes about a minute. Then tell me which version was bad.
- **Code:** every phase has a safe point on GitHub, for example the branch `checkpoint-2026-12-22`.
- **Database:** updates only add things, so an older app keeps working on a newer database. One exception: with update 0015 a new funding round needs a review, and an app from before 22 December has no button to send it in. To undo a database update we write a new one that reverses it. If data was damaged, restore the backup into a new Supabase project (section 4).

## 4. Backup and restore
The free Supabase plan has **no automatic backups**. The Pro plan (from $25 a month) keeps daily backups for 7 days (supabase.com/pricing).

Make one by hand before every demo and every database update:
```
cd scripts/demo
npm install                                      (first time only)
$env:DATABASE_URL="paste the Session pooler address here"      (PowerShell; Supabase > Connect)
node ../backup.mjs backup
```
The file lands in the `backups` folder on your computer. It holds personal data: keep it private, never send it in chat or put it on GitHub. Photos and documents are not in it: download those from Supabase > Storage.

**To restore:** make a new empty Supabase project, run the setup SQL there, then `node ../backup.mjs restore <file>`. It refuses to run on a database that already has people in it. This was tested on 22 Dec 2026: 81 tables and 21,636 rows came back identical (`bash scripts/staging/restore-test.sh`).

| Target | Demo | Public launch |
|---|---|---|
| Most data we accept to lose | since the last hand-made backup | 24 hours (Pro daily backup), later minutes (point-in-time recovery) |
| Time to be running again | about 1 hour | 1 hour |

## 5. Emergency steps
| Problem | Do this |
|---|---|
| Demo money behaves strangely | Admin > Wallets > **Pause all demo money**. Refunds still work. Switch on again when fixed |
| One person misbehaves | Admin > People > Pause account. Freeze the wallet too if needed |
| The site is down | Render > dedro > Events. Roll back. Check status.render.com and status.supabase.com |
| "Project is paused" in Supabase | Free projects stop after a week without use. Supabase dashboard > Restore project. Do this the day before a demo |
| A secret leaked (Gemini key, service_role, database password, Turnstile secret) | Make a new one in its own dashboard now, put it where it is used, delete the old one, then read BREACH_PLAN.md |
| An admin login is stolen | Another admin: People > Remove as admin. No other admin: Supabase > Authentication > Users > that person > ban or reset password |
| AI does not answer | Everything else keeps working. The AI page says it is resting. Check the Gemini quota in Google AI Studio |
| Bot check (Cloudflare) is down | Nobody can sign in. People already signed in are fine. Supabase > Authentication > Attack Protection > switch CAPTCHA off for a short time |
| Something is wrong and people should not save anything | Admin > Numbers > **Switch maintenance on**. People can look around and see your note |
| Everything must stop | Supabase > Project Settings > Pause project |

## 6. Support and complaints
1. People write in the app (Contact and Support) or to mdq793@gmail.com.
2. Look once a day. Order: safety and threats, somebody pretending to be another person, privacy requests, money questions, everything else.
3. Answer within 7 days. Privacy requests: they can download and delete their own data in Security. If they cannot sign in, check that the mail comes from the account's own address.
4. If you remove something, the reason is stored in the Activity log. If a person disagrees, a different admin should look again.
5. A possible data leak: open BREACH_PLAN.md at once.

## 7. What to watch
| What | Where | Free limit | When to act |
|---|---|---|---|
| Database and file space | Admin, top of the page | 500 MB and 1 GB | The banner turns amber at 80% |
| People signing in per month | Supabase > Reports | 50,000 | 40,000 |
| Data sent out | Supabase > Usage | 5 GB | 4 GB |
| AI questions | Google AI Studio > Usage | your key's quota | Each person has 20 a day, set in the database |
| Errors | Admin > Activity log > App errors | - | Any line that repeats |
| Failed sign-ins | Supabase > Logs > Auth | - | Many from one address |
| Build problems | GitHub > Actions, Render > Events | - | Anything red |

**First 72 hours after a launch:** look at the errors tab, Support and Supabase usage every 3 hours in the day; no new features; only fixes; keep the last good Render deploy ready for rollback; write down every problem and its time.

**Cost today:** ₹0. First paid step when real users come: Supabase Pro, from $25 a month.

## 8. Outside services
| Service | Used for | If it is down | Its secret lives in |
|---|---|---|---|
| Supabase | Database, sign-in, files | The app shows "No connection" messages | Supabase dashboard. Only the public key is in the app |
| Render | The website | Site does not open | Render dashboard |
| Google sign-in | One way to sign in | Use e-mail and password | Supabase > Auth > Providers |
| Cloudflare Turnstile | Bot check | See section 5 | Secret: Supabase. Site key is public |
| Google Gemini | AI answers | AI page says it is resting | Supabase > Edge Functions > Secrets |
| Razorpay | **Not connected.** Nothing in DEDRO can take a payment | - | - |
| GitHub | Code and checks | No new versions | - |

Check once a year: who can open each dashboard, two-step sign-in is on for all of them, and no old keys are left.

## 9. Three separate places
| Place | Database | Data | Status |
|---|---|---|---|
| Staging | On your computer (`scripts/staging`) | Made fresh every time | Ready |
| Demo | The Supabase project of today | Test data allowed | Live |
| Production | A **new** Supabase project (Mumbai) | Real people only | Not made yet |

Safety: staging refuses any database that is not on this computer. The demo loader and the wipe touch only rows marked `is_demo`, and refuse to run when the database is marked as production (`app_settings.environment`). Never copy the demo database into production.
