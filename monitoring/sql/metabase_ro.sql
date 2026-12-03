-- Read-only Postgres role for Metabase.
-- Run in Neon SQL Editor (or via psql) against your database.
-- Replace 'CHANGE_ME_STRONG_PASSWORD' before executing.

CREATE ROLE metabase_ro LOGIN PASSWORD 'CHANGE_ME_STRONG_PASSWORD';

DO $$
BEGIN
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO metabase_ro', current_database());
END $$;

GRANT USAGE ON SCHEMA public TO metabase_ro;

-- Deliberately NOT granting access to users' emails, auth tables, or raw OCR text in receipts.data
GRANT SELECT ON
    user_llm_daily,
    llm_calls,
    user_events,
    receipt_items,
    nutrition_facts,
    plans
TO metabase_ro;
