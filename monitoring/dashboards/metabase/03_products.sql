-- ============================================================================
-- Dashboard 3: Products
-- ============================================================================

-- 1. Most bought products (by distinct buyers)
SELECT
    name,
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(DISTINCT user_id) AS distinct_buyers,
    COUNT(*) AS total_purchases,
    ROUND(AVG(score)::numeric, 1) AS avg_health_score
FROM receipt_items
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY name, COALESCE(category, 'Uncategorized')
ORDER BY distinct_buyers DESC, total_purchases DESC
LIMIT 20;

-- 2. Most scanned category
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS item_count,
    COUNT(DISTINCT user_id) AS distinct_users,
    ROUND(AVG(score)::numeric, 1) AS avg_health_score
FROM receipt_items
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY item_count DESC;

-- 3. Unmatched items list
SELECT
    raw_name,
    name,
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS occurrences,
    COUNT(DISTINCT user_id) AS distinct_users,
    ROUND(AVG(match_confidence)::numeric, 2) AS avg_confidence
FROM receipt_items
WHERE match_id IS NULL
    [[AND {{created_at}}]]
GROUP BY raw_name, name, COALESCE(category, 'Uncategorized')
ORDER BY occurrences DESC
LIMIT 50;
