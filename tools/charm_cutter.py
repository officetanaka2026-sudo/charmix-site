#!/usr/bin/env python3
"""
charm_cutter.py — 1枚の写真に並べたチャーム（50個前後）を自動で見つけて、
1個ずつ透明背景のPNGに切り出すツール。表と裏の写真を渡すと、同じ位置のチャームを自動でペアにします。

使い方:
  pip install pillow numpy
  python3 tools/charm_cutter.py 表.jpg -o 出力フォルダ --prefix ch
  python3 tools/charm_cutter.py 表.jpg --back 裏.jpg -o 出力フォルダ --prefix ch     # 表裏ペア
  → ch-001.png（表）, ch-001-b.png（裏）..., manifest.json, preview.jpg（認識結果の確認用）

背景について:
  --bg border  背景が1色の時（既定）。写真のふちの色を背景とする
  --bg local   布のしわ・影で背景に濃淡がある時。周囲の色から背景を推定する（布の上の撮影向き）

撮影のコツ（精度が一番上がる順）:
  1. 無地の背景（つや消しの布・紙）／ 2. チャーム同士を指1本ぶん離す ／ 3. 真上から、影がやわらかい光で
  4. 表と裏はカメラを動かさず、チャームだけをその場でひっくり返して撮る（位置でペアにするため）
  5. 背景と同じ色のチャームが多い時は、背景色を変えて撮り直す
"""
import argparse, json, os, sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter, ImageDraw, ImageEnhance, ImageOps

try:
    import pillow_heif; pillow_heif.register_heif_opener()   # iPhoneのHEICも読める（任意）
except Exception:
    pass

GRID = 2000        # 切り出しに使う作業サイズ（長辺）
LAB_DIV = 3        # 検出（ラベリング）は GRID/3 で行う


def load(path):
    return ImageOps.exif_transpose(Image.open(path)).convert("RGB")


def to_lab(rgb):
    """sRGB(0-255) → CIE Lab（簡易）"""
    c = rgb.astype(np.float32) / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    m = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]], dtype=np.float32)
    xyz = c @ m.T / np.array([0.95047, 1.0, 1.08883], dtype=np.float32)
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def otsu(values, bins=256):
    hist, edges = np.histogram(values, bins=bins, range=(0, float(values.max()) + 1e-6))
    hist = hist.astype(float); total = hist.sum(); sum_all = (hist * np.arange(bins)).sum()
    wb = sb = 0.0; best, thr = -1, 0
    for i in range(bins):
        wb += hist[i]
        if wb == 0: continue
        wf = total - wb
        if wf == 0: break
        sb += i * hist[i]
        between = wb * wf * (sb / wb - (sum_all - sb) / wf) ** 2
        if between > best: best, thr = between, i
    return float(edges[thr + 1])


def score_map(img, bg_mode):
    """各ピクセルが背景からどれだけ違うか（Labの距離）"""
    w, h = img.size
    k = min(1.0, GRID / max(w, h))
    g = img.resize((max(1, int(w * k)), max(1, int(h * k))), Image.LANCZOS)
    arr = np.asarray(g)
    lab = to_lab(arr)
    if bg_mode == "local":
        # 布のしわ・影に合わせて、周囲の中央値を背景とみなす
        kk = 56.0 / max(g.size)   # 背景は大きな窓の中央値（チャームは窓より十分小さい）
        sm = g.resize((max(8, int(g.width * kk)), max(8, int(g.height * kk))), Image.BOX)
        med = sm.filter(ImageFilter.MedianFilter(15))
        bgl = to_lab(np.asarray(med.resize(g.size, Image.BICUBIC)))
    else:
        m = max(4, min(arr.shape[:2]) // 40)
        border = np.concatenate([lab[:m].reshape(-1, 3), lab[-m:].reshape(-1, 3), lab[:, :m].reshape(-1, 3), lab[:, -m:].reshape(-1, 3)])
        bgl = np.median(border, axis=0)[None, None, :]
    d = lab - bgl
    score = np.sqrt((d[..., 0] * 0.55) ** 2 + d[..., 1] ** 2 + d[..., 2] ** 2)
    return g, score.astype(np.float32)


def label(mask):
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    ys, xs = np.nonzero(mask); n = 0
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if labels[y0, x0]: continue
        n += 1; labels[y0, x0] = n; dq = deque([(y0, x0)])
        while dq:
            y, x = dq.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                    labels[ny, nx] = n; dq.append((ny, nx))
    return labels, n


def fill_small_holes(mask, score=None, thr=0.0, max_frac=0.12):
    """中の小さな穴は埋める。ただし穴の向こうに背景（布）が見えているもの（取っ手の穴・ハートの穴）は残す"""
    inv = ~mask
    lab, n = label(inv)
    if n == 0: return mask
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist())
    area = mask.sum(); out = mask.copy()
    cnt = np.bincount(lab.ravel(), minlength=n + 1)
    for i in range(1, n + 1):
        if i in edge or cnt[i] >= max_frac * area: continue
        hole = lab == i
        if score is None or float(score[hole].mean()) > thr * 0.8: out[hole] = True
    return out


