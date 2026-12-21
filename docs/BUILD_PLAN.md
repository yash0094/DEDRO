# Build plan

## Done
- [x] v2 rewrite on Supabase + Render
- [x] Three kinds of user (User / Investor / Founder) with KYC role
- [x] Community feed home, five-tab bar, More menu
- [x] App lock (fingerprint / phone PIN)
- [x] Phone location
- [x] Privacy and Terms (draft)
- [x] Wallet freeze + admin Wallets view
- [x] Event tickets (demo money)
- [x] Funding pledges as escrow (demo money)
- [x] Work & Earn payments (demo money)
- [x] Guests read-only in the database
- [x] Admin storage warning
- [x] Community owner can remove posts
- [x] Docs, checklist, demo script, load-test script
- [x] Terms gate, demo-money labels, file cleanup on delete, first-week card, receipts
- [x] Admin wallet reset
- [x] Screen and website-attack tests (18 Playwright tests, `npm run e2e`)
- [x] 342 database tests, 43 named attacks, 45 unit tests, types clean
- [x] Resume upload for job applications (rule B: deleted when the application closes), 32 database checks
- [x] App lock timing (every time or after 30 s) and opt-in screen time sharing with an admin view, 34 database checks
- [x] Compliance basics: 18+ step, Download my data, new Privacy draft, cleanup, breach plan (22 database checks)
- [x] Migrations (numbered steps keep data), random money test (5 seeds x 400 actions), 23 migration checks
- [x] CI on every push, Dependabot, Content-Security-Policy, live attack script (see docs/SECURITY_REPORT.md)

## You do next
- [ ] Run the new setup SQL in Supabase (schema changed), then sign in again
- [ ] Walk through `docs/TEST_CHECKLIST.md` on your phone
- [ ] Run `scripts/loadtest.mjs` and write the result in `docs/LOAD_TEST.md`
- [ ] Android build (last): `git pull --no-rebase --no-edit`, then `cd app && eas build -p android --profile preview`

## Later (after mid-January 2027)
- [ ] Lawyer-checked Privacy and Terms (then bump `TERMS_VERSION`)
- [ ] Real payments (payment provider, KYC for investors)
- [ ] Push notifications (add during the Android build)
- [ ] Investor KYC (only when real money starts)
- [ ] More screen tests: Work & Earn pay, wallet transfer, community delete
- [ ] Resume upload
