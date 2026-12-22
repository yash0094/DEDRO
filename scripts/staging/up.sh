#!/usr/bin/env bash
# Starts a PRIVATE STAGING copy of DEDRO on this computer: a real Postgres with all migrations, the real API server (PostgREST), pretend sign-in and storage.
# It never touches the live project: it only ever talks to 127.0.0.1.
#   bash scripts/staging/up.sh            fresh database + demo data (small), then the website on http://127.0.0.1:8100
#   DEMO_SCALE=1 bash scripts/staging/up.sh   full-size demo data      DEMO_SCALE=0  no demo data
#   MIGRATE_TO=0006 bash scripts/staging/up.sh  stop at an older database version (to see what the app does before an update is run)
#   bash scripts/staging/up.sh down       stop everything
# Needs: Postgres 16 tools, Node 22, PostgREST in $POSTGREST (https://github.com/PostgREST/postgrest/releases).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; D="${STAGING_DIR:-/tmp/dedro-staging}"; BIN="${PGBIN:-/usr/lib/postgresql/16/bin}"; PGPORT_="${STAGING_PG_PORT:-55432}"
POSTGREST="${POSTGREST:-/opt/dedro-staging/postgrest}"; export PGHOST=127.0.0.1 PGPORT=$PGPORT_ PGUSER=postgres
as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
stop() { for f in gateway rest; do [ -f "$D/$f.pid" ] && kill "$(cat "$D/$f.pid")" 2>/dev/null || true; done; [ -d "$D/pg" ] && as_pg "$BIN/pg_ctl -D $D/pg -m immediate stop" >/dev/null 2>&1 || true; }
stop; if [ "${1:-}" = down ]; then echo "staging stopped"; exit 0; fi
rm -rf "$D"; mkdir -p "$D/files"; [ "$(id -u)" = 0 ] && chown postgres "$D"
as_pg "$BIN/initdb -D $D/pg -A trust -U postgres -E UTF8 --locale=C.UTF-8" >/dev/null
as_pg "$BIN/pg_ctl -D $D/pg -w -o '-p $PGPORT_ -c listen_addresses=127.0.0.1 -c unix_socket_directories=$D -c max_connections=60 -c fsync=off' -l $D/pg.log start" >/dev/null
psql -qX -v ON_ERROR_STOP=1 -c "create database dedro" ; export PGDATABASE=dedro
node -e "import('$ROOT/supabase/tests/stub.mjs').then(m=>process.stdout.write(m.SUPABASE_STUB))" | psql -qX -v ON_ERROR_STOP=1
psql -qX -v ON_ERROR_STOP=1 -c "create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator; alter role anon set statement_timeout='3s'; alter role authenticated set statement_timeout='8s'; grant usage on schema storage to service_role; drop table public.old_stuff; drop function public.old_fn(); create schema if not exists extensions; create extension if not exists pgcrypto schema extensions; alter table auth.users add column if not exists encrypted_password text;"
for f in "$ROOT"/supabase/migrations/*.sql; do v="$(basename "$f" | cut -c1-4)"; if [ -n "${MIGRATE_TO:-}" ] && [ "$v" \> "$MIGRATE_TO" ]; then break; fi; psql -qX -v ON_ERROR_STOP=1 --single-transaction -f "$f" >/dev/null 2>"$D/sql.err" || { cat "$D/sql.err"; exit 1; }; done
[ -f "$ROOT/supabase/seed-ideas.sql" ] && psql -qX -f "$ROOT/supabase/seed-ideas.sql" >/dev/null 2>&1 || true
SCALE="${DEMO_SCALE:-0.05}"; if [ "$SCALE" != 0 ] && [ -z "${MIGRATE_TO:-}" ]; then (cd "$ROOT/scripts/demo" && DATABASE_URL="postgres://postgres@127.0.0.1:$PGPORT_/dedro" node load.mjs --scale "$SCALE") > "$D/demo.log" 2>&1 || { tail -5 "$D/demo.log"; exit 1; }; fi
for f in ${LOAD_SQL:-}; do psql -qX -v ON_ERROR_STOP=1 -f "$f" > "$D/load.out" 2>"$D/sql.err" || { cat "$D/sql.err"; exit 1; }; done   # extra files, e.g. LOAD_SQL=supabase/test-data/T50.sql
SECRET="$(head -c 32 /dev/urandom | base64 | tr -d '/+=')staging"
cat > "$D/rest.conf" <<C
db-uri = "postgres://authenticator@127.0.0.1:$PGPORT_/dedro"
db-schemas = "public"
db-anon-role = "anon"
db-max-rows = 1000
db-pool = ${REST_POOL:-20}
jwt-secret = "$SECRET"
server-host = "127.0.0.1"
server-port = 3100
C
nohup "$POSTGREST" "$D/rest.conf" > "$D/rest.log" 2>&1 & echo $! > "$D/rest.pid"
DB="postgres://postgres@127.0.0.1:$PGPORT_/dedro" JWT_SECRET="$SECRET" SITE="${SITE:-$ROOT/app/dist-staging}" FILES="$D/files" AI="${AI:-off}" nohup node "$ROOT/scripts/staging/gateway.mjs" > "$D/gateway.log" 2>&1 & echo $! > "$D/gateway.pid"
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:8100/rest/v1/ && curl -s http://127.0.0.1:3100/ -o /dev/null && break; sleep 0.25; done
echo "staging ready: http://127.0.0.1:8100  (database port $PGPORT_)"