def enhance(im):
    """色をはっきり・やや鮮やかに・シャープに（RGBAを受け取りRGBAを返す）。黒いものは黒のまま"""
    rgb, a = im.convert("RGB"), im.split()[3]
    arr = np.asarray(rgb).astype(np.float32); am = np.asarray(a) > 128
    if am.sum() > 50:
        lum = arr.mean(axis=2)[am]
        hi = np.percentile(lum, 99)
        if 60 < hi < 235: arr = arr * min(235.0 / hi, 1.3)      # 暗めに写ったものだけ明るさを持ち上げる
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    out = ImageEnhance.Color(out).enhance(1.3)
    out = ImageEnhance.Contrast(out).enhance(1.1)
    out = out.filter(ImageFilter.UnsharpMask(radius=1.6, percent=70, threshold=2))
    out.putalpha(a)
    return out


def detect(path, args):
    img = load(path)
    g, score = score_map(img, args.bg)
    thr = max(otsu(score) * args.sensitivity * 0.75, 12.0)
    h, w = score.shape
    sh, sw = h // LAB_DIV, w // LAB_DIV
    small = np.asarray(Image.fromarray(score, mode="F").resize((sw, sh), Image.BOX)) > thr
    m = Image.fromarray((small * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    merged = np.asarray(m.filter(ImageFilter.MaxFilter(args.merge * 2 + 1))) > 127
    lab, n = label(merged)
    if n == 0: return g, [], (sw, sh), (h, w)
    areas = np.bincount(lab.ravel(), minlength=n + 1)[1:]
    frame = float(sw * sh)
    real = areas[(areas > 0.0003 * frame) & (areas < 0.25 * frame)]   # ごく小さいゴミと巨大な床・壁は基準から除く
    if real.size == 0: return g, [], (sw, sh), score, thr
    med = float(np.median(real))
    edge_ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist())
    comps = []
    for i in range(1, n + 1):
        ar = areas[i - 1]
        if i in edge_ids or ar < max(med * args.min_area, 0.0003 * frame) or ar > min(med * 7, 0.25 * frame): continue
        ys, xs = np.nonzero(lab == i)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        bw, bh = x1 - x0, y1 - y0
        if max(bw, bh) > 5 * min(bw, bh): continue     # 布のふちなど細長いものは除外
        comps.append({"id": i, "box": (x0, y0, x1, y1), "area": int(ar), "c": ((x0 + x1) / 2, (y0 + y1) / 2), "touch": bool(ar > med * 2.4)})
    # 読み順（上の段→左から右）
    rh = float(np.median([c["box"][3] - c["box"][1] for c in comps])) if comps else 1
    comps.sort(key=lambda c: (round(c["c"][1] / rh), c["c"][0]))
    lab_full = np.asarray(Image.fromarray(lab.astype(np.int32), mode="I").resize((w, h), Image.NEAREST))
    for c in comps:
        c["lab_full"] = lab_full
    return g, comps, (sw, sh), score, thr


def cut(g, score, thr, comp, size, pad_s=2):
    sw_ratio = g.width / (g.width // LAB_DIV)
    x0, y0, x1, y1 = comp["box"]
    X0 = max(0, int(x0 * sw_ratio) - 14); Y0 = max(0, int(y0 * sw_ratio) - 14)
    X1 = min(g.width, int(x1 * sw_ratio) + 14); Y1 = min(g.height, int(y1 * sw_ratio) + 14)
    region = comp["lab_full"][Y0:Y1, X0:X1] == comp["id"]
    sc = score[Y0:Y1, X0:X1]
    alpha = region & (sc > thr)
    alpha = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))) > 127
    # 透明アクリルなど縁が薄いものの欠けを、近くの塊どうしをつないで補う
    kk = int(max(5, min(alpha.shape) * 0.07)) | 1
    am0 = Image.fromarray((alpha * 255).astype(np.uint8))
    closed = np.asarray(am0.filter(ImageFilter.MaxFilter(kk)).filter(ImageFilter.MinFilter(kk))) > 127
    alpha = closed & (comp["lab_full"][Y0:Y1, X0:X1] == comp["id"])
    alpha = fill_small_holes(alpha, sc, thr)
    # 縁の布色のにじみを取る（縁の細い帯の中で、背景に近い色のところを透明にする）
    er = np.asarray(Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(9))) > 127
    alpha = er | (alpha & (sc > thr * 1.1))
    am = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * pad_s + 1)).filter(ImageFilter.GaussianBlur(1.2))
    crop = g.crop((X0, Y0, X1, Y1)).convert("RGBA"); crop.putalpha(am)
    bb = crop.getbbox()
    if bb: crop = crop.crop(bb)
    longest = max(crop.size)
    if longest != size:
        k = size / longest; crop = crop.resize((max(1, round(crop.width * k)), max(1, round(crop.height * k))), Image.LANCZOS)
    return enhance(crop), longest


