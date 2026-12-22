#!/bin/bash
# Creates the next numbered migration with the safety guard already in it.
# Usage: bash scripts/new-migration.sh short_name      e.g.  bash scripts/new-migration.sh add_resume_column
set -e
cd "$(dirname "$0")/.."
name="$1"
case "$name" in ""|*[!a-z0-9_]*) echo "Give a short name using only a-z, 0-9 and _ (example: add_resume_column)" >&2; exit 1;; esac
last=$(ls supabase/migrations/*.sql | sort | tail -1 | sed -E 's#.*/([0-9]{4})_.*#\1#')
n=$(printf "%04d" $((10#$last + 1)))
f="supabase/migrations/${n}_${name}.sql"
cat > "$f" <<SQL
-- =============================================================================
-- Migration $n: $name
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do \$\$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '$(printf "%04d" $((10#$n - 1)))') then
    raise exception 'Run the earlier migrations first: this database is not at $(printf "%04d" $((10#$n - 1))) yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '$n') then
    raise exception 'Migration $n was already applied. Nothing was changed.';
  end if;
end \$\$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----
-- Every new table needs: row level security, its rules, the three guest rules, and written permissions, for example:
--   grant select, insert, update, delete on public.my_table to authenticated;
--   create policy "second step" on public.my_table as restrictive for all to authenticated using ((select public.second_step_ok())) with check ((select public.second_step_ok()));
-- Every new function needs: revoke all ... from public, anon;  grant execute ... to authenticated;  (Supabase no longer opens them by itself)


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('$n', '$name');
SQL
echo "Created $f"
echo "Next: edit it, then run: bash scripts/build-schema.sh"
