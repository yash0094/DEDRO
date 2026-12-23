# DEDRO master change list

## December 2026: v2 rewrite and the B/C list

| # | Change | Where |
|---|---|---|
| B1 | Phone location (city/area) | profile and onboarding |
| B2 | Android build: icon, adaptive icon and splash all use the new logo | `app/assets`, `app/app.json` |
| B3 | Privacy and Terms pages (DRAFT: have a lawyer review before real launch) | `app/app/privacy.tsx`, `terms.tsx` |
| B4 | Wallet freeze by admin (with reason, logged, user notified) and admin Wallets tab (list + entries) | schema PART 5b, `admin.tsx` |
| B5 | Event tickets with demo money (`price_rupees`, `book_event`, auto refund when host deletes a future event) | schema, `event/[id].tsx`, `event/new.tsx` |
| B6 | Fundraising pledges as demo-money escrow (`pledge_campaign`, `withdraw_pledge`, `close_campaign`) | schema, `campaign/[id].tsx`, `applications.tsx` |
| B7 | Work & Earn: pay a hired person from your wallet (`pay_applicant`, ₹100 to ₹1,00,000 each, ₹5,00,000 per person) | schema, `employer.tsx` |
| B8 | Guests are read-only on every table, enforced by the database (PART 6z) | schema |
| B9 | Admin storage warning (`admin_usage`, amber at 80% of 500 MB db / 1 GB files) | `admin.tsx` |
| B10 | Community owner and admin can remove posts | schema, `community/[id].tsx` |
| B11 | Support email: **unchanged on purpose** | |
| B12 | Docs: this folder | `docs/` |
| C1 | Button checklist | `docs/TEST_CHECKLIST.md` |
| C2 | 100-user test: logic test in the DB suite + real-server script | `supabase/tests/run.mjs`, `scripts/loadtest.mjs`, `docs/LOAD_TEST.md` |
| C3 | Attack tests: DB suite grew from 233 to 317 checks | `supabase/tests/run.mjs` |
| C4 | 5-minute demo | `docs/DEMO_SCRIPT.md` |

## 22 December 2026: readiness round

| What | Where |
|---|---|
| Admin: people, live content, activity log, emergency stop for demo money, pause accounts, plans as a gift | `0011_admin_and_safety.sql`, `AdminTools.tsx` |
| Forgot password, refund page, complaints page, "Try again" instead of a blank page, private error log | `app/reset-password.tsx`, `refunds.tsx`, `contact.tsx`, `src/lib/errors.ts` |
| Community moderators, membership end dates | `0011`, `community/[id].tsx`, `membership.tsx` |
| Bengaluru business data: review by an admin, archive for members. The EXPLORE page shows an "Archive" tile **only after** the first approval | `0012_business_intelligence.sql`, `AdminBusiness.tsx`, `archive.tsx`, `scripts/bi/` |
| Test batches that can be removed | `0013_test_batches.sql`, `scripts/testers/`, `supabase/test-data/T50.sql` |
| Notifications for comments, replies, reactions, followers, chats, cancelled events, closed rounds; photos go with the post; only approved companies raise | `0014_testing_fixes.sql` |
| Private copy for tests, one-paste update, backup and restore | `scripts/staging/`, `scripts/make-update-sql.mjs`, `scripts/backup.mjs` |

Not changed: logo, colours, theme, bottom tabs, names, prices.

## Money rules (all demo money, no real payments)
- One internal mover (`wallet_move`) locks both wallets in a fixed order, checks frozen, balance and receiver cap. Nobody can call it directly.
- Tickets are not refundable by the buyer; they are refunded automatically if the host deletes a future event (a host with no funds cannot delete).
- Pledges are held; released to the founder if the target is reached on close, otherwise refunded.
- Total money in the system is checked to be conserved in the tests.

## Known limits
- Pledge release fails if the founder's wallet is at its cap.
- No investor KYC gate on pledges yet.
- Real payments, paid services and a lawyer-checked policy are for after mid-January 2027.
- Live site, real phone, app lock, EAS build and the real-server load test were not verified from the build workspace.

## Review fixes (20 Dec 2026)
| Change | Where |
|---|---|
| Terms and Privacy must be accepted once (and again when `TERMS_VERSION` changes). Recorded in `profiles.terms_accepted_at/terms_version`, set only by `accept_terms()` | `app/accept-terms.tsx`, `_layout.tsx` gate, schema |
| "DEMO MONEY" label on ticket purchase, pledge, pay sheet and the first-week card | `DemoMoney` in `ui.tsx` |
| Deleting an account removes uploaded files first (Storage API), and the database removes file records as a safety net | `removeMyFiles` in `upload.ts`, `delete_my_account()` |
| Friendly messages for sign-in limits and no connection | `errorText` in `supabase.ts` |
| Every button ignores a second tap within 0.7 s | `Button` in `ui.tsx` |
| Error banners on five screens that had none (support, account, compose, reports, membership) | those screens |
| "Your first week" card on Home (new accounts, 14 days, can be hidden) | `WelcomeTour.tsx` |
| "Share receipt" for tickets, pledges and work payments | `ReceiptButton` in `kit.tsx` |
| DB tests 317 to 329 | `supabase/tests/run.mjs` |