def ring_rotation(im):
    """取り付け用の輪（細く出っ張った所）が上に来るよう、時計回りに何度回すか(0/90/180/270)を推定する。
    4辺のふちの帯のうち「いちばん質量が少ない辺」を輪のある側とみなす（自信がなければ0）"""
    a = np.asarray(im.split()[3]) > 128
    h, w = a.shape; bh, bw = max(2, int(h * .13)), max(2, int(w * .13))
    mass = {"top": a[:bh].sum(), "bottom": a[-bh:].sum(), "left": a[:, :bw].sum(), "right": a[:, -bw:].sum()}
    opp = {"top": "bottom", "bottom": "top", "left": "right", "right": "left"}
    side = min(mass, key=mass.get)
    if mass[side] < 0.55 * mass[opp[side]]:
        return {"top": 0, "right": 270, "bottom": 180, "left": 90}[side]
    return 0


def rotate_cw(im, deg):
    return im if not deg else im.rotate(-deg, expand=True, resample=Image.BICUBIC)


def match(A, B, tol):
    """表と裏のチャームを位置でペアにする。カメラが動いて拡大・回転・移動していても、
    全体の相似変換を推定して合わせる（2点ずつ組み合わせて、一番多く重なる変換を採用）"""
    if not A or not B: return {}
    ca = np.array([c["c"] for c in A], dtype=float); cb = np.array([c["c"] for c in B], dtype=float)
    za = ca[:, 0] + 1j * ca[:, 1]; zb = cb[:, 0] + 1j * cb[:, 1]
    best, bT = -1, (1 + 0j, 0j)
    idx = [(i, j) for i in range(len(A)) for j in range(len(B))]
    cand = [(1 + 0j, zb[j] - za[i]) for i, j in idx]                       # 平行移動のみ
    for i1 in range(len(A)):
        for i2 in range(i1 + 1, len(A)):
            if abs(za[i2] - za[i1]) < tol * 2: continue
            for j1 in range(len(B)):
                for j2 in range(len(B)):
                    if j1 == j2 or abs(zb[j2] - zb[j1]) < tol * 2: continue
                    m = (zb[j2] - zb[j1]) / (za[i2] - za[i1])
                    if not 0.6 < abs(m) < 1.7: continue
                    cand.append((m, zb[j1] - m * za[i1]))
    if len(cand) > 60000: cand = [cand[k] for k in np.random.default_rng(0).choice(len(cand), 60000, replace=False)]
    for m, t in cand:
        d = np.abs((m * za + t)[:, None] - zb[None, :])
        sc = int((d.min(axis=1) < tol).sum())
        if sc > best: best, bT = sc, (m, t)
    m, t = bT
    d = np.abs((m * za + t)[:, None] - zb[None, :])
    pairs, used = {}, set()
    for i, j in sorted(((i, int(d[i].argmin())) for i in range(len(A))), key=lambda p: d[p[0], p[1]]):
        if d[i, j] < tol and j not in used: pairs[i] = j; used.add(j)
    return pairs if len(pairs) >= 2 else {}


