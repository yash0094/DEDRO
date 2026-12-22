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
| Keyboard | Unchanged. "/" and Ctrl+K already opened Search on the website before this work |
| Charts | When the numbers change, the line settles in over 380 ms instead of jumping |
| AI | Three breathing dots while an answer is written. Every AI answer is labelled "AI suggestion · not checked by DEDRO", so answers are never mistaken for checked facts |
| One timing for all movement | `src/lib/motion.ts` (120, 180, 260, 380 ms; one easing) for new and future work |
| No empty moments | Since the first visit now loads screens in parts, every screen is fetched quietly once the first screen is up (tabs and the most used first; all 102 files in about 2 s on the staging copy), so switching modes or opening a screen never shows an empty page. The every-button test found two such moments (More, and Complaints from Contact) before this fix |

Second part (the brief was checked again line by line, and these were still missing):

| Area | What |
|---|---|
| Depth (website) | Cards have a thin line of light on the top edge and a soft shadow. Number tiles that can be pressed lift by 1 px under the pointer |
| Menus and sheets (website) | A deeper shadow. On wider screens the dialog rises into place and the page behind softens. Phones keep their slide |
| Loading | A band of light passes over the grey loading bars (website) |
| Empty and error states (website) | A soft cyan halo around the empty-screen icon; error messages fade in |
| Feed actions | A small pop when Appreciate or Bookmark is switched on |
| Navigation and bars (website) | The chosen tab's icon settles into place; progress bars glide to their new value |
| Price charts | A soft fade when the range or the chart type changes |
| Haptics | A very short buzz on main buttons, tab changes, Appreciate and Bookmark, on the website in phone browsers that support it (Android; iPhone browsers do not allow it). No package added. None with Reduce motion |

Not added: toast pop-ups (DEDRO has none to refine; adding them would be a new pattern with new wording), and vibration inside a phone app (needs a new package, `expo-haptics`).

## 2. Screens and components changed

Opening, the shared building blocks every screen uses (buttons, cards, number tiles, loading bars, empty and error states, sheets, progress bars), feed post cards and their action icons, bottom navigation, both chart types and the AI page. VAULT, CIRCLE, CORE and CREDO pick the effects up through these shared pieces; a screen that draws its own box instead of the shared card does not get the card shadow.

## 3. Files

All under `app/`. New: `src/lib/motion.ts`, `src/lib/webPolish.ts`, `src/lib/haptics.ts`, `e2e-staging/experience.spec.ts`. Changed: `src/components/AnimatedSplash.tsx`, `ActionIcon.tsx`, `BottomNav.tsx`, `CandleChart.tsx`, `LineChart.tsx`, `PostCard.tsx`, `kit.tsx`, `ui.tsx`, `src/lib/prefs.ts`, `src/lib/auth.tsx` (loads the web layer), `app/ai.tsx`. Test tooling: `scripts/staging/journeys.mjs` (also makes one test listing). Rolling back means returning to the live commit 265f54d.

## 4. Dependencies

None added. Everything is React Native's own animation and plain CSS.

## 5. Performance

The program grows by 8.9 KB (2.9 KB compressed), from 2,306,045 to 2,314,902 bytes. No new download. Movement uses opacity and transform, except progress bars (width) and shadows on hover. The only new loop is the light on loading bars, which exists only while something loads. The opening is shorter, so people reach DEDRO about 2 seconds sooner. Speed on a low-end phone has not been measured on a real device.

## 6. Accessibility

Reduced motion is respected from the system and from Appearance. The keyboard focus ring is unchanged. The thinking dots are hidden from screen readers; "Thinking…" stays readable and is announced. The AI label is plain text. Contrast of resting screens is unchanged.

## 7. Tests (22 December, staging copy, real Chrome)

| Test | Result |
|---|---|
| Resting screenshots, 18 screens × (phone member, desktop founder), before and after | at most 0.07% of pixels differ; two captures of the same build differ by up to 0.19%, so no visible change |
| Experience tests (opening time, tap to enter, reduced motion, hover light, one Search per "/" press, card depth, buzz) | 7 of 7 passed |
| Mock browser tests | 70 of 70 passed |
| Small code tests | 244 passed |
| Baseline of 6,197 labels on 91 screens in 4 environments | 0 lost |
| Older staging suites | pre-launch and experience 11 of 11, every screen 6 of 6, 50 people 24 of 24, journeys 16 of 16, launch 23 of 23 |
| Every button as 4 kinds of people | 2,862 presses, 1 problem (an empty moment on the first press, about a second after opening; fixed, see the pre-launch report) |

**After joining the second part (this branch, same day):** effect, pre-launch and launch tests 30 of 30, every screen 6 of 6, journeys 16 of 16, 50 people 24 of 24, small code tests 244 of 244, type check clean. The figures in the table above, including every button, are from before the second part; every button was repeated on the second part alone (branch `effects`: 2,440 presses, 0 problems).

## 8. Outstanding

- Not tested on a real Android phone, Safari or Firefox (needs you; `docs/TEST_CHECKLIST.md`).
- A phone app build gets the opening, reduced motion, the pop on actions, chart and AI label changes. Depth, shadows, hover light, easing, loading light, dots and buzz are website-only.
- The word-by-word comparison was at phone width. The second part was not compared on a desktop width.

## 9. Preserved

Logo, brand, theme, colours, typography, wording and labels, navigation and its order, layouts and spacing, features, business logic, membership plans and prices, modes, permissions, routes and the database: unchanged. All demo money stays labelled as simulated.
