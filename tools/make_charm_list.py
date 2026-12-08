#!/usr/bin/env python3
"""buffet/charms/ の画像から buffet/charms.js（チャーム一覧）を作り直す。
名前や大きさ(scale)を手で直したい時は buffet/charms.js を直接編集してください（再実行すると上書きされます）。"""
import glob, os, json
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
fs = sorted(os.path.basename(f) for f in glob.glob(os.path.join(root, "buffet/charms/*.png")))
items = [{"id": f[:-4], "name": "チャーム " + f.split("-")[-1][:-4], "file": "buffet/charms/" + f} for f in fs]
with open(os.path.join(root, "buffet/charms.js"), "w", encoding="utf-8") as fh:
    fh.write("// チャーム一覧（tools/make_charm_list.py で自動生成）\n"
             "// name: 表示名 / file: 画像 / scale: 実物の大きさ比（省略可。1=標準, 0.7=小さめ, 1.3=大きめ）\n"
             "window.CHARMIX_CHARMS = " + json.dumps(items, ensure_ascii=False, indent=1) + ";\n")
print(len(items), "個 → buffet/charms.js")
