-- ============================================================================
-- Tab 4: Pipeline Quality
-- ============================================================================

-- 1. Correction rate over time (%) (line)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(100.0 * SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS correction_rate_pct
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 2. Average match confidence over time (line)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(AVG(match_confidence)::numeric, 3) AS avg_match_confidence
FROM receipt_items
WHERE match_confidence IS NOT NULL [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 3. Match confidence distribution (bar)
SELECT
    CASE
        WHEN match_id IS NULL THEN 'Unmatched'
        WHEN match_confidence >= 0.85 THEN 'High (>= 0.85)'
        WHEN match_confidence >= 0.65 THEN 'Medium (0.65 - 0.84)'
        ELSE 'Low (< 0.65)'
    END AS confidence_band,
    COUNT(*) AS item_count
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY 1
ORDER BY item_count DESC;

-- 4. % below confidence threshold (< 0.65) (line)
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(
        100.0 * SUM(CASE WHEN match_id IS NULL OR COALESCE(match_confidence, 0) < 0.65 THEN 1 ELSE 0 END)
        / NULLIF(COUNT(*), 0),
        2
    ) AS pct_below_threshold
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 5. Most corrected items (row)
SELECT
    name,
    SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) AS corrected_count
FROM receipt_items
WHERE 1 = 1 [[AND {{created_at}}]]
GROUP BY name
HAVING SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) > 0
ORDER BY corrected_count DESC
LIMIT 20;
