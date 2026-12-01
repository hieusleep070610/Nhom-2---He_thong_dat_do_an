-- QuickBite sample data for MySQL Workbench
-- For a new database, start the backend once first so SQLAlchemy creates the latest model schema.
-- For an existing database, apply the required SQL migrations before running this seed.
-- Select your application schema in Workbench before executing this file.
-- Safe to re-run: catalog values are refreshed; account status, stock, and wallet balance are preserved.

SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO roles (id, name, description) VALUES
  (1, 'admin', 'Quản trị toàn hệ thống'),
  (2, 'kitchen', 'Xử lý đơn hàng tại bếp'),
  (3, 'customer', 'Đặt món và quản lý đơn cá nhân')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

INSERT INTO users (user_id, email, phone, password, full_name, address, is_active) VALUES
  (1, 'demo@quickbite.local', '0901234567', '$2b$12$65vH23XAC9svim6liCajr./SdRisTM.jEmXKNqW1pJ/l9Den5pz1G', 'Khách hàng mẫu', '123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh', TRUE)
ON DUPLICATE KEY UPDATE email = VALUES(email), phone = VALUES(phone), full_name = VALUES(full_name), address = VALUES(address);

INSERT INTO user_roles (user_id, role_id) VALUES (1, 3)
ON DUPLICATE KEY UPDATE role_id = VALUES(role_id);

INSERT INTO Wallet (Wallet_ID, User_ID, Balance, Status) VALUES (1, 1, 500000, 'ACTIVE')
ON DUPLICATE KEY UPDATE Status = VALUES(Status);

-- Mặc định vị trí cửa hàng theo model StoreSetting; không ghi đè ghim đã chỉnh trong trang quản trị.
INSERT INTO store_settings (id, address, latitude, longitude) VALUES
  (1, 'Số 310/3, Ngọc Đại, Xã Đại Mỗ, Huyện Từ Liêm, Đại Mỗ, Hà Nội, Việt Nam', 20.9869444, 105.7650000)
ON DUPLICATE KEY UPDATE id = 1;

INSERT INTO dish_categories (id, name, description, is_active) VALUES
  (1, 'Cơm', 'Các món cơm phần', 1),
  (2, 'Mì', 'Món mì và bún', 1),
  (3, 'Đồ uống', 'Nước uống và trà', 1),
  (4, 'Ăn nhẹ', 'Món ăn nhẹ', 1)
ON DUPLICATE KEY UPDATE description = VALUES(description), is_active = VALUES(is_active);

