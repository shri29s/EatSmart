# EatSmart Monitoring (Metabase)

## 1. Prerequisites (`EatSmartBackend`)

1. Apply database migrations (creates `plans`, `llm_calls`, `user_llm_daily`, `user_events`, `receipt_items`, `nutrition_facts`):
   ```bash
   cd ../EatSmartBackend
   uv run alembic upgrade head
   ```
2. On PostgreSQL, create the read-only Metabase role (`sql/metabase_ro.sql`):
   ```bash
   psql "$DATABASE_URL" -f sql/metabase_ro.sql
   ```

## 2. Start Metabase

```bash
cp .env.example .env
# Edit .env to set a strong MB_DB_PASS
docker compose up -d
```

- **Metabase**: http://localhost:3000 (backed by `metabase_db` Postgres 16)

## 3. Metabase Dashboards

Connect your Postgres database in Metabase (**Admin → Databases**) using `metabase_ro`, then run `python setup_metabase.py --update` (reads `MB_ADMIN_EMAIL` and `MB_ADMIN_PASSWORD` from `.env`) to create/update the unified **EatSmart Monitoring** tabbed dashboard, or create cards manually from the SQL files in `dashboards/metabase/`:
- `01_llm_cost.sql`
- `02_product_usage.sql`
- `03_products.sql`
- `04_pipeline_quality.sql`
