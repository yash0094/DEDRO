# DEDRO v2

Company discovery, finance and network app. Rewritten from scratch in December 2026.

- **Web:** https://dedro.onrender.com (Render static site, deploys on every push to `main`)
- **Android:** Expo / EAS (`com.dedro.app`)
- **Backend:** Supabase (Postgres + row-level security, Auth, Storage, Edge Functions)

Everything to do with money is simulated. No real payments are taken or sent.

## Folders

| Folder | What it is |
|---|---|
| `app/` | The Expo app (Expo Router, TypeScript). Same code for web and Android. |
| `app/app/` | One file per screen (77 files incl. layouts). |
| `app/src/lib/` | Logic: auth, Supabase client, market simulation, finance maths, navigation. Has unit tests. |
| `app/src/components/` | Shared UI (design system in `ui.tsx`). |
| `supabase/migrations/` | The database as numbered steps: tables, security rules, wallet functions, storage rules. Future changes are new files here. |
| `supabase/schema.sql` | Generated from the migrations: the "start from nothing" file. Never edit by hand. |
| `supabase/tests/run.mjs` | 342 attack and logic tests that run the real schema in PGlite. |
| `supabase/tests/attacks.mjs` | 43 named attacks (OWASP Top 10 2025) on a throw-away copy of the database. |
| `app/e2e/security.spec.ts` | 7 website attacks (scripts in text, clickjacking, headers, leaked keys). |
| `scripts/live-attack.mjs` | Read-only attacks on your own live site and Supabase (run on your computer). |
| `.github/workflows/ci.yml` | Runs every check on each push; `dependabot.yml` opens security-update pull requests. |
| `supabase/functions/` | `ai-assistant` and `ai-poster` (Gemini, key kept on the server). |

## Setup (one time)

1. **Database.** Supabase → SQL Editor → paste all of `supabase/schema.sql` → Run. (New project only: it erases everything. For a database that already has people in it, see `docs/MIGRATIONS.md`.)
   ⚠️ It **resets** the database: every old table and its data is deleted.
2. **Make yourself admin.** Sign in to the app once, then run in the SQL Editor:
   `update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'YOUR_EMAIL');`
3. **Auth settings.** Supabase → Authentication → enable Email, Google and *Anonymous sign-ins* (for guests). Turnstile (bot check) stays on.
4. **Edge Functions secrets** (Supabase dashboard, never in git): `GEMINI_API_KEY`, and `POSTER_ENABLED=true` if you want AI posters.

4. **Starter content (optional).** Run `supabase/seed-ideas.sql` in the SQL Editor to add discussion ideas and two communities.

## Checks

```bash
cd app && npx tsc --noEmit -p . && npm test          # types + 35 unit tests
cd supabase/tests && npm ci && node run.mjs && node attacks.mjs   # 342 database tests + 43 attacks
bash scripts/scan-secrets.sh                          # no secrets in git
```

## Android build

```bash
git pull --no-rebase --no-edit
cd app && eas build -p android --profile preview
```

## Security rules (do not break)

- Only the anon / publishable key is ever in the app. Never the service_role key, DB password, Gemini key or Turnstile secret.
- Every table has row-level security. Wallet balances change only through database functions (`wallet_add`, `wallet_send`, `wallet_withdraw`) with limits.
- New companies start as *pending* and only an admin can approve or verify them.
- Messages only between connected people. Notifications are written only by the database.

## Screen tests
`cd app && npx playwright install chromium && npm run e2e` runs 11 browser tests against a pretend backend (tap-through checks of terms, tickets, pledges, admin reset). Database logic is tested separately in `supabase/tests`.

## More docs
See `docs/INDEX.md` (map), `docs/CHANGES.md` (what changed), `docs/TEST_CHECKLIST.md`, `docs/LOAD_TEST.md`, `docs/DEMO_SCRIPT.md`. Setup SQL: `ADMIN_EMAIL=you@example.com bash scripts/make-setup-sql.sh`.
