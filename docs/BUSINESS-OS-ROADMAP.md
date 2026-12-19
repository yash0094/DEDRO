# DEDRO Business Operating System: status and roadmap (20 Dec 2026)

## Done in this change (frontend only, no database change)
- Home now opens with four primary options in order: Networking, Business, Finance, AI & Tools (`HomePrimary.tsx`).
- Each opens a hub (`/hub/[id]`) that groups its features. Source of truth: `src/lib/hubs.ts`. The global menu is built from the same list, so menu and hubs cannot drift apart.
- Business hub follows the lifecycle: Idea and plan, Run, Grow and fund, Sell or close.
- 24 labelled Demo pages for the lifecycle (`src/lib/demoBusiness.ts`). Fictional data, nothing saved.
- Bottom bar unchanged: Portfolio, Home, Profile. Existing backend, auth, RLS, SQL and edge functions untouched.

## Live today (real database)
Companies, posts, follows, jobs and applications, events, connections, messages, communities, ideas, pitches, campaigns, wallet (demo money), investments, notifications, AI assistant and posters.

## Demo only (needs tables, then screens wired)
Idea Lab, business plan, formation checklist, workspaces and roles, accounting and invoices, expenses, cash flow, budgets, CRM, marketing, inventory, HR, projects, documents and compliance, support, growth, cap table, exit and closure, Learning, Marketplace, Partnerships.

## Needs external services (not connected)
Payments and payroll, live market data, PDF export, document upload and vector search, background jobs for automation, multi-provider AI gateway, agents.

## Suggested next phases
1. Workspaces: `workspaces`, `workspace_members` (roles), row-level security by membership. Everything below hangs off this.
2. Accounting: double-entry `accounts`, `journal_entries`, `journal_lines` (append-only), tested calculation code; invoices and expenses post to the ledger.
3. CRM, projects, HR, documents on the same workspace tables.
4. AI: gateway edge function with provider adapters and usage tracking, then agents, then multi-agent.
5. Production environment kept separate from the demo database.

## Rules kept
No real money, no fake verification, demo data labelled, no legal or tax guarantees, DEDRO does not register companies.
