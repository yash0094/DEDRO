# DEDRO v2 security

Everything is enforced by the database (row-level security + triggers), not only by the app. 82 attack tests run the real `supabase/schema.sql` (`cd supabase/tests && node run.mjs`).

## The old 14-attack checklist, status in v2
| # | Attack | v2 defence | Tested |
|---|---|---|---|
| 1 | Guess /admin | Admin screen exists but shows "Admins only" to everyone else; admin power is `profiles.role`, locked by a guard trigger | yes |
| 2 | Change an ID in the URL | RLS on every table | yes |
| 3 | Secret key in the browser | Only the public anon key ships; scan-secrets.sh checks git | yes |
| 4 | Edit the price | No real payments. Plan changes only via `set_plan`; wallet only via limited functions | yes |
| 5 | Order -1 items | Amount checks and limits in wallet functions; CHECK constraints | yes |
| 6 | Fake a payment | Wallet tables have no write policies; money moves only through `wallet_*` functions | yes |
| 7 | Redeem 100 times | Unique constraints (reactions, follows, applications, registrations); AI 20/day; posters 10/month | yes |
| 8 | Make yourself admin at sign-up | Role never read from sign-up data; guard trigger blocks role/plan/verified changes | yes |
| 9 | Guess the login code | Supabase rate limits + Cloudflare Turnstile on sign-in | needs live check |
| 10 | Prompt-inject the AI | AI has no tools or data access; guests cannot use posters | partly |
| 11 | Script in a username | Text rendered as text; usernames restricted | yes |
| 12 | Upload a non-photo | Bucket allows jpeg/png/webp up to 5 MB, only in your own folder | yes |
| 13 | .env in Git | .env ignored; secret scan | yes |
| 14 | Query the DB directly | RLS everywhere; anon can read only approved companies | yes |

## Added in v2
- Guests (anonymous sign-in) can look around but cannot post, comment, react, message, connect, register companies or use the wallet.
- Rate limits (database): 20 posts/hour, 60 comments/hour, 100 messages/hour, 30 connection requests/day, 20 reports/day.
- Block: hides a person's posts, comments and messages from you; they cannot message or connect with you.
- Reports and an admin console; companies stay pending until an admin approves; notifications written only by the database; account deletion (`delete_my_account`).

## Known limits
1. Resume uploads for job applications are not in v2 (applications are text only). Company documents now use a private bucket (see below).
2. Uploaded files are not removed from Storage when an account is deleted.
3. No terms-acceptance gate yet (terms page exists).
4. Images are not re-encoded server side; only type and size are checked.
5. Google sign-in, Turnstile and live Supabase were not testable from the build workspace.
6. Legal review needed before a public launch.

## Founder and investor tools (added Dec 2026)
- Finance, CRM, projects, tasks, cap table and legal register rows belong to a company and are readable and writable only by that company's owner (row-level security plus triggers; see PART 6c to 6e of `supabase/schema.sql`).
- Deals and diligence checks are private to the investor who made them.
- Investor profiles are hidden until the investor switches on "Visible to founders". Blocked users are hidden from the blocker.
- All of it is bookkeeping notes. No payments, invoicing, tax filing, share registers or legal advice. Employee records, payroll and attendance are deliberately not built.

## Investor updates and document centre (added Dec 2026)
- Updates (PART 6f): written only by the company owner (not guests). Readable by the owner and by investors with a registered interest in that company's fundraising. Strangers and anonymous users read nothing.
- Documents: stored in the **private** bucket `private-docs` (not public, 10 MB, PDF/Office/text/image types only). Upload is allowed only into your own folder; a file is readable by its owner, or by an interested investor only while the owner has ticked Share. Opening uses a 60-second signed link.
- Not built: view tracking, watermarks, NDA gating, per-investor permissions (Carta and AngelList have these). Files are not scanned for viruses. Deleting an account does not remove stored files yet.

