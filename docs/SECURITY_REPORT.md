# DEDRO security report (20 Dec 2026, updated 22 Dec 2026)

**Update of 22 December.** Two more rounds were done on a private copy with the real database and API: an audit (20 findings) and 50 made-up people using every feature (13 findings). The security ones, all fixed and tested:

| Finding | Fixed in |
|---|---|
| "Delete my account" failed on today's Supabase; files of deleted accounts and posts stayed public | 0011, 0014 |
| A guest could rename their own profile, for example "DEDRO Support" | 0011 |
| New tables relied on Supabase opening them by itself | 0011: every permission is written out |
| No way to pause a person or to stop demo money; most admin actions were not logged | 0011 |
| Another company's owner tools could be opened by address (the database refused every change) | App |
| Someone else's photo address could be used in a post | 0014 |
| A company without approval could prepare a funding round | 0014 |
| One account could fill the storage | 0011: 300 files or 150 MB per person |

**No known critical or high finding is open in the code.** Still open: the check of the live site, a second sign-in step for the admin, and a test by an outside expert. Numbers in the text below are from 20 December; today's are in `TEST_REPORT.md`.

Scope: our own app on a throw-away copy. Nothing was run against the live site, Supabase, Render or Google from here (those hosts are blocked from the workspace). Items marked LIVE must be run by you.

## 1. What the attack run found and fixed

| # | Finding | Fix |
|---|---|---|
| 1 | The "PDF" report page wrote user text into HTML by hand and escaped only `<`. | New `escapeHtml` for every field. Printing is now started by the app, not by an inline script. |
| 2 | CSV reports could hold text like `=HYPERLINK(...)` from another user (a wallet note or name). Excel/Sheets would run it. | `csv()` now prefixes risky text with `'` (unit-tested). |
| 3 | Guests (anonymous logins) could upload 5 MB files into public storage. | Upload and replace policies now say `not is_guest()`. |
| 4 | A file name like `<my-id>/../<their-id>/x.png` passed the folder check. | All storage policies reject any name containing `..`. |
| 5 | Anyone could take the username `admin`, `dedro`, `support`... to pose as staff. | Reserved-name rule on `profiles.username`. |
| 6 | No Content-Security-Policy header. | Defined in `render.yaml` and tested here to block injected scripts. **On the live site it is set by hand in the Render dashboard (Settings → Headers, path `/*`), because that service was not created from `render.yaml` and Render does not read the file for it.** The live attack script confirmed it on 2026-12-20. |
| 7 | No automatic checks, no update alerts. | `ci.yml` (secret scan, types, 31 unit, 342 DB, 43 attacks, 18 browser tests, audit) and `dependabot.yml`. |

Attack #29 ("forge the company owner") is **not** a hole: the database overwrites the owner with the caller. The test now proves that.

## 2. Attack catalogue

Legend: DB = `supabase/tests/attacks.mjs` (43), WEB = `app/e2e/security.spec.ts` (7), LIVE = `scripts/live-attack.mjs` (about 40 checks, you run it), MANUAL = by hand / not testable offline.

