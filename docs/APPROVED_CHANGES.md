# Approved changes to protected files

`scripts/preserve-check.mjs` refuses a change to DEDRO's theme, shared components, navigation, menus, wording file or branding unless the file is listed here with the founder's approval.

Format: one line per file, with the file in backticks, what changes, and the date of approval. A file is put in backticks only when it is actually changed, so the guard keeps protecting it until then.

## Protected files changed so far

- `app/app.json`, 22 December 2026: one build setting, `asyncRoutes` for the website in production, so each screen's program loads when the screen is opened instead of all at once. Nothing on screen changes (no colours, words, icons, names or layout); the phone app is not affected. Asked for in the founder's master prompt of 22 December, 14:54, section 8.5 ("code splitting, lazy loading, dynamic imports").

- `app/src/components/ui.tsx`, 22 December 2026: Button gets one invisible marker (`data-dedro-glow` on primary buttons) so the website can light it softly when the pointer is over it. Its look at rest, its words, sizes and behaviour are unchanged (resting screenshots compared before and after). Asked for in the founder's premium experience prompt of 22 December, 16:27 ("if an enhancement requires modifying an established component, preserve its original behaviour and appearance while adding only the necessary premium interaction layer").
- `app/app/_layout.tsx`, 22 December 2026 (Phase 2, the approved extra sign-in step): a person who has an authenticator app sees the code screen before anything else. Nothing changes for anyone without one.

## Investor and Founder colours and screens, 23 December 2026

The founder approved the colour preview and on 23 December asked for all the work to be completed. Member looks exactly as before.

- `app/src/lib/mode.ts`: one added function (`onModeChange`) so the colour layer knows which environment is open. No behaviour changes.
- `app/src/components/ui.tsx`, `app/src/components/ModeSwitch.tsx`, `app/src/components/Header.tsx`: text on a filled accent button or badge is white in Investor and Founder mode. In Member mode it is the same dark colour as before.

## Decisions the founder approved on 22 December 2026 (ecosystem plan, used in later phases)

- The placement map in `docs/ECOSYSTEM_PLAN.md`, section 5, as proposed, including the new lines in the More menu.
- Meetings are called **"Boardroom"** on screen.
- The Search screen is titled **"DEDRO ONE"** (Phase 2, built 22 December 2026; `app/app/search.tsx` is not protected). It also finds your messages, documents, projects and tasks, and has a "Start for your company" list.
- New More-menu lines (Phase 2 to 6): Meetings (Network), Studio (Member "Work and learn", Investor "Research"), Departments, Approvals, Budgets, Payroll, Stock (Operations). The menu file (app/src/lib/nav.ts) gets its line here, in backticks, in the phase that changes it.

## Not protected, but worth knowing

- `render.yaml`, Permissions-Policy header: `camera=()` and `microphone=()` became `camera=(self)` and `microphone=(self)` (Phase 1, 22 December 2026). Voice and video messages need DEDRO's own pages to use the microphone and camera. No other site and no embedded frame may use them. The live site's headers are set by hand in the Render dashboard (see the note at the top of `render.yaml`): if Permissions-Policy is ever added there, use this value.

## Effects, second part, 22 December 2026 (asked for in the "Premium technology experience" brief, which allows adding the interaction layer to established components if their behaviour and appearance are preserved)

- `app/src/components/BottomNav.tsx`: a very short buzz when the tab changes (website on phones that support it) and the chosen tab's icon settles into place on the website. Same tabs, order, words and positions.
- `app/src/components/kit.tsx`: invisible markers so the website can lift menus and sheets, soften the page behind a dialog and let progress bars glide. Same words, sizes and behaviour.
- `app/src/components/ui.tsx` (also above): markers for card depth, loading light, empty and error states, and the buzz on primary buttons. Cards gain a soft shadow on the website; colours, sizes and words are unchanged.

Checked by comparing every word's position, size, font and colour with the live version at phone width.
- Phase 2 also: the Notifications screen's "Settings" button now opens Security (where the notification choices are) instead of Appearance.

## Founder screens, 23 December 2026

`app/src/lib/nav.ts`: five lines added under Operations in the Founder "More" menu (Departments, Approvals, Budgets, Payroll, Stock), as approved. No existing line was changed.
New screens `app/ws/[module]` and `app/ws/payroll`, new tile groups on EXECUTE and VENTURE, and a "Waiting in this company" panel on PULSE. The custom role editor offers five more areas once database update 19 is run.

## Living Universe themes, 23 December 2026

