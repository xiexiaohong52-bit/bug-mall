const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");
const db = require("./data");
const logger = require("./logger");

const PORT = 3000;
const PUBLIC_DIR = path.join(__dirname, "public");

const MIME = {
  ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg"
};

function sendJSON(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise(resolve => {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch { resolve({}); }
    });
  });
}

// 根据请求头里的 Authorization: Bearer <token> 找到当前登录用户
// 没有token或token无效返回 null
function getAuthUser(req) {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7);
  return db.tokens[token] || null;
}

function serveStatic(req, res, pathname) {
  let filePath = pathname === "/" ? "/index.html" : pathname;
  filePath = path.join(PUBLIC_DIR, filePath);
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end(); }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not Found"); }
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const query = parsed.query;
  const method = req.method;

  // 记录每一个请求的访问日志（类似 Nginx access log），响应结束时统一打一条
  const startTime = Date.now();
  res.on("finish", () => {
    const duration = Date.now() - startTime;
    const level = res.statusCode >= 500 ? "ERROR" : res.statusCode >= 400 ? "WARN" : "INFO";
    logger[level.toLowerCase()]("REQ", `${method} ${pathname} ${res.statusCode} ${duration}ms`);
  });

  // ---------------- 商品相关 ----------------
  if (pathname === "/api/products" && method === "GET") {
    let list = [...db.products];
    const { search, sort, category } = query;

    // 【BUG-1】搜索区分大小写：搜 "iphone" 全小写搜不到 "iPhone 15"
    if (search) list = list.filter(p => p.name.includes(search));
    if (category) list = list.filter(p => p.category === category);

    // 【BUG-2】按价格排序用了字符串比较而不是数字比较，价格出现两位数和四位数混排时顺序错误
    if (sort === "price_asc") list.sort((a, b) => String(a.price).localeCompare(String(b.price)));
    else if (sort === "price_desc") list.sort((a, b) => String(b.price).localeCompare(String(a.price)));
    else if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));

    return sendJSON(res, 200, { code: 0, data: list });
  }

  let m = pathname.match(/^\/api\/products\/(\d+)$/);
  if (m && method === "GET") {
    const product = db.products.find(p => p.id === Number(m[1]));
    if (!product) return sendJSON(res, 404, { code: 1, message: "商品不存在" });
    return sendJSON(res, 200, { code: 0, data: product });
  }

  // ---------------- 购物车相关 ----------------
  if (pathname === "/api/cart" && method === "POST") {
    const body = await readBody(req);
    const { productId, qty } = body;
    const product = db.products.find(p => p.id === Number(productId));
    if (!product) return sendJSON(res, 404, { code: 1, message: "商品不存在" });

    // 【BUG-3】没有校验 qty 必须为正整数：传 0、负数、小数都会"成功"加入购物车
    if (!Number.isInteger(qty) || qty <= 0) {
      logger.warn("CART", `检测到异常加购数量 productId=${product.id} qty=${qty}`);
    }
    // 【BUG-4】没有校验库存：库存为0的商品依然可以加入购物车
    if (product.stock === 0) {
      logger.warn("CART", `尝试加购无库存商品 productId=${product.id} name=${product.name}`);
    }

    const existing = db.cart.find(c => c.productId === product.id);
    if (existing) existing.qty += qty;
    else db.cart.push({ id: db.getNextCartId(), productId: product.id, qty });

    return sendJSON(res, 200, { code: 0, message: "已加入购物车" });
  }

  if (pathname === "/api/cart" && method === "GET") {
    const detail = db.cart.map(item => {
      const product = db.products.find(p => p.id === item.productId);
      return {
        cartId: item.id, productId: item.productId,
        name: product ? product.name : "未知商品",
        price: product ? product.price : 0,
        qty: item.qty,
        subtotal: product ? product.price * item.qty : 0
      };
    });
    // 【BUG-5】总价没有做 "不能小于0" 的保护，qty为负数时总价会变负
    const total = detail.reduce((sum, item) => sum + item.subtotal, 0);
    return sendJSON(res, 200, { code: 0, data: { items: detail, total } });
  }

  m = pathname.match(/^\/api\/cart\/(\d+)$/);
  if (m && method === "PUT") {
    const body = await readBody(req);
    const item = db.cart.find(c => c.id === Number(m[1]));
    if (!item) {
      // 【BUG-6】对不存在的购物车项返回了 200 而不是 404
      return sendJSON(res, 200, { code: 0, message: "更新成功" });
    }
    item.qty = body.qty; // 同样没有校验合法性
    return sendJSON(res, 200, { code: 0, message: "更新成功" });
  }
  if (m && method === "DELETE") {
    const idx = db.cart.findIndex(c => c.id === Number(m[1]));
    if (idx === -1) return sendJSON(res, 404, { code: 1, message: "购物车项不存在" });
    db.cart.splice(idx, 1);
    return sendJSON(res, 200, { code: 0, message: "删除成功" });
  }

  // ---------------- 登录 ----------------
  if (pathname === "/api/login" && method === "POST") {
    const body = await readBody(req);
    const { username, password } = body;
    const user = db.users.find(u => u.username === username);
    if (!user) {
      logger.error("LOGIN", `登录失败 username=${username} reason=用户不存在`);
      return sendJSON(res, 401, { code: 1, message: "用户名或密码错误" });
    }

    // 【BUG-7】密码比较忽略大小写，含字母的密码存在被大小写变体绕过登录的风险
    if (user.password.toLowerCase() !== String(password).toLowerCase()) {
      logger.error("LOGIN", `登录失败 username=${username} reason=密码错误`);
      return sendJSON(res, 401, { code: 1, message: "用户名或密码错误" });
    }
    logger.info("LOGIN", `登录成功 username=${username}`);

    // 生成一个简单的token（真实项目会用JWT等更安全的方式，这里只是为了演示鉴权流程）
    const token = `token_${user.id}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    db.tokens[token] = { userId: user.id, username: user.username, isAdmin: user.isAdmin };

    return sendJSON(res, 200, {
      code: 0, message: "登录成功",
      data: { username: user.username, isAdmin: user.isAdmin, token }
    });
  }

  // ---------------- 优惠券 & 结算 ----------------
  m = pathname.match(/^\/api\/coupons\/([A-Za-z0-9]+)$/);
  if (m && method === "GET") {
    const coupon = db.coupons.find(c => c.code === m[1].toUpperCase());
    if (!coupon) return sendJSON(res, 404, { code: 1, message: "优惠券不存在或已失效" });
    return sendJSON(res, 200, { code: 0, data: coupon });
  }

  if (pathname === "/api/checkout" && method === "POST") {
    const body = await readBody(req);
    const { couponCode } = body;
    if (db.cart.length === 0) return sendJSON(res, 400, { code: 1, message: "购物车为空" });

    let total = 0;
    const orderItems = [];
    for (const item of db.cart) {
      const product = db.products.find(p => p.id === item.productId);
      if (!product) continue;
      // 【BUG-9】结算时没有二次校验库存是否充足（超卖问题），库存可被扣成负数
      if (item.qty > product.stock) {
        logger.warn("CHECKOUT", `库存不足仍完成结算(超卖) productId=${product.id} name=${product.name} 库存=${product.stock} 购买数量=${item.qty}`);
      }
      product.stock -= item.qty;
      if (product.stock < 0) {
        logger.error("CHECKOUT", `商品库存已变为负数 productId=${product.id} stock=${product.stock}`);
      }
      total += product.price * item.qty;
      orderItems.push({ productId: product.id, name: product.name, qty: item.qty, price: product.price });
    }

    if (couponCode) {
      const coupon = db.coupons.find(c => c.code === couponCode.toUpperCase());
      if (coupon) {
        if (coupon.type === "percent") total = total * (1 - coupon.value / 100);
        // 【BUG-10】立减券没有"不能低于0"的保护
        else if (coupon.type === "fixed") {
          total = total - coupon.value;
          if (total < 0) logger.warn("CHECKOUT", `立减券导致总价为负 couponCode=${couponCode} total=${total.toFixed(2)}`);
        }
      } else {
        // 【BUG-11】不存在的优惠券码被静默忽略，不报错不提示
        logger.warn("CHECKOUT", `使用了不存在的优惠券码但被静默忽略 couponCode=${couponCode}`);
      }
    }

    const authUser = getAuthUser(req); // 未登录也允许下单，userId会是null（保持向后兼容之前的测试用例）

    const order = {
      id: db.getNextOrderId(), items: orderItems,
      total: Number(total.toFixed(2)),
      couponCode: couponCode || null,
      userId: authUser ? authUser.userId : null,
      createdAt: new Date().toISOString()
    };
    db.orders.push(order);
    // 【BUG-12】下单成功后服务端没有清空购物车

    return sendJSON(res, 200, { code: 0, message: "下单成功", data: order });
  }

  if (pathname === "/api/orders" && method === "GET") {
    return sendJSON(res, 200, { code: 0, data: db.orders });
  }

  // ---------------- 权限测试专用端点 ----------------

  // 正确实现的对照组：只返回"我自己"的订单，用来对比下面IDOR的错误写法
  if (pathname === "/api/my/orders" && method === "GET") {
    const authUser = getAuthUser(req);
    if (!authUser) return sendJSON(res, 401, { code: 1, message: "请先登录" });
    const myOrders = db.orders.filter(o => o.userId === authUser.userId);
    return sendJSON(res, 200, { code: 0, data: myOrders });
  }

  // 【BUG-14 水平越权/IDOR】查询单个订单详情，只检查了"是否登录"，没检查"这个订单是不是你自己的"
  // 用两个不同账号登录，互相猜测/遍历对方的订单ID，即可查到别人的订单详情
  m = pathname.match(/^\/api\/orders\/(\d+)$/);
  if (m && method === "GET") {
    const authUser = getAuthUser(req);
    if (!authUser) return sendJSON(res, 401, { code: 1, message: "请先登录" });

    const order = db.orders.find(o => o.id === Number(m[1]));
    if (!order) return sendJSON(res, 404, { code: 1, message: "订单不存在" });

    // 本应该在这里加一行判断：if (order.userId !== authUser.userId) return 403
    // 但代码里漏掉了，导致任何登录用户都能查到别人的订单
    if (order.userId !== null && order.userId !== authUser.userId) {
  logger.warn("PERMISSION", `拦截水平越权访问 操作用户=${authUser.username}(id=${authUser.userId}) 试图访问订单id=${order.id}(属于userId=${order.userId})`);
  return sendJSON(res, 403, { code: 1, message: "无权查看该订单" });
}
return sendJSON(res, 200, { code: 0, data: order });
    if (order.userId !== null && order.userId !== authUser.userId) {
      logger.warn("PERMISSION", `疑似水平越权访问 操作用户=${authUser.username}(id=${authUser.userId}) 访问了订单id=${order.id}(属于userId=${order.userId})`);
    }
    return sendJSON(res, 200, { code: 0, data: order });
  }

  // 【BUG-15 垂直越权】删除商品本应该只允许管理员操作，但代码只检查了"是否登录"，没检查"是不是管理员"
  m = pathname.match(/^\/api\/products\/(\d+)$/);
  if (m && method === "DELETE") {
    const authUser = getAuthUser(req);
    if (!authUser) return sendJSON(res, 401, { code: 1, message: "请先登录" });

    const idx = db.products.findIndex(p => p.id === Number(m[1]));
    if (idx === -1) return sendJSON(res, 404, { code: 1, message: "商品不存在" });

    // 本应该在这里加一行判断：if (!authUser.isAdmin) return 403
    // 但代码里漏掉了，导致普通用户也能删除商品（这是管理员才该有的权限）
    if (!authUser.isAdmin) {
      logger.warn("PERMISSION", `疑似垂直越权操作 普通用户=${authUser.username} 执行了删除商品操作 productId=${m[1]}`);
    }
    const removed = db.products.splice(idx, 1)[0];
    return sendJSON(res, 200, { code: 0, message: "删除成功", data: removed });
  }

  // ---------------- 评论（用于安全测试，存储型XSS） ----------------
  m = pathname.match(/^\/api\/products\/(\d+)\/comments$/);
  if (m && method === "POST") {
    const body = await readBody(req);
    const comment = { id: db.getNextCommentId(), productId: Number(m[1]), content: body.content };
    // 简单的关键字启发式检测（仅用于生成日志演示，不代表真实的XSS防护方案）
    if (/<script|onerror=|onload=/i.test(body.content || "")) {
      logger.error("COMMENT", `检测到疑似XSS payload productId=${m[1]} content=${body.content}`);
    }
    db.comments.push(comment);
    return sendJSON(res, 200, { code: 0, data: comment });
  }
  if (m && method === "GET") {
    const list = db.comments.filter(c => c.productId === Number(m[1]));
    return sendJSON(res, 200, { code: 0, data: list });
  }

  // ---------------- 静态文件 ----------------
  if (method === "GET") return serveStatic(req, res, pathname);

  sendJSON(res, 404, { code: 1, message: "Not Found" });
});

server.listen(PORT, () => {
  console.log(`Bug Mall 服务已启动: http://localhost:${PORT}`);
});
