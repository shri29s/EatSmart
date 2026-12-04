-- ============================================================================
-- Tab 3: Products & Nutrition
-- ============================================================================

-- 1. Most scanned category (bar)
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS item_count
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY item_count DESC;

-- 2. Health bucket distribution (pie)
SELECT
    bucket,
    COUNT(*) AS item_count
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY bucket
ORDER BY item_count DESC;

-- 3. Top spending by category (INR) (bar)
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    ROUND(COALESCE(SUM(price), 0)::numeric, 2) AS total_spend_inr
FROM receipt_items
WHERE price IS NOT NULL [[AND {{created_at}}]]
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY total_spend_inr DESC;

-- 4. Average health score by category (bar)
SELECT
    COALESCE(category, 'Uncategorized') AS category,
    ROUND(AVG(score)::numeric, 1) AS avg_health_score
FROM receipt_items
WHERE score IS NOT NULL [[AND {{created_at}}]]
GROUP BY COALESCE(category, 'Uncategorized')
ORDER BY avg_health_score DESC;

-- 5. Most bought products (row)
SELECT
    name,
    COUNT(*) AS total_purchases
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY name
ORDER BY total_purchases DESC
LIMIT 15;

-- 6. Unmatched items list (table)
SELECT
    raw_name,
    name,
    COALESCE(category, 'Uncategorized') AS category,
    COUNT(*) AS occurrences,
    ROUND(AVG(match_confidence)::numeric, 2) AS avg_confidence
FROM receipt_items
WHERE match_id IS NULL [[AND {{created_at}}]]
GROUP BY raw_name, name, COALESCE(category, 'Uncategorized')
ORDER BY occurrences DESC
LIMIT 50;
