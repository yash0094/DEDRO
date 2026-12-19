# DEDRO Product Build (19 Dec 2026)

Backup of the previous live code: branch `backup-pre-product-build` (commit a010a85).
To roll back: point `main` at that branch and Render redeploys it.

## What changed (frontend only)
- Design system in `src/theme.ts` and `src/components/ui.tsx`: colours, radii, 4-point spacing, tabular numbers,
  breakpoints (tablet 600, desktop 1024, max width 1120). Components: Screen, PageTitle, SectionHeader, Card, StatTile,
  ListRow, Button (primary, secondary, danger, light), Field, Chip, Segmented, Badge, Notice, Empty, Loading, ErrorText.
- App bar with a vector DEDRO mark (`Logo.tsx`); bottom bar order Portfolio, Home (centre, default), Profile.
- Opening screen: mark, spelled-out word, Tap to enter, Sound on/off, Skip. Sound plays only after a tap
  (web: chime made in the browser; phone: "Welcome to DEDRO" voice). Shown once per launch / browser visit.
- Sign-in restyled. Login functions and the Cloudflare check are untouched.
- Home dashboard (`HomeDashboard.tsx`) reads the database: name, wallet balance, investments, unread notifications,
  applications in progress, open jobs, upcoming events, newest companies, recent notifications. Only the market strip
  is simulated, and it is labelled.
- Portfolio: range chips, chart/table toggle, CSV export of recorded holdings, allocation, solid wallet card.
- Chart: y-axis with three grid lines, month axis, touch/hover tooltip.
- Profile: identity card, Your/Public view, profile-strength checklist, verification (identity = demo wallet KYC).
- Discover hub (`/discover`) with 10 categories. Live lists with search, filter, sort: Businesses, Careers, Events,
  Investors. Ventures, Marketplace, Partnerships, Academy are labelled demo pages.
- Bug fix: nested text crashed pages on the website (for example Premium). Caused by the earlier font patch.

## Not changed
- `supabase/` (12 migrations, 37 tables, RLS on every table, 93 policies, 60 functions, 25 triggers, edge functions,
  attack tests): byte-identical to the backup.
- `src/lib/supabase.ts`, `src/lib/auth.tsx`, `Captcha.tsx`, `Captcha.native.tsx`, `eas.json`, `render.yaml`,
  `.github/`, `scripts/`: byte-identical (sha256 checked, 36 files).
- No new tables, no schema changes, no new npm packages, no payment code.

## Checks run
- TypeScript full type check: pass. Unit tests: 16/16. Web build (Render's command): pass. Secret scan: 8/8.
- Every screen rendered in a headless browser at phone width (and Home/Portfolio at desktop width) with a fake session.

## Not verified (needs a real device or the live database)
- Real sign-in, Cloudflare check, database reads/writes, wallet actions, AI functions.
- SQL attack tests against the live database (files unchanged, but not re-run).
- Android build and on-phone look.

## Still to build
Desktop sidebar, command palette (Ctrl+K), company/personal switch, skills on profile (needs a database column),
PDF reports, full Studio/Research/Messages/Careers employer tools, real Ventures/Marketplace/Academy (need tables).

## Website update (19 Dec 2026, later)
- Public landing page `/welcome`: hero, illustrated preview (labelled), features, how it works, security, FAQ, footer.
  Signed-out website visitors start here; the phone app still opens straight to sign-in. Signed-in users are sent to Home.
- Desktop sidebar (website, 1024 px and wider): Home, Portfolio, Profile, Discover, Notifications, then each section folding open.
  The bottom bar is hidden on desktop only.
