# DEDRO project index

| Path | What is in it |
|---|---|
| `app/app/` | One file per screen (77 files incl. layouts and detail screens) |
| `app/src/components/` | Shared pieces (`ui.tsx`, `kit.tsx`, Wallet, FounderDash, MeetupsSection) |
| `app/src/lib/` | Logic: Supabase client and error codes, wallet kinds, finance maths, auth |
| `supabase/schema.sql` | The whole database in one file. Resets everything when run |
| `supabase/seed-ideas.sql` | Starter ideas and communities |
| `supabase/functions/` | Edge Functions `ai-assistant`, `ai-poster` |
| `supabase/tests/run.mjs` | 342 database attack and logic tests (PGlite) |
| `app/e2e/` | Screen tests with a pretend backend (`npm run e2e`) |
| `scripts/scan-secrets.sh` | Looks for leaked keys before a commit |
| `scripts/make-setup-sql.sh` | Builds the one-paste setup SQL with your admin email |
| `scripts/loadtest.mjs` | Read load test against the real Supabase |
| `docs/` | CHANGES, BUILD_PLAN, TEST_CHECKLIST, LOAD_TEST, DEMO_SCRIPT |
| `README.md`, `SECURITY.md` | Overview and security notes |

## Everyday commands
```bash
cd app && npx tsc --noEmit -p . && npm test        # types + unit tests
cd supabase/tests && node run.mjs                  # database tests
cd app && npx playwright install chromium && npm run e2e   # screen tests (first run installs the browser)
ADMIN_EMAIL=you@example.com bash scripts/make-setup-sql.sh > dedro-setup.sql   # paste into Supabase SQL editor
cd app && eas build -p android --profile preview   # Android build (last, by you)
```
