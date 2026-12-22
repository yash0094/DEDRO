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
| E-mail service (for example Resend) | **Not connected yet** (section 10b). E-mails wait on the list | E-mails wait and are tried again | Supabase > Edge Functions > Secrets |
| GitHub | Code and checks | No new versions | - |

Check once a year: who can open each dashboard, two-step sign-in is on for all of them, and no old keys are left.

## 9. Three separate places
| Place | Database | Data | Status |
|---|---|---|---|
| Staging | On your computer (`scripts/staging`) | Made fresh every time | Ready |
| Demo | The Supabase project of today | Test data allowed | Live |
| Production | A **new** Supabase project (Mumbai) | Real people only | Not made yet |

Safety: staging refuses any database that is not on this computer. The demo loader and the wipe touch only rows marked `is_demo`, and refuse to run when the database is marked as production (`app_settings.environment`). Never copy the demo database into production.

## 10. Before launch: second step, e-mail, complaints, status (update 0016)

### 10a. Admin second sign-in step (authenticator app)
After update 0016 an admin who signs in with the password only has **no admin powers** (the database checks it, not the screen). The Admin page then shows only "Second sign-in step".
- [ ] Sign in as admin, open Admin, press **Set up an authenticator app**, scan the code with Google Authenticator, Microsoft Authenticator or your password manager, type the 6-digit code, press **Turn it on**.
- [ ] Add a **backup app** (a second phone or a password manager) in Security > Second sign-in step.
- [ ] Every other admin does the same. Admin > Status is not needed for this; Security shows "On · signed in with it".
- Wrong codes: after 5 wrong codes in 15 minutes the app makes the person wait 15 minutes, and each attempt is in the Activity log (second_step_*). Supabase itself allows at most 15 code attempts per minute per address, bursts up to 30, and this cannot be changed (Supabase docs, Auth rate limits). A stricter limit per person on the server needs Supabase's "MFA verification hook"; check whether your plan has it before relying on it.
- **Lost every phone** (recovery): sign in to the Supabase dashboard (protect that account with its own two-step sign-in), SQL Editor, run
  `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'YOUR-ADMIN-EMAIL');`
  then sign in to DEDRO again and set up a new app. Write down in the Activity log why you did it.
- Switching the rule off (only in an emergency, only in the SQL Editor): `update public.app_settings set admin_second_step = false;` and back on with `true`. There is no button for it on purpose.

### 10b. E-mail
DEDRO puts important e-mails on a list (Admin > Status shows how many wait). Nothing is sent until you connect an e-mail service. Test accounts (example.com, staging.test, demo data) never get e-mails.
- [ ] Supabase > Authentication > Emails > SMTP: connect a real sender (for example Resend; it has a free plan) so sign-up and password e-mails are not limited to **2 per hour** (Supabase's built-in sender).
- [ ] Supabase > Authentication > Email Templates: paste the five files in `supabase/email-templates/` (the subject is on the first line of each file).
- [ ] Supabase > Authentication > URL Configuration: Site URL `https://dedro.onrender.com`, Redirect URLs `https://dedro.onrender.com/reset-password` and `https://dedro.onrender.com/**`.
- [ ] E-mails from DEDRO itself: deploy the function (`supabase functions deploy send-email --no-verify-jwt`), then add the Supabase secrets `RESEND_API_KEY`, `EMAIL_FROM` (for example `DEDRO <hello@your-domain>`, a domain you verified at the e-mail service), `SEND_EMAIL_SECRET` (a long random word) and `SITE_URL`.
- [ ] Run it every 5 minutes: Supabase > Integrations > Cron, new job, HTTP request to `https://zjcppkxbucjyitfaeeil.supabase.co/functions/v1/send-email`, header `Authorization: Bearer <SEND_EMAIL_SECRET>`.
- First try it with the secret `EMAIL_MODE=sandbox`: it marks e-mails as done without sending, so you can see the list move. Then remove that secret.
- If sending fails it tries again after 5, 10, 20 and 40 minutes, then marks the e-mail "failed" (Admin > Status counts them). The same thing is never put on the list twice.

### 10c. Complaints and the grievance officer
- People make complaints on the Complaints page (from Contact, or Security). Each gets a number like DED-2026-000001, a time to answer (24 hours) and a time to resolve (15 days). If DEDRO does not solve it in time, or the person is not happy, they can escalate it.
- Admin > Complaints: open one, choose a status, write the answer (the person reads it and gets an e-mail) or a team note (only admins see it).
- [ ] Fill in the **grievance officer** in Admin > Complaints only with a real, named person a lawyer has confirmed. Until then the pages say the officer is being appointed.
- [ ] Ask the lawyer about: the 24-hour and 15-day times, a faster time for some removal requests (72 hours in the 2022 changes to the IT Rules), and telling people they can appeal to the Grievance Appellate Committee within 30 days. Change the times in Admin > Complaints if needed.

### 10d. Status and monitoring
- Admin > Status: **Check now** measures the website, the server, sign-in and files from your device and saves the times; **Run the inside checks** looks at database space, file space and app errors. It also shows errors, sign-ins, e-mails waiting and late complaints, 14 days of history, and incidents.
- Incidents: **Report an incident** when something is wrong. Public ones show on the Contact page while open and for 14 days after.
- Every signed-in person's app also reports once how long the server took to answer (at most once per 10 minutes per person), so Admin > Status shows typical and slow times.
- [ ] Inside checks every 10 minutes: Supabase > Database > Extensions, switch on `pg_cron`, then in the SQL Editor run `select cron.schedule('dedro-status-checks', '*/10 * * * *', 'select public.run_status_checks()');`
- [ ] Outside checker with alerts: the GitHub workflow "Status check" (`.github/workflows/status.yml`) checks the website, the server and sign-in every 30 minutes once it is on the main branch. If one does not answer, the run fails and GitHub e-mails you. Open the file on GitHub and save it once yourself, so the alerts go to you.
- [ ] To keep its results in Admin > Status: make a long random word, add it in GitHub > Settings > Secrets > Actions as `STATUS_TOKEN`, and in the Supabase SQL Editor run `update public.app_settings set status_token_hash = encode(extensions.digest('THE-SAME-WORD', 'sha256'), 'hex');`

## 11. Find and trust (update 0018)

### 11a. The second sign-in step for members
Anyone may add an authenticator app in Security > Second sign-in step. From then on DEDRO asks for the code right after the password, and the database refuses everything until it is typed (tables, files and functions). People without an app notice nothing.

**A member lost their phone and has no backup app.** They write to the support address from their account's e-mail.
1. Check it is really them (reply to the account's e-mail address and ask something only they know, such as their username and roughly when they joined). A stranger asking for this is the usual way accounts are stolen.
2. Supabase dashboard > SQL Editor:
   `delete from auth.mfa_factors where user_id = (select id from auth.users where email = 'THEIR-EMAIL');`
3. Tell them to sign in and set up a new app. Note in the support ticket what you checked.

**If something is wrong with the check itself** (everyone with an app is refused), switch only the request check off in the SQL Editor:
`alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`
and on again with `alter role authenticator set pgrst.db_pre_request = 'public.check_request'; notify pgrst, 'reload config';`. The rules on tables and files stay on either way.

**Order, and going back.** Publish the app first, then run the database update: an older app has no code screen, so a person with an authenticator app could not get in. For the same reason, do not roll the website back to a version before this one without first switching the request check off (above) and telling people with an app.

### 11b. Notification choices
Security > Notifications. A kind that is switched off is not listed in DEDRO. Account and safety notices always arrive, and e-mails are chosen separately.

