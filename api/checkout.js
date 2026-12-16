// Square「決済リンク」を作る（Vercel Serverless Function）
// 必要な環境変数（Vercel > Settings > Environment Variables）:
//   SQUARE_ACCESS_TOKEN … Squareのアクセストークン（未設定の間は 501 を返し、サイトはメール相談に切り替わる）
//   SQUARE_LOCATION_ID  … 売上を入れる店舗のID
//   SQUARE_ENV          … "sandbox"（テスト）または "production"（本番、省略時はsandbox）
//   SITE_URL            … 例 https://charmix-site.vercel.app（省略時はリクエストのホスト名）
// 注文の保存・メール通知は api/_order.js。
// 金額は必ずこのサーバー側で計算する（ブラウザから届いた金額は使わない）。
// ※ buffet/config.js の価格を変えたら、ここも同じ値に直す。

const BASES = {
  "bracelet":    { name: "ブレスレット", price: 1100, capacity: 8 },
  "carabiner-s": { name: "キーチェーン カラビナ（小）", price: 1100, capacity: 8 },
  "carabiner-l": { name: "キーチェーン カラビナ（大）", price: 1100, capacity: 8 },
};
const CHARM_PRICE = 1100;
const SHIPPING = 600;   // 送料：全国一律・1回の注文につき（buffet/config.js の shipping と同じ値に）

const { newOrderRef, decodeImage, saveOrder, sendMail, orderHtml } = require("./_order");
const stock = require("./_stock");