def main():
    ap = argparse.ArgumentParser(description="1枚の写真から複数のチャームを切り出す（表裏ペア対応）")
    ap.add_argument("image"); ap.add_argument("--back", help="裏面の写真（同じ位置で撮ったもの）")
    ap.add_argument("-o", "--out", default="charms_out"); ap.add_argument("--prefix", default="charm")
    ap.add_argument("--bg", choices=["border", "local"], default="border")
    ap.add_argument("--sensitivity", type=float, default=1.0, help="大きいほど背景を広く除外。既定1.0")
    ap.add_argument("--merge", type=int, default=6, help="1個の部品をつなげる距離。既定3")
    ap.add_argument("--min-area", type=float, default=0.15, help="中央値の面積に対する最小比。既定0.15")
    ap.add_argument("--hang-up", action="store_true", help="輪（取り付け側）が上になるよう自動で回転（推定。ずれたものは手で直す）")
    ap.add_argument("--size", type=int, default=640, help="出力PNGの長辺(px)。既定640")
    ap.add_argument("--match-tol", type=float, default=22, help="表裏ペアの位置許容(px, 縮小後)。既定22")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    g, comps, _, score, thr = detect(a.image, a)[:5] if False else (lambda r: (r[0], r[1], r[2], r[3], r[4]))(detect(a.image, a))
    if not comps: sys.exit("チャームが見つかりませんでした。--sensitivity を下げるか --bg local を試してください。")
    back = None
    if a.back:
        gb, cb, _, sb, tb = (lambda r: (r[0], r[1], r[2], r[3], r[4]))(detect(a.back, a))
        pairs = match(comps, cb, a.match_tol)
        back = (gb, cb, sb, tb, pairs)

    manifest = []; pv = g.copy(); dr = ImageDraw.Draw(pv); lw = max(2, g.width // 500)
    sizes = []
    for idx, c in enumerate(comps, 1):
        im, longest = cut(g, score, thr, c, a.size); name = f"{a.prefix}-{idx:03d}.png"
        rot = ring_rotation(im) if a.hang_up else 0
        im = rotate_cw(im, rot); im.save(os.path.join(a.out, name), optimize=True); sizes.append(longest)
        rec = {"file": name, "px": int(longest), "rot": rot, "check": "touching?" if c["touch"] else ""}
        if back and (idx - 1) in back[4]:
            cbk = back[1][back[4][idx - 1]]
            imb, _ = cut(back[0], back[2], back[3], cbk, a.size)
            nb = f"{a.prefix}-{idx:03d}-b.png"; imb = rotate_cw(imb, rot); imb.save(os.path.join(a.out, nb), optimize=True); rec["back"] = nb
        elif back: rec["back"] = None
        x0, y0, x1, y1 = [v * (g.width / (g.width // LAB_DIV)) for v in c["box"]]
        col = (255, 60, 60) if c["touch"] else ((40, 200, 120) if rec.get("back", True) else (255, 170, 0))
        dr.rectangle([x0, y0, x1, y1], outline=col, width=lw); dr.text((x0 + 4, y0 + 2), str(idx), fill=col)
        manifest.append(rec)
    med = float(np.median(sizes))
    for rec, s in zip(manifest, sizes): rec["scale"] = round(max(0.55, min(1.4, s / med)), 2)
    json.dump(manifest, open(os.path.join(a.out, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    pv.thumbnail((1600, 1600)); pv.save(os.path.join(a.out, "preview.jpg"), quality=85)
    print(f"切り出し: {len(manifest)}個 → {a.out}/")
    if back: print(f"裏面ペア: {sum(1 for m in manifest if m.get('back'))}/{len(manifest)}（橙枠=裏が見つからなかった）")
    fl = [m["file"] for m in manifest if m["check"]]
    if fl: print("要確認（赤枠・くっついた可能性）:", ", ".join(fl))


if __name__ == "__main__":
    main()
