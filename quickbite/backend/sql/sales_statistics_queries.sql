SELECT
    COALESCE(oi.dish_id, d.id) AS dish_id,
    COALESCE(d.name, oi.item_name) AS dish_name,
    oi.item_code,
    COUNT(DISTINCT o.id) AS total_orders,
    COALESCE(SUM(oi.quantity), 0) AS total_servings_sold,
    COALESCE(SUM(oi.line_total), 0) AS total_revenue
FROM order_items oi
JOIN orders o
    ON o.id = oi.order_id
LEFT JOIN dishes d
    ON d.id = oi.dish_id
    OR (oi.dish_id IS NULL AND d.name = oi.item_name)
WHERE o.status <> 'cancelled'
GROUP BY
    COALESCE(oi.dish_id, d.id),
    COALESCE(d.name, oi.item_name),
    oi.item_code
ORDER BY
    total_servings_sold DESC,
    dish_name ASC;

SELECT
    DATE(o.created_at) AS sale_date,
    COUNT(DISTINCT o.id) AS total_orders,
    COALESCE(SUM(oi.quantity), 0) AS total_servings_sold,
    COALESCE(SUM(oi.line_total), 0) AS total_revenue
FROM orders o
JOIN order_items oi
    ON oi.order_id = o.id
WHERE o.status <> 'cancelled'
GROUP BY
    DATE(o.created_at)
ORDER BY
    sale_date DESC;