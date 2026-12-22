# Founder database (update 19): what was done, 23 Dec 2026

**Status: database only. No screen uses it yet, so nothing looks different in the app.** Not published, not run on the real database.

## Added
People, departments, leave, attendance, reviews, training, salary and payroll *records* (no money moves, no tax is calculated), tasks with owners and dependencies, approvals, automations (off until switched on), announcements, meetings, support cases, stock, assets, accounts, budgets, vendors, bills, purchase orders, goals, risks, marketing, products, reminders.

## Privacy and safety fixes made to the old draft
- Ordinary employees open only their own record. Before, they could read everyone's, including HR notes and phone numbers. Planners get a names-only list.
- HR and salary access counts only when an owner, director or admin gave the role. Inviting people works as before.
- "Download my data" does not hand a non-admin the contents of new company records (for example salaries they typed).
- New company records stay with the company when a staff member deletes their own account.
- Nobody can approve their own leave, or a payroll they prepared or changed.
- A company with a locked payroll can still be deleted.
- Someone who leaves mid-month stays on that month's draft, marked "check the amount".
- Explicit permissions, the second sign-in step and read-only guests on every new table.

## Tests run
Founder 331, attack suite 43 of 43 defended, main database 342, money 2006, migrations 77, update-file 16, and every other database suite: all passed.
Not run: on-screen (browser) tests, because no screen changed. No independent review by a second person or agent. Not tried on real Supabase.

## Found in the existing app (not changed; needs the owner's decision)
1. If a staff member deletes their account, records they typed into a company (ledger, invoices, projects, tasks, customers, legal items, documents) are deleted too.
2. "Download my data" still includes company records a former staff member typed in those older tables.

## To switch on later
Run update 19 in Supabase (file made by `node scripts/make-update-sql.mjs 0019`), after updates up to 18.
