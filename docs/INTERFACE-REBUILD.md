# DEDRO interface rebuild (19 Dec 2026)

Interface now follows the "DEDRO demo" prototype. Backend and security were NOT changed.

## Preserved (untouched)
- supabase/migrations (all SQL), supabase/tests (attack_tests.sql 17/17, security.test.sql), supabase/functions
- Auth, Cloudflare Turnstile (Captcha.tsx / Captcha.native.tsx), Gemini key handling, wallet RPCs and limits
- eas.json, app.json build config (only the background colour changed), GitHub workflows
- scripts/scan-secrets.sh passes

## Theme (src/theme.ts)
void #080C14, midnight #0D1422, slate #131C2B/#182335, blue #3978D8/#78AEF5/#24508F, text #F4F7FC/#B5C0D0/#75849A,
gain #55C99A, loss #E47C85, caution #D6B86A. Font Manrope (app/public/fonts/Manrope.ttf). Radius 14.

## Screens rebuilt
Header (D logo, search, AI, bell, all-services), All services (7 sections), Home (Dashboard/Feed, command centre, ticker),
Portfolio (Overview/Wallet/Investments), Profile (cover, Your/Public view, tabs), Notifications, Search, 20 interactive demo pages (/s/<slug>).

## Not built yet
Tap-to-enter sound intro, slide-in services panel, command palette, company/personal switch, full Studio/Research/Messages/Careers/Verification.
