# Data breach plan (one page)

A breach = someone who should not have it saw, changed, copied or lost people's personal data.
This is a working plan, not legal advice. A lawyer should check it before real launch.

## 1. Spot it (who: you, the owner)
Signs: odd data in Supabase tables or Storage, Supabase or Render email alerts, a user report to mdq793@gmail.com, `scripts/live-attack.mjs` showing a BREACH, a leaked key (Gemini, Razorpay, service_role, EXPO_TOKEN).

## 2. Stop it (first hour)
1. If a key leaked: rotate it now in its dashboard (Supabase API keys, Google AI Studio, Razorpay, Expo tokens). Update the Render/Supabase/EAS secret.
2. If an account is abused: Admin > People > Pause account, and freeze the wallet. If demo money is involved: Admin > Wallets > Pause all demo money.
3. If a database rule is wrong: write a fix as a new migration and run it. Do not edit old migrations.
4. Write down what you know and when: time found, what data, how many people, how it happened.

## 3. Tell people (without delay; the formal report within 72 hours)
- **CERT-In (once DEDRO is a company): within 6 hours** of noticing a listed cyber incident, by e-mail to incident@cert-in.org.in, even if you do not know everything yet. Ask your lawyer which incidents count.
- **Affected users:** email them from the support address. Say what happened, what data, what you did, what they should do, and who to contact.
- **Data Protection Board of India:** send the notice without delay, then a detailed report within 72 hours: what happened, when, how many people, what data, the cause, what you did, what you will do next.
- Keep copies of everything you send.

## 4. Fix and learn (within a week)
- Add a test in `supabase/tests` that fails on the problem, then fix it so the test passes.
- Re-run `node run.mjs`, `node attacks.mjs`, `bash scripts/scan-secrets.sh` and the live attack.
- Add one line to `SECURITY.md` about what changed.

## Who to call
Supabase support (database), Render support (website), a lawyer for the Board notice.
