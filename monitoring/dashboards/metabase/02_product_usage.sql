-- ============================================================================
-- Tab 2: Product Usage
-- ============================================================================

-- 1. Active Scanning Users (scalar)
SELECT COUNT(DISTINCT user_id) AS active_users FROM receipt_items;

-- 2. Total Items Scanned (scalar)
SELECT COUNT(*) AS total_items FROM receipt_items;

-- 3. Total Receipts Scanned (scalar)
SELECT COUNT(DISTINCT receipt_id) AS total_receipts FROM receipt_items;

-- 4. Avg Items per Receipt (scalar)
SELECT
    ROUND(
        COALESCE(
            COUNT(*)::numeric / NULLIF(COUNT(DISTINCT receipt_id), 0),
            0
        ),
        1
    ) AS avg_items_per_receipt
FROM receipt_items;

-- 5. DAU and WAU (line)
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

-- 6. Item Processing Funnel (row)
SELECT '1. Items Scanned' AS stage, COUNT(*) AS items FROM receipt_items
UNION ALL
SELECT '2. Matched to Food DB' AS stage, COUNT(*) AS items FROM receipt_items WHERE match_id IS NOT NULL
UNION ALL
SELECT '3. Nutrition Scored' AS stage, COUNT(*) AS items FROM receipt_items WHERE score IS NOT NULL
UNION ALL
SELECT '4. High Confidence (>= 0.85)' AS stage, COUNT(*) AS items FROM receipt_items WHERE match_confidence >= 0.85;

-- 7. Daily Receipts & Active Users (bar)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(DISTINCT receipt_id) AS receipts_scanned,
    COUNT(DISTINCT user_id) AS distinct_users
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 8. Items Scanned by Day of Week (bar)
SELECT
    TO_CHAR(created_at, 'Dy') AS day_of_week,
    COUNT(*) AS items_scanned
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY TO_CHAR(created_at, 'Dy'), EXTRACT(DOW FROM created_at)
ORDER BY EXTRACT(DOW FROM created_at);

-- 9. Active Days Distribution (bar)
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

-- 10. Receipts Scanned per User (bar)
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
