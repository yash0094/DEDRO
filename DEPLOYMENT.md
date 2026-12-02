# DEDRO deployment guide

From this folder to a live app on the Google Play Store, written for someone who has never shipped an app before. Do the steps in order. Each one ends with a quick check so you know it worked.

**Time:** about one afternoon for steps 1–7, then Google's review time.
**Cost:** Google Play developer account (one-time fee, about US$25). Supabase and Expo both have free tiers that cover a launch.

---

## 0. What you need first

| Thing | Where | Why |
|---|---|---|
| A computer with **Node.js 20 or newer** | nodejs.org → LTS installer | Runs the build tools |
| **Git** (optional but recommended) | git-scm.com | Keeps your code history |
| A **Supabase** account | supabase.com | Database, login, file storage, server functions |
| An **Expo** account | expo.dev | Builds the Android app in the cloud |
| A **Google Play Console** account | play.google.com/console | Publishes to the Play Store |
| An Android phone with **Expo Go** installed | Play Store | Lets you try the app before building it |
| Optional: a free **Gemini API key** | aistudio.google.com/apikey | Powers AI Mode |

Open a terminal (Command Prompt / PowerShell on Windows, Terminal on Mac) and check Node:

```bash
node -v    # should print v20 or higher
```

---

## 1. Unzip and install

```bash
cd dedro/app
npm install
npx expo install --fix     # lines package versions up with your Expo SDK
npm install -g supabase eas-cli
```

✅ **Check:** `npm test` prints `pass 8`.

---

## 2. Create the Supabase project

1. supabase.com → **New project**. Pick a region near your users (e.g. Mumbai `ap-south-1`). Save the database password somewhere safe.
2. Wait for it to finish setting up (~2 minutes).
3. **Project Settings → API**: copy the **Project URL** and the **anon public** key. You need them in step 5.
   - ⚠️ Never copy the **service_role** key into the app. It bypasses all security.

### Put the database tables in

From the `dedro` folder (not `dedro/app`):

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF   # the ref is in your project URL
supabase db push                                # creates every table, rule and storage bucket
```

✅ **Check:** In the Supabase dashboard → **Table Editor**, you see `companies`, `posts`, `jobs`, `events`, `notifications` and the rest. Each one shows **RLS enabled**.

### Turn on login settings

**Authentication → Providers → Email**: keep it enabled. Turn **Confirm email** ON for a public launch, so people must own the email they sign up with.

**Authentication → URL Configuration**: set Site URL to `dedro://` so password-reset emails open the app.

**Authentication → Rate Limits**: leave the defaults on. They slow down password-guessing bots.

### Turn on live chat

**Database → Replication** (or **Publications → supabase_realtime**): enable the `messages` table so chats update instantly.

---

## 3. Make yourself the first admin

Admins approve companies, verify them, review pitches and read support tickets. This can only be done from the dashboard — the app itself can never make anyone an admin.

1. Sign up once in the app (after step 5) or in **Authentication → Users → Add user**.
2. **SQL Editor** → run (put in your email):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

### How admins approve a company (for now, from the dashboard)

```sql
-- see who is waiting
select id, name, contact_email, created_at from public.companies where status = 'pending';

-- approve (and verify, once you have checked their documents)
update public.companies set status = 'approved', verified = true where id = 'COMPANY-ID';

-- make an event "Trending" or a DEDRO Special
update public.events set is_trending = true where id = 'EVENT-ID';
```

---

## 4. Deploy the two server functions

These run on Supabase's servers, so secret keys never sit inside the phone app.

```bash
# from the dedro folder
supabase secrets set GEMINI_API_KEY=...                  # optional, enables AI Mode
supabase secrets set CRON_SECRET=$(openssl rand -hex 24)   # any long random string; write it down
supabase secrets set NEWS_FEEDS="https://feed-one.example/rss,https://feed-two.example/rss"

supabase functions deploy ai-assistant
supabase functions deploy news-ingest --no-verify-jwt
```

