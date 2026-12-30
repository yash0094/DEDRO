# DEDRO handoff brief (written 30 December 2026)

You are continuing work on my app, DEDRO, which I built with another AI assistant. Read this whole file before doing anything.

**First reply:** tell me in simple words (1) the current state, (2) what is waiting for my decision. Do not change anything yet.

If you cannot open my GitHub code, say so plainly. Do not guess what is in it.

---

## 1. What DEDRO is

"DEDRO: The Integrated World of Business." One app where members, investors and founders meet: discover companies, follow business posts, join communities, pitch ideas, book events and founder meetups, a practice wallet and investing tools. **All money is simulated.**

Website and Android app come from the same code.

## 2. Where everything is

| Thing | Where |
|---|---|
| Live website | https://dedro.onrender.com (a JavaScript app: a simple page reader may see only "enable JavaScript") |
| Code | https://github.com/yash0094/DEDRO (private) |
| Work branch | `stage4-cinematic` |
| Live branch | `main` (Render publishes every push to it, automatically) |
| Hosting | Render static site `dedro`, service id `srv-dc6qk559fdbs73evsckg` |
| Render build | `cd app && npm install && npx expo export -p web`, publishes `app/dist`, rewrites `/*` to `/index.html` |
| Website security headers | set by hand in the Render dashboard (`render.yaml` is NOT read by the live site) |
| Database and sign-in | Supabase project `zjcppkxbucjyitfaeeil`, Singapore, free plan |
| Android builds | Expo/EAS, project `@yashwanth.n/dedro`, package `com.dedro.app` |
| GitHub Actions | checks on every push, daily database keep-alive, status check every 30 minutes, manual Android build |
| App code | Expo SDK 54, React Native 0.81, React 19.1, TypeScript, Expo Router 6 |
| My laptop | Windows, PowerShell and VS Code, code in `$HOME\DEDRO` |
| Project map | `README.md`, `docs/INDEX.md` |

## 3. State today

- **Live:** commit `1a09697` (published 25 December).
- **Work branch, NOT published:** `0002f4b` (post photos now show on Android), `924fb90` and `7765636` (all text bold), plus this brief.
- **Live database:** update `0020` (I confirmed this on 24 December).
- **Android app on my phone:** older than the photo fix and the bold text.
- **Sign-in:** email, Google, guest; Cloudflare Turnstile bot check is on. The admin account also needs an authenticator code.
- **Admin and support email:** mdq793@gmail.com.

## 4. Rules that must not be broken

### My protection rules (exact words)

> CRITICAL: EXISTING INTERFACE AND FUNCTIONALITY PROTECTION
> This project is an enhancement of the existing DEDRO application, NOT a redesign or rebuild.
> 1. Do not delete, rename, replace, hide, relocate, or modify any existing navigation item, menu option, button, feature, label, wording, setting, or workflow without my explicit written approval.
> 2. Do not change the existing Member mode interface, its navigation structure, terminology, or available options.
> 3. Do not modify the existing theme settings, theme-selection behaviour, or user preferences.
> 4. New Investor and Founder dashboards must be introduced as dedicated experiences within the existing three-mode architecture.
> 5. Add new functionality without breaking, replacing, or unnecessarily duplicating existing functionality.
> 6. Preserve the current branding, logo, application identity, account system, data, routes, and working integrations.
> 7. Before making any interface changes, inspect and document the existing interface, including every screen, menu, option, setting, and navigation path.
> 8. If a proposed enhancement requires changing an existing interface element, explain the reason and obtain my approval first.
> 9. Do not assume that a feature should be removed simply because it appears unnecessary to you.
> 10. After implementation, provide a comparison confirming that all original options and workflows remain available.
> Final rule: Add and enhance. Do not remove, rename, replace, or reorganise existing elements without explicit approval.

`scripts/preserve-check.mjs` enforces this: a protected file may change only if `docs/APPROVED_CHANGES.md` names it with my approval.

### Actions that need my yes first
Publishing (any push or merge to `main`), deploying, deleting anything, spending money, sending messages, creating accounts, posting content, placing trades. I say **"publish"** when something may go live.

