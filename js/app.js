/* =========================================================
 * PartsLink  メインアプリケーション
 * ========================================================= */

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];
const app = document.getElementById("app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, m =>
  ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[m]));
const fmtDate = iso => iso ? new Date(iso).toLocaleString("ja-JP",
  { year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit" }) : "";
const fmtD = iso => iso ? new Date(iso).toLocaleDateString("ja-JP") : "";
const today = () => new Date().toISOString().slice(0,10);
const addDays = (n) => new Date(Date.now() + n*86400000).toISOString().slice(0,10);

/* ---------- セッション ---------- */
const Session = {
  get user() { const r = sessionStorage.getItem("pl_user"); return r ? JSON.parse(r) : null; },
  login(u)   { sessionStorage.setItem("pl_user", JSON.stringify(u)); },
  logout()   { sessionStorage.removeItem("pl_user"); location.hash = "#/login"; },
  isAdmin()  { return ["admin","staff"].includes(this.user?.role); },
};

/* ---------- バッジ ---------- */
function badge(status) {
  return `<span class="badge st-${esc(status)}">${esc(STATUS[status] || status)}</span>`;
}
function chBadge(ch) {
  return ch === "system" ? "" : `<span class="badge-ch ch-${esc(ch)}">${esc(CHANNEL[ch])}</span>`;
}
function steps(status) {
  const idx = STATUS_ORDER.indexOf(status);
  return `<div class="steps">`
    + STATUS_ORDER.map((s,i) =>
        `<div class="step ${i===idx?"on":i<idx?"passed":""}">${esc(STATUS[s])}</div>`
      ).join("")
    + `</div>`;
}

/* ---------- シェル ---------- */
function shell(navItems, activeHash, body) {
  const u = Session.user;
  const custName = u.role==="customer" ? esc(DB.customer(u.customerId)?.name||"") : "";
  const groupLabel = u.group ? `<span class="staff-group-badge">${esc(u.group)}</span>` : "";
  return `
  <div class="topbar">
    <button class="nav-toggle" onclick="toggleNav()" aria-label="メニュー">
      <span></span><span></span><span></span>
    </button>
    <div class="brand">Parts<span>Link</span></div>
    <div class="userbox">
      ${groupLabel}
      <span class="uname">${esc(u.name)}${custName ? "（"+custName+"）" : ""}</span>
      <button class="btn btn-sm topbar-btn" onclick="Session.logout()">ログアウト</button>
    </div>
  </div>
  <div class="layout">
    <nav class="sidenav" id="sidenav">
      ${navItems.map(n => n.sec
        ? `<div class="navsec">${esc(n.sec)}</div>`
        : `<a href="${n.hash}" class="${activeHash.startsWith(n.hash)?"active":""}" onclick="closeNav()">${n.label}</a>`
      ).join("")}
    </nav>
    <main class="content">${body}</main>
  </div>`;
}

function toggleNav() { const n=document.getElementById("sidenav"); if(n) n.classList.toggle("open"); }
function closeNav()  { const n=document.getElementById("sidenav"); if(n) n.classList.remove("open"); }

/* ナビ定義 */
function adminNav(u) {
  const base = [
    { sec:"業務" },
    { hash:"#/a/dashboard", label:"ダッシュボード" },
    { hash:"#/a/orders",    label:"案件一覧" },
    { hash:"#/a/manual",    label:"電話・FAX受付登録" },
    { sec:"管理" },
    { hash:"#/a/customers", label:"得意先・アカウント" },
    { hash:"#/a/analytics", label:"分析" },
  ];
  if (u?.role === "admin") base.push({ hash:"#/a/staff", label:"スタッフ管理" });
  return base;
}
const CUST_NAV = [
  { sec:"メニュー" },
  { hash:"#/c/home", label:"依頼一覧・進捗" },
  { hash:"#/c/new",  label:"新規見積・発注依頼" },
];

/* ---------- テーブルラップ ---------- */
function wrapTables() {
  document.querySelectorAll("table.tbl").forEach(t => {
    if (t.parentElement.classList.contains("tbl-wrap")) return;
    const w = document.createElement("div"); w.className = "tbl-wrap";
    t.parentNode.insertBefore(w,t); w.appendChild(t);
  });
}

/* =========================================================
 * 部品サマリ
 * ========================================================= */
function partsSummary(o) {
  const a = (o.parts||[]).map(p => esc(p.name||p.partNo));
  const b = (o.consumables||[]).map(c => esc(c.item));
  const all = a.concat(b);
  return all.slice(0,3).join("、") + (all.length>3?" ほか":"") || "－";
}

/* =========================================================
 * 共通：案件入力フォーム
 * ========================================================= */
let formPhotos = [];

/* 消耗部品行 */
function consRowHtml(c={}) {
  const cats = Object.keys(CONSUMABLE_CATEGORIES);
  return `<tr class="cons-row">
    <td><select class="c-cat" onchange="onCatChange(this)">
      <option value="">― カテゴリ ―</option>
      ${cats.map(k=>`<option ${c.category===k?"selected":""}>${esc(k)}</option>`).join("")}
    </select></td>
    <td><select class="c-item">${consItemOptions(c.category,c.item)}</select></td>
    <td style="width:64px"><input type="number" class="c-qty" min="1" value="${c.qty||1}"></td>
    <td style="width:44px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
  </tr>`;
}
function consItemOptions(cat,sel) {
  const items = CONSUMABLE_CATEGORIES[cat]||[];
  return `<option value="">― 部品を選択 ―</option>`
    + items.map(i=>`<option ${sel===i?"selected":""}>${esc(i)}</option>`).join("");
}
function onCatChange(el) {
  el.closest("tr").querySelector(".c-item").innerHTML = consItemOptions(el.value);
}

/* その他部品行 */
function partsRowHtml(p={}) {
  return `<tr class="part-row">
    <td><input type="text" class="p-name" placeholder="部品名称" value="${esc(p.name||"")}"></td>
    <td><input type="text" class="p-no" placeholder="部品番号（不明なら空欄）" value="${esc(p.partNo||"")}"></td>
    <td style="width:64px"><input type="number" class="p-qty" min="1" value="${p.qty||1}"></td>
    <td><input type="text" class="p-note" placeholder="備考（色・グレード等）" value="${esc(p.note||"")}"></td>
    <td style="width:44px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
  </tr>`;
}

function addConsRow() { $("#cons-body").insertAdjacentHTML("beforeend", consRowHtml()); }
function addPartRow() { $("#parts-body").insertAdjacentHTML("beforeend", partsRowHtml()); }

function onPhotoSelect(input) {
  [...input.files].forEach(f => {
    const r = new FileReader();
    r.onload = e => { formPhotos.push(e.target.result); renderThumbs(); };
    r.readAsDataURL(f);
  });
}
function renderThumbs() {
  const el = $("#photo-thumbs"); if (!el) return;
  el.innerHTML = formPhotos.map((p,i) =>
    `<div style="position:relative"><img src="${p}">
     <button class="btn btn-sm" style="position:absolute;top:0;right:0"
       onclick="formPhotos.splice(${i},1);renderThumbs()">×</button></div>`).join("");
}

/* フォームHTML */
function requestFormHtml(opts={}) {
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
      <div><label class="fl">類別区分番号 / 型式指定番号</label>
        <input type="text" id="v-ruibetsu" placeholder="類別区分: 3042　型式指定: 6102"></div>
    </div>
    <div class="frow">
      <div><label class="fl">作業予定日</label><input type="date" id="v-scheduledDate"></div>
      <div><label class="fl">担当者</label><input type="text" id="v-tantou" placeholder="山本"></div>
    </div>
  </div>

  <h2 class="sec-title">消耗部品（カテゴリから選択）</h2>
  <div class="panel">
    <table class="tbl"><thead><tr><th>カテゴリ</th><th>部品</th><th>数量</th><th></th></tr></thead>
    <tbody id="cons-body">${consRowHtml()}</tbody></table>
    <div class="mt"><button class="btn-add" onclick="addConsRow()">＋ 行を追加</button></div>
  </div>

  <h2 class="sec-title">その他部品</h2>
  <div class="panel">
    <table class="tbl"><thead><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>備考</th><th></th></tr></thead>
    <tbody id="parts-body">${partsRowHtml()}</tbody></table>
    <div class="mt"><button class="btn-add" onclick="addPartRow()">＋ 行を追加</button></div>
  </div>

  <h2 class="sec-title">写真添付（任意）</h2>
  <div class="panel">
    <input type="file" accept="image/*" multiple onchange="onPhotoSelect(this)">
    <div class="thumbs" id="photo-thumbs"></div>
  </div>

  <h2 class="sec-title">連絡事項</h2>
  <div class="panel"><textarea id="req-note" rows="3" placeholder="納期希望、車検日、その他連絡事項など"></textarea></div>
  ${opts.extra||""}
  <div class="mt right">
    <button class="btn btn-primary" style="padding:10px 36px" onclick="${opts.submitFn}">${opts.submitLabel}</button>
  </div>`;
}

/* フォームから値を収集 */
function collectRequestForm() {
  const parts = $$("#parts-body .part-row").map(tr => ({
    name: tr.querySelector(".p-name").value.trim(),
    partNo: tr.querySelector(".p-no").value.trim(),
    qty: +tr.querySelector(".p-qty").value||1,
    note: tr.querySelector(".p-note").value.trim(),
  })).filter(p => p.name||p.partNo);
  const consumables = $$("#cons-body .cons-row").map(tr => ({
    category: tr.querySelector(".c-cat").value,
    item: tr.querySelector(".c-item").value,
    qty: +tr.querySelector(".c-qty").value||1,
  })).filter(c => c.item);
  return {
    vehicle: {
      regNo: $("#v-regNo").value.trim(),
      model: $("#v-model").value.trim(),
      katashiki: $("#v-katashiki").value.trim(),
      vin: $("#v-vin").value.trim(),
      ruibetsu: $("#v-ruibetsu")?.value.trim()||"",
      katashikiShitei: "",
    },
    scheduledDate: $("#v-scheduledDate")?.value||"",
    tantou: $("#v-tantou")?.value.trim()||"",
    parts, consumables,
    photos: [...formPhotos],
    note: $("#req-note").value.trim(),
    quote: { lines:[], note:"", deliveryAnswer:"" },
    illustrations: [], supplierId:"", dueDate:"",
  };
}

/* 車両情報表示（共通） */
function vehicleTableHtml(v) {
  return `<table class="tbl"><tbody>
    <tr><th>登録番号</th><td>${esc(v.regNo)}</td><th>車名</th><td>${esc(v.model)}</td><th>型式</th><td>${esc(v.katashiki)}</td></tr>
    <tr><th>車台番号</th><td>${esc(v.vin)}</td><th>類別/型式指定</th><td colspan="3">${esc(v.ruibetsu||"")} ${esc(v.katashikiShitei||"")}</td></tr>
  </tbody></table>`;
}

/* 案件共通詳細 */
function orderDetailCommonHtml(o) {
  return `
  <h2 class="sec-title">車両情報</h2>
  <div class="panel">${vehicleTableHtml(o.vehicle)}
    ${o.scheduledDate||o.tantou ? `<div class="frow mt" style="gap:20px">
      ${o.scheduledDate ? `<div><span class="fl">作業予定日</span><strong>${fmtD(o.scheduledDate)}</strong></div>`:""}
      ${o.tantou ? `<div><span class="fl">担当者</span><strong>${esc(o.tantou)}</strong></div>`:""}
    </div>` : ""}
  </div>
  <h2 class="sec-title">依頼部品</h2>
  <div class="panel">
    ${o.consumables.length ? `<div class="mb"><strong style="font-size:12px;color:var(--sub)">消耗部品</strong>
      <table class="tbl mt"><thead><tr><th>カテゴリ</th><th>部品</th><th>数量</th></tr></thead><tbody>
      ${o.consumables.map(c=>`<tr><td>${esc(c.category)}</td><td>${esc(c.item)}</td><td>${c.qty}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
    ${o.parts.length ? `<div><strong style="font-size:12px;color:var(--sub)">その他部品</strong>
      <table class="tbl mt"><thead><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>備考</th></tr></thead><tbody>
      ${o.parts.map(p=>`<tr><td>${esc(p.name)}</td><td>${esc(p.partNo)}</td><td>${p.qty}</td><td>${esc(p.note)}</td></tr>`).join("")}
      </tbody></table></div>` : ""}
    ${!o.parts.length&&!o.consumables.length ? `<div class="muted">部品情報なし</div>` : ""}
    ${o.note ? `<div class="mt">連絡事項: ${esc(o.note)}</div>` : ""}
    ${o.photos.length ? `<div class="thumbs mt">${o.photos.map(p=>`<a href="${p}" target="_blank"><img src="${p}"></a>`).join("")}</div>` : ""}
  </div>`;
}

/* 履歴 */
function historyHtml(o) {
  return `<table class="tbl"><thead><tr><th>日時</th><th>状態</th><th>担当</th><th>メモ</th></tr></thead><tbody>
    ${(o.history||[]).map(h=>`<tr><td>${fmtDate(h.at)}</td><td>${badge(h.status)}</td><td>${esc(h.by||"")}</td><td>${esc(h.note||"")}</td></tr>`).join("")}
  </tbody></table>`;
}

/* 引継ぎ表示 */
function assigneeLabel(o) {
  if (!o.assignee) return "未割当";
  if (o.assignee.type==="group") return `グループ: ${esc(o.assignee.id)}`;
  const u = DB.user(o.assignee.id);
  return u ? `${esc(u.name)}（${esc(u.group||"")}）` : "－";
}

/* =========================================================
 * ログイン
 * ========================================================= */
function viewLogin() {
  app.innerHTML = `
  <div class="login-wrap"><div class="login-box">
    <div class="login-brand">Parts<span>Link</span></div>
    <div class="sub">部品受発注システム</div>
    <div class="field"><label class="fl">ログインID</label><input type="text" id="li" autocomplete="username"></div>
    <div class="field"><label class="fl">パスワード</label><input type="password" id="lp" autocomplete="current-password"></div>
    <button class="btn btn-primary" style="width:100%" id="lbtn">ログイン</button>
    <div id="lerr" style="color:var(--danger);font-size:12px;margin-top:8px"></div>
    <div class="demo-note">
      デモアカウント：<br>
      自社管理者　admin / admin<br>
      スタッフ（営業）　staff1 / 1234<br>
      得意先（㈱リバティ）　n110 / 1234
    </div>
  </div></div>`;
  $("#lbtn").onclick = () => {
    const u = DB.users.find(x => x.loginId===$('#li').value.trim() && x.password===$('#lp').value);
    if (!u) { $("#lerr").textContent="IDまたはパスワードが違います。"; return; }
    Session.login(u);
    location.hash = Session.isAdmin() ? "#/a/dashboard" : "#/c/home";
  };
  $("#lp").addEventListener("keydown", e => { if(e.key==="Enter") $("#lbtn").click(); });
}

/* =========================================================
 * 得意先画面
 * ========================================================= */
function viewCustHome() {
  const u = Session.user;
  const list = DB.orders.filter(o => o.customerId===u.customerId);
  const rows = list.map(o => `
    <tr class="clickable" onclick="location.hash='#/c/order/${o.id}'">
      <td>${esc(o.orderNo)}</td><td>${fmtD(o.createdAt)}</td>
      <td>${esc(o.vehicle.model)}<div class="muted">${esc(o.vehicle.regNo)}</div></td>
      <td>${partsSummary(o)}</td>
      <td>${o.scheduledDate ? fmtD(o.scheduledDate) : "－"}</td>
      <td>${badge(o.status)} ${chBadge(o.channel)}</td>
    </tr>`).join("");
  app.innerHTML = shell(CUST_NAV, "#/c/home", `
    <h1 class="page-title">依頼一覧・進捗</h1>
    <div class="flex-between mb">
      <div class="muted">クリックで詳細を表示します。</div>
      <a class="btn btn-primary" href="#/c/new">＋ 新規見積・発注依頼</a>
    </div>
    <table class="tbl"><thead><tr>
      <th>受付番号</th><th>依頼日</th><th>車両</th><th>部品</th><th>作業予定日</th><th>進捗</th>
    </tr></thead>
    <tbody>${rows||`<tr><td colspan="6" class="center muted">依頼はまだありません</td></tr>`}</tbody></table>`);
  wrapTables();
}

function viewCustNew() {
  app.innerHTML = shell(CUST_NAV, "#/c/new", `
    <h1 class="page-title">新規見積・発注依頼</h1>
    ${requestFormHtml({
      submitLabel: "見積を依頼する",
      submitFn: "submitCustRequest()",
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
  if (!o) { location.hash="#/c/home"; return; }
  const u = Session.user;
  const canReQuote = ["quoted"].includes(o.status);
  const canOrder   = o.status === "quoted" && o.quote.lines.length > 0;

  const quoteRows = o.quote.lines.map((l,i) => `
    <tr>
      <td class="center"><input type="checkbox" class="q-sel" data-i="${i}" ${l.ordered?"checked":""}></td>
      <td>${esc(l.name)}</td><td>${esc(l.partNo)}</td>
      <td class="right">${l.qty}</td>
      <td class="right">${l.unitPrice ? Number(l.unitPrice).toLocaleString()+"円" : "－"}</td>
      <td class="right">${l.unitPrice ? (l.unitPrice*l.qty).toLocaleString()+"円" : "－"}</td>
    </tr>`).join("");

  app.innerHTML = shell(CUST_NAV, "#/c/home", `
    <h1 class="page-title">依頼詳細　${esc(o.orderNo)} ${chBadge(o.channel)}</h1>
    ${steps(o.status)}
    ${orderDetailCommonHtml(o)}

    <h2 class="sec-title">見積内容</h2>
    <div class="panel">
      ${o.quote.deliveryAnswer ? `<div class="mb">📦 <strong>納期回答：</strong>${esc(o.quote.deliveryAnswer)}</div>` : ""}
      ${o.quote.lines.length ? `
        <table class="tbl">
          <thead><tr><th style="width:40px">選択</th><th>部品名称</th><th>部品番号</th><th>数量</th><th>単価</th><th>金額</th></tr></thead>
          <tbody>${quoteRows}</tbody>
        </table>
        ${o.quote.note ? `<div class="mt muted">備考: ${esc(o.quote.note)}</div>` : ""}
        <div class="mt right" style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
          ${canReQuote ? `<button class="btn" onclick="custReQuote('${o.id}')">再見積を依頼する</button>` : ""}
          ${canOrder   ? `<button class="btn btn-primary" onclick="custPlaceOrder('${o.id}')">選択した部品で発注依頼</button>` : ""}
        </div>
      ` : `<div class="muted">見積はまだ登録されていません。</div>`}
    </div>

    ${o.illustrations.length ? `
      <h2 class="sec-title">イラスト・分解図</h2>
      <div class="panel"><div class="thumbs">
        ${o.illustrations.map(p=>`<a href="${p}" target="_blank"><img src="${p}"></a>`).join("")}
      </div></div>` : ""}

    <h2 class="sec-title">履歴</h2>
    <div class="panel">${historyHtml(o)}</div>`);
  wrapTables();
}

function custPlaceOrder(id) {
  const sel = $$(".q-sel:checked").map(cb => +cb.dataset.i);
  if (!sel.length) { alert("発注する部品を選択してください。"); return; }
  const u = Session.user;
  DB.updateOrder(id, o => {
    o.quote.lines = o.quote.lines.map((l,i) => ({ ...l, ordered: sel.includes(i) }));
  });
  DB.setStatus(id, "order_request", u.name);
  alert("発注依頼を送信しました。");
  viewCustOrder(id);
}

function custReQuote(id) {
  const note = prompt("再見積依頼のコメントを入力してください（任意）") ?? "";
  const u = Session.user;
  DB.updateOrder(id, o => { o.reQuoteCount = (o.reQuoteCount||0)+1; });
  DB.setStatus(id, "quote_request", u.name, "再見積依頼" + (note ? "："+note : ""));
  alert("再見積依頼を送信しました。");
  viewCustOrder(id);
}

/* =========================================================
 * 自社：ダッシュボード
 * ========================================================= */
function viewDashboard() {
  const u = Session.user;
  const orders = DB.orders;
  const unordered = orders.filter(o => o.status==="order_request");
  const overdue   = orders.filter(o => o.status==="ordered" && o.dueDate && o.dueDate < today());
  const quoteReq  = orders.filter(o => o.status==="quote_request");

  /* 自分のタスク */
  const myTasks = orders.filter(o =>
    !["done"].includes(o.status) &&
    o.assignee?.type==="person" && o.assignee.id===u.id
  );
  /* グループのタスク */
  const groupTasks = u.group ? orders.filter(o =>
    !["done"].includes(o.status) &&
    o.assignee?.type==="group" && o.assignee.id===u.group
  ) : [];
  /* 期限が迫っているタスク（3日以内） */
  const urgentTasks = [...new Map(
    [...myTasks,...groupTasks]
      .filter(o => o.taskDueDate && o.taskDueDate <= addDays(3))
      .map(o => [o.id, o])
  ).values()];

  const taskRow = o => `
    <tr class="clickable" onclick="location.hash='#/a/order/${o.id}'">
      <td>${esc(o.orderNo)}</td>
      <td>${esc(DB.customer(o.customerId)?.name)}</td>
      <td>${esc(o.vehicle.model)}</td>
      <td>${badge(o.status)}</td>
      <td>${assigneeLabel(o)}</td>
      <td>${o.taskDueDate ? `<span class="${o.taskDueDate<today()?"text-danger":""}">${fmtD(o.taskDueDate)}</span>` : "－"}</td>
    </tr>`;

  const alertRow = o => `
    <tr class="clickable" onclick="location.hash='#/a/order/${o.id}'">
      <td>${esc(o.orderNo)}</td><td>${esc(DB.customer(o.customerId)?.name)}</td>
      <td>${esc(o.vehicle.model)}</td><td>${partsSummary(o)}</td>
      <td>${o.dueDate ? fmtD(o.dueDate) : "－"}</td><td>${badge(o.status)}</td>
    </tr>`;

  app.innerHTML = shell(adminNav(u), "#/a/dashboard", `
    <h1 class="page-title">ダッシュボード</h1>
    <div class="cards">
      <div class="card alert"><div class="num">${unordered.length}</div><div class="lbl">発注依頼・仕入先未発注</div></div>
      <div class="card warn"><div class="num">${overdue.length}</div><div class="lbl">予定納期超過・未発送</div></div>
      <div class="card"><div class="num">${quoteReq.length}</div><div class="lbl">見積依頼（未回答）</div></div>
      <div class="card"><div class="num">${myTasks.length}</div><div class="lbl">自分のタスク</div></div>
    </div>

    ${unordered.length ? `<div class="alert-banner">■ 要対応：仕入先に未発注の案件が ${unordered.length} 件あります</div>
      <table class="tbl mb"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>部品</th><th>予定納期</th><th>状態</th></tr></thead>
      <tbody>${unordered.map(alertRow).join("")}</tbody></table>` : ""}

    ${overdue.length ? `<div class="warn-banner">■ 要確認：予定納期を過ぎても発送になっていない案件が ${overdue.length} 件あります</div>
      <table class="tbl mb"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>部品</th><th>予定納期</th><th>状態</th></tr></thead>
      <tbody>${overdue.map(alertRow).join("")}</tbody></table>` : ""}

    ${urgentTasks.length ? `
      <h2 class="sec-title" style="border-left-color:var(--danger)">期限が迫っているタスク（3日以内）</h2>
      <table class="tbl mb"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>状態</th><th>担当</th><th>期限</th></tr></thead>
      <tbody>${urgentTasks.map(taskRow).join("")}</tbody></table>` : ""}

    <h2 class="sec-title">自分のタスク</h2>
    ${myTasks.length ? `<table class="tbl"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>状態</th><th>担当</th><th>期限</th></tr></thead>
      <tbody>${myTasks.map(taskRow).join("")}</tbody></table>` : `<div class="panel muted">割り当てられたタスクはありません。</div>`}

    ${u.group&&groupTasks.length ? `
      <h2 class="sec-title">${esc(u.group)}グループのタスク</h2>
      <table class="tbl"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>状態</th><th>担当</th><th>期限</th></tr></thead>
      <tbody>${groupTasks.map(taskRow).join("")}</tbody></table>` : ""}

    <h2 class="sec-title">見積依頼（未回答）</h2>
    <table class="tbl"><thead><tr><th>受付番号</th><th>得意先</th><th>車両</th><th>部品</th><th>作業予定日</th><th>状態</th></tr></thead>
    <tbody>${quoteReq.map(o=>`
      <tr class="clickable" onclick="location.hash='#/a/order/${o.id}'">
        <td>${esc(o.orderNo)}</td><td>${esc(DB.customer(o.customerId)?.name)}</td>
        <td>${esc(o.vehicle.model)}</td><td>${partsSummary(o)}</td>
        <td>${o.scheduledDate ? fmtD(o.scheduledDate) : "－"}</td><td>${badge(o.status)}</td>
      </tr>`).join("") || `<tr><td colspan="6" class="center muted">なし</td></tr>`}
    </tbody></table>`);
  wrapTables();
}

/* =========================================================
 * 自社：案件一覧（検索付き）
 * ========================================================= */
function viewOrders() {
  const params = new URLSearchParams((location.hash.split("?")[1]||""));
  const fStatus = params.get("st")||"";
  const fText   = params.get("q")||"";

  let list = DB.orders;
  if (fStatus) list = list.filter(o => o.status===fStatus);
  if (fText) {
    const q = fText.toLowerCase();
    list = list.filter(o => {
      const c = DB.customer(o.customerId);
      const s = DB.supplier(o.supplierId);
      return [
        c?.name, c?.code, s?.name, s?.code,
        o.vehicle.model, o.vehicle.vin, o.vehicle.regNo,
        o.tantou, o.orderNo,
      ].some(v => v && v.toLowerCase().includes(q));
    });
  }

  app.innerHTML = shell(adminNav(Session.user), "#/a/orders", `
    <h1 class="page-title">案件一覧</h1>
    <div class="panel" style="padding:12px">
      <div class="frow" style="gap:8px;margin:0">
        <div style="flex:2;min-width:180px">
          <input type="text" id="srch-q" placeholder="得意先・仕入先・車名・車台番号・担当者・受付番号" value="${esc(fText)}">
        </div>
        <div style="min-width:160px">
          <select id="srch-st">
            <option value="">すべての状態</option>
            ${STATUS_ORDER.map(s=>`<option value="${s}" ${fStatus===s?"selected":""}>${STATUS[s]}</option>`).join("")}
          </select>
        </div>
        <div style="min-width:80px;align-self:center">
          <button class="btn btn-primary" onclick="doSearch()" style="width:100%">検索</button>
        </div>
        ${fText||fStatus ? `<div style="min-width:60px;align-self:center">
          <a class="btn" href="#/a/orders">クリア</a></div>` : ""}
      </div>
    </div>
    <table class="tbl"><thead><tr>
      <th>受付番号</th><th>受付日</th><th>経路</th><th>得意先</th><th>車両</th>
      <th>担当</th><th>仕入先</th><th>作業予定日</th><th>状態</th>
    </tr></thead>
    <tbody>${list.map(o => {
      const c = DB.customer(o.customerId);
      const s = DB.supplier(o.supplierId);
      return `<tr class="clickable" onclick="location.hash='#/a/order/${o.id}'">
        <td>${esc(o.orderNo)}</td><td>${fmtD(o.createdAt)}</td>
        <td>${CHANNEL[o.channel]||o.channel} ${chBadge(o.channel)}</td>
        <td>${esc(c?.name)}<div class="muted">${esc(c?.code||"")}</div></td>
        <td>${esc(o.vehicle.model)}<div class="muted">${esc(o.vehicle.vin)}</div></td>
        <td>${esc(o.tantou||"－")}</td>
        <td>${esc(s?.name||"－")}</td>
        <td>${o.scheduledDate ? fmtD(o.scheduledDate) : "－"}</td>
        <td>${badge(o.status)}</td>
      </tr>`;
    }).join("")||`<tr><td colspan="9" class="center muted">該当する案件はありません</td></tr>`}
    </tbody></table>`);
  wrapTables();
}
function doSearch() {
  const q = encodeURIComponent($("#srch-q")?.value.trim()||"");
  const st = encodeURIComponent($("#srch-st")?.value||"");
  location.hash = "#/a/orders" + (q||st ? `?q=${q}&st=${st}` : "");
}

/* =========================================================
 * 自社：案件詳細
 * ========================================================= */
function viewAdminOrder(id) {
  const o = DB.order(id);
  if (!o) { location.hash="#/a/orders"; return; }
  const u = Session.user;
  const c = DB.customer(o.customerId);

  /* 見積明細の初期値（見積行がなければ依頼部品から生成） */
  const qlines = o.quote.lines.length ? o.quote.lines :
    o.parts.map(p => ({ name:p.name, partNo:p.partNo, qty:p.qty, listPrice:"", unitPrice:"", ordered:false }))
    .concat(o.consumables.map(x => ({ name:x.item, partNo:"", qty:x.qty, listPrice:"", unitPrice:"", ordered:false })));

  const staffOptions = DB.users.filter(u => ["admin","staff"].includes(u.role))
    .map(u => `<option value="${u.id}">${esc(u.name)}（${esc(u.group||"")}）</option>`).join("");
  const groupOptions = STAFF_GROUPS.map(g => `<option value="${g}">${g}</option>`).join("");

  app.innerHTML = shell(adminNav(u), "#/a/orders", `
    <h1 class="page-title">
      案件詳細　${esc(o.orderNo)}　${esc(c?.name)} ${chBadge(o.channel)}
      ${o.reQuoteCount>0 ? `<span class="badge-ch" style="font-size:12px">再見積×${o.reQuoteCount}</span>` : ""}
    </h1>
    ${steps(o.status)}
    ${orderDetailCommonHtml(o)}

    <!-- ===== 見積作成 ===== -->
    <h2 class="sec-title">見積作成・編集（得意先に表示されます）</h2>
    <div class="panel">
      <table class="tbl">
        <thead><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>定価(円)</th><th>単価(円)</th><th></th></tr></thead>
        <tbody id="quote-body">
          ${qlines.map(l=>`
            <tr class="quote-row">
              <td><input type="text" class="ql-name" value="${esc(l.name)}"></td>
              <td><input type="text" class="ql-no" value="${esc(l.partNo)}"></td>
              <td style="width:64px"><input type="number" class="ql-qty" min="1" value="${l.qty||1}"></td>
              <td style="width:110px"><input type="number" class="ql-lp" min="0" placeholder="定価" value="${l.listPrice||""}"></td>
              <td style="width:110px"><input type="number" class="ql-up" min="0" placeholder="単価" value="${l.unitPrice||""}"></td>
              <td style="width:44px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
            </tr>`).join("")}
        </tbody>
      </table>
      <div class="mt"><button class="btn-add" onclick="addQuoteRow()">＋ 行を追加</button></div>
      <div class="frow mt">
        <div><label class="fl">見積備考</label><input type="text" id="quote-note" value="${esc(o.quote.note||"")}"></div>
        <div><label class="fl">納期回答</label><input type="text" id="quote-delivery" placeholder="例: 3営業日" value="${esc(o.quote.deliveryAnswer||"")}"></div>
      </div>
      <div class="mt right">
        <button class="btn" onclick="saveQuote('${o.id}',false)">保存のみ</button>
        <button class="btn btn-primary" onclick="saveQuote('${o.id}',true)">保存して「見積回答済」にする</button>
      </div>
    </div>

    <!-- ===== イラスト ===== -->
    <h2 class="sec-title">イラスト・分解図のアップロード</h2>
    <div class="panel">
      <input type="file" accept="image/*" multiple onchange="uploadIllust('${o.id}',this)">
      <div class="thumbs mt">${o.illustrations.map((p,i)=>`
        <div style="position:relative"><img src="${p}">
          <button class="btn btn-sm" style="position:absolute;top:0;right:0" onclick="removeIllust('${o.id}',${i})">×</button>
        </div>`).join("")}</div>
    </div>

    <!-- ===== 仕入先・納期・状態 ===== -->
    <h2 class="sec-title">仕入先・納期・状態管理</h2>
    <div class="panel">
      <div class="frow">
        <div>
          <label class="fl">仕入先コード</label>
          <div style="display:flex;gap:6px">
            <input type="text" id="sup-code" placeholder="9311" style="width:90px"
              value="${esc(DB.supplier(o.supplierId)?.code||"")}"
              oninput="lookupSupplierCode(this.value,'od-supplier-name','od-supplier-id')">
            <input type="text" id="od-supplier-name" placeholder="仕入先名" style="flex:1" readonly
              value="${esc(DB.supplier(o.supplierId)?.name||"")}">
            <input type="hidden" id="od-supplier-id" value="${esc(o.supplierId||"")}">
          </div>
        </div>
        <div><label class="fl">予定納期</label><input type="date" id="od-due" value="${o.dueDate||""}"></div>
        <div><label class="fl">状態</label>
          <select id="od-status">${STATUS_ORDER.map(s=>`<option value="${s}" ${o.status===s?"selected":""}>${STATUS[s]}</option>`).join("")}</select>
        </div>
        <div style="align-self:flex-end"><button class="btn btn-primary" onclick="saveOrderMgmt('${o.id}')">更新</button></div>
      </div>
      <div class="mt" style="display:flex;gap:10px;flex-wrap:wrap">
        <a class="btn" href="#/a/doc/${o.id}?type=quote">在庫確認・見積依頼書（FAX用）</a>
        <a class="btn btn-primary" href="#/a/doc/${o.id}?type=order">発注書（FAX用）</a>
        <button class="btn" onclick="printOrderDetail('${o.id}')">案件詳細を印刷</button>
      </div>
    </div>

    <!-- ===== 引継ぎ ===== -->
    <h2 class="sec-title">引継ぎ・タスク割当</h2>
    <div class="panel">
      <div class="mb muted">現在の担当: <strong>${assigneeLabel(o)}</strong>　期限: <strong>${o.taskDueDate ? fmtD(o.taskDueDate) : "未設定"}</strong></div>
      <div class="frow">
        <div><label class="fl">割当種別</label>
          <select id="assign-type" onchange="toggleAssignTarget()">
            <option value="person">個人</option>
            <option value="group">グループ</option>
          </select>
        </div>
        <div id="assign-person-wrap">
          <label class="fl">スタッフ</label>
          <select id="assign-person">${staffOptions}</select>
        </div>
        <div id="assign-group-wrap" style="display:none">
          <label class="fl">グループ</label>
          <select id="assign-group">${groupOptions}</select>
        </div>
        <div><label class="fl">タスク期限</label><input type="date" id="assign-due" value="${o.taskDueDate||""}"></div>
        <div style="align-self:flex-end">
          <button class="btn btn-primary" onclick="saveAssign('${o.id}')">引継ぎ・割当</button>
        </div>
      </div>
    </div>

    <!-- ===== 履歴 ===== -->
    <h2 class="sec-title">履歴</h2>
    <div class="panel">${historyHtml(o)}</div>`);
  wrapTables();
}

function toggleAssignTarget() {
  const t = $("#assign-type")?.value;
  if (!t) return;
  $("#assign-person-wrap").style.display = t==="person" ? "" : "none";
  $("#assign-group-wrap").style.display  = t==="group"  ? "" : "none";
}

function addQuoteRow() {
  $("#quote-body").insertAdjacentHTML("beforeend",`
    <tr class="quote-row">
      <td><input type="text" class="ql-name"></td>
      <td><input type="text" class="ql-no"></td>
      <td style="width:64px"><input type="number" class="ql-qty" min="1" value="1"></td>
      <td style="width:110px"><input type="number" class="ql-lp" min="0" placeholder="定価"></td>
      <td style="width:110px"><input type="number" class="ql-up" min="0" placeholder="単価"></td>
      <td style="width:44px" class="center"><button class="btn btn-sm btn-danger" onclick="this.closest('tr').remove()">削除</button></td>
    </tr>`);
}
function collectQuoteLines() {
  return $$("#quote-body .quote-row").map(tr => ({
    name:      tr.querySelector(".ql-name").value.trim(),
    partNo:    tr.querySelector(".ql-no").value.trim(),
    qty:       +tr.querySelector(".ql-qty").value||1,
    listPrice: +tr.querySelector(".ql-lp").value||"",
    unitPrice: +tr.querySelector(".ql-up").value||"",
    ordered:   false,
  })).filter(l => l.name||l.partNo);
}
function saveQuote(id, answer) {
  DB.updateOrder(id, o => {
    o.quote.lines = collectQuoteLines();
    o.quote.note = $("#quote-note").value.trim();
    o.quote.deliveryAnswer = $("#quote-delivery").value.trim();
  });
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
function removeIllust(id,i) { DB.updateOrder(id, o => o.illustrations.splice(i,1)); viewAdminOrder(id); }

function saveOrderMgmt(id) {
  const st = $("#od-status").value;
  DB.updateOrder(id, o => {
    o.supplierId = $("#od-supplier-id").value;
    o.dueDate    = $("#od-due").value;
  });
  const o = DB.order(id);
  if (o.status !== st) DB.setStatus(id, st, Session.user.name);
  else viewAdminOrder(id);
}

function saveAssign(id) {
  const type = $("#assign-type").value;
  const aid  = type==="group" ? $("#assign-group").value : $("#assign-person").value;
  const due  = $("#assign-due").value;
  DB.updateOrder(id, o => {
    o.assignee     = { type, id: aid };
    o.taskDueDate  = due;
    o.history.push({ status: o.status, at: new Date().toISOString(),
      by: Session.user.name, note: `引継ぎ → ${type==="group"?aid:DB.user(aid)?.name||aid}` });
  });
  DB.save();
  alert("引継ぎ・割当を保存しました。");
  viewAdminOrder(id);
}

/* 仕入先コード検索 */
function lookupSupplierCode(code, nameFieldId, idFieldId) {
  const s = DB.supplierByCode(code);
  const nameEl = document.getElementById(nameFieldId);
  const idEl   = document.getElementById(idFieldId);
  if (nameEl) nameEl.value = s ? s.name : (code ? "（該当なし）" : "");
  if (idEl)   idEl.value   = s ? s.id   : "";
}

/* 案件詳細の印刷 */
function printOrderDetail(id) {
  const o  = DB.order(id);
  const c  = DB.customer(o.customerId);
  const s  = DB.supplier(o.supplierId);
  const v  = o.vehicle;
  const win = window.open("","_blank","width=900,height=700");
  const css = `body{font-family:"Yu Gothic",Meiryo,sans-serif;font-size:13px;color:#000}
    table{width:100%;border-collapse:collapse;margin:8px 0}th,td{border:1px solid #999;padding:5px 7px}
    th{background:#f0f0f0;font-weight:700}h1{font-size:18px;text-align:center;margin-bottom:12px}
    h2{font-size:13px;background:#eee;padding:4px 8px;margin:14px 0 6px}
    .badge{border:1px solid;padding:2px 8px;font-size:11px;font-weight:700}
    @page{size:A4;margin:15mm}`;
  const qRows = (o.quote.lines||[]).map((l,i)=>`<tr>
    <td>${i+1}</td><td>${l.name}</td><td>${l.partNo}</td><td>${l.qty}</td>
    <td>${l.listPrice?Number(l.listPrice).toLocaleString()+"円":"－"}</td>
    <td>${l.unitPrice?Number(l.unitPrice).toLocaleString()+"円":"－"}</td>
    <td>${l.ordered?"発注":"－"}</td></tr>`).join("");
  win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${o.orderNo}</title>
    <style>${css}</style></head><body>
    <h1>案件詳細</h1>
    <table><tr><th>受付番号</th><td>${o.orderNo}</td><th>状態</th><td>${STATUS[o.status]}</td>
      <th>受付日</th><td>${fmtD(o.createdAt)}</td></tr>
    <tr><th>得意先</th><td>${c?.name||""}</td><th>担当者</th><td>${o.tantou||""}</td>
      <th>作業予定日</th><td>${o.scheduledDate?fmtD(o.scheduledDate):""}</td></tr></table>
    <h2>車両情報</h2>
    <table><tr><th>車名</th><td>${v.model}</td><th>型式</th><td>${v.katashiki}</td>
      <th>登録番号</th><td>${v.regNo}</td></tr>
    <tr><th>車台番号</th><td>${v.vin}</td><th>類別/型式指定</th><td colspan="3">${v.ruibetsu||""}</td></tr></table>
    ${o.consumables.length?`<h2>消耗部品</h2><table><tr><th>カテゴリ</th><th>部品</th><th>数量</th></tr>
      ${o.consumables.map(c=>`<tr><td>${c.category}</td><td>${c.item}</td><td>${c.qty}</td></tr>`).join("")}</table>`:""}
    ${o.parts.length?`<h2>その他部品</h2><table><tr><th>部品名称</th><th>部品番号</th><th>数量</th><th>備考</th></tr>
      ${o.parts.map(p=>`<tr><td>${p.name}</td><td>${p.partNo}</td><td>${p.qty}</td><td>${p.note}</td></tr>`).join("")}</table>`:""}
    ${o.quote.lines.length?`<h2>見積明細</h2>
      <table><tr><th>No</th><th>部品名称</th><th>部品番号</th><th>数量</th><th>定価</th><th>単価</th><th>発注</th></tr>
      ${qRows}</table>
      ${o.quote.deliveryAnswer?`<p>納期回答: ${o.quote.deliveryAnswer}</p>`:""}
      ${o.quote.note?`<p>備考: ${o.quote.note}</p>`:""}` : ""}
    ${s?`<p>仕入先: ${s.name}</p>`:""}
    ${o.dueDate?`<p>予定納期: ${fmtD(o.dueDate)}</p>`:""}
    ${o.note?`<p>連絡事項: ${o.note}</p>`:""}
    <h2>進捗履歴</h2>
    <table><tr><th>日時</th><th>状態</th><th>担当</th><th>メモ</th></tr>
    ${(o.history||[]).map(h=>`<tr><td>${fmtDate(h.at)}</td><td>${STATUS[h.status]||h.status}</td><td>${h.by||""}</td><td>${h.note||""}</td></tr>`).join("")}
    </table>
    <script>window.onload=()=>{window.print();}<\/script></body></html>`);
  win.document.close();
}

/* =========================================================
 * 自社：電話・FAX受付
 * ========================================================= */
function viewManual() {
  const u = Session.user;
  app.innerHTML = shell(adminNav(u), "#/a/manual", `
    <h1 class="page-title">電話・FAX受付の登録</h1>
    <div class="panel">
      <div class="frow">
        <div>
          <label class="fl">受付経路</label>
          <select id="m-channel"><option value="tel">電話受付</option><option value="fax">FAX受付</option></select>
        </div>
        <div>
          <label class="fl">得意先コード</label>
          <div style="display:flex;gap:6px">
            <input type="text" id="m-cust-code" placeholder="N110" style="width:80px"
              oninput="lookupCustCode(this.value,'m-cust-name','m-cust-id')">
            <input type="text" id="m-cust-name" placeholder="得意先名" style="flex:1" readonly>
            <input type="hidden" id="m-cust-id">
          </div>
        </div>
        <div>
          <label class="fl">受付区分</label>
          <select id="m-status">
            <option value="quote_request">見積依頼</option>
            <option value="order_request">発注依頼</option>
          </select>
        </div>
      </div>
    </div>
    ${requestFormHtml({ submitLabel:"受付を登録する", submitFn:"submitManual()" })}`);
}
function lookupCustCode(code, nameFieldId, idFieldId) {
  const c = DB.customerByCode(code);
  const nameEl = document.getElementById(nameFieldId);
  const idEl   = document.getElementById(idFieldId);
  if (nameEl) nameEl.value = c ? c.name : (code ? "（該当なし）" : "");
  if (idEl)   idEl.value   = c ? c.id   : "";
}
function submitManual() {
  const custId = $("#m-cust-id").value;
  if (!custId) { alert("有効な得意先コードを入力してください。"); return; }
  const data = collectRequestForm();
  data.customerId = custId;
  data.channel    = $("#m-channel").value;
  data.status     = $("#m-status").value;
  data.createdBy  = Session.user.name;
  const o = DB.addOrder(data);
  alert(`受付番号 ${o.orderNo} で登録しました。`);
  location.hash = "#/a/order/" + o.id;
}

/* =========================================================
 * 自社：FAX帳票
 * ========================================================= */
function viewDoc(id) {
  const o = DB.order(id);
  if (!o) { location.hash="#/a/orders"; return; }
  const u = Session.user;
  const type = new URLSearchParams((location.hash.split("?")[1]||"")).get("type")||"quote";
  const title = type==="order" ? "発　注　書" : "在庫確認・見積依頼書";
  const lines = o.quote.lines.length ? o.quote.lines :
    o.parts.map(p=>({name:p.name,partNo:p.partNo,qty:p.qty}))
    .concat(o.consumables.map(x=>({name:x.item,partNo:"",qty:x.qty})));
  const v = o.vehicle;
  const initSupplier = DB.supplier(o.supplierId);

  app.innerHTML = shell(adminNav(u), "#/a/orders", `
    <h1 class="page-title">${esc(title)}の作成・印刷（FAX送信用）</h1>
    <div class="doc-toolbar">
      <label class="fl" style="margin:0;white-space:nowrap">仕入先コード</label>
      <input type="text" id="doc-sup-code" placeholder="9311" style="width:80px"
        oninput="onDocSupplierCode(this.value)">
      <input type="text" id="doc-sup-name" placeholder="仕入先名" style="width:200px" readonly
        value="${esc(initSupplier?.name||"")}">
      <span style="flex:1"></span>
      <span class="muted" style="font-size:12px">書類内の文字はクリックして直接編集できます</span>
      <button class="btn btn-primary" onclick="printDoc('${o.id}','${type}')">印刷する</button>
      <a class="btn" href="#/a/order/${o.id}">案件に戻る</a>
    </div>
    <div class="doc-sheet" id="doc">
      <h1 contenteditable>${esc(title)}</h1>
      <div class="doc-head">
        <div class="to" id="doc-to" contenteditable>${esc(initSupplier?.name||"仕入先名")} 御中</div>
        <div class="right" contenteditable>
          発信日: ${new Date().toLocaleDateString("ja-JP")}<br>
          受付番号: ${esc(o.orderNo)}<br>
          ㈱〇〇部品（自社名）<br>
          TEL: ${esc(initSupplier?.tel||"")}　FAX: ${esc(initSupplier?.fax||"")}
        </div>
      </div>
      <p contenteditable>${type==="order"
        ? "下記のとおり発注いたします。納期のご回答をお願いいたします。"
        : "下記部品について、在庫の有無と価格・納期のご回答をお願いいたします。"}</p>
      <table>
        <tr><th>車名</th><td contenteditable>${esc(v.model)}</td><th>型式</th><td contenteditable>${esc(v.katashiki)}</td></tr>
        <tr><th>車台番号</th><td contenteditable>${esc(v.vin)}</td><th>類別/型式指定</th><td contenteditable>${esc(v.ruibetsu||"")}</td></tr>
      </table>
      <table>
        <tr><th>No</th><th>部品名称</th><th>部品番号</th><th>数量</th><th>備考</th></tr>
        ${lines.map((l,i)=>`<tr>
          <td class="center">${i+1}</td>
          <td contenteditable>${esc(l.name)}</td>
          <td contenteditable>${esc(l.partNo)}</td>
          <td class="center" contenteditable>${l.qty}</td>
          <td contenteditable></td></tr>`).join("")}
        ${Array.from({length:Math.max(0,8-lines.length)},(_,i)=>`<tr>
          <td class="center">${lines.length+i+1}</td>
          <td contenteditable></td><td contenteditable></td><td contenteditable></td><td contenteditable></td></tr>`).join("")}
      </table>
      <p contenteditable>連絡事項: ${esc(o.note||"")}</p>
    </div>`);
}
function onDocSupplierCode(code) {
  const s = DB.supplierByCode(code);
  const nameEl = document.getElementById("doc-sup-name");
  const toEl   = document.getElementById("doc-to");
  if (nameEl) nameEl.value = s ? s.name : (code ? "（該当なし）" : "");
  if (toEl && s) toEl.textContent = s.name + " 御中";
}
function printDoc(id, type) {
  const supCode = document.getElementById("doc-sup-code")?.value;
  const s = DB.supplierByCode(supCode);
  if (s) DB.updateOrder(id, o => { o.supplierId = s.id; });
  window.print();
  if (type==="order" && confirm("印刷しました。この案件を「仕入先発注済」にしますか？")) {
    DB.setStatus(id, "ordered", Session.user.name);
    location.hash = "#/a/order/" + id;
  }
}

/* =========================================================
 * 自社：得意先・アカウント管理
 * ========================================================= */
function viewCustomers() {
  const u = Session.user;
  app.innerHTML = shell(adminNav(u), "#/a/customers", `
    <h1 class="page-title">得意先・アカウント管理</h1>

    <h2 class="sec-title">得意先一覧</h2>
    <table class="tbl mb"><thead><tr><th>コード</th><th>得意先名</th><th>TEL</th><th>FAX</th><th>ログインID</th></tr></thead><tbody>
      ${DB.customers.map(c => `<tr>
        <td><strong>${esc(c.code||"")}</strong></td><td>${esc(c.name)}</td>
        <td>${esc(c.tel)}</td><td>${esc(c.fax)}</td>
        <td>${DB.users.filter(u=>u.customerId===c.id).map(u=>esc(u.loginId)).join("、")||"<span class='muted'>未発行</span>"}</td>
      </tr>`).join("")}
    </tbody></table>

    <h2 class="sec-title">得意先の追加</h2>
    <div class="panel"><div class="frow">
      <div style="min-width:80px;max-width:100px"><label class="fl">コード</label><input type="text" id="nc-code" placeholder="N110"></div>
      <div class="w2"><label class="fl">得意先名</label><input type="text" id="nc-name"></div>
      <div><label class="fl">TEL</label><input type="text" id="nc-tel"></div>
      <div><label class="fl">FAX</label><input type="text" id="nc-fax"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="addCustomerUI()">追加</button></div>
    </div></div>

    <h2 class="sec-title">アカウントの発行</h2>
    <div class="panel"><div class="frow">
      <div><label class="fl">得意先</label><select id="na-cust">${DB.customers.map(c=>`<option value="${c.id}">${esc(c.code)} ${esc(c.name)}</option>`).join("")}</select></div>
      <div><label class="fl">担当者名</label><input type="text" id="na-name"></div>
      <div><label class="fl">ログインID</label><input type="text" id="na-id"></div>
      <div><label class="fl">パスワード</label><input type="text" id="na-pw"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="addAccountUI()">発行</button></div>
    </div></div>

    <h2 class="sec-title">仕入先マスタ</h2>
    <table class="tbl mb"><thead><tr><th>コード</th><th>仕入先名</th><th>TEL</th><th>FAX</th></tr></thead><tbody>
      ${DB.suppliers.map(s=>`<tr><td><strong>${esc(s.code)}</strong></td><td>${esc(s.name)}</td><td>${esc(s.tel||"")}</td><td>${esc(s.fax||"")}</td></tr>`).join("")}
    </tbody></table>
    <div class="panel"><div class="frow">
      <div style="min-width:80px;max-width:100px"><label class="fl">コード</label><input type="text" id="ns-code" placeholder="9315"></div>
      <div class="w2"><label class="fl">仕入先名</label><input type="text" id="ns-name"></div>
      <div><label class="fl">TEL</label><input type="text" id="ns-tel"></div>
      <div><label class="fl">FAX</label><input type="text" id="ns-fax"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="addSupplierUI()">追加</button></div>
    </div></div>`);
  wrapTables();
}
function addCustomerUI() {
  const name = $("#nc-name").value.trim(), code = $("#nc-code").value.trim().toUpperCase();
  if (!name) { alert("得意先名を入力してください。"); return; }
  DB.addCustomer({ code, name, tel:$("#nc-tel").value.trim(), fax:$("#nc-fax").value.trim() });
  viewCustomers();
}
function addAccountUI() {
  const loginId = $("#na-id").value.trim(), pw = $("#na-pw").value.trim();
  if (!loginId||!pw) { alert("ログインIDとパスワードを入力してください。"); return; }
  if (DB.users.some(u => u.loginId===loginId)) { alert("このログインIDは既に使われています。"); return; }
  DB.addUser({ loginId, password:pw, name:$("#na-name").value.trim()||loginId, role:"customer", group:null, customerId:$("#na-cust").value });
  alert("アカウントを発行しました。");
  viewCustomers();
}
function addSupplierUI() {
  const name = $("#ns-name").value.trim(), code = $("#ns-code").value.trim();
  if (!name) { alert("仕入先名を入力してください。"); return; }
  DB.addSupplier({ code, name, tel:$("#ns-tel").value.trim(), fax:$("#ns-fax").value.trim() });
  viewCustomers();
}

/* =========================================================
 * 自社：スタッフ管理
 * ========================================================= */
function viewStaff() {
  const u = Session.user;
  const staffList = DB.users.filter(x => ["admin","staff"].includes(x.role));
  app.innerHTML = shell(adminNav(u), "#/a/staff", `
    <h1 class="page-title">スタッフ管理</h1>
    <table class="tbl mb"><thead><tr><th>名前</th><th>グループ</th><th>ログインID</th><th>権限</th></tr></thead><tbody>
      ${staffList.map(s=>`<tr>
        <td>${esc(s.name)}</td>
        <td><span class="staff-group-badge">${esc(s.group||"－")}</span></td>
        <td>${esc(s.loginId)}</td>
        <td>${s.role==="admin"?"管理者":"スタッフ"}</td>
      </tr>`).join("")}
    </tbody></table>

    <h2 class="sec-title">スタッフアカウントの発行</h2>
    <div class="panel"><div class="frow">
      <div><label class="fl">名前</label><input type="text" id="ns-name"></div>
      <div><label class="fl">グループ</label>
        <select id="ns-group">${STAFF_GROUPS.map(g=>`<option>${g}</option>`).join("")}</select>
      </div>
      <div><label class="fl">ログインID</label><input type="text" id="ns-login"></div>
      <div><label class="fl">パスワード</label><input type="text" id="ns-pw"></div>
      <div style="align-self:flex-end"><button class="btn btn-primary" onclick="addStaffUI()">発行</button></div>
    </div></div>`);
  wrapTables();
}
function addStaffUI() {
  const loginId = $("#ns-login").value.trim(), pw = $("#ns-pw").value.trim();
  const name = $("#ns-name").value.trim();
  if (!loginId||!pw||!name) { alert("全項目を入力してください。"); return; }
  if (DB.users.some(u => u.loginId===loginId)) { alert("このログインIDは既に使われています。"); return; }
  DB.addUser({ loginId, password:pw, name, role:"staff", group:$("#ns-group").value, customerId:null });
  alert("スタッフアカウントを発行しました。");
  viewStaff();
}

/* =========================================================
 * 自社：分析
 * ========================================================= */
function viewAnalytics() {
  const u = Session.user;
  const orders = DB.orders;

  /* 受注 = order_request 以降へ進んだ案件 */
  const ORDERED_STATUSES = new Set(["order_request","ordered","shipped","done"]);
  const isOrdered  = o => ORDERED_STATUSES.has(o.status);
  const isSystem   = o => o.channel === "system";

  /* 月別 */
  const months = {};
  orders.forEach(o => {
    const m = o.createdAt.slice(0,7);
    if (!months[m]) months[m] = { inquiry:0, order:0, sys:0 };
    months[m].inquiry++;
    if (isOrdered(o))  months[m].order++;
    if (isSystem(o))   months[m].sys++;
  });
  const monthKeys = Object.keys(months).sort();

  /* 得意先別 */
  const byCustomer = {};
  orders.forEach(o => {
    const k = DB.customer(o.customerId)?.name || o.customerId;
    if (!byCustomer[k]) byCustomer[k] = { inquiry:0, order:0, sys:0 };
    byCustomer[k].inquiry++;
    if (isOrdered(o)) byCustomer[k].order++;
    if (isSystem(o))  byCustomer[k].sys++;
  });
  const custKeys = Object.keys(byCustomer).sort((a,b) => byCustomer[b].inquiry - byCustomer[a].inquiry);

  /* システム利用率 */
  const sysRate = arr => arr.length ? Math.round(arr.filter(isSystem).length/arr.length*100)+"%" : "－";
  const totalSysRate = sysRate(orders);

  const bar = (v, max) => `<div class="bar" style="width:${Math.round(v/Math.max(1,max)*300)}px;height:14px;background:var(--accent);min-width:2px;display:inline-block"></div>`;
  const maxInq = Math.max(1,...Object.values(byCustomer).map(x=>x.inquiry));

  app.innerHTML = shell(adminNav(u), "#/a/analytics", `
    <h1 class="page-title">分析</h1>
    <div class="cards">
      <div class="card"><div class="num">${orders.length}</div><div class="lbl">累計問い合わせ件数</div></div>
      <div class="card"><div class="num">${orders.filter(isOrdered).length}</div><div class="lbl">累計受注件数</div></div>
      <div class="card"><div class="num">${totalSysRate}</div><div class="lbl">システム利用率（全体）</div></div>
      <div class="card"><div class="num">${orders.filter(o=>o.createdAt.slice(0,7)===today().slice(0,7)).length}</div><div class="lbl">今月の問い合わせ</div></div>
    </div>

    <h2 class="sec-title">月別 受注・問い合わせ件数 / システム利用率</h2>
    <div class="panel">
      <table class="tbl"><thead><tr><th>月</th><th>問い合わせ</th><th>受注</th><th>システム利用率</th></tr></thead><tbody>
        ${monthKeys.map(m=>{const d=months[m]; return `<tr>
          <td>${m}</td>
          <td>${d.inquiry}</td>
          <td>${d.order}</td>
          <td>${d.inquiry?Math.round(d.sys/d.inquiry*100)+"%" : "－"}</td>
        </tr>`;}).join("")||`<tr><td colspan="4" class="center muted">データなし</td></tr>`}
      </tbody></table>
    </div>

    <h2 class="sec-title">得意先別 受注・問い合わせ件数 / システム利用率</h2>
    <div class="panel">
      <table class="tbl"><thead><tr><th>得意先</th><th>問い合わせ</th><th>受注</th><th>システム利用率</th><th></th></tr></thead><tbody>
        ${custKeys.map(k=>{const d=byCustomer[k]; return `<tr>
          <td>${esc(k)}</td>
          <td>${d.inquiry}</td>
          <td>${d.order}</td>
          <td>${d.inquiry?Math.round(d.sys/d.inquiry*100)+"%" : "－"}</td>
          <td>${bar(d.inquiry,maxInq)}</td>
        </tr>`;}).join("")||`<tr><td colspan="5" class="center muted">データなし</td></tr>`}
      </tbody></table>
    </div>`);
  wrapTables();
}

/* =========================================================
 * ルーター
 * ========================================================= */
function route() {
  const u = Session.user;
  const h = location.hash || "#/login";
  if (!u && h !== "#/login") { location.hash = "#/login"; return; }

  const path = h.split("?")[0];
  const m = re => path.match(re);
  let r;

  if (path === "#/login") { viewLogin(); return; }

  if (u.role === "customer") {
    if ((r = m(/^#\/c\/order\/(.+)$/))) { viewCustOrder(r[1]); return; }
    if (path === "#/c/new")  { viewCustNew();  return; }
    viewCustHome(); return;
  }

  /* admin / staff */
  if ((r = m(/^#\/a\/order\/(.+)$/)))  { viewAdminOrder(r[1]); return; }
  if ((r = m(/^#\/a\/doc\/(.+)$/)))    { viewDoc(r[1]);        return; }
  if (path === "#/a/orders")    { viewOrders();    return; }
  if (path === "#/a/manual")    { viewManual();    return; }
  if (path === "#/a/customers") { viewCustomers(); return; }
  if (path === "#/a/analytics") { viewAnalytics(); return; }
  if (path === "#/a/staff")     { viewStaff();     return; }
  viewDashboard();
}

window.addEventListener("hashchange", route);
DB.load();
route();
