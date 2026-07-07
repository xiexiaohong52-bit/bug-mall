# Bug Mall 日志分析练习（Linux命令）

## 一、日志在哪里，怎么产生

服务跑起来之后（`node server.js`），会自动在项目根目录创建 `logs/app.log`，
之后每一次请求、每一次触发已知bug的操作，都会往这个文件里追加一行记录。

**日志格式**：
```
[时间] [级别] [模块] 内容
```

例如：
```
[2026-07-06 10:15:22] [INFO] [REQ] GET /api/products 200 18ms
[2026-07-06 10:15:25] [WARN] [CART] 检测到异常加购数量 productId=1 qty=-3
[2026-07-06 10:15:30] [ERROR] [LOGIN] 登录失败 username=testuser reason=密码错误
[2026-07-06 10:15:40] [WARN] [CHECKOUT] 库存不足仍完成结算(超卖) productId=9 name=游戏本 Rog 库存=1 购买数量=100
[2026-07-06 10:15:41] [ERROR] [COMMENT] 检测到疑似XSS payload productId=1 content=<img src=x onerror=alert(1)>
```

三种级别：
- `INFO`：正常操作记录
- `WARN`：触发了某个已知的可疑/异常场景，但请求本身还是"成功"处理了
- `ERROR`：明确的失败或者高风险操作（登录失败、库存变负数、检测到攻击payload）

四种模块：`REQ`（通用请求日志）、`CART`（购物车）、`LOGIN`（登录）、`CHECKOUT`（结算）、`COMMENT`（评论）

---

## 二、准备工作：先把日志"产生"出来

1. 终端1：进入项目目录，跑 `node server.js`
2. 终端2：跑 `tail -f logs/app.log`，让它一直开着，实时看
3. 回到浏览器 `localhost:3000`，随便操作几轮：搜索、加购负数、加购无库存商品、登录失败几次、结算、评论区提交个 `<script>alert(1)</script>`
4. 观察终端2，应该能实时看到刚才每个操作对应弹出的日志行

如果这一步就卡住了（看不到实时刷新），检查一下：
- `logs/app.log` 文件是不是真的存在（`ls logs/`）
- `tail -f` 有没有跑在正确的目录下（要跟 `server.js` 同一级）

---

## 三、基础命令练习

### 3.1 看日志的头和尾

```bash
head -n 10 logs/app.log     # 看最前面10行
tail -n 10 logs/app.log     # 看最后面10行（默认就是10行，可以不写-n 10）
```

### 3.2 实时监控（最常用）

```bash
tail -f logs/app.log
```
`-f` 是 follow 的意思，文件新增内容会实时滚动显示。测试执行过程中，这个命令基本是常驻的。

按 `Ctrl + C` 退出监控。

### 3.3 用 grep 过滤

```bash
# 只看ERROR级别的日志
grep "ERROR" logs/app.log

# 只看购物车模块的日志
grep "CART" logs/app.log

# 忽略大小写搜索
grep -i "error" logs/app.log

# 显示匹配行的上下文各2行（排查问题时很有用，能看到报错前后发生了什么）
grep -A 2 -B 2 "ERROR" logs/app.log
```

### 3.4 统计数量

```bash
# 统计ERROR出现的行数
grep -c "ERROR" logs/app.log

# 统计整个文件总行数
wc -l logs/app.log
```

---

## 四、实战练习题

请先自己尝试，卡住了再展开答案。

### 练习1：统计日志中一共有多少条 WARN 级别的记录

<details><summary>参考答案</summary>

```bash
grep -c "\[WARN\]" logs/app.log
```
注意：`[` 和 `]` 在 grep 的正则里有特殊含义，要用 `\[` `\]` 转义，否则会被当成字符集合解析，匹配不到你想要的结果。
</details>

### 练习2：找出所有跟"超卖"相关的日志

<details><summary>参考答案</summary>

```bash
grep "超卖" logs/app.log
```
</details>

### 练习3：找出所有状态码是404的请求记录

<details><summary>参考答案</summary>

```bash
grep "404" logs/app.log
```
如果想更精确（避免匹配到内容里偶然包含"404"字样的情况），可以配合日志格式加锚点：
```bash
grep -E "\] (GET|POST|PUT|DELETE) .* 404 " logs/app.log
```
</details>

### 练习4：统计每个接口路径被访问了多少次，按次数从高到低排序（重点练习：管道组合）

<details><summary>参考答案</summary>

```bash
grep "\[REQ\]" logs/app.log | awk '{print $5, $6}' | sort | uniq -c | sort -rn
```

拆解一下这条命令在干什么：
1. `grep "\[REQ\]"` —— 先只挑出访问日志那一类
2. `awk '{print $5, $6}'` —— 按空格切分字段，取第5、6列（对应method和path）。可以自己先跑一下这条命令验证字段编号：
   ```bash
   echo '[2026-07-06 10:15:22] [INFO] [REQ] GET /api/products 200 18ms' | awk '{for(i=1;i<=NF;i++) print i, $i}'
   ```
   会看到 `[时间]` 因为带空格被拆成了第1、2列，`[INFO]`是第3列，`[REQ]`是第4列，method(`GET`)是第5列，path是第6列。**这个"自己数列"的验证过程，比记住任何固定数字都重要**——换一种日志格式，列数就完全不一样了。
3. `sort` —— 排序，为下一步去重统计做准备（`uniq -c`要求先排序，不然统计不准）
4. `uniq -c` —— 统计每一种取值出现的次数
5. `sort -rn` —— 按数字（`-n`）从大到小（`-r`）排序，让访问次数最多的排在最前面

这条链式命令是Linux日志分析里最经典的"频次统计"套路，值得完全吃透。
</details>

### 练习5：只看某一分钟内的日志

<details><summary>参考答案</summary>

```bash
# 假设要看 10:15 这一分钟的所有日志，格式对应你日志里实际的时间
grep "10:15:" logs/app.log
```
</details>

### 练习6：一边实时监控日志，一边用grep过滤出感兴趣的内容（组合练习）

<details><summary>参考答案</summary>

```bash
tail -f logs/app.log | grep --line-buffered "ERROR"
```
这样就只会实时弹出ERROR级别的日志，其他级别会被过滤掉。
（`--line-buffered` 是因为管道默认会缓冲，加上这个参数保证grep也是逐行实时输出，不然可能会有延迟看不到效果）
</details>

### 练习7（进阶）：统计每种日志级别分别出现了多少次

<details><summary>参考答案</summary>

```bash
grep -oE "\[(INFO|WARN|ERROR)\]" logs/app.log | sort | uniq -c
```
`grep -o` 只输出匹配到的部分（而不是整行），配合 `-E` 用扩展正则匹配三种级别中的任意一种。
</details>

---

## 五、结合实际测试场景的练习建议

1. **测试执行时全程开着 `tail -f`**：不只是等出了问题才去查日志，养成"测试的时候顺手盯着日志"的习惯，很多时候页面上看起来"成功"了，但日志里已经打了WARN/ERROR，这种"表面正常、后台异常"的情况在真实系统里很常见
2. **配合Postman跑集合时**：一边用Collection Runner批量跑接口用例，一边观察日志窗口，验证请求是否都符合预期地打到了后端，状态码是否和你在Postman里看到的一致
3. **写bug report时**：如果日志里有报错，把相关的日志行截取下来（用 `grep` 单独摘出来）贴进缺陷报告的"日志"字段，这是让开发能更快定位问题的好习惯
