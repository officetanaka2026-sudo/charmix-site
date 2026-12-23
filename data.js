// ===== ここを書き換えるだけでサイトの内容が変わります =====

// 写真は images/ に入れて "images/ファイル名.jpg" と書く。
// price は空なら表示しない（チャームビュッフェは選んだパーツで値段が変わるため）。
window.CHARMIX_PRODUCTS = [
  { name: "チャーム キーリング 12", en: "charm keyring 12", category: "keyring", image: "images/keyring-12.jpg" },
  { name: "チャーム キーリング 13", en: "charm keyring 13", category: "keyring", image: "images/keyring-13.jpg" },
  { name: "チャーム キーリング 14", en: "charm keyring 14", category: "keyring", image: "images/keyring-14.jpg" },
];

// イベント出店スケジュール（日付の古いものは自動で「終了」表示）
window.CHARMIX_EVENTS = [
  // 例：{ date: "2026-11-03", place: "会場名", area: "東京・渋谷", note: "11:00–18:00" },
];

window.CHARMIX_INFO = {
  contact: "mailto:officetanaka2026@gmail.com", // 問い合わせ先
};
