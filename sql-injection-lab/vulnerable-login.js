// vulnerable-login.js —— 专门用于SQL注入测试练习的脆弱登录服务
// !!! 这种写法（字符串拼接SQL）是真实项目里绝对不能出现的写法，这里故意这样写是为了让你体验SQL注入的原理 !!!
//
// 运行前请先： npm install mysql2
// 运行前请先把下面 DB_PASSWORD 改成你自己的MySQL密码

const http = require("http");
const mysql = require("mysql2/promise");

const DB_PASSWORD = "请改成你自己的MySQL密码"; // <-- 改这里

async function main() {
  const pool = mysql.createPool({
    host: "localhost",
    user: "root",
    password: DB_PASSWORD,
    database: "bug_mall"
  });

  const server = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/login") {
      let body = "";
      req.on("data", chunk => body += chunk);
      req.on("end", async () => {
        let username = "", password = "";
        try {
          const parsed = JSON.parse(body || "{}");
          username = parsed.username || "";
          password = parsed.password || "";
        } catch {}

        // 【故意脆弱的写法】直接把用户输入拼进SQL字符串，没有做任何转义或参数化
        const sql = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;
        console.log("实际执行的SQL：", sql);

        try {
          const [rows] = await pool.query(sql);
          if (rows.length > 0) {
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ code: 0, message: "登录成功", data: rows[0] }));
          } else {
            res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ code: 1, message: "用户名或密码错误" }));
          }
        } catch (err) {
          // 故意把数据库报错原样返回给前端，这本身也是一个常见的安全问题（信息泄露）
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ code: 1, message: "数据库出错: " + err.message }));
        }
      });
      return;
    }

    if (req.method === "POST" && req.url === "/login-safe") {
      // 对照组：使用参数化查询的正确写法，用来对比体会两者的区别
      let body = "";
      req.on("data", chunk => body += chunk);
      req.on("end", async () => {
        let username = "", password = "";
        try {
          const parsed = JSON.parse(body || "{}");
          username = parsed.username || "";
          password = parsed.password || "";
        } catch {}

        // 【正确写法】用 ? 占位符做参数化查询，用户输入永远只会被当成"数据"，不会被当成SQL语法的一部分
        const sql = "SELECT * FROM users WHERE username = ? AND password = ?";
        console.log("参数化查询SQL：", sql, "参数：", [username, password]);

        try {
          const [rows] = await pool.query(sql, [username, password]);
          if (rows.length > 0) {
            res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ code: 0, message: "登录成功", data: rows[0] }));
          } else {
            res.writeHead(401, { "Content-Type": "application/json; charset=utf-8" });
            res.end(JSON.stringify({ code: 1, message: "用户名或密码错误" }));
          }
        } catch (err) {
          res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ code: 1, message: "数据库出错: " + err.message }));
        }
      });
      return;
    }

    res.writeHead(404);
    res.end("Not Found");
  });

  server.listen(3001, () => {
    console.log("SQL注入练习服务已启动: http://localhost:3001");
    console.log("  - POST /login       (故意脆弱，可被SQL注入)");
    console.log("  - POST /login-safe   (参数化查询，正确写法，作为对照组)");
  });
}

main().catch(err => {
  console.error("启动失败，请检查MySQL密码是否正确、bug_mall数据库是否已导入：", err.message);
});
