# DEDRO audit, 22 December 2026

What was checked: every screen (96), every table (92) and its rules, 86 callable database functions, storage rules, sign-in, admin, AI functions, test data, hosting, GitHub checks. How: the code was read, then the app was run on a private staging copy with the **real** database, rules and API (not a pretend one).

What could **not** be checked from the workspace: the live Supabase project and the live site while signed in (both are blocked from here), Google sign-in, the Cloudflare bot check, real e-mails, a real phone.

## 1. Works (tested on staging)
Registration for Member, Investor and Founder; terms and 18+; guest look-around; companies and approval; wallet (add, send, withdraw, limits, freeze, history); events, tickets, no double booking, no overbooking, refunds when a host cancels; funding rounds, pledges, refunds below target; jobs, applications, hiring, pay; communities; feed, comments, reactions, follow; connections and chat, blocking; ideas; KYC; support; reports; investor workspace; founder books, customers, projects, cap table, legal, documents; near me; memberships; data download; account deletion.

## 2. Problems found, and what was done
| # | Problem | How serious | Fixed |
|---|---|---|---|
| 1 | **"Delete my account" would stop with an error** on today's Supabase, which now refuses plain SQL deletes on its file table. The test-data wipe had the same problem | Critical (privacy right) | Yes, 0011 |
| 2 | **People could not delete their own photos and videos**: Supabase needs a "may see" rule before a delete, and it was missing. Files of deleted accounts would have stayed public | High (privacy) | Yes, 0011 |
| 3 | **Database updates relied on Supabase opening new tables by itself.** Supabase stopped doing that in 2026. On such a project, new parts would answer "permission denied" | High | Yes, 0011 writes all permissions out; tests now run that way |
| 4 | **GitHub checks were red since 21 Dec**: they used Node 20, which cannot run our unit tests, so screen and security tests never ran there. Render published anyway | High (process) | Yes |
| 5 | A guest could edit their own profile row, for example call themselves "DEDRO Support" | High (posing) | Yes, 0011 |
| 6 | No way to make an admin in the app, pause a person, or see the activity log. Most admin decisions were not recorded | High (asked for) | Yes, 0011 + Admin tabs |
| 7 | No password recovery at all | High | Yes. Needs one setting in Supabase, see the master checklist |
| 8 | One broken screen would have left a blank page, and nobody would know | High | Yes: message, "Try again", private error log |
| 9 | About 12 buttons failed silently (withdraw, delete, hide, mark read) | Medium | Yes: they say why, and deleting asks first |
| 10 | No emergency stop for demo money | Medium | Yes, 0011 |
| 11 | No limit on files per person (one account could fill the 1 GB) and no speed limit on companies, events, communities, applications, enquiries, stories, support | Medium | Yes, 0011: 300 files and 150 MB each, daily limits |
| 12 | Communities had only an owner, no moderators | Medium (asked for) | Yes, 0011 |
| 13 | Memberships had no end date or renewal | Medium (asked for) | Yes, 0011: 30 days, ₹0, never renews by itself |
| 14 | 29 look-ups had no index | Low now, higher later | Yes, 0011 |
| 15 | The demo loader and picture maker did nothing when started on Windows | High for you | Yes |
| 16 | The loader could have been pointed at a real production database | Medium | Yes: refuses when marked production |
| 17 | No refund page, no complaints page, no cookie note | Medium | Yes |
| 18 | On/off switches on the event pages had no name for screen readers | Low | Yes |
| 19 | With no internet, Businesses waited 14 seconds before saying so | Low | Yes, 7 seconds |
| 20 | No tested backup | High | Yes: tool written, restore proven |

### Second round (50 test accounts)
Thirteen more problems, none critical, all fixed: see `TEST_REPORT.md`, section 4.

## 3. Still incomplete
- Founder: HR, payroll, purchasing, stock, approvals, automation. The database part is written and tested on the side branch `phase3-founder-ops`; it has no screens. Parked until after the demo.
- AI: works only when the server functions and the Gemini key are in place. Not tested live.
- Notifications are inside the app only. No phone push, no e-mails.
- Real prices for listed companies must be loaded by you, and are for testing only.
- The website is one file of about 610 KB (compressed). Fine for a demo; splitting it is a later improvement.
- npm reports warnings in build tools (not in what users receive). The cure is a large Expo upgrade, planned after the demo.

## 4. Missing connections
Razorpay: **no code exists**. That is right for now. Bank, GST, company register: none, and the app says so.

## 5. What stops a public launch
See `MASTER_CHECKLIST.md`, rows marked BLOCKED: company, lawyer review, production database in India, paid Supabase plan with backups, phone tests, live security re-check, licence for market data.
