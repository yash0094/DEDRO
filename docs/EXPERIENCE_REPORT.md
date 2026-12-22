# Premium experience layer, report (22 December 2026)

Answer to the "Premium technology experience and Quantum Nexus enhancement" prompt (16:27). Branch `experience`, built on `prelaunch`. **Not live.**

## What I found first (the audit)

DEDRO already had most of an experience layer: screens fade and rise in (220 ms), buttons react to hover and press (slight scale), numbers count up, loading shimmers, sheets slide or fade in, charts show the exact value under the pointer, a cyan focus ring for keyboard users, cyan text selection, and an "Reduce motion" switch in Appearance. So the work below adds only what was missing, and changes nothing at rest.

The prompt mentions "Tap to Enter, Skip and sound-toggle" on the opening. The current opening has **Tap to enter** (the whole screen, named "Enter DEDRO"), and the intro sound plays on that tap when sound is on in Settings. There is **no separate Skip button or sound switch** on it, so none was added (that would be new wording on the opening).

## 1. What was added

| Area | What |
|---|---|
| Opening | About 2.4 seconds instead of about 4.2 (measured from opening the page: 2.9 to 3.1 s instead of 4.7 s, page loading included). A soft white band and a thin cyan one pass through the crystal mark once, and the halo brightens with them. The mark, the word, the tagline, the tap to enter and the sound work as before. Once per visit, as before |
| Reduced motion | DEDRO now also follows the system's "reduce motion" setting (phone or computer) until the person chooses in Appearance. On the website every small movement then stops |
| Presses and hovers (website) | Opacity, scale, colour and border changes ease in over 140 to 220 ms instead of jumping. Primary buttons get a soft cyan light under the pointer |
| Keyboard | "/" opens Search from anywhere (or the page's own search box), except while typing or when a sheet is open |
| Charts | When the numbers change, the line settles in over 380 ms instead of jumping |
| AI | Three breathing dots while an answer is written. Every AI answer is labelled "AI suggestion · not checked by DEDRO", so answers are never mistaken for checked facts |
| One timing for all movement | `src/lib/motion.ts` (120, 180, 260, 380 ms; one easing) for new and future work |
| No empty moments | Since the first visit now loads screens in parts, every screen is fetched quietly once the first screen is up (tabs and the most used first; all 102 files in about 2 s on the staging copy), so switching modes or opening a screen never shows an empty page. The every-button test found two such moments (More, and Complaints from Contact) before this fix |

Not added, on purpose: haptics (needs a new package, `expo-haptics`; it belongs with the phone build), toast messages (DEDRO shows results in place; toasts would be new wording and a new pattern), more effects on cards (the prompt asks for restraint, and cards already have depth through their surfaces).

## 2. Screens and components changed

Opening (`AnimatedSplash.tsx`), every button (through `ui.tsx` and the web layer), every chart (`LineChart.tsx`), the AI page (`app/ai.tsx`). Everything else reacts through the web layer without its file changing.

## 3. Files

New: `src/lib/motion.ts`, `src/lib/webPolish.ts`, `e2e-staging/experience.spec.ts`. Changed: `src/components/AnimatedSplash.tsx`, `src/components/LineChart.tsx`, `src/components/ui.tsx` (one invisible marker on primary buttons, recorded in `APPROVED_CHANGES.md`), `src/lib/prefs.ts`, `src/lib/auth.tsx` (loads the web layer), `app/ai.tsx`.

## 4. Dependencies

None added. Everything is React Native's own animation and plain CSS.

## 5. Performance

No new download (the CSS is about 1.2 KB inside the existing program). Animations use opacity and transform only (GPU-friendly), the light passes once, nothing loops except what looped before. The opening is shorter, so people reach DEDRO about 1.7 seconds sooner.

## 6. Accessibility

Reduced motion is respected from the system and from Appearance. The keyboard focus ring is unchanged. The thinking dots are hidden from screen readers; "Thinking…" stays readable and is announced. The AI label is plain text. Contrast of resting screens is unchanged.

## 7. Tests (22 December, staging copy, real Chrome)

| Test | Result |
|---|---|
| Resting screenshots, 18 screens × (phone member, desktop founder), before and after | at most 0.07% of pixels differ; two captures of the same build differ by up to 0.19%, so no visible change |
| Experience tests (opening time, tap to enter, reduced motion, hover light, "/") | 5 of 5 passed |
| Mock browser tests | 70 of 70 passed |
| Small code tests | 244 passed |
| Baseline of 6,197 labels on 91 screens in 4 environments | 0 lost |
| Older staging suites | pre-launch and experience 11 of 11, every screen 6 of 6, 50 people 24 of 24, journeys 16 of 16, launch 23 of 23 |
| Every button as 4 kinds of people | 2,862 presses, 1 problem (an empty moment on the first press, about a second after opening; fixed, see the pre-launch report) |

## 8. Outstanding

- Not tested on a real Android phone, Safari or Firefox (needs you; `docs/TEST_CHECKLIST.md`).
- The phone app gets the opening, reduced motion, chart and AI label changes; the hover light, the easing, the breathing dots and "/" are website-only (on phones the dots are still).

## 9. Preserved

Logo, brand, theme, colours, typography, wording and labels, navigation and its order, layouts and spacing, features, business logic, membership plans and prices, modes, permissions, routes and the database: unchanged. All demo money stays labelled as simulated.
