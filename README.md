# Charmix ホームページ

ビルド不要の静的サイトです。Vercel にこのフォルダをそのまま置けば公開できます。

## よく触るところ
- `data.js` … 商品・イベント出店予定・問い合わせ先
- `event.html` … イベント主催者向けのチャームビュッフェ紹介ページ
- `images/` … 商品写真と顔写真を入れる（data.js にファイル名を書く）
- `index.html` … 自己紹介文（About セクション）
- `tokushoho.html` … 特定商取引法に基づく表記（【】を埋める）
- `styles.css` … 色は先頭の `:root` で一括変更

## ネット販売
Stripe で商品ごとに「支払いリンク」を作り、data.js の `stripeLink` に貼ると「購入する」ボタンが出ます。
空のままなら「ポップアップ会場で販売中」と表示されます。

## デザイン候補
`/designs/` に5つの候補があります（キャンディー／雲／アメコミ／洗練ブランド／ステッカー）。
決まったら、そのデザインをトップページ（index.html）にします。

## オンラインチャームビュッフェ（試作）
- ページ: `buffet.html`（ベース選択 → チャーム選択 → つけてみる）。まだトップのメニューには出していません（noindex）。
- `buffet/config.js` … 価格・ベースの種類・各ベースにのせられる数
- `buffet/charms.js` … チャーム一覧（画像は `buffet/charms/`）。いまは仮の図形です
- `tools/charm_cutter.py` … 1枚の写真から約50個を自動で切り出して透明PNGにする（`pip install pillow numpy`）
  - `python3 tools/charm_cutter.py 写真.jpg -o buffet/charms/new` → `preview.jpg` で認識結果（緑=OK、赤=要確認）を確認
- `tools/make_charm_list.py` … `buffet/charms/` から `charms.js` を作り直す
- `docs/撮影カット提案_…md` … 自作素材の撮影リスト

### オンライン決済（準備済み・未開通）
`api/checkout.js` が Stripe Checkout を作ります。Vercel の環境変数 `STRIPE_SECRET_KEY`（と任意で `SITE_URL`）を入れると、「この内容で注文する」ボタンが決済ページに進みます。未設定の間は「メールで相談」に切り替わります。送料・配送の扱いは未決定です。
