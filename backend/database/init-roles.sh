#!/bin/bash
# Creates the owner (migrations) and app (server) roles and the app and test databases.
# Runs once from /docker-entrypoint-initdb.d, or by hand as a superuser against an external Postgres.
set -euo pipefail

: "${POSTGRES_DB:?}" "${EMTS_DB_OWNER_PASSWORD:?}" "${EMTS_DB_APP_PASSWORD:?}"
PSQL=(psql -v ON_ERROR_STOP=1 --username "${POSTGRES_USER:-postgres}")

"${PSQL[@]}" --dbname postgres \
  -v owner_password="$EMTS_DB_OWNER_PASSWORD" -v app_password="$EMTS_DB_APP_PASSWORD" <<'SQL'
CREATE ROLE emts_owner LOGIN PASSWORD :'owner_password';
CREATE ROLE emts_app LOGIN PASSWORD :'app_password';
SQL

for db in "$POSTGRES_DB" "${POSTGRES_DB}_test"; do
  # the Docker image already created $POSTGRES_DB; an external server may not have
  "${PSQL[@]}" --dbname postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'" | grep -q 1 ||
    "${PSQL[@]}" --dbname postgres -c "CREATE DATABASE \"$db\""
  "${PSQL[@]}" --dbname postgres -c "ALTER DATABASE \"$db\" OWNER TO emts_owner"
  "${PSQL[@]}" --dbname "$db" <<'SQL'
ALTER SCHEMA public OWNER TO emts_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO emts_app;
ALTER DEFAULT PRIVILEGES FOR ROLE emts_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO emts_app;
ALTER DEFAULT PRIVILEGES FOR ROLE emts_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO emts_app;
SQL
done
