// 残り個数を返す（ブラウザの一覧で「売り切れ」を出すため）。在庫管理がまだ設定されていない時は { managed:false }
const { getStock, enabled } = require("./_stock");
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!enabled()) return res.status(200).json({ managed: false, stock: {} });
  try { return res.status(200).json({ managed: true, stock: await getStock() }); }
  catch (e) { console.error("stock_failed", e && e.message); return res.status(200).json({ managed: false, stock: {} }); }
};
