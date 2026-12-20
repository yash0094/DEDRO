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
