// 在庫の個数を直す（オフィス田中の管理用）。環境変数 ADMIN_TOKEN と同じ値を Authorization: Bearer で送る。
//   POST /api/stock-admin   { "id": "ch-001", "qty": 3 }
const { setStock } = require("./_stock");
module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  const t = process.env.ADMIN_TOKEN, got = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!t || got !== t) return res.status(401).json({ error: "unauthorized" });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const id = String(b.id || "").replace(/[^a-zA-Z0-9_-]/g, "");
  if (!id || !Number.isInteger(b.qty) || b.qty < 0 || b.qty > 999) return res.status(400).json({ error: "bad_request" });
  const ok = await setStock(id, b.qty);
  return res.status(ok ? 200 : 501).json({ ok });
};
