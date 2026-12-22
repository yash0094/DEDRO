# DEDRO master checklist

**This is the only list that counts.** Other documents explain; this one decides. Last change: 22 December 2026.

Status: **COMPLETE** = done and tested. **INCOMPLETE** = still to do. **BLOCKED** = cannot start until something else is done. **NOT TESTED** = exists, but nobody has proven it.
Priority 1 is the most urgent.

## Where we stand

| Class | Complete | Incomplete | Blocked | Not tested |
|---|---|---|---|---|
| REQUIRED FOR DEMO | 11 | 7 | 0 | 2 |
| REQUIRED FOR PUBLIC LAUNCH | 13 | 15 | 8 | 3 |
| POST-LAUNCH IMPROVEMENT | 1 | 7 | 2 | 0 |
| REQUIRED BEFORE REAL-MONEY FEATURES | 0 | 1 | 3 | 0 |

## A. The demo on 24 December

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 1 | Database update 0007 to 0015 run in Supabase (one file, `step11_update.sql`) | REQUIRED FOR DEMO | **INCOMPLETE** | 1 | You | Backup | Tested here from every older version, and twice | The last table says done on every line |
| 2 | Backup before the update | REQUIRED FOR DEMO | **INCOMPLETE** | 1 | You | — | Tool and restore proven here (`OPERATIONS.md`) | A backup file is on your computer |
| 3 | Supabase project is awake, not paused | REQUIRED FOR DEMO | **INCOMPLETE** | 1 | You | — | — | The dashboard opens the day before |
| 4 | 50 test accounts loaded | REQUIRED FOR DEMO | **INCOMPLETE** | 2 | You | Database update | Loaded, used and removed here: 21 of 21 checks | You can sign in as one of them |
| 5 | Demo script, spare account, screenshots | REQUIRED FOR DEMO | **INCOMPLETE** | 1 | You | Accounts | `DEMO_SCRIPT.md` | You walked through it once with a clock |
| 6 | Terms page agreed once on each demo account | REQUIRED FOR DEMO | **INCOMPLETE** | 2 | You | New version live | Terms version 2026-12c | The page does not appear on stage |
| 7 | Newest app published (it waits on the branch `readiness`) | REQUIRED FOR DEMO | **INCOMPLETE** | 1 | You say "publish", then Claude | Row 1 | All checks green on `readiness` | The site shows Admin > Rounds |
| 8 | Emergency plan if something fails on stage | REQUIRED FOR DEMO | **COMPLETE** | 2 | Claude | — | `DEMO_SCRIPT.md` | Written |
| 9 | AI assistant answers on stage | REQUIRED FOR DEMO | **NOT TESTED** | 3 | You | Functions and key in place | Only the switched-off message was tested | One real question gets an answer, or it is left out |

## B. Accounts and access

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 10 | Register, sign in, sign out, refresh | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | — | API and screen tests | All pass |
| 11 | Forgot password | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | You | Redirect address in Supabase | Works on the private copy | A real e-mail brings you to the new-password page |
| 12 | Own e-mail sender | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** (outbox, templates, sender and sandbox built; nothing sends until you connect a service) | 1 | You | Domain, e-mail service account | Outbox tested (prelaunch.mjs); sandbox wrote the e-mails on staging; no real e-mail was sent | A real e-mail arrives (OPERATIONS 10b) |
| 13 | Google sign-in and bot check | REQUIRED FOR DEMO | **NOT TESTED** | 1 | You | — | Cannot be reached from the workspace | Works on a phone and a computer |
| 14 | Two-step sign-in for the admin | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** (built and tested on `prelaunch`; you still set up your app) | 1 | You | Update 0016 live | prelaunch.mjs 86/0; browser tests: password-only admin is refused, a new admin sets it up; access matrix 441/0 with a password-only admin | You signed in with a code on the live site (OPERATIONS 10a) |
| 15 | Pause and restart an account, make an admin | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 1 | Claude | 0011 | `admin.mjs` 93 checks | Pass |
| 16 | 18+ check and terms | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 1 | Claude | — | `compliance.mjs` | Pass; the lawyer confirms the text (section E) |

