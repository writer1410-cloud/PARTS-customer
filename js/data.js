/* =========================================================
 * PartsLink  データ層（デモ: localStorage）
 * ========================================================= */

const STATUS = {
  quote_request:  "見積依頼",
  quoted:         "見積回答済",
  order_request:  "発注依頼（未発注）",
  ordered:        "仕入先発注済",
  shipped:        "発送済",
  done:           "完了",
};
const STATUS_ORDER = ["quote_request","quoted","order_request","ordered","shipped","done"];

const CHANNEL = { system: "システム", tel: "電話受付", fax: "FAX受付" };

const STAFF_GROUPS = ["営業", "フロント", "管理"];

/* 消耗部品カテゴリ */
const CONSUMABLE_CATEGORIES = {
  "エレメント類": ["エアエレメント","オイルエレメント","エアコンフィルター","燃料フィルター"],
  "ブーツ類": ["左ロアアームブーツ","右ロアアームブーツ","左タイロッドエンドブーツ","右タイロッドエンドブーツ","左ドライブシャフトブーツ（アウター）","右ドライブシャフトブーツ（アウター）","左ドライブシャフトブーツ（インナー）","右ドライブシャフトブーツ（インナー）"],
  "ブレーキ類": ["フロントブレーキパッド","リアブレーキパッド","リアブレーキシュー","フロントブレーキローター","リアブレーキローター","ブレーキフルード"],
  "ワイパー類": ["フロントワイパーブレード（運転席）","フロントワイパーブレード（助手席）","リアワイパーブレード","ワイパーゴム（運転席）","ワイパーゴム（助手席）","ワイパーゴム（リア）"],
  "ベルト類": ["ファンベルト（Vベルト）","エアコンベルト","パワステベルト","タイミングベルト"],
  "点火系": ["スパークプラグ","イグニッションコイル","グロープラグ"],
  "バッテリー": ["バッテリー（標準）","バッテリー（アイドリングストップ車用）","バッテリー（ハイブリッド補機用）"],
  "油脂・ケミカル": ["エンジンオイル","ATF／CVTF","デフオイル","クーラント（LLC）","パワステフルード","ウォッシャー液"],
  "灯火類": ["ヘッドランプバルブ","フォグランプバルブ","ウインカーバルブ","テール／ストップバルブ"],
};

