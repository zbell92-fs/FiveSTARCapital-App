#!/usr/bin/env bash
# Runs the schema, seed data and database checks against a throwaway local Postgres 16.
# Usage: scripts/test-db.sh   (needs Postgres 16 binaries; uses port 54329)
set -euo pipefail
PGB=${PGB:-/usr/lib/postgresql/16/bin}
D=${PGTEST_DIR:-/var/lib/postgresql/fsc-test}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
run_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
run_pg "$PGB/pg_ctl -D $D/data status >/dev/null 2>&1 || { rm -rf $D && mkdir -p $D && $PGB/initdb -D $D/data -A trust -U postgres >/dev/null && $PGB/pg_ctl -D $D/data -o '-p 54329 -k $D' -l $D/log.txt start >/dev/null; sleep 2; }"
P="psql -h $D -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "drop database if exists fsc_test" -c "create database fsc_test"
for f in "$ROOT"/supabase/test/local_shim.sql "$ROOT"/supabase/migrations/*.sql "$ROOT"/supabase/seed.sql "$ROOT"/supabase/test/checks.sql; do
  grep -q "live Supabase only" "$f" && continue  # needs Supabase-only features (pg_cron, storage)
  $P -d fsc_test -f "$f"
done
