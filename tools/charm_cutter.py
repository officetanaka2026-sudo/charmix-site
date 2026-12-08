#!/usr/bin/env python3
"""
charm_cutter.py — 1枚の写真に並べたチャーム（50個前後）を自動で見つけて、
1個ずつ透明背景のPNGに切り出すツール。

使い方:
  pip install pillow numpy
  python3 tools/charm_cutter.py 写真.jpg -o buffet/charms/new --prefix ch
  → ch-001.png, ch-002.png ... と manifest.json、確認用の preview.jpg が出ます

撮影のコツ（精度が一番上がる順）:
  1. 無地の背景（白・グレー・黒のどれか1色。つや消しの紙や布）
  2. チャーム同士を指1本ぶん離して並べる（くっつくと1個扱いになります）
  3. 真上から、影がやわらかい光で
  4. 背景と同じ色のチャームが多い時は、背景色を変えて撮り直す
"""
import argparse, json, os, sys
from collections import deque
import numpy as np
from PIL import Image, ImageFilter, ImageDraw


def estimate_background(arr):
    """写真の外周（ふち）の色の中央値を背景色とする"""
    h, w, _ = arr.shape
    m = max(4, min(h, w) // 40)
    border = np.concatenate([
        arr[:m].reshape(-1, 3), arr[-m:].reshape(-1, 3),
        arr[:, :m].reshape(-1, 3), arr[:, -m:].reshape(-1, 3)])
    return np.median(border, axis=0)


def otsu(values, bins=256):
    hist, edges = np.histogram(values, bins=bins, range=(0, values.max() + 1e-6))
    hist = hist.astype(float)
    total = hist.sum()
    sum_all = (hist * np.arange(bins)).sum()
    wb = sb = 0.0
    best, thr = -1, 0
    for i in range(bins):
        wb += hist[i]
        if wb == 0:
            continue
        wf = total - wb
        if wf == 0:
            break
        sb += i * hist[i]
        between = wb * wf * (sb / wb - (sum_all - sb) / wf) ** 2
        if between > best:
            best, thr = between, i
    return edges[thr + 1]


def score_map(img):
    """背景色からの違い（大きいほどチャームっぽい）。影・同系色の薄いチャームも拾えるよう明るさの差も使う"""
    arr = np.asarray(img.convert("RGB")).astype(np.float32)
    bg = estimate_background(arr)
    diff = np.sqrt(((arr - bg) ** 2).sum(axis=2))
    # 色味の差（影は色味が変わらず暗いだけなので、影を拾いにくい）
    lum_bg = bg.mean()
    lum = arr.mean(axis=2)
    chroma = np.sqrt((((arr - lum[..., None]) - (bg - lum_bg)) ** 2).sum(axis=2))
    return diff, chroma


def label(mask):
    """4近傍の連結成分ラベリング（numpyのみ・前景ピクセルだけBFS）"""
    h, w = mask.shape
    labels = np.zeros((h, w), dtype=np.int32)
    ys, xs = np.nonzero(mask)
    n = 0
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if labels[y0, x0]:
            continue
        n += 1
        labels[y0, x0] = n
        dq = deque([(y0, x0)])
        while dq:
            y, x = dq.popleft()
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not labels[ny, nx]:
                    labels[ny, nx] = n
                    dq.append((ny, nx))
    return labels, n


def main():
    ap = argparse.ArgumentParser(description="1枚の写真から複数のチャームを切り出す")
    ap.add_argument("image")
    ap.add_argument("-o", "--out", default="charms_out")
    ap.add_argument("--prefix", default="charm")
    ap.add_argument("--sensitivity", type=float, default=1.0,
                    help="大きいほど背景を広く除外（小さいほど薄い色も拾う）。既定1.0")
    ap.add_argument("--merge", type=int, default=6,
                    help="1つのチャームの部品をつなげる距離(px, 縮小後)。既定6")
    ap.add_argument("--min-area", type=float, default=0.15,
                    help="中央値の面積に対する最小比。これ未満はゴミとして捨てる。既定0.15")
    ap.add_argument("--pad", type=int, default=12, help="切り出しの余白(px, 元画像)")
    ap.add_argument("--size", type=int, default=512, help="出力PNGの長辺(px)。既定512")
    ap.add_argument("--work", type=int, default=900, help="解析用の縮小サイズ(長辺)。既定900")
    a = ap.parse_args()

    img = Image.open(a.image)
    img = img.convert("RGB")
    W, H = img.size
    scale = min(1.0, a.work / max(W, H))
    small = img.resize((max(1, int(W * scale)), max(1, int(H * scale))), Image.LANCZOS)
    small = small.filter(ImageFilter.GaussianBlur(1.2))

    score, chroma = score_map(small)
    # 検出は低めのしきい値（白・灰色などの薄いチャームも見つける）
    fg = score > max(7.0, 0.3 * otsu(score)) * a.sensitivity
    # 小さなノイズを消してから、近い部品を1個にまとめる
    m = Image.fromarray((fg * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    k = a.merge * 2 + 1
    merged = np.asarray(m.filter(ImageFilter.MaxFilter(k))) > 127
    lab, n = label(merged)
    if n == 0:
        sys.exit("チャームが見つかりませんでした。--sensitivity を下げてみてください。")

    areas = np.bincount(lab.ravel(), minlength=n + 1)[1:]
    med = float(np.median(areas[areas > 0]))
    keep = [i + 1 for i, ar in enumerate(areas) if ar >= med * a.min_area]
    # 写真のふちに接する成分（背景のムラ・影）は除外
    h, w = lab.shape
    edge_ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])).tolist())
    keep = [i for i in keep if i not in edge_ids]

    # 読み順（上の段→左から右）に並べる
    boxes = {}
    for i in keep:
        ys, xs = np.nonzero(lab == i)
        boxes[i] = (xs.min(), ys.min(), xs.max(), ys.max(), len(xs))
    row_h = np.median([b[3] - b[1] for b in boxes.values()]) or 1
    order = sorted(keep, key=lambda i: (round(((boxes[i][1] + boxes[i][3]) / 2) / row_h), boxes[i][0]))

    os.makedirs(a.out, exist_ok=True)
    score_full = np.asarray(Image.fromarray(score.astype(np.float32), mode="F").resize((W, H), Image.BILINEAR))
    lab_full = np.asarray(Image.fromarray(lab.astype(np.int32), mode="I").resize((W, H), Image.NEAREST))
    manifest, preview = [], img.copy()
    dr = ImageDraw.Draw(preview)
    big_limit = med * 2.2
    chroma_full = np.asarray(Image.fromarray(chroma.astype(np.float32), mode="F").resize((W, H), Image.BILINEAR))
    chroma_thr = max(12.0, 0.5 * otsu(chroma))
    inv = 1.0 / scale
    for idx, i in enumerate(order, 1):
        x0, y0, x1, y1, area = boxes[i]
        X0 = max(0, int(x0 * inv) - a.pad); Y0 = max(0, int(y0 * inv) - a.pad)
        X1 = min(W, int((x1 + 1) * inv) + a.pad); Y1 = min(H, int((y1 + 1) * inv) + a.pad)
        region = (lab_full[Y0:Y1, X0:X1] == i)
        sc = score_full[Y0:Y1, X0:X1]
        weak = False
        # まず「色味が背景と違う所」を本体とする（影は色味が同じなので入りにくい）
        alpha = region & (chroma_full[Y0:Y1, X0:X1] > chroma_thr)
        if alpha.sum() < 0.35 * region.sum():
            # 白・灰色など背景と同系色のチャーム：明暗の差が強い芯の部分だけを本体とする
            vals = sc[region]
            alpha = region & (sc > 0.7 * float(np.percentile(vals, 95)))
            if alpha.sum() < 0.45 * region.sum():
                alpha = region  # 切り分けに失敗：影ごと全体を残す（欠けるよりまし）
                weak = True
        # 縁をなめらかに（ギザギザ防止）
        am = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(1.5))
        crop = img.crop((X0, Y0, X1, Y1)).convert("RGBA")
        crop.putalpha(am)
        bb = crop.getbbox()
        if bb:
            crop = crop.crop(bb)
        crop.thumbnail((a.size, a.size), Image.LANCZOS)
        name = f"{a.prefix}-{idx:03d}.png"
        crop.save(os.path.join(a.out, name))
        flag = "touching?" if area > big_limit else ("shadow?" if weak else "")
        manifest.append({"file": name, "w": crop.width, "h": crop.height,
                         "box": [X0, Y0, X1, Y1], "check": flag})
        col = (255, 60, 60) if flag else (40, 200, 120)
        dr.rectangle([X0, Y0, X1, Y1], outline=col, width=max(2, W // 400))
        dr.text((X0 + 4, Y0 + 2), str(idx), fill=col)
    with open(os.path.join(a.out, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)
    preview.thumbnail((1600, 1600))
    preview.save(os.path.join(a.out, "preview.jpg"), quality=85)
    flagged = [m["file"] for m in manifest if m["check"]]
    print(f"切り出し: {len(manifest)}個 → {a.out}/")
    if flagged:
        print("要確認（赤枠・くっつき/影が残った可能性）:", ", ".join(flagged), "→ 離して撮り直すか手で分けてください")


if __name__ == "__main__":
    main()
