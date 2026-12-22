# Legal and business checklist before a public launch

I am not a lawyer or a chartered accountant. This list says what to ask them. Nothing here has been filed or approved. Facts were read on 22 Dec 2026; rules change, so check the official page on the day.

**DEDRO today is a demo with simulated money. Nobody has approved it as legally compliant.**

## 1. Can be prepared now (no company needed)
| Item | State | Who |
|---|---|---|
| Privacy Policy, Terms, Refunds, Contact and complaints pages | Written, on the site, marked "draft, to be reviewed by a lawyer" | Lawyer checks |
| Name, objects and shareholders for the company | Not started | You + CA/CS |
| Two or more name choices, trademark search for "DEDRO" (classes 9, 35, 36, 42) | Not started | Trademark agent |
| Digital signatures and ID papers of the directors | Not started | You + CS |
| Data map: what we keep, why, for how long | Done (`DATA_RETENTION.md`, Privacy Policy) | Me |
| Breach plan | Done (`BREACH_PLAN.md`) | Lawyer checks |
| Written permission for every photo, logo and data file we use | Done for test data (credits table in the database); see `LICENCES.md` | Me |

## 2. Needs the company first
| Item | Note | Who |
|---|---|---|
| SPICe+ incorporation on the MCA portal | One form gives name, incorporation, PAN, TAN and can include GST and bank account | CS or CA |
| Company bank account | After incorporation | You |
| DPIIT startup recognition | Private limited company, LLP, registered partnership or co-operative society, up to 10 years old, turnover up to ₹200 crore in every year, working on something innovative or scalable. No government fee. Applied for through nsws.gov.in (startupindia.gov.in; PIB release of 5 Feb 2026) | You + CA |
| GST | Depends on turnover, state and how you sell. Selling through a marketplace can change the answer | CA |
| Google Play account | An organisation account avoids the rule for new personal accounts: 12 testers for 14 days in a row before you may publish (support.google.com/googleplay, answer 14151465). A one-time fee applies | You |
| Named grievance officer and postal address on the Contact page | Needed for online platforms under the IT Rules 2021 | Lawyer |
| Complaint times and appeal | DEDRO shows: answer within 24 hours, resolve within 15 days (IT Rules 2021, rule 3(2)). Ask whether some removal requests need 72 hours (2022 amendment) and whether to tell people about the Grievance Appellate Committee (appeal within 30 days). Both can be changed in Admin > Complaints and on the page | Lawyer |
| E-mails to members | Only about their own account (security, decisions, membership, messages, tickets, complaints); each kind can be turned off except security and complaints. Ask whether anything else is needed (address in the footer, unsubscribe wording) | Lawyer |

## 3. Needs somebody outside to say yes
| Item | Note | Who |
|---|---|---|
| Razorpay live account | KYC of the business, a live website with About, Contact, Pricing, Terms, Privacy and Refund pages. Payments must be checked on the server by signature and webhook | Razorpay + CA |
| Google Play financial features declaration | Say exactly what the app does. Today: simulated money only, no loans, no investments | You, lawyer checks the wording |
| Data protection (DPDP Act 2023, Rules of 13 Nov 2025) | The main duties start in May 2027: notice, consent, safeguards, breach reports (72 hours to the Board), people's rights. DEDRO already has notice, consent, 18+, download, delete | Lawyer |
| CERT-In directions (28 Apr 2022) | A company must report listed cyber incidents within **6 hours** and keep system logs for 180 days. The free Supabase plan keeps logs for a much shorter time | Lawyer + me (log storage) |
| Wallet with real money | A wallet that holds money for others is a prepaid payment instrument: needs RBI authorisation or a licensed partner | Lawyer, RBI-licensed partner |
| Holding tickets, wages or pledges for others | Payment aggregator rules. Use a licensed aggregator's split or escrow product; never your own bank account | Lawyer |
| Fundraising with shares, debt or returns | Companies Act private placement rules and SEBI rules. Public offers through an app are not allowed without the right licence | Securities lawyer |

## 4. Must stay switched off until section 3 is done
- Real money in or out of the wallet, real transfers between people
- Real pledges, shares, loans, interest or returns
- Real wages through Work & Earn, real ticket sales
- Paid plans
- Showing market prices as live, or anything that looks like investment advice

How it is switched off: there is no payment code in DEDRO at all. Every amount moves only inside our own database, and one admin switch stops even that.

## Questions to bring to the first lawyer meeting
1. Is DEDRO an "intermediary", and which officers must we name?
2. Is our 18+ tick enough, or do we need more?
3. Can demo pledges be shown next to real companies, or should real companies be able to refuse?
4. What do we have to write next to real company names and historical news?
5. Which logs must we keep, where, and for how long?
