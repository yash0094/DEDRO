# DEDRO: instructions for coding assistants

Read `docs/HANDOFF.md` first. It holds the current state, the owner's decisions and what is pending.

Hard rules:
- Add and enhance only. Never delete, rename, replace, hide, move or reword anything that exists without the owner's written approval.
- Never push or merge to `main` unless the owner says "publish". A push to `main` goes live.
- Ask before deleting, spending money, sending messages or posting content.
- Never put secrets in code, git or chat. Only the publishable (anon) Supabase key may be in the app.
- Never run `supabase/schema.sql` or `supabase/reset.sql` on the live database. They erase it.
- All money is simulated. No real payments.
- Test before saying done, and say what was not tested.
- The owner is not a coder: explain simply, briefly, and say where each command runs (PowerShell or VS Code).