**About news feeds:** choose RSS feeds you are allowed to republish summaries from (many publishers allow headlines + short summaries with attribution; check each one's terms). The app shows a short summary and the source name inside DEDRO, with no redirect.

### Run the news job every morning

**SQL Editor** (needs the `pg_cron` and `pg_net` extensions — enable them under **Database → Extensions**):

```sql
select cron.schedule('dedro-daily-news', '30 1 * * *',   -- 07:00 IST every day
$$ select net.http_post(
     url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/news-ingest',
     headers := jsonb_build_object('x-cron-secret', 'THE-CRON-SECRET-YOU-SET', 'Content-Type', 'application/json')
   ) $$);
```

✅ **Check:** run the job once by hand and look at **Table Editor → news_articles**:

```bash
curl -X POST https://YOUR-PROJECT-REF.supabase.co/functions/v1/news-ingest -H "x-cron-secret: THE-CRON-SECRET"
# → {"inserted": N}
```

---

## 5. Connect the app to your project

```bash
cd app
cp .env.example .env
```

Open `.env` and paste the **Project URL** and **anon public** key from step 2.

Also edit `app/app/support.tsx` and replace `support@your-domain.example` with your real support email.

### Try it on your phone

```bash
npx expo start
```

Scan the QR code with **Expo Go**. Sign up, register a test company, approve it from the SQL editor (step 3), post an ad, follow it, send an investment interest, and check that **notifications** appear for the company owner.

✅ **Check:** every number in the app starts at **0** and only changes when you add something.

---

## 6. Build the Android app

```bash
cd app
eas login
eas init                       # links the project to your Expo account
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR-PROJECT.supabase.co --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value YOUR-ANON-KEY --visibility plaintext
# same two for --environment preview if you build test APKs

eas build --platform android --profile preview      # installable .apk for friends/testers
eas build --platform android --profile production   # .aab file for the Play Store
```

EAS creates and stores your app-signing key for you. **Do not lose access to your Expo account** — Play Store updates must be signed with the same key.

**App icon:** before the production build, add a 1024×1024 PNG icon (`app/assets/icon.png`) and a foreground image for Android (`app/assets/adaptive-icon.png`), and reference them in `app.json` as `"icon"` and `"android.adaptiveIcon.foregroundImage"`.

---

## 7. Publish on Google Play

1. **Play Console → Create app**: name `DEDRO`, type *App*, *Free*.
2. **Set up your app** checklist — Google will ask for:
   - **Privacy policy URL** (required). It must say what you collect: name, email, phone, profile details, uploaded images and PDFs, investment records users type in, messages. Host it on any public web page.
   - **Account deletion**: Google requires a way to request account deletion, both in the app and on a web page. Until an in-app delete button exists, point users to the support email and delete them from **Authentication → Users**.
   - **Data safety form**: declare the data above; data is encrypted in transit (HTTPS); users can request deletion.
   - **Financial features declaration**: DEDRO shows investment information. Answer honestly that the app does **not** process payments or trades.
   - Content rating questionnaire, target audience (18+ is the safest choice for an investment app), store listing text, screenshots (at least 2 phone screenshots), feature graphic 1024×500.
3. **Testing → Closed testing**: upload the `.aab` from step 6. New personal developer accounts must run a closed test with a minimum number of testers for a minimum number of days before production is unlocked — the Play Console shows the current rule for your account.
4. After testing, **Production → Create release** → upload the same or newer `.aab` → **Send for review**.

To send later builds straight from your computer: create a Google Cloud service account with Play Console access, save its JSON as `app/play-service-account.json` (it is git-ignored — never commit it), then `npm run submit:android`.

---

## 8. Before you invite real users — legal

**Get advice from a lawyer in India before switching on Invest & Earn for the public.** Inviting the general public to invest in unlisted companies is regulated (for example, rules on private placements and on crowdfunding-style platforms). DEDRO avoids handling money, but connecting the public with companies seeking investment may still need registrations, disclaimers or limits. This guide is not legal advice.

---

## Updating the app later

| Change | Command |
|---|---|
| Database change | add a new file in `supabase/migrations/`, then `supabase db push` (never edit the old file) |
| Server function | `supabase functions deploy <name>` |
| App screens | `eas build --platform android --profile production`, then upload in Play Console |

## If something goes wrong

| Symptom | Likely cause |
|---|---|
| App crashes on start: *"DEDRO is not configured"* | `.env` missing, or EAS env variables not set for that profile |
| Sign up works but nothing appears | Email confirmation is on — check the inbox |
| *"new row violates row-level security"* | Working as designed: the user isn't allowed to do that (e.g. company not approved yet) |
| AI Mode says unavailable | `GEMINI_API_KEY` secret missing, or function not deployed (the app shows the exact reason) |
| News is empty | `NEWS_FEEDS` not set, or the cron job hasn't run yet |
| Chat doesn't update live | Realtime not enabled on `messages` (step 2) |
