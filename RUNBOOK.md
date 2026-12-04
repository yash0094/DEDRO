# DEDRO runbook: things that live in the owner's head (keep current)

## Where things live
- Code: GitHub yash0094/dedro (branch main). Web: Render static site https://dedro.onrender.com (redeploys only when app/ changes).
- Backend: Supabase project zjcppkxbucjyitfaeeil (Singapore). DB, Auth, Storage, Edge Functions.
- Secrets (never in chat or git): GEMINI_API_KEY in Supabase Edge Function secrets; Google OAuth client in Google Cloud + Supabase Auth.

## How to
- Deploy web: push to main (changes under app/). Edge function: paste code in Supabase, Deploy.
- Change DB: add a new file in supabase/migrations, run in SQL editor, run scripts/verify-db.sh locally first.
- Make someone admin: update public.profiles set role='admin' where id=(select id from auth.users where email='...');
- Rotate a leaked key: delete it at the provider, create a new one, update the secret.

## Known quirks
- Gemini sometimes returns 503 (busy). The function retries and falls back to other models.
- Google login only works for test users until the OAuth app is published.
- Supabase free project pauses after about a week of inactivity.
- Account deletion does not yet remove uploaded files.
- Bot check: Cloudflare Turnstile. Site key is in app/src/components/Captcha.tsx (public). Secret key only in Supabase → Authentication → Attack Protection. If sign-in ever fails for everyone, check this first.
- Admin screen: Profile → ⋯ → Admin (only visible when profiles.role = 'admin'). Tabs: Companies (approve/reject), Reports, Support. Make an account admin once in the SQL editor: update public.profiles set role='admin' where id=(select id from auth.users where email='YOUR_EMAIL'); then log out and in again. Use a Google/email account, not Quick start.
