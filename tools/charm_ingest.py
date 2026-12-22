#!/usr/bin/env python3
"""撮影した写真（HEIC）から charms.js / views / 実寸 を作る、固定の取り込み手順。
手順の説明は docs/charm-photo-workflow.md。

  python3 tools/charm_ingest.py prep  --src DIR        # HEIC→PNG、背景切り抜き(rembg)、メジャーから px/mm を測定（キャッシュあり）
  python3 tools/charm_ingest.py items --photo 5632     # 1枚の写真にあるチャーム候補の位置(cx,cy)を一覧
  python3 tools/charm_ingest.py report --src DIR       # 今回載せなかった写真・物体を画像つきで一覧（毎回これを報告）
  python3 tools/charm_ingest.py build                  # tools/charm_manifest.json → buffet/charms.js, charms/, views/

要 pip: pillow pillow-heif numpy opencv-python-headless rembg onnxruntime
"""
import os, sys, json, re, glob, shutil, argparse
import numpy as np, cv2
from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
WORK = os.environ.get("CHARM_WORK", "/tmp/charm_work")
MANIFEST = os.path.join(ROOT, "tools/charm_manifest.json")
PX = os.path.join(WORK, "png"); RB = os.path.join(WORK, "rb")
for d in (PX, RB): os.makedirs(d, exist_ok=True)


# ---------- prep ----------
def to_png(n, src):
    o = f"{PX}/IMG_{n}.png"
    if not os.path.exists(o):
        import pillow_heif; pillow_heif.register_heif_opener()
        f = next(iter(glob.glob(f"{src}/IMG_{n}.*")), None)
        if not f: raise SystemExit(f"写真が見つかりません: IMG_{n} in {src}")
        ImageOps.exif_transpose(Image.open(f)).convert("RGB").save(o)
    return o


def cutout(n):
    o = f"{RB}/{n}.png"
    if not os.path.exists(o):
        from rembg import remove, new_session
        global _S
        try: _S
        except NameError: _S = new_session("isnet-general-use")
        remove(Image.open(f"{PX}/IMG_{n}.png").convert("RGB"), session=_S).save(o)
    return o


def recut(n, x0, x1):
    """メジャーに引っ張られて切り抜けない写真用: 横方向 x0〜x1 だけを切り出して rembg にかけ、元の大きさに貼り戻す。"""
    from rembg import remove, new_session
    im = Image.open(f"{PX}/IMG_{n}.png").convert("RGB"); w, h = im.size
    cut = remove(im.crop((x0, 0, x1, h)), session=new_session("isnet-general-use"))
    full = Image.new("RGBA", (w, h), (0, 0, 0, 0)); full.paste(cut, (x0, 0)); full.save(f"{RB}/{n}.png")


def pxmm(n):
    """写真に写るメジャーの目盛り（1mm）の周期から px/mm を測る（横長=上辺、縦長=左辺のメジャー）。"""
    c = f"{WORK}/pxmm.json"; cache = json.load(open(c)) if os.path.exists(c) else {}
    if str(n) in cache: return cache[str(n)]
    im = np.asarray(Image.open(f"{PX}/IMG_{n}.png").convert("L")).astype(np.float32); h, w = im.shape
    def scan(sides, smin=0.0):
        best = None
        for side, strip in sides:
            for rr in range(0, strip.shape[0] - 12, 6):
                band = strip[rr:rr + 12].mean(0); band = band - cv2.GaussianBlur(band[:, None], (0, 0), 20)[:, 0]
                L = len(band); ac = np.correlate(band, band, "full")[L - 1:]; ac /= max(ac[0], 1e-6)
                seg = ac[7:45]; mx = float(seg.max()); cand = [i + 7 for i in range(1, len(seg) - 1) if seg[i] >= 0.88 * mx and seg[i] >= seg[i - 1] and seg[i] >= seg[i + 1]]
                l1 = cand[0] if cand else int(np.argmax(seg)) + 7; s = float(ac[l1])
                if s >= smin and l1 * 10 + 12 < L and ac[l1 * 10 - 6:l1 * 10 + 7].max() > 0.15 and (best is None or s > best[0]): best = (s, l1, ac, side)
        return best
    if w > h: best = scan([("T", im[0:700, :])])
    else:
        best = scan([("L", im[:, 0:600].T), ("R", im[:, w - 600:].T)])
        if best is None:   # メジャーが端でなく中ほどにある写真（強い周期だけ採用）
            best = scan([("R" if x0 + 300 > w / 2 else "L", im[:, x0:x0 + 600].T) for x0 in range(200, w - 600, 200)], 0.7)
    if not best: raise SystemExit(f"IMG_{n}: メジャーの目盛りを検出できません（メジャーを写真の端にまっすぐ入れてください）")
    s, l1, ac, side = best
    sc = f"{WORK}/side.json"; sd = json.load(open(sc)) if os.path.exists(sc) else {}; sd[str(n)] = side; json.dump(sd, open(sc, "w"))
    def peak(c0, r=7):
        i = c0 - r + int(np.argmax(ac[c0 - r:c0 + r + 1])); y0, y1, y2 = ac[i - 1], ac[i], ac[i + 1]
        return i + 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 + 1e-9)
    p10 = peak(l1 * 10); v = p10 / 10
    if p10 * 2 + 12 < len(ac) and ac[int(round(peak(int(p10 * 2), 10)))] > 0.1: v = peak(int(p10 * 2), 10) / 20
    cache[str(n)] = round(float(v), 2); json.dump(cache, open(c, "w")); return cache[str(n)]


