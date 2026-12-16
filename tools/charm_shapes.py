#!/usr/bin/env python3
"""charms.js の各チャームに、3D化用の輪郭（shape）・縁の色（edge）・厚み（thick）を付ける。
  python3 tools/charm_shapes.py        （要 pip install opencv-python-headless pillow numpy）
画像の透明部分から輪郭を取り、穴（ハートの中など）も残します。厚み thick は長辺に対する比で、
薄い板のものは0.06前後、立体的なもの（車・バッグ・卵）は大きめに、charms.js の THICK で上書きできます。"""
import json, os, re, sys
import numpy as np, cv2
from PIL import Image

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
src = open(os.path.join(root, "buffet/charms.js"), encoding="utf-8").read()
m = re.search(r"window\.CHARMIX_CHARMS = (\[.*\]);", src, re.S)
items = json.loads(m.group(1))
THICK = {}      # 例: {"ch-003": 0.35}  厚みの手動指定（長辺比）
THICK.update(json.load(open(os.path.join(root, "tools/charm_thickness.json"))) if os.path.exists(os.path.join(root, "tools/charm_thickness.json")) else {})

for it in items:
    im = Image.open(os.path.join(root, it["file"])).convert("RGBA")
    a = np.asarray(im)
    mask = (a[..., 3] > 110).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    cnts, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    h, w = mask.shape
    if not cnts: continue
    outers = [i for i in range(len(cnts)) if hier[0][i][3] == -1]
    o = max(outers, key=lambda i: cv2.contourArea(cnts[i]))
    def simp(c, k):
        eps = k * cv2.arcLength(c, True)
        return [[round(float(p[0][0]) / w, 4), round(float(p[0][1]) / h, 4)] for p in cv2.approxPolyDP(c, eps, True)]
    holes = [simp(cnts[i], 0.008) for i in range(len(cnts)) if hier[0][i][3] == o and cv2.contourArea(cnts[i]) > 0.012 * cv2.contourArea(cnts[o])]
    it["shape"] = {"w": w, "h": h, "outer": simp(cnts[o], 0.005), "holes": holes}
    # 縁（側面）の色：外周に近い不透明ピクセルの平均を少し暗く
    er = cv2.erode(mask, np.ones((9, 9), np.uint8))
    ring = (mask > 0) & (er == 0)
    px = a[..., :3][ring]
    c = (px.mean(axis=0) * 0.72).astype(int) if len(px) else np.array([90, 90, 90])
    it["edge"] = "#%02x%02x%02x" % tuple(int(v) for v in c)
    it["thick"] = THICK.get(it["id"], 0.07)

js = ("// チャーム一覧（写真から tools/charm_cutter.py で切り出し → tools/charm_shapes.py で3D用の輪郭を付与）\n"
      "// name: 表示名 / file: 表 / back: 裏 / scale: 実物の大きさ比 / thick: 厚み(長辺比) / shape: 輪郭 / edge: 側面の色\n"
      "window.CHARMIX_CHARMS = " + json.dumps(items, ensure_ascii=False, separators=(",", ":")) + ";\n")
open(os.path.join(root, "buffet/charms.js"), "w", encoding="utf-8").write(js)
print(len(items), "個に輪郭を付与:", len(js) // 1024, "KB")
