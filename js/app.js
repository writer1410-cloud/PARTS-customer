/* =========================================================
 * PARTS-customer 受発注システム SPA
 * ハッシュルーティング / 役割: admin（自社）・customer（得意先）
 * ========================================================= */

const $ = sel => document.querySelector(sel);
const app = $("#app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const fmtDate = iso => iso ? new Date(iso).toLocaleString("ja-JP", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
const fmtD = iso => iso ? new Date(iso).toLocaleDateString("ja-JP") : "";
const today = () => new Date().toISOString().slice(0, 10);

/* ---------- セッション ---------- */
const Session = {
  get user() { const r = sessionStorage.getItem("pc_user"); return r ? JSON.parse(r) : null; },
  login(u) { sessionStorage.setItem("pc_user", JSON.stringify(u)); },
  logout() { sessionStorage.removeItem("pc_user"); location.hash = "#/login"; },
};

/* ---------- 共通部品 ---------- */
function badge(status) { return `<span class="badge st-${status}">${STATUS[status]}</span>`; }
function chBadge(ch) { return ch === "system" ? "" : `<span class="badge-ch ch-${ch}">${CHANNEL[ch]}</span>`; }

function steps(status) {
  const idx = STATUS_ORDER.indexOf(status);
  return `<div class="steps">` + STATUS_ORDER.map((s, i) =>
    `<div class="step ${i === idx ? "on" : i < idx ? "passed" : ""}">${STATUS[s]}</div>`).join("") + `</div>`;
}

function shell(navItems, activeHash, body) {
  const u = Session.user;
  return `
  <div class="topbar">
    <button class="nav-toggle" onclick="toggleNav()" aria-label="メニュー">
      <span></span><span></span><span></span>
    </button>
    <div class="brand">PARTS-<span>customer</span></div>
    <div class="userbox">
      <span>${esc(u.name)}（${u.role === "admin" ? "自社" : esc(DB.customer(u.customerId)?.name || "")}）</span>
      <button class="btn btn-sm" onclick="Session.logout()">ログアウト</button>
    </div>
  </div>
  <div class="layout">
    <nav class="sidenav" id="sidenav">${navItems.map(n => n.sec
      ? `<div class="navsec">${n.sec}</div>`
      : `<a href="${n.hash}" class="${activeHash.startsWith(n.hash) ? "active" : ""}" onclick="closeNav()">${n.label}</a>`).join("")}
    </nav>
    <main class="content">${body}</main>
  </div>`;
}
/* テーブルをモバイル横スクロール対応ラッパーで包む（route後に一括適用） */
function wrapTables() {
  document.querySelectorAll("table.tbl").forEach(t => {
    if (t.parentElement.classList.contains("tbl-wrap")) return;
    const w = document.createElement("div");
    w.className = "tbl-wrap";
    t.parentNode.insertBefore(w, t);
    w.appendChild(t);
  });
}
function toggleNav() {
  const nav = document.getElementById("sidenav");
  if (nav) nav.classList.toggle("open");
}
function closeNav() {
  const nav = document.getElementById("sidenav");
  if (nav) nav.classList.remove("open");
}

const ADMIN_NAV = [
  { sec: "業務" },
  { hash: "#/a/dashboard", label: "ダッシュボード" },
  { hash: "#/a/orders", label: "案件一覧" },
  { hash: "#/a/manual", label: "電話・FAX受付登録" },
  { sec: "管理" },
  { hash: "#/a/customers", label: "得意先・アカウント" },
  { hash: "#/a/analytics", label: "分析" },
];
const CUST_NAV = [
  { sec: "メニュー" },
  { hash: "#/c/home", label: "依頼一覧・進捗" },
  { hash: "#/c/new", label: "新規見積・発注依頼" },
];

/* =========================================================
 * ログイン
 * ========================================================= */
function viewLogin() {
  app.innerHTML = `
  <div class="login-wrap"><div class="login-box">
    <h1>PARTS-customer</h1>
    <div class="sub">部品受発注システム　ログイン</div>
    <div class="field"><label class="fl">ログインID</label><input type="text" id="li"></div>
    <div class="field"><label class="fl">パスワード</label><input type="password" id="lp"></div>
    <button class="btn btn-primary" style="width:100%" id="lbtn">ログイン</button>
    <div id="lerr" style="color:var(--danger);font-size:12px;margin-top:8px"></div>
    <div class="demo-note">
      デモアカウント：<br>
      自社管理者　admin / admin<br>
      得意先（山本モータース）　yamamoto / 1234
    </div>
  </div></div>`;
  $("#lbtn").onclick = () => {
    const u = DB.users.find(x => x.loginId === $("#li").value.trim() && x.password === $("#lp").value);
    if (!u) { $("#lerr").textContent = "IDまたはパスワードが違います。"; return; }
    Session.login(u);
    location.hash = u.role === "admin" ? "#/a/dashboard" : "#/c/home";
  };
  $("#lp").addEventListener("keydown", e => { if (e.key === "Enter") $("#lbtn").click(); });
}

/* =========================================================
 * 入力フォーム共通（部品行・消耗部品行・写真）
 * ========================================================= */
let formPhotos = [];

function partsRowHtml(p = {}) {
  return `<tr class="part-row">
    <td><input type="text" class="p-name" placeholder="部品名称" value="${esc(p.name || "")}"></td>
    <td><input type="text" class="p-no" placeholder="部品番号（不明なら空欄）" value="${esc(p.partNo || "")}"></td>
    <td style="width:70px"><input type="number" class="p-qty" min="1" value="${p.qty || 1}"></td>
    <td><input type="text" class="p-note" placeholder="備考（色・グレード等）" value="${esc(p.note || "")}"></td>
    <td style="width:50px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
  </tr>`;
}
function consRowHtml(c = {}) {
  const cats = Object.keys(CONSUMABLE_CATEGORIES);
  return `<tr class="cons-row">
    <td style="width:200px"><select class="c-cat" onchange="onCatChange(this)">
      <option value="">― カテゴリ ―</option>
      ${cats.map(k => `<option ${c.category === k ? "selected" : ""}>${k}</option>`).join("")}
    </select></td>
    <td><select class="c-item">${consItemOptions(c.category, c.item)}</select></td>
    <td style="width:70px"><input type="number" class="c-qty" min="1" value="${c.qty || 1}"></td>
    <td style="width:50px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
  </tr>`;
}
function consItemOptions(cat, sel) {
  const items = CONSUMABLE_CATEGORIES[cat] || [];
  return `<option value="">― 部品を選択 ―</option>` +
    items.map(i => `<option ${sel === i ? "selected" : ""}>${i}</option>`).join("");
}
function onCatChange(el) {
  el.closest("tr").querySelector(".c-item").innerHTML = consItemOptions(el.value);
}
function addPartRow() { $("#parts-body").insertAdjacentHTML("beforeend", partsRowHtml()); }
function addConsRow() { $("#cons-body").insertAdjacentHTML("beforeend", consRowHtml()); }

function onPhotoSelect(input) {
  [...input.files].forEach(f => {
    const r = new FileReader();
    r.onload = e => { formPhotos.push(e.target.result); renderThumbs(); };
    r.readAsDataURL(f);
  });
}
function renderThumbs() {
  $("#photo-thumbs").innerHTML = formPhotos.map((p, i) =>
    `<div style="position:relative"><img src="${p}"><button class="btn btn-sm" style="position:absolute;top:0;right:0" onclick="formPhotos.splice(${i},1);renderThumbs()">×</button></div>`).join("");
}

function requestFormHtml(opts = {}) {
  formPhotos = [];
  return `
  <h2 class="sec-title">車両情報</h2>
  <div class="panel">
    <div class="frow">
      <div><label class="fl">登録番号（ナンバー）</label><input type="text" id="v-regNo" placeholder="姫路 500 あ 12-34"></div>
      <div><label class="fl">車名</label><input type="text" id="v-model" placeholder="デミオ / CX-5 など"></div>
      <div><label class="fl">型式</label><input type="text" id="v-katashiki" placeholder="DBA-DJ3FS"></div>
    </div>
    <div class="frow">
      <div><label class="fl">車台番号</label><input type="text" id="v-vin" placeholder="DJ3FS-100001"></div>
      <div><label class="fl">年式</label><input type="text" id="v-year" placeholder="2016"></div>
      <div><label class="fl">原動機型式</label><input type="text" id="v-engine" placeholder="P3-VPS"></div>
    </div>
  </div>

  <h2 class="sec-title">必要部品（手入力）</h2>
  <div class="panel">
    <table class="tbl"><thead><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>備考</th><th></th></tr></thead>
    <tbody id="parts-body">${partsRowHtml()}</tbody></table>
    <div class="mt"><button class="btn-add" onclick="addPartRow()">＋ 行を追加</button></div>
  </div>

  <h2 class="sec-title">消耗部品（カテゴリから選択）</h2>
  <div class="panel">
    <table class="tbl"><thead><tr><th>カテゴリ</th><th>部品</th><th>数量</th><th></th></tr></thead>
    <tbody id="cons-body">${consRowHtml()}</tbody></table>
    <div class="mt"><button class="btn-add" onclick="addConsRow()">＋ 行を追加</button></div>
  </div>

  <h2 class="sec-title">写真添付（任意）</h2>
  <div class="panel">
    <input type="file" accept="image/*" multiple onchange="onPhotoSelect(this)">
    <div class="thumbs" id="photo-thumbs"></div>
  </div>

  <h2 class="sec-title">連絡事項</h2>
  <div class="panel"><textarea id="req-note" rows="3" placeholder="納期希望、車検日、その他連絡事項など"></textarea></div>
  ${opts.extra || ""}
  <div class="mt right">
    <button class="btn btn-primary" style="padding:10px 36px" onclick="${opts.submitFn}">${opts.submitLabel}</button>
  </div>`;
}

function collectRequestForm() {
  const parts = [...document.querySelectorAll("#parts-body .part-row")].map(tr => ({
    name: tr.querySelector(".p-name").value.trim(),
    partNo: tr.querySelector(".p-no").value.trim(),
    qty: +tr.querySelector(".p-qty").value || 1,
    note: tr.querySelector(".p-note").value.trim(),
  })).filter(p => p.name || p.partNo);
  const consumables = [...document.querySelectorAll("#cons-body .cons-row")].map(tr => ({
    category: tr.querySelector(".c-cat").value,
    item: tr.querySelector(".c-item").value,
    qty: +tr.querySelector(".c-qty").value || 1,
  })).filter(c => c.item);
  return {
    vehicle: {
      regNo: $("#v-regNo").value.trim(), model: $("#v-model").value.trim(),
      katashiki: $("#v-katashiki").value.trim(), vin: $("#v-vin").value.trim(),
      year: $("#v-year").value.trim(), engine: $("#v-engine").value.trim(),
    },
    parts, consumables, photos: [...formPhotos],
    note: $("#req-note").value.trim(),
    quote: { lines: [], note: "" }, illustrations: [], supplier: "", dueDate: "",
  };
}

function partsSummary(o) {
  const a = (o.parts || []).map(p => esc(p.name || p.partNo));
  const b = (o.consumables || []).map(c => esc(c.item));
  const all = a.concat(b);
  return all.slice(0, 3).join("、") + (all.length > 3 ? " ほか" : "") || "－";
}

/* =========================================================
 * 得意先画面
 * ========================================================= */
function viewCustHome() {
  const u = Session.user;
  const list = DB.orders.filter(o => o.customerId === u.customerId);
  const rows = list.map(o => `
    <tr class="clickable" onclick="location.hash='#/c/order/${o.id}'">
      <td>${esc(o.orderNo)}</td><td>${fmtD(o.createdAt)}</td>
      <td>${esc(o.vehicle.model)}<div class="muted">${esc(o.vehicle.regNo)}</div></td>
      <td>${partsSummary(o)}</td>
      <td>${badge(o.status)} ${chBadge(o.channel)}</td>
    </tr>`).join("");
  app.innerHTML = shell(CUST_NAV, "#/c/home", `
    <h1 class="page-title">依頼一覧・進捗</h1>
    <div class="flex-between mb"><div class="muted">クリックで詳細を表示します。</div>
      <a class="btn btn-primary" href="#/c/new">＋ 新規見積・発注依頼</a></div>
    <table class="tbl"><thead><tr><th>受付番号</th><th>依頼日</th><th>車両</th><th>部品</th><th>進捗</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="5" class="center muted">依頼はまだありません</td></tr>`}</tbody></table>`);
}

function viewCustNew() {
  app.innerHTML = shell(CUST_NAV, "#/c/new", `
    <h1 class="page-title">新規見積・発注依頼</h1>
    ${requestFormHtml({
      submitLabel: "見積を依頼する", submitFn: "submitCustRequest('quote_request')",
      extra: `<div class="panel"><label><input type="checkbox" id="direct-order"> 見積不要・このまま発注を依頼する</label></div>`,
    })}`);
}
function submitCustRequest() {
  const u = Session.user;
  const data = collectRequestForm();
  if (!data.parts.length && !data.consumables.length) { alert("部品を1件以上入力してください。"); return; }
  data.customerId = u.customerId;
  data.channel = "system";
  data.status = $("#direct-order")?.checked ? "order_request" : "quote_request";
  data.createdBy = u.name;
  const o = DB.addOrder(data);
  alert(`受付番号 ${o.orderNo} で受け付けました。`);
  location.hash = "#/c/order/" + o.id;
}

function viewCustOrder(id) {
  const o = DB.order(id);
  if (!o) { location.hash = "#/c/home"; return; }
  const quoteRows = (o.quote.lines || []).map((l, i) => `
    <tr><td class="center"><input type="checkbox" class="q-sel" data-i="${i}" ${o.status === "quoted" ? "" : "disabled"} checked></td>
    <td>${esc(l.name)}</td><td>${esc(l.partNo)}</td><td class="right">${l.qty}</td>
    <td class="right">${l.unitPrice ? Number(l.unitPrice).toLocaleString() : "－"}</td>
    <td class="right">${l.unitPrice ? (l.unitPrice * l.qty).toLocaleString() : "－"}</td></tr>`).join("");
  app.innerHTML = shell(CUST_NAV, "#/c/home", `
    <h1 class="page-title">依頼詳細　${esc(o.orderNo)} ${chBadge(o.channel)}</h1>
    ${steps(o.status)}
    ${orderDetailCommonHtml(o)}
    <h2 class="sec-title">見積内容</h2>
    <div class="panel">
      ${o.quote.lines.length ? `
        <table class="tbl"><thead><tr><th style="width:40px">選択</th><th>部品名称</th><th>部品番号</th><th>数量</th><th>単価(円)</th><th>金額(円)</th></tr></thead>
        <tbody>${quoteRows}</tbody></table>
        ${o.quote.note ? `<div class="mt muted">備考: ${esc(o.quote.note)}</div>` : ""}
        ${o.status === "quoted" ? `<div class="mt right"><button class="btn btn-primary" onclick="custPlaceOrder('${o.id}')">選択した部品で発注を依頼する</button></div>` : ""}
      ` : `<div class="muted">見積はまだ登録されていません。</div>`}
    </div>
    ${o.illustrations.length ? `<h2 class="sec-title">イラスト・分解図</h2><div class="panel"><div class="thumbs">${o.illustrations.map(p => `<a href="${p}" target="_blank"><img src="${p}"></a>`).join("")}</div></div>` : ""}
    <h2 class="sec-title">履歴</h2>
    <div class="panel">${historyHtml(o)}</div>`);
}
function custPlaceOrder(id) {
  const sel = [...document.querySelectorAll(".q-sel:checked")].map(cb => +cb.dataset.i);
  if (!sel.length) { alert("発注する部品を選択してください。"); return; }
  DB.updateOrder(id, o => { o.quote.lines = o.quote.lines.map((l, i) => ({ ...l, ordered: sel.includes(i) })); });
  DB.setStatus(id, "order_request", Session.user.name);
  alert("発注依頼を送信しました。");
  viewCustOrder(id);
}

function orderDetailCommonHtml(o) {
  const v = o.vehicle;
  return `
  <h2 class="sec-title">車両情報</h2>
  <div class="panel"><table class="tbl"><tr>
    <th>登録番号</th><td>${esc(v.regNo)}</td><th>車名</th><td>${esc(v.model)}</td><th>型式</th><td>${esc(v.katashiki)}</td></tr><tr>
    <th>車台番号</th><td>${esc(v.vin)}</td><th>年式</th><td>${esc(v.year)}</td><th>原動機</th><td>${esc(v.engine)}</td></tr></table></div>
  <h2 class="sec-title">依頼部品</h2>
  <div class="panel">
    ${o.parts.length ? `<table class="tbl"><thead><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>備考</th></tr></thead><tbody>
      ${o.parts.map(p => `<tr><td>${esc(p.name)}</td><td>${esc(p.partNo)}</td><td>${p.qty}</td><td>${esc(p.note)}</td></tr>`).join("")}</tbody></table>` : ""}
    ${o.consumables.length ? `<table class="tbl mt"><thead><tr><th>カテゴリ</th><th>消耗部品</th><th>数量</th></tr></thead><tbody>
      ${o.consumables.map(c => `<tr><td>${esc(c.category)}</td><td>${esc(c.item)}</td><td>${c.qty}</td></tr>`).join("")}</tbody></table>` : ""}
    ${!o.parts.length && !o.consumables.length ? `<div class="muted">部品情報なし</div>` : ""}
    ${o.note ? `<div class="mt">連絡事項: ${esc(o.note)}</div>` : ""}
    ${o.photos.length ? `<div class="thumbs">${o.photos.map(p => `<a href="${p}" target="_blank"><img src="${p}"></a>`).join("")}</div>` : ""}
  </div>`;
}
function historyHtml(o) {
  return `<table class="tbl"><thead><tr><th>日時</th><th>状態</th><th>担当</th></tr></thead><tbody>
    ${o.history.map(h => `<tr><td>${fmtDate(h.at)}</td><td>${badge(h.status)}</td><td>${esc(h.by || "")}</td></tr>`).join("")}</tbody></table>`;
}

/* =========================================================
 * 自社（管理）画面
 * ========================================================= */
function viewDashboard() {
  const orders = DB.orders;
  const unordered = orders.filter(o => o.status === "order_request");
  const overdue = orders.filter(o => o.status === "ordered" && o.dueDate && o.dueDate < today());
  const quoteReq = orders.filter(o => o.status === "quote_request");
  const active = orders.filter(o => !["done"].includes(o.status));
  const rowsOf = list => list.map(o => `
    <tr class="clickable" onclick="location.hash='#/a/order/${o.id}'">
      <td>${esc(o.orderNo)}</td><td>${esc(DB.customer(o.customerId)?.name)}</td>
      <td>${esc(o.vehicle.model)}</td><td>${partsSummary(o)}</td>
      <td>${o.dueDate ? fmtD(o.dueDate) : "－"}</td><td>${badge(o.status)} ${chBadge(o.channel)}</td></tr>`).join("");

  app.innerHTML = shell(ADMIN_NAV, "#/a/dashboard", `
    <h1 class="page-title">ダッシュボード</h1>
    <div class="cards">
      <div class="card alert"><div class="num">${unordered.length}</div><div class="lbl">発注依頼あり・仕入先未発注</div></div>
      <div class="card warn"><div class="num">${overdue.length}</div><div class="lbl">予定納期超過・未発送</div></div>
      <div class="card"><div class="num">${quoteReq.length}</div><div class="lbl">見積依頼（未回答）</div></div>
      <div class="card"><div class="num">${active.length}</div><div class="lbl">進行中案件 合計</div></div>
    </div>
    ${unordered.length ? `<div class="alert-banner">■ 要対応：発注依頼を受けたまま仕入先に未発注の案件が ${unordered.length} 件あります</div>
      <table class="tbl mb"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>部品</th><th>予定納期</th><th>状態</th></tr></thead><tbody>${rowsOf(unordered)}</tbody></table>` : ""}
    ${overdue.length ? `<div class="warn-banner">■ 要確認：予定納期を過ぎても発送になっていない案件が ${overdue.length} 件あります</div>
      <table class="tbl mb"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>部品</th><th>予定納期</th><th>状態</th></tr></thead><tbody>${rowsOf(overdue)}</tbody></table>` : ""}
    <h2 class="sec-title">見積依頼（未回答）</h2>
    <table class="tbl"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>部品</th><th>予定納期</th><th>状態</th></tr></thead>
    <tbody>${rowsOf(quoteReq) || `<tr><td colspan="6" class="center muted">なし</td></tr>`}</tbody></table>`);
}

function viewOrders() {
  const f = (location.hash.split("?")[1] || "");
  const fStatus = new URLSearchParams(f).get("st") || "";
  const list = DB.orders.filter(o => !fStatus || o.status === fStatus);
  app.innerHTML = shell(ADMIN_NAV, "#/a/orders", `
    <h1 class="page-title">案件一覧</h1>
    <div class="mb">
      <select style="width:240px" onchange="location.hash='#/a/orders'+(this.value?'?st='+this.value:'')">
        <option value="">すべての状態</option>
        ${STATUS_ORDER.map(s => `<option value="${s}" ${fStatus === s ? "selected" : ""}>${STATUS[s]}</option>`).join("")}
      </select>
    </div>
    <table class="tbl"><thead><tr><th>受付番号</th><th>受付日</th><th>受付経路</th><th>得意先</th><th>車両</th><th>部品</th><th>仕入先</th><th>予定納期</th><th>状態</th></tr></thead>
    <tbody>${list.map(o => `
      <tr class="clickable" onclick="location.hash='#/a/order/${o.id}'">
        <td>${esc(o.orderNo)}</td><td>${fmtD(o.createdAt)}</td><td>${CHANNEL[o.channel]}</td>
        <td>${esc(DB.customer(o.customerId)?.name)}</td>
        <td>${esc(o.vehicle.model)}<div class="muted">${esc(o.vehicle.regNo)}</div></td>
        <td>${partsSummary(o)}</td><td>${esc(o.supplier || "－")}</td>
        <td>${o.dueDate ? fmtD(o.dueDate) : "－"}</td><td>${badge(o.status)}</td></tr>`).join("") ||
      `<tr><td colspan="9" class="center muted">該当する案件はありません</td></tr>`}</tbody></table>`);
}

function viewAdminOrder(id) {
  const o = DB.order(id);
  if (!o) { location.hash = "#/a/orders"; return; }
  const c = DB.customer(o.customerId);
  const qlines = o.quote.lines.length ? o.quote.lines :
    o.parts.map(p => ({ name: p.name, partNo: p.partNo, qty: p.qty, unitPrice: "" }))
      .concat(o.consumables.map(x => ({ name: x.item, partNo: "", qty: x.qty, unitPrice: "" })));
  app.innerHTML = shell(ADMIN_NAV, "#/a/orders", `
    <h1 class="page-title">案件詳細　${esc(o.orderNo)}　${esc(c?.name)} ${chBadge(o.channel)}</h1>
    ${steps(o.status)}
    ${orderDetailCommonHtml(o)}

    <h2 class="sec-title">見積作成・編集（得意先に表示されます）</h2>
    <div class="panel">
      <table class="tbl"><thead><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>単価(円)</th><th></th></tr></thead>
      <tbody id="quote-body">${qlines.map(l => `
        <tr class="quote-row">
          <td><input type="text" class="ql-name" value="${esc(l.name)}"></td>
          <td><input type="text" class="ql-no" value="${esc(l.partNo)}"></td>
          <td style="width:70px"><input type="number" class="ql-qty" min="1" value="${l.qty || 1}"></td>
          <td style="width:110px"><input type="number" class="ql-price" min="0" value="${l.unitPrice || ""}"></td>
          <td style="width:50px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
        </tr>`).join("")}</tbody></table>
      <div class="mt"><button class="btn-add" onclick="addQuoteRow()">＋ 行を追加</button></div>
      <div class="mt"><label class="fl">見積備考</label><input type="text" id="quote-note" value="${esc(o.quote.note)}"></div>
      <div class="mt right">
        <button class="btn" onclick="saveQuote('${o.id}', false)">保存のみ</button>
        <button class="btn btn-primary" onclick="saveQuote('${o.id}', true)">保存して「見積回答済」にする</button>
      </div>
    </div>

    <h2 class="sec-title">イラスト・分解図のアップロード</h2>
    <div class="panel">
      <input type="file" accept="image/*" multiple onchange="uploadIllust('${o.id}', this)">
      <div class="thumbs">${o.illustrations.map((p, i) => `
        <div style="position:relative"><img src="${p}">
        <button class="btn btn-sm" style="position:absolute;top:0;right:0" onclick="removeIllust('${o.id}',${i})">×</button></div>`).join("")}</div>
    </div>

    <h2 class="sec-title">仕入先・納期・状態管理</h2>
    <div class="panel">
      <div class="frow">
        <div><label class="fl">仕入先</label>
          <select id="od-supplier">
            <option value="">― 選択 ―</option>
            ${DB.suppliers.map(s => `<option ${o.supplier === s ? "selected" : ""}>${s}</option>`).join("")}
          </select></div>
        <div><label class="fl">予定納期</label><input type="date" id="od-due" value="${o.dueDate || ""}"></div>
        <div><label class="fl">状態</label>
          <select id="od-status">${STATUS_ORDER.map(s => `<option value="${s}" ${o.status === s ? "selected" : ""}>${STATUS[s]}</option>`).join("")}</select></div>
        <div style="align-self:flex-end"><button class="btn btn-primary" onclick="saveOrderMgmt('${o.id}')">更新</button></div>
      </div>
      <div class="mt">
        <a class="btn" href="#/a/doc/${o.id}?type=quote">在庫確認・見積依頼書を作成（FAX用）</a>
        <a class="btn btn-primary" href="#/a/doc/${o.id}?type=order">発注書を作成（FAX用）</a>
      </div>
    </div>

    <h2 class="sec-title">履歴</h2>
    <div class="panel">${historyHtml(o)}</div>`);
}
function addQuoteRow() {
  $("#quote-body").insertAdjacentHTML("beforeend", `
    <tr class="quote-row">
      <td><input type="text" class="ql-name"></td><td><input type="text" class="ql-no"></td>
      <td style="width:70px"><input type="number" class="ql-qty" min="1" value="1"></td>
      <td style="width:110px"><input type="number" class="ql-price" min="0"></td>
      <td style="width:50px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
    </tr>`);
}
function collectQuoteLines() {
  return [...document.querySelectorAll("#quote-body .quote-row")].map(tr => ({
    name: tr.querySelector(".ql-name").value.trim(),
    partNo: tr.querySelector(".ql-no").value.trim(),
    qty: +tr.querySelector(".ql-qty").value || 1,
    unitPrice: +tr.querySelector(".ql-price").value || "",
  })).filter(l => l.name || l.partNo);
}
function saveQuote(id, answer) {
  DB.updateOrder(id, o => { o.quote.lines = collectQuoteLines(); o.quote.note = $("#quote-note").value.trim(); });
  if (answer) DB.setStatus(id, "quoted", Session.user.name);
  viewAdminOrder(id);
}
function uploadIllust(id, input) {
  [...input.files].forEach(f => {
    const r = new FileReader();
    r.onload = e => { DB.updateOrder(id, o => o.illustrations.push(e.target.result)); viewAdminOrder(id); };
    r.readAsDataURL(f);
  });
}
function removeIllust(id, i) { DB.updateOrder(id, o => o.illustrations.splice(i, 1)); viewAdminOrder(id); }
function saveOrderMgmt(id) {
  const st = $("#od-status").value;
  DB.updateOrder(id, o => { o.supplier = $("#od-supplier").value; o.dueDate = $("#od-due").value; });
  const o = DB.order(id);
  if (o.status !== st) DB.setStatus(id, st, Session.user.name);
  viewAdminOrder(id);
}

/* ---------- 電話・FAX受付の手動登録 ---------- */
function viewManual() {
  app.innerHTML = shell(ADMIN_NAV, "#/a/manual", `
    <h1 class="page-title">電話・FAX受付の登録</h1>
    <div class="panel">
      <div class="frow">
        <div><label class="fl">受付経路</label>
          <select id="m-channel"><option value="tel">電話受付</option><option value="fax">FAX受付</option></select></div>
        <div><label class="fl">得意先</label>
          <select id="m-customer">${DB.customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
        <div><label class="fl">受付区分</label>
          <select id="m-status"><option value="quote_request">見積依頼</option><option value="order_request">発注依頼</option></select></div>
      </div>
    </div>
    ${requestFormHtml({ submitLabel: "受付を登録する", submitFn: "submitManual()" })}`);
}
function submitManual() {
  const data = collectRequestForm();
  data.customerId = $("#m-customer").value;
  data.channel = $("#m-channel").value;
  data.status = $("#m-status").value;
  data.createdBy = Session.user.name;
  const o = DB.addOrder(data);
  alert(`受付番号 ${o.orderNo} で登録しました。`);
  location.hash = "#/a/order/" + o.id;
}

/* ---------- 帳票（在庫確認・見積依頼書 / 発注書） ---------- */
function viewDoc(id) {
  const o = DB.order(id);
  if (!o) { location.hash = "#/a/orders"; return; }
  const type = new URLSearchParams(location.hash.split("?")[1] || "").get("type") || "quote";
  const title = type === "order" ? "発　注　書" : "在庫確認・見積依頼書";
  const lines = (o.quote.lines.length ? o.quote.lines : o.parts.map(p => ({ name: p.name, partNo: p.partNo, qty: p.qty }))
    .concat(o.consumables.map(x => ({ name: x.item, partNo: "", qty: x.qty }))));
  const v = o.vehicle;
  app.innerHTML = shell(ADMIN_NAV, "#/a/orders", `
    <h1 class="page-title">${title}の作成・印刷（FAX送信用）</h1>
    <div class="doc-toolbar">
      <label class="fl" style="margin:0">送付先（仕入先）</label>
      <select id="doc-supplier" style="width:220px" onchange="$('#doc-to').textContent=this.value+' 御中'">
        ${DB.suppliers.map(s => `<option ${o.supplier === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
      <input type="text" id="new-supplier" placeholder="仕入先を追加" style="width:160px">
      <button class="btn btn-sm" onclick="addSupplierFromDoc('${o.id}')">追加</button>
      <span style="flex:1"></span>
      <span class="muted">※ 書類内の文字はクリックして直接編集できます</span>
      <button class="btn btn-primary" onclick="printDoc('${o.id}','${type}')">印刷する</button>
      <a class="btn" href="#/a/order/${o.id}">案件に戻る</a>
    </div>
    <div class="doc-sheet" id="doc">
      <h1 contenteditable>${title}</h1>
      <div class="doc-head">
        <div class="to" id="doc-to" contenteditable>${esc(o.supplier || DB.suppliers[0])} 御中</div>
        <div class="right" contenteditable>
          発信日: ${new Date().toLocaleDateString("ja-JP")}<br>
          受付番号: ${esc(o.orderNo)}<br>
          ${esc("株式会社 〇〇部品（自社名）")}<br>
          TEL: 079-XXX-0000　FAX: 079-XXX-0001
        </div>
      </div>
      <p contenteditable>${type === "order"
        ? "下記のとおり発注いたします。納期のご回答をお願いいたします。"
        : "下記部品について、在庫の有無と価格・納期のご回答をお願いいたします。"}</p>
      <table>
        <tr><th style="width:90px">車名</th><td contenteditable>${esc(v.model)}</td>
            <th style="width:90px">型式</th><td contenteditable>${esc(v.katashiki)}</td></tr>
        <tr><th>車台番号</th><td contenteditable>${esc(v.vin)}</td>
            <th>年式 / 原動機</th><td contenteditable>${esc(v.year)} / ${esc(v.engine)}</td></tr>
      </table>
      <table>
        <tr><th style="width:36px">No</th><th>部品名称</th><th style="width:180px">部品番号</th><th style="width:60px">数量</th><th style="width:140px">備考</th></tr>
        ${lines.map((l, i) => `<tr>
          <td class="center">${i + 1}</td><td contenteditable>${esc(l.name)}</td>
          <td contenteditable>${esc(l.partNo)}</td><td class="center" contenteditable>${l.qty}</td>
          <td contenteditable></td></tr>`).join("")}
        ${Array.from({ length: Math.max(0, 8 - lines.length) }, (_, i) => `<tr>
          <td class="center">${lines.length + i + 1}</td><td contenteditable></td><td contenteditable></td><td contenteditable></td><td contenteditable></td></tr>`).join("")}
      </table>
      <p contenteditable>連絡事項: ${esc(o.note || "")}</p>
    </div>`);
}
function addSupplierFromDoc(id) {
  const name = $("#new-supplier").value.trim();
  if (!name) return;
  DB.addSupplier(name);
  $("#doc-supplier").insertAdjacentHTML("beforeend", `<option selected>${esc(name)}</option>`);
  $("#doc-supplier").value = name;
  $("#doc-to").textContent = name + " 御中";
  $("#new-supplier").value = "";
}
function printDoc(id, type) {
  const sup = $("#doc-supplier").value;
  DB.updateOrder(id, o => { o.supplier = sup; });
  window.print();
  if (type === "order" && confirm("印刷しました。この案件を「仕入先発注済」にしますか？")) {
    DB.setStatus(id, "ordered", Session.user.name);
    location.hash = "#/a/order/" + id;
  }
}

/* ---------- 得意先・アカウント管理 ---------- */
function viewCustomers() {
  app.innerHTML = shell(ADMIN_NAV, "#/a/customers", `
    <h1 class="page-title">得意先・アカウント管理</h1>
    <h2 class="sec-title">得意先一覧</h2>
    <table class="tbl mb"><thead><tr><th>得意先名</th><th>TEL</th><th>FAX</th><th>アカウント（ログインID）</th></tr></thead><tbody>
      ${DB.customers.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.tel)}</td><td>${esc(c.fax)}</td>
        <td>${DB.users.filter(u => u.customerId === c.id).map(u => esc(u.loginId)).join("、") || "<span class='muted'>未発行</span>"}</td></tr>`).join("")}
    </tbody></table>
    <h2 class="sec-title">得意先の追加</h2>
    <div class="panel"><div class="frow">
      <div><label class="fl">得意先名</label><input type="text" id="nc-name"></div>
      <div><label class="fl">TEL</label><input type="text" id="nc-tel"></div>
      <div><label class="fl">FAX</label><input type="text" id="nc-fax"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="addCustomerUI()">追加</button></div>
    </div></div>
    <h2 class="sec-title">アカウントの発行</h2>
    <div class="panel"><div class="frow">
      <div><label class="fl">得意先</label><select id="na-cust">${DB.customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
      <div><label class="fl">担当者名</label><input type="text" id="na-name"></div>
      <div><label class="fl">ログインID</label><input type="text" id="na-id"></div>
      <div><label class="fl">パスワード</label><input type="text" id="na-pw"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="addAccountUI()">発行</button></div>
    </div></div>
    <h2 class="sec-title">仕入先マスタ</h2>
    <div class="panel">
      <div class="mb">${DB.suppliers.map(s => `<span class="badge-ch" style="margin-right:8px">${esc(s)}</span>`).join("")}</div>
      <div class="frow"><div><input type="text" id="ns-name" placeholder="仕入先名"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="DB.addSupplier($('#ns-name').value.trim());viewCustomers()">追加</button></div></div>
    </div>`);
}
function addCustomerUI() {
  const name = $("#nc-name").value.trim();
  if (!name) { alert("得意先名を入力してください。"); return; }
  DB.addCustomer({ name, tel: $("#nc-tel").value.trim(), fax: $("#nc-fax").value.trim() });
  viewCustomers();
}
function addAccountUI() {
  const loginId = $("#na-id").value.trim(), pw = $("#na-pw").value.trim();
  if (!loginId || !pw) { alert("ログインIDとパスワードを入力してください。"); return; }
  if (DB.users.some(u => u.loginId === loginId)) { alert("このログインIDは既に使われています。"); return; }
  DB.addUser({ loginId, password: pw, name: $("#na-name").value.trim() || loginId, role: "customer", customerId: $("#na-cust").value });
  alert("アカウントを発行しました。");
  viewCustomers();
}

/* ---------- 分析 ---------- */
function viewAnalytics() {
  const orders = DB.orders;
  const count = (arr, keyFn) => {
    const m = {};
    arr.forEach(x => { const k = keyFn(x); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  };
  const byCust = count(orders, o => DB.customer(o.customerId)?.name);
  const byModel = count(orders, o => o.vehicle.model);
  const partNames = [];
  orders.forEach(o => {
    o.parts.forEach(p => p.name && partNames.push(p.name));
    o.consumables.forEach(c => c.item && partNames.push(c.item));
  });
  const byPart = count(partNames, x => x);
  const byMonth = count(orders, o => o.createdAt.slice(0, 7)).sort((a, b) => a[0] < b[0] ? -1 : 1);
  const bars = (data, max) => data.slice(0, 10).map(([k, v]) =>
    `<div class="bar-row"><div class="bl">${esc(k)}</div><div class="bar" style="width:${Math.round(v / max * 420)}px"></div><div class="bv">${v}件</div></div>`).join("") || `<div class="muted">データなし</div>`;
  const mx = a => Math.max(1, ...a.map(x => x[1]));
  app.innerHTML = shell(ADMIN_NAV, "#/a/analytics", `
    <h1 class="page-title">分析</h1>
    <div class="cards">
      <div class="card"><div class="num">${orders.length}</div><div class="lbl">累計受注件数</div></div>
      <div class="card"><div class="num">${orders.filter(o => o.createdAt.slice(0, 7) === new Date().toISOString().slice(0, 7)).length}</div><div class="lbl">今月の受注件数</div></div>
      <div class="card"><div class="num">${orders.filter(o => o.channel !== "system").length}</div><div class="lbl">電話・FAX受付件数</div></div>
    </div>
    <h2 class="sec-title">月別 受注件数</h2><div class="panel">${bars(byMonth, mx(byMonth))}</div>
    <h2 class="sec-title">得意先別 件数</h2><div class="panel">${bars(byCust, mx(byCust))}</div>
    <h2 class="sec-title">車種別 件数</h2><div class="panel">${bars(byModel, mx(byModel))}</div>
    <h2 class="sec-title">よく出ている部品 TOP10</h2><div class="panel">${bars(byPart, mx(byPart))}</div>`);
}

/* =========================================================
 * ルーター
 * ========================================================= */
function route() {
  const u = Session.user;
  const h = location.hash || "#/login";
  if (!u && h !== "#/login") { location.hash = "#/login"; return; }
  const path = h.split("?")[0];
  const m = (re) => path.match(re);
  let r;
  if (path === "#/login") return viewLogin();
  if (u.role === "customer") {
    if ((r = m(/^#\/c\/order\/(.+)$/))) return viewCustOrder(r[1]);
    if (path === "#/c/new") return viewCustNew();
    return viewCustHome();
  }
  if ((r = m(/^#\/a\/order\/(.+)$/))) return viewAdminOrder(r[1]);
  if ((r = m(/^#\/a\/doc\/(.+)$/))) return viewDoc(r[1]);
  if (path === "#/a/orders") return viewOrders();
  if (path === "#/a/manual") return viewManual();
  if (path === "#/a/customers") return viewCustomers();
  if (path === "#/a/analytics") return viewAnalytics();
  return viewDashboard();
}
window.addEventListener("hashchange", () => { route(); wrapTables(); });
DB.load();
route();
wrapTables();