## Account type and KYC (added Dec 2026)
- On first sign-in people pick User, Investor or Founder (`profiles.account_type`). It is a display choice and grants no access; one account can switch views.
- KYC (PART 6g, `kyc_requests`): legal name, date of birth (18+, checked in the database), kind of ID and one file in the private bucket. **No ID numbers are collected or stored, and never an Aadhaar number**; people are told to upload a masked Aadhaar if they use one.
- Readable only by the person and admins. Admins can open only files attached to a KYC request, not other private files.
- Only an admin can approve or reject, never their own request; reviewers cannot change submitted details. Approval sets `profiles.kyc_verified`, which nobody can set directly.
- The person can withdraw and delete a pending or rejected request; an approved one stays until an admin changes it.
- Not done: liveness or selfie check, automatic ID checks, retention schedule for KYC files, and the privacy-notice wording a real launch needs (DPDP Act). A KYC that unlocks real investing must use a licensed KYC provider.
- The old "simulated verification" page now redirects to KYC.


## Meetups, ideas and enquiries (added Dec 2026)
- DEDRO Special founder meetups are events with `kind = 'meetup'`. Only admins (or the SQL editor) can create one or turn an event into one, so members cannot impersonate DEDRO. Hosts, and admins for meetups, can add a recap, an https recording link and a photo from their own folder.
- Guests cannot book events.
- Ideas (PART 6h): anyone signed in (not guests) can pitch. New ideas always start Open; only an admin can shortlist (never their own) and admins can only change the status, not the words. Creators can close or reopen.
- Interest in an idea: only the creator sees who is interested and their note; everyone else sees a count. You cannot show interest in your own or a closed idea, or on behalf of someone else. The creator is notified.
- Support accepts Partnership and Business collaboration enquiries in addition to questions, issues and feedback.

## App lock (added Dec 2026)
- Phones only: DEDRO opens only after the phone's fingerprint, face, PIN, pattern or password (expo-local-authentication, using the phone's own unlock screen). It locks again after 30 seconds in the background.
- On by default when the phone has a screen lock; turning it on or off in Security also needs the fingerprint or PIN. Saved on the device.
- This protects the app on an unlocked phone. It is not a replacement for signing in, and it does not exist on the website.

## Demo money, escrow and admin controls (added Dec 2026)
- **No real money.** Every rupee is simulated. Real payments need a licensed provider and are not built.
- All money moves through three internal functions (`wallet_move`, `wallet_hold`, `wallet_credit`). They are revoked from everyone, so nobody can call them from the app. They lock both wallets in a fixed order (no deadlocks), refuse frozen wallets, insufficient balance and over-cap receivers, and write both ledger lines in one transaction. Tests prove total money is conserved.
- Public money functions (`book_event`, `pledge_campaign`, `withdraw_pledge`, `close_campaign`, `pay_applicant`) require sign-in, are revoked from guests and the public role, and re-check ownership inside the database. The app cannot skip them: there is no insert policy on tickets or pledges.
- Tickets: paid fields are frozen after purchase; buyers cannot delete a paid ticket; a host deleting a future event refunds every ticket automatically or the delete is blocked.
- Pledges are escrow: held until the owner (or admin) closes the round. Target reached = released to the owner; otherwise everyone is refunded. Target and minimum cannot change while money is held; deleting a round refunds first.
- Work & Earn: only the company owner, only for a hired applicant, ₹100 to ₹1,00,000 per payment and ₹5,00,000 per application.
- Admin: can freeze or unfreeze a wallet with a reason; every action is written to `admin_log` and the person is notified. Admins can read wallet balances and entries, freeze a wallet, or reset a demo wallet to zero (reason required, logged, never their own); they cannot move money to themselves. `admin_usage` reports database and file size for the 80% warning.
- Guests (anonymous sign-ins) are read-only on every public table through restrictive policies (PART 6z), not just in the app.
- Community owners and admins can remove posts in their community.
- Known limits: pledge release fails if the owner's wallet is at its cap; no investor KYC gate on pledges; the 100-user test in the database suite checks logic, not server speed (`scripts/loadtest.mjs` measures that on the real server).

