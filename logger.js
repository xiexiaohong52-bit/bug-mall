// logger.js —— 简易日志模块，把日志写到 logs/app.log
// 日志格式： [时间] [级别] [模块] 内容
// 这个格式是特意设计成方便用 grep / awk 解析的结构化格式

const fs = require("fs");
const path = require("path");

const LOG_DIR = path.join(__dirname, "logs");
const LOG_FILE = path.join(LOG_DIR, "app.log");

if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR);
}

function nowStr() {
  const d = new Date();
  const pad = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function write(level, module, message) {
  const line = `[${nowStr()}] [${level}] [${module}] ${message}\n`;
  fs.appendFile(LOG_FILE, line, err => {
    if (err) console.error("写日志失败:", err);
  });
  // 同时也在终端打印一份，方便你实时看
  process.stdout.write(line);
}

module.exports = {
  info: (moduleName, message) => write("INFO", moduleName, message),
  warn: (moduleName, message) => write("WARN", moduleName, message),
  error: (moduleName, message) => write("ERROR", moduleName, message),
  LOG_FILE
};
