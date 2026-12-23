// オンラインチャームビュッフェの設定（価格・ベースの種類）
// ※価格を変えたら api/checkout.js の価格表も同じ値に直してください（決済金額はサーバー側で計算します）
window.CHARMIX_BUFFET = {
  shipping: 600,                                 // 送料（全国一律・1回の注文につき）。api/checkout.js の SHIPPING も同じ値に（2026-12-17 kento）
  charmPrice: 700,                               // チャーム1個（税込）。イベントと同じ価格（2026-10-27 kento）
  bases: [
    { id: "bracelet",    name: "BRACELET",    ja: "ブレスレット",            price: 1100, capacity: 8 },
    { id: "carabiner-s", name: "CARABINER S", ja: "キーチェーン カラビナ（小）", price: 1100, capacity: 8 },
    { id: "carabiner-l", name: "CARABINER L", ja: "キーチェーン カラビナ（大）", price: 1100, capacity: 8 }
  ],
  contact: "mailto:officetanaka2026@gmail.com"
};
