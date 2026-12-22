# Changing the database without erasing it

Until now every database change meant running the whole `schema.sql`, which **erases everything**. Fine before launch. Not fine once real people have accounts.

From now on the database is a list of numbered steps in `supabase/migrations/`:

| File | What it does |
|---|---|
| `0001_baseline.sql` | Everything DEDRO has today |
| `0002_job_application_resume.sql` | Resume upload for job applications (adds a column, a cleanup list and rules) |
| `0003_screen_time_sharing.sql` | Opt-in screen time sharing for the admin (two tables, three functions) |
| `0004_compliance_basics.sql` | 18+ confirmation, Download my data, data cleanup function |
| `0005_investor_count_visibility.sql` | Investors profile number: hidden unless the owner switches it on (off by default) |
| `0006_feed_pulse_motion.sql` | Feed: formats, Motion videos (bucket `motion-media`, 40 MB), polls, replies, reports hold a post, views, creator stats. Run after 0005 |
| `0007_vault_circle_core_credo.sql` | VAULT SIP plans (`sip_plans`, `investments.sip_id`), CREDO Highlights (`highlights`, `highlight_items`), exact profile counts (`profile_counts`). Run after 0006 |
| `0009_multi_venture.sql` | Environments and companies: `profiles.modes` (Member always on; Investor and Founder switched on by `activate_mode`), investor category, company group fields (legal name, country, address, registration number, parent and relation, archive), `company_members` (roles Owner, Director, Administrator, Finance, HR, Department head, Employee, External accountant, External consultant, Custom), `company_can(company, area, level)`, a company activity log (`company_audit`, nobody can edit it), pins and recents, duplicate-name and group-structure guards, and functions to invite, request, approve, change and remove people, plus `venture_summary` for PULSE. Seven founder tables (customers, ledger, invoices, projects, tasks, cap table, legal, investor updates) now follow the role instead of owner-only. Run after 0008 |
| `0010_investor_workspace.sql` | Investor workspace: `portfolios` (name, kind, target mix) and `investments.portfolio_id`; `investment_flows` (contribution, dividend, interest, distribution, proceeds); `research_notes` (note, thesis, report, journal); deal pipeline widened (screening, decision, archived; company and round links; decision record and date); `deal_checks.category`; `deal_notes`; `deal_events` (written by a trigger, nobody can edit it); investor identity fields (`bio`, `experience`, `credentials`). Owner-only on every table, guests read-only. Run after 0009 |
| `0008_demo_data_support.sql` | Test-data support: `is_demo` flag on 22 tables (users cannot change it), company `ticker/listed/lat/lng`, `stock_prices`, `quarterly_results`, `demo_credits`, admin usage counts; closes `owns_highlight()` to signed-out visitors. Run after 0007 |
| `0011_...sql` and later | One file per later change. Each keeps all data |

`supabase/schema.sql` is now *generated* from those files. It is only for a brand-new empty project. Never edit it by hand.

## One-time step for your live database
Your live Supabase was set up before migrations existed. Tell it so, once:
1. Supabase → SQL Editor → New query → paste all of `supabase/adopt-baseline.sql` → Run.
2. It shows one row: `0001 baseline`. It changed no data and is safe to run twice.
3. Then run `supabase/migrations/0002_job_application_resume.sql` the same way (resume upload), then `0003_screen_time_sharing.sql`, then `0004_compliance_basics.sql`, then `0005_investor_count_visibility.sql`, then `0006_feed_pulse_motion.sql`, then `0007_vault_circle_core_credo.sql`, then `0008_demo_data_support.sql`, then `0009_multi_venture.sql`, then `0010_investor_workspace.sql`. Each shows no rows; that is normal. Run each only once, in order.

## The short way (22 December 2026)
One file brings any version from 0006 to today's: `node scripts/make-update-sql.mjs 0007 > update.sql`, paste it, press Run. It looks which steps are already there and does only the missing ones. If something fails, that step is undone and named.

| Step | What it adds |
|---|---|
| 0011 | Admin tools, pausing accounts, moderators, membership dates, error log, clean-up, written permissions for every table |
| 0012 | Bengaluru business data |
| 0013 | Test batches and the safe remove command |
| 0014 | Fixes from the test with 50 accounts |
| 0015 | Launch readiness: reviewed funding rounds, memberships with limits, moderators, maintenance, numbers, complete lists, reasons for refused companies, an index for every link |
| 0016 | Before launch: admins need the second sign-in step (an authenticator app) for every admin power; complaints with reference numbers, status, escalation and the grievance officer's details; e-mail outbox with choices, no duplicates, retries and a delivery log; status checks, history and incidents. Adds only; nothing is removed. Branch `prelaunch` |
| 0017 | Talk (ecosystem Phase 1, first written as 0016): group chats, replies, reactions, polls, files and voice/video messages in chats, searching your messages, reporting a chat message, private communities with join requests, topics, company channels. Adds only; nothing is removed. Branch `ecosystem` |

## Every time you want a database change (this is what I do for you)
1. `bash scripts/new-migration.sh add_resume_column` creates `supabase/migrations/0002_add_resume_column.sql` with the safety guard in it.
2. Write the change inside it (add a column, add a function, add a rule). Never delete a table that holds people's data.
3. `bash scripts/build-schema.sh` rebuilds `schema.sql`. All tests run on the rebuilt file.
4. Push. CI checks that `schema.sql` matches the migrations, that the migration keeps data, and that the money test still passes.
5. To change the live database: paste **only the new migration file** into the SQL Editor → Run. Nothing is erased.

## Safety built into every migration
- **Runs once:** a second run stops with "already applied. Nothing was changed."
- **Runs in order:** 0003 refuses to run if 0002 has not run.
- **Done only if it finished:** the last line of the file records the version. A migration that hits an error never reaches that line, so it is not marked done. Tested on Postgres here. If an error appears in the SQL Editor, copy it to me and do not run the file again until I have checked what was applied.
- **Hidden from the app:** the log table can't be read or written by the website or phone app, only from the SQL Editor.

## Rules for me (and for anyone who edits this)
- Never edit a migration after it has run on the live database. Add a new one.
- One purpose per migration, small, with a clear name.
- Test the change on a copy first (the tests do this on every push).

## What is still not covered
- Rolling back: there are no "undo" files. To undo a change, write a new migration that reverses it.
- Supabase backups: switch on and test backups in the Supabase dashboard before real users arrive (paid plan feature on some tiers; check yours).
