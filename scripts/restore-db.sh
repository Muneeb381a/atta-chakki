# Runs inside the api container: replaces the database with one backup, all or nothing.
set -eu
url=$(printf '%s' "$DATABASE_URL" | sed 's/-pooler\././')
pg_restore --no-owner --no-privileges -f /tmp/restore.sql "$1"
{
  echo 'drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;'
  cat /tmp/restore.sql
} > /tmp/all.sql
psql "$url" -q -v ON_ERROR_STOP=1 --single-transaction -f /tmp/all.sql > /dev/null
