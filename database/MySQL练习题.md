# Bug Mall MySQL 实操练习

## 一、环境准备

### 1. 安装 MySQL（如果还没装）

- Windows：去 [MySQL官网](https://dev.mysql.com/downloads/installer/) 下载 MySQL Installer，安装时选 "Server only" 就够用，记住设置的 root 密码
- Mac：`brew install mysql` 然后 `brew services start mysql`

### 2. 导入本项目的数据库

打开终端，进入项目的 `database` 文件夹，执行：

```bash
mysql -u root -p --default-character-set=utf8mb4 < schema.sql
```

输入密码后回车，会自动创建一个叫 `bug_mall` 的数据库并插入好所有数据（包括故意埋的12个数据问题）。

> **Windows 用户注意**：如果不加 `--default-character-set=utf8mb4` 这个参数，导入中文数据时可能会报
> `ERROR 1366: Incorrect string value` 这类编码错误，一定记得加上这个参数。

### 3. 连接进去看一眼

```bash
mysql -u root -p bug_mall
```

进去后先跑这两条，确认数据导入成功：

```sql
SHOW TABLES;
SELECT * FROM products;
```

---

## 二、基础操作练习（先热身）

1. 查看 `orders` 表的表结构
2. 查询所有"手机"分类的商品，按价格从高到低排序
3. 查询库存小于5的商品有哪些
4. 把 "机械键盘" 的价格改成 359 元
5. 插入一条新用户 `charlie`，密码 `charliepass`，手机号 `13600001111`
6. 统计 `products` 表一共有多少条商品记录
7. 按分类分组，统计每个分类下有多少个商品、平均价格是多少

<details>
<summary>点击查看参考答案</summary>

```sql
-- 1
DESC orders;

-- 2
SELECT * FROM products WHERE category = '手机' ORDER BY price DESC;

-- 3
SELECT * FROM products WHERE stock < 5;

-- 4
UPDATE products SET price = 359 WHERE name = '机械键盘';

-- 5
INSERT INTO users (username, password, phone) VALUES ('charlie', 'charliepass', '13600001111');

-- 6
SELECT COUNT(*) FROM products;

-- 7
SELECT category, COUNT(*) AS 商品数, AVG(price) AS 平均价格
FROM products
GROUP BY category;
```

</details>

---

## 三、找脏数据练习（重点！这是测试岗位最实用的SQL能力）

下面12道题，分别对应 `schema.sql` 里注释标注的"数据问题1~12"。
**先自己写SQL去查，查完再对照答案，看是不是抓到了同一个问题。**

### 数据问题1：找出库存为负数的商品

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM products WHERE stock < 0;
```
应该能查到"无线充电器"，库存 -3。这条数据模拟的正是接口测试里发现的"结算超卖"bug落到数据库里的真实后果。
</details>

### 数据问题2：找出价格为0的商品

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM products WHERE price = 0;
```
</details>

### 数据问题3：找出用户名重复的记录

<details>
<summary>参考答案</summary>

```sql
SELECT username, COUNT(*) AS 重复次数
FROM users
GROUP BY username
HAVING COUNT(*) > 1;
```
这是查重复数据最经典的写法：`GROUP BY` 分组 + `HAVING COUNT(*) > 1`。
如果想看具体是哪几条记录（带上id），可以：
```sql
SELECT * FROM users WHERE username IN (
  SELECT username FROM users GROUP BY username HAVING COUNT(*) > 1
);
```
</details>

### 数据问题4：找出手机号和邮箱都为空的用户

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM users WHERE phone IS NULL AND email IS NULL;
```
注意：判断NULL要用 `IS NULL`，不能用 `= NULL`（这是很多新手会犯的错，`= NULL` 永远查不出结果）。
</details>

### 数据问题5：找出优惠券配置中 value 为负数的异常数据

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM coupons WHERE value < 0;
```
</details>

### 数据问题6：找出订单表 total 和实际订单明细总额不一致的订单（重点题！）

<details>
<summary>参考答案</summary>

```sql
SELECT o.id AS 订单号, o.total AS 订单记录总价,
       SUM(oi.qty * oi.price) AS 明细计算总价
FROM orders o
JOIN order_items oi ON o.id = oi.order_id
GROUP BY o.id, o.total
HAVING o.total <> SUM(oi.qty * oi.price);
```
这道题练的是 `JOIN` + `GROUP BY` + `HAVING` 的组合用法，是验证"订单金额是否正确"这类业务数据一致性问题时最常用的查询模式。
应该能查到订单2：total记录的是999，但明细算出来应该是 4999*2=9998，两者不一致。
</details>

### 数据问题7：找出 user_id 指向不存在用户的孤儿订单

<details>
<summary>参考答案</summary>

```sql
SELECT o.*
FROM orders o
LEFT JOIN users u ON o.user_id = u.id
WHERE u.id IS NULL;
```
`LEFT JOIN` + `WHERE 右表.id IS NULL` 是找"孤儿数据"（外键指向不存在的记录）的标准写法，请务必掌握，这在实际测试工作中非常常用。
</details>

### 数据问题8：找出 product_id 指向不存在商品的孤儿订单明细

<details>
<summary>参考答案</summary>

```sql
SELECT oi.*
FROM order_items oi
LEFT JOIN products p ON oi.product_id = p.id
WHERE p.id IS NULL;
```
</details>

### 数据问题9：找出购物车里数量为负数的记录

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM cart WHERE qty < 0;
```
</details>

### 数据问题10：找出购物车里 product_id 指向不存在商品的孤儿记录

<details>
<summary>参考答案</summary>

```sql
SELECT c.*
FROM cart c
LEFT JOIN products p ON c.product_id = p.id
WHERE p.id IS NULL;
```
</details>

### 数据问题11：找出评论表里包含疑似XSS攻击特征的记录

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM comments
WHERE content LIKE '%<script%'
   OR content LIKE '%onerror=%'
   OR content LIKE '%onload=%';
```
这道题练的是 `LIKE` 模糊匹配，实际工作中做数据安全审计、排查是否有恶意内容已经落库时会用到类似思路。
</details>

### 数据问题12：找出内容为空(NULL)的异常评论

<details>
<summary>参考答案</summary>

```sql
SELECT * FROM comments WHERE content IS NULL;
```
</details>

---

## 四、进阶练习（选做）

1. 查询每个用户下的订单数量和订单总金额（提示：`LEFT JOIN` + `GROUP BY`，注意没有下单的用户订单数应该是0不是不显示）
2. 查询从未被任何人购买过的商品（提示：商品表和order_items做 `LEFT JOIN` 找不存在关联的）
3. 用一条SQL同时找出"孤儿订单"和"孤儿购物车项"，输出格式为：`类型 | 记录ID`（提示：用 `UNION`）

<details>
<summary>参考答案</summary>

```sql
-- 1
SELECT u.username, COUNT(o.id) AS 订单数, COALESCE(SUM(o.total), 0) AS 总金额
FROM users u
LEFT JOIN orders o ON u.id = o.user_id
GROUP BY u.id, u.username;

-- 2
SELECT p.*
FROM products p
LEFT JOIN order_items oi ON p.id = oi.product_id
WHERE oi.id IS NULL;

-- 3
SELECT '孤儿订单' AS 类型, o.id AS 记录ID
FROM orders o LEFT JOIN users u ON o.user_id = u.id
WHERE u.id IS NULL
UNION
SELECT '孤儿购物车项' AS 类型, c.id AS 记录ID
FROM cart c LEFT JOIN products p ON c.product_id = p.id
WHERE p.id IS NULL;
```

</details>

## 五、练完之后怎么用到实际测试工作中

真实工作场景里，你会经常遇到这种情况：
**接口返回的数据"看起来"是对的，但其实数据库里已经埋了脏数据，只是刚好没有触发到接口的展示逻辑。**

比如这个项目里，如果只测接口和页面，你很难注意到"订单2的total字段和明细金额不一致"这种问题——
因为接口直接返回了 `orders.total` 字段，页面也直接显示这个字段，不会自己去重新计算校验。
**只有直接连数据库查，才能发现这类"数据本身就是错的"问题。**

这也是为什么测试岗位JD里经常写"熟悉SQL、能独立排查数据问题"——这是接口测试和UI测试都覆盖不到的一层。
