# Button checklist (test every button on a real phone)

> **22 December 2026:** a program pressed every button on every screen as four kinds of people (2,990 presses, 0 problems; an earlier note here said 2,364 and 0, which was wrong: that run had 2,429 presses and 2 problems) and 50 made-up people used every feature: `TEST_REPORT.md`. This list is for what a program cannot do: a **real phone**, camera, fingerprint, location, Google sign-in. Some names below are older; the bottom tabs are now CORE, CIRCLE, EXPLORE, CREDO.

Tick each box. If something fails, write the screen name and what happened, and send it to me. Do it once as a **guest**, once as a **normal user**, once as the **admin**.
First run the setup SQL in Supabase (`ADMIN_EMAIL=... bash scripts/make-setup-sql.sh`; it resets the data), then sign in again.

## 0. First open
- [ ] Opening animation shows logo, DEDRO and the tagline, then closes by itself
- [ ] Welcome screen: Continue as guest / Sign in / Create account all open
- [ ] Sign in with Google works (needs the bot check to pass)
- [ ] New account goes to the 3 choices: User / Investor / Founder, then their questions, then KYC (Skip works)
- [ ] After choosing, the app lock asks to use fingerprint or phone PIN (phone only)

- [ ] A new account sees "One quick thing" (Terms and Privacy) before anything else; the button is off until the box is ticked; both links open; after agreeing it never shows again
- [ ] Guest does not see the terms screen
- [ ] Home shows "Your first week" for a new account; each step opens the right screen and gets a tick; Hide removes it for good

## 1. Bottom bar (the same in every view)
- [ ] Home, Events, Portfolio, Ideas, Profile each open and highlight
- [ ] More (grid icon, top right) opens the menu; every tile opens a screen; back button returns

## 2. Home
- [ ] Stories row, "Share an update" box, "Pitch idea" button
- [ ] Filter chips change the posts; Like, Comment, Save, Share buttons work
- [ ] Post a text update; it appears; delete it
- [ ] "My dashboard" shows the old top sections (events, portfolio, support, founder widgets)

## 3. Events (and DEDRO Special)
- [ ] Tabs: Upcoming, DEDRO Special, My events, Past, Calendar
- [ ] Host a **free** event; book it from a second account; reminder switch; Add to calendar; Cancel booking
- [ ] Host a **paid** event (₹100) with an open wallet: another account sees "Buy a ticket · ₹100", taps twice (confirm), gets a ticket code
- [ ] Buyer wallet drops by ₹100, host wallet rises by ₹100, both show in Wallet › Activity (filter "Tickets")
- [ ] Buyer sees no Cancel button on a paid ticket
- [ ] Host deletes the paid event before it starts: buyer is refunded
- [ ] Only the admin can create a DEDRO Special meetup (a normal user has no toggle)
- [ ] Guest sees "Sign in to book"

## 4. Portfolio and Wallet
- [ ] Overview / Wallet / Investments switch
- [ ] Open wallet, Add money, Transfer (to a username), Withdraw; limits message appears when exceeded
- [ ] Activity filters: All, Added, Sent, Received, Withdrawn, Tickets, Funding, Work
- [ ] All transactions screen and Download CSV
- [ ] A frozen wallet (admin froze it) shows "Frozen" and refuses every action

## 5. Funding rounds (demo money)
- [ ] Founder: create a round (Company › Fundraising). Investor: Capital › open the round
- [ ] Pledge ₹10,000: wallet drops, Your pledge shows "Held"
- [ ] Withdraw and get a refund works
- [ ] Founder presses Close round: target reached = money arrives in founder wallet; not reached = investors refunded
- [ ] You cannot pledge to your own round; guests cannot pledge

## 6. Work & Earn
- [ ] Post a job (Company › Careers), another account applies, founder moves them through the stages to Hired
- [ ] Resume: as a job seeker, apply to a role with "Attach resume" (PDF or Word). The apply card shows the file name, and the role page then says "Your resume is attached"
- [ ] Resume: as the company, open Hiring pipeline: "Open resume" opens the file. A different account (not the company, not the applicant) cannot open it
- [ ] Resume: mark the person "Not selected" (or hired). "Open resume" disappears. As the applicant, open Applications: it says the resume is no longer attached. In Supabase > Storage > private-docs the file is gone after the applicant opens the app
- [ ] Resume: withdraw an application that had a resume. After opening Applications again the file is gone from Storage
- [ ] Hired card shows "Pay from my wallet"; pay ₹1,500; the person's wallet shows "Work earnings" and they get a notification
- [ ] Paying someone who is not hired is refused

## 7. Ideas
- [ ] Pitch an idea; Interested button; owner sees the interested people

## 8. Communities
- [ ] Join, post a thread, reply, delete your own post
- [ ] As the community owner, the "Remove (moderator)" link appears on other people's posts and works

## 8b. Receipts and labels
- [ ] "DEMO MONEY" label shows on: buying a ticket, pledging, paying a hired person
- [ ] Share receipt works after a paid ticket, a pledge and a work payment (phone share sheet; website copies text)
- [ ] Double-tap fast on "Confirm: pay" books only once

