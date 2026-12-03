# EatSmart backend

FastAPI MVP API with Firebase authentication, SQLAlchemy storage, receipt correction, USDA matching, food scoring, reports, and account deletion. PostgreSQL is the deployment database; SQLite is provided for local development.

## Run locally

1. `uv sync`
2. Copy `.env.example` to `.env`. Set `GROQ_API`, `USDA_API`, `FIREBASE_PROJECT_ID`, and application default credentials (or `GOOGLE_APPLICATION_CREDENTIALS` pointing to a Firebase service-account file outside this repository).
3. `uv run alembic upgrade head`
4. `uv run uvicorn main:app --host 0.0.0.0 --port 8000`

`GET /health` is public. All account/receipt/report routes require a Firebase ID token. Interactive API docs are at `/docs`. No development authentication bypass is installed.

For Docker, `docker compose up --build` starts PostgreSQL and the API on port 8000, runs migrations, and preserves database data in a named volume. Supply credentials through the deployment environment; do not bake service-account files into an image. The compose database password is for local development only.

## Deploy to Vercel with Neon

1. Set `DATABASE_URL` to the Neon direct URL and `DATABASE_URL_POOLED` to its pooled URL in your local ignored `.env`. Keep Neon's SSL parameters.
2. Run `uv sync --frozen`, then `uv run alembic upgrade head` to create/update the Neon schema. Migrations prefer the direct URL; API requests prefer the pooled URL.
3. Push the backend repository and import it into Vercel with the FastAPI preset. Use the backend root and default build/output settings. Python 3.12 and `main:app` are configured in the repository.
4. Set Production environment variables: `DATABASE_URL`, `DATABASE_URL_POOLED`, `GROQ_API`, `USDA_API`, `FIREBASE_PROJECT_ID`, and `FIREBASE_SERVICE_ACCOUNT_JSON` (the full service-account JSON). Optionally set `GROQ_EXTRACTION_MODEL`. Keep server credentials out of Git and the mobile app. For browser clients, set `CORS_ORIGINS` to their origins.
5. Deploy and verify `/health`, then sign in and save a receipt to test the database and external integrations. Use an accessible production domain; Vercel deployment protection must not require a Vercel login from the mobile app.
6. Set the mobile `EXPO_PUBLIC_API_URL` to the production HTTPS URL. Reload development builds; rebuild APK/AAB releases using the corresponding EAS environment.

Vercel does not run the Docker entrypoint. Run migrations explicitly before deploying schema changes. Use a separate Neon branch/database for Preview deployments rather than sharing production data. A new Neon database starts empty; local SQLite data is not migrated automatically.

## API and states

The contract is documented in `openapi.json` and exported from `app.openapi()`. The mobile client consumes generated schema types.

`POST /receipts` extracts OCR text, automatically matches foods and returns nutrition and scores. Failed extraction is saved as `needs_review` with no invented items. `PUT /receipts/{id}/items` saves optional corrections and rematches changed foods. A profile is optional for nutrition; saved profiles supply allergy warnings. Receipts with unresolved nutrition use the legacy `confirmed` status; fully scored receipts become `scored`. Neither status implies human review. Manual match overrides must reference a stored suggestion.

Prices are **line totals**, never multiplied by quantity again. INR is the only supported MVP currency, preventing mixed-currency report totals. Unpriced items are counted and excluded. Unknown nutrition remains in an explicit unknown spend bucket. Unconfirmed receipts are excluded from reports. Weeks start Monday; months use calendar boundaries. The report end date is exclusive.

## Storage design

`users`: Firebase UID and profile. `receipts`: owner and a validated JSON snapshot of extracted/reviewed items, suggestions, scores and purchase date. `nutrition_cache`: versioned food matches keyed by a hash of the normalized item identity (brands and variants retained). The initial Alembic migration creates these tables. This deliberately compact MVP schema uses JSON instead of separate item/score tables; SQLite and PostgreSQL share the same ORM models.

Changing the profile recomputes stored allergy warnings and score snapshots. Deletion removes the Firebase identity and all user-owned records. Automatic USDA matches are shared and contain no user profile or receipt identifiers. Personal correction cache entries are isolated by a hashed user namespace and deleted with the account.

