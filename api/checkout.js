// Stripe Checkout セッションを作る（Vercel Serverless Function）
// 必要な環境変数（Vercel > Settings > Environment Variables）:
//   STRIPE_SECRET_KEY  … Stripeのシークレットキー（未設定の間は 501 を返し、サイトはメール相談に切り替わる）
//   SITE_URL           … 例 https://charmix-site.vercel.app（省略時はリクエストのホスト名）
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
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return res.status(501).json({ error: "payment_not_configured" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  // 複数セット（カート）に対応。1セット＝ベース1つ＋チャーム。ベースにつけられるのは capacity 個まで、トレイ（チャーム単体）も capacity 個まで。
  const sets = Array.isArray(body.sets) ? body.sets : [body];
  if (sets.length < 1 || sets.length > 10) return res.status(400).json({ error: "invalid_order" });
  const origin = process.env.SITE_URL || `https://${req.headers.host}`;
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("success_url", `${origin}/buffet.html?paid=1`);
  f.set("cancel_url", `${origin}/buffet.html`);
  f.set("locale", "ja");
  f.set("shipping_address_collection[allowed_countries][0]", "JP");
  f.set("phone_number_collection[enabled]", "true");
  let li = 0;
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
    f.set(`line_items[${li}][quantity]`, "1");
    f.set(`line_items[${li}][price_data][currency]`, "jpy");
    f.set(`line_items[${li}][price_data][unit_amount]`, String(base.price));
    f.set(`line_items[${li}][price_data][product_data][name]`, `${tag}CHARMIX ベース：${base.name}（${metal === "gold" ? "ゴールド" : "シルバー"}）`);
    li++;
    f.set(`line_items[${li}][quantity]`, String(ids.length));
    f.set(`line_items[${li}][price_data][currency]`, "jpy");
    f.set(`line_items[${li}][price_data][unit_amount]`, String(CHARM_PRICE));
    f.set(`line_items[${li}][price_data][product_data][name]`, `${tag}CHARMIX チャーム（ベースにつける ${onChain}個・単体 ${ids.length - onChain}個）`);
    li++;
    f.set(`metadata[set${si + 1}]`, `${set.base}/${metal}/` + charms.map((c, i) => `${ids[i]}@${Number.isInteger(c.slot) ? c.slot + 1 : "-"}`).join(",").slice(0, 440));
  }

  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: f,
  });
  const j = await r.json();
  if (!r.ok) return res.status(502).json({ error: "stripe_error" });
  return res.status(200).json({ url: j.url });
};
