-- ============================================================================
-- Tab 1: LLM Cost & Reliability
-- ============================================================================

-- 1. Total LLM Calls (scalar)
SELECT COUNT(*) AS total_calls FROM llm_calls WHERE 1 = 1 [[AND {{created_at}}]];

-- 2. LLM Success Rate (%) (scalar)
SELECT
    ROUND(COALESCE(100.0 * SUM(CASE WHEN success THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 0), 2) AS success_rate_pct
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]];

-- 3. Avg LLM Latency (ms) (scalar)
SELECT ROUND(COALESCE(AVG(latency_ms), 0)::numeric, 0) AS avg_latency_ms
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]];

-- 4. Total LLM Spend (USD) (scalar)
SELECT ROUND(COALESCE(SUM(cost_usd), 0)::numeric, 4) AS total_spend_usd
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]];

-- 5. Spend per day (USD) (line)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 6. Cost by purpose (bar)
SELECT
    purpose,
    ROUND(SUM(cost_usd)::numeric, 4) AS spend_usd,
    COUNT(*) AS calls
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY purpose
ORDER BY spend_usd DESC;

-- 7. Token usage breakdown (bar)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    SUM(prompt_tokens) AS prompt_tokens,
    SUM(completion_tokens) AS completion_tokens
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 8. LLM latency by model (ms) (row)
SELECT
    model,
    ROUND(AVG(latency_ms)::numeric, 0) AS avg_latency_ms,
    ROUND(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms)::numeric, 0) AS p95_latency_ms
FROM llm_calls
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY model
ORDER BY avg_latency_ms DESC;

-- 9. Top 10 spenders (USD) (row)
SELECT
    user_id,
    ROUND(SUM(total_cost_usd)::numeric, 4) AS total_spend_usd,
    SUM(call_count) AS total_calls
FROM user_llm_daily
WHERE user_id IS NOT NULL [[AND {{day}}]]
GROUP BY user_id
ORDER BY total_spend_usd DESC
LIMIT 10;

-- 10. Cost per receipt (USD) (line)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND((SUM(cost_usd) / NULLIF(COUNT(DISTINCT receipt_id), 0))::numeric, 5) AS avg_cost_per_receipt_usd
FROM llm_calls
WHERE receipt_id IS NOT NULL [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 11. % of users near daily limit (scalar)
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
