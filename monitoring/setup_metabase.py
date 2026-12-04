"""Automatically create the unified EatSmart Monitoring Metabase dashboard with tabs and SQL cards."""
from __future__ import annotations

import argparse
from getpass import getpass
import json
import os
from pathlib import Path
import urllib.error
import urllib.request


def _load_dotenv(path: Path) -> None:
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, val)


def _req(base_url: str, path: str, method: str = "GET", body: dict | None = None, token: str | None = None) -> dict | list:
    headers = {"Content-Type": "application/json"}
    if token:
        headers["X-Metabase-Session"] = token
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(f"{base_url.rstrip('/')}{path}", data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Metabase API {method} {path} failed ({exc.code}): {detail}") from exc


DASHBOARD_NAME = "EatSmart Monitoring"
DASHBOARD_DESCRIPTION = "Unified monitoring for LLM cost & reliability, product usage, products & nutrition, and pipeline quality."
LEGACY_DASHBOARD_NAMES = {
    "1. LLM Cost & Reliability",
    "2. Product Usage",
    "3. Products",
    "4. Pipeline Quality",
}

TABS: list[dict] = [
    {
        "name": "LLM Cost & Reliability",
        "cards": [
            {
                "name": "Total LLM Calls",
                "display": "scalar",
                "row": 0, "col": 0, "size_x": 6, "size_y": 3,
                "sql": "SELECT COUNT(*) AS total_calls FROM llm_calls;",
            },
            {
                "name": "LLM Success Rate (%)",
                "display": "scalar",
                "row": 0, "col": 6, "size_x": 6, "size_y": 3,
                "sql": """
SELECT
    ROUND(COALESCE(100.0 * SUM(CASE WHEN success THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 0), 2) AS success_rate_pct
FROM llm_calls;
""".strip(),
            },
            {
                "name": "Avg LLM Latency (ms)",
                "display": "scalar",
                "row": 0, "col": 12, "size_x": 6, "size_y": 3,
                "sql": "SELECT ROUND(COALESCE(AVG(latency_ms), 0)::numeric, 0) AS avg_latency_ms FROM llm_calls;",
            },
            {
                "name": "Total LLM Spend (USD)",
                "display": "scalar",
                "row": 0, "col": 18, "size_x": 6, "size_y": 3,
                "sql": "SELECT ROUND(COALESCE(SUM(cost_usd), 0)::numeric, 4) AS total_spend_usd FROM llm_calls;",
            },
            {
                "name": "Spend per Day (USD)",
                "display": "line",
                "row": 3, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["spend_usd"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd
FROM llm_calls
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Cost by Purpose",
                "display": "bar",
                "row": 3, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["purpose"],
                    "graph.metrics": ["spend_usd"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    purpose,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd,
    COUNT(*) AS calls
FROM llm_calls
GROUP BY purpose
ORDER BY spend_usd DESC;
""".strip(),
            },
            {
                "name": "Token Usage Breakdown (Prompt vs Completion)",
                "display": "bar",
                "row": 10, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["prompt_tokens", "completion_tokens"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    SUM(prompt_tokens) AS prompt_tokens,
    SUM(completion_tokens) AS completion_tokens
FROM llm_calls
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "LLM Latency by Model (ms)",
                "display": "row",
                "row": 10, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["model"],
                    "graph.metrics": ["avg_latency_ms", "p95_latency_ms"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    model,
    ROUND(AVG(latency_ms)::numeric, 0) AS avg_latency_ms,
    ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 0) AS p95_latency_ms
FROM llm_calls
GROUP BY model
ORDER BY avg_latency_ms DESC;
""".strip(),
            },
            {
                "name": "Top 10 Spenders (USD)",
                "display": "row",
                "row": 17, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["user_id"],
                    "graph.metrics": ["total_spend_usd"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    user_id,
    ROUND(SUM(total_cost_usd)::numeric, 4) AS total_spend_usd,
    SUM(call_count) AS total_calls
FROM user_llm_daily
WHERE user_id IS NOT NULL
GROUP BY user_id
ORDER BY total_spend_usd DESC
LIMIT 10;
""".strip(),
            },
            {
                "name": "Cost per Receipt (USD)",
                "display": "line",
                "row": 17, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["avg_cost_per_receipt_usd"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND((SUM(cost_usd) / NULLIF(COUNT(DISTINCT receipt_id), 0))::numeric, 5) AS avg_cost_per_receipt_usd
FROM llm_calls
WHERE receipt_id IS NOT NULL
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "% of Users Near Daily Limit",
                "display": "scalar",
                "row": 24, "col": 0, "size_x": 6, "size_y": 3,
                "sql": """
WITH latest_day AS (
    SELECT MAX(day) AS max_day FROM user_llm_daily
),
free_plan AS (
    SELECT daily_call_limit, daily_cost_limit_usd FROM plans WHERE id = 'free' LIMIT 1
)
SELECT
    COALESCE(
        ROUND(
            100.0 * SUM(
                CASE
                    WHEN d.call_count >= 0.8 * fp.daily_call_limit
                      OR d.total_cost_usd >= 0.8 * fp.daily_cost_limit_usd
                    THEN 1 ELSE 0
                END
            ) / NULLIF(COUNT(*), 0),
            2
        ),
        0
    ) AS pct_near_limit
FROM user_llm_daily d
CROSS JOIN latest_day ld
CROSS JOIN free_plan fp
WHERE d.day = ld.max_day;
""".strip(),
            },
        ],
    },
    {
        "name": "Product Usage",
        "cards": [
            {
                "name": "Active Scanning Users",
                "display": "scalar",
                "row": 0, "col": 0, "size_x": 6, "size_y": 3,
                "sql": "SELECT COUNT(DISTINCT user_id) AS active_users FROM receipt_items;",
            },
            {
                "name": "Total Items Scanned",
                "display": "scalar",
                "row": 0, "col": 6, "size_x": 6, "size_y": 3,
                "sql": "SELECT COUNT(*) AS total_items FROM receipt_items;",
            },
            {
                "name": "Total Receipts Scanned",
                "display": "scalar",
                "row": 0, "col": 12, "size_x": 6, "size_y": 3,
                "sql": "SELECT COUNT(DISTINCT receipt_id) AS total_receipts FROM receipt_items;",
            },
            {
                "name": "Avg Items per Receipt",
                "display": "scalar",
                "row": 0, "col": 18, "size_x": 6, "size_y": 3,
                "sql": """
SELECT
    ROUND(
        COALESCE(
            COUNT(*)::numeric / NULLIF(COUNT(DISTINCT receipt_id), 0),
            0
        ),
        1
    ) AS avg_items_per_receipt
FROM receipt_items;
""".strip(),
            },
            {
                "name": "DAU & WAU",
                "display": "line",
                "row": 3, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["dau", "wau"],
                },
                "sql": """
WITH activity AS (
    SELECT user_id, created_at FROM user_events
    UNION ALL
    SELECT user_id, created_at FROM receipt_items
    UNION ALL
    SELECT user_id, created_at FROM llm_calls WHERE user_id IS NOT NULL
),
daily AS (
    SELECT
        DATE_TRUNC('day', created_at)::date AS day,
        COUNT(DISTINCT user_id) AS dau
    FROM activity
    GROUP BY 1
)
SELECT
    d.day,
    d.dau,
    (
        SELECT COUNT(DISTINCT a.user_id)
        FROM activity a
        WHERE a.created_at >= d.day - INTERVAL '6 days'
          AND a.created_at < d.day + INTERVAL '1 day'
    ) AS wau
FROM daily d
ORDER BY d.day;
""".strip(),
            },
            {
                "name": "Item Processing Funnel",
                "display": "row",
                "row": 3, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["stage"],
                    "graph.metrics": ["items"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT '1. Items Scanned' AS stage, COUNT(*) AS items FROM receipt_items
UNION ALL
SELECT '2. Matched to Food DB' AS stage, COUNT(*) AS items FROM receipt_items WHERE match_id IS NOT NULL
UNION ALL
SELECT '3. Nutrition Scored' AS stage, COUNT(*) AS items FROM receipt_items WHERE score IS NOT NULL
UNION ALL
SELECT '4. High Confidence (>= 0.85)' AS stage, COUNT(*) AS items FROM receipt_items WHERE match_confidence >= 0.85;
""".strip(),
            },
            {
                "name": "Daily Receipts & Active Users",
                "display": "bar",
                "row": 10, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["receipts_scanned", "distinct_users"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(DISTINCT receipt_id) AS receipts_scanned,
    COUNT(DISTINCT user_id) AS distinct_users
FROM receipt_items
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Items Scanned by Day of Week",
                "display": "bar",
                "row": 10, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day_of_week"],
                    "graph.metrics": ["items_scanned"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    TO_CHAR(created_at, 'Dy') AS day_of_week,
    COUNT(*) AS items_scanned
FROM receipt_items
GROUP BY TO_CHAR(created_at, 'Dy'), EXTRACT(DOW FROM created_at)
ORDER BY EXTRACT(DOW FROM created_at);
""".strip(),
            },
            {
                "name": "Active Days Distribution",
                "display": "bar",
                "row": 17, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["active_days_bucket"],
                    "graph.metrics": ["user_count"],
                    "graph.show_values": True,
                },
                "sql": """
WITH activity AS (
    SELECT user_id, created_at FROM user_events
    UNION ALL
    SELECT user_id, created_at FROM receipt_items
    UNION ALL
    SELECT user_id, created_at FROM llm_calls WHERE user_id IS NOT NULL
),
per_user AS (
    SELECT
        user_id,
        COUNT(DISTINCT DATE_TRUNC('day', created_at)::date) AS active_days
    FROM activity
    GROUP BY user_id
)
SELECT
    CASE
        WHEN active_days = 1 THEN '1 day'
        WHEN active_days BETWEEN 2 AND 3 THEN '2-3 days'
        WHEN active_days BETWEEN 4 AND 7 THEN '4-7 days'
        ELSE '8+ days'
    END AS active_days_bucket,
    COUNT(*) AS user_count
FROM per_user
GROUP BY 1
ORDER BY MIN(active_days);
""".strip(),
            },
            {
                "name": "Receipts Scanned per User",
                "display": "bar",
                "row": 17, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["receipts_bucket"],
                    "graph.metrics": ["user_count"],
                    "graph.show_values": True,
                },
                "sql": """
WITH per_user AS (
    SELECT
        user_id,
        COUNT(DISTINCT receipt_id) AS receipt_count
    FROM receipt_items
    GROUP BY user_id
)
SELECT
    CASE
        WHEN receipt_count = 1 THEN '1 receipt'
        WHEN receipt_count BETWEEN 2 AND 3 THEN '2-3 receipts'
        WHEN receipt_count BETWEEN 4 AND 7 THEN '4-7 receipts'
        ELSE '8+ receipts'
    END AS receipts_bucket,
    COUNT(*) AS user_count
FROM per_user
GROUP BY 1
ORDER BY MIN(receipt_count);
""".strip(),
            },
        ],
    },
    {
        "name": "Products & Nutrition",
        "cards": [
            {
                "name": "Most Scanned Category",
                "display": "bar",
                "row": 0, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["category"],
                    "graph.metrics": ["item_count"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS item_count
FROM receipt_items
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY item_count DESC;
""".strip(),
            },
            {
                "name": "Health Bucket Distribution",
                "display": "pie",
                "row": 0, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "pie.dimension": "bucket",
                    "pie.metric": "item_count",
                    "pie.show_labels": True,
                },
                "sql": """
SELECT
    bucket,
    COUNT(*) AS item_count
FROM receipt_items
GROUP BY bucket
ORDER BY item_count DESC;
""".strip(),
            },
            {
                "name": "Top Spending by Category (INR)",
                "display": "bar",
                "row": 7, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["category"],
                    "graph.metrics": ["total_spend_inr"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    ROUND(COALESCE(SUM(price), 0)::numeric, 2) AS total_spend_inr
FROM receipt_items
WHERE price IS NOT NULL
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY total_spend_inr DESC;
""".strip(),
            },
            {
                "name": "Average Health Score by Category",
                "display": "bar",
                "row": 7, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["category"],
                    "graph.metrics": ["avg_health_score"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    ROUND(AVG(score)::numeric, 1) AS avg_health_score
FROM receipt_items
WHERE score IS NOT NULL
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY avg_health_score DESC;
""".strip(),
            },
            {
                "name": "Most Bought Products",
                "display": "row",
                "row": 14, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["name"],
                    "graph.metrics": ["total_purchases"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    name,
    COUNT(*) AS total_purchases
FROM receipt_items
GROUP BY name
ORDER BY total_purchases DESC
LIMIT 15;
""".strip(),
            },
            {
                "name": "Unmatched Items List",
                "display": "table",
                "row": 14, "col": 12, "size_x": 12, "size_y": 7,
                "sql": """
SELECT
    raw_name,
    name,
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS occurrences,
    ROUND(AVG(match_confidence)::numeric, 2) AS avg_confidence
FROM receipt_items
WHERE match_id IS NULL
GROUP BY raw_name, name, COALESCE(category, 'Uncategorized')
ORDER BY occurrences DESC
LIMIT 50;
""".strip(),
            },
        ],
    },
    {
        "name": "Pipeline Quality",
        "cards": [
            {
                "name": "Correction Rate Over Time (%)",
                "display": "line",
                "row": 0, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["correction_rate_pct"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(100.0 * SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS correction_rate_pct
FROM receipt_items
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Average Match Confidence Over Time",
                "display": "line",
                "row": 0, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["avg_match_confidence"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(AVG(match_confidence)::numeric, 3) AS avg_match_confidence
FROM receipt_items
WHERE match_confidence IS NOT NULL
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Match Confidence Distribution",
                "display": "bar",
                "row": 7, "col": 0, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["confidence_band"],
                    "graph.metrics": ["item_count"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    CASE
        WHEN match_id IS NULL THEN 'Unmatched'
        WHEN match_confidence >= 0.85 THEN 'High (>= 0.85)'
        WHEN match_confidence >= 0.65 THEN 'Medium (0.65 - 0.84)'
        ELSE 'Low (< 0.65)'
    END AS confidence_band,
    COUNT(*) AS item_count
FROM receipt_items
GROUP BY 1
ORDER BY item_count DESC;
""".strip(),
            },
            {
                "name": "% Below Confidence Threshold (< 0.65)",
                "display": "line",
                "row": 7, "col": 12, "size_x": 12, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["day"],
                    "graph.metrics": ["pct_below_threshold"],
                },
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(
        100.0 * SUM(CASE WHEN match_id IS NULL OR COALESCE(match_confidence, 0) < 0.65 THEN 1 ELSE 0 END)
        / NULLIF(COUNT(*), 0),
        2
    ) AS pct_below_threshold
FROM receipt_items
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Most Corrected Items",
                "display": "row",
                "row": 14, "col": 0, "size_x": 24, "size_y": 7,
                "visualization_settings": {
                    "graph.dimensions": ["name"],
                    "graph.metrics": ["corrected_count"],
                    "graph.show_values": True,
                },
                "sql": """
SELECT
    name,
    SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) AS corrected_count
FROM receipt_items
GROUP BY name
HAVING SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) > 0
ORDER BY corrected_count DESC
LIMIT 20;
""".strip(),
            },
        ],
    },
]


def _upsert_card(base_url: str, token: str, col_id: int, db_id: int, card_spec: dict, existing_cards: dict[str, dict]) -> int:
    payload = {
        "name": card_spec["name"],
        "collection_id": col_id,
        "display": card_spec["display"],
        "visualization_settings": card_spec.get("visualization_settings", {}),
        "dataset_query": {
            "type": "native",
            "database": db_id,
            "native": {"query": card_spec["sql"]},
        },
    }
    existing = existing_cards.get(card_spec["name"])
    if existing is not None:
        _req(base_url, f"/api/card/{existing['id']}", "PUT", payload, token=token)
        return existing["id"]
    created = _req(base_url, "/api/card", "POST", payload, token=token)
    return created["id"]


def main() -> None:
    _load_dotenv(Path(__file__).resolve().parent / ".env")
    parser = argparse.ArgumentParser(description="Create or update the unified EatSmart Monitoring Metabase dashboard.")
    parser.add_argument("--url", default=os.getenv("MB_URL", "http://localhost:3000"))
    parser.add_argument("--email", default=os.getenv("MB_ADMIN_EMAIL"))
    parser.add_argument("--password", default=os.getenv("MB_ADMIN_PASSWORD"))
    parser.add_argument("--database-id", type=int, default=None)
    parser.add_argument("--update", action="store_true", help="Update existing EatSmart Monitoring dashboard and cards in place.")
    parser.add_argument("--clean-legacy", action="store_true", help="Delete legacy 4-dashboard setup if present.")
    args = parser.parse_args()

    email = args.email or input("Metabase admin email: ").strip()
    password = args.password or getpass("Metabase admin password: ")

    session = _req(args.url, "/api/session", "POST", {"username": email, "password": password})
    token = session["id"]

    dbs_resp = _req(args.url, "/api/database", token=token)
    dbs = dbs_resp.get("data", dbs_resp) if isinstance(dbs_resp, dict) else dbs_resp
    if args.database_id is not None:
        db_id = args.database_id
    else:
        pg_dbs = [d for d in dbs if d.get("engine") == "postgres" and not d.get("is_sample")]
        if not pg_dbs:
            available = [(d.get("id"), d.get("name"), d.get("engine")) for d in dbs]
            raise RuntimeError(f"No Postgres database found in Metabase. Available: {available}. Add your Neon DB first.")
        db_id = pg_dbs[0]["id"]
        print(f"Using Metabase database: {pg_dbs[0]['name']} (id={db_id})")

    collections = _req(args.url, "/api/collection", token=token)
    col_obj = next((c for c in collections if c.get("name") == "EatSmart Analytics"), None)
    if col_obj is None:
        col_obj = _req(args.url, "/api/collection", "POST", {"name": "EatSmart Analytics", "color": "#509EE3"}, token=token)
    col_id = col_obj["id"]

    existing_dashboards = {d["name"]: d for d in _req(args.url, "/api/dashboard", token=token)}
    if args.clean_legacy:
        for legacy_name in LEGACY_DASHBOARD_NAMES:
            if legacy_name in existing_dashboards:
                _req(args.url, f"/api/dashboard/{existing_dashboards[legacy_name]['id']}", "DELETE", token=token)
                print(f"Deleted legacy dashboard: {legacy_name}")

    existing_dash = existing_dashboards.get(DASHBOARD_NAME)
    if existing_dash and not args.update:
        print(f"Dashboard already exists, skipping (pass --update to refresh): {DASHBOARD_NAME}")
        return

    if existing_dash:
        dash_id = existing_dash["id"]
        _req(
            args.url,
            f"/api/dashboard/{dash_id}",
            "PUT",
            {"name": DASHBOARD_NAME, "description": DASHBOARD_DESCRIPTION, "collection_id": col_id},
            token=token,
        )
    else:
        dash = _req(
            args.url,
            "/api/dashboard",
            "POST",
            {"name": DASHBOARD_NAME, "description": DASHBOARD_DESCRIPTION, "collection_id": col_id},
            token=token,
        )
        dash_id = dash["id"]

    col_items_resp = _req(args.url, f"/api/collection/{col_id}/items?models=card", token=token)
    col_items = col_items_resp.get("data", col_items_resp) if isinstance(col_items_resp, dict) else col_items_resp
    existing_cards = {c["name"]: c for c in col_items if c.get("model") == "card"}

    tabs_payload = []
    dashcards_payload = []
    card_neg_id = -1

    for tab_idx, tab_spec in enumerate(TABS, start=1):
        tab_neg_id = -tab_idx
        tabs_payload.append({"id": tab_neg_id, "name": tab_spec["name"]})
        for card_spec in tab_spec["cards"]:
            card_id = _upsert_card(args.url, token, col_id, db_id, card_spec, existing_cards)
            dashcards_payload.append({
                "id": card_neg_id,
                "card_id": card_id,
                "dashboard_tab_id": tab_neg_id,
                "row": card_spec["row"],
                "col": card_spec["col"],
                "size_x": card_spec["size_x"],
                "size_y": card_spec["size_y"],
            })
            card_neg_id -= 1

    _req(
        args.url,
        f"/api/dashboard/{dash_id}",
        "PUT",
        {"tabs": tabs_payload, "dashcards": dashcards_payload},
        token=token,
    )
    print(f"Synced unified dashboard '{DASHBOARD_NAME}' (id={dash_id}) with {len(tabs_payload)} tabs and {len(dashcards_payload)} cards.")
    print(f"Done! Open {args.url} and check the 'EatSmart Analytics' collection.")


if __name__ == "__main__":
    main()
