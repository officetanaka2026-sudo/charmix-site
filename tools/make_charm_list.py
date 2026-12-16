#!/usr/bin/env python3
"""buffet/charms/ の画像から buffet/charms.js（チャーム一覧）を作り直す。
ファイル名: ch-001.webp（表）と ch-001-b.webp（裏・任意）。
名前や大きさ(scale)を手で直したい時は buffet/charms.js を直接編集してください（再実行すると上書きされます）。"""
import glob, os, json
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
names = sorted(os.path.basename(f) for f in glob.glob(os.path.join(root, "buffet/charms/*")) if f.endswith((".webp", ".png")))
fronts = [n for n in names if "-b." not in n]
items = []
for n in fronts:
    cid, ext = os.path.splitext(n)
    it = {"id": cid, "name": "チャーム " + cid.split("-")[-1], "file": "buffet/charms/" + n}
    if cid + "-b" + ext in names: it["back"] = "buffet/charms/" + cid + "-b" + ext
    items.append(it)
with open(os.path.join(root, "buffet/charms.js"), "w", encoding="utf-8") as fh:
    fh.write("// チャーム一覧（tools/make_charm_list.py で自動生成）\n// name: 表示名 / file: 表 / back: 裏 / scale: 実物の大きさ比（省略可。1=標準）\n"
             "window.CHARMIX_CHARMS = " + json.dumps(items, ensure_ascii=False, indent=1) + ";\n")
print(len(items), "個 → buffet/charms.js")
