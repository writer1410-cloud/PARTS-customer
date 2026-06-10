/* =========================================================
 * データ層（デモ: localStorage）
 * 将来 Supabase 等のバックエンドに差し替えられるよう、
 * すべて DB オブジェクト経由でアクセスする。
 * ========================================================= */

const STATUS = {
  quote_request: "見積依頼",
  quoted:        "見積回答済",
  order_request: "発注依頼（未発注）",
  ordered:       "仕入先発注済",
  shipped:       "発送済",
  done:          "完了",
};
const STATUS_ORDER = ["quote_request", "quoted", "order_request", "ordered", "shipped", "done"];

const CHANNEL = { system: "システム", tel: "電話受付", fax: "FAX受付" };

/* 消耗部品カテゴリ（1列目）→ 部品（2列目） */
const CONSUMABLE_CATEGORIES = {
  "エレメント類": ["エアエレメント", "オイルエレメント", "エアコンフィルター", "燃料フィルター"],
  "ブーツ類": ["左ロアアームブーツ", "右ロアアームブーツ", "左タイロッドエンドブーツ", "右タイロッドエンドブーツ", "左ドライブシャフトブーツ（アウター）", "右ドライブシャフトブーツ（アウター）", "左ドライブシャフトブーツ（インナー）", "右ドライブシャフトブーツ（インナー）"],
  "ブレーキ類": ["フロントブレーキパッド", "リアブレーキパッド", "リアブレーキシュー", "フロントブレーキローター", "リアブレーキローター", "ブレーキフルード"],
  "ワイパー類": ["フロントワイパーブレード（運転席）", "フロントワイパーブレード（助手席）", "リアワイパーブレード", "ワイパーゴム（運転席）", "ワイパーゴム（助手席）", "ワイパーゴム（リア）"],
  "ベルト類": ["ファンベルト（Vベルト）", "エアコンベルト", "パワステベルト", "タイミングベルト"],
  "点火系": ["スパークプラグ", "イグニッションコイル", "グロープラグ"],
  "バッテリー": ["バッテリー（標準）", "バッテリー（アイドリングストップ車用）", "バッテリー（ハイブリッド補機用）"],
  "油脂・ケミカル": ["エンジンオイル", "ATF／CVTF", "デフオイル", "クーラント（LLC）", "パワステフルード", "ウォッシャー液"],
  "灯火類": ["ヘッドランプバルブ", "フォグランプバルブ", "ウインカーバルブ", "テール／ストップバルブ"],
};

const DEFAULT_SUPPLIERS = ["兵庫部品", "神姫産業", "マツダパーツ近畿", "明治産業", "エンパイヤ自動車"];