### Security
- Never ask me to paste secrets into a chat, and never put them in code or git: service_role key, database password, Gemini key, Turnstile secret, Razorpay secret, EXPO_TOKEN, login tokens.
- Only the Supabase publishable (anon) key may be in the app.
- **Never run `supabase/schema.sql` or `supabase/reset.sql` on the live database: they erase everything.** Database changes are new numbered files in `supabase/migrations/`, and I run them myself in the Supabase SQL editor.
- Every table has row-level security. Keep it that way.
- No Aadhaar, Director ID or other ID numbers anywhere.
- No real payments or banking. No fake "live" market data: label it simulated or historical. No investment advice.
- AI features may only draft or explain. They must never pay, approve payroll, dismiss staff or change legal records.
- Security and load tests run only against my own app, read-only on the live site.
- I have a second personal account that owns the four startup posts. Never write its address into GitHub files.
- No paid services until mid-January 2027.

## 5. How I like to work

- I have no coding background. Explain like to a child. Keep answers short and structured.
- For every build, say **what** it is, **why** it is needed and **how** it works.
- Plan the steps yourself, find the root cause, and for a small fix also suggest the bigger version.
- Test before saying "done": run it, try edge cases, look at it. Say what you could not test.
- Every command must say where to run it: **PowerShell** or **VS Code**.
- After changing DEDRO, give me the live site link and the GitHub link.
- The Android build comes last. Do not keep suggesting it.
- When something repeats (cleaning code, updating docs), offer to make it a routine.
- Follow my instructions exactly. Challenge me if I am wrong.
- Read `docs/PRODUCT.md`, `docs/DESIGN.md` and `docs/SECURITY.md`. **They do not exist yet: offer to create them.** (A root `SECURITY.md` exists.)
- When I ask for ideas about presenting DEDRO, remind me: award User, Investor or Founder badges to testers, and track usage from the start (told to them up front) to reward the most active.

## 6. Decisions already made

**Look**
- Obsidian and midnight blue with electric cyan accents, white/silver text. All text in Times New Roman (serif on Android), all bold.
- Logo: crystal interlocked hexagon. "This logo only".
- No borders or divider lines. Opening screen shows only logo, name and tagline.
- Each mode has its own colour identity: Member "Arctic Aurora" (cyan/teal), Investor "Stellar Precision" (blue/silver), Founder "Nebula Quantum" (violet). Looks expensive through restraint, no heavy glow or neon. Profit green and loss red are the same everywhere.
- Cinematic 3-second opening and mode switch; tap skips; "reduce motion" shows a still picture.
- App icon: dark option A (small logo on obsidian).

**Product**
- Three modes, each with exactly four bottom tabs:
  - Member: CORE, CIRCLE, EXPLORE, CREDO
  - Investor: INTEL, DEALS, CAPITAL, CREDO
  - Founder: PULSE, VENTURE, EXECUTE, CREDO
- At sign-up people pick User, Investor or Founder and give only role-specific details.
- Five priority features, reachable in 1 to 2 taps: Events, DEDRO Special founder meetups, idea pitching, contact and support, wallet.
- New companies start as "pending" until the admin approves them.
- A resume file is deleted when its job application closes.
- Usage/screen-time sharing is opt-in only.
- Push notifications come with a later Android build. Investor KYC only when real money starts.

## 7. What has been built

- Full rewrite from my prototype (December 2026): new database, sign-in, security rules.
- Feed, posts, communities, chat, events, meetups, ideas, companies, careers, wallet (demo), admin console, second sign-in step, complaints, reviews, memberships.
- Investor and Founder dashboards, founder operations tools (payroll, stock, approvals and more, demo only), extra animated themes.
- Cinematic opening and mode switch (website and phone), new app icon.
- Android APK built and installed over USB; phone Google sign-in added and the phone bot check fixed.
- Four startup ideas posted (Kamikita Café, Vanguard Meridian, SuryaSilicon, Kavach AI): company page, community, post with AI-generated photos and hashtags, and a pitch each. Photos are in `app/public/site/startups/`. Keep the "AI-generated, idea waiting for execution" wording and the disclaimers. Vanguard Meridian is not linked to The Vanguard Group; Kavach AI is not linked to other organisations with the Kavach name.

## 8. Problems already solved (do not bring them back)

