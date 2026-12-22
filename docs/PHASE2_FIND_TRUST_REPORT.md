# Phase 2: Find and trust, report

Branch `phase2-find-trust`, 22 December 2026. **Not live.** The live website (`main`) is unchanged.

## What is new

| Feature | Where | Database |
|---|---|---|
| **DEDRO ONE**: the same Search button and screen now also find your messages, documents, projects and tasks, and offer a "Start for your company" list (invoice or ledger entry, task or project, document) | Search; "/" or Ctrl+K on a computer | uses the existing access rules; no new one |
| **Second sign-in step for everyone** who wants it: after the password DEDRO asks for the code from an authenticator app, and the database refuses tables, files and functions until then | Security → Second sign-in step | update 0018 |
| **Choose your notifications** by kind (network, careers, business, finance, community). Account and safety notices always arrive; e-mails stay a separate choice | Security → Notifications | update 0018 |
| **Sign out my other devices** (stays signed in here) | Security | none |

## Things that behave differently

- A person with an authenticator app, **admins included**, now types the code right after the password, not later when opening Admin.
- The Notifications screen's "Settings" button opens Security (where the choices are) instead of Appearance.
- Your existing "Sign out" button already ended every session on every device. That is unchanged.
- A screen already open on a signed-out device keeps working for up to an hour (Supabase's sign-in tokens live that long).

## Not in this phase

- "New meeting" in the Start list: meetings ("Boardroom") come in Phase 6.
- A notification kind that is switched off is not kept anywhere; switching it on again does not bring old ones back.

## To go live, in this order

1. The earlier updates (step11, step14, step15) and the app versions before this one.
2. Publish this app version.
3. Right after: run `step16_update_0018_find_and_trust.sql` in Supabase > SQL Editor.

Publish first, database second: an older app has no code screen. Admin recovery and switching off: `docs/OPERATIONS.md` section 11.

## Checks

All run on the private staging copy or a throw-away database on 22 December 2026.

| Check | Result |
|---|---|
| Database suites (all, including the 27 new second-step and notification checks) | all passed |
| Attack tests | 43 of 43 stopped |
| Who may do what (two "password only with an authenticator app" users get nothing) | 630 of 630 as intended |
| New browser tests (DEDRO ONE, code screen, sign-out, notification choices) | 6 of 6 |
| Older browser tests: effects, pre-launch, launch, chats, business data, journeys | passed (one admin test updated for the new code screen) |
| Every screen opens, 6 kinds of user | 6 of 6 |
| Every existing label against the saved baseline, 4 kinds of user | nothing lost |
| Mock browser tests, small code tests, type check, preservation guard | 70 of 70, 248 of 248, clean, passed |

**Not run:** the "press every button" test (about half an hour; run it before publishing). Not tried on a real phone, Safari or Firefox, or against the live Supabase project, so the server's request check is proven only on the staging copy.
