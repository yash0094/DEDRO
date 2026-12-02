# DEDRO

A mobile app that connects people with registered companies and startups — browse their image ads, apply for internships, follow and contact them about investing, track what you invested, join events, and pitch your own startup.

**Brand:** Royal Amethyst `#7B4FD0` on Obsidian Black `#0B0A10`.
**DEDRO never handles payments.** Users contact companies directly, then record what they invested so their portfolio can show it.

## Stack

| Part | Tech |
|---|---|
| Mobile app (Android first, iOS ready) | Expo SDK 54 · React Native · TypeScript · Expo Router |
| Login, database, files, realtime chat | Supabase (Postgres + Row Level Security + Storage) |
| AI Mode, daily news summaries | Supabase Edge Functions (Deno) → Google Gemini API |
| Builds & Play Store upload | EAS Build / EAS Submit |

## Screens

**Header (Home):** search icon top-left · `DEDRO ▾` centred (opens AI Mode) · notification bell top-right.
**Floating bottom bar (one Profile entry only):** Home · Work & Earn · Portfolio · Community · Profile.

| Screen | What it does |
|---|---|
| Home | Company stories (verified tick only when an admin verified them), one feed of image ads labelled Sponsored / Business Update / Venture / Announcement. Each ad: Follow, More details, Invest & Earn |
| Company details | Contact info, problem solved, future ventures, location + branches, established year, revenue, last year's performance, short description |
| Invest & Earn | IPO-style enquiry form → company and admins are notified. No payment |
| Work & Earn 👑 | Internship/job cards: company name, ad image, description, **Work** button → application (remote/onsite, stipend, hours, resume PDF) |
| Portfolio | Stock-style line chart (₹ by month); Invest · Profit/Loss · Invested companies (tap to switch the chart) · Following. Everything is ₹0 until the user records an investment |
| Community 👑 | Founder stories, filters All · Trending · Pitch a startup · DEDRO Special, event cards with Book a slot + Event info |
| Profile | Instagram-style bio + counts; News (in-app summaries), Calculators, Connections + chat, My companies, Support & feedback, Settings, Log out with a reason |

👑 = premium crown. It is a badge only — every feature is free for everyone for now.

## Folders

```
app/                 Expo app
  app/               screens (Expo Router: each file is a route)
  src/components/    Header, BottomNav, PostCard, StoryRow, LineChart, PremiumBadge, ui
  src/lib/           supabase client, auth, uploads, calc (+ tests), types
supabase/
  migrations/        the whole database: tables, security rules, notification triggers, storage buckets
  functions/         ai-assistant, news-ingest
  tests/             pgTAP test + local security checks
scripts/verify-db.sh run the security checks against a local Postgres
DEPLOYMENT.md        step-by-step: Supabase → phone → Play Store
SECURITY.md          what is protected, and what still needs work
```

## Quick start

```bash
cd app && npm install && npx expo install --fix
cp .env.example .env      # add your Supabase URL + anon key
npm test                  # money maths + portfolio graph
npm run typecheck
npx expo start            # scan with Expo Go
```

Full instructions: **[DEPLOYMENT.md](DEPLOYMENT.md)**.

## Not in this version (by choice)

- Videos in the feed — images only for now. The `posts` table can gain a `media_type` column later.
- In-app payments — never; by design.
- In-app admin panel — admins use the Supabase dashboard for now.
