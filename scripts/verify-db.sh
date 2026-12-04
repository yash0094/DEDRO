#!/usr/bin/env bash
# Applies the migration to a throwaway local Postgres 15+/16 (with a small
# Supabase shim) and runs the security checks. Every line should say PASS.
# Usage: PGHOST=localhost PGPORT=5432 PGUSER=postgres ./scripts/verify-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=dedro_verify_$$
psql -q -c "create database $DB"
trap 'psql -q -c "drop database if exists $DB"' EXIT
psql -q -d "$DB" -v ON_ERROR_STOP=1 -f supabase/tests/local/supabase_shim.sql -f supabase/migrations/20261130000000_init.sql -f supabase/migrations/20261201000000_indexes.sql -f supabase/migrations/20261202000000_safety.sql -f supabase/migrations/20261203000000_ideas.sql -f supabase/migrations/20261204000000_ai_quota.sql -f supabase/migrations/20261205000000_admin_review.sql
psql -q -d "$DB" -At -f supabase/tests/local/security_checks.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E '^(PASS|FAIL)' | tee /tmp/dedro_checks.txt
! grep -q '^FAIL' /tmp/dedro_checks.txt
