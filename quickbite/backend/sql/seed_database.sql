-- QuickBite sample data for MySQL Workbench
-- Run after the backend has created the tables (SQLAlchemy create_all).
-- Select your application schema in Workbench before executing this file.
-- Safe to re-run: catalog values are refreshed; stock and wallet balance are preserved.

SET NAMES utf8mb4;
START TRANSACTION;

INSERT INTO roles (id, name, description) VALUES
  (1, 'admin', 'Quản trị toàn hệ thống'),
  (2, 'kitchen', 'Xử lý đơn hàng tại bếp'),
  (3, 'customer', 'Đặt món và quản lý đơn cá nhân')
ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description);

INSERT INTO users (user_id, email, phone, password, full_name, address) VALUES
  (1, 'demo@quickbite.local', '0901234567', '$2b$12$65vH23XAC9svim6liCajr./SdRisTM.jEmXKNqW1pJ/l9Den5pz1G', 'Khách hàng mẫu', '123 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh')
ON DUPLICATE KEY UPDATE email = VALUES(email), phone = VALUES(phone), full_name = VALUES(full_name), address = VALUES(address);

INSERT INTO user_roles (user_id, role_id) VALUES (1, 3)
ON DUPLICATE KEY UPDATE role_id = VALUES(role_id);

INSERT INTO Wallet (Wallet_ID, User_ID, Balance, Status) VALUES (1, 1, 500000, 'ACTIVE')
ON DUPLICATE KEY UPDATE Status = VALUES(Status);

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
  (6, 'Chả giò tôm thịt', 35000, 'Chả giò chiên giòn, dùng kèm rau và nước chấm.', 1, 4)
ON DUPLICATE KEY UPDATE price = VALUES(price), description = VALUES(description), is_available = VALUES(is_available), category_id = VALUES(category_id);

INSERT INTO dish_toppings (dish_id, name, price) VALUES
  (1, 'Thêm trứng', 10000), (1, 'Thêm cơm', 8000),
  (2, 'Thêm trứng', 10000), (3, 'Thêm bò', 18000),
  (4, 'Thêm thịt nướng', 20000), (5, 'Thêm thạch đào', 8000)
ON DUPLICATE KEY UPDATE price = VALUES(price);

INSERT INTO `Ingredient` (Ingredient_ID, Ingredient_Name, Unit, min_stock, stock_quantity, is_active, allergens) VALUES
  (1, 'Gạo', 'kg', 5, 80, 1, ''),
  (2, 'Thịt gà', 'kg', 3, 30, 1, ''),
  (3, 'Mật ong', 'lít', 1, 8, 1, ''),
  (4, 'Thịt sườn', 'kg', 3, 25, 1, ''),
  (5, 'Trứng gà', 'quả', 20, 240, 1, 'Trứng'),
  (6, 'Mì trứng', 'kg', 2, 20, 1, 'Gluten, trứng'),
  (7, 'Thịt bò', 'kg', 2, 18, 1, ''),
  (8, 'Bún tươi', 'kg', 3, 25, 1, ''),
  (9, 'Thịt heo', 'kg', 3, 25, 1, ''),
  (10, 'Trà đen', 'kg', 1, 8, 1, ''),
  (11, 'Đào ngâm', 'kg', 1, 10, 1, ''),
  (12, 'Bánh tráng', 'gói', 10, 100, 1, 'Gluten'),
  (13, 'Tôm', 'kg', 1, 10, 1, 'Giáp xác')
ON DUPLICATE KEY UPDATE Ingredient_Name = VALUES(Ingredient_Name), Unit = VALUES(Unit), min_stock = VALUES(min_stock), is_active = VALUES(is_active), allergens = VALUES(allergens);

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
  SELECT 6, 12, 0.03 UNION ALL SELECT 6, 9, 0.08 UNION ALL SELECT 6, 13, 0.04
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

-- Publish sample menu for today and the next six days. Avoid duplicate date/dish rows.
INSERT INTO daily_menus (menu_date, dish_id, quantity)
SELECT dates.menu_date, d.id, 30
FROM (
  SELECT CURDATE() AS menu_date UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY) UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 2 DAY) UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 3 DAY) UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 4 DAY) UNION ALL SELECT DATE_ADD(CURDATE(), INTERVAL 5 DAY) UNION ALL
  SELECT DATE_ADD(CURDATE(), INTERVAL 6 DAY)
) AS dates
CROSS JOIN dishes d
WHERE d.id BETWEEN 1 AND 6
  AND NOT EXISTS (
    SELECT 1 FROM daily_menus dm WHERE dm.menu_date = dates.menu_date AND dm.dish_id = d.id
  );

COMMIT;

-- Demo login: demo@quickbite.local / Foodie@123
-- To assign an admin account, register it through the app and assign role_id 1 in user_roles.