INSERT INTO dishes (id, name, price, description, is_available, category_id) VALUES
  (1, 'Cơm gà nướng mật ong', 55000, 'Cơm nóng, gà nướng mật ong, rau củ và nước sốt nhà làm.', 1, 1),
  (2, 'Cơm sườn trứng', 60000, 'Sườn nướng, trứng ốp la, cơm và đồ chua.', 1, 1),
  (3, 'Mì xào bò', 58000, 'Mì xào với bò, cải thìa và hành tây.', 1, 2),
  (4, 'Bún thịt nướng', 52000, 'Bún tươi, thịt nướng, rau sống và nước mắm.', 1, 2),
  (5, 'Trà đào cam sả', 30000, 'Trà đào, cam tươi và sả.', 1, 3),
  (6, 'Chả giò tôm thịt', 35000, 'Chả giò chiên giòn, dùng kèm rau và nước chấm.', 1, 4),
  (7, 'Cơm rang trứng', 42000, 'Cơm rang nóng với trứng và rau củ.', 1, 1),
  (8, 'Cơm bò xào rau củ', 65000, 'Cơm nóng ăn cùng bò xào rau củ.', 1, 1),
  (9, 'Cơm gà sốt mật ong', 56000, 'Gà áp chảo sốt mật ong ăn cùng cơm.', 1, 1),
  (10, 'Cơm sườn nướng', 58000, 'Sườn nướng ăn cùng cơm và rau củ.', 1, 1),
  (11, 'Cơm chiên tôm', 55000, 'Cơm chiên tôm và trứng.', 1, 1),
  (12, 'Cơm gà xé rau củ', 50000, 'Cơm gà xé ăn cùng rau củ.', 1, 1),
  (13, 'Mì xào gà', 52000, 'Mì trứng xào gà và rau củ.', 1, 2),
  (14, 'Mì xào bò rau củ', 60000, 'Mì trứng xào bò và rau củ.', 1, 2),
  (15, 'Mì xào tôm', 58000, 'Mì trứng xào tôm và rau củ.', 1, 2),
  (16, 'Bún chả', 55000, 'Bún tươi ăn cùng thịt heo nướng.', 1, 2),
  (17, 'Bún bò xào', 58000, 'Bún tươi ăn cùng bò xào gừng.', 1, 2),
  (18, 'Bún tôm thịt', 54000, 'Bún tươi ăn cùng tôm và thịt heo.', 1, 2),
  (19, 'Gỏi cuốn tôm thịt', 38000, 'Gỏi cuốn bánh tráng với tôm và thịt.', 1, 4),
  (20, 'Nem rán', 35000, 'Nem rán giòn với nhân thịt và trứng.', 1, 4),
  (21, 'Bánh tráng cuốn thịt', 40000, 'Bánh tráng cuốn thịt heo và rau củ.', 1, 4),
  (22, 'Chả giò tôm', 39000, 'Chả giò nhân tôm chiên giòn.', 1, 4),
  (23, 'Trà đào', 28000, 'Trà đen pha đào ngâm.', 1, 3),
  (24, 'Trà mật ong', 25000, 'Trà đen pha mật ong.', 1, 3),
  (25, 'Trà chanh', 22000, 'Trà đen pha chanh và đường.', 1, 3),
  (26, 'Cà phê sữa', 30000, 'Cà phê pha sữa tươi.', 1, 3),
  (27, 'Sữa đậu nành', 22000, 'Sữa đậu nành nấu với đường.', 1, 3),
  (28, 'Chè đào sữa', 32000, 'Đào ngâm dùng cùng sữa tươi.', 1, 3),
  (29, 'Bánh flan', 18000, 'Bánh flan trứng sữa.', 1, 4),
  (30, 'Khoai tây chiên', 30000, 'Khoai tây chiên giòn.', 1, 4)
ON DUPLICATE KEY UPDATE price = VALUES(price), description = VALUES(description), is_available = VALUES(is_available), category_id = VALUES(category_id);

INSERT INTO dish_toppings (dish_id, name, price) VALUES
  (1, 'Thêm trứng', 10000), (1, 'Thêm cơm', 8000),
  (2, 'Thêm trứng', 10000), (3, 'Thêm bò', 18000),
  (4, 'Thêm thịt nướng', 20000), (5, 'Thêm thạch đào', 8000)
ON DUPLICATE KEY UPDATE price = VALUES(price);

INSERT INTO `Ingredient` (Ingredient_ID, Ingredient_Name, Unit, min_stock, stock_quantity, unit_cost, is_active, allergens) VALUES
  (1, 'Gạo', 'kg', 5, 80, 22000, 1, ''),
  (2, 'Thịt gà', 'kg', 3, 30, 95000, 1, ''),
  (3, 'Mật ong', 'lít', 1, 8, 180000, 1, ''),
  (4, 'Thịt sườn', 'kg', 3, 25, 135000, 1, ''),
  (5, 'Trứng gà', 'quả', 20, 240, 3000, 1, 'Trứng'),
  (6, 'Mì trứng', 'kg', 2, 20, 35000, 1, 'Gluten, trứng'),
  (7, 'Thịt bò', 'kg', 2, 18, 220000, 1, ''),
  (8, 'Bún tươi', 'kg', 3, 25, 25000, 1, ''),
  (9, 'Thịt heo', 'kg', 3, 25, 110000, 1, ''),
  (10, 'Trà đen', 'kg', 1, 8, 160000, 1, ''),
  (11, 'Đào ngâm', 'kg', 1, 10, 65000, 1, ''),
  (12, 'Bánh tráng', 'gói', 10, 100, 12000, 1, 'Gluten'),
  (13, 'Tôm', 'kg', 1, 10, 200000, 1, 'Giáp xác'),
  (14, 'Rau củ tổng hợp', 'kg', 5, 30, 25000, 1, ''),
  (15, 'Gừng', 'kg', 1, 5, 45000, 1, ''),
  (16, 'Sữa tươi', 'lít', 3, 25, 32000, 1, 'Sữa'),
  (17, 'Cà phê', 'kg', 1, 5, 180000, 1, ''),
  (18, 'Đậu nành', 'kg', 2, 15, 40000, 1, 'Đậu nành'),
  (19, 'Chanh', 'kg', 1, 8, 35000, 1, ''),
  (20, 'Khoai tây', 'kg', 5, 25, 28000, 1, ''),
  (21, 'Đường', 'kg', 3, 20, 25000, 1, ''),
  (22, 'Dầu ăn', 'lít', 3, 20, 48000, 1, '')
