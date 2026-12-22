# Load test: 100 people at once

## What was run and what it proves

| Test | Where | Result | What it proves | What it does NOT prove |
|---|---|---|---|---|
| 100 people race for the last 10 seats of a paid event | `supabase/tests/run.mjs` (PGlite) | Exactly 10 seats sold, 90 told "full", host got exactly 10 tickets of money, no overbooking, money conserved | The booking and money logic is correct under a rush | Real server speed. PGlite runs one query at a time, so this checks correctness, not throughput |
| 100 people reading the app at once | `scripts/loadtest.mjs` against your real Supabase | Run on 20 December, see below. It needs your Supabase address and the public key, and this workspace cannot reach Supabase | (When you run it) how fast the real database answers 100 people | Writes (booking, posting). These are covered by the logic test above |

## Update, 22 December 2026

| Test | Where | Result |
|---|---|---|
| 100 people reading, 2,500 reads | **Live** Supabase, 20 December | 0 errors, 95 of 100 reads under 0.34 s |
| 100 people signing in, reading, booking the same show, paying, commenting, posting, pledging: 4,020 calls | Private copy, 2 processors, full demo data | 0 errors, 256 calls a second, 30 of 30 seats sold and not one more, every wallet right |

The second test proves correct numbers under pressure, not the speed of the live site. Run it again: `PEOPLE=100 node scripts/staging/load.mjs`.

## How to run the real one (2 minutes)

1. Supabase › Authentication: *Anonymous sign-ins* must be on (it already is for guests).
2. In a terminal:
   ```bash
   cd app
   SUPABASE_URL=https://zjcppkxbucjyitfaeeil.supabase.co SUPABASE_ANON_KEY=<the public anon key> node ../scripts/loadtest.mjs 100 5
   ```
   (100 people, 5 rounds each, 5 screens per round = 2,500 requests.) Only the **public** anon key is used. Never use the service_role key.
3. Read the table it prints. Pass = under 1% errors and p95 under 1.5 seconds.
4. Clean up the guest it created (the script prints the SQL).

## Reading the numbers

- **p50** is the typical wait. **p95** means 95 of 100 requests were faster than this. **p99** is the slow tail.
- On the Supabase free plan expect roughly 100 to 300 ms per read from India when quiet. If p95 goes above 1.5 s, the database is the limit: add indexes, cut the page size, or move to a paid plan.
- Free plan limits that matter: 500 MB database, 1 GB files, limited database connections. Admin › the banner warns at 80% full.

## Record your result here

| Date | People | Requests | req/s | p50 ms | p95 ms | Errors | Verdict |
|---|---|---|---|---|---|---|---|
| | | | | | | | |


## If the guest sign-in is blocked by the Cloudflare check (it should be)
Use a real login instead. In the live site, signed in: press F12, open Console, run:

    JSON.parse(localStorage.getItem('sb-zjcppkxbucjyitfaeeil-auth-token')).access_token

Copy the long text it prints, then in PowerShell (same window as the other settings):

    $env:ACCESS_TOKEN="paste-it-here"
    node ../scripts/loadtest.mjs 100 5

The token works for about an hour and acts like a password for that account: never paste it in chat or git.

## Result: 2026-12-20 (live project, run from the owner's laptop in India)
100 virtual people x 5 rounds x 5 screens = 2,500 reads in 6.7 s (371 req/s). Reads only; nothing created or changed.

| screen | p50 ms | p95 ms | p99 ms | ok |
|---|---|---|---|---|
| feed | 253 | 1104 | 1155 | 500 |
| events | 213 | 281 | 340 | 500 |
| companies | 192 | 251 | 279 | 500 |
| ideas | 213 | 300 | 339 | 500 |
| jobs | 231 | 326 | 342 | 500 |

Errors 0 of 2500. Overall p95 341 ms. PASS (target: under 1% errors, p95 under 1.5 s).

What it means: 100 people reading at once is fine. The feed is the slowest screen (the most joined data: author, company, reactions, comments), so it is the first place to look if the app ever feels slow with many more people.
Not covered: writes (posting, booking, money), sign-up, and the Supabase free-plan limits at much larger crowds. The test used one logged-in account shared by all virtual people, from one laptop and one network, so it is a good first check and not a guarantee for thousands of users.
