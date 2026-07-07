-- ============================================================
-- Bug Mall 数据库脚本
-- 用法：mysql -u root -p --default-character-set=utf8mb4 < schema.sql
-- （Windows下如果不加 --default-character-set=utf8mb4 参数，
--  中文字符可能会导入失败，报 "Incorrect string value" 错误）
-- 或者进入 mysql 命令行后 source /完整路径/schema.sql
-- ============================================================

SET NAMES utf8mb4;

DROP DATABASE IF EXISTS bug_mall;
CREATE DATABASE bug_mall DEFAULT CHARACTER SET utf8mb4;
USE bug_mall;

-- ---------------- 商品表 ----------------
CREATE TABLE products (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INT NOT NULL,
  category VARCHAR(50),
  description VARCHAR(255)
);

INSERT INTO products (name, price, stock, category, description) VALUES
('iPhone 15', 5999.00, 5, '手机', '苹果最新款手机'),
('iphone 14', 4999.00, 3, '手机', '上一代苹果手机'),
('MacBook Pro', 12999.00, 2, '电脑', '专业级笔记本电脑'),
('AirPods Pro', 1899.00, 0, '配件', '无线降噪耳机'),
('iPad Air', 4399.00, 8, '平板', '轻薄平板电脑'),
('Apple Watch', 2999.00, 10, '配件', '智能手表'),
('小米手机 14', 3999.00, 6, '手机', '性价比之选'),
('华为 Mate 60', 6999.00, 4, '手机', '国产旗舰手机'),
('游戏本 Rog', 9999.00, 1, '电脑', '高性能游戏本'),
('机械键盘', 399.00, 20, '配件', '87键机械键盘'),
-- 【数据问题1】故意插入一条库存为负数的商品，模拟"结算超卖"之后的数据库真实状态
('无线充电器', 199.00, -3, '配件', '模拟超卖后库存变为负数的商品'),
-- 【数据问题2】故意插入一条价格为0的商品（可能是配置错误或者测试脏数据）
('赠品-数据线', 0.00, 100, '配件', '价格配置异常，应该核实是否为赠品');

-- ---------------- 用户表 ----------------
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  username VARCHAR(50) NOT NULL,
  password VARCHAR(100) NOT NULL,
  phone VARCHAR(20),
  email VARCHAR(100)
);

INSERT INTO users (username, password, phone, email) VALUES
('testuser', '123456', '13800000000', 'testuser@example.com'),
-- 【数据问题3】故意插入一条重复用户名的记录（现实中很可能是注册接口没做唯一性校验导致的脏数据）
('testuser', 'abc123', '13900000000', NULL),
('alice', 'alice@2024', '13711112222', 'alice@example.com'),
-- 【数据问题4】故意插入一条邮箱和手机号都为空的记录
('bob', 'bobpass', NULL, NULL);

-- ---------------- 优惠券表 ----------------
CREATE TABLE coupons (
  code VARCHAR(30) PRIMARY KEY,
  type VARCHAR(10) NOT NULL,   -- percent | fixed
  value DECIMAL(10,2) NOT NULL
);

INSERT INTO coupons (code, type, value) VALUES
('SAVE10', 'percent', 10),
('SAVE50', 'fixed', 50),
-- 【数据问题5】故意插入一条 value 为负数的异常优惠券配置
('BADCOUPON', 'fixed', -20);

-- ---------------- 订单表 ----------------
CREATE TABLE orders (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT,
  total DECIMAL(10,2) NOT NULL,
  coupon_code VARCHAR(30),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO orders (id, user_id, total, coupon_code, created_at) VALUES
(1, 1, 5999.00, NULL, '2026-06-20 10:00:00'),
-- 【数据问题6】故意让订单2的total和它对应的order_items总额不一致（后面会插入不匹配的明细）
(2, 1, 999.00, 'SAVE10', '2026-06-21 15:30:00'),
-- 【数据问题7】故意插入一条 user_id 指向不存在用户的孤儿订单
(3, 999, 4399.00, NULL, '2026-06-22 09:00:00');

-- ---------------- 订单明细表 ----------------
CREATE TABLE order_items (
  id INT PRIMARY KEY AUTO_INCREMENT,
  order_id INT NOT NULL,
  product_id INT,
  name VARCHAR(100),
  qty INT NOT NULL,
  price DECIMAL(10,2) NOT NULL
);

INSERT INTO order_items (order_id, product_id, name, qty, price) VALUES
(1, 1, 'iPhone 15', 1, 5999.00),
-- 订单2的明细实际总额是 4999*2=9998，但orders表里total写的是999，明显不一致（数据问题6的具体表现）
(2, 2, 'iphone 14', 2, 4999.00),
-- 【数据问题8】故意插入一条 product_id 指向不存在商品的孤儿明细（模拟商品被删除后遗留的脏数据）
(3, 888, '已下架商品', 1, 4399.00);

-- ---------------- 购物车表 ----------------
CREATE TABLE cart (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT,
  product_id INT,
  qty INT NOT NULL
);

INSERT INTO cart (user_id, product_id, qty) VALUES
(1, 5, 2),
-- 【数据问题9】负数数量的购物车脏数据（对应接口层的BUG-3）
(1, 1, -1),
-- 【数据问题10】product_id指向不存在的商品（孤儿购物车项）
(3, 777, 1);

-- ---------------- 评论表 ----------------
CREATE TABLE comments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  product_id INT,
  content TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO comments (product_id, content, created_at) VALUES
(1, '质量很好，物流也很快', '2026-06-20 12:00:00'),
-- 【数据问题11】已经被写入库里的XSS payload，模拟真实攻击已经落库的场景
(1, '<img src=x onerror=alert(1)>', '2026-06-21 08:00:00'),
-- 【数据问题12】content为NULL的异常评论数据
(3, NULL, '2026-06-22 09:30:00');
