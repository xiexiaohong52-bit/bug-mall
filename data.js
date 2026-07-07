// data.js —— 内存数据，重启服务会重置，方便反复测试

let products = [
  { id: 1, name: "iPhone 15", price: 5999, stock: 5, category: "手机", desc: "苹果最新款手机" },
  { id: 2, name: "iphone 14", price: 4999, stock: 3, category: "手机", desc: "上一代苹果手机" },
  { id: 3, name: "MacBook Pro", price: 12999, stock: 2, category: "电脑", desc: "专业级笔记本电脑" },
  { id: 4, name: "AirPods Pro", price: 1899, stock: 0, category: "配件", desc: "无线降噪耳机" },
  { id: 5, name: "iPad Air", price: 4399, stock: 8, category: "平板", desc: "轻薄平板电脑" },
  { id: 6, name: "Apple Watch", price: 2999, stock: 10, category: "配件", desc: "智能手表" },
  { id: 7, name: "小米手机 14", price: 3999, stock: 6, category: "手机", desc: "性价比之选" },
  { id: 8, name: "华为 Mate 60", price: 6999, stock: 4, category: "手机", desc: "国产旗舰手机" },
  { id: 9, name: "游戏本 Rog", price: 9999, stock: 1, category: "电脑", desc: "高性能游戏本" },
  { id: 10, name: "机械键盘", price: 399, stock: 20, category: "配件", desc: "87键机械键盘" }
];

let users = [
  { id: 1, username: "testuser", password: "123456", phone: "13800000000", isAdmin: false },
  // 第二个普通用户，专门用来配合testuser做"水平越权"测试（用两个账号互相查对方的订单）
  { id: 2, username: "alice", password: "alice123", phone: "13700000000", isAdmin: false },
  // 管理员账号，用来做"垂直越权"测试（普通用户尝试执行管理员操作）
  { id: 3, username: "admin", password: "admin123", phone: "13600000000", isAdmin: true }
];

let tokens = {}; // token字符串 -> { userId, username, isAdmin }

let cart = []; // { id, productId, qty }
let cartIdSeed = 1;

let orders = [];
let orderIdSeed = 1;

let coupons = [
  { code: "SAVE10", type: "percent", value: 10 },  // 打9折
  { code: "SAVE50", type: "fixed", value: 50 }     // 立减50
];

let comments = []; // { id, productId, content }
let commentIdSeed = 1;

module.exports = {
  products, users, cart, orders, coupons, comments, tokens,
  getNextCartId: () => cartIdSeed++,
  getNextOrderId: () => orderIdSeed++,
  getNextCommentId: () => commentIdSeed++
};
