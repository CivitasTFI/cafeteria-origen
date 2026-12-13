\set ON_ERROR_STOP on
\set ECHO none
\getenv test_password ORIGEN_TEST_DB_PASSWORD

BEGIN;

SET LOCAL password_encryption = 'scram-sha-256';
DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'origen_app') THEN
        CREATE ROLE origen_app;
    END IF;
END
$$;

ALTER ROLE origen_app
    LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    PASSWORD :'test_password';
\unset test_password

SELECT format('GRANT CONNECT ON DATABASE %I TO origen_app', current_database())
\gexec
GRANT USAGE ON SCHEMA public TO origen_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO origen_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO origen_app;

COMMIT;
