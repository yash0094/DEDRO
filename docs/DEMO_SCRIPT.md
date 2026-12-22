# DEDRO demo, 24 December 2026: 5 minutes

## The day before (30 minutes, do it once, calmly)
- [ ] Supabase dashboard opens and the project is **not paused**
- [ ] Database update is done: the last table says "done" on every line
- [ ] Backup made (`docs/OPERATIONS.md`, section 4)
- [ ] The 50 test accounts are loaded (`step12_test_accounts.sql`) and you copied the password it showed
- [ ] Three accounts ready: **Admin** (you), **Founder** = Kiran Shetty (`kiran.shetty.t50@example.com`, two companies, one hired person), **Investor** = Aditi Bose (`aditi.bose.t50@example.com`). Spare pair: Bhavna Reddy and Komal Agarwal
- [ ] Sign in to each once. The Terms page appears one time after this update: agree, so it does not appear on stage
- [ ] As Kiran, make two things (4 minutes): a paid event (₹500, next week), and a funding round for Tuesday Roast Company with a small target (₹10,000, minimum ₹1,000): Companies > Tuesday Roast Company > Owner tools > Fundraising. Fill in all boxes and press **Send for review**
- [ ] As Admin: **Admin > Rounds**, tick the six points of that round, **Approve round**. Only then can the investor see it
- [ ] Nothing else to prepare: wallets, posts, messages and the hired person (Jatin Arora) are there
- [ ] Walk through the table below once with a clock
- [ ] Save 6 screenshots (Home, Events ticket, Wallet, Funding round, Admin, Founder page) on the phone as a last resort

## On the day
Charge everything. Use your phone's hotspot as a second internet. Open the site 10 minutes before. Two browsers or two phones: Founder on one, Investor on the other, and a third window with your admin account.

| Time | Say | Do |
|---|---|---|
| 0:00 | "DEDRO is the integrated world of business: discover companies, raise money, hire and network in one place. All money you see is demo money." | Open the site, let the opening screen play, show CORE |
| 0:30 | "One account, three ways to use it: Member, Investor, Founder." | Tap the mode button at the top, switch to Investor, then Founder, then back |
| 1:00 | "Events. This one is paid, with demo money." (Investor) | Events > the ₹500 event > Buy a ticket > confirm > show the ticket code |
| 1:35 | "The host is paid at once, and nobody can book twice." | Investor: Wallet > Activity. Founder: Wallet shows the sale |
| 2:05 | "Funding. The money is held safely until the round closes." (Investor) | The funding round > pledge ₹10,000 > show "Held" |
| 2:35 | "Target reached: the founder receives it. If not, everybody is refunded." (Founder) | Close round > Wallet |
| 3:05 | "Work and Earn." (Founder) | Hiring > the hired person > pay ₹1,500 |
| 3:30 | "A founder runs the company here." | Founder mode: PULSE, then VENTURE |
| 4:00 | "And we can keep it safe. A person at DEDRO reads every round before anybody sees it." | Admin > Rounds (two are waiting: show the six points) > Numbers > Activity log |
| 4:35 | "Every rule is enforced in the database and checked by more than 3,000 automatic checks. No real money moves." | Back to CORE |
| 5:00 | Questions | |

## If something goes wrong
1. Stay calm: "This is live software." Go to the next row. Never try the same thing twice.
2. A page does not load: pull down or press refresh once, then switch to the hotspot.
3. Sign-in fails: use the other device, which is already signed in. Do not sign out during the demo.
4. The site is down: show the screenshots and tell the same story.
5. The AI does not answer: skip it. It is not in the script on purpose.

**Never show** the Supabase dashboard, any key, or the SQL editor. Do not press "Reset", "Delete" or "Pause all demo money" on stage.

## Setting it back to the start
Wallets: Admin > Wallets > Reset to ₹0, then add demo money again. The 50 people: `select public.test_batch_reset('T50', 'DELETE T50');`, then run their file again (new password). Large test data: `node load.mjs wipe`, then `node load.mjs`. Everything: restore the backup into a new project (`OPERATIONS.md`).
