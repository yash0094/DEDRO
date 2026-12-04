# DEDRO security notes

## What protects users

- **Real accounts only.** Supabase email + password. No demo login, no offline fallback; the app refuses to start if it isn't configured.
- **The database enforces every rule**, not the app. All 21 tables have Row Level Security on. The app only holds the public anon key.
- **Admin and premium can't be self-granted.** A trigger blocks any app user from changing `role` or `is_premium`; only the dashboard or an existing admin can.
- **Companies start pending and unverified**, whatever the app sends. Only admins approve or verify. Only admins create *DEDRO Special* or *Trending* events.
- **Ownership checks**: users only change their own profile, posts, follows, bookings, investments and messages. Company owners only see investor interest, applicants and followers for *their* companies.
- **Notifications can't be forged**: only database triggers create them; clients cannot call the notify functions.
- **Uploads are validated twice**: in the app (type + size) and by the storage buckets (images ≤5 MB as JPG/PNG/WebP; PDFs ≤10 MB). Files must sit in the uploader's own folder. Resumes and pitch decks are in a **private** bucket: readable only by the uploader, the hiring company for that application, and admins.
- **Secrets stay on the server.** The Gemini key and the service-role key live only in Supabase secrets. Server functions check the user's login (AI Mode) or a shared cron secret (news).
- **No payments.** DEDRO never moves money, so it stores no card or bank details.

## Verified here

`scripts/verify-db.sh` applies the migration to a real Postgres 16 with a small Supabase stand-in and runs 26 checks (self-promotion, self-verification, cross-user reads, forged notifications, upload folders, chat before acceptance, input validation). All 26 pass.

`supabase/tests/security.test.sql` is the same idea in pgTAP form for `supabase test db` on the real Supabase stack.

## Known limits — fix before or soon after launch

1. **No in-app account deletion yet.** Google Play requires one. Interim: support email + manual deletion in the dashboard.
2. **No admin screen in the app.** Admin work is done with SQL in the dashboard (see DEPLOYMENT.md step 3).
3. **No content moderation or reporting.** Ads, comments and chat aren't scanned. Add a "Report" button and a moderation queue before large-scale use.
4. **Company figures are self-reported.** "Verified" means DEDRO checked identity, not revenue. The app says so on every company page.
5. **Hiring companies can edit any field of an application, not only its status.** Low risk; tighten with a column-level trigger if needed.
6. **Rate limiting** relies on Supabase defaults. AI Mode is capped at 20 questions per person per day (database-enforced).
7. **Not tested on a live Supabase project or a phone from this workspace**: the app's dependencies couldn't be installed here, so the full TypeScript check and device testing still need to run on your machine (`npm run typecheck`, `npx expo start`).
8. **Legal review** of Invest & Earn is required before public launch in India.

## Safety basics (added Dec 2026)
- `reports` and `blocks` tables with row-level security; admins are notified of every report.
- `delete_my_account()` erases the signed-in user's account and all owned rows.
  Known limit: uploaded files in Storage are not yet removed on deletion (planned: server function).
- `profiles.terms_accepted_at` records acceptance of the terms (screen planned with Explore Ideas).

## Explore Ideas (added Dec 2026)
- Posting needs accepted terms (checked in the database, not just the app), 20 ideas / 60 replies per hour per person, and 500-character limits.
- Like and reply counters are updated by triggers only; clients cannot edit them.
- Blocked authors are hidden from the blocker by row-level security.
- Known limit: Quick-start (anonymous) accounts can post. Once Google login ships, posting should require a real account.

## AI Mode: decision rights (one page)
- **Can do:** explain terms, how startup investing works, how to use DEDRO. General information only.
- **Cannot do:** take any action in the app (no posting, no payments, no data changes), give personal investment advice, or see other users' data. It only receives the user's question.
- **Limits:** 20 questions per user per day (server-enforced). Login required.
- **Escalates to:** Support & feedback screen / a qualified advisor. Answers carry a "not financial advice" note.
- **Review:** change this section whenever AI Mode gains a new ability (e.g. reading company data). Any action-taking ability needs explicit approval first.

## Attack checklist (the "14 hacks"), status 2026-12-04
| # | Attack | Status |
|---|---|---|
| 1 | Guess /admin | No admin UI exists yet; admin power is the `role` column, enforced by RLS + guard trigger. When the admin page is built, every query must still pass RLS. |
| 2 | Change an ID in the URL | RLS on every table; verified by local checks (cannot read/edit others' rows). |
| 3 | Secret key in the browser | Only the public publishable key ships. No service_role/Gemini key in app/ or git history (grepped). |
| 4 | Edit the price | No payments yet. Rule for Razorpay: price is read from the DB on the server, never sent by the client. |
| 5 | Order -1 items | CHECK constraints (amount > 0, capacity trigger). Add the same to every new money/quantity column. |
| 6 | Fake a payment | No payments yet. Rule: only a signature-verified Razorpay webhook may mark anything paid. |
| 7 | Redeem 100 times | UNIQUE constraints on likes/follows/applications; rate limits on ideas/replies; AI 20/day. Coupons (if added) need a unique redemption row. |
| 8 | Make yourself admin at sign-up | Role is not read from signup metadata; guard trigger blocks role/premium changes by non-admins. |
| 9 | Guess the login code | Supabase Auth rate limits + Cloudflare Turnstile CAPTCHA on sign-in/sign-up (live 2026-12-04). Password min length 8 enforced in the sign-up screen. |
| 10 | Prompt-inject the AI | AI has no tools and no data access; it can only return text. Worst case is a rude answer. Anonymous accounts cannot use it. |
| 11 | Script in a username | React renders text as text; no HTML sinks anywhere (grepped). usernames limited to [a-z0-9_.]. |
| 12 | Upload a non-photo | Buckets accept only jpeg/png/webp (5 MB) or PDF (10 MB), in the user's own folder. Type is declared by the client, so Dec 7 image re-encoding closes the rest. |
| 13 | .env in Git | .env ignored; none ever committed; no keys in history. |
| 14 | Query the DB directly | RLS on all tables, functions revoked from anon/public, guarded by local checks. |