ON DUPLICATE KEY UPDATE Ingredient_Name = VALUES(Ingredient_Name), Unit = VALUES(Unit), min_stock = VALUES(min_stock), unit_cost = COALESCE(unit_cost, VALUES(unit_cost)), is_active = VALUES(is_active), allergens = VALUES(allergens);

-- Keep sample opening balances visible in the stock movement history.
INSERT INTO inventory_transactions (
  ingredient_id, movement_type, quantity_delta, stock_before, stock_after,
  unit_cost, total_cost, note, reference_key
)
SELECT i.Ingredient_ID, 'opening', i.stock_quantity, 0, i.stock_quantity,
       i.unit_cost,
       CASE WHEN i.unit_cost IS NULL THEN NULL ELSE ROUND(i.stock_quantity * i.unit_cost, 2) END,
       'Số dư đầu kỳ dữ liệu mẫu', CONCAT('opening:', i.Ingredient_ID)
FROM `Ingredient` i
WHERE i.stock_quantity IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM inventory_transactions t
    WHERE t.reference_key = CONCAT('opening:', i.Ingredient_ID)
  );

-- Recipes use quantities per one medium serving. Existing stock is deliberately retained on re-run.
INSERT INTO Dish_Ingredient (Dish_ID, Ingredient_ID, Quantity)
SELECT v.dish_id, v.ingredient_id, v.quantity
FROM (
  SELECT 1 AS dish_id, 1 AS ingredient_id, 0.18 AS quantity UNION ALL
  SELECT 1, 2, 0.18 UNION ALL SELECT 1, 3, 0.015 UNION ALL
  SELECT 2, 1, 0.18 UNION ALL SELECT 2, 4, 0.20 UNION ALL SELECT 2, 5, 1 UNION ALL
  SELECT 3, 6, 0.18 UNION ALL SELECT 3, 7, 0.12 UNION ALL
  SELECT 4, 8, 0.20 UNION ALL SELECT 4, 9, 0.15 UNION ALL
  SELECT 5, 10, 0.008 UNION ALL SELECT 5, 11, 0.05 UNION ALL
  SELECT 6, 12, 0.03 UNION ALL SELECT 6, 9, 0.08 UNION ALL SELECT 6, 13, 0.04 UNION ALL
  SELECT 7, 1, 0.16 UNION ALL SELECT 7, 5, 1 UNION ALL SELECT 7, 22, 0.01 UNION ALL
  SELECT 8, 1, 0.16 UNION ALL SELECT 8, 7, 0.10 UNION ALL SELECT 8, 14, 0.05 UNION ALL
  SELECT 9, 1, 0.16 UNION ALL SELECT 9, 2, 0.15 UNION ALL SELECT 9, 3, 0.012 UNION ALL
  SELECT 10, 1, 0.16 UNION ALL SELECT 10, 4, 0.18 UNION ALL SELECT 10, 14, 0.04 UNION ALL
  SELECT 11, 1, 0.16 UNION ALL SELECT 11, 13, 0.05 UNION ALL SELECT 11, 5, 0.5 UNION ALL
  SELECT 12, 1, 0.16 UNION ALL SELECT 12, 2, 0.13 UNION ALL SELECT 12, 14, 0.04 UNION ALL
  SELECT 13, 6, 0.18 UNION ALL SELECT 13, 2, 0.10 UNION ALL SELECT 13, 14, 0.04 UNION ALL
  SELECT 14, 6, 0.18 UNION ALL SELECT 14, 7, 0.10 UNION ALL SELECT 14, 14, 0.04 UNION ALL
  SELECT 15, 6, 0.18 UNION ALL SELECT 15, 13, 0.05 UNION ALL SELECT 15, 14, 0.03 UNION ALL
  SELECT 16, 8, 0.20 UNION ALL SELECT 16, 9, 0.15 UNION ALL SELECT 16, 22, 0.01 UNION ALL
  SELECT 17, 8, 0.20 UNION ALL SELECT 17, 7, 0.10 UNION ALL SELECT 17, 15, 0.005 UNION ALL
  SELECT 18, 8, 0.20 UNION ALL SELECT 18, 13, 0.05 UNION ALL SELECT 18, 9, 0.08 UNION ALL
  SELECT 19, 12, 0.03 UNION ALL SELECT 19, 13, 0.04 UNION ALL SELECT 19, 9, 0.05 UNION ALL
  SELECT 20, 12, 0.03 UNION ALL SELECT 20, 9, 0.08 UNION ALL SELECT 20, 5, 0.5 UNION ALL SELECT 20, 22, 0.02 UNION ALL
  SELECT 21, 12, 0.03 UNION ALL SELECT 21, 9, 0.08 UNION ALL SELECT 21, 14, 0.03 UNION ALL
  SELECT 22, 12, 0.04 UNION ALL SELECT 22, 13, 0.08 UNION ALL SELECT 22, 22, 0.02 UNION ALL
  SELECT 23, 10, 0.008 UNION ALL SELECT 23, 11, 0.04 UNION ALL
  SELECT 24, 10, 0.008 UNION ALL SELECT 24, 3, 0.012 UNION ALL
  SELECT 25, 10, 0.008 UNION ALL SELECT 25, 19, 0.03 UNION ALL SELECT 25, 21, 0.02 UNION ALL
  SELECT 26, 17, 0.02 UNION ALL SELECT 26, 16, 0.15 UNION ALL SELECT 26, 21, 0.015 UNION ALL
  SELECT 27, 18, 0.03 UNION ALL SELECT 27, 21, 0.02 UNION ALL
  SELECT 28, 11, 0.05 UNION ALL SELECT 28, 16, 0.10 UNION ALL SELECT 28, 21, 0.02 UNION ALL
  SELECT 29, 5, 1 UNION ALL SELECT 29, 16, 0.08 UNION ALL SELECT 29, 21, 0.02 UNION ALL
  SELECT 30, 20, 0.20 UNION ALL SELECT 30, 22, 0.03
) AS v
WHERE NOT EXISTS (
  SELECT 1 FROM Dish_Ingredient di
  WHERE di.Dish_ID = v.dish_id AND di.Ingredient_ID = v.ingredient_id
);

