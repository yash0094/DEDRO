# DEDRO final pre-launch report, 22 December 2026 (evening)

This answers the master prompt of 22 December, 14:54. Most of that prompt (audit, protection, security review, the 50 test accounts, Bengaluru business data, testing and documents) was done this morning and is in `docs/LAUNCH_READINESS_REPORT.md`; it was not redone, only re-run where the code changed. This report adds the five pre-launch items (section 8 of the prompt) and gives the A to N answers.

Every number below comes from a run on 22 December on the **private staging copy** (a real Postgres database, the real API program, the real app in Chrome) or on the test database. **Nothing here has been tried on the live site or the live database**, and nothing is live: the live site still runs `main` (commit 265f54d).

Branches: `readiness` (this morning's work) → `prelaunch` (the five items, built on top) → `ecosystem` (group chats and private communities, built on top of `prelaunch`; your prompt puts these after launch, so they are not part of the launch).

## A. Product status

| | Status |
|---|---|
| Features working and tested (this morning's 39) | 27 verified, 7 partly there, 5 waiting for something outside (unchanged since this morning) |
| The five pre-launch items | Built and tested on staging. Three need you before they work on the live site: setting up your authenticator app, connecting an e-mail service, naming the grievance officer |
| Group chats, private communities | Built and tested on `ecosystem` (post-launch) |
| Blocked by law or money | Real payments, real fundraising and investment, real KYC, live market data: all stay off |

## B. Existing functionality kept

- No screen, word, colour, logo, font, menu, mode or membership name changed. `scripts/preserve-check.mjs` passes. One protected file changed: `app/app.json`, one build line for loading screens in parts (recorded in `docs/APPROVED_CHANGES.md`).
- Baseline comparison of 6,197 labels on 91 screens in 4 environments: result in section I.
- Nothing was removed; update 0016 only adds.

## C. What was changed today (the five items)

| Item | What exists now |
|---|---|
| 8.1 Admin second sign-in step | An admin who signs in with the password only has no admin powers: the database checks Supabase's sign-in strength (aal2), which cannot be forged. The Admin page then only offers the second step. Set up with any authenticator app (QR code or key), a backup app, removing an app, 5 wrong codes in 15 minutes = wait, every step in the Activity log, a security notice and e-mail when an app is added or removed. Recovery: backup app, or one SQL line in the Supabase dashboard (OPERATIONS 10a). Moderators keep their powers without it. |
| 8.2 Transactional e-mail | An outbox in the database: security, decisions on applications, companies, rounds and KYC, membership start and end, a reminder 7 days before a plan ends, new messages (at most one per person per day), ticket booked and cancelled, complaint answers. People choose kinds in Security (security and complaint e-mails always come). Never twice (one key per e-mail), test accounts never, retries after 5, 10, 20 and 40 minutes, then "failed", delivery log for admins. Sender: `supabase/functions/send-email` (needs an e-mail service; sandbox mode). Templates for Supabase's own sign-up and password e-mails. |
| 8.3 Complaints | Complaints page: 8 kinds, reference number DED-2026-000001, dates, status (received, in review, resolved, answered, escalated, closed), history, add information, escalate when the answer is in or the time has passed. Admin > Complaints: answer the person or write a team note, late and escalated complaints first. Grievance officer's details are settings (empty: the page says "being appointed"). Shown on Contact for everybody. |
| 8.4 Monitoring and status | Admin > Status: checks from the device (website, server, sign-in, files), inside checks (database space, file space, app errors), typical and slow answer times from real visits, errors, sign-ins, e-mails waiting and failed, complaints open and late, 14 days of history, incidents. Public incidents on the Contact page. GitHub workflow every 30 minutes with alert e-mails. |
| 8.5 First download | The website loads each screen's program when it is opened. |

## D. Security

| Finding | Fixed? |
|---|---|
| One stolen admin password opened everything | **Fixed** (8.1). Tested: with the password only, the admin people list, wallet list, admin log, maintenance switch, making admins, complaints, e-mail log, status and incidents are all refused; the same account with the second step can use them |
| Admins could read e-mail addresses in bulk through a new sender function | Prevented: only the server key can take e-mails from the outbox, not even admins |
| Signed-out visitors can call four new functions | On purpose: the officer's published details, "is it up?", published incidents and uptime, and the outside checker, which refuses without its secret word. The attack test lists them as allowed |

Remaining risks: Supabase limits code guesses to 15 a minute per address and that limit cannot be changed; DEDRO's own 5-wrong-codes lock works in the app but a person calling Supabase directly is limited only by Supabase (a stricter server limit needs Supabase's MFA verification hook; check your plan). Visitors' answer times can be faked by an account, at most once per 10 minutes each, and they are not used for uptime. No automatic backups on the free plan (unchanged).

## E. Database

Update **0016** (prelaunch): 6 new tables (complaints, complaint updates, e-mail choices, e-mail outbox, incidents, status checks), new settings columns, 24 functions, two changed functions (`is_admin`, `is_staff`), guests read-only on every new table, every permission written out. It keeps all data and was tested from an empty database and through the update file (`update` suite). File: `step14_update_0016_prelaunch.sql`. The group-chat update moves to **0017** on `ecosystem`.

## F. Test ecosystem (unchanged from this morning, re-run)

50 made-up people (batch T50: 20 members, 15 founders, 15 investors of whom 5 also use Founder mode, all `@example.com`), 199 posts, 178 comments, 356 reactions, 126 follows, 10 communities, 20 companies, 12 events with 132 bookings, 15 rounds, 20 jobs with 33 applications, 93 messages, 1,039 notifications, 294 demo-money movements. The reset command removes only the batch, needs the words "DELETE T50", and stops on a database marked as production.

## G. Bengaluru business data (unchanged from this morning)

200 companies, 191 startups, 40 funding records, 201 company events, 52 yearly numbers, 106 historical posts waiting for an admin, 42 sources with their licences, 201 verification lines, 96 records refused on import. The targets in the prompt (5,000 companies, 1,000 funding records and so on) were **not** reached: only records with a source were kept, nothing was invented.

## H. Performance (measured on staging, same app before and after)

| | Before (one file) | After (screens in parts) |
|---|---|---|
| Program downloaded on the first visit | 2,392,054 bytes | 1,715,212 to 1,746,591 bytes (6 files) |
| Compressed with gzip | 643,846 bytes | 470,528 to 481,014 bytes |
| Compressed with brotli | 498,309 bytes | 381,400 to 390,574 bytes |
| First visit on a slow network (1.6 Mbit/s, 150 ms, no cache, files not compressed), 3 runs | 12.5 to 12.7 s | 9.7 s |

The prompt's aim of about 600 KB compressed is met (about 475 KB with gzip). Whether Render compresses the files on the live site could not be measured from here (the live site cannot be reached from this computer).

## I. Testing (22 December)

| Test | Result |
|---|---|
| Database rules, 20 suites (test database) | all passed: 3,294 earlier checks plus 86 new ones (prelaunch); money 2,006; attacks 43 of 43 defended |
| Access matrix on staging, 9 kinds of people incl. "admin, password only" | 441 as intended, 0 not |
| Journeys through the API | 128 passed, 0 failed |
| New browser tests for the five items | 6 of 6 passed |
| Older browser tests on staging | launch 23 of 23, business data passed, journeys 16 of 16 (one check updated: a new admin has no admin powers until the second step), 50 people 24 of 24, every screen as 6 kinds of people 6 of 6 |
| Mock browser tests (CI) | 70 of 70 (the mode test now waits for a screen that loads in parts) |
| Every button, as member, investor, founder and admin (with the premium layer on top) | 2,862 presses: member 702, investor 705, admin 688 with 0 problems; founder 767 with 1 (the very first press, on a feed card about a second after opening, met a screen not fetched yet; fixed by fetching what the feed opens first) |
| Baseline comparison, 6,197 labels on 91 screens in 4 environments | 0 lost |
| GitHub checks | green on `prelaunch` |
| Small code tests | 244 passed |
| Android phone, Safari, Firefox, the live site | **not tested** (needs you; checklist in `docs/TEST_CHECKLIST.md`, "Real devices and browsers") |

## J. Infrastructure

Supabase: free plan, update 0015 and 0016 not run yet, no automatic backups, built-in e-mail sender (2 e-mails an hour). Render: free static site, deploys every commit to `main`; nothing was published. Monitoring: in the app (Admin > Status) and a GitHub workflow, both active only after publishing and your setup steps. E-mail: not connected.

## K. Legal restrictions (still off)

Real membership payments, real fundraising or investment, real KYC with a provider, live market data. All money is demo money and is labelled so. The lawyer must also confirm the complaint times, the officer, and the e-mails (`docs/LEGAL_LAUNCH_CHECKLIST.md`).

## L. Your actions, in this order

1. [ ] Supabase SQL Editor: run `step11_update.sql` (0007 to 0015). Every line says "done".
2. [ ] Say **publish** (I merge `readiness` and `prelaunch` into `main`; Render deploys).
3. [ ] Run `step14_update_0016_prelaunch.sql`. From now on admin tools need the second step.
4. [ ] Sign in as admin, open Admin, set up your authenticator app, add a backup (OPERATIONS 10a).
5. [ ] Connect an e-mail sender and set the URLs (OPERATIONS 10b).
6. [ ] Switch on pg_cron and add the GitHub secret for the status history (OPERATIONS 10d).
7. [ ] Name the grievance officer after the lawyer confirms (OPERATIONS 10c).
8. [ ] Test on a real Android phone, Safari and Firefox.
9. [ ] Choose a paid Supabase plan before real members join (backups).

If you run step 3 before step 2, the old site has no second-step screen: switch the rule off with the SQL line in OPERATIONS 10a until you publish.

## M. Remaining defects

| Priority | What | How to see it | Fix |
|---|---|---|---|
| 1 | Password e-mails limited to 2 an hour | Ask for 3 password resets in an hour | Connect your own sender (step 5) |
| 2 | No server-side lock per person for wrong codes | Call Supabase directly 15 times a minute | Supabase MFA verification hook, if your plan has it |
| 3 | The outside checker does not record history until set up | Admin > Status says so | Step 6 |
| 3 | Business data far below the targets | Admin > Business data | More sourced research, not invented records |

## N. Release recommendation

**READY FOR PRODUCTION REVIEW.** No known critical security issue remains in the code. Public launch still needs steps 1 to 7 and the lawyer's approval; deployment only when you say "publish".