## Terms, deletion and guest limits (added Dec 2026)
- Accepting the Terms is recorded by `accept_terms(version)` only (guests refused, version format checked). `terms_accepted_at` and `terms_version` cannot be edited or cleared directly; tests cover this.
- Deleting an account first deletes the person's uploaded files through the Storage API (both buckets), then `delete_my_account()` removes any remaining file records under their folder and the login. Files that were shared into other people's folders do not exist: uploads are only allowed into your own folder.
- Known gap: if the phone goes offline halfway through a deletion, some files may remain until the person retries.


## Attack testing (Dec 2026)
See `docs/SECURITY_REPORT.md`: 43 database attacks, 7 website attacks, a live read-only attack script, CSP header, CI and Dependabot. Run `node supabase/tests/attacks.mjs` and `node scripts/live-attack.mjs`.


## Resumes (December 2026)
- A resume is one private file per application, in the private file area under the applicant's own folder. The database refuses a resume that is not the applicant's own, not named `resume-...`, not uploaded, or already used by another application.
- Only the applicant and the hiring company's owner can open it, and the company only while the application is open. When the application closes (hired, not selected, withdrawn, job or company removed) the link is cleared at once, so the company loses access immediately.
- The database cannot delete a real file by itself (Supabase deletes real files only through its Storage API). It puts the file on a private "to delete" list (`file_cleanup`) and the applicant's app deletes the real file the next time they open the app (they get a notification when the stage changes). Until then the file sits in their own private folder, which nobody else can open.
- Known limits: if the applicant never opens the app again, the file stays in their private folder until they delete their account. A file uploaded but never submitted (they leave the apply screen) also stays in their folder. Both are visible only to them. A scheduled server cleanup would close this gap later.
- Tests: `supabase/tests/resume.mjs` (32 checks), `app/src/lib/cleanup.test.ts`.

## App lock and screen time (December 2026)
- **App lock** (phone app only): fingerprint, face or the phone's own PIN, pattern or password, asked every time you come back to the app (or after 30 seconds away, if chosen). The phone does the check; DEDRO stores no password. It protects the screen on a lost or borrowed phone. It does not replace sign-in and does not protect the website.
- **Parental control (screen time sharing)** is opt-in by the person themselves. Only the seconds the app was open are sent. Only admins can read totals, only through one function, and only for people who switched it on. Switching it off deletes that person's saved time. Guests are never counted.
- Known limits: the time is counted by the app itself, so a technically skilled person could tamper with their own numbers. For strong parental control on a child's phone, use the phone's own tools (for example Google Family Link). If this is used for people under 18, the Privacy Policy needs a lawyer-checked line about it first.
- Tests: `supabase/tests/screentime.mjs` (34 checks, a planted-bug run proved it fails when the admin check or the write block is removed), `app/src/lib/screenTime.test.ts` (10).

## Privacy rules (December 2026, India DPDP checklist)
- 18+ only, self-declared at sign-up (`confirm_adult()`); nobody can set it by editing a profile. No age verification beyond that, so it cannot stop a determined under-18.
- Download my data (`export_my_data()`), delete my account, edit in Settings, and a grievance contact are in the app. Privacy text is a DRAFT: a lawyer must check it, and `TERMS_VERSION` is not bumped yet (existing people are asked only for the 18+ step).
- Data cleanup (`purge_old_data()`) runs only when an admin presses the button or it is scheduled. Plan: `docs/BREACH_PLAN.md`; retention: `docs/DATA_RETENTION.md`.
- Not built yet: separate consent screens for AI and location (the phone's own permission prompt and the optional switches cover them for now), a full access log, and a written breach drill.