def tape_side(n):
    pxmm(n); sc = f"{WORK}/side.json"
    return (json.load(open(sc)) if os.path.exists(sc) else {}).get(str(n), "L")


# ---------- 切り出し ----------
_OBJ = {}
def objects(n, join=31):
    """写真内の物体（メジャー・端に接するものは除外）。近い断片（丸カンなど）は同じ物体にまとめる。"""
    if (n, join) in _OBJ: return _OBJ[(n, join)]
    a = np.asarray(Image.open(f"{RB}/{n}.png").convert("RGBA")); m = (a[..., 3] > 140).astype(np.uint8); h, w = m.shape
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    k, lb, st, _ = cv2.connectedComponentsWithStats(m); ok = np.zeros_like(m)
    for i in range(1, k):
        x, y, bw, bh, ar = st[i]
        if ar < 1500 or x <= 2 or y <= 2 or x + bw >= w - 2 or y + bh >= h - 2: continue
        if (w > h and y < 420) or (w < h and ((tape_side(n) == "R" and x + bw > w - 600) or (tape_side(n) != "R" and x < 600))): continue   # メジャー（横長=上辺、縦長=左辺 or 右辺）は除外
        ok[lb == i] = 1
    q = 4; small = cv2.resize(ok, (w // q, h // q), interpolation=cv2.INTER_NEAREST)
    r = max(1, join // q); d = cv2.dilate(small, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r * 2 + 1, r * 2 + 1)))
    k2, lb2 = cv2.connectedComponents(d); lb2 = cv2.resize(lb2.astype(np.int32), (w, h), interpolation=cv2.INTER_NEAREST); out = []
    for j in range(1, k2):
        mm = (lb2 == j) & (ok > 0)
        if mm.sum() < 20000: continue
        ys, xs = np.nonzero(mm); out.append(dict(mask=mm.astype(np.uint8), cx=float(xs.mean()), cy=float(ys.mean()), area=int(mm.sum())))
    out.sort(key=lambda o: (round(o["cy"] / 450), o["cx"])); _OBJ[(n, join)] = out; return out


def pick(n, at=None, join=61):
    obs = objects(n, join)
    if not obs: raise SystemExit(f"IMG_{n}: 物体が見つかりません")
    if at is None: return max(obs, key=lambda o: o["area"])
    return min(obs, key=lambda o: (o["cx"] - at[0]) ** 2 + (o["cy"] - at[1]) ** 2)


def straighten(a, m, mode):
    ys, xs = np.nonzero(m); deg = 0.0
    if mode == "rect":
        c_, _ = cv2.findContours(cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        if c_: deg = ((cv2.minAreaRect(max(c_, key=cv2.contourArea))[2] + 45) % 90) - 45
    elif mode == "ring":
        w = cv2.GaussianBlur(m.sum(1).astype(np.float32)[:, None], (0, 0), 3)[:, 0]; top = int(np.argmax(w >= 0.5 * w.max()))
        rm = m.copy(); rm[top:] = 0; bm = m.copy(); bm[:top] = 0
        if rm.sum() >= 150:
            ry, rx = np.nonzero(rm); by, bx = np.nonzero(bm)
            deg = float(np.degrees(np.arctan2(rx.mean() - bx.mean(), by.mean() - ry.mean())))
    if abs(deg) < 0.4 or abs(deg) > 40: deg = 0.0
    h, w = m.shape; R = cv2.getRotationMatrix2D((xs.mean(), ys.mean()), deg, 1.0); pad = max(h, w) // 3; R[0, 2] += pad; R[1, 2] += pad
    a2 = cv2.warpAffine(a, R, (w + 2 * pad, h + 2 * pad), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    return a2, (a2[..., 3] > 140).astype(np.uint8)


def view_image(v):
    """1つの面の写真 → (RGBA, mask, px/mm)。明るさは紙の色を白に合わせ、丸カンが上になるよう回す。"""
    n = v["photo"]; a = np.asarray(Image.open(f"{RB}/{n}.png").convert("RGBA")).copy(); h, w = a.shape[:2]
    o = pick(n, v.get("at"), v.get("join", 31 if v.get("at") else 61)); m = o["mask"]
    bg = a[..., :3][a[..., 3] < 5]
    if len(bg) > 1000:
        gain = np.minimum(2.0, 236.0 / np.maximum(np.median(bg, 0), 1)); a[..., :3] = np.clip(a[..., :3].astype(np.float32) * gain, 0, 255).astype(np.uint8)
    a[..., 3] = np.where(m > 0, a[..., 3], 0).astype(np.uint8)
    if v.get("bright"):   # 明るく・鮮やかに（kento 12/22。新規分のみ manifest の "bright": true）
        f = a[..., :3].astype(np.float32) / 255.0; f = np.power(f, 0.86)
        g = f.mean(-1, keepdims=True); f = np.clip(g + (f - g) * 1.28, 0, 1)
        f = np.clip((f - 0.5) * 1.06 + 0.5, 0, 1); a[..., :3] = (f * 255).astype(np.uint8)
    ys, xs = np.nonzero(m); pad = 20; a = a[max(0, ys.min() - pad):ys.max() + pad, max(0, xs.min() - pad):xs.max() + pad]; m = (a[..., 3] > 140).astype(np.uint8)
    rot = v.get("rot", 1 if w > h else 0)   # 反時計回り90°の回数。既定: 横長写真=丸カンが右→1、縦長写真=丸カンが上→0
    a = np.rot90(a, rot).copy(); m = np.rot90(m, rot).copy()
    return a, m, pxmm(n)


def build_charm(e):
    views = []
    for v in e["views"]:
        a, m, p = view_image(dict(v, bright=e.get("bright")))
        if e.get("straighten", "ring") != "none": a, m = straighten(a, m, e.get("straighten", "ring"))
        ys, xs = np.nonzero(m); views.append((a, m, p, (xs.min(), xs.max() + 1, ys.min(), ys.max() + 1)))
    # 面ごとに撮影距離が違うので、実寸(mm)を基準に同じ縮尺へそろえる
    ps = [v[2] for v in views]; base = max(ps); out = []
    for a, m, p, b in views:
        s = base / p
        if abs(s - 1) > 0.01:
            a = cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR); m = (a[..., 3] > 140).astype(np.uint8)
            ys, xs = np.nonzero(m); b = (xs.min(), xs.max() + 1, ys.min(), ys.max() + 1)
        out.append((a, m, b))
    PXMM = 1.0 * base * min(1.0, 1.0)
    cx = [(b[0] + b[1]) / 2 for _, _, b in out]; cy = [(b[2] + b[3]) / 2 for _, _, b in out]
    W0 = max(b[1] - b[0] for _, _, b in out); H0 = max(b[3] - b[2] for _, _, b in out); pad = 12
    W, H = W0 + 2 * pad, H0 + 2 * pad; cs = []
    for (a, m, b), x_, y_ in zip(out, cx, cy):
        c = np.zeros((H, W, 4), np.uint8); bw, bh = b[1] - b[0], b[3] - b[2]
        ox, oy = pad + (W0 - bw) // 2, pad + (H0 - bh) // 2; c[oy:oy + bh, ox:ox + bw] = a[b[2]:b[3], b[0]:b[1]]; cs.append(c)
    return cs, out, base


def colorful(a, m):
    """物体部分の彩度の平均（0〜255）。カラフルな面ほど大きい。"""
    hsv = cv2.cvtColor(a[..., :3], cv2.COLOR_RGB2HSV); mk = m > 0
    return float(hsv[..., 1][mk].mean()) if mk.any() else 0.0


def report(src):
    """今回渡された写真のうち、載せていないものを画像つきで出す（毎回の報告用）。"""
    man = json.load(open(MANIFEST, encoding="utf-8")); used = {}
    for e in man["charms"]:
        for v in e["views"]: used.setdefault(v["photo"], []).append(v.get("at"))
    tiles = []
    for f in sorted(glob.glob(f"{src}/IMG_*.HEIC") + glob.glob(f"{src}/IMG_*.heic")):
        n = int(re.search(r"IMG_(\d+)", f).group(1))
        if n not in used:
            if os.path.exists(f"{PX}/IMG_{n}.png"): tiles.append((f"IMG_{n} 写真ごと未使用", Image.open(f"{PX}/IMG_{n}.png").convert("RGB")))
    for n, ats in used.items():
        if not any(ats) or not os.path.exists(f"{RB}/{n}.png"): continue
        P = Image.open(f"{PX}/IMG_{n}.png").convert("RGB")
        for o in objects(n, 31):
            if all(a is None or (o["cx"] - a[0]) ** 2 + (o["cy"] - a[1]) ** 2 > 140 ** 2 for a in ats):
                ys, xs = np.nonzero(o["mask"]); pad = 30
                tiles.append((f"IMG_{n} ({round(o['cx'])},{round(o['cy'])}) 物体が未使用", P.crop((max(0, xs.min() - pad), max(0, ys.min() - pad), xs.max() + pad, ys.max() + pad))))
    for t, _ in tiles: print("未掲載:", t)
    if not tiles: print("未掲載なし"); return
    from PIL import ImageDraw, ImageFont
    FONT = ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", 18) if os.path.exists("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc") else None
    W = 360; cols = min(4, len(tiles)); rows = (len(tiles) + cols - 1) // cols; sheet = Image.new("RGB", (cols * W, rows * (W + 30)), "white"); d = ImageDraw.Draw(sheet)
    for i, (t, im) in enumerate(tiles):
        im.thumbnail((W - 10, W - 10)); x, y = (i % cols) * W, (i // cols) * (W + 30); sheet.paste(im, (x + 5, y + 30)); d.text((x + 5, y + 6), t, fill="black", font=FONT)
    out = os.environ.get("REPORT_OUT", "/mnt/project-files/charmix/photo_build/unlisted.jpg"); os.makedirs(os.path.dirname(out), exist_ok=True); sheet.save(out, quality=85); print("画像:", out)


def save_webp(arr, path, maxside, q=92):
    im = Image.fromarray(arr); s = min(1.0, maxside / max(im.size))
    if s < 1: im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    im.save(path, quality=q, method=6)


def _one(e):
    try:
            cs, out, base = build_charm(e); cid = e["id"]
            for k, c in enumerate(cs): save_webp(c, f"{ROOT}/buffet/charms/views/{cid}-{k + 1}.webp", 1100)
            fi = 0; bi = e.get("back", len(out) - 1)
            # 一覧（トップページ）で最初に見せる面は、よりカラフル（彩度が高い）な方。manifest の "main": 0|1 で固定も可
            sa = lambda i: colorful(out[i][0], out[i][1])
            main = e.get("main", "auto")
            main_i, other_i = (fi, bi) if main == 0 or (main == "auto" and sa(fi) >= sa(bi) * 0.9) else (bi, fi)
            def tight(i):
                a, m, b = out[i]; return a[b[2]:b[3], b[0]:b[1]]
            save_webp(tight(main_i), f"{ROOT}/buffet/charms/{cid}.webp", 420, 90); save_webp(tight(other_i), f"{ROOT}/buffet/charms/{cid}-b.webp", 420, 90)
            b0 = out[fi][2]; fm = dict(w=round((b0[1] - b0[0]) / base, 1), h=round((b0[3] - b0[2]) / base, 1))
            m0 = out[fi][1]; ww = cv2.GaussianBlur(m0.sum(1).astype(np.float32)[:, None], (0, 0), 3)[:, 0]; idx = np.nonzero(ww >= 0.5 * ww.max())[0]
            hb = round((idx.max() - idx.min() + 1) / base, 1)
            mm = dict(w=fm["w"], h=fm["h"] if e.get("bodyh") == "full" else hb)
            if e.get("depth") == "w": mm["d"] = fm["w"]
            elif isinstance(e.get("depth"), (int, float)): mm["d"] = e["depth"]
            vmm = dict(w=round(cs[0].shape[1] / base, 1), h=round(cs[0].shape[0] / base, 1))
            it = dict(id=cid, name=e["name"], file=f"buffet/charms/{cid}.webp", back=f"buffet/charms/{cid}-b.webp", scale=round(max(fm["w"], fm["h"]) / 40, 2),
                      mm=mm, fmm=fm, thick=e.get("thick", 0.07), tags=e["tags"], views=[dict(img=f"buffet/charms/views/{cid}-{k + 1}.webp", label=l) for k, l in enumerate(e["labels"])], vmm=vmm)
            if e.get("sr"): it["sr"] = e["sr"]      # 一覧・ビューアでの表示回転（横文字を読みやすく）。トレイ・ベース上は常に丸カンが上
            print("ok", cid, e["name"], mm, fm, flush=True); return cid, it
    except SystemExit as ex:
        print("NG", e["id"], e["name"], ex, flush=True); return e["id"], None


def build_all(only=None):
    man = json.load(open(MANIFEST, encoding="utf-8")); src = re.search(r"window\.CHARMIX_CHARMS", open(f"{ROOT}/buffet/charms.js", encoding="utf-8").read())
    hdr = open(f"{ROOT}/buffet/charms.js", encoding="utf-8").read().split("window.CHARMIX_CHARMS")[0]
    items = []; old = {}
    if only:
        old = {i["id"]: i for i in json.loads(re.search(r"CHARMIX_CHARMS = (\[.*\]);", open(f"{ROOT}/buffet/charms.js", encoding="utf-8").read(), re.S).group(1))}
    else: shutil.rmtree(f"{ROOT}/buffet/charms", ignore_errors=True)
    os.makedirs(f"{ROOT}/buffet/charms/views", exist_ok=True)
    todo = []
    for e in man["charms"]:
        if only and e["id"] not in only:
            if e["id"] in old: items.append(("keep", old[e["id"]]))
            continue
        if len(e["views"]) < 2: print("skip（片面のみ・載せません）:", e["id"], e["name"]); continue
        items.append(("new", e["id"])); todo.append(e)
    from multiprocessing import Pool
    with Pool(int(os.environ.get("CHARM_JOBS", "4"))) as pool: res = dict(pool.imap_unordered(_one, todo))
    items = [x if k == "keep" else res[x] for k, x in items if k == "keep" or res.get(x)]
    open(f"{ROOT}/buffet/charms.js", "w", encoding="utf-8").write(hdr + "window.CHARMIX_CHARMS = " + json.dumps(items, ensure_ascii=False, separators=(",", ":")) + ";\n")
    json.dump({i["id"]: 1 for i in items}, open(f"{ROOT}/buffet/stock-default.json", "w"), indent=1); open(f"{ROOT}/buffet/stock-default.json", "a").write("\n")
    open(f"{ROOT}/buffet/charms/.gitkeep", "w").close()
    os.system(f"python3 -I {ROOT}/tools/charm_shapes.py")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("cmd", choices=["prep", "items", "build", "report", "recut"]); ap.add_argument("--src", default="/mnt/user-data/uploads/Downloads")
    ap.add_argument("--photo", type=int); ap.add_argument("--only", nargs="*"); ap.add_argument("--photos", nargs="*", type=int); ap.add_argument("--x0", type=int, default=0); ap.add_argument("--x1", type=int, default=3024)
    A = ap.parse_args()
    if A.cmd == "prep":
        ph = A.photos or sorted({v["photo"] for e in json.load(open(MANIFEST))["charms"] for v in e["views"]})
        for n in ph: to_png(n, A.src); cutout(n); print(n, "px/mm", pxmm(n), flush=True)
    elif A.cmd == "items":
        for k, o in enumerate(objects(A.photo)): print(k, "cx,cy=", round(o["cx"]), round(o["cy"]), "area", o["area"])
    elif A.cmd == "recut":
        for n in A.photos: recut(n, A.x0, A.x1); print("recut", n, flush=True)
    elif A.cmd == "report": report(A.src)
    else: build_all(A.only)
