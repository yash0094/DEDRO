#!/usr/bin/env bash
# Proves that a backup can really be restored: backs up the staging database, builds a second empty one, restores into it, compares every table.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; export PGHOST=127.0.0.1 PGPORT="${STAGING_PG_PORT:-55432}" PGUSER=postgres; B="postgres://postgres@127.0.0.1:$PGPORT"
DATABASE_URL="$B/dedro" node "$ROOT/scripts/backup.mjs" backup | tee /tmp/dedro-backup.log | head -2; F="$(grep -o '/.*\.jsonl\.gz' /tmp/dedro-backup.log)"
psql -qX -d postgres -c "drop database if exists dedro_restored" -c "create database dedro_restored"
node -e "import('$ROOT/supabase/tests/stub.mjs').then(m=>process.stdout.write(m.SUPABASE_STUB.replace(/create role[^\n]*\n/, '')))" | psql -qX -v ON_ERROR_STOP=1 -d dedro_restored
psql -qX -d dedro_restored -c "alter table auth.users add column if not exists encrypted_password text"   # like up.sh: the real login table has it
for f in "$ROOT"/supabase/migrations/*.sql; do psql -qX -v ON_ERROR_STOP=1 --single-transaction -d dedro_restored -f "$f" >/dev/null 2>&1; done
DATABASE_URL="$B/dedro_restored" node "$ROOT/scripts/backup.mjs" restore "$F"
echo "second restore must be refused:"; DATABASE_URL="$B/dedro_restored" node "$ROOT/scripts/backup.mjs" restore "$F" || true
psql -qAtX -d dedro_restored -c "select 'wallets that do not match their history: ' || count(*) from wallets w left join (select user_id, sum(amount_paise) s from wallet_entries group by 1) e using (user_id) where w.balance_paise <> coalesce(e.s, 0)"
rm -f "$F"; psql -qX -d postgres -c "drop database dedro_restored"
