#!/bin/sh
# Load database schema, base seeds, and all ordered SQL migrations.
# Single source of truth for Docker init (/docker-entrypoint-initdb.d/), CI, and db:test:setup.
#
# Connection resolution:
#   - If DATABASE_URL is set, connects via DATABASE_URL.
#   - Otherwise uses PGUSER/POSTGRES_USER (default: postgres),
#     PGDATABASE/POSTGRES_DB (default: transit_companion), plus standard
#     libpq env vars (PGHOST, PGPORT, PGPASSWORD) when present.

(
  set -eu

  if [ -n "${DB_DIR:-}" ]; then
    BASE_DIR="$DB_DIR"
  elif [ -f "/db/schema.sql" ]; then
    BASE_DIR="/db"
  elif [ -f "./db/schema.sql" ]; then
    BASE_DIR="./db"
  else
    SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
    BASE_DIR=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
  fi

  run_sql() {
    sql_file="$1"
    echo "[load-all] Applying ${sql_file}"
    if [ -n "${DATABASE_URL:-}" ]; then
      psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$sql_file"
    else
      psql -v ON_ERROR_STOP=1 \
        --username "${PGUSER:-${POSTGRES_USER:-postgres}}" \
        --dbname "${PGDATABASE:-${POSTGRES_DB:-transit_companion}}" \
        -f "$sql_file"
    fi
  }

  run_sql "${BASE_DIR}/schema.sql"
  run_sql "${BASE_DIR}/seeds/krl_bogor_seed.sql"
  run_sql "${BASE_DIR}/seeds/tj_gtfs_seed.sql"
  run_sql "${BASE_DIR}/seeds/transfers_krl_tj.sql"

  if [ -d "${BASE_DIR}/migrations" ]; then
    for migration in "${BASE_DIR}"/migrations/*.sql; do
      [ -f "$migration" ] || continue
      run_sql "$migration"
    done
  fi

  echo "[load-all] Database initialization completed."
)
