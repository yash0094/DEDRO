# How long DEDRO keeps data

| Data | Kept until |
|---|---|
| Account and everything in it | The person deletes the account (Security > Delete account) |
| Resume | The application closes (hired, not selected, withdrawn, job or company removed). The real file is deleted when the applicant next opens the app |
| Guest accounts | 30 days after last use (cleanup) |
| Read notifications | 180 days (cleanup). Unread ones stay |
| Closed support tickets | 1 year (cleanup). Open ones stay |
| Screen time (only if switched on) | 60 days (cleanup), or at once when switched off |
| KYC files | Until the account is deleted. Review later whether to delete after approval |
| App error lines (no names, no typed text) | 30 days (cleanup) |
| Admin activity log | Kept. It is the proof of what admins did |
| Membership history | With the account |

## The cleanup
It is the database function `purge_old_data()`. It does **not** run by itself.
- Easy way: sign in as admin > Admin > bottom of the page > "Run data cleanup" (tap twice). Do it about once a month.
- Automatic way (optional, later): in Supabase > Database > Extensions turn on `pg_cron`, then in the SQL Editor:
  `select cron.schedule('dedro-cleanup', '0 3 1 * *', $$select public.purge_old_data()$$);`
  The SQL Editor and pg_cron run as the database owner, so the function allows them.

## Download my data
Security > Download my data runs `export_my_data()`: every table that points at a person (`profiles.id`) is searched for rows that belong to the signed-in person. New tables are covered automatically.

- Watch history rows (`post_views`): deleted after 90 days by `purge_old_data()`. Watch time is stored only if the person switched on "Personalise from my watching".