Not built yet (need your decision or a new Android build): push notifications, resume upload, investor-KYC gate on pledges, admin wallet reset tool, tap-through automated tests.

## Admin wallet reset (20 Dec 2026)
- `admin_reset_wallet(user, reason)`: admin only, reason required, not on your own wallet, sets a demo wallet to ₹0 with a "reversal" line, logged in `admin_log`, person notified. Pledges that are held are not touched. Button "Reset to ₹0" in Admin › Wallets (needs a second tap to confirm). DB tests now 342.
- Decisions from the owner: push notifications at the Android build; investor KYC only when real money starts.

## Screen tests (20 Dec 2026)
- `app/e2e/`: 11 browser tests (Playwright) with a pretend backend: terms gate, first-week card, ticket confirm and double-tap, refused booking message, guest blocked, pledge amount and minimum, held-pledge view, admin wallet reset (reason + second tap), normal user kept out of admin.
- They check the screens (what is shown, what is sent). They do not check the real database; `supabase/tests` does that. Run: `cd app && npx playwright install chromium` once, then `npm run e2e`.
- The double-tap guard ignores taps within 0.7 s on the same button, so two-step confirms need a pause like a person would give them.

## 22 December 2026 — Environments and many companies (Phase 1 of the master architecture)
- **Three environments on one account**, each with exactly four tabs: MEMBER (CORE, CIRCLE, EXPLORE, CREDO), INVESTOR (INTEL, DEALS, CAPITAL, CREDO), FOUNDER (PULSE, VENTURE, EXECUTE, CREDO). Every account starts as Member; Investor and Founder are switched on from the mode button in the header (top right), with no sign-out. Each environment remembers the tab you were on.
- The wallet moved from its own tab to the header menu and the CAPITAL tab (the page is titled WALLET for members). Nothing was removed.
- **Many companies per founder.** A company switcher (PULSE, EXECUTE, Team), a consolidated PULSE view where every figure keeps its source company, VENTURE for the group structure (parent, subsidiary, branch, unit, sister, associated), archive and restore, Add business (create with a duplicate check, join an existing company, or accept an invitation).
- **Roles per company**: Owner, Director, Administrator, Finance manager, HR manager, Department head, Employee, External accountant, External consultant and Custom (choose view or change per area). Enforced by the database, so one company's team cannot read another company's records. Tools a role cannot use are greyed with the reason.
- **Team and access** screen with invitations, join requests, role changes, removal and an activity log nobody can edit.
- Honest limits: money is simulated; nothing is connected to banks or accounting tools (the Connect tab says so); HR, payroll records, workflows and the AI layer are later phases; the AI never approves payroll, makes payments or changes records.
- Database: `0009_multi_venture.sql` (run after 0008). The app still opens before it is run: companies fall back to "the ones you own".

## 22 December 2026 — Investor environment (Phase 2 of the master architecture)
- **INTEL**: portfolio value, gain and open rounds at a glance; price alerts that were hit (on the simulated prices); allocation; watchlist; recent research; rounds closing soon; news and calendar (marked as sample). **Technical analysis** page (candles, moving averages, RSI, MACD, Bollinger, support and resistance) and **Company intelligence** page (overview, results, price, funding rounds, your notes). **Research Centre** for notes, theses, reports and a journal.
- **DEALS**: discovery of open rounds with filters (text, industry, stage, city, budget, verified only) and sorting; add to pipeline with the company and round linked and starter checks. Pipeline has nine stages (Discovered, Screening, Under review, Due diligence, Negotiation, Decision, Closed, Rejected, Archived), a diligence checklist grouped by topic, deal notes, an uneditable history, a decision record and a memo download. **Calculators**: discounted cash flow, dilution across rounds, exit returns and break-even, comparable companies.
- **CAPITAL**: Overview (value now, money in, gain, yearly return, income, sale proceeds, allocation, performance), Holdings, Portfolios (with a target mix and the gap to it), Risk (concentration, biggest fall, monthly swing, a what-if on prices), Cash flow (dividends, interest, distributions, sale proceeds), Reports (CSV downloads), Wallet.
- **CREDO**: an investor identity card (category, bio, thesis, sectors, stages, regions, ticket range, experience, credentials). Credentials are written by the investor and marked as not checked by DEDRO.
- Database: `0010_investor_workspace.sql` (run after 0009). Until it is run the app still works: portfolios, cash flows, notes and the extra stages are switched off with a plain message, and deals are saved in the old form.
- Tests: 243 unit tests, 70 browser tests (18 new), `workspace.mjs` 92 database checks, all other database suites unchanged and passing.
- Honest limits: prices, news and the calendar are simulated or sample; there is no live market feed. Candles are drawn from daily closes. Gain is not split into realised and unrealised (the cost of the part sold is not tracked). Rupees only. Reports are CSV only (no PDF). Investment committee, deal room with NDA, custom deal stages and document storage are not built. Nothing here gives investment advice, and nothing moves real money.