const DB = {
  KEY: "parts_customer_db_v1",
  cache: null,

  load() {
    if (this.cache) return this.cache;
    const raw = localStorage.getItem(this.KEY);
    this.cache = raw ? JSON.parse(raw) : this.seed();
    return this.cache;
  },
  save() { localStorage.setItem(this.KEY, JSON.stringify(this.cache)); },
  reset() { localStorage.removeItem(this.KEY); this.cache = null; this.load(); },

  /* ---------- 参照系 ---------- */
  get users() { return this.load().users; },
  get customers() { return this.load().customers; },
  get orders() { return this.load().orders; },
  get suppliers() { return this.load().suppliers; },
  customer(id) { return this.customers.find(c => c.id === id); },
  order(id) { return this.orders.find(o => o.id === id); },

  /* ---------- 更新系 ---------- */
  nextOrderNo() {
    const d = this.load();
    d.seq = (d.seq || 1000) + 1;
    this.save();
    return "J-" + d.seq;
  },
  addOrder(o) {
    o.id = "o" + Date.now() + Math.floor(Math.random() * 1000);
    o.orderNo = this.nextOrderNo();
    o.createdAt = o.createdAt || new Date().toISOString();
    o.history = [{ status: o.status, at: o.createdAt, by: o.createdBy || "" }];
    this.load().orders.unshift(o);
    this.save();
    return o;
  },
  updateOrder(id, fn) {
    const o = this.order(id);
    if (!o) return null;
    fn(o);
    this.save();
    return o;
  },
  setStatus(id, status, by) {
    return this.updateOrder(id, o => {
      o.status = status;
      o.history.push({ status, at: new Date().toISOString(), by: by || "" });
    });
  },
  addCustomer(c) {
    c.id = "c" + Date.now();
    this.load().customers.push(c);
    this.save();
    return c;
  },
  addUser(u) {
    u.id = "u" + Date.now();
    this.load().users.push(u);
    this.save();
    return u;
  },
  addSupplier(name) {
    if (name && !this.suppliers.includes(name)) { this.suppliers.push(name); this.save(); }
  },

  /* ---------- デモ用シードデータ ---------- */
  seed() {
    const now = Date.now(), day = 86400000;
    const iso = d => new Date(d).toISOString();
    const customers = [
      { id: "c1", name: "山本モータース", tel: "079-XXX-1111", fax: "079-XXX-1112" },
      { id: "c2", name: "オートサービス姫路", tel: "079-XXX-2222", fax: "079-XXX-2223" },
      { id: "c3", name: "加古川自動車整備", tel: "079-XXX-3333", fax: "079-XXX-3334" },
    ];
    const users = [
      { id: "u1", loginId: "admin", password: "admin", name: "自社管理者", role: "admin" },
      { id: "u2", loginId: "yamamoto", password: "1234", name: "山本様", role: "customer", customerId: "c1" },
      { id: "u3", loginId: "himeji", password: "1234", name: "姫路様", role: "customer", customerId: "c2" },
      { id: "u4", loginId: "kakogawa", password: "1234", name: "加古川様", role: "customer", customerId: "c3" },
    ];
    const mk = (n, ov) => Object.assign({
      id: "seed" + n, orderNo: "J-" + (1000 + n), channel: "system",
      customerId: "c1", status: "quote_request",
      vehicle: { regNo: "", model: "", katashiki: "", vin: "", year: "", engine: "" },
      parts: [], consumables: [], photos: [], illustrations: [],
      quote: { lines: [], note: "" }, supplier: "", dueDate: "", note: "",
      createdAt: iso(now - n * day),
      history: [],
    }, ov);
    const orders = [
      mk(1, { customerId: "c1", status: "order_request",
        vehicle: { regNo: "姫路 500 あ 12-34", model: "デミオ", katashiki: "DBA-DJ3FS", vin: "DJ3FS-100001", year: "2016", engine: "P3-VPS" },
        parts: [{ name: "フロントバンパー", partNo: "D09H-50-031", qty: 1, note: "色: 41V" }],
        consumables: [{ category: "エレメント類", item: "オイルエレメント", qty: 1 }],
        createdAt: iso(now - 3 * day),
        history: [{ status: "quote_request", at: iso(now - 3 * day) }, { status: "quoted", at: iso(now - 2 * day) }, { status: "order_request", at: iso(now - 2 * day) }] }),
      mk(2, { customerId: "c2", status: "ordered", supplier: "兵庫部品",
        dueDate: new Date(now - 2 * day).toISOString().slice(0, 10),
        vehicle: { regNo: "姫路 300 さ 56-78", model: "CX-5", katashiki: "3DA-KF2P", vin: "KF2P-200002", year: "2020", engine: "SH-VPTS" },
        parts: [{ name: "ドアミラー（右）", partNo: "KB8F-69-12ZC", qty: 1, note: "" }],
        createdAt: iso(now - 6 * day),
        history: [{ status: "order_request", at: iso(now - 6 * day) }, { status: "ordered", at: iso(now - 5 * day) }] }),
      mk(3, { customerId: "c3", status: "quote_request", channel: "tel",
        vehicle: { regNo: "神戸 500 か 11-22", model: "アクセラ", katashiki: "DBA-BM5FS", vin: "BM5FS-300003", year: "2017", engine: "P5-VPS" },
        consumables: [{ category: "ブーツ類", item: "左ロアアームブーツ", qty: 1 }, { category: "ブーツ類", item: "右ロアアームブーツ", qty: 1 }],
        createdAt: iso(now - 1 * day),
        history: [{ status: "quote_request", at: iso(now - 1 * day) }] }),
      mk(4, { customerId: "c1", status: "shipped", supplier: "神姫産業",
        dueDate: new Date(now - 1 * day).toISOString().slice(0, 10),
        vehicle: { regNo: "姫路 400 た 33-44", model: "ロードスター", katashiki: "5BA-ND5RC", vin: "ND5RC-400004", year: "2021", engine: "P5-VP" },
        parts: [{ name: "ソフトトップ", partNo: "N243-R1-210", qty: 1, note: "" }],
        createdAt: iso(now - 10 * day),
        history: [{ status: "order_request", at: iso(now - 10 * day) }, { status: "ordered", at: iso(now - 9 * day) }, { status: "shipped", at: iso(now - 1 * day) }] }),
      mk(5, { customerId: "c2", status: "order_request", channel: "fax",
        vehicle: { regNo: "姫路 500 な 55-66", model: "フレア", katashiki: "5AA-MJ95S", vin: "MJ95S-500005", year: "2022", engine: "R06D" },
        consumables: [{ category: "エレメント類", item: "エアエレメント", qty: 1 }, { category: "ワイパー類", item: "ワイパーゴム（運転席）", qty: 1 }],
        createdAt: iso(now - 0.5 * day),
        history: [{ status: "order_request", at: iso(now - 0.5 * day) }] }),
    ];
    this.cache = { users, customers, orders, suppliers: [...DEFAULT_SUPPLIERS], seq: 1005 };
    this.save();
    return this.cache;
  },
};
