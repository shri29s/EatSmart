# EatSmart

**EatSmart** is an end-to-end grocery receipt and nutrition companion. It turns grocery receipts into per-100g nutrition scores, possible allergen alerts, USDA food matches, and weekly/monthly spending insights—backed by on-device OCR, a FastAPI + LLM/USDA pipeline, Metabase observability, and a static marketing landing page.

---

## Deployment Status

| Component | Path | Stack | Status |
| :--- | :--- | :--- | :--- |
| **Mobile App** | [`app/`](./app) | Expo SDK 57, React Native, TypeScript, ML Kit OCR, Firebase Auth | Android APK ([Latest Release](https://github.com/shri29s/EatSmart/releases/latest/download/eatsmart.apk)) |
| **Backend API** | [`backend/`](./backend) | FastAPI, Python 3.12, SQLAlchemy, Alembic, Groq, USDA API | Deployed on **Vercel** + **Neon Postgres** |
| **Monitoring** | [`monitoring/`](./monitoring) | Metabase, PostgreSQL (`metabase_db`), SQL Dashboards | Ready to deploy (`metabase_db` → **Neon**) |
| **Landing Page** | [`landing/`](./landing) | HTML5, CSS3, Vanilla JS | Deployed on **Firebase Hosting** ([eatsmart-29.web.app](https://eatsmart-29.web.app)) |

---

## Architecture

```mermaid
flowchart LR
    User["User (iOS / Android / Web)"] --> App["app/ (Expo SDK 57 + ML Kit OCR)"]
    Visitor["Web Visitor"] --> Landing["landing/ (Static HTML/CSS/JS)"]
    App -->|Firebase ID Token + Receipt Text| API["backend/ (FastAPI on Vercel)"]
    API -->|LLM Extraction & Matching| Groq["Groq API"]
    API -->|Nutrition Lookup| USDA["USDA FoodData Central"]
    API -->|Read / Write| MainDB[("Neon Postgres (Main DB)")]
    Metabase["monitoring/ (Metabase)"] -->|"Read-Only Queries (metabase_ro)"| MainDB
    Metabase -->|App State & Dashboards| MetaDB[("Neon Postgres (metabase_db)")]
```

---

## Screenshots & Previews

### Mobile App (`app/`)

| Home & Monthly Spend | OCR Scan & Item Review |
| :---: | :---: |
| <img src="./docs/images/app-home.png" alt="EatSmart App Home" width="220" /> | <img src="./docs/images/app-scan-review.png" alt="EatSmart Scan & Review" width="220" /> |
| *Saved receipts ledger and current month's INR spend.* | *On-device ML Kit OCR capture and mandatory editable item review.* |

| Nutrition Score & Allergen Alerts | Weekly & Monthly Reports |
| :---: | :---: |
| <img src="./docs/images/app-nutrition-score.png" alt="EatSmart Nutrition Score" width="220" /> | <img src="./docs/images/app-reports.png" alt="EatSmart Reports" width="220" /> |
| *Per-100g nutrition breakdown, USDA match alternatives, and allergen flags.* | *Score trends, spending shares, and nutrition coverage.* |

### Monitoring Dashboard (`monitoring/`)

Unified **`EatSmart Monitoring`** Metabase dashboard with 4 tabs (`LLM Cost & Reliability`, `Product Usage`, `Products & Nutrition`, `Pipeline Quality`):

| LLM Cost & Reliability |
| :---: |
| ![Metabase LLM Cost & Reliability Tab](./docs/images/monitoring-llm-usage.png) |
| *LLM calls, latency, token breakdown, and spend (`01_llm_cost.sql`).* |

| Product Usage |
| :---: |
| ![Metabase Product Usage Tab](./docs/images/monitoring-product_usage.png) |
| *DAU/WAU, processing funnel, and scan activity (`02_product_usage.sql`).* |

| Products & Nutrition |
| :---: |
| ![Metabase Products & Nutrition Tab](./docs/images/monitoring-products_nutrients.png) |
| *Categories, health buckets, spend, and unmatched items (`03_products.sql`).* |

### Landing Page (`landing/`)

| Hero & Product Showcase |
| :---: |
| ![EatSmart Landing Page](./docs/images/landing-hero.png) |
| *Responsive product landing page with feature walkthrough and download CTA.* |

---

## Repository Structure

```text
EatSmart/
├── app/                    # Expo SDK 57 / React Native / TypeScript mobile & web client
│   ├── src/                # Screens, components, API client, OCR & auth services
│   ├── scripts/            # API type generator & OCR row tests
│   └── package.json
├── backend/                # FastAPI backend (Vercel-ready, SQLAlchemy + Alembic)
│   ├── migrations/         # Alembic database migrations
│   ├── tests/              # Pytest suite (in-memory DB + mocked providers)
│   ├── main.py             # FastAPI entrypoint (Vercel `main:app`)
│   └── pyproject.toml      # uv / Python 3.12 dependencies
├── monitoring/             # Metabase & observability stack
│   ├── dashboards/metabase/# SQL cards (LLM cost, usage, products, pipeline quality)
│   ├── sql/                # Read-only role script (`metabase_ro.sql`)
│   ├── docker-compose.yml  # Local Metabase + local Postgres (`metabase_db`)
│   └── docker-compose.neon.yml # Metabase backed by Neon (`metabase_db`)
├── landing/                # Static marketing website (`index.html`, `404.html`, `styles.css`, `script.js`, `screenshots/`)
├── docs/images/            # App, monitoring, and landing page screenshots
├── firebase.json           # Firebase Hosting config (serves `landing/`)
├── .firebaserc             # Firebase project alias (`eatsmart-29`)
└── README.md
```

---

## Component Guides

### 1. Mobile App (`app/`)

- **Tech**: Expo SDK 57, React Native `0.86`, TypeScript, Expo Router, TanStack Query, React Hook Form + Zod, `@react-native-ml-kit/text-recognition`, Firebase Auth & Google Sign-In.
- **Key Flows**:
  - Email/Password & Google authentication (with automatic ID token refresh on `401`).
  - Camera/gallery capture with local image compression/rotation and on-device ML Kit OCR (web supports pasting receipt text).
  - Mandatory editable item review (names, quantities, INR line totals) before scoring.
  - Per-100g nutrition scoring, USDA match overrides, possible allergen flags, and weekly/monthly reports.
  - **Explore a sample basket** mode for previewing the UI without credentials.

**Run locally:**
```bash
cd app
npm install
cp .env.example .env   # Set EXPO_PUBLIC_API_URL to your backend URL
npm run web            # Browser preview
# or for Android native dev build (required for ML Kit OCR):
npx expo prebuild --platform android
npm run android
```

**Checks:**
```bash
cd app
npm run typecheck
node scripts/test-ocr-rows.cjs
npm run export:web
```

See [`app/README.md`](./app/README.md) for Firebase native setup (`google-services.json`, `GoogleService-Info.plist`) and EAS build details.

---

### 2. Backend API (`backend/`)

- **Tech**: FastAPI, Python 3.12 (`uv`), SQLAlchemy, Alembic, `psycopg`, Groq API, USDA FoodData Central API, Firebase Admin SDK.
- **Deployment**: Configured for **Vercel** (`pyproject.toml` → `[tool.vercel] entrypoint = "main:app"`) with **Neon Postgres** (`DATABASE_URL` direct for migrations, `DATABASE_URL_POOLED` for API requests).

**Run locally:**
```bash
cd backend
uv sync
cp .env.example .env   # Set GROQ_API, USDA_API, FIREBASE_PROJECT_ID, credentials
uv run alembic upgrade head
uv run uvicorn main:app --host 0.0.0.0 --port 8000
```

**Verify:**
```bash
cd backend
uv run python -m pytest tests -q
```

See [`backend/README.md`](./backend/README.md) for full Vercel + Neon environment variables and API state machine details.

---

### 3. Monitoring & Deploying `metabase_db` to Neon (`monitoring/`)

The main EatSmart PostgreSQL database is already hosted on **Neon**. To persist Metabase's own internal application state (`metabase_db`) in **Neon** instead of a local Docker volume:

#### Step A: Create `metabase_db` in Neon
1. In your Neon Console, create a new database named `metabase` (or a dedicated Neon project/branch for monitoring).
2. Copy the **direct** (non-pooled) PostgreSQL connection string with SSL enabled:
   ```text
   postgresql://<user>:<password>@<endpoint>.neon.tech/metabase?sslmode=require
   ```

#### Step B: Create the Read-Only Role on Your Main Neon DB
Run [`monitoring/sql/metabase_ro.sql`](./monitoring/sql/metabase_ro.sql) against your **main** EatSmart Neon database so Metabase can query analytics tables safely with read-only permissions:
```bash
psql "$MAIN_NEON_DATABASE_URL" -f monitoring/sql/metabase_ro.sql
```

#### Step C: Start Metabase Connected to Neon `metabase_db`
Using the provided Neon compose file:
```bash
cd monitoring
cp .env.neon.example .env
# Edit .env and paste your Neon `metabase` connection string into MB_DB_CONNECTION_URI
docker compose -f docker-compose.neon.yml up -d
```
> **Cloud Deployment (Render / Railway / Fly.io / Cloud Run):** Deploy the `metabase/metabase:latest` Docker image with:
> - `MB_DB_TYPE=postgres`
> - `MB_DB_CONNECTION_URI=postgresql://<user>:<password>@<endpoint>.neon.tech/metabase?sslmode=require`
> - Port `3000` exposed.

#### Step D: Connect Main DB & Load Dashboards
1. Open Metabase (`http://localhost:3000` or your deployed Metabase URL) and complete initial setup.
2. Go to **Admin → Databases → Add database** and connect your **main** Neon Postgres database using the `metabase_ro` credentials.
3. Run [`monitoring/setup_metabase.py`](./monitoring/setup_metabase.py) to create or update the unified **`EatSmart Monitoring`** dashboard (4 tabs, 32 cards) automatically using credentials from `monitoring/.env`:
   ```bash
   python monitoring/setup_metabase.py --update
   ```
   Or create cards manually from [`monitoring/dashboards/metabase/`](./monitoring/dashboards/metabase):
   - `01_llm_cost.sql`
   - `02_product_usage.sql`
   - `03_products.sql`
   - `04_pipeline_quality.sql`

---

### 4. Landing Page (`landing/`)

A lightweight, zero-build static landing page (`index.html`, `404.html`, `styles.css`, `script.js`) live at **[https://eatsmart-29.web.app](https://eatsmart-29.web.app)**.

- **Download URL:** Configured in one place via `DOWNLOAD_URL` in [`landing/script.js`](./landing/script.js) and applied to all `[data-download-link]` buttons.
- **Latest Android APK:** [Download from GitHub Releases](https://github.com/shri29s/EatSmart/releases/latest/download/eatsmart.apk)

**Preview locally:**
```bash
cd landing
python -m http.server 8080
```
Open `http://localhost:8080`.

**Deploy (Firebase Hosting):**
Configured via [`firebase.json`](./firebase.json) and [`.firebaserc`](./.firebaserc) at the repository root (`"public": "landing"`). Deploy manually from the root with:
```bash
firebase deploy --only hosting
```

---

## License

See [`app/LICENSE`](./app/LICENSE) for license details.