Approved by the reply "Build" after being told the themes need the Appearance screen changed.

- `app/app/appearance.tsx`: one new card, "Appearance & Themes", under the existing settings. The existing three settings and their words are unchanged.
- `app/src/components/ui.tsx`, `app/app/_layout.tsx`, `app/app/(tabs)/_layout.tsx`: screen backgrounds become see-through only while a universe is chosen; `_layout.tsx` also starts the cross-device sync of the choice.

With no universe chosen (the default for every mode) DEDRO looks as it did before.


## Cinematic opening and mode change, 23 December 2026

Approved by the reply "Approve" to the animated preview.

- Website opening screen: `app/src/components/AnimatedSplash.web.tsx` (new). The same mark, word and tagline in the same places; stars, northern lights and constellations behind them replace the floating specks and orbiting lights. Three seconds. A tap anywhere still enters and plays the intro sound; the sound switch stays in Appearance. The phone app keeps the earlier opening.
- Change of mode (from 23 December, afternoon): the existing DEDRO mark and name appear in the middle of every change. It lasts 0.7 seconds.
- Change of mode: `app/src/lib/modeTransition.ts` and `app/src/lib/cinema.ts` (new). The mode changes first; the light follows for 0.7 seconds and lets every tap through. A theme chosen for a mode keeps its colours. No screen, menu, label or navigation item changed.

## Welcome page top bar, 23 December 2026

The top "Get started" button was cut off on phones. On narrow screens the tagline beside the logo is now slightly tighter (it wraps to two lines on the smallest phones). Same words, same button.

## Mode change lasts 3 seconds, 23 December 2026

Asked for by the owner. The mode change now lasts 3 seconds, like the opening. A tap skips it (the tap does not press what is underneath). Reduce motion keeps the short still picture.

## Smoother animations, 23 December 2026

The owner reported the app fluctuating and sticking. The opening and mode change redrew the whole screen on every frame. They now paint their pictures once and only move and fade them (`app/src/lib/cinemaStage.ts`). Same look, same 3 seconds.

## App icon, 23 December 2026

Asked for by the owner ("small and fit into the app icon just like Google, Chrome"), option A Dark chosen. Same crystal logo, now smaller with space around it on the obsidian background.
- `app/assets/icon.png`: logo 56% wide on #050812.
- `app/assets/adaptive-foreground.png`: logo 42% wide, inside Android's safe circle, so no launcher shape cuts it.
- `app/assets/favicon.png`: browser tab icon, rounded square, 256 px so it stays sharp.
- `app/app.json`: the Android icon background colour `#101319` became `#050812`, the app's obsidian, so it matches.
The in-app logo (`logo-d.png`) and the opening screen are unchanged.

## Phone app: badge and link follow the mode colour, 24 December 2026

Approved by the owner's "Yes" to fixing them. In the phone app these two colours were fixed at start-up, so they stayed Member cyan in every mode. They are now read while drawing, like every other colour. Nothing else changed in these files.
- `app/src/components/Header.tsx`: the notification badge background.
- `app/src/components/ui.tsx`: the section action link ("Analyse", "See all").
Also approved with the same "Yes": the phone app's opening screen (`AnimatedSplash.tsx`, not a protected file) now has the same northern-lights opening as the website, replacing its floating specks and orbiting lights.

## Bold text everywhere, 26 December 2026

Asked for by the owner: "Make the text inside the app bold".
- `app/app/_layout.tsx`: every Text and TextInput is now at least bold (700), on the website and the phone. Text that was already bolder (800, 900) keeps its weight. Wording, sizes, colours, fonts and layout are unchanged.


## Owner-approved spacious mobile design refresh, 2 January 2027

The owner requested an enterprise-quality, spacious mobile interface, explicitly allowing changes to shared UI files while preserving DEDRO's identity and functionality. The reference apps were provided for general usability qualities only; no brand, exact layout, text, imagery or palette is copied.

- `app/src/theme.ts`: update spacing and radius tokens, use system sans-serif typography, and restore restrained separators while retaining DEDRO's obsidian, midnight and cyan palette.
- `app/src/components/ui.tsx`: increase screen padding, vertical rhythm, typography readability and touch/input dimensions.
- `app/src/components/Header.tsx`: adjust header height and touch targets.
- `app/src/components/BottomNav.tsx`: increase nav breathing room and label readability without changing tabs or order.
- `app/src/components/Hub.tsx`: improve discovery tile spacing, dimensions and text readability without changing routes or labels.