## 22 December 2026: realistic test data
- Migration 0008 (`is_demo` on 22 tables, listed-company fields, `stock_prices`, `quarterly_results`, `demo_credits`, admin counts). Users cannot set or clear `is_demo`.
- `scripts/demo/`: generator, loader (bulk, one transaction, 80% size guard), wipe script, image generator, `fetch-real.py` for real prices/results.
- Admin shows a Demo data line; Businesses uses street-level distance; Privacy and Terms mention test data.
- Fix found by the attack suite: signed-out visitors could call `owns_highlight()`.

## 22 December 2026: Quantum Nexus reskin and new logo
- New mark (the supplied crystal interlocked-hexagon logo, cut out of the supplied image) for the app icon, adaptive icon, splash, favicon, header.
- Tagline "The Integrated World of Business" on the welcome page and sign-in (it was already on the opening screen).
- Colour tokens replaced in `app/src/theme.ts` with the Quantum Nexus palette; leftover hard-coded colours (splash, nav bar, charts, certificates, Android/web theme colours) mapped to it. Borders were already switched off app-wide; only functional ones (selected, focus, checkboxes) remain.
- No layout, text (apart from the tagline), feature, route or logic changes.

## 22 December 2026 — Action vocabulary and icons
- Six action words: APPRECIATE, DISCUSS, CIRCULATE, BOOKMARK, AMPLIFY (and REACH reserved for true reach). Post cards and Motion now use outline icons (heart, message-circle, send, bookmark, repeat, eye) with screen-reader labels and web hover tooltips. Silver when off, cyan when on.
- Same actions, same handlers, same layout; no database or API changes.
- The view count is total views (shown to the post owner), so it is shown with the eye icon and labelled "Views", not "Reach".
- Analytics page wording: Appreciations, Discussions, Bookmarks.

## 22 December 2026: launch readiness (branch `readiness`, not live)
- **Database update 0015**: funding rounds are written, sent in, read by an admin (six points) and only then public; what people read cannot change afterwards. Interest without money. Membership engine: three kinds, monthly and yearly, renew by itself, cancel to the last day, 7 extra days after a failed renewal, numbered ₹0 receipts. One table (`entitlements`) says what each plan allows, and the database enforces it. Maintenance switch. Moderator role. Numbers for the admin. A refused company gets a reason and can be sent in again. Education on profiles. An index for every link between tables. Visitors who are not signed in see only a company's shop window. An admin can change a plan only through the function that logs it.
- **App**: owner tools > Fundraising (form, papers, answer, send again), round page (who is behind it, not a recommendation, "I want to know more"), Membership page, Admin tabs Rounds, Plans and Numbers, moderation page for helpers, maintenance banner, Report on people, companies, listings and comments, list of blocked people, companies you follow and recently viewed in Saved.
- **Bugs fixed**: "Close" on the company's funding tab always failed; chats longer than 300 messages hid the newest ones; companies after the 300th, roles after the 200th, notifications after the 150th and posts after the 60th could not be reached; a slow old search answer could replace a newer one; a chat asked for the whole conversation every 5 seconds; on the website screen readers were not told what is ticked, chosen or open; a refused company had no reason and no way forward; the page restarted when the "paused" banner appeared.
- Terms version 2026-12c (funding rounds, membership, moderators): everybody agrees once more.
- The 50 test people are now 20 members, 15 investors, 15 founders, with rounds in every state (draft, sent, being read, question asked, refused, approved) and memberships in every state (active, renewing, cancelled, going down, failed renewal, ended, gift).

## 22 December 2026: ecosystem Phase 1, Talk (branch `ecosystem`, not live)

