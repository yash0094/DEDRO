#!/bin/bash
# Builds supabase/schema.sql (the "start from nothing" file) from supabase/reset.sql + every file in supabase/migrations/.
# schema.sql is GENERATED: change the database by adding a migration (bash scripts/new-migration.sh name), never by editing schema.sql.
#   bash scripts/build-schema.sh           rewrite supabase/schema.sql
#   bash scripts/build-schema.sh --check   fail if schema.sql is not what the migrations build (used by CI)
set -e
cd "$(dirname "$0")/.."
out=$(mktemp)
{
  echo "-- GENERATED FILE. Do not edit. Built by scripts/build-schema.sh from supabase/reset.sql + supabase/migrations/*.sql."
  echo "-- To change the database: bash scripts/new-migration.sh short_name, edit the new file, then bash scripts/build-schema.sh"
  echo
  cat supabase/reset.sql
  for f in $(ls supabase/migrations/*.sql | sort); do
    echo
    echo "-- ##### $(basename "$f") #####"
    cat "$f"
  done
} > "$out"
if [ "$1" = "--check" ]; then
  if cmp -s "$out" supabase/schema.sql; then echo "PASS  supabase/schema.sql matches the migrations"; rm -f "$out"; exit 0; fi
  echo "FAIL  supabase/schema.sql is out of date. Run: bash scripts/build-schema.sh" >&2; rm -f "$out"; exit 1
fi
mv "$out" supabase/schema.sql
echo "Wrote supabase/schema.sql ($(ls supabase/migrations/*.sql | wc -l) migrations)"
