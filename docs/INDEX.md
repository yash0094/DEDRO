# DEDRO project index

| Path | What is in it |
|---|---|
| `app/app/` | One file per screen (98 files incl. layouts and detail screens) |
| `app/src/components/` | Shared pieces (`ui.tsx`, `kit.tsx`, Wallet, FounderDash, MeetupsSection) |
| `app/src/lib/` | Logic: Supabase client and error codes, wallet kinds, finance maths, auth |
| `supabase/migrations/` | The database, as numbered steps (0001 baseline, then one file per change). Each keeps data and refuses a second run |
| `supabase/schema.sql` | GENERATED "start from nothing" file (reset + all migrations). Resets everything when run. Never edit it |
| `supabase/adopt-baseline.sql` | One-time: tell an older database it is already at 0001 |
| `supabase/seed-ideas.sql` | Starter ideas and communities |
| `supabase/functions/` | Edge Functions `ai-assistant`, `ai-poster` |
| `supabase/tests/run.mjs` | 342 database attack and logic tests (PGlite) |
| `supabase/tests/money.mjs` | Random money test: 5 seeds x 400 actions, three money rules checked after every action |
| **`docs/MASTER_CHECKLIST.md`** | **The one list that decides: what is done, open, blocked, not tested** |
| **`docs/LAUNCH_READINESS_REPORT.md`** | **Audit, tests, security, performance, missing features and scorecard (22 December)** |
| **`docs/EXPERIENCE_REPORT.md`** | **Premium experience layer: what was added, what was kept, tests (22 December, late afternoon)** |
| **`docs/PRELAUNCH_REPORT.md`** | **The final report (A to N) after the five pre-launch items (22 December, evening)** |
| `docs/OPERATIONS.md` section 10 | Your steps for the second sign-in step, e-mail, complaints and status |
| `supabase/tests/prelaunch.mjs` | 86 checks of update 0016 (second step, complaints, e-mails, status) |
| `supabase/functions/send-email/`, `supabase/functions/_shared/email.ts`, `supabase/email-templates/` | E-mail sender (not active until set up), the e-mail layout, Supabase sign-in e-mail templates |
| `scripts/email/sandbox.mjs` | Staging e-mail sandbox: writes the e-mails that are due as files |
| `.github/workflows/status.yml` | Outside status check every 30 minutes, with GitHub alert e-mails |
| `docs/APPROVED_CHANGES.md` | Changes to protected files and the founder's approvals |
| **`docs/ECOSYSTEM_PLAN.md`** | **Ecosystem expansion: audit, preservation register, divisions, placement map, phases (approved 22 December)** |
| `docs/PHASE1_TALK_REPORT.md` | Phase 1 (Talk): what is new, what was kept, tests, what is not done |
| `supabase/tests/exchange.mjs` | 109 checks of the chat and community rules (update 0017) |
| `docs/ACCESS_MATRIX.md` | Who may do what, from real attempts (`scripts/staging/access.mjs`) |
| `docs/TEST_REPORT.md` | What was tested, with real numbers, including the 50 test accounts |
| `docs/OPERATIONS.md` | Running DEDRO: support, admin, backup, going back, emergency, first 72 hours |
| `docs/LEGAL_LAUNCH_CHECKLIST.md`, `docs/MUMBAI_MIGRATION.md`, `docs/LICENCES.md`, `docs/AUDIT.md` | Company and law, move to India, licences, audit |
| `scripts/testers/` | The 50 made-up people: who they are, what they do, how they are loaded and removed |
| `scripts/bi/`, `DEDRO_BENGALURU_BUSINESS_INTELLIGENCE/` | Business data with sources, and its tools |
| `scripts/staging/` | The private copy for tests, 100-people test |
| `supabase/tests/business.mjs`, `testing.mjs`, `admin.mjs`, `update.mjs`, `launch.mjs` | 33, 27, 93, 16 and 129 checks |
| `app/e2e-staging/launch.spec.ts` | 17 journeys through reviews, memberships, maintenance, moderators, long lists and sessions |
| `scripts/staging/scale.sql`, `scale.mjs` | Fills the private copy with 1,000 to 100,000 members and times the screens |
| `docs/BREACH_PLAN.md` | What to do if personal data leaks (72-hour report) |
| `docs/DATA_RETENTION.md` | How long each kind of data is kept, and how to run the cleanup |
| `supabase/tests/compliance.mjs` | 22 checks: 18+, download my data, cleanup |
| `supabase/tests/investors.mjs` | 19 checks: Investors count is private unless the owner switches it on |
| `supabase/tests/screentime.mjs` | 34 screen time checks: opt-in only, admin only, switching off deletes |
| `supabase/tests/resume.mjs` | 32 resume checks: private, open applications only, queued for deletion |
| `supabase/tests/migrations.mjs` | Migration tests: keeps data, refuses double run and wrong order |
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

- Investor environment (INTEL, DEALS, CAPITAL, CREDO identity): `supabase/migrations/0010_investor_workspace.sql`, tests `supabase/tests/workspace.mjs`, app `app/src/lib/{analysis,dealmath,dealstages,discovery,fundamentals,invest,investorIdentity,missing,notes,pipeline,ready}.ts`, `app/src/components/{CandleChart,InvestorCapital,InvestorCard}.tsx`, screens `app/app/(tabs)/{intel,dealflow,portfolio}.tsx`, `app/app/{analysis,research,deals,deal-tools,investor-profile}.tsx`, `app/app/company-intel/[id].tsx`, browser tests `app/e2e/investor.spec.ts`.
- Three environments, four tabs each (MEMBER: CORE, CIRCLE, EXPLORE, CREDO; INVESTOR: INTEL, DEALS, CAPITAL, CREDO; FOUNDER: PULSE, VENTURE, EXECUTE, CREDO) and many companies per founder with roles: `supabase/migrations/0009_multi_venture.sql`, tests `supabase/tests/venture.mjs`, app `app/src/lib/{tabs,mode,venture,ventureCore}.ts`, `app/src/components/{ModeSheet,CompanySwitcher,Hub,ReadOnly}.tsx`, screens `app/app/(tabs)/{pulse,venture,execute,intel,dealflow,explore}.tsx`, `app/app/{add-business,team}.tsx`.
- VAULT, CIRCLE, CORE, CREDO (the older four destinations; the wallet page is now WALLET in the header menu): `supabase/migrations/0007_vault_circle_core_credo.sql`, tests `supabase/tests/vault.mjs`, app `app/app/(tabs)/{portfolio,circle,index,profile}.tsx`, `app/src/lib/{vault,core,credo}.ts`.
- Feed and Motion: `supabase/migrations/0006_feed_pulse_motion.sql`, tests `supabase/tests/feed.mjs`, app `app/app/motion.tsx`, `app/src/lib/feed.ts`.
- Test data (fake members/companies + real listed prices, one-step wipe): `scripts/demo/` (README inside), migration `supabase/migrations/0008_demo_data_support.sql`, tests `supabase/tests/demo.mjs` (run on seeded data with `DEMO_SEED=0.05 node attacks.mjs`).