| What | Where |
|---|---|
| Group chats: start one with your connections, names on messages, owner and admins, add and remove people, only-admins-post, mute, leave (the owner hands over) | `0017_exchange.sql`, `app/messages/new-group.tsx`, `app/messages/group/[id].tsx` |
| In every chat: reply to a message, six reactions, files and photos (15 MB), voice messages (1 minute) and video messages (30 seconds) recorded in the browser, delete your own message, report a message | `src/components/ChatParts.tsx`, `src/lib/chat.ts`, `app/messages/[id].tsx` |
| Polls in group chats (2 to 10 answers, one or several, optional closing time) | `0016`, group chat screen |
| Search your messages (one-to-one and groups) | `search_my_messages`, Messages screen |
| Reported chat messages: the words are copied into the report; admins can remove the message | `0016`, `admin.tsx` |
| Private communities (people ask, the owner or a moderator lets them in), topics, company channels where only the company's team starts discussions | `0016`, `communities.tsx`, `community/[id].tsx`, `company/[id].tsx` |
| Microphone and camera allowed for DEDRO's own pages only | `render.yaml` |
| Guard for protected files, baseline of 6,197 labels, browser tests for all of the above | `scripts/preserve-check.mjs`, `e2e-staging/baseline.spec.ts`, `e2e-staging/exchange.spec.ts` |

## 22 December 2026, evening: the five pre-launch items (branch `prelaunch`, not live)

| Admins need the second sign-in step (an authenticator app) for every admin power; set up, backup app, wrong-code lock, Activity log, security e-mail; staging sign-in server answers like Supabase | `0016_prelaunch.sql`, `SecondStep.tsx`, `admin.tsx`, `security.tsx`, `auth.tsx`, `scripts/staging/gateway.mjs`, `totp.mjs` |
| Complaints page: categories, reference numbers, dates, status, history, add information, escalate; admin answers and team notes; grievance officer's details as settings (none invented) | `0016`, `app/complaints.tsx`, `AdminCare.tsx`, `Grievance.tsx`, `contact.tsx` |
| E-mail: outbox with choices, no duplicates, retries, delivery log, membership reminder; sender function (not active until set up), layout, Supabase sign-in templates, staging sandbox | `0016`, `supabase/functions/send-email`, `_shared/email.ts`, `supabase/email-templates/`, `scripts/email/sandbox.mjs`, `EmailChoices.tsx` |
| Status: checks from the browser, the database and GitHub, 14-day history, incidents, admin Status tab, service status on Contact | `0016`, `AdminCare.tsx`, `Grievance.tsx`, `.github/workflows/status.yml` |
| Smaller first download: screens load when opened (web only) | `app.json` (one build setting, recorded in `APPROVED_CHANGES.md`) |

## 22 December 2026, late afternoon: premium experience layer (branch `experience`, not live)

| What | Where |
|---|---|
| Opening: about 2.4 s instead of about 4.2 s, a light passes through the crystal mark once | `AnimatedSplash.tsx` |
| Follows the system's "reduce motion" until the person chooses in Appearance | `prefs.ts`, `motion.ts` |
| Website: presses and hovers ease in, a soft cyan light on primary buttons, "/" opens Search | `webPolish.ts`, `ui.tsx` (one marker) |
| Charts settle in when numbers change; AI answers labelled "AI suggestion · not checked by DEDRO", breathing dots while writing | `LineChart.tsx`, `app/ai.tsx` |
| Resting screenshots unchanged (at most 0.07% of pixels, within normal noise) | `EXPERIENCE_REPORT.md` |

## 23 December 2026: Google sign-in in the phone app
- The phone app opens Google in a secure browser tab and comes back to `dedro://auth-callback` (new page `app/app/auth-callback.tsx`, helpers `googleNative.ts` and `oauthLink.ts`, package `expo-web-browser`). Before, the button stopped with an error on phones because it asked for a website address. The website's Google sign-in is unchanged.
- Needs once, in Supabase > Authentication > URL Configuration > Redirect URLs: `dedro://**`.
- Phone app bot check: it stayed on "Verifying..." because the check ran on a page made inside the app. Cloudflare asks for a real web page, so the app now opens the website's small page `app/public/human-check.html` (with `human-check.js`) in its WebView, with cookies allowed for it, and offers "start it again" after 20 seconds. The website's own check is unchanged.
- Phone app sign-in: the "Continue with Google" button is switched on, and the note "Google sign-in works on the website. In the app, use email." is removed because it is no longer true.

## 24 December 2026: phone app gets the mode colours and the switch animation
- Mode colours (Member Arctic Cyan, Investor Stellar Blue, Founder Quantum Violet) now also apply in the phone app: `app/src/lib/modeColours.ts` switches the same colour entries when the mode changes (the website keeps its CSS variables).
- The cinematic change of mode (the DEDRO mark and name in the mode's light, 3 seconds, tap to skip, still picture with reduce motion) now also plays in the phone app: new `app/src/components/ModeCinema.tsx`, shown from `AnimatedSplash.tsx`. No protected file changed.
- Not yet in the phone app: the notification badge in the top bar and one link style keep the Member cyan, because they sit in protected files (`Header.tsx`, `ui.tsx`); a chosen per-mode theme from Appearance is website-only.
