-- Creates app_owner (schema owner, runs migrations) and app_rw (runtime read/write only).
-- Passwords here are local-development placeholders only.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_owner') THEN
    CREATE ROLE app_owner WITH LOGIN PASSWORD 'app_owner' CREATEDB;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rw') THEN
    CREATE ROLE app_rw WITH LOGIN PASSWORD 'app_rw';
  END IF;
END
$$;

-- Allow app_owner to own and manage the public schema and create extensions in local dev.
ALTER DATABASE es2_transit OWNER TO app_owner;
ALTER SCHEMA public OWNER TO app_owner;
GRANT ALL PRIVILEGES ON DATABASE es2_transit TO app_owner;
GRANT ALL ON SCHEMA public TO app_owner;

-- Runtime role: connect + usage only; no CREATE, no TRUNCATE, owns nothing.
GRANT CONNECT ON DATABASE es2_transit TO app_rw;
GRANT USAGE ON SCHEMA public TO app_rw;

-- Default privileges so tables/sequences created later by app_owner are usable by app_rw.
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
ALTER DEFAULT PRIVILEGES FOR ROLE app_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_rw;

-- Do not create extensions here. The first migration creates citext as app_owner (it is a
-- trusted extension); creating it here makes `prisma migrate dev` report drift and ask for a reset.
