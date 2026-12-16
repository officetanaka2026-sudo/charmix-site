// Square の支払い完了通知を受け取り、「決済完了」メールをオフィス田中に送る。
// Square Developer > Webhooks で、このURL（https://サイト/api/square-webhook）に payment.updated を登録する。
// 必要な環境変数: SQUARE_WEBHOOK_SIGNATURE_KEY（署名キー）, SQUARE_WEBHOOK_URL（登録したURLと完全に同じもの）,
//   SQUARE_ACCESS_TOKEN, SQUARE_ENV, RESEND_API_KEY, NOTIFY_EMAIL

const crypto = require("crypto");
const { sendMail } = require("./_order");
const stock = require("./_stock");

module.exports.config = { api: { bodyParser: false } };

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const readRaw = (req) => new Promise((ok, ng) => { const a = []; req.on("data", (c) => a.push(c)); req.on("end", () => ok(Buffer.concat(a))); req.on("error", ng); });

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  const key = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY, url = process.env.SQUARE_WEBHOOK_URL;
  if (!key || !url) return res.status(501).json({ error: "webhook_not_configured" });
  const raw = await readRaw(req);
  const sig = crypto.createHmac("sha256", key).update(url + raw.toString("utf8")).digest("base64");
  const got = String(req.headers["x-square-hmacsha256-signature"] || "");
  if (sig.length !== got.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(got))) return res.status(401).json({ error: "bad_signature" });

  let ev; try { ev = JSON.parse(raw.toString("utf8")); } catch (e) { return res.status(400).end(); }
  const pay = ev && ev.data && ev.data.object && ev.data.object.payment;
  if (!pay || pay.status !== "COMPLETED" || !pay.order_id) return res.status(200).json({ ok: true, ignored: true });

  const host = process.env.SQUARE_ENV === "production" ? "https://connect.squareup.com" : "https://connect.squareupsandbox.com";
  const r = await fetch(`${host}/v2/orders/${encodeURIComponent(pay.order_id)}`, { headers: { Authorization: `Bearer ${process.env.SQUARE_ACCESS_TOKEN}`, "Square-Version": "2025-01-23" } });
  const j = await r.json().catch(() => ({}));
  const o = j.order;
  if (!r.ok || !o) return res.status(502).json({ error: "order_fetch_failed" });

  const ref = (o.metadata && o.metadata.order_ref) || o.reference_id || o.id;
  try { await stock.commit(ref); } catch (e) { console.error("stock_commit_failed", e && e.message); }
  const rec = ((o.fulfillments || [])[0] || {}).shipment_details || {};
  const rcp = rec.recipient || {}, ad = rcp.address || {};
  const amount = pay.amount_money ? pay.amount_money.amount : (o.total_money || {}).amount;
  const lines = (o.line_items || []).map((l) => `<li>${esc(l.name)} × ${esc(l.quantity)}${l.note ? `<br><span style="color:#666;font-size:12px">${esc(l.note)}</span>` : ""}</li>`).join("");
  const imgs = Object.keys(o.metadata || {}).filter((k) => /^image\d+$/.test(k)).map((k) => `<li><a href="${esc(o.metadata[k])}">注文画像 ${esc(k.replace("image", ""))}</a></li>`).join("");
  const html = `<div style="font-family:sans-serif;font-size:14px;line-height:1.7"><p><b>決済が完了しました</b></p>
<p>注文番号：<b>${esc(ref)}</b>　お支払い：<b>${esc(amount)}円</b></p>
<h3>お届け先</h3><p>${esc(rcp.display_name)}<br>〒${esc(ad.postal_code)}<br>${esc(ad.address_line_1)}<br>メール：${esc(rcp.email_address)}<br>電話：${esc(rcp.phone_number)}</p>
<h3>内容</h3><ul>${lines}</ul><h3>注文画像</h3><ul>${imgs}</ul>
<p style="color:#666">Square注文ID：${esc(o.id)}</p></div>`;
  await sendMail({ subject: `【決済完了】${ref} ${rcp.display_name || ""} ${amount}円`, html });
  return res.status(200).json({ ok: true });
};
