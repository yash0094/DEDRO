#!/bin/bash
# Builds ONE file to paste into Supabase › SQL Editor: schema + make-admin + starter ideas + a check.
# Usage: ADMIN_EMAIL=you@example.com bash scripts/make-setup-sql.sh > dedro-setup.sql
# The email goes only into the generated file (not into git). Do not commit the output.
set -e
cd "$(dirname "$0")/.."
: "${ADMIN_EMAIL:?Set ADMIN_EMAIL, e.g. ADMIN_EMAIL=you@example.com}"
case "$ADMIN_EMAIL" in *\'*|*\;*|*" "*) echo "That email looks wrong" >&2; exit 1;; esac
cat supabase/schema.sql
cat <<SQL

-- =============================================================
-- Make the admin (sign in to the app once with this email FIRST, then run this file)
-- =============================================================
update public.profiles set role = 'admin' where id = (select id from auth.users where lower(email) = lower('$ADMIN_EMAIL'));

-- =============================================================
-- Starter ideas and communities
-- =============================================================
SQL
cat supabase/seed-ideas.sql
cat <<'SQL'

-- Check: should show your email with role admin
select u.email, p.role from public.profiles p join auth.users u on u.id = p.id where p.role = 'admin';
SQL
