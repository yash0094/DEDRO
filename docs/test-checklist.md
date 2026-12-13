# DEDRO button-by-button checklist (C1)

Do this on a real phone with TWO accounts (A and B, both signed in with email) and one guest. Tick each line. Write down anything that is wrong and send it to Claude as: screen, button, what you expected, what happened.

## 0. Before you start
- [ ] SQL run in order: demo_wallet, demo_money_features, seed_demo (Supabase SQL editor, each says Success)
- [ ] Render site opens, hard refresh done

## 1. Sign up / sign in / guest
- [ ] Sign up shows Terms of use and Privacy policy links, both open WITHOUT being signed in
- [ ] Sign in works, wrong password shows a clear message
- [ ] Guest: can browse Home, cannot post, cannot use wallet (shows the sign-in notice)
- [ ] Log out and Delete account (use a throwaway account) both work

## 2. Home, search, near me
- [ ] Feed loads, scroll hides the bottom bar, scroll up shows it
- [ ] Demo posts show coloured tiles with "DEMO POST"
- [ ] Near me asks for location once, shows nearby demo companies; "deny" shows a calm message

## 3. Portfolio and Wallet
- [ ] Wallet card shows ₹ •••••• until tapped
- [ ] Complete demo KYC (name) → card shows ACCOUNT HOLDER, KYC Verified, DEDRO ID, Demo Bank
- [ ] Add money ₹1000 → balance +1000, Activity row "Money added"
- [ ] Add ₹50,000 twice → second one refused (monthly limit message)
- [ ] Send ₹100 to B by username → Review shows B's NAME → Pay → A −100, B +100
- [ ] Send more than balance → "Not enough balance"
- [ ] Send to yourself → refused
- [ ] Send ₹10,001 to a non-saved person → refused (₹10,000 monthly limit); save B as beneficiary, then it is allowed
- [ ] People tab: Pay prefills, Remove works
- [ ] Limits tab: bars move after the steps above
- [ ] To bank ₹100 → balance −100, row "To your bank"
- [ ] My QR shows a code with your username; Scan QR (Android app) reads B's QR and opens Send prefilled
- [ ] Website: Scan QR explains it works in the app

## 4. Events and tickets
- [ ] A hosts a FREE event; B books and cancels
- [ ] A hosts a ₹200 event (starts in a few minutes); B books → B −200 ("held safely"); B cancels → +200 back
- [ ] B books again; after start time A taps "Collect ticket money" → A +200
- [ ] B cannot cancel a paid slot after the event started
- [ ] Price field cannot be changed after a booking (edit refused)

## 5. Fundraising
- [ ] A starts campaign ₹1,000 for 1 day → appears in list
- [ ] B backs ₹500 → B −500; B takes pledge back → +500
- [ ] (Optional, needs end date passed: ask Claude to shorten days in the database for testing) target reached → "Finish campaign" pays A; not reached → refunds

## 6. Work & Earn
- [ ] Company owner (A) posts an opening; B applies
- [ ] My companies → Applicants and payments: A sees B, taps Hire
- [ ] A funds ₹300 → A −300; B sees "held safely" in My applications
- [ ] A releases → B +300. Or B taps "Return the money" → A +300
- [ ] Funding someone who is not hired is refused

## 7. Community
- [ ] Create a community, post, like, reply
- [ ] Owner sees "Remove (moderator)" on other people's posts and it works; members see only "Delete" on their own

## 8. AI Mode and AI Poster
- [ ] AI Mode answers a company question; says it does not know when it does not
- [ ] AI Poster shows "coming soon" until switched on

## 9. Support, settings
- [ ] Support ticket reaches the admin Support tab
- [ ] Menu: Privacy policy, Terms of use, Community rules all open

## 10. Admin (admin account only)
- [ ] Admin → Wallets: find B, Freeze → B cannot send (message "frozen"); Unfreeze → works
- [ ] Admin → Health shows database and storage bars
- [ ] Non-admin opening /admin sees "Admins only"
