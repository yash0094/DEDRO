# Plan: move the database to Mumbai (not started, needs your yes)

**Why:** shorter distance for people in India (measure before and after with `scripts/loadtest.mjs`) and personal data stays in India.

**What Supabase allows:** a project cannot change its region. You make a new project in South Asia (Mumbai), `ap-south-1`, and copy everything over (supabase.com/docs, "Change Project Region"). Supabase has sometimes stopped new projects in Mumbai for lack of space (status.supabase.com), so check first.

**Hyderabad:** AWS has a Hyderabad region, but it is not in Supabase's region list. So "Mumbai with Hyderabad backup" means: the database in Mumbai, plus an encrypted copy of each daily backup in an AWS S3 bucket in Hyderabad (`ap-south-2`). A live second database in Hyderabad would need our own AWS setup and a database engineer: only worth it much later.

| Step | What | Who | Time |
|---|---|---|---|
| 1 | New Supabase project in Mumbai, Pro plan | You (payment) | 10 min |
| 2 | Run the setup SQL. Mark it: `update app_settings set environment = 'production'` | Me and you | 10 min |
| 3 | Copy settings by hand: Google sign-in, Turnstile secret, redirect addresses, e-mail sender, function secrets, SMTP | You, with a checklist | 45 min |
| 4 | Deploy the two AI functions there | Me | 10 min |
| 5 | Practice run: `backup.mjs backup` on the old one, `restore` on the new one, copy the files, run the tests | Me | 2 h |
| 6 | Moving day, quiet hour: Pause demo money, show a notice, last backup, restore, copy files | Both | 30 to 60 min without service |
| 7 | Change the two public settings in Render (address and public key), deploy, test sign-in, wallet, events | Me | 15 min |
| 8 | Keep the old project untouched for 14 days. To go back: put the old two settings back in Render | You | - |
| 9 | Daily job that copies the backup to S3 Hyderabad, encrypted, kept 30 days. Test a restore every 3 months | Me | 3 h once |

**Security:** new keys for everything (old keys do not work on the new project), backup files encrypted and deleted from the laptop afterwards, two-step sign-in on both dashboards.
**Everybody signs in again once**, because the new project has a new signing key. Passwords and Google sign-ins keep working when `auth.users` and `auth.identities` are copied (our backup includes both).
**Cost:** from $25 a month for Supabase Pro, plus well under $1 a month for backup copies of this size in S3. Check both price pages on the day.
**Do test data go along?** No. Run the wipe on a copy first, or start production empty.