INSERT INTO pickup_slots (id, label, start_time, end_time, max_servings, is_active) VALUES
  (1, '10:00', '10:00:00', '10:30:00', 40, 1),
  (2, '11:00', '11:00:00', '11:30:00', 50, 1),
  (3, '12:00', '12:00:00', '12:30:00', 60, 1),
  (4, '17:00', '17:00:00', '17:30:00', 50, 1),
  (5, '18:00', '18:00:00', '18:30:00', 60, 1),
  (6, '19:00', '19:00:00', '19:30:00', 40, 1)
ON DUPLICATE KEY UPDATE start_time = VALUES(start_time), end_time = VALUES(end_time), max_servings = VALUES(max_servings), is_active = VALUES(is_active);

-- Publish 30 sample menu entries: six different dishes per day for five days.
INSERT INTO daily_menus (menu_date, dish_id, quantity)
SELECT planned.menu_date, planned.dish_id, 30
FROM (
  SELECT CURDATE() AS menu_date, 1 AS dish_id UNION ALL SELECT CURDATE(), 2 UNION ALL SELECT CURDATE(), 3 UNION ALL SELECT CURDATE(), 4 UNION ALL SELECT CURDATE(), 5 UNION ALL SELECT CURDATE(), 6 UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY), 7 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY), 8 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY), 9 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY), 10 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY), 11 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY), 12 UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY), 13 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY), 14 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY), 15 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY), 16 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY), 17 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY), 18 UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY), 19 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY), 20 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY), 21 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY), 22 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY), 23 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY), 24 UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY), 25 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY), 26 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY), 27 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY), 28 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY), 29 UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY), 30
) AS planned
WHERE NOT EXISTS (
    SELECT 1 FROM daily_menus dm WHERE dm.menu_date = planned.menu_date AND dm.dish_id = planned.dish_id
  );

COMMIT;

-- Demo login: demo@quickbite.local / Foodie@123
-- To assign an admin account, register it through the app and assign role_id 1 in user_roles.