## 9. Profile, Settings, Security
- [ ] Edit profile and photo; KYC page; badge shows after the admin approves
- [ ] Settings › "I use DEDRO as" switches User / Investor / Founder
- [ ] Security: app lock switch; lock after 30 seconds in the background; fingerprint and PIN both work
- [ ] Privacy and Terms pages open; Delete my account asks to confirm
- [ ] After deleting a test account that had a photo, its files are gone (Supabase › Storage shows nothing under that user id)
- [ ] Turn on airplane mode: screens show "No connection" style messages, not a blank page

## 10. Support
- [ ] Contact support: each enquiry type sends; admin sees it and replies

## 11. Admin
- [ ] Companies: Approve, Approve and verify, Reject
- [ ] KYC: open the document, Approve, Reject
- [ ] **Wallets**: list shows balances; View entries; Freeze with a reason; person is notified; Unfreeze
- [ ] Reset to ₹0: needs a reason and a second tap; balance becomes 0; the person gets a notification and a "Reversal" line; cannot reset your own wallet
- [ ] The storage banner shows database and file use (turns amber at 80%)
- [ ] Reports: Open post, Delete post, Mark resolved; Support: reply, close
- [ ] A normal user opening /admin sees "Admins only"

## App lock and screen time (needs the Android build for the lock)
- [ ] Phone app: Security > App lock is On. Close the app, open it again: it asks for fingerprint or phone PIN every time. "Sign out instead" works on the lock screen
- [ ] Security > "Ask for it": choose "After 30 seconds away", leave the app for 5 seconds and come back: no ask. Choose "Every time": it asks again
- [ ] Security > Parental control: it is Off by default. Switch it On with a normal account, use the app for 2 minutes, then see "Counted so far" grow
- [ ] As the admin: Admin > Screen time shows that person with Today, Last 7 days, Last 30 days. A person who did not switch it on is NOT in the list
- [ ] Switch it Off: "Counted so far" disappears, and the person leaves the admin list
- [ ] A guest does not see the Parental control card

## Investors on the profile
- [ ] Settings (Account) > Profile visibility: the switch "Show investment count on public profile" is OFF for a new account
- [ ] Your own profile (Your view) shows an Investors box marked "Only you"; Public view does NOT show it
- [ ] Switch it ON: Public view now shows it, and another account that opens your profile sees it
- [ ] Switch it OFF: another account no longer sees the box or the word Investors
- [ ] Nobody can see which companies or how much, only the number

## Privacy and compliance
- [ ] New account: "One quick thing" has two boxes. The button stays grey until BOTH are ticked (terms and 18+)
- [ ] An existing account sees that screen once more (to confirm 18+), then never again
- [ ] Security > Download my data: a file arrives with your profile and your own posts, and nobody else's
- [ ] Privacy policy: mentions 18+, resume, screen time, breach, how long we keep data, and the grievance email
- [ ] Admin > bottom: "Run data cleanup" (tap twice) shows how many old items were removed


## Feed / Motion (do on a real phone after the new Android build)
- [ ] Open Motion: video plays full screen; NO buttons or text while playing.
- [ ] Tap once: video pauses, Like / Comments / Share / Save / creator / description appear. Tap again: resumes, all hide.
- [ ] Swipe up/down: next/previous video plays with controls hidden.
- [ ] Upload a video over 45 s or over 40 MB: it is refused with a clear message.
- [ ] Switch phone to background: video pauses.
- [ ] Report a post from 3 different accounts: post is held and disappears from others' feeds.
- [ ] Settings > Your feed: "Personalise from my watching" is OFF by default.
- [ ] Render dashboard > Headers: CSP contains `media-src 'self' blob: https://*.supabase.co` (Render does not read render.yaml).

## VAULT / CIRCLE / CORE / CREDO (after migration 0007)
- Bottom bar reads VAULT, CIRCLE, CORE, CREDO; CORE is the raised centre button. Old pages (Events, Ideas, Hub, Menu) still open from inside the new pages and from More.
- VAULT: eye icon hides every amount; Add funds and Transfer to Bank open the wallet sheets; P&L shows profit or loss; donut matches the holdings; 7D/30D/90D/ALL change the chart; a SIP plan can be added, paused, deleted, and "Record" adds a normal investment; Complete history opens all transactions.
- CIRCLE: Discuss filters, People (accept/decline requests, Connect), Business (Follow), Events lists.
- CORE: FOR YOU / CONNECTED / BUSINESS / TASKS / FINANCE; Investor/Founder/User switch only re-orders; PULSE row opens stories, companies, events; Motion still pauses on tap.
- CREDO: POSTS / NETWORK / CONNECTED / INVESTORS (INVESTORS hidden from visitors unless switched on); Connect states (Connect, Request pending, Connected, Request declined); Highlights create, add, rename, cover, delete; SAVED is visible only to you and disappears in Public view; avatar upload, replace, remove.
- Test data (after the seed is loaded): Admin shows a "Demo data" line with test members and companies; Businesses > "Near me" sorts by street-level distance; sign-in with a fake member is impossible; Privacy and Terms mention test data; `node load.mjs wipe` returns the counts to zero and real members keep their wallets.

