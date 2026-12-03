"""Automatically create the 4 EatSmart Metabase dashboards and all SQL cards via Metabase API."""
from __future__ import annotations

import argparse
from getpass import getpass
import json
import os
import urllib.error
import urllib.request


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


DASHBOARDS: list[dict] = [
    {
        "name": "1. LLM Cost & Reliability",
        "description": "Daily LLM spend, top spenders, cost per receipt, cost by purpose, and users near daily limit.",
        "cards": [
            {
                "name": "Spend per Day (USD)",
                "display": "line",
                "row": 0, "col": 0, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(*) AS total_calls,
    SUM(CASE WHEN NOT success THEN 1 ELSE 0 END) AS failed_calls,
    SUM(total_tokens) AS total_tokens,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd
FROM llm_calls
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Cost by Purpose",
                "display": "bar",
                "row": 0, "col": 12, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    purpose,
    COUNT(*) AS calls,
    SUM(total_tokens) AS total_tokens,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd,
    ROUND(100.0 * SUM(CASE WHEN NOT success THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS error_rate_pct
FROM llm_calls
GROUP BY purpose
ORDER BY spend_usd DESC;
""".strip(),
            },
            {
                "name": "Top 10 Spenders",
                "display": "table",
                "row": 6, "col": 0, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    user_id,
    SUM(call_count) AS total_calls,
    SUM(total_tokens) AS total_tokens,
    ROUND(SUM(total_cost_usd)::numeric, 4) AS total_spend_usd
FROM user_llm_daily
WHERE user_id IS NOT NULL
GROUP BY user_id
ORDER BY total_spend_usd DESC
LIMIT 10;
""".strip(),
            },
            {
                "name": "Cost per Receipt",
                "display": "line",
                "row": 6, "col": 12, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(DISTINCT receipt_id) AS receipts_processed,
    ROUND(SUM(cost_usd)::numeric, 4) AS total_cost_usd,
    ROUND((SUM(cost_usd) / NULLIF(COUNT(DISTINCT receipt_id), 0))::numeric, 5) AS avg_cost_per_receipt_usd
FROM llm_calls
WHERE receipt_id IS NOT NULL
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "% of Users Near Daily Limit",
                "display": "table",
                "row": 12, "col": 0, "size_x": 12, "size_y": 4,
                "sql": """
WITH latest_day AS (
    SELECT MAX(day) AS max_day FROM user_llm_daily
),
free_plan AS (
    SELECT daily_call_limit, daily_cost_limit_usd FROM plans WHERE id = 'free' LIMIT 1
)
SELECT
    COUNT(*) AS active_users_today,
    SUM(
        CASE
            WHEN d.call_count >= 0.8 * fp.daily_call_limit
              OR d.total_cost_usd >= 0.8 * fp.daily_cost_limit_usd
            THEN 1 ELSE 0
        END
    ) AS users_near_limit,
    ROUND(
        100.0 * SUM(
            CASE
                WHEN d.call_count >= 0.8 * fp.daily_call_limit
                  OR d.total_cost_usd >= 0.8 * fp.daily_cost_limit_usd
                THEN 1 ELSE 0
            END
        ) / NULLIF(COUNT(*), 0),
        2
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
        "name": "2. Product Usage",
        "description": "DAU/WAU, events by feature, active days per user, and onboarding-to-report funnel.",
        "cards": [
            {
                "name": "DAU & WAU",
                "display": "line",
                "row": 0, "col": 0, "size_x": 12, "size_y": 6,
                "sql": """
WITH daily AS (
    SELECT
        DATE_TRUNC('day', created_at)::date AS day,
        COUNT(DISTINCT user_id) AS dau
    FROM user_events
    GROUP BY 1
)
SELECT
    d.day,
    d.dau,
    (
        SELECT COUNT(DISTINCT ue.user_id)
        FROM user_events ue
        WHERE ue.created_at >= d.day - INTERVAL '6 days'
          AND ue.created_at < d.day + INTERVAL '1 day'
    ) AS wau
FROM daily d
ORDER BY d.day;
""".strip(),
            },
            {
                "name": "Onboarding -> Scan -> Confirm -> Report Funnel",
                "display": "funnel",
                "row": 0, "col": 12, "size_x": 12, "size_y": 6,
                "sql": """
SELECT '1. Onboarding Completed' AS stage, COUNT(DISTINCT user_id) AS users
FROM user_events WHERE event_name = 'onboarding_completed'
UNION ALL
SELECT '2. Receipt Scanned' AS stage, COUNT(DISTINCT user_id) AS users
FROM user_events WHERE event_name = 'receipt_scanned'
UNION ALL
SELECT '3. Receipt Confirmed' AS stage, COUNT(DISTINCT user_id) AS users
FROM user_events WHERE event_name = 'receipt_confirmed'
UNION ALL
SELECT '4. Report Viewed' AS stage, COUNT(DISTINCT user_id) AS users
FROM user_events WHERE event_name = 'report_viewed';
""".strip(),
            },
            {
                "name": "Events by Feature",
                "display": "bar",
                "row": 6, "col": 0, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    feature,
    event_name,
    COUNT(*) AS event_count,
    COUNT(DISTINCT user_id) AS unique_users
FROM user_events
GROUP BY feature, event_name
ORDER BY event_count DESC;
""".strip(),
            },
            {
                "name": "Active Days per User",
                "display": "table",
                "row": 6, "col": 12, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    user_id,
    COUNT(DISTINCT DATE_TRUNC('day', created_at)::date) AS active_days,
    COUNT(*) AS total_events
FROM user_events
GROUP BY user_id
ORDER BY active_days DESC;
""".strip(),
            },
        ],
    },
    {
        "name": "3. Products",
        "description": "Most bought products, most scanned categories, and unmatched items.",
        "cards": [
            {
                "name": "Most Bought Products (by Distinct Buyers)",
                "display": "table",
                "row": 0, "col": 0, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    name,
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(DISTINCT user_id) AS distinct_buyers,
    COUNT(*) AS total_purchases,
    ROUND(AVG(score)::numeric, 1) AS avg_health_score
FROM receipt_items
GROUP BY name, COALESCE(category, 'Uncategorized')
ORDER BY distinct_buyers DESC, total_purchases DESC
LIMIT 20;
""".strip(),
            },
            {
                "name": "Most Scanned Category",
                "display": "bar",
                "row": 0, "col": 12, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS item_count,
    COUNT(DISTINCT user_id) AS distinct_users,
    ROUND(AVG(score)::numeric, 1) AS avg_health_score
FROM receipt_items
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY item_count DESC;
""".strip(),
            },
            {
                "name": "Unmatched Items List",
                "display": "table",
                "row": 6, "col": 0, "size_x": 24, "size_y": 6,
                "sql": """
SELECT
    raw_name,
    name,
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS occurrences,
    COUNT(DISTINCT user_id) AS distinct_users,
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
        "name": "4. Pipeline Quality",
        "description": "Correction rate over time, average match confidence, and % below threshold.",
        "cards": [
            {
                "name": "Correction Rate Over Time (%)",
                "display": "line",
                "row": 0, "col": 0, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(*) AS total_items,
    SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) AS corrected_items,
    ROUND(100.0 * SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS correction_rate_pct
FROM receipt_items
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "Average Match Confidence Over Time",
                "display": "line",
                "row": 0, "col": 12, "size_x": 12, "size_y": 6,
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(AVG(match_confidence)::numeric, 3) AS avg_match_confidence,
    COUNT(*) AS items_evaluated
FROM receipt_items
WHERE match_confidence IS NOT NULL
GROUP BY 1
ORDER BY 1;
""".strip(),
            },
            {
                "name": "% Below Confidence Threshold (< 0.65)",
                "display": "line",
                "row": 6, "col": 0, "size_x": 24, "size_y": 6,
                "sql": """
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(*) AS total_items,
    SUM(CASE WHEN match_id IS NULL OR COALESCE(match_confidence, 0) < 0.65 THEN 1 ELSE 0 END) AS below_threshold_items,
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
        ],
    },
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Create EatSmart dashboards in Metabase via API.")
    parser.add_argument("--url", default="http://localhost:3000")
    parser.add_argument("--email", default=os.getenv("MB_ADMIN_EMAIL"))
    parser.add_argument("--password", default=os.getenv("MB_ADMIN_PASSWORD"))
    parser.add_argument("--database-id", type=int, default=None)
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

    for dash_spec in DASHBOARDS:
        if dash_spec["name"] in existing_dashboards:
            print(f"Dashboard already exists, skipping: {dash_spec['name']}")
            continue

        dash = _req(
            args.url,
            "/api/dashboard",
            "POST",
            {"name": dash_spec["name"], "description": dash_spec["description"], "collection_id": col_id},
            token=token,
        )
        dash_id = dash["id"]
        dashcards = []

        for idx, card_spec in enumerate(dash_spec["cards"], start=1):
            card = _req(
                args.url,
                "/api/card",
                "POST",
                {
                    "name": card_spec["name"],
                    "collection_id": col_id,
                    "display": card_spec["display"],
                    "visualization_settings": {},
                    "dataset_query": {
                        "type": "native",
                        "database": db_id,
                        "native": {"query": card_spec["sql"]},
                    },
                },
                token=token,
            )
            dashcards.append({
                "id": -idx,
                "card_id": card["id"],
                "row": card_spec["row"],
                "col": card_spec["col"],
                "size_x": card_spec["size_x"],
                "size_y": card_spec["size_y"],
            })

        _req(args.url, f"/api/dashboard/{dash_id}", "PUT", {"dashcards": dashcards}, token=token)
        print(f"Created dashboard '{dash_spec['name']}' (id={dash_id}) with {len(dashcards)} cards.")

    print(f"Done! Open {args.url} and check the 'EatSmart Analytics' collection.")


if __name__ == "__main__":
    main()
