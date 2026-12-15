// 注文の保存（Vercel Blob）とメール通知（Resend）。環境変数が無い間は、その処理だけ飛ばす。
//   BLOB_READ_WRITE_TOKEN … Vercel Blob（Storage > Blob を作ってプロジェクトに接続すると自動で入る）
//   RESEND_API_KEY        … Resend のAPIキー
//   NOTIFY_EMAIL          … 注文通知の送り先（オフィス田中のメールアドレス）
//   MAIL_FROM             … 送信元（省略時は Resend の onboarding@resend.dev。独自ドメインを認証したら変える）

const crypto = require("crypto");

function newOrderRef() {
  const d = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, "");
  return `CMX-${d}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function decodeImage(dataUrl) {
  const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  const buf = Buffer.from(m[2], "base64");
  if (!buf.length || buf.length > 1_500_000) return null;
  return { buf, ext: m[1] === "png" ? "png" : "jpg", type: `image/${m[1]}` };
}

// 画像と注文データ（個人情報なし）を保存。URLを返す。
async function saveOrder(ref, record, images) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return { urls: [], jsonUrl: "" };
  const { put } = require("@vercel/blob");
  const urls = [];
  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    if (!im) { urls.push(""); continue; }
    const r = await put(`orders/${ref}/set${i + 1}.${im.ext}`, im.buf, { access: "public", contentType: im.type, addRandomSuffix: true });
    urls.push(r.url);
  }
  record.imageUrls = urls;
  const j = await put(`orders/${ref}/order.json`, JSON.stringify(record, null, 1), { access: "public", contentType: "application/json", addRandomSuffix: true });
  return { urls, jsonUrl: j.url };
}

const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function sendMail({ subject, html, attachments }) {
  const key = process.env.RESEND_API_KEY, to = process.env.NOTIFY_EMAIL;
  if (!key || !to) return { skipped: true };
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.MAIL_FROM || "CHARMIX <onboarding@resend.dev>", to: [to], subject, html, attachments: attachments || [] }),
  });
  return { ok: r.ok, status: r.status };
}

function orderHtml(ref, record, note) {
  const c = record.customer || {};
  const sets = (record.sets || []).map((s, i) => {
    const lines = s.charms.map((x) => `<li>${esc(x.slot === null ? "単体（トレイ）" : "チェーン " + (x.slot + 1))}：${esc(x.id)}${x.face === "back" ? "（裏）" : ""}</li>`).join("");
    const img = (record.imageUrls || [])[i];
    return `<h3>${i + 1}本目　${esc(s.baseName)}（${esc(s.metal === "gold" ? "ゴールド" : "シルバー")}）　${esc(s.subtotal)}円</h3><ul>${lines}</ul>${img ? `<p><a href="${esc(img)}">注文画像を開く</a></p>` : ""}`;
  }).join("");
  return `<div style="font-family:sans-serif;font-size:14px;line-height:1.7"><p><b>${esc(note)}</b></p>
<p>注文番号：<b>${esc(ref)}</b>　合計：<b>${esc(record.total)}円</b>（税込）</p>
<h3>お客さん</h3><p>${esc(c.name)}<br>〒${esc(c.zip)}<br>${esc(c.addr)}<br>メール：${esc(c.email)}<br>電話：${esc(c.tel)}</p>
${sets}
${record.squareOrderId ? `<p style="color:#666">Square注文ID：${esc(record.squareOrderId)}</p>` : ""}</div>`;
}

module.exports = { newOrderRef, decodeImage, saveOrder, sendMail, orderHtml };