## Environments and companies (after migration 0009)
- [ ] Header mode button opens MEMBER / INVESTOR / FOUNDER; switching never signs you out
- [ ] MEMBER bar: CORE, CIRCLE, EXPLORE, CREDO. INVESTOR bar: INTEL, DEALS, CAPITAL, CREDO. FOUNDER bar: PULSE, VENTURE, EXECUTE, CREDO
- [ ] Switch to Founder, open VENTURE, go to a tab, switch to Member and back: you land on the tab you left
- [ ] Add business > Create: typing a name that already exists shows the "already exists" list before creating
- [ ] Add business > Join existing: send a request; the owner sees it in Team and access and can approve it
- [ ] Add business > Connect says plainly that nothing can be connected yet
- [ ] Two companies: PULSE "All companies" shows a By company list; totals equal the sum of the rows
- [ ] Invite a second account as External accountant: they can view Finance but have no Add buttons; Customers and Projects are greyed
- [ ] The same person cannot open another company's records (try its link): nothing loads
- [ ] Team and access > Activity log shows who changed what; there is no edit or delete on it
- [ ] Archive a company on VENTURE: it leaves the switcher and totals; Restore brings it back

## Investor environment (after migration 0010)
- [ ] INTEL: add a watchlist symbol with an alert price that is already crossed; the "Price alerts hit" card shows it. News and calendar say they are samples
- [ ] Analysis: pick a symbol; candles, indicators and the "simulated" notice show; no buy or sell wording
- [ ] DEALS: filter open rounds by industry, city and budget; "Company intel" opens the company; "Add to pipeline" adds it once and the button then reads "In pipeline"
- [ ] Pipeline: nine stages with counts; open a deal; "Move to ..." changes the stage; Closed or Rejected records the date; History shows each change and cannot be edited
- [ ] Checklist: add a check under a topic; tick it; the count updates; Download memo gives a text file
- [ ] Calculators: type cash flows, dilution rounds and an exit; results appear in plain words; nothing is saved
- [ ] CAPITAL Overview: value now, money in, gain, income. Portfolios: create one with a target mix above 100 percent (it is refused), then 100 percent (it is created); assign a holding; the gap to target shows
- [ ] Risk: concentration tiles show; "All fall 10%" shows a value in the what-if and says it is not a forecast
- [ ] Cash flow: record a dividend dated before the investment (refused), then a valid one (listed, and counted in income)
- [ ] Reports: Holdings, Cash flows and Portfolio summary each download a CSV
- [ ] Research Centre: new note with a kind; it appears under the right filter; delete it
- [ ] CREDO (Investor mode): set up the investor profile with a category and credentials; the card shows "DEDRO has not checked it"; another member sees the card only if you made it visible
- [ ] Before 0010 is run: the screens still open, show a plain "needs the database update" message, and deals are added without errors

## Launch readiness (after database update 0015)
- [ ] Founder: Owner tools > Fundraising: a half-filled round says what is missing; a full one can be sent; the badge changes
- [ ] Admin > Rounds: six ticks, ask a question, approve; the investor sees the round only after that
- [ ] Round page: "Who is behind it", "not a recommendation", "I want to know more" without money
- [ ] Membership: switch, "Renew by itself", cancel, keep, receipts with ₹0, limits table
- [ ] Admin > Numbers: totals look right; maintenance on and off with a second account open
- [ ] Reject a company with a reason; the founder reads it and sends it again
- [ ] Report a person, a company and a comment
- [ ] A long chat opens at the newest message; "Show earlier messages" works

## Real devices and browsers (you, before launch)
Do each line on: an Android phone (Chrome), an iPhone or Mac (Safari), a computer (Firefox), and a slow connection (phone on mobile data, or Chrome > DevTools > Network > Slow 4G).
- [ ] Open https://dedro.onrender.com for the first time: the welcome page shows within a few seconds; note the time.
- [ ] Create an account, accept the terms, choose a mode, finish onboarding.
- [ ] Sign out, sign in, "Forgot password?" (the e-mail arrives, the link opens the reset page).
- [ ] Switch Member, Investor, Founder: the four tabs change; nothing private shows in the wrong mode.
- [ ] Post with a photo, like, comment, share, save; open a company; book a free event; apply for a job.
- [ ] Send a message to a connection and see "Seen" on the other device.
- [ ] Wallet: add demo money, send it, see the history.
- [ ] Complaints: make one, see the reference number, open it again later.
- [ ] Admin (your account): sign in, Admin asks for the authenticator code, then opens; Admin > Status > Check now shows "Working" for all four.
- [ ] Rotate the phone, make the text bigger in the phone's settings: nothing overlaps or is cut.
- [ ] Write down anything slow, broken or confusing, with the device, browser and time.