## C. Features

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 17 | Feed, reactions, comments, shares, polls, reports | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | — | 50-account run | Pass |
| 18 | Communities with owners and moderators | REQUIRED FOR DEMO | **COMPLETE** | 2 | Claude | 0011 | 50-account run | Pass |
| 19 | Events, tickets, refunds, sold out | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | — | 100 people, 30 seats | No seat sold twice |
| 20 | Funding rounds: application, review with six points, approval, interest, pledges with demo money | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | 0015 | `launch.mjs` 129 checks, `launch.spec.ts` | Pass |
| 21 | Work & Earn | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | — | 50-account run | Pass |
| 22 | Investor and Founder modes | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | — | 96 screens as 6 people | Pass |
| 23 | Memberships for three kinds: limits, renew, cancel, failed renewal, receipts (all ₹0) | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | 0015 | `launch.mjs`, 50-account run | Pass |
| 24 | Notifications for comments, replies, followers, chats, cancelled events, closed rounds | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 1 | Claude | 0014 | `testing.mjs` | Pass |
| 25 | Admin: people, moderators, checks, rounds, plans, numbers, maintenance, content, wallets, log | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | 0015 | `admin.mjs`, `launch.spec.ts` | Pass |
| 26 | Group chats, private communities, booking approval | POST-LAUNCH IMPROVEMENT | **INCOMPLETE** | 3 | Claude | Your decision | `TEST_REPORT.md` 2D | You say yes to a design |
| 27 | Founder: HR, payroll, purchasing, stock, approvals | POST-LAUNCH IMPROVEMENT | **INCOMPLETE** | 3 | Claude | After the demo | Database part on branch `phase3-founder-ops` | Screens built and tested |
| 28 | Phone push messages | POST-LAUNCH IMPROVEMENT | **INCOMPLETE** | 3 | Claude | Phone app | — | A phone shows a message |

## D. Security and data

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 29 | Rules in the database on every table | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 1 | Claude | — | 3,294 checks, 43 attacks, 312 access attempts | Pass |
| 30 | Security re-check on the live site | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | You | Update run | `scripts/live-attack.mjs`, read-only | No open finding |
| 31 | Independent security test | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | Outside expert | Money for it | — | Report without high findings |
| 32 | Delete my account, download my data | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 1 | Claude | 0011 | API and screen tests | Pass |
| 33 | Files of deleted posts and accounts disappear | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 1 | Claude | 0014 | `testing.mjs` | Pass |
| 34 | Error log without personal data | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | 0011 | `admin.mjs` | Pass |
| 35 | Someone is told when the site is down | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | You | — | How-to in `OPERATIONS.md` | A test alarm reached your phone |
| 36 | Automatic daily backups | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 1 | You | Paid Supabase plan | — | A restore from one was tried |
| 37 | Separate demo and production projects | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 1 | You + Claude | Paid plan, company | Plan in `MUMBAI_MIGRATION.md` | Production has no test data |
| 38 | Database in India (Mumbai) | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 2 | You + Claude | New project | `MUMBAI_MIGRATION.md`; Hyderabad is not offered by Supabase | Moved and tested |
| 39 | 100 people writing on the live system | REQUIRED FOR PUBLIC LAUNCH | **NOT TESTED** | 2 | Claude + you | Spare project | Done on the private copy only | Under 1% errors |
| 40 | Build tools updated (Expo) | POST-LAUNCH IMPROVEMENT | **INCOMPLETE** | 3 | Claude | After the demo | Warnings are in tools, not in what people get | No high warnings |

## E. Law and company (details in `LEGAL_LAUNCH_CHECKLIST.md`)

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 41 | Company registered (SPICe+) | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 1 | You + accountant | — | — | Certificate and company number |
| 42 | DPIIT start-up recognition | POST-LAUNCH IMPROVEMENT | **BLOCKED** | 3 | You | Company | — | Certificate |
| 43 | GST decision | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 2 | Accountant | Company | — | Written advice |
| 44 | Trademark search and filing for DEDRO | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | Lawyer | — | Not checked by us | Search result and filing number |
| 45 | Privacy, terms, refund and complaints pages | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | Lawyer | — | Pages are live as drafts | Lawyer's approval in writing |
| 46 | Privacy law (DPDP) duties | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | Lawyer | — | Export, delete, consent, breach plan exist | Lawyer's list is done |
| 47 | Named grievance officer | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | You | Company, lawyer | Complaints page with numbers, status and escalation built and tested; the officer is a setting, still empty | Name and address are shown (Admin > Complaints) |
| 48 | CERT-In six-hour report plan | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 2 | You | — | `BREACH_PLAN.md` | You know who sends it |
| 49 | May DEDRO show funding rounds at all? | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 1 | Lawyer | — | Demo only, no securities offered | Written opinion |
| 50 | Licence for market prices | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 2 | You | — | Prices are test data | Licence, or the feature is off |
| 51 | Bengaluru business data: right to publish | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 2 | Lawyer | — | `sources_and_licences.csv`: 40 sources unclear | Lawyer says which may be shown |
| 52 | Google Play account and forms | REQUIRED FOR PUBLIC LAUNCH | **BLOCKED** | 2 | You | Company, tests on phones | — | Forms accepted |

