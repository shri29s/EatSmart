-- ============================================================================
-- Dashboard 1: LLM Cost & Reliability
-- ============================================================================

-- 1. Spend per day
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(*) AS total_calls,
    SUM(CASE WHEN NOT success THEN 1 ELSE 0 END) AS failed_calls,
    SUM(total_tokens) AS total_tokens,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd
FROM llm_calls
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 2. Top 10 spenders
SELECT
    user_id,
    SUM(call_count) AS total_calls,
    SUM(total_tokens) AS total_tokens,
    ROUND(SUM(total_cost_usd)::numeric, 4) AS total_spend_usd
FROM user_llm_daily
WHERE user_id IS NOT NULL
    [[AND {{day}}]]
GROUP BY user_id
ORDER BY total_spend_usd DESC
LIMIT 10;

-- 3. Cost per receipt
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(DISTINCT receipt_id) AS receipts_processed,
    ROUND(SUM(cost_usd)::numeric, 4) AS total_cost_usd,
    ROUND((SUM(cost_usd) / NULLIF(COUNT(DISTINCT receipt_id), 0))::numeric, 5) AS avg_cost_per_receipt_usd
FROM llm_calls
WHERE receipt_id IS NOT NULL
    [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 4. Cost by purpose
SELECT
    purpose,
    COUNT(*) AS calls,
    SUM(total_tokens) AS total_tokens,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd,
    ROUND(100.0 * SUM(CASE WHEN NOT success THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS error_rate_pct
FROM llm_calls
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY purpose
ORDER BY spend_usd DESC;

-- 5. % of users near their daily limit (>= 80% of free/pro daily call or cost limit)
-- Note: Uses the 'free' plan threshold by default if metabase_ro does not have SELECT on users.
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
