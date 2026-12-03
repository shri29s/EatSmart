-- ============================================================================
-- Dashboard 2: Product Usage
-- ============================================================================

-- 1. DAU & WAU
WITH daily AS (
    SELECT
        DATE_TRUNC('day', created_at)::date AS day,
        COUNT(DISTINCT user_id) AS dau
    FROM user_events
    WHERE 1 = 1
        [[AND {{created_at}}]]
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

-- 2. Events by feature
SELECT
    feature,
    event_name,
    COUNT(*) AS event_count,
    COUNT(DISTINCT user_id) AS unique_users
FROM user_events
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY feature, event_name
ORDER BY event_count DESC;

-- 3. Active days per user
SELECT
    user_id,
    COUNT(DISTINCT DATE_TRUNC('day', created_at)::date) AS active_days,
    COUNT(*) AS total_events
FROM user_events
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY user_id
ORDER BY active_days DESC;

-- 4. Onboarding -> Scan -> Confirm -> Report funnel (use Metabase Funnel visualization)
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