| Attack (old and new) | OWASP 2025 | Result |
|---|---|---|
| Read other people's wallets, entries, investments, KYC, documents, goals, contacts, tickets, AI usage, watchlist, saved jobs (IDOR / BOLA) | A01 | DB defended |
| Call admin functions as a normal user (BFLA): list, freeze, reset | A01 | DB defended |
| Edit or delete another person's company; forge notifications | A01 | DB defended |
| Call internal money functions directly to mint money | A01 | DB defended |
| Signed-out visitor: any function or table beyond approved companies | A01 | DB defended; LIVE re-checks |
| Guest writes anywhere; guest storage abuse | A01 | DB defended (after fix 3) |
| Path traversal in storage names | A01 | DB defended (after fix 4) |
| Read or delete other people's files | A01 | DB defended |
| Clickjacking (hidden frame) | A01/A02 | WEB defended (header) |
| Missing security headers; version leaks | A02 | WEB defended; LIVE checks the real site |
| Secrets, source maps or debug files in the shipped site | A02/A04 | WEB defended |
| Vulnerable or fake packages | A03 | Audit in CI. 29 build-tool warnings accepted, see section 4 |
| Hidden admin/plan/KYC claims in sign-up data (mass assignment) | A04 | DB defended |
| Self-promote to admin / Pro / verified / terms accepted | A04 | DB defended |
| Impersonate staff with reserved usernames | A04 | DB defended (after fix 5) |
| Approve or verify your own company | A04 | DB defended |
| Send money to yourself to create money | A04 | DB defended |
| SQL injection through text inputs | A05 | DB defended |
| Stored XSS in names, bio, posts, company, event | A05 | WEB defended (shown as text) |
| Reflected XSS and open redirect through the address bar | A05 | WEB defended |
| Injected inline script or script from another site | A05 | WEB defended (CSP proven) |
| `javascript:` / `data:` / http links; oversized and odd input | A05 | DB defended |
| CSV formula injection | A05 | Fixed (fix 2), unit-tested |
| Negative, zero, huge or overflowing amounts | A06 | DB defended |
| Overspend, spend while frozen | A06 | DB defended |
| Pledge abuse: negative, other person's pledge, closing a campaign you do not own | A06 | DB defended |
| Flooding (posts, comments, messages) | A06 | DB defended (rate limits) |
| Money drift: 400 random operations; every wallet equals its history | A06 | DB defended |
| Delete someone else's account; skip terms as guest; block bypass | A07 | DB defended |
| Brute-force login, stolen or forged tokens, fake sign-ups | A07 | LIVE (CAPTCHA check) and MANUAL (Supabase settings) |
| Error leaks, crash on bad input | A10 | WEB: no crash on hostile URLs; DB: bad input refused with a code |

## 3. Cannot be tested from here

LIVE (run `scripts/live-attack.mjs`): real headers on Render, Supabase REST access as a stranger, private storage, CAPTCHA on sign-up. MANUAL: email limits, admin 2-step login, backups, Cloudflare secret saved in Supabase, Android deep links and app lock (phone), push tokens, Gemini edge-function prompt injection and key abuse (needs the deployed function), slow-request and huge-traffic attacks (DDoS is Render and Supabase's job; free plans have caps).

## 4. Accepted risks

- npm audit lists 29 warnings (6 high). All sit in build tools (`tar`, `postcss`, `image-size`) or in the router's link parser (`query-string`). None are in the code we ship to the phone for critical paths, none are critical, and the fix is an Expo major upgrade (SDK 54 to 58) that can break the app. Plan: upgrade Expo after the first review. CI fails on any critical.
- The CSP allows inline styles (`'unsafe-inline'` for style-src) because the UI library injects them. Scripts stay locked.
- The database stub in tests is not Supabase itself. Real Supabase behaviour (storage API normalising names, PostgREST) is checked by the LIVE script.
- Guests can read all profiles (needed for the app). Profiles hold no email or phone, but role, plan and the KYC-verified flag are readable by any signed-in person (the app shows badges from them).


## Where the security headers really live
- The live site's headers are set in the **Render dashboard** (Settings → Headers), not by `render.yaml`. Changing `render.yaml` alone changes nothing live.
- `render.yaml` is still the reference list: the website tests read the headers from it, and the live attack script checks the real site against the same list.
- After any header change: edit both places, then run `node scripts/live-attack.mjs https://dedro.onrender.com` (with the two Supabase settings) and look for DEFENDED on CSP, X-Frame-Options, HSTS and nosniff.
- Confirmed live on 2026-12-20: CSP, X-Frame-Options, HSTS, nosniff. **Not confirmed live:** Referrer-Policy, Permissions-Policy, Cross-Origin-Opener-Policy (they are in `render.yaml`; add them in the dashboard to get them live). Lower risk than the four above.
- If the service is ever re-created from the Blueprint, Render will then apply the file's headers.
