-- ============================================================================
-- Dashboard 4: Pipeline Quality
-- ============================================================================

-- 1. User correction rate over time
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    COUNT(*) AS total_items,
    SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) AS corrected_items,
    ROUND(100.0 * SUM(CASE WHEN user_corrected THEN 1 ELSE 0 END) / NULLIF(COUNT(*), 0), 2) AS correction_rate_pct
FROM receipt_items
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 2. Average match confidence score over time
SELECT
    DATE_TRUNC('day', created_at)::date AS day,
    ROUND(AVG(match_confidence)::numeric, 3) AS avg_match_confidence,
    COUNT(*) AS items_evaluated
FROM receipt_items
WHERE match_confidence IS NOT NULL
    [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;

-- 3. % of items below match confidence threshold (0.65)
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
WHERE 1 = 1
    [[AND {{created_at}}]]
GROUP BY 1
ORDER BY 1;
