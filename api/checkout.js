// Square「決済リンク」を作る（Vercel Serverless Function）
// 必要な環境変数（Vercel > Settings > Environment Variables）:
//   SQUARE_ACCESS_TOKEN … Squareのアクセストークン（未設定の間は 501 を返し、サイトはメール相談に切り替わる）
//   SQUARE_LOCATION_ID  … 売上を入れる店舗のID
//   SQUARE_ENV          … "sandbox"（テスト）または "production"（本番、省略時はsandbox）
//   SITE_URL            … 例 https://charmix-site.vercel.app（省略時はリクエストのホスト名）
// 金額は必ずこのサーバー側で計算する（ブラウザから届いた金額は使わない）。
// ※ buffet/config.js の価格を変えたら、ここも同じ値に直す。

const BASES = {
  "bracelet":    { name: "ブレスレット", price: 1100, capacity: 8 },
  "carabiner-s": { name: "キーチェーン カラビナ（小）", price: 1100, capacity: 8 },
  "carabiner-l": { name: "キーチェーン カラビナ（大）", price: 1100, capacity: 8 },
};
const CHARM_PRICE = 1100;

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  const token = process.env.SQUARE_ACCESS_TOKEN, location = process.env.SQUARE_LOCATION_ID;
  if (!token || !location) return res.status(501).json({ error: "payment_not_configured" });
  const host = process.env.SQUARE_ENV === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com";

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  // 複数セット（カート）に対応。1セット＝ベース1つ＋チャーム。ベースにつけられるのは capacity 個まで、トレイ（チャーム単体）も capacity 個まで。
  const sets = Array.isArray(body.sets) ? body.sets : [body];
  if (sets.length < 1 || sets.length > 10) return res.status(400).json({ error: "invalid_order" });
  const origin = process.env.SITE_URL || `https://${req.headers.host}`;
  const items = [], metadata = {};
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
  }

  const r = await fetch(`${host}/v2/online-checkout/payment-links`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "Square-Version": "2025-01-23" },
    body: JSON.stringify({
      idempotency_key: require("crypto").randomUUID(),
      order: { location_id: location, line_items: items, metadata },
      checkout_options: { redirect_url: `${origin}/buffet.html?paid=1`, ask_for_shipping_address: true, allow_tipping: false },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.payment_link) {
    // 原因の切り分け用（Squareが返すエラーの種類と説明のみ。キーは含まれない）
    const errs = (j.errors || []).map((e) => ({ code: e.code, category: e.category, field: e.field, detail: String(e.detail || "").slice(0, 200) }));
    console.error("square_error", r.status, JSON.stringify(errs));
    return res.status(502).json({ error: "square_error", status: r.status, env: host.includes("sandbox") ? "sandbox" : "production", errors: errs });
  }
  return res.status(200).json({ url: j.payment_link.url || j.payment_link.long_url });
};
