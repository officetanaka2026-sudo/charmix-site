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
  const base = BASES[body.base];
  const charms = Array.isArray(body.charms) ? body.charms : [];
  if (!base || charms.length < 1 || charms.length > base.capacity) return res.status(400).json({ error: "invalid_order" });
  const ids = charms.map((c) => String((c && c.id) || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40));
  if (new Set(ids).size !== ids.length) return res.status(400).json({ error: "duplicate_charm" });
  const metal = body.metal === "silver" ? "silver" : "gold";

  const origin = process.env.SITE_URL || `https://${req.headers.host}`;
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("success_url", `${origin}/buffet.html?paid=1`);
  f.set("cancel_url", `${origin}/buffet.html`);
  f.set("locale", "ja");
  f.set("shipping_address_collection[allowed_countries][0]", "JP");
  f.set("phone_number_collection[enabled]", "true");
  f.set("line_items[0][quantity]", "1");
  f.set("line_items[0][price_data][currency]", "jpy");
  f.set("line_items[0][price_data][unit_amount]", String(base.price));
  f.set("line_items[0][price_data][product_data][name]", `CHARMIX ベース：${base.name}（${metal === "gold" ? "ゴールド" : "シルバー"}）`);
  f.set("line_items[1][quantity]", String(ids.length));
  f.set("line_items[1][price_data][currency]", "jpy");
  f.set("line_items[1][price_data][unit_amount]", String(CHARM_PRICE));
  f.set("line_items[1][price_data][product_data][name]", "CHARMIX チャーム");
  f.set("metadata[base]", body.base);
  f.set("metadata[metal]", metal);
  f.set("metadata[charms]", charms.map((c, i) => `${ids[i]}@${Number.isInteger(c.slot) ? c.slot + 1 : "-"}`).join(",").slice(0, 480));

  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: f,
  });
  const j = await r.json();
  if (!r.ok) return res.status(502).json({ error: "stripe_error" });
  return res.status(200).json({ url: j.url });
};
