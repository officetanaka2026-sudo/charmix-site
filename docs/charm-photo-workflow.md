# チャーム写真の撮り方と取り込み手順（固定）

オンラインChoose Charmsに新しいチャームを足すときは、毎回この手順で撮って、この手順で上げる。
道具は `tools/charm_ingest.py`、写真とチャームの対応は `tools/charm_manifest.json`。

## 撮り方
- 背景: 無地の白〜明るい灰色の紙。メジャーを写真の端にまっすぐ入れる（実寸はメジャーの目盛りから自動で測る。1枚ごとに測るので、距離が変わっても大丈夫）。
- 向き: スマホは真上から、ピントと明るさを固定。**丸カンは必ずチャームの外側に出して、全体が写る**ように置く。丸カンはチャームの右側（横長写真）か上側（縦長写真）。
- 面数: 立体物（たまご・車・バッグなど）は4面（表・右・裏・左。車は上・右の側面・底・左の側面）、薄いものは2面（表・裏）。
- 並べ撮り（1枚に複数）もOK。表の写真と裏の写真で、各チャームを**同じ位置のまま裏返す**（位置がだいたい同じなら自動でペアにする）。物同士は少し離す（くっつくと1つに見える）。白い物は白い紙で切り抜けないので、色のある紙の上か単品撮りにする。
- **片面しかないもの、表裏の対応が判別できないものは載せない**（在庫が合わなくなるため。orange と lock のように、表裏で別の絵柄でも1つのチャーム）。

## 取り込み（毎回同じ手順）
1. `device_stage_files` でDownloadsの写真を `/mnt/user-data/uploads/Downloads/` へ持ってくる（1回50枚まで）。
2. 写真の一覧を見て、チャームごとに「どの写真が表・裏・右・左か」を決める。並べ撮りは `python3 tools/charm_ingest.py items --photo 5632` で物体の中心(cx,cy)を出し、確認画像で番号と中身を合わせる。
3. `tools/charm_manifest.json` に追記（name、tags、views[{photo, at, rot}]、labels、sr、straighten …）。
4. `python3 tools/charm_ingest.py prep` で、HEIC→PNG、背景切り抜き(rembg)、px/mm測定（キャッシュ: `$CHARM_WORK` 既定 `/tmp/charm_work`）。
5. `python3 tools/charm_ingest.py build` で `buffet/charms.js`、`buffet/charms/*.webp`、`buffet/charms/views/*`、`buffet/stock-default.json`（在庫は各1）を作り直す。
6. 一覧と各チャームの面を画像で確認（丸カンが残っているか、向き、切り抜きの汚れ）。直す点は manifest の `rot`（反時計回り90°の回数）、`at`、`straighten` を調整して再ビルド。
7. commit/push（ブランチ claude/project-thread-ehmdnw）→ プレビューで確認 → kento に画像つきで報告。

## 表示のルール
- 保存する画像は**丸カンが上でまっすぐ**。トレイ・ベースにつけるときは常にこの向き（実際のつけ方が見える）。
- 一覧（Choose Charms）とビューアは、横文字のチャーム（DUNKIN' DONUTS、CASPER など）は `sr`（-90 / 90）で回して**文字が横に読める**向きに表示する。
- 一覧・トレイとも**実寸に比例**して表示（`fmm` = 画像全体の実寸mm、丸カン込み）。高さ・横幅・奥行きは `mm`（高さは丸カンを除く本体）。
- 厚み・側面は3D用（`thick`）。奥行き `mm.d` は立体物だけ。

## 落とし穴
- メジャーの目盛り周期は2mmや1cmの倍数を拾いやすい → 最小の強いピークを採用（実装済み）。
- 近くの物体の断片（丸カン）は同じ物体にまとめる（`join` px）。並べ撮りは小さめ(31)、単品は大きめ(61)。
- 写真の明るさは、背景の紙の色を白に合わせて補正している。

## 追加ルール（kento 12/16）
- **一覧（トップ）で最初に見せる面は、よりカラフルな方**（彩度の平均が高い面）。ビルドが自動で選ぶ。固定したいときは manifest の `"main": 0|1`。
- **毎回の取り込みの最後に未掲載の報告をする**: `python3 -I tools/charm_ingest.py report --src /mnt/user-data/uploads/Downloads` を実行し、出力された `unlisted.jpg`（写真ごと未使用／物体が未使用を画像つきで一覧）を、理由を添えて kento に送る。
- ★写真は毎回必ず保存する（kento 12/21。過去分も今後のアップ分も全部）。元データ(HEIC/JPG)・AI生成画像・参考画像は /mnt/project-files/charmix/photos_original/{charm_shots,home_event,ai_generated,references}/ にコピーしてから取り込む（cp --update=none）。取り込み済み／未掲載は report の結果と charms.js で分かる。
- 細部が粗い・白飛びするもの（キラキラのアクリルなど）は載せない。1個ずつ、近づけて撮り直す（並べ撮りは小物だと画質が粗くなる）。
