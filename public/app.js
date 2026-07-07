const API = "";

// ---------- Tab 切换 ----------
document.querySelectorAll("nav button").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".tab").forEach(t => t.style.display = "none");
    document.getElementById("tab-" + btn.dataset.tab).style.display = "block";
    if (btn.dataset.tab === "cart") loadCart();
    if (btn.dataset.tab === "orders") loadOrders();
  };
});

// ---------- 商品列表 ----------
async function loadProducts() {
  const search = document.getElementById("searchInput").value;
  const sort = document.getElementById("sortSelect").value;
  const category = document.getElementById("categorySelect").value;
  const params = new URLSearchParams({ search, sort, category });
  const res = await fetch(`${API}/api/products?${params}`);
  const json = await res.json();
  const list = document.getElementById("productList");
  list.innerHTML = "";
  json.data.forEach(p => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <h3>${p.name}</h3>
      <p class="price">¥${p.price}</p>
      <p class="stock ${p.stock === 0 ? "out" : ""}">库存：${p.stock === 0 ? "无货" : p.stock}</p>
      <button onclick="event.stopPropagation(); addToCart(${p.id})">加入购物车</button>
    `;
    card.onclick = () => openDetail(p.id);
    list.appendChild(card);
  });
}
document.getElementById("searchBtn").onclick = loadProducts;
document.getElementById("sortSelect").onchange = loadProducts;
document.getElementById("categorySelect").onchange = loadProducts;

async function addToCart(productId, qty = 1) {
  const res = await fetch(`${API}/api/cart`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId, qty })
  });
  const json = await res.json();
  alert(json.message || "操作完成");
}

// ---------- 购物车 ----------
async function loadCart() {
  const res = await fetch(`${API}/api/cart`);
  const json = await res.json();
  const tbody = document.querySelector("#cartTable tbody");
  tbody.innerHTML = "";
  json.data.items.forEach(item => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.name}</td>
      <td>¥${item.price}</td>
      <td><input type="number" value="${item.qty}" style="width:60px" onchange="updateQty(${item.cartId}, this.value)"></td>
      <td>¥${item.subtotal}</td>
      <td><button onclick="removeItem(${item.cartId})">删除</button></td>
    `;
    tbody.appendChild(tr);
  });
  document.getElementById("cartTotal").innerText = json.data.total;
}

async function updateQty(cartId, qty) {
  await fetch(`${API}/api/cart/${cartId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ qty: Number(qty) })
  });
  loadCart();
}

async function removeItem(cartId) {
  await fetch(`${API}/api/cart/${cartId}`, { method: "DELETE" });
  loadCart();
}

document.getElementById("checkoutBtn").onclick = async () => {
  const couponCode = document.getElementById("couponInput").value;
  const res = await fetch(`${API}/api/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ couponCode })
  });
  const json = await res.json();
  if (json.code === 0) {
    alert(`下单成功！订单总价：¥${json.data.total}`);
  } else {
    alert(json.message);
  }
  loadCart();
};

// ---------- 登录 ----------
document.getElementById("loginBtn").onclick = async () => {
  const username = document.getElementById("loginUsername").value;
  const password = document.getElementById("loginPassword").value;
  const res = await fetch(`${API}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password })
  });
  const json = await res.json();
  document.getElementById("loginResult").innerText = json.message;
};

// ---------- 订单 ----------
async function loadOrders() {
  const res = await fetch(`${API}/api/orders`);
  const json = await res.json();
  const el = document.getElementById("orderList");
  el.innerHTML = json.data.map(o => `
    <div class="card">
      <p>订单号：${o.id}　总价：¥${o.total}　优惠券：${o.couponCode || "无"}</p>
      <p>${o.items.map(i => `${i.name} x${i.qty}`).join("，")}</p>
    </div>
  `).join("") || "<p>暂无订单</p>";
}

// ---------- 商品详情 & 评论 ----------
let currentProductId = null;
async function openDetail(id) {
  currentProductId = id;
  const res = await fetch(`${API}/api/products/${id}`);
  const json = await res.json();
  const p = json.data;
  document.getElementById("modalBody").innerHTML = `
    <h2>${p.name}</h2>
    <p>${p.desc}</p>
    <p class="price">¥${p.price}</p>
    <p>库存：${p.stock}</p>
  `;
  document.getElementById("productDetailModal").style.display = "flex";
  loadComments(id);
}
document.getElementById("closeModal").onclick = () => {
  document.getElementById("productDetailModal").style.display = "none";
};

async function loadComments(id) {
  const res = await fetch(`${API}/api/products/${id}/comments`);
  const json = await res.json();
  // 注意：这里直接用 innerHTML 渲染用户输入的评论内容，未做任何转义
  document.getElementById("commentList").innerHTML = json.data
    .map(c => `<div class="comment-item">${c.content}</div>`).join("") || "<p>暂无评论</p>";
}

document.getElementById("commentBtn").onclick = async () => {
  const content = document.getElementById("commentInput").value;
  await fetch(`${API}/api/products/${currentProductId}/comments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content })
  });
  document.getElementById("commentInput").value = "";
  loadComments(currentProductId);
};

// 初始加载
loadProducts();
