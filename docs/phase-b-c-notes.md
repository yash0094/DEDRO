# Phase B + C: what was built and what to run

## Run in Supabase SQL editor (in this order; each is safe to run twice)
1. `supabase/migrations/20261213000000_demo_money_features.sql`   ← NEW (tickets, fundraising, work pay, admin tools, guest block)
1b. `supabase/migrations/20261213010000_social_links.sql`   ← NEW (social links on profiles)
2. (already done) demo_wallet and seed_demo
3. `supabase/tests/attack_tests.sql` (read the top comment; replace the two user ids; every line must say PASS)

## Design in one paragraph
All new money flows use ONE escrow mechanism: money leaves the payer's wallet into a "hold", then is either RELEASED to the payee or REFUNDED to the payer. The ledger stays append-only. Locks are always taken in the same order so two payments cannot deadlock. A frozen or non-KYC wallet cannot pay or receive. Nothing can be settled twice.

## Rules (demo = real wallet rules)
- Tickets: max ₹10,000; held until the event starts; host collects after start; cancel and refund only before start; paid events cannot be booked without paying (database blocks direct booking).
- Fundraising: target ₹1,000 to ₹50,000, 1 to 60 days, max 3 open campaigns per person, backer ₹100 to ₹10,000 (one pledge each), all-or-nothing, backers can withdraw until payout begins.
- Work pay: only for a Hired person; ₹100 to ₹10,000; company releases; worker can return it, or claim it after 14 days.
- Guests: restrictive database rule blocks inserts and updates on the main tables even if a screen forgets the check.

## Legal and safety flags (need a lawyer / CA before REAL money)
- Real fundraising for equity or returns is regulated (SEBI/RBI). The demo is donation-style only. Do not turn on real money without legal sign-off.
- Real wallet needs a licensed partner (RBI PPI). Escrow of ticket, work and pledge money needs the partner's nomination/escrow structure.
- Account deletion today removes ledger rows. A real wallet must refuse deletion while money is held and keep records for the legal period.
- Privacy policy and Terms are drafts written for the demo. A lawyer must review before launch. Contact email is a placeholder (see below).

## Still needs YOU
- B11: tell me the support email to show in the app and policies (edit `app/src/lib/legal.ts`; I can do it when you send it). Do NOT use a personal inbox if you prefer privacy.
- Run the SQL above; run `./scripts/scan-secrets.sh` (already passes here).
- Load test (needs 3 to 5 test accounts): see the top of `scripts/load-test.mjs`.
- Work through `docs/test-checklist.md` on the phone.

## Not checked by Claude (no database or phone here)
All SQL in this phase, every new screen's look and behaviour, the location prompt, the Android build.
