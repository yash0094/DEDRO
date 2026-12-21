# DEDRO demo, 24 December 2026: 5 minutes

## The day before (30 minutes, do it once, calmly)
- [ ] Supabase dashboard opens and the project is **not paused**
- [ ] Database update is done: the last table says "done" on every line
- [ ] Backup made (`docs/OPERATIONS.md`, section 4)
- [ ] Three accounts ready: **Founder/admin** (you), **Investor**, and a **spare** one with everything prepared the same way
- [ ] Sign in to each once. The Terms page appears one time after this update: agree, so it does not appear on stage
- [ ] Founder: one approved company, wallet opened with ₹50,000, one paid event (₹500, date next week), one open funding round with a small target (₹10,000)
- [ ] Investor: wallet opened with ₹50,000
- [ ] One applicant already marked "Hired" for a job of the founder
- [ ] Walk through the table below once with a clock
- [ ] Save 6 screenshots (Home, Events ticket, Wallet, Funding round, Admin, Founder page) on the phone as a last resort

## On the day
Charge everything. Use your phone's hotspot as a second internet. Open the site 10 minutes before. Two browsers or two phones: Founder on one, Investor on the other.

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
| 4:00 | "And we can keep it safe." | Admin > Wallets (point at the emergency switch, do not press) > People > Activity log |
| 4:35 | "Every rule is enforced in the database and checked by about 3,900 automatic tests. No real money moves." | Back to CORE |
| 5:00 | Questions | |

## If something goes wrong
1. Stay calm: "This is live software." Go to the next row. Never try the same thing twice.
2. A page does not load: pull down or press refresh once, then switch to the hotspot.
3. Sign-in fails: use the other device, which is already signed in. Do not sign out during the demo.
4. The site is down: show the screenshots and tell the same story.
5. The AI does not answer: skip it. It is not in the script on purpose.

**Never show** the Supabase dashboard, any key, or the SQL editor. Do not press "Reset", "Delete" or "Pause all demo money" on stage.

## Setting it back to the start
Wallets: Admin > Wallets > Reset to ₹0, then add demo money again. Test data: `node load.mjs wipe`, then `node load.mjs`. Everything: restore the backup into a new project (`OPERATIONS.md`).