const toE164 = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.startsWith("0") ? "+81" + d.slice(1) : d.startsWith("81") ? "+" + d : "+" + d; };
const zenToHan = (t) => String(t || "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248));

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = process.env.SQUARE_ACCESS_TOKEN, location = process.env.SQUARE_LOCATION_ID;
  if (!token || !location) return res.status(501).json({ error: "payment_not_configured" });
  const host = process.env.SQUARE_ENV === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com";

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  // お客さん情報（必須）
  const cu = body.customer || {};
  const customer = { name: String(cu.name || "").trim().slice(0, 80), zip: zenToHan(cu.zip).trim(), addr: String(cu.addr || "").trim().slice(0, 200), email: String(cu.email || "").trim().slice(0, 120), tel: zenToHan(cu.tel).trim().slice(0, 30) };
  if (!customer.name || !/^\d{3}-?\d{4}$/.test(customer.zip) || customer.addr.length < 6 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email) || customer.tel.replace(/\D/g, "").length < 10) {
    return res.status(400).json({ error: "invalid_customer" });
  }
  // 複数セット（カート）に対応。1セット＝ベース1つ＋チャーム。ベースにつけられるのは capacity 個まで、トレイ（チャーム単体）も capacity 個まで。
  const sets = Array.isArray(body.sets) ? body.sets : [body];
  if (sets.length < 1 || sets.length > 10) return res.status(400).json({ error: "invalid_order" });
  const origin = process.env.SITE_URL || `https://${req.headers.host}`;
  const ref = newOrderRef();
  const items = [], metadata = { order_ref: ref }, recSets = [], images = [];
  let total = 0;
  for (let si = 0; si < sets.length; si++) {
    const set = sets[si] || {};
    const base = BASES[set.base];
    const charms = Array.isArray(set.charms) ? set.charms : [];
    if (!base || charms.length < 1 || charms.length > base.capacity * 2) return res.status(400).json({ error: "invalid_order" });
    const onChain = charms.filter((c) => c && Number.isInteger(c.slot)).length;
    if (onChain > base.capacity) return res.status(400).json({ error: "invalid_order" });
    const ids = charms.map((c) => String((c && c.id) || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40));
    if (new Set(ids).size !== ids.length) return res.status(400).json({ error: "duplicate_charm" });
    const metal = set.metal === "silver" ? "silver" : "gold";
    const tag = sets.length > 1 ? `【${si + 1}本目】` : "";
    const detail = `${set.base}/${metal}/` + charms.map((c, i) => `${ids[i]}@${Number.isInteger(c.slot) ? c.slot + 1 : "-"}`).join(",");
    items.push({ name: `${tag}CHARMIX ベース：${base.name}（${metal === "gold" ? "ゴールド" : "シルバー"}）`, quantity: "1", base_price_money: { amount: base.price, currency: "JPY" } });
    items.push({ name: `${tag}CHARMIX チャーム（ベースにつける ${onChain}個・単体 ${ids.length - onChain}個）`, quantity: String(ids.length), base_price_money: { amount: CHARM_PRICE, currency: "JPY" }, note: detail.slice(0, 480) });
    metadata[`set${si + 1}`] = detail.slice(0, 250);
    const subtotal = base.price + CHARM_PRICE * ids.length;
    total += subtotal;
    recSets.push({ base: set.base, baseName: base.name, metal, subtotal, charms: charms.map((c, i) => ({ id: ids[i], slot: Number.isInteger(c.slot) ? c.slot : null, face: c.face === "back" ? "back" : "front" })) });
    images.push(decodeImage(set.img));
  }
  items.push({ name: "送料（全国一律）", quantity: "1", base_price_money: { amount: SHIPPING, currency: "JPY" } });
  total += SHIPPING;
  // 在庫の取り置き（同じチャームが複数のセットに入っていないか、残りがあるか）。支払いが完了しなければ30分で戻る。
  const want = {};
  recSets.forEach((st) => st.charms.forEach((c) => { want[c.id] = (want[c.id] || 0) + 1; }));
  let held = false;
  try {
    const rv = await stock.reserve(ref, want);
    if (!rv.ok) return res.status(409).json({ error: "sold_out", soldOut: rv.soldOut });
    held = !rv.skipped;
  } catch (e) { console.error("stock_failed", e && e.message); return res.status(503).json({ error: "stock_unavailable" }); }
  const record = { ref, createdAt: new Date().toISOString(), env: host.includes("sandbox") ? "sandbox" : "production", total, sets: recSets };

  // 画像と注文データ（個人情報なし）を保存。失敗しても注文は止めない。
  let saved = { urls: [], jsonUrl: "" };
  try { saved = await saveOrder(ref, record, images); } catch (e) { console.error("save_order_failed", e && e.message); }
  saved.urls.forEach((u, i) => { if (u) metadata[`image${i + 1}`] = u.slice(0, 250); });

  const order = { location_id: location, reference_id: ref, line_items: items, metadata };
  const fulfillment = { type: "SHIPMENT", state: "PROPOSED", shipment_details: { recipient: { display_name: customer.name, email_address: customer.email, phone_number: toE164(customer.tel), address: { postal_code: customer.zip, address_line_1: customer.addr, country: "JP" } } } };
  const post = (withBuyer) => fetch(`${host}/v2/online-checkout/payment-links`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Square-Version": "2025-01-23" },
    body: JSON.stringify({
      idempotency_key: require("crypto").randomUUID(),
      order: withBuyer ? { ...order, fulfillments: [fulfillment] } : order,
      checkout_options: { redirect_url: `${origin}/buffet.html?paid=1`, ask_for_shipping_address: !withBuyer, allow_tipping: false },
      pre_populated_data: { buyer_email: customer.email },
    }),
  });
  let r = await post(true), j = await r.json().catch(() => ({}));
  if (!r.ok) { r = await post(false); j = await r.json().catch(() => ({})); }   // 配送先の付け方がSquareに合わない時は、Square側で住所を聞く形に切り替える
  if (!r.ok || !j.payment_link) {
    // 原因の切り分け用（Squareが返すエラーの種類と説明のみ。キーは含まれない）
    const errs = (j.errors || []).map((e) => ({ code: e.code, category: e.category, field: e.field, detail: String(e.detail || "").slice(0, 200) }));
    console.error("square_error", r.status, JSON.stringify(errs));
    if (held) { try { await stock.release(ref); } catch (e) {} }
    return res.status(502).json({ error: "square_error", status: r.status, env: record.env, errors: errs });
  }
  record.squareOrderId = j.payment_link.order_id;
  record.customer = customer;

  // 注文メール（決済ページへ進んだ時点。支払い完了は Square の通知で別にお知らせ）
  try {
    const attachments = images.map((im, i) => (im ? { filename: `${ref}-set${i + 1}.${im.ext}`, content: im.buf.toString("base64") } : null)).filter(Boolean);
    await sendMail({ subject: `【注文受付・決済待ち】${ref} ${customer.name}様 ${total}円`, html: orderHtml(ref, record, "決済ページに進みました（支払いの完了は別メールでお知らせします）"), attachments });
  } catch (e) { console.error("mail_failed", e && e.message); }

  return res.status(200).json({ url: j.payment_link.url || j.payment_link.long_url, ref });
};