## F. Real money

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 53 | Razorpay or any payment | REQUIRED BEFORE REAL-MONEY FEATURES | **NOT APPLICABLE** | — | — | Company, bank account, lawyer | No payment code exists, on purpose | Only after everything in this group |
| 54 | Business bank account | REQUIRED BEFORE REAL-MONEY FEATURES | **BLOCKED** | 1 | You | Company | — | Account open |
| 55 | RBI and SEBI questions (wallet, escrow, crowdfunding) | REQUIRED BEFORE REAL-MONEY FEATURES | **BLOCKED** | 1 | Lawyer | — | — | Written opinion |
| 56 | Real identity checks by a licensed provider | REQUIRED BEFORE REAL-MONEY FEATURES | **BLOCKED** | 1 | You | Company | Today a person looks at a picture | Contract and test |
| 57 | Bookkeeping check of every rupee, twice a day | REQUIRED BEFORE REAL-MONEY FEATURES | **INCOMPLETE** | 1 | Claude | Real payments decided | Demo wallets: 2,006 random checks, no drift | Report without differences |

## G. Bengaluru business data

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 58 | Tables, import, review, archive | POST-LAUNCH IMPROVEMENT | **COMPLETE** | 2 | Claude | 0012 | 33 checks and a browser walk | Pass |
| 59 | Data collected with sources | POST-LAUNCH IMPROVEMENT | **INCOMPLETE** | 2 | Claude + you | Official file | 200 companies, 201 events, 52 yearly numbers | 5,000 companies, if the file allows it |
| 60 | Official company register loaded | POST-LAUNCH IMPROVEMENT | **BLOCKED** | 2 | You | Download from data.gov.in | Reader tested with made-up lines | Loaded and counted |
| 61 | Posts checked by a person | POST-LAUNCH IMPROVEMENT | **INCOMPLETE** | 2 | You | Import | 106 waiting | Each has been approved or rejected |

## H. Running it

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 62 | Support answers and admin guide | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | — | `OPERATIONS.md` | Written; you have read it |
| 63 | Go back to an older version | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | — | Branch `checkpoint-2026-12-22`; Render keeps old versions | One click in Render |
| 64 | Emergency stop for demo money | REQUIRED FOR DEMO | **COMPLETE** | 1 | Claude | 0011 | Screen test | Pass |
| 74 | Render keeps the app file in the browser (`Cache-Control` for `/_expo/static/*`) | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 3 | You | — | The header is in `render.yaml` | A second visit does not download it again |
| 65 | Render waits for the green checks | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 1 | You | — | Today it publishes at once | Setting is on |
| 66 | First 72 hours watch list | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | — | `OPERATIONS.md` | Written |
| 67 | Support person and hours | REQUIRED FOR PUBLIC LAUNCH | **INCOMPLETE** | 2 | You | — | — | Named on the contact page |

## I. For everyone

| # | Item | Class | Status | Priority | Who | Needs first | Evidence | Done when |
|---|---|---|---|---|---|---|---|---|
| 68 | Names on all buttons, no sideways scrolling | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | — | 96 screens, 320 to 1440 pixels | Pass |
| 69 | Checked by a person who uses a screen reader | REQUIRED FOR PUBLIC LAUNCH | **NOT TESTED** | 2 | You | — | — | Main journeys work |
| 70 | iPhone, Safari, Firefox | REQUIRED FOR PUBLIC LAUNCH | **NOT TESTED** | 2 | You | — | Only Chrome was tested | Main journeys work |
| 72 | Long lists open to the end, long chats show the newest message | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | 0015 | `launch.spec.ts` 12, 13 | Pass |
| 73 | App loads in parts instead of all at once | POST-LAUNCH IMPROVEMENT | **COMPLETE** on `prelaunch` (first visit 1.72 MB instead of 2.39 MB; 473 KB instead of 644 KB compressed) | 2 | Claude | — | Measured in a browser on staging; slow network 9.7 s instead of 12.6 s | Under 300 KB would need more work inside shared files |
| 71 | Licences of fonts, icons and packages | REQUIRED FOR PUBLIC LAUNCH | **COMPLETE** | 2 | Claude | — | `LICENCES.md` | No forbidden licence |

## Scope is frozen

From today only these are allowed before the demo: fixing something broken, and the rows in group A. New ideas go to the list of later improvements.
