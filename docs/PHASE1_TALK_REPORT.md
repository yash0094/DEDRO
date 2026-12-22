# Ecosystem Phase 1: Talk (EXCHANGE and SOCIAL), report

Branch `ecosystem`, 22 December 2026. **Not live.** The live site (`main`) is unchanged.
To go live it needs, in this order: the `readiness` update (0007 to 0015) and the `prelaunch` update (0016) run on the live database, then this update (0017, first written as 0016), then "publish".

## What is new

| Feature | Where people find it | Database |
|---|---|---|
| Group chats with your connections (up to 256 people): owner, admins, add and remove people, only-admins-post, mute, leave; the owner hands over when leaving | Messages → **New group**; groups listed under **Groups** on Messages | `conversations`, `conversation_members`, `group_messages`, `create_group`, `add_group_members`, `remove_group_member`, `leave_group`, `set_group_role`, `my_groups` |
| Reply to a message (quoted above the answer; tap the quote to jump to it) | ⋯ next to every message → Reply | `reply_to` on both message tables |
| Six reactions (👍 ❤️ 😂 🎉 🙏 👀), tap a chip to take yours back | ⋯ → the emoji row | `chat_reactions` |
| Files and photos up to 15 MB (photos, PDF, Word, Excel, PowerPoint, text, CSV, audio, video) | + in the writing bar → File or photo | private bucket `chat-files`; links last one hour |
| Voice messages (up to 1 minute) and video messages (up to 30 seconds), recorded in the browser | + → Record a voice message / Record a video message | same bucket; `file_seconds` |
| Polls in group chats: 2 to 10 answers, one or several, optional closing time | + → Poll | `chat_polls`, `chat_poll_votes`, `send_chat_poll`, `vote_chat_poll` |
| Search your own messages (one-to-one and groups) | Messages → Search messages | `search_my_messages` |
| Delete your own message for everyone; group admins can delete any message in their group | ⋯ → Delete | delete rules on both tables; files are queued for deletion |
| Report a chat message; the words are copied into the report, because DEDRO's team cannot read private chats; admins can remove it | ⋯ → Report; Admin → Reports → Remove message | `reports.excerpt`, `admin_remove_reported_message` |
| Private communities: everybody sees the name, only members read; people ask to join, the owner or a moderator lets them in | Communities → Create a community → Private; community page → Ask to join / Let in | `visibility`, `community_requests`, `answer_join_request` |
| Topics on communities, with filter chips | Communities | `topic` |
| Company channels: only the company's team (and moderators) start discussions; members reply; the channel's members (up to 500) are told about each new discussion | Company page → **Open a channel** (owner, approved companies) / **Channel** | `company_id`, `create_company_channel`, `tell_channel_post` |
| Group chats count towards the membership plan (5 / 20 / 100) | Membership limits | entitlement `group_chats` |

## What was kept exactly as it was

- No protected file changed: theme, fonts, colours, shared components, header, bottom bar, sidebar, mode switch, logo, tabs, More menu, wording file, app settings and pictures. `node scripts/preserve-check.mjs` passes.
- Every existing label: a fresh staging copy compared with the baseline of 6,197 labels on 91 screens in 4 environments lost **0**.
- The Messages screen keeps its title "Messages", its line "Direct chats with your connections." and its empty text. The one-to-one chat keeps "Message", "Write a message", "Send", "Show earlier messages", "Seen", "Sent", "No messages yet. Say hello." and the same bubble colours and corners. The new parts use DEDRO's existing buttons, sheets, chips and colours.
- Nothing was removed and no data is changed by the update. 0017 only adds tables, columns, rules and functions.
- The new controls were named so that the older browser tests still find the message box by its name.

Existing files changed (8): `app/app/admin.tsx`, `communities.tsx`, `community/[id].tsx`, `company/[id].tsx`, `messages/[id].tsx`, `messages/index.tsx`, `app/src/lib/supabase.ts` (new error sentences only), `app/src/lib/upload.ts` (deleting your account also deletes your chat files). Plus `render.yaml` (below).

## Security

- Every rule is in the database, not only on the screen: people outside a group cannot read, write or react in it, even with its exact address; a guest can read only; only connections can be added; blocked people's messages are hidden; reply and file must belong to the same chat; files must be in the sender's own folder and can only be opened by people who can read the message. Rate limits: 100 group messages, 300 reactions per hour, 30 join requests per day.
- Admins cannot read private chats. They see only the copied words of a message somebody reported, and moderators do not see those.
- The access matrix now has 11 more actions (400 cells, all as intended).
- `render.yaml`: the Permissions-Policy header now allows the microphone and camera for DEDRO's own pages only (`(self)`), which voice and video messages need. No other site or frame may use them.

## Tests (all on 22 December 2026)

| Test | Result |
|---|---|
| Database rules for 0017 (`supabase/tests/exchange.mjs`) | 109 passed, 0 failed |
| All other database suites (18) | all passed; money 2,006; attacks 43 of 43 defended |
| Access matrix on staging | 400 as intended, 0 not |
| New browser journeys (`e2e-staging/exchange.spec.ts`), real screens on the staging copy | 10 of 10 passed |
| Baseline comparison, 4 environments | 0 labels lost |
| Unit tests | 248 passed (4 new for chats) |
| Older staging browser suites, mock browser suites | see the final note in the reply / CI |

The browser journeys cover: starting a group, writing, replying, reacting, a poll with votes from two people, a text file, a voice message recorded with the browser's pretend microphone and played by another member, an outsider refused when opening the file, search jumping to the message, only-admins-post refused by the database, leaving, a one-to-one reaction, a report and an admin removing the message, a reply and a photo in a one-to-one chat, a private community request let in, a company channel where a member may reply but not start, and a guest without the New group button.

## Not done or not tested (honest list)

- **New messages arrive by asking every 4 to 5 seconds**, not instantly. Supabase Realtime cannot be tested on the private staging copy, so it was not switched on.
- **Recording voice and video works on the website.** The phone app shows "Voice and video messages can be recorded on the website for now." Playing them back in the phone app opens the file.
- Recording a **video** message was not tested by the browser tests (voice was; both use the same recording code). Sending a video file was not tested either.
- Message search finds words, not meaning; it covers your newest messages first (up to 30 results).
- No typing indicators, read receipts per group member, forwarding, editing a sent message, or pinned messages.

## Simulated

Nothing in Phase 1 is simulated: chats, files and communities are real features on the database. Money stays demo money everywhere.

## Outside services needed

None new. Files use the existing Supabase storage (free plan: 1 GB in total for all files). At 15 MB per file the 300-file / 150 MB per person limit applies across all of a person's files.

## How to put it live (when you say "publish")

1. Run `step11_update.sql` (0007 to 0015) and `step14_update_0016_prelaunch.sql` (pre-launch) if not done yet, then `step15_update_0017_group_chats.sql`, in Supabase → SQL Editor. Each shows a table where every line says "done".
2. Merge `ecosystem` (which contains `readiness` and `prelaunch`) into `main`. Render deploys by itself.