The API stores account, receipt, and nutrition-cache data in SQLAlchemy. Redis is not required.

## Verification

`uv run python -m pytest tests -q`

Tests use a separate in-memory database and mock extraction, USDA, and Firebase deletion. They cover receipt confirmation, missing data, validation, ownership, authentication, suggestions, spending, calendar boundaries, and account deletion. No external credentials or paid API calls are used.

Receipt improvements: `DELETE /receipts/{id}` removes only the signed-in user's receipt; reports are calculated from the remaining records. `POST /receipts/{id}/extract` retries an unconfirmed receipt without replacing it on failure. Set `GROQ_EXTRACTION_MODEL` to override the default `openai/gpt-oss-120b` extraction model. Damaged numeric fields remain unknown rather than discarding every item.

Food search normalizes common regional names, ranks up to 30 USDA results, and fetches full details for incomplete candidates. Nutrients come only from the selected record; missing values are never inferred from a different food. The `v3:` matching cache ignores older unversioned-expiry entries. Existing receipt snapshots retain their saved nutrition; TTL refresh applies to subsequent lookups, not historical receipts. A null `food_id` clears an incorrect match. Report scores average scored item lines, with `total_items`, `scored_items`, and `unknown_items` exposing coverage. All recorded line prices remain included even when nutrition is unknown.

## Known MVP gaps

- Matching uses conservative lexical similarity and manual alternatives; sentence-transformer embeddings and the planned 15â€“20 receipt accuracy evaluation are not implemented.
- Scores preserve the existing general per-100 g heuristic. Age/sex-specific RDA adjustment needs a validated nutrition model; the client explicitly explains this limitation. Goals currently inform recommendations.
- Nutrient recommendations are basic shopping rules, not inferred dietary deficiencies.
- The extraction prompt is versioned in Git. Structured extraction retries once; transport timeouts/retries are bounded. No receipt text is logged automatically to third-party sheets.
- Firebase sign-in, live USDA/Groq requests, PostgreSQL deployment, and native OCR require configured integration/device testing.
- Receipt listing is currently unpaginated; add pagination before large-scale use.


## Automatic food matching

Native camera/gallery selection starts OCR and upload automatically. The response screen displays items and per-100g nutrition, with optional editing and food-match correction. Web keeps the pasted-text flow because native OCR is unavailable there.

The matching pipeline checks the persistent cache before making any matching LLM calls. Missing/expired entries are normalized in one batched Groq call (separate brand, translate to a USDA query, retain variants). USDA candidate retrieval runs with concurrency five and a 35-second overall lookup window. Strong candidates pass a minimum .85 similarity and .08 margin; ambiguous candidates go to one batched LLM selection constrained to retrieved IDs. Similarity is a heuristic, not a calibrated probability. Missing providers, invalid IDs, non-food and ambiguous identities remain unresolved; missing nutrient values are never generated or combined across records. Generic USDA references are estimates for the purchased product, not verified product-label matches.

`NUTRITION_CACHE_TTL_DAYS` defaults to 180 (configurable 1–3650). Source-backed selected matches store the original brand, normalized query, selection method, USDA record ID, nutrient snapshot, cache version and UTC epoch creation/expiry times inside the existing JSON cache column. No migration is required. Expired matches are refreshed on next use; failed refreshes are not cached or silently served as current. Personal selections and removed matches override the shared cache for that user until expiry. No automatic match should be treated as human-validated ground truth.

`GROQ_MATCHING_MODEL` optionally overrides the extraction model for normalization/selection. All keys remain server-side. The receipt upload client allows 180 seconds for extraction plus matching. Deployment request limits must support this duration; for larger workloads move processing into a background job.


Indian product recognition now includes Aavin Blue/Nice and Delight/Delite, retaining variants in cache metadata. Nutrition uses a generic plain-milk proxy, not manufacturer label values. Marketing words must not imply sweetness or flavour. Generic USDA searches exclude Branded records, and plain-milk matching rejects dishes, flavoured/condensed milk and plant substitutes. Automatic caches use v4; personal v3 corrections remain valid. Historical receipts are unchanged: rescan or edit an unresolved item to rerun matching.