const DB = {
  KEY: "partslink_db_v2",
  cache: null,

  load() { if (this.cache) return this.cache; const r = localStorage.getItem(this.KEY); this.cache = r ? JSON.parse(r) : this.seed(); return this.cache; },
  save() { localStorage.setItem(this.KEY, JSON.stringify(this.cache)); },
  reset() { localStorage.removeItem(this.KEY); this.cache = null; this.load(); },

  get users()     { return this.load().users; },
  get customers() { return this.load().customers; },
  get orders()    { return this.load().orders; },
  get suppliers() { return this.load().suppliers; },

  customer(id)    { return this.customers.find(c => c.id === id); },
  customerByCode(code) { return this.customers.find(c => c.code === code?.trim().toUpperCase()); },
  order(id)       { return this.orders.find(o => o.id === id); },
  supplier(id)    { return this.suppliers.find(s => s.id === id); },
  supplierByCode(code) { return this.suppliers.find(s => s.code === code?.trim()); },
  user(id)        { return this.users.find(u => u.id === id); },

  nextOrderNo() {
    const d = this.load(); d.seq = (d.seq || 1000) + 1; this.save();
    return "J-" + d.seq;
  },
  addOrder(o) {
    o.id = "o" + Date.now() + Math.floor(Math.random() * 1000);
    o.orderNo = this.nextOrderNo();
    o.createdAt = o.createdAt || new Date().toISOString();
    o.history = [{ status: o.status, at: o.createdAt, by: o.createdBy || "" }];
    o.reQuoteCount = 0;
    o.assignee = o.assignee || null;
    o.taskDueDate = o.taskDueDate || "";
    this.load().orders.unshift(o);
    this.save(); return o;
  },
  updateOrder(id, fn) { const o = this.order(id); if (!o) return null; fn(o); this.save(); return o; },
  setStatus(id, status, by, note) {
    return this.updateOrder(id, o => {
      o.status = status;
      o.history.push({ status, at: new Date().toISOString(), by: by || "", note: note || "" });
    });
  },
  addCustomer(c) { c.id = "c" + Date.now(); this.load().customers.push(c); this.save(); return c; },
  addUser(u) { u.id = "u" + Date.now(); this.load().users.push(u); this.save(); return u; },
  addSupplier(s) {
    if (typeof s === "string") s = { name: s, code: "", tel: "", fax: "" };
    s.id = "s" + Date.now();
    this.load().suppliers.push(s); this.save(); return s;
  },

  seed() {
    const now = Date.now(), day = 86400000;
    const iso = d => new Date(d).toISOString();

    const customers = [
      { id: "c1", code: "N110", name: "㈱リバティ ドリーム長田店",      tel: "078-611-1111", fax: "078-611-1112" },
      { id: "c2", code: "J201", name: "㈱出光リテール販売神戸SS",        tel: "078-622-2222", fax: "078-622-2223" },
      { id: "c3", code: "K305", name: "加古川自動車整備㈱",              tel: "079-433-3333", fax: "079-433-3334" },
    ];

    const suppliers = [
      { id: "s1", code: "9311", name: "株式会社兵庫部品",  tel: "078-351-1001", fax: "078-351-1002" },
      { id: "s2", code: "9312", name: "神姫産業株式会社",  tel: "078-351-2001", fax: "078-351-2002" },
      { id: "s3", code: "9313", name: "マツダパーツ近畿",  tel: "06-6311-3001",  fax: "06-6311-3002" },
      { id: "s4", code: "9314", name: "明治産業株式会社",  tel: "078-351-4001", fax: "078-351-4002" },
    ];

    const users = [
      { id: "u1", loginId: "admin",    password: "admin", name: "管理者",         role: "admin",    group: "管理",   customerId: null },
      { id: "u5", loginId: "staff1",   password: "1234",  name: "田中 健一",      role: "staff",    group: "営業",   customerId: null },
      { id: "u6", loginId: "staff2",   password: "1234",  name: "山田 奈緒",      role: "staff",    group: "フロント", customerId: null },
      { id: "u7", loginId: "staff3",   password: "1234",  name: "鈴木 浩二",      role: "staff",    group: "管理",   customerId: null },
      { id: "u2", loginId: "n110",     password: "1234",  name: "山本 浩二",      role: "customer", group: null,     customerId: "c1" },
      { id: "u3", loginId: "j201",     password: "1234",  name: "橋本 恵子",      role: "customer", group: null,     customerId: "c2" },
      { id: "u4", loginId: "k305",     password: "1234",  name: "中村 大輔",      role: "customer", group: null,     customerId: "c3" },
    ];

    const mkOrder = (n, ov) => Object.assign({
      id: "seed" + n, orderNo: "J-" + (1000 + n), channel: "system",
      customerId: "c1", status: "quote_request",
      vehicle: { regNo: "", model: "", katashiki: "", vin: "", ruibetsu: "", katashikiShitei: "" },
      scheduledDate: "", tantou: "",
      parts: [], consumables: [], photos: [], illustrations: [],
      quote: { lines: [], note: "", deliveryAnswer: "" },
      supplierId: "", dueDate: "", note: "",
      assignee: null, taskDueDate: "", reQuoteCount: 0,
      createdAt: iso(now - n * day), createdBy: "田中 健一",
      history: [],
    }, ov);

    const orders = [
      mkOrder(1, {
        customerId: "c1", status: "order_request", channel: "system",
        vehicle: { regNo: "姫路 500 あ 12-34", model: "デミオ", katashiki: "DBA-DJ3FS", vin: "DJ3FS-100001", ruibetsu: "3042", katashikiShitei: "6102" },
        scheduledDate: new Date(now + 3 * day).toISOString().slice(0,10), tantou: "山本",
        parts: [{ name: "フロントバンパー", partNo: "D09H-50-031", qty: 1, note: "色: 41V" }],
        consumables: [{ category: "エレメント類", item: "オイルエレメント", qty: 1 }],
        quote: { lines: [
          { name: "フロントバンパー", partNo: "D09H-50-031", qty: 1, listPrice: 38500, unitPrice: 30800, ordered: false },
          { name: "オイルエレメント", partNo: "LFY1-14-302", qty: 1, listPrice: 1320, unitPrice: 990, ordered: false },
        ], note: "納期3〜5日", deliveryAnswer: "3営業日" },
        supplierId: "s1",
        assignee: { type: "person", id: "u5" }, taskDueDate: new Date(now + 2 * day).toISOString().slice(0,10),
        createdAt: iso(now - 3 * day),
        history: [{ status: "quote_request", at: iso(now - 3 * day), by: "山本 浩二" }, { status: "quoted", at: iso(now - 2 * day), by: "田中 健一" }, { status: "order_request", at: iso(now - 1.5 * day), by: "山本 浩二" }],
      }),
      mkOrder(2, {
        customerId: "c2", status: "ordered", channel: "system",
        dueDate: new Date(now - 2 * day).toISOString().slice(0,10),
        vehicle: { regNo: "姫路 300 さ 56-78", model: "CX-5", katashiki: "3DA-KF2P", vin: "KF2P-200002", ruibetsu: "5012", katashikiShitei: "7203" },
        tantou: "橋本",
        parts: [{ name: "ドアミラー（右）", partNo: "KB8F-69-12ZC", qty: 1, note: "" }],
        quote: { lines: [{ name: "ドアミラー（右）", partNo: "KB8F-69-12ZC", qty: 1, listPrice: 62700, unitPrice: 50160, ordered: true }], note: "", deliveryAnswer: "5営業日" },
        supplierId: "s1",
        assignee: { type: "group", id: "フロント" }, taskDueDate: new Date(now - 1 * day).toISOString().slice(0,10),
        createdAt: iso(now - 6 * day),
        history: [{ status: "order_request", at: iso(now - 6 * day), by: "橋本 恵子" }, { status: "ordered", at: iso(now - 5 * day), by: "山田 奈緒" }],
      }),
      mkOrder(3, {
        customerId: "c3", status: "quote_request", channel: "tel",
        vehicle: { regNo: "神戸 500 か 11-22", model: "アクセラ", katashiki: "DBA-BM5FS", vin: "BM5FS-300003", ruibetsu: "3021", katashikiShitei: "5301" },
        scheduledDate: new Date(now + 7 * day).toISOString().slice(0,10), tantou: "中村",
        consumables: [{ category: "ブーツ類", item: "左ロアアームブーツ", qty: 1 }, { category: "ブーツ類", item: "右ロアアームブーツ", qty: 1 }],
        assignee: { type: "group", id: "営業" }, taskDueDate: new Date(now + 1 * day).toISOString().slice(0,10),
        createdAt: iso(now - 1 * day),
        history: [{ status: "quote_request", at: iso(now - 1 * day), by: "中村 大輔" }],
      }),
      mkOrder(4, {
        customerId: "c1", status: "shipped", channel: "system",
        dueDate: new Date(now - 1 * day).toISOString().slice(0,10),
        vehicle: { regNo: "姫路 400 た 33-44", model: "ロードスター", katashiki: "5BA-ND5RC", vin: "ND5RC-400004", ruibetsu: "2011", katashikiShitei: "4201" },
        parts: [{ name: "ソフトトップ", partNo: "N243-R1-210", qty: 1, note: "" }],
        quote: { lines: [{ name: "ソフトトップ", partNo: "N243-R1-210", qty: 1, listPrice: 198000, unitPrice: 158400, ordered: true }], note: "", deliveryAnswer: "7営業日" },
        supplierId: "s2",
        createdAt: iso(now - 10 * day),
        history: [{ status: "order_request", at: iso(now - 10 * day), by: "山本 浩二" }, { status: "ordered", at: iso(now - 9 * day), by: "田中 健一" }, { status: "shipped", at: iso(now - 1 * day), by: "田中 健一" }],
      }),
      mkOrder(5, {
        customerId: "c2", status: "order_request", channel: "fax",
        vehicle: { regNo: "姫路 500 な 55-66", model: "フレア", katashiki: "5AA-MJ95S", vin: "MJ95S-500005", ruibetsu: "1023", katashikiShitei: "3102" },
        tantou: "橋本",
        consumables: [{ category: "エレメント類", item: "エアエレメント", qty: 1 }, { category: "ワイパー類", item: "ワイパーゴム（運転席）", qty: 1 }],
        assignee: { type: "person", id: "u6" }, taskDueDate: new Date(now + 0.5 * day).toISOString().slice(0,10),
        createdAt: iso(now - 0.5 * day),
        history: [{ status: "order_request", at: iso(now - 0.5 * day), by: "FAX受付" }],
      }),
    ];

    this.cache = { users, customers, orders, suppliers, seq: 1005 };
    this.save();
    return this.cache;
  },
};