| Problem | Cause and fix |
|---|---|
| Post photos blank on Android | An image with no width draws nothing: give each photo an exact size (`app/src/components/FormatBody.tsx`) |
| Jerky animations | Redrew every frame: paint once, then only move and fade (`app/src/lib/cinemaStage.ts`, `ModeCinema.tsx`) |
| Phone app stuck on "Verifying" | Turnstile must run on a real web page: `app/public/human-check.html` in a WebView |
| APK "package invalid" on my phone | Install over USB with adb |
| Badge and link stayed cyan in other modes (phone) | Read theme colours while drawing |

## 9. Latest finding and open question

Measured 30 December on a private test copy with a simulated 4G-like connection (not the live site, not a real phone):
- Opening the app is mostly waiting for downloads (I/O-bound). Home appeared in 1.8 s, or 2.5 s with the processor slowed 4x.
- Switching tabs on a slow phone is mostly processor work (0.7 to 2.5 s).
- **Waste found:** Home repeats 21 database requests. `creator_follows`, `reactions`, `bookmarks` and `hidden_posts` are each asked 6 times.

**Waiting for my yes/no:** fix it so each is asked once (target: zero exact repeats), check every screen the same way, and add a test so it stays fixed.

## 10. Still to do

**Before the student test**
1. Badges (User/Investor/Founder) and an activity leaderboard; students are told about tracking up front.
2. Community logo and cover photo, so the four startups' photos show in their communities (show me a preview first).
3. iPhone home-screen icon (apple-touch-icon).
4. In-app feedback button that opens my Google Form (I need to give the link).

**After the student test**
5. Feedback and support dashboard: reviews, pie charts, live queries, AI-drafted replies.
6. Automatic weekly database backup.

**Checks**
7. 100-user load test and live-site attack test (after the next Android build).

**Offered, not yet answered**
- "Latest posts" section on the Investor and Founder home screens.
- A DEDRO "page not found" screen (the built-in one is not bold).

**Android build (last, when I ask).** It must include commit `0002f4b` or newer. Right after it, remind me without fail to:
- turn on leaked password protection in Supabase,
- replace any key I ever pasted into a chat,
- set up the authenticator app on a second phone.

Then re-run all security attack tests (`supabase/tests/attacks.mjs`, app e2e, `scripts/live-attack.mjs`).

**After mid-January 2027:** lawyer-checked privacy and terms, real payments, investor KYC.

## 11. Not confirmed

- AI assistant and AI poster answering on the live site.
- E-mail sending (built, not switched on).
- Whether all four startup companies are approved in the admin console.
- Database tests (`supabase/tests/`) have not been re-run recently.
- `docs/MASTER_CHECKLIST.md` dates from 22 December and is partly out of date.
- GitHub has open "dependabot" upgrade branches. Do not merge them without testing.

## 12. Testing

Last results (26 December): 268 code tests and 71 screen tests passed, protection and secret checks passed.

**PowerShell** (Windows):

```powershell
cd $HOME\DEDRO
git checkout stage4-cinematic
git pull
node scripts/preserve-check.mjs
cd app
npm ci
npx tsc --noEmit -p .
npm test
```

Screen tests. `npm run e2e` is written for Linux, so on Windows run these instead (not yet tried on Windows):

```powershell
cd $HOME\DEDRO\app
npx playwright install chromium
$env:EXPO_PUBLIC_SUPABASE_URL="https://placeholder.supabase.co"
$env:EXPO_PUBLIC_SUPABASE_ANON_KEY="placeholder"
npx expo export -p web --clear --output-dir dist-e2e
npx playwright test
Remove-Item Env:EXPO_PUBLIC_SUPABASE_URL, Env:EXPO_PUBLIC_SUPABASE_ANON_KEY
```

The private full test copy (`scripts/staging/up.sh`) needs Linux, Postgres 16 and PostgREST.

## 13. Publishing (only after I say "publish")

**PowerShell:**

```powershell
cd $HOME\DEDRO
git fetch origin
git push origin origin/main:refs/heads/backup-before-publish
git checkout main
git pull --ff-only
git merge --ff-only origin/stage4-cinematic
git push origin main
```

Then check in Render that the new deploy says "live", and open the website. If the backup branch name already exists, add the date to it.
