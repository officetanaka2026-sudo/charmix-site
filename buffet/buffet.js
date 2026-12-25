(function () {
  var CFG = window.CHARMIX_BUFFET, CHARMS = window.CHARMIX_CHARMS || [];
  var $ = function (s) { return document.querySelector(s); };
  var yen = function (n) { return "¥" + n.toLocaleString("ja-JP"); };
  var state = { step: 1, base: null, picked: [], metal: "silver" };
  // 見た目の差し替え用（buffet-next.html が window.CHARMIX_THEME で色を渡す。通常ページは今までの色のまま）
  var THEME = window.CHARMIX_THEME || {}, SOFT = THEME.soft || "#F5F4F2", PAPER = null;
  if (THEME.paper) { PAPER = new Image(); PAPER.src = THEME.paper; }
  function emit(name, detail) { document.dispatchEvent(new CustomEvent("bf:" + name, { detail: detail })); }
  var charmById = {}; CHARMS.forEach(function (c) { charmById[c.id] = c; });
  var face = {};   // face[id] = 1 なら裏を見せる（裏の写真があるチャームのみ）

  // ===== mobile menu / footer =====
  $(".menu-toggle").addEventListener("click", function () {
    this.setAttribute("aria-expanded", document.body.classList.toggle("menu-open"));
  });
  $("#year").textContent = new Date().getFullYear();
  if (window.CHARMIX_INFO && CHARMIX_INFO.contact) document.querySelectorAll(".js-contact").forEach(function (a) { a.href = CHARMIX_INFO.contact; });

  // ===== geometry (canvas logical size 800 x 1000) =====
  var NOTRAY = false, W = 800, H = 494, BASE_H = 410, TRAY_Y = 416, VERT = false, TRAY_S = .42;   // 上：ベース、下：トレー（8枠）
  var METAL = { gold: { dark: "#A8832A", light: "#EBD684" }, silver: { dark: "#7D8087", light: "#E4E6EA" } };
  function baseDef(id) { return CFG.bases.filter(function (b) { return b.id === id; })[0]; }

  var CARAB = { "carabiner-s": { cw: 64, ch: 104, bar: 400 }, "carabiner-l": { cw: 104, ch: 170, bar: 560 } };
  // 写真のベース：画面(800x600)の中での置き場所と、チャームをつける位置
  var PHOTO = {
    "bracelet":    { x: 40,  y: 36,  w: 720, src: "stage-bracelet" },   // ちょっと湾曲した画像
    "carabiner-s": { x: 0, y: 16, h: 440, vertical: true },             // 一個前の画面と同じ画像を縦置き
    "carabiner-l": { x: 0, y: 16, h: 440, vertical: true }
  };
  var photoImg = {};
  function loadPhoto(id) {
    if (photoImg[id]) return photoImg[id];
    var P = PHOTO[id], im = new Image();
    im.onload = function () {
      if (P.vertical) {   // 横向きの画像を90度回して、金具を上にする
        var cv = document.createElement("canvas"); cv.width = im.naturalHeight; cv.height = im.naturalWidth;
        var cx = cv.getContext("2d"); cx.translate(cv.width / 2, cv.height / 2); cx.rotate(Math.PI / 2); cx.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight / 2);
        photoImg[id] = cv;
      }
      if (window.__photoLoaded) window.__photoLoaded();
    };
    im.src = "buffet/bases/" + (P.src || id) + ".webp"; photoImg[id] = im; return im;
  }
  function photoRect(id) {
    var P = PHOTO[id], im = photoImg[id], iw = im && (im.naturalWidth || im.width), ih = im && (im.naturalHeight || im.height);
    var ar = iw ? iw / ih : { "bracelet": 2.95, "carabiner-s": 1 / 6.03, "carabiner-l": 1 / 5.48 }[id];
    var w = P.w || P.h * ar, h = P.h || P.w / ar;
    return { x: P.vertical ? (W - 120) / 2 - w / 2 : P.x, y: P.y, w: w, h: h };
  }
  // ブレスレット画像のチェーン中心線（横位置u → 縦位置の割合）
  var BR_LINE = [[.1,.40],[.144,.483],[.188,.595],[.232,.673],[.276,.736],[.32,.797],[.364,.853],[.408,.894],[.452,.922],[.496,.937],[.54,.942],[.584,.934],[.628,.91],[.672,.874],[.716,.823],[.76,.764],[.804,.698],[.848,.615],[.892,.498],[.936,.355],[.98,.21]];
  function braceY(u) { for (var i = 1; i < BR_LINE.length; i++) { if (u <= BR_LINE[i][0]) { var a = BR_LINE[i - 1], b = BR_LINE[i], f = (u - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; } } return BR_LINE[BR_LINE.length - 1][1]; }
  function geometry(id, n) {
    var slots = [], i, r = photoRect(id), t, x, y;
    for (i = 0; i < n; i++) {
      t = (i + .5) / n;
      if (id === "bracelet") {               // 弓なり：端が高く、真ん中が低い
        var u = .17 + (.96 - .17) * t; x = r.x + r.w * u; y = r.y + r.h * braceY(u);
        slots.push({ x: x, y: y + 6, by: y, bx: x, a0: (n / 2 - .5 - i) / (n / 2) * .38 });
      } else {                               // 縦に垂れるチェーン：左右交互につける
        var v = .36 + (.96 - .36) * t, yy = r.y + r.h * v, cx = r.x + r.w / 2;
        slots.push({ x: cx + (i % 2 ? 12 : -12), y: yy + 8, by: yy, bx: cx, a0: i % 2 ? -.62 : .62 });
      }
    }
    return slots;
  }

  function drawChainLine(ctx, pts, metal, gap) {
    var m = METAL[metal];
    var acc = 0, last = pts[0], k = 0;
    for (var i = 1; i < pts.length; i++) {
      var p = pts[i], dx = p.x - last.x, dy = p.y - last.y, d = Math.hypot(dx, dy);
      acc += d;
      if (acc >= (gap || 15)) {
        acc = 0; k++;
        var ang = Math.atan2(dy, dx);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang + (k % 2 ? 0 : Math.PI / 2 * 0));
        ctx.beginPath(); ctx.ellipse(0, 0, 11, k % 2 ? 4.5 : 3, 0, 0, Math.PI * 2);
        ctx.lineWidth = 3.4; ctx.strokeStyle = m.dark; ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = m.light; ctx.stroke();
        ctx.restore();
      }
      last = p;
    }
  }
  var ctx; // set per draw (stage or preview)

  // 丸カン：チェーンの点(x1,y1)とチャームの輪(x2,y2)を通す金属の輪
  function jumpRing(c, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), a = Math.atan2(dy, dx), rr0 = 3.6, long = Math.max(L / 2 + rr0, rr0);
    c.save(); c.translate((x1 + x2) / 2, (y1 + y2) / 2); c.rotate(L < 1 ? 0 : a);
    c.beginPath(); c.ellipse(0, 0, long, rr0, 0, 0, Math.PI * 2);
    c.lineWidth = 3.2; c.strokeStyle = "rgba(0,0,0,.22)"; c.stroke();            // 影
    var g = c.createLinearGradient(0, -rr0, 0, rr0);
    g.addColorStop(0, "#BEC0C2"); g.addColorStop(.4, "#8E9092"); g.addColorStop(.6, "#5E6063"); g.addColorStop(1, "#A4A6A9");
    c.lineWidth = 2.2; c.strokeStyle = g; c.stroke();
    c.beginPath(); c.ellipse(0, 0, long, rr0, 0, Math.PI * 1.08, Math.PI * 1.62);
    c.lineWidth = 1; c.strokeStyle = "rgba(225,227,229,.55)"; c.stroke();         // ハイライト
    c.restore();
  }

  function drawBase(c, id, n, metal, opts) {
    ctx = c; opts = opts || {};
    var m = METAL[metal], slots = geometry(id, n), pts = [], i;
    if (!opts.preview && PHOTO[id]) {
      var im = loadPhoto(id), r = photoRect(id);
      if (im.width && (im.complete !== false)) c.drawImage(im, r.x, r.y, r.w, r.h);
      slots.forEach(function (s, j) {
        if (opts.used && opts.used[j]) { jumpRing(c, s.bx, s.by, s.x, s.y + 5); return; }   // チャームがついている：丸カンでチェーンにつなぐ
        if (opts.noDots) return;
        c.beginPath(); c.arc(s.bx, s.by, 4.5, 0, 7);
        c.fillStyle = opts.hot === j ? "#1A1A1A" : "rgba(255,255,255,.95)"; c.fill();
        c.lineWidth = 2; c.strokeStyle = opts.hot === j ? "#1A1A1A" : "#9A9DA4"; c.stroke();
      });
      return;
    }
    if (id === "bracelet") {
      ctx.strokeStyle = "#D5D3CF"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(70, 150); ctx.lineTo(730, 150); ctx.stroke();
      [100, 700].forEach(function (x) { ctx.beginPath(); ctx.moveTo(x, 150); ctx.lineTo(x, 214); ctx.stroke(); });
      for (i = 0; i <= 80; i++) { var t = i / 80; pts.push({ x: 100 + 600 * t, y: 220 + 4 * 150 * t * (1 - t) }); }
      drawChainLine(c, pts, metal);
      [100, 700].forEach(function (x) { ctx.beginPath(); ctx.arc(x, 220, 12, 0, 7); ctx.lineWidth = 5; ctx.strokeStyle = m.dark; ctx.stroke(); });
    } else {
      var cb = CARAB[id], top = 80, x0 = 400 - cb.cw / 2;
      ctx.lineJoin = "round";
      rr(ctx, x0, top, cb.cw, cb.ch, cb.cw / 2); ctx.lineWidth = 10; ctx.strokeStyle = m.dark; ctx.stroke();
      ctx.lineWidth = 2.4; ctx.strokeStyle = m.light; ctx.stroke();
      // ゲート（開閉部）
      ctx.fillStyle = "#F5F4F2"; ctx.fillRect(x0 + cb.cw - 8, top + cb.ch * .38, 16, cb.ch * .22);
      ctx.fillStyle = m.dark; rr(ctx, x0 + cb.cw - 10, top + cb.ch * .36, 8, cb.ch * .26, 3); ctx.fill();
      for (i = 0; i <= 50; i++) pts.push({ x: 400, y: top + cb.ch + 6 + (i / 50) * (332 - top - cb.ch - 6) });
      drawChainLine(c, pts, metal);
      var g = ctx.createLinearGradient(0, 322, 0, 346);
      g.addColorStop(0, m.light); g.addColorStop(1, m.dark);
      ctx.fillStyle = g; rr(ctx, 400 - cb.bar / 2, 322, cb.bar, 18, 9); ctx.fill();
    }
    slots.forEach(function (s) {
      if (s.y > s.by) { var dp = []; for (var q = 0; q <= 8; q++) dp.push({ x: s.x, y: s.by + (s.y - s.by) * q / 8 }); drawChainLine(c, dp, metal, 12); }
    });
    if (!opts.preview) {
      slots.forEach(function (s, j) {
        ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, 7);
        ctx.fillStyle = opts.hot === j ? "#1A1A1A" : "rgba(255,255,255,.9)"; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = opts.hot === j ? "#1A1A1A" : m.dark; ctx.stroke();
      });
    }
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }


  // ===== STEP 1: choose base =====
  Object.keys(PHOTO).forEach(function (k) { loadPhoto(k); });
  var LAYOUT = (new URLSearchParams(location.search).get("layout") || "").toLowerCase();
  if (LAYOUT) document.documentElement.setAttribute("data-layout", LAYOUT);
  var basesEl = $("#bases");
  var GROUPS = [
    { key: "keychain", en: "KEYCHAIN", ja: "キーチェーン", ids: ["carabiner-s", "carabiner-l"] }
    // ブレスレットはチャームの写真がそろうまで本番では出さない（コードは残してある）。出すときは次の行を戻す:
    // , { key: "bracelet", en: "BRACELET", ja: "ブレスレット", ids: ["bracelet"] }
  ];
  GROUPS.forEach(function (g) {
    var sec = document.createElement("div"); sec.className = "bf-group bf-group-" + g.key;
    sec.innerHTML = '<p class="bf-gen">' + g.en + '</p><div class="bf-grow"></div>';
    var row = sec.querySelector(".bf-grow");
    g.ids.forEach(function (id) {
      var b = CFG.bases.filter(function (x) { return x.id === id; })[0]; if (!b) return;
      var tall = id !== "bracelet", CW = tall ? 600 : 1200, CH = tall ? 800 : 520;
      var el = document.createElement("button");
      el.className = "bf-base " + (tall ? "is-tall" : "is-wide");
      el.innerHTML = '<canvas width="' + CW + '" height="' + CH + '"></canvas>' + (tall ? '<p class="n">' + b.name + "</p>" : ""); el.setAttribute("aria-label", b.name + " " + b.ja);
      var cv = el.querySelector("canvas"), c = cv.getContext("2d");
      if (LAYOUT !== "c") { c.fillStyle = THEME.card || SOFT; c.fillRect(0, 0, CW, CH); }
      var ph = new Image(); ph.onload = function () {   // 実写真（背景を切り抜いたもの）
        if (LAYOUT !== "c") { c.fillStyle = THEME.card || SOFT; c.fillRect(0, 0, CW, CH); }
        if (tall) {   // カラビナは縦置き（金具を上に）
          var k = Math.min((CH - 90) / ph.width, (CW - 120) / ph.height), w = ph.width * k, h = ph.height * k;
          c.save(); c.translate(CW / 2, CH / 2); c.rotate(Math.PI / 2); c.drawImage(ph, -w / 2, -h / 2, w, h); c.restore();
        } else {
          var k2 = Math.min((CW - 120) / ph.width, (CH - 60) / ph.height), w2 = ph.width * k2, h2 = ph.height * k2;
          c.drawImage(ph, (CW - w2) / 2, (CH - h2) / 2, w2, h2);
        }
      };
      ph.src = "buffet/bases/" + b.id + ".webp";
      el.addEventListener("click", function () { selectBase(b.id); });
      row.appendChild(el);
    });
    basesEl.appendChild(sec);
  });
  function selectBase(id) {
    var changed = state.base !== id;
    state.base = id; var cap = baseDef(id).capacity;
    if (changed) { state.picked = []; face = {}; if (E.ready) E.setBase(); }
    renderShelf(); renderCount();
    go(2);
  }

  // ===== 3D：輪郭から厚み付きのチャームを作る =====
  var THREE = null, threeP = import("./vendor/three.module.min.js").then(function (m) { THREE = m; return m; });
  var texCache = {}, geoCache = {};
  function charmDims(id) {
    var c = charmById[id], sh = c.shape || { w: 100, h: 100 }, k = (c.scale || 1) * 100 / Math.max(sh.w, sh.h);
    return { w: sh.w * k, h: sh.h * k };
  }
  function tex(url) {
    if (!texCache[url]) { var t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache[url] = t; }
    return texCache[url];
  }
  function mkShape(sh, w, h) {
    var s = new THREE.Shape();
    sh.outer.forEach(function (p, i) { var x = (p[0] - .5) * w, y = (.5 - p[1]) * h; if (i) s.lineTo(x, y); else s.moveTo(x, y); });
    (sh.holes || []).forEach(function (hp) {
      var path = new THREE.Path();
      hp.forEach(function (p, i) { var x = (p[0] - .5) * w, y = (.5 - p[1]) * h; if (i) path.lineTo(x, y); else path.moveTo(x, y); });
      s.holes.push(path);
    });
    return s;
  }
  // 中心が原点の3Dチャーム（表の板・裏の板・側面）
  function buildCharm(id) {
    var c = charmById[id], d = charmDims(id), t = Math.max(3, (c.thick || .07) * Math.max(d.w, d.h));
    var key = id + ":" + d.w.toFixed(1);
    if (!geoCache[key]) {
      var shape = mkShape(c.shape, d.w, d.h);
      var fg = new THREE.ShapeGeometry(shape), pos = fg.attributes.position, uv = fg.attributes.uv, bg = null;
      for (var i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / d.w + .5, pos.getY(i) / d.h + .5);
      bg = fg.clone(); var uvb = bg.attributes.uv;
      for (var j = 0; j < uvb.count; j++) uvb.setX(j, 1 - uvb.getX(j));
      var sg = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 1 }); sg.translate(0, 0, -t / 2);
      geoCache[key] = { fg: fg, bg: bg, sg: sg };
    }
    var G = geoCache[key], grp = new THREE.Group();
    var fm = new THREE.MeshBasicMaterial({ map: tex(c.file), transparent: true, alphaTest: .35 });
    var bm = new THREE.MeshBasicMaterial({ map: tex(c.back || c.file), transparent: true, alphaTest: .35, color: c.back ? 0xffffff : 0xb9b9b9 });
    var front = new THREE.Mesh(G.fg, fm); front.position.z = t / 2 + .3;
    var back = new THREE.Mesh(G.bg, bm); back.rotation.y = Math.PI; back.position.z = -t / 2 - .3;
    var side = new THREE.Mesh(G.sg, [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshStandardMaterial({ color: c.edge || "#666", roughness: .55, metalness: .15 })]);
    grp.add(side, front, back);
    return grp;
  }
  function addLights(scene) {
    scene.add(new THREE.AmbientLight(0xffffff, 1.25));
    var dl = new THREE.DirectionalLight(0xffffff, 1.6); dl.position.set(-200, 300, 420); scene.add(dl);
  }

  // ===== メインのエンジン（トレーの中・MAKE画面で共用。1つの3D画面を移動して使う） =====
  // チャームの居場所：mode "slot"=チェーンについている / "tray"=トレーの枠に置いてある / "drag"=持っている
  var E = { ready: false, items: [], slotOwner: [], trayOwner: [], hot: null, running: false, mount: null, last: 0, drag: null };
  var bgCanvas = document.createElement("canvas"), SC = 1.5; bgCanvas.width = W * SC; bgCanvas.height = H * SC;
  var renderer, camera, scene, bgm, bgTex, ringMat, raycaster, ptr = { x: -999, y: -999, vx: 0, t: 0 };
  var tapInfo = { id: null, t: 0 };

  function wellsNow() {
    var n = E.trayOwner.length, out = [], i, step;
    if (VERT) { step = (H - 64) / Math.max(n, 1); for (i = 0; i < n; i++) out.push({ x: W - 58, y: 32 + step * (i + .5) }); }
    else { step = (W - 100) / Math.max(n, 1); for (i = 0; i < n; i++) out.push({ x: 50 + step * (i + .5), y: TRAY_Y + 38 }); }
    return out;
  }
  // ベースに合わせてトレーと画面の形を変える（ブレスレット＝横長のトレー、カラビナ＝縦長のトレー）
  function setLayout(id) {
    VERT = id !== "bracelet";
    if (VERT) { W = 620; H = 548; TRAY_S = .42; } else { W = 800; BASE_H = 410; TRAY_Y = 416; H = 494; TRAY_S = .42; }
    bgCanvas.width = W * SC; bgCanvas.height = H * SC; if (bgTex) bgTex.dispose();
    if (E.ready) {
      camera.right = W; camera.bottom = -H; camera.updateProjectionMatrix();
      bgm.geometry.dispose(); bgm.geometry = new THREE.PlaneGeometry(W, H); bgm.position.set(W / 2, -H / 2, -500);
      resizeEngine();
    }
    document.documentElement.style.setProperty("--bf-ar", (W / H).toFixed(3));
  }
  function inTray(p) { return VERT ? p.x >= W - 118 : p.y >= TRAY_Y - 10; }

  function initEngine() {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    var cv = renderer.domElement; cv.className = "bf-gl"; cv.setAttribute("aria-label", "チャームをベースにつける");
    camera = new THREE.OrthographicCamera(0, W, 0, -H, 1, 1500); camera.position.z = 300;
    scene = new THREE.Scene(); addLights(scene);
    bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace;
    bgm = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: bgTex }));
    bgm.position.set(W / 2, -H / 2, -500); scene.add(bgm);
    ringMat = new THREE.MeshStandardMaterial({ color: 0xa8832a, roughness: .35, metalness: .7 });
    raycaster = new THREE.Raycaster();
    cv.addEventListener("pointerdown", onDown); cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp); cv.addEventListener("pointercancel", onUp);
    cv.addEventListener("pointerleave", function () { ptr.t = 0; });
    new ResizeObserver(resizeEngine).observe(document.body);
    E.ready = true; window.__repaint = window.__photoLoaded = function () { if (E.slotOwner.length) paintBg(); };
  }
  function resizeEngine() {
    if (!E.ready || !E.mount) return;
    var w = E.mount.clientWidth; if (w < 50) return;
    renderer.setSize(w, Math.round(w * H / W), false);
    renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "auto";
  }
  function paintBg() {
    var c = bgCanvas.getContext("2d"), hot = E.hot;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = SOFT; c.fillRect(0, 0, bgCanvas.width, bgCanvas.height);
    if (PAPER && PAPER.naturalWidth) { var pk = Math.max(bgCanvas.width / PAPER.naturalWidth, bgCanvas.height / PAPER.naturalHeight); c.drawImage(PAPER, 0, 0, PAPER.naturalWidth * pk, PAPER.naturalHeight * pk); }
    c.setTransform(SC, 0, 0, SC, 0, 0);
    drawBase(c, state.base, baseDef(state.base).capacity, state.metal, { hot: hot && hot.t === "slot" ? hot.i : -1, used: E.slotOwner.map(function (o) { return !!o; }) });
    // トレー（置き場）
    if (!NOTRAY) {
    c.fillStyle = THEME.tray || "#FFFFFF"; if (VERT) rr(c, W - 112, 12, 100, H - 24, 16); else rr(c, 24, TRAY_Y, W - 48, 76, 16); c.fill();
    c.lineWidth = 2; c.strokeStyle = THEME.trayLine || "#E4E1DB"; c.stroke();
    wellsNow().forEach(function (w, i) {
      var on = hot && hot.t === "well" && hot.i === i;
      c.beginPath(); c.arc(w.x, w.y, 27, 0, 7); c.fillStyle = on ? (THEME.wellOn || "#E6E3DD") : (THEME.well || "#F3F1ED"); c.fill();
      c.lineWidth = on ? 3 : 1.5; c.strokeStyle = on ? "#1A1A1A" : (THEME.wellLine || "#E1DED8"); c.stroke();
    });
    }
    bgTex.needsUpdate = true;
    ringMat.color.set(METAL[state.metal].dark);
  }
  E.setBase = function () {
    setLayout(state.base);
    E.items.forEach(function (it) { scene.remove(it.g); }); E.items = [];
    var cap = baseDef(state.base).capacity; E.slotOwner = []; E.trayOwner = [];
    for (var i = 0; i < cap; i++) { E.slotOwner.push(null); E.trayOwner.push(null); }
    E.hot = null; paintBg();
  };
  E.attach = function (mount) {
    if (!E.ready) return;
    E.mount = mount; mount.appendChild(renderer.domElement);
    if (!E.slotOwner.length) E.setBase();
    resizeEngine(); paintBg(); E.start();
  };
  E.start = function () { if (E.running || !E.ready) return; E.running = true; E.last = performance.now(); requestAnimationFrame(loop); };
  E.stop = function () { E.running = false; };

  function slotsNow() { return geometry(state.base, E.slotOwner.length); }
  function freeOrder(owner, center) {
    var n = owner.length, mid = (n - 1) / 2, o = [];
    for (var i = 0; i < n; i++) o.push(i);
    if (center) o.sort(function (a, b) { return Math.abs(a - mid) - Math.abs(b - mid) || a - b; });
    return o.filter(function (i) { return !owner[i]; });
  }
  function nearestIn(list, owner, x, y, r, freeOnly, ignore) {
    var best = -1, bd = r;
    list.forEach(function (s, i) {
      if (freeOnly && owner[i] && owner[i] !== ignore) return;
      var d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function nearestSlot(x, y, r, freeOnly, ignore) { return nearestIn(slotsNow(), E.slotOwner, x, y, r, freeOnly, ignore); }
  function nearestWell(x, y, r, freeOnly, ignore) { return nearestIn(wellsNow(), E.trayOwner, x, y, r, freeOnly, ignore); }
  function toLogical(cx, cy) { var r = renderer.domElement.getBoundingClientRect(); return { x: (cx - r.left) * W / r.width, y: (cy - r.top) * H / r.height, inside: cx >= r.left - 8 && cx <= r.right + 8 && cy >= r.top - 8 && cy <= r.bottom + 8 }; }
  // 画面の点から「落とせる場所」を探す（上半分=チェーン、下=トレー）
  function dropTarget(p, ax, ay, ignore, freeOnly) {
    if (!p.inside) return null;
    if (inTray(p)) { var w = nearestWell(p.x, p.y, 90, freeOnly, ignore); return w >= 0 ? { t: "well", i: w } : null; }
    var s = nearestSlot(ax, ay, 170, freeOnly, ignore); return s >= 0 ? { t: "slot", i: s } : null;
  }
  function setHot(h) { var a = E.hot, same = (!a && !h) || (a && h && a.t === h.t && a.i === h.i); if (!same) { E.hot = h; paintBg(); } }
  E.hotAt = function (cx, cy) { var p = toLogical(cx, cy); setHot(dropTarget(p, p.x, p.y, null, true)); };
  E.clearHot = function () { setHot(null); };
  E.has = function (id) { return E.items.some(function (i) { return i.id === id; }); };

  // チャームを追加。opts.at = 画面座標（チェーンの上ならそこへ、トレーの上ならトレーへ）。なければトレーの空きへ
  E.add = function (id, opts) {
    opts = opts || {};
    var where = null;
    if (opts.at) { var p = toLogical(opts.at.x, opts.at.y); where = dropTarget(p, p.x, p.y, null, true); }
    if (!where && opts.toChain) { var fc = freeOrder(E.slotOwner, true); if (fc.length) where = { t: "slot", i: fc[0] }; }
    if (!where) { var fw = freeOrder(E.trayOwner, false); if (fw.length) where = { t: "well", i: fw[0] }; else { var fs = freeOrder(E.slotOwner, true); if (fs.length) where = { t: "slot", i: fs[0] }; } }
    if (!where) return false;
    var d = charmDims(id), grp = new THREE.Group(), inner = buildCharm(id);
    inner.position.y = -(10 + d.h / 2); grp.add(inner);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(8, 1.9, 8, 20), ringMat); ring.position.y = -3; grp.add(ring);
    var it = { id: id, g: grp, inner: inner, ring: ring, w: d.w, h: d.h, px: 0, py: 0, a: 0, av: 0, s: .5, ry: face[id] ? Math.PI : 0, ryT: face[id] ? Math.PI : 0, mode: "tray", slot: -1, well: -1, vx: 0 };
    grp.userData.item = it; inner.traverse(function (o) { o.userData.item = it; });
    E.items.push(it); scene.add(grp);
    placeAt(it, where.t, where.i);
    var tg = targetOf(it); it.px = tg.x; it.py = tg.y - (E.visibleNow() ? 170 : 0); applyItem(it);
    return true;
  };
  E.slotScreen = function (i) {
    var g = slotsNow()[i]; if (!g || !renderer) return null;
    var r = renderer.domElement.getBoundingClientRect(), it = E.slotOwner[i], h = it ? it.h : 60;
    return { x: r.left + g.x * r.width / W, y: r.top + (g.y + h * .5) * r.height / H };
  };
  E.visibleNow = function () { return E.mount && E.mount.offsetParent !== null && E.running; };
  function placeAt(it, t, i) {
    it.mode = t === "slot" ? "slot" : "tray";
    if (t === "slot") { it.slot = i; it.well = -1; E.slotOwner[i] = it; } else { it.well = i; it.slot = -1; E.trayOwner[i] = it; }
    if (E.ready && E.mount) paintBg();
    if (state.base) renderCount();
    if (state.step === 3 && state.base) { updateSummary(); renderTrayX(); }
  }
  function release(it) { if (it.slot >= 0 && E.slotOwner[it.slot] === it) E.slotOwner[it.slot] = null; if (it.well >= 0 && E.trayOwner[it.well] === it) E.trayOwner[it.well] = null; if (E.ready && E.mount) paintBg(); }
  function targetOf(it) {
    if (it.mode === "slot") { var g = slotsNow()[it.slot]; return { x: g.x, y: g.y, s: 1 }; }
    var w = wellsNow()[it.well]; return { x: w.x, y: w.y - (10 + it.h / 2) * TRAY_S, s: TRAY_S };
  }
  E.remove = function (it, animate) {
    release(it);
    E.items.splice(E.items.indexOf(it), 1);
    if (animate) { it.dying = 1; E.dying = (E.dying || []).concat([it]); } else scene.remove(it.g);
  };
  E.removeId = function (id) { E.items.filter(function (i) { return i.id === id; }).forEach(function (i) { E.remove(i, true); }); };
  E.toTrayAll = function () {                      // チェーンのチャームを全部トレーへ
    E.items.filter(function (i) { return i.mode === "slot"; }).forEach(function (it) {
      var fw = freeOrder(E.trayOwner, false); if (!fw.length) return;
      release(it); placeAt(it, "well", fw[0]); it.av += 3;
    });
  };
  E.autoAttach = function () {                     // トレーのチャームを、中央から順にチェーンへ
    E.items.filter(function (i) { return i.mode === "tray"; }).sort(function (a, b) { return a.well - b.well; }).forEach(function (it) {
      var fs = freeOrder(E.slotOwner, true); if (!fs.length) return;
      release(it); placeAt(it, "slot", fs[0]);
    });
  };
  E.flip = function (it) { it.ryT += Math.PI; if (charmById[it.id].back) face[it.id] = face[it.id] ? 0 : 1; syncShelf(); };

  function applyItem(it) {
    it.g.position.set(it.px, -it.py, it.mode === "drag" ? 60 : 4 + (it.mode === "slot" ? it.slot : it.well) * 2);
    it.g.rotation.z = -it.a; it.g.scale.setScalar(it.s); it.inner.rotation.y = it.ry;
    it.ring.visible = it.mode === "drag";
  }
  function stepItems(dt) {
    var SL = E.slotOwner.length ? slotsNow() : [];
    E.items.forEach(function (it) {
      var a0 = it.mode === "slot" && SL[it.slot] ? SL[it.slot].a0 || 0 : 0;
      var ox = it.px, t;
      if (it.mode === "drag") { t = { x: E.drag.x - E.drag.ox, y: E.drag.y - E.drag.oy, s: 1.1 }; var k = Math.min(1, dt * 28); it.px += (t.x - it.px) * k; it.py += (t.y - it.py) * k; }
      else { t = targetOf(it); var k2 = Math.min(1, dt * 12); it.px += (t.x - it.px) * k2; it.py += (t.y - it.py) * k2; }
      it.s += (t.s - it.s) * Math.min(1, dt * 12);
      it.ry += (it.ryT - it.ry) * Math.min(1, dt * 9);
      var ax = ((it.px - ox) / Math.max(dt, 1e-3) - (it.vx || 0)) / Math.max(dt, 1e-3);
      it.vx = (it.px - ox) / Math.max(dt, 1e-3);
      ax = Math.max(-9000, Math.min(9000, ax));
      var L = Math.max(46, it.h * .55), gr = 2600, kRest = it.mode === "tray" ? 80 : 0;
      it.av += (-(gr / L) * Math.sin(it.a - a0) - (ax / L) * Math.cos(it.a) - kRest * it.a - (it.mode === "tray" ? 12 : 2.4) * it.av) * dt; it.a += it.av * dt;
      if (it.a > 1.4) { it.a = 1.4; it.av *= -.3; } if (it.a < -1.4) { it.a = -1.4; it.av *= -.3; }
      applyItem(it);
    });
    (E.dying || []).forEach(function (it) { it.dying -= dt * 5; it.s = Math.max(0, it.dying); it.g.scale.setScalar(Math.max(.001, it.s)); if (it.dying <= 0) scene.remove(it.g); });
    E.dying = (E.dying || []).filter(function (i) { return i.dying > 0; });
    if (ptr.t && performance.now() - ptr.t < 60 && !E.drag) {
      E.items.forEach(function (it) {
        if (it.mode !== "slot") return;
        var d = Math.hypot(ptr.x - it.px, ptr.y - (it.py + it.h * .5)), R = it.h * .7 + 40;
        if (d < R) it.av += -ptr.vx * 0.0016 * (1 - d / R) * dt * 60;
      });
      ptr.vx *= .6;
    }
  }
  function loop(now) {
    if (!E.running) return;
    var dt = Math.min(1 / 30, (now - E.last) / 1000 || 1 / 60); E.last = now;
    stepItems(dt); renderer.render(scene, camera); requestAnimationFrame(loop);
  }

  function pickItem(cx, cy) {
    var r = renderer.domElement.getBoundingClientRect();
    raycaster.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    var hits = raycaster.intersectObjects(E.items.map(function (i) { return i.g; }), true);
    for (var i = 0; i < hits.length; i++) { var it = hits[i].object.userData.item; if (it) return it; }
    return null;
  }
  function sway(except) {
    E.items.forEach(function (o) { if (o.mode === "slot" && o !== except) o.av += (Math.random() < .5 ? -1 : 1) * (1.6 + Math.random() * 1.2); });
  }
  function onDown(e) {
    var it = pickItem(e.clientX, e.clientY); if (!it) { sway(); return; }
    sway(it);
    var p = toLogical(e.clientX, e.clientY);
    renderer.domElement.setPointerCapture(e.pointerId); renderer.domElement.classList.add("is-grab");
    E.drag = { it: it, x: p.x, y: p.y, ox: p.x - it.px, oy: p.y - it.py, sx: p.x, sy: p.y, t: performance.now(), from: { mode: it.mode, slot: it.slot, well: it.well } };
    release(it); it.mode = "drag"; e.preventDefault();
  }
  function onMove(e) {
    var p = toLogical(e.clientX, e.clientY), now = performance.now();
    if (ptr.t) ptr.vx = (p.x - ptr.x) / Math.max(1, now - ptr.t) * 1000;
    ptr.x = p.x; ptr.y = p.y; ptr.t = now;
    if (E.drag) {
      E.drag.x = p.x; E.drag.y = p.y;
      setHot(dropTarget(p, p.x - E.drag.ox, p.y - E.drag.oy, E.drag.it, false));
      renderer.domElement.classList.toggle("is-out", !p.inside);
    }
  }
  function onUp(e) {
    var d = E.drag; if (!d) return; E.drag = null;
    var it = d.it, p = toLogical(e.clientX, e.clientY), moved = Math.hypot(d.x - d.sx, d.y - d.sy), quick = performance.now() - d.t < 320;
    renderer.domElement.classList.remove("is-grab", "is-out"); setHot(null);
    var origin = d.from.mode === "slot" ? { t: "slot", i: d.from.slot } : { t: "well", i: d.from.well };
    if (moved < 6 && quick) {                       // タップ：裏返す／ダブルタップ：3Dで見る
      placeAt(it, origin.t, origin.i); it.av += (Math.random() < .5 ? -1 : 1) * 4;
      var now = performance.now();
      if (tapInfo.id === it.id && now - tapInfo.t < 380) { E.flip(it); openViewer(it.id); tapInfo.id = null; }
      else { E.flip(it); tapInfo.id = it.id; tapInfo.t = now; }
      return;
    }
    if (!p.inside) { pickedRemove(it.id); return; }  // 外に出したら棚に戻す
    var tg = dropTarget(p, p.x - d.ox, p.y - d.oy, it, false) || origin;
    var owner = tg.t === "slot" ? E.slotOwner : E.trayOwner, other = owner[tg.i];
    if (other && other !== it) { release(other); placeAt(other, origin.t, origin.i); }
    placeAt(it, tg.t, tg.i);
  }
  function pickedRemove(id) {
    var i = state.picked.indexOf(id); if (i > -1) state.picked.splice(i, 1);
    E.removeId(id); syncShelf(); renderCount(); if (state.step === 3) { updateSummary(); renderTrayX(); }
  }
  function pickedAdd(id, at, fromImg, toChain) {
    if (state.picked.indexOf(id) > -1) return false;
    if (soldOut(id)) return false;
    if (!E.ready || !E.add(id, { at: at, toChain: toChain })) { flash($("#dock")); return false; }
    state.picked.push(id); syncShelf(); renderCount();
    if (fromImg) {
      var it0 = E.items[E.items.length - 1], sp = it0 && it0.mode === "slot" ? E.slotScreen(it0.slot) : null;
      fly(fromImg, sp);
    }
    return true;
  }

  // ===== STEP 2: 画面いっぱいのチャーム棚 =====
  var shelf = $("#shelf"), dock = $("#dock");
  function hash(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); }
  function srcOf(id) { var c = charmById[id]; return face[id] && c.back ? c.back : c.file; }
  function renderShelf() {
    shelf.innerHTML = "";
    CHARMS.forEach(function (c) {
      var b = document.createElement("button"), hs = hash(c.id);
      b.className = "bf-charm"; b.dataset.id = c.id; b.setAttribute("aria-label", c.name);
      var rot = (hs % 9) - 4, dx = (hs % 9) - 4, dy = ((hs >> 3) % 9) - 4;
      var sz = c.fmm ? "width:calc(var(--k) * " + c.fmm.w + ");height:calc(var(--k) * " + c.fmm.h + ");max-width:none;max-height:none;" : "";
      if (c.sr && c.fmm) {
        // 横文字のチャーム：一覧では文字が読める向きに回して表示（トレイ・ベース上は丸カンが上のまま）
        b.innerHTML = '<span class="bf-rotbox" style="width:calc(var(--k) * ' + c.fmm.h + ');height:calc(var(--k) * ' + c.fmm.w + ');transform:translate(' + dx + "px," + dy + 'px)"><img src="' + srcOf(c.id) + '" alt="' + c.name + '" draggable="false" style="' + sz + 'transform:translate(-50%,-50%) rotate(' + (c.sr + rot) + 'deg)"></span>';
      } else {
        b.innerHTML = '<img src="' + srcOf(c.id) + '" alt="' + c.name + '" draggable="false" style="' + sz + 'transform:translate(' + dx + "px," + dy + "px) rotate(" + rot + 'deg)">';
      }
      b.addEventListener("pointerdown", function (e) { startDrag(e, c.id, b.querySelector("img")); });
      shelf.appendChild(b);
    });
    buildFilter(); applyFilter();
    syncShelf(); loadStock();
  }
  // --- 絞り込み・さがす ---
  var FGROUPS = [["genre", "ジャンル"], ["material", "素材"], ["color", "色"], ["mood", "雰囲気"], ["size", "大きさ"]];
  var fSel = { genre: [], material: [], color: [], mood: [], size: [] }, fQ = "";
  function sizeClass(c) { if (!c.mm) return ""; var m = Math.max(c.mm.w, c.mm.h); return m < 28 ? "ちいさい" : m < 45 ? "ふつう" : "おおきい"; }
  function tagsOf(c, k) { return k === "size" ? [sizeClass(c)].filter(Boolean) : ((c.tags && c.tags[k]) || []); }
  function buildFilter() {
    var box = $("#fGroups"); if (!box) return; box.innerHTML = "";
    FGROUPS.forEach(function (g) {
      var seen = {}, list = [];
      CHARMS.forEach(function (c) { tagsOf(c, g[0]).forEach(function (t) { if (!seen[t]) { seen[t] = 1; list.push(t); } }); });
      if (!list.length) return;
      var row = document.createElement("div"); row.className = "bf-fg"; row.innerHTML = "<b>" + g[1] + "</b>";
      list.forEach(function (t) {
        var b = document.createElement("button"); b.type = "button"; b.className = "bf-fchip"; b.textContent = t;
        b.addEventListener("click", function () {
          var a = fSel[g[0]], i = a.indexOf(t); if (i > -1) a.splice(i, 1); else a.push(t);
          b.classList.toggle("is-on", i === -1); applyFilter();
        });
        row.appendChild(b);
      });
      box.appendChild(row);
    });
  }
  function applyFilter() {
    var q = fQ.trim().toLowerCase(), n = 0;
    shelf.querySelectorAll(".bf-charm").forEach(function (b) {
      var c = charmById[b.dataset.id], ok = true;
      FGROUPS.forEach(function (g) { var a = fSel[g[0]]; if (a.length && !a.some(function (t) { return tagsOf(c, g[0]).indexOf(t) > -1; })) ok = false; });
      if (ok && q) {
        var hay = [c.name].concat(c.tags ? [].concat(c.tags.genre || [], c.tags.material || [], c.tags.color || [], c.tags.mood || [], c.tags.words || []) : [], [sizeClass(c)]).join(" ").toLowerCase();
        ok = q.split(/\s+/).every(function (w) { return hay.indexOf(w) > -1; });
      }
      b.classList.toggle("is-hidden", !ok); if (ok) n++;
    });
    $("#fCount").textContent = n + "個";
    var em = shelf.querySelector(".bf-empty"); if (em) em.remove();
    emit("filter", { count: n });
    if (!n) { var d = document.createElement("p"); d.className = "bf-empty"; d.textContent = "見つかりませんでした。条件を変えてみてください。"; shelf.appendChild(d); }
  }
  $("#q").addEventListener("input", function () { fQ = this.value; applyFilter(); });
  // おまかせ：押すたびに入れ替え。ベースのチェーンに、ランダムに4〜8個（トレイには置かない）
  var omaTimers = [];
  function runOmakase() {
    omaTimers.forEach(clearTimeout); omaTimers = [];
    if (!dockOpen) setDockOpen(true);     // 押した瞬間にトレイを開いて、つく様子を見せる
    var cap = baseDef(state.base).capacity;
    state.picked.slice().forEach(function (id) { pickedRemove(id); });
    var n = Math.min(cap, 4 + Math.floor(Math.random() * (cap - 3)));
    var pool = CHARMS.filter(function (c) { return !soldOut(c.id); });
    for (var i = pool.length - 1; i > 0; i--) { var r = Math.floor(Math.random() * (i + 1)), t = pool[i]; pool[i] = pool[r]; pool[r] = t; }
    pool.slice(0, n).forEach(function (c, i) {
      omaTimers.push(setTimeout(function () { var b = shelf.querySelector('.bf-charm[data-id="' + c.id + '"]'); pickedAdd(c.id, null, b && b.querySelector("img"), true); }, 120 + i * 110));
    });
  }
  $("#omakase").addEventListener("click", runOmakase);
  $("#omakase2").addEventListener("click", runOmakase);
  $("#fOpen").addEventListener("click", function () { var f = $("#filter"); f.classList.toggle("is-closed"); var o = !f.classList.contains("is-closed"); this.setAttribute("aria-expanded", o); if (o) $("#q").focus(); });
  // --- 在庫（売り切れ表示）。在庫管理が設定されていない間は、何も変わりません ---
  var STOCK = null;
  function soldOut(id) { return !!(STOCK && STOCK[id] !== undefined && STOCK[id] <= 0); }
  function loadStock() {
    fetch("/api/stock", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      STOCK = j && j.managed ? j.stock : null;
      shelf.querySelectorAll(".bf-charm").forEach(function (b) { b.classList.toggle("is-soldout", soldOut(b.dataset.id)); });
      state.picked.slice().forEach(function (id) { if (soldOut(id)) pickedRemove(id); });
    }).catch(function () {});
  }
  function syncShelf() {
    shelf.querySelectorAll(".bf-charm").forEach(function (b) {
      b.classList.toggle("is-picked", state.picked.indexOf(b.dataset.id) > -1);
      var im = b.querySelector("img"), s = srcOf(b.dataset.id); if (im.getAttribute("src") !== s) im.setAttribute("src", s);
    });
  }
  function renderCount() {
    var def = baseDef(state.base), ch = E.ready ? E.slotOwner.filter(Boolean).length : 0, tr = state.picked.length - ch;
    $("#plateCount").textContent = "チェーン " + ch + "/" + def.capacity + "　トレイ " + tr + "/" + def.capacity;
    $("#next2").disabled = state.picked.length === 0;
    emit("change", { chain: ch, tray: tr, capacity: def.capacity });
  }
  function flash(el) { el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 260 }); }
  function fly(imgEl, pt) {
    var tgt = pt ? { left: pt.x, top: pt.y - 60, width: 0, height: 120 } : (dockOpen ? $("#dockStage") : $("#dockHead")).getBoundingClientRect();
    var a = imgEl.getBoundingClientRect(), g = document.createElement("img"); g.src = imgEl.src; g.className = "bf-fly";
    g.style.cssText += "left:" + a.left + "px;top:" + a.top + "px;width:" + a.width + "px;height:" + a.height + "px";
    document.body.appendChild(g);
    var dx = tgt.left + tgt.width / 2 - (a.left + a.width / 2), dy = tgt.top + Math.min(tgt.height, 120) / 2 - (a.top + a.height / 2);
    g.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + dx + "px," + dy + "px) scale(.4)", opacity: .2 }], { duration: 360, easing: "cubic-bezier(.3,.7,.3,1)" }).onfinish = function () { g.remove(); };
  }

  // --- ドラッグ（マウス/ペン）。タッチはタップで追加（スクロールを邪魔しないため） ---
  var dg = null;
  function overDockStage(x, y) { var r = (dockOpen ? $("#dockStage") : $("#dockHead")).getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  function startDrag(e, id, imgEl) {
    if (e.button > 0) return;
    dg = { id: id, img: imgEl, x0: e.clientX, y0: e.clientY, moved: false, ghost: null, touch: e.pointerType === "touch" };
  }
  document.addEventListener("pointermove", function (e) {
    if (dockDrag) { moveDock(e); return; }
    if (!dg || dg.touch) return;
    if (!dg.moved && Math.hypot(e.clientX - dg.x0, e.clientY - dg.y0) > 8) {
      dg.moved = true;
      var r = dg.img.getBoundingClientRect(), g = document.createElement("img");
      g.src = dg.img.src; g.className = "bf-ghost"; g.style.width = Math.min(r.width, 130) + "px"; g.style.height = Math.min(r.height, 130) + "px";
      document.body.appendChild(g); dg.ghost = g; document.body.classList.add("bf-dragging"); dg.img.parentNode.classList.add("is-lifted");
    }
    if (dg.moved) {
      dg.ghost.style.left = e.clientX + "px"; dg.ghost.style.top = e.clientY + "px";
      if (overDockStage(e.clientX, e.clientY) && state.picked.indexOf(dg.id) < 0) { if (dockOpen) E.hotAt(e.clientX, e.clientY); } else if (E.ready) E.clearHot();
    }
  });
  function endDrag(e, cancel) {
    if (dockDrag) { dockDrag = null; dock.classList.remove("is-moving"); return; }
    if (!dg) return;
    var d = dg; dg = null;
    document.body.classList.remove("bf-dragging"); d.img.parentNode.classList.remove("is-lifted");
    if (d.ghost) d.ghost.remove(); if (E.ready) E.clearHot();
    if (cancel) return;
    if (d.moved) { if (overDockStage(e.clientX, e.clientY)) pickedAdd(d.id, dockOpen ? { x: e.clientX, y: e.clientY } : null); }
    else openViewer(d.id);     // タップ：詳細を開く（追加は詳細の「追加」ボタン、またはドラッグ）
  }
  document.addEventListener("pointerup", function (e) { endDrag(e, false); });
  document.addEventListener("pointercancel", function (e) { endDrag(e, true); });

  // --- トレー（開閉・移動） ---
  var dockDrag = null, dockOpen = false, dockPlaced = false;
  function placeDock() {
    if (!dockPlaced) { dock.style.left = "0px"; dock.style.top = "0px"; var w = dock.offsetWidth, h = dock.offsetHeight; dock.style.left = Math.max(8, innerWidth - w - 16) + "px"; dock.style.top = Math.max(60, innerHeight - h - 16) + "px"; dockPlaced = true; }
    clampDock();
  }
  function clampDock() {
    var w = dock.offsetWidth, h = dock.offsetHeight, l = parseFloat(dock.style.left) || 0, t = parseFloat(dock.style.top) || 0;
    dock.style.left = Math.min(Math.max(0, l), Math.max(0, innerWidth - w)) + "px"; dock.style.top = Math.min(Math.max(56, t), Math.max(56, innerHeight - h)) + "px";
  }
  $("#dockHead").addEventListener("pointerdown", function (e) {
    if (e.target.closest("button")) return;
    var r = dock.getBoundingClientRect(); dockDrag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; dock.classList.add("is-moving"); e.preventDefault();
  });
  function moveDock(e) { dock.style.left = (e.clientX - dockDrag.dx) + "px"; dock.style.top = (e.clientY - dockDrag.dy) + "px"; clampDock(); }
  function setDockOpen(open) {
    var r = dock.getBoundingClientRect(), had = dockPlaced && r.width > 0;
    dockOpen = open; dock.classList.toggle("is-closed", !open);
    $("#dockToggle").textContent = open ? "閉じる ▾" : "開く ▴"; $("#dockToggle").setAttribute("aria-expanded", open);
    if (had) {   // 右下の角を基準に、縦横に広がる／縮む
      var w = dock.offsetWidth, h = dock.offsetHeight;
      dock.style.left = (r.right - w) + "px"; dock.style.top = (r.bottom - h) + "px";
    }
    if (open) { E.attach($("#dockStage")); } else { E.stop(); }
    clampDock();
  }
  $("#dockToggle").addEventListener("click", function () { setDockOpen(!dockOpen); });
  window.addEventListener("resize", function () { if (state.step === 2) clampDock(); });
  $("#back2").addEventListener("click", function () { go(1); });
  $("#next2").addEventListener("click", function () { go(3); });

  // ===== 3Dビューア（回して見る） =====
  var V = { ready: false };
  // ===== 写真ビューア（表・右・裏・左。薄いものは表・裏。タップ・スワイプで切り替え） =====
  var SP = { id: null, i: 0, imgs: [], open: false };
  function openPhotos(id) {
    var c = charmById[id], cv = $("#vSpin"), cx = cv.getContext("2d");
    SP.id = id; SP.i = 0; SP.open = true; SP.imgs = c.views.map(function (v) { var im = new Image(); im.onload = draw; im.src = v.img; return im; });
    $("#viewerCv").style.display = "none"; cv.hidden = false;
    var box = cv.getBoundingClientRect(), side = Math.max(300, Math.round(box.width || 480)), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = side * dpr; cv.height = side * dpr;
    function draw() {
      var im = SP.imgs[SP.i], W2 = cv.width; cx.clearRect(0, 0, W2, W2);
      if (im && im.complete && im.naturalWidth) {
        var sr = c.sr || 0, sw = sr % 180 ? im.naturalHeight : im.naturalWidth, sh2 = sr % 180 ? im.naturalWidth : im.naturalHeight;
        var sc = Math.min(W2 * .9 / sw, W2 * .9 / sh2), w = im.naturalWidth * sc, h = im.naturalHeight * sc;
        cx.imageSmoothingQuality = "high"; cx.save(); cx.translate(W2 / 2, W2 / 2); cx.rotate(sr * Math.PI / 180); cx.drawImage(im, -w / 2, -h / 2, w, h); cx.restore();
      }
    }
    SP.draw = draw;
    function go(i) {
      var n = SP.imgs.length; SP.i = ((i % n) + n) % n; draw();
      document.querySelectorAll("#vPhotos button").forEach(function (b, k) { b.classList.toggle("is-active", k === SP.i); });
    }
    SP.go = go;
    if (!cv._bound) {
      cv._bound = true; var x0 = null, moved = false;
      cv.addEventListener("pointerdown", function (e) { x0 = e.clientX; moved = false; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener("pointermove", function (e) { if (x0 === null) return; var dx = e.clientX - x0; if (Math.abs(dx) > 40) { moved = true; SP.go(SP.i + (dx < 0 ? 1 : -1)); x0 = e.clientX; } });
      cv.addEventListener("pointerup", function () { if (x0 !== null && !moved && SP.imgs.length > 1) SP.go(SP.i + 1); x0 = null; });
      cv.addEventListener("pointercancel", function () { x0 = null; });
    }
    var strip = $("#vPhotos");
    strip.innerHTML = c.views.map(function (v, i) { return '<button type="button"' + (i === 0 ? ' class="is-active"' : '') + ' data-pv="' + i + '"><img alt="" src="' + v.img + '"' + (c.sr ? ' style="transform:rotate(' + c.sr + 'deg)"' : '') + '><span>' + v.label + '</span></button>'; }).join("");
    strip.hidden = c.views.length < 2;
    strip.querySelectorAll("button").forEach(function (b) { b.addEventListener("click", function () { SP.go(+b.dataset.pv); }); });
    showDims(c, null); draw();
    $("#viewer").hidden = false;
  }
  function showDims(c, d) {
    var box = $("#vDims");
    if (!c.mm) { box.hidden = true; box.innerHTML = ""; return; }
    var f = function (v) { return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ""); };
    var hh = c.sr ? c.mm.w : c.mm.h, ww = c.sr ? c.mm.h : c.mm.w;   // 横向き表示のときは、見えている向きの高さ・横幅
    box.innerHTML = '<span>高さ ' + f(hh) + 'mm</span><span>横幅 ' + f(ww) + 'mm</span>' + (c.mm.d ? '<span>奥行き ' + f(c.mm.d) + 'mm</span>' : '');
    box.hidden = false;
  }
  function syncVAdd() {
    var id = SP.id || V.id, b = $("#vAdd"); if (!id) return;
    var on = state.picked.indexOf(id) > -1, so = soldOut(id);
    b.textContent = so ? "売り切れ" : on ? "トレイからはずす" : "トレイに追加"; b.disabled = so; b.classList.toggle("ghost", on); b.hidden = state.step === 3;
  }
  $("#vAdd").addEventListener("click", function () {
    var id = SP.id || V.id; if (!id) return;
    if (state.picked.indexOf(id) > -1) pickedRemove(id); else pickedAdd(id, null, null);
    syncVAdd(); closeViewer();
  });
  function openViewer(id) {
    if (!THREE) return;
    SP.id = id; V.id = id; syncVAdd();
    SP.open = false; $("#vSpin").hidden = true; $("#vPhotos").hidden = true; $("#viewerCv").style.display = "";
    document.querySelectorAll("[data-vface]").forEach(function (b) { b.style.display = ""; });
    if (charmById[id].views) { openPhotos(id); return; }
    if (!V.ready) {
      V.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); V.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      V.scene = new THREE.Scene(); addLights(V.scene);
      V.camera = new THREE.PerspectiveCamera(32, 1, 10, 2000); V.camera.position.z = 360;
      $("#viewerCv").appendChild(V.renderer.domElement); V.renderer.domElement.className = "bf-gl-v";
      var cv = V.renderer.domElement, st = null;
      cv.addEventListener("pointerdown", function (e) { st = { x: e.clientX, y: e.clientY }; V.auto = false; V.vyaw = V.vpitch = 0; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener("pointermove", function (e) { if (!st) return; var dx = e.clientX - st.x, dy = e.clientY - st.y; st = { x: e.clientX, y: e.clientY }; V.yaw += dx * .012; V.pitch = Math.max(-1.1, Math.min(1.1, V.pitch + dy * .01)); V.vyaw = dx * .012; V.vpitch = 0; });
      cv.addEventListener("pointerup", function () { st = null; });
      cv.addEventListener("pointercancel", function () { st = null; });
      V.ready = true;
    }
    if (V.obj) V.scene.remove(V.obj);
    V.obj = buildCharm(id); V.scene.add(V.obj);
    var d = charmDims(id); V.obj.scale.setScalar(150 / Math.max(d.w, d.h));
    addDimBox(V.obj, id, d);
    V.yaw = face[id] ? Math.PI : 0; V.pitch = .12; V.vyaw = 0; V.auto = false; V.id = id; V.open = true;
    $("#viewer").hidden = false;
    
    document.querySelectorAll("[data-vface]").forEach(function (b) { b.classList.toggle("is-active", +b.dataset.vface === (face[id] ? 1 : 0)); });
    requestAnimationFrame(vResize); requestAnimationFrame(vLoop);
  }
  // 実寸（mm）つきのチャームは、高さ・横幅・奥行きを色つきの線で示す
  function addDimBox(obj, id, d) {
    var c = charmById[id], box = $("#vDims");
    if (!c.mm) { box.hidden = true; box.innerHTML = ""; return; }
    var t = Math.max(3, (c.thick || .07) * Math.max(d.w, d.h)), hw = d.w / 2, hh = d.h / 2, hd = t / 2 + 1.2, off = 5;
    function line(a, b, col) {
      var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])]);
      obj.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: col })));
    }
    var X = 0xd9534f, Y = 0x2f7fd6, Z = 0x2e9d5b;
    line([-hw, -hh - off, hd + off], [hw, -hh - off, hd + off], Y);      // 横幅
    line([hw + off, -hh, hd + off], [hw + off, hh, hd + off], X);        // 高さ
    line([hw + off, -hh - off, -hd], [hw + off, -hh - off, hd], Z);      // 奥行き
    var f = function (v) { return (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, ""); };
    box.innerHTML = '<span><i style="background:#d9534f"></i>高さ <b>' + f(c.mm.h) + '</b>mm</span><span><i style="background:#2f7fd6"></i>横幅 <b>' + f(c.mm.w) + '</b>mm</span><span><i style="background:#2e9d5b"></i>奥行き <b>' + f(c.mm.d) + '</b>mm</span>';
    box.hidden = false;
  }
  function vResize() { var m = $("#viewerCv"), w = m.clientWidth, h = m.clientHeight; V.renderer.setSize(w, h, false); V.renderer.domElement.style.width = "100%"; V.renderer.domElement.style.height = "100%"; V.camera.aspect = w / h; V.camera.updateProjectionMatrix(); }
  function vLoop() {
    if (!V.open) return;
    if (!V.dragging) { V.yaw += V.vyaw; V.vyaw *= .94; }
    V.obj.rotation.set(V.pitch, V.yaw, 0); V.renderer.render(V.scene, V.camera); requestAnimationFrame(vLoop);
  }
  function closeViewer() { V.open = false; SP.open = false; $("#vPhotos").hidden = true; $("#viewer").hidden = true; }
  $("#viewerX").addEventListener("click", closeViewer);
  $("#viewer").addEventListener("click", function (e) { if (e.target === this) closeViewer(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && V.open) closeViewer(); });
  document.querySelectorAll("[data-vface]").forEach(function (b) {
    b.addEventListener("click", function () {
      var want = +b.dataset.vface, cur = Math.round(V.yaw / Math.PI) % 2 !== 0 ? 1 : 0;
      V.yaw = Math.round(V.yaw / Math.PI) * Math.PI + (want === cur ? 0 : Math.PI); V.vyaw = 0;
      document.querySelectorAll("[data-vface]").forEach(function (x) { x.classList.toggle("is-active", x === b); });
    });
  });

  // ===== STEP 3: MAKE（同じ3D画面を大きく表示。料金は下） =====
  // MAKE画面：トレイのチャームを取り除く（×ボタン）
  function renderTrayX() {
    var mt = E.mount; if (!mt) return;
    mt.querySelectorAll(".bf-trayx").forEach(function (b) { b.remove(); });
    if (state.step !== 3) return;
    E.items.filter(function (i) { return i.mode === "tray"; }).forEach(function (it) {
      var w = wellsNow()[it.well]; if (!w) return;
      var b = document.createElement("button"); b.className = "bf-trayx"; b.setAttribute("aria-label", "トレイから取り除く"); b.textContent = "×";
      b.style.left = ((w.x + 22) / W * 100) + "%"; b.style.top = ((w.y - 30) / H * 100) + "%";
      b.addEventListener("click", function () { pickedRemove(it.id); });
      mt.appendChild(b);
    });
  }
  function updateSummary() {
    var def = baseDef(state.base), n = state.picked.length, ch = CFG.charmPrice * n, onChain = E.slotOwner.filter(Boolean).length;
    $("#sBaseName").textContent = def.name + "  " + def.ja; $("#sBase").textContent = yen(def.price);
    $("#sN").textContent = "ベースにつける × " + onChain; $("#sCharms").textContent = yen(CFG.charmPrice * onChain);
    $("#sTrayN").textContent = "チャーム単体 × " + (n - onChain); $("#sTray").textContent = yen(CFG.charmPrice * (n - onChain));
    $("#sTrayRow").hidden = n - onChain === 0;
    var cartTotal = cart.reduce(function (a, x) { return a + setPrice(x); }, 0);
    $("#sCartRow").hidden = !cart.length; $("#sCartN").textContent = "カートの商品 × " + cart.length; $("#sCart").textContent = yen(cartTotal);
    $("#sShip").textContent = yen(CFG.shipping || 0);
    $("#sTotal").textContent = yen(def.price + ch + cartTotal + (CFG.shipping || 0));
    $("#status").textContent = n ? "" : "チャームを選んでください。";
    emit("summary");
  }
  function orderLayout() {
    return E.items.slice().sort(function (a, b) { return (a.mode === "slot" ? a.slot : 99 + a.well) - (b.mode === "slot" ? b.slot : 99 + b.well); }).map(function (it) { return { id: it.id, slot: it.mode === "slot" ? it.slot : null, face: face[it.id] ? "back" : "front" }; });
  }
  function setPrice(x) { return baseDef(x.base).price + CFG.charmPrice * x.charms.length; }
  // ===== カート（複数セットをまとめて注文） =====
  var cart = [];
  try { cart = JSON.parse(sessionStorage.getItem("charmix_cart") || "[]").filter(function (x) { return x && x.base && x.charms; }); } catch (e) { cart = []; }
  function saveCart() { try { sessionStorage.setItem("charmix_cart", JSON.stringify(cart)); } catch (e) {} renderCart(); }
  function finishedCanvas() {   // 完成品だけ（トレイの枠・トレイのチャームは入れない）
    NOTRAY = true; paintBg();
    var hid = E.items.filter(function (i) { return i.mode === "tray"; });
    hid.forEach(function (i) { i.g.visible = false; });
    renderer.render(scene, camera);
    var cv = renderer.domElement, k = cv.width / W, cw = VERT ? W - 120 : W, ch = VERT ? H : BASE_H;
    var o = document.createElement("canvas"); o.width = Math.round(cw * k); o.height = Math.round(ch * k);
    var c = o.getContext("2d"); c.fillStyle = SOFT; c.fillRect(0, 0, o.width, o.height);
    c.drawImage(cv, 0, 0, o.width, o.height, 0, 0, o.width, o.height);
    hid.forEach(function (i) { i.g.visible = true; });
    NOTRAY = false; paintBg();
    return o;
  }
  // 完成カード用：背景なしの完成品（チェーンについているチャームだけ）を c に描く。大きさは E.flatSize
  function drawFlat(c) {
    var on = E.items.filter(function (i) { return i.mode === "slot"; }).sort(function (a, b) { return a.slot - b.slot; });
    return Promise.all(on.map(function (i) { return loadImg(srcOf(i.id)); })).then(function (ims) {
      drawBase(c, state.base, baseDef(state.base).capacity, state.metal, { noDots: true, used: E.slotOwner.map(function (o) { return !!o; }) });
      var g = slotsNow();
      on.forEach(function (it, k) {
        if (!ims[k]) return; var s = g[it.slot];
        c.save(); c.translate(s.x, s.y); c.rotate(s.a0 || 0); c.drawImage(ims[k], -it.w / 2, 10, it.w, it.h); c.restore();
      });
    });
  }
  function snapshot() {   // いまのセットの小さな画像（カート表示用）
    try { var f = finishedCanvas(), k = 240 / f.width, t = document.createElement("canvas"); t.width = 240; t.height = Math.round(f.height * k); t.getContext("2d").drawImage(f, 0, 0, t.width, t.height); return t.toDataURL("image/jpeg", .72); } catch (e) { return ""; }
  }
  function currentSet() { return { base: state.base, metal: state.metal, charms: orderLayout(), img: snapshot() }; }
  // 注文用の画像：トレイを含む今の画面そのまま＋「どこに何をつけたか／トレイの単体は何か」の一覧（制作・発送で見るため）
  function loadImg(src) { return new Promise(function (ok) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { ok(null); }; im.src = src; }); }
  function orderImage(set) {
    try { renderer.render(scene, camera); } catch (e) {}
    var cv = renderer.domElement, OW = 1100, sh = Math.round(OW * cv.height / cv.width);
    var stage = document.createElement("canvas"); stage.width = OW; stage.height = sh;
    stage.getContext("2d").drawImage(cv, 0, 0, OW, sh);   // この時点の画面を確保（非同期の前に）
    var chain = set.charms.filter(function (c) { return c.slot !== null; }).sort(function (a, b) { return a.slot - b.slot; });
    var tray = set.charms.filter(function (c) { return c.slot === null; });
    var rows = chain.map(function (c) { return { c: c, head: "チェーン " + (c.slot + 1) }; }).concat(tray.map(function (c) { return { c: c, head: "単体（トレイ）" }; }));
    var RH = 62, cols = 2, listH = Math.ceil(rows.length / cols) * RH + 20, headH = 74;
    return Promise.all(rows.map(function (r) { return loadImg(r.c.face === "back" && charmById[r.c.id].back ? charmById[r.c.id].back : charmById[r.c.id].file); })).then(function (imgs) {
      var o = document.createElement("canvas"); o.width = OW; o.height = headH + sh + listH;
      var c = o.getContext("2d"), F = "'Noto Sans JP','Jost',sans-serif";
      c.fillStyle = "#fff"; c.fillRect(0, 0, o.width, o.height);
      c.fillStyle = "#1A1A1A"; c.font = "600 24px " + F; c.textBaseline = "middle";
      c.fillText(baseDef(set.base).name + "（" + (set.metal === "gold" ? "ゴールド" : "シルバー") + "）", 24, 28);
      c.fillStyle = "#777"; c.font = "16px " + F;
      c.fillText("チェーンにつける " + chain.length + "個 ／ チャーム単体 " + tray.length + "個", 24, 56);
      c.drawImage(stage, 0, headH);
      var y0 = headH + sh + 10;
      rows.forEach(function (r, i) {
        var x = 24 + (i % cols) * (OW / cols), y = y0 + Math.floor(i / cols) * RH;
        c.fillStyle = r.c.slot === null ? "#F3EFE6" : "#F5F4F2"; c.fillRect(x, y, OW / cols - 36, RH - 8);
        var im = imgs[i]; if (im) { var k = Math.min(46 / im.width, 46 / im.height); c.drawImage(im, x + 8, y + (RH - 8 - im.height * k) / 2, im.width * k, im.height * k); }
        c.fillStyle = "#1A1A1A"; c.font = "500 17px " + F;
        c.fillText(r.head + "　" + charmById[r.c.id].name + (r.c.face === "back" ? "（裏）" : ""), x + 66, y + (RH - 8) / 2);
      });
      return o.toDataURL("image/jpeg", .82);
    });
  }
  function currentSetAsync() { var set = currentSet(); return orderImage(set).then(function (u) { set.orderImg = u; return set; }, function () { return set; }); }
  // お客さん情報（必須）：名前・郵便番号・住所・メール・電話
  var cust = {}; try { cust = JSON.parse(sessionStorage.getItem("charmix_cust") || "{}"); } catch (e) { cust = {}; }
  function askCustomer(done) {
    if (window.CHARMIX_PROTO) { done(null); return; }   // 試作ページ：お届け先の入力も決済もしない
    var old = document.getElementById("custModal"); if (old) old.remove();
    var m = document.createElement("div"); m.id = "custModal"; m.className = "bf-cust";
    function f(id, label, ph, type) { return '<label>' + label + '<input id="cu_' + id + '" type="' + (type || "text") + '" placeholder="' + (ph || "") + '" value="' + String(cust[id] || "").replace(/"/g, "&quot;") + '" autocomplete="' + ({ name: "name", zip: "postal-code", addr: "street-address", email: "email", tel: "tel" }[id]) + '"></label>'; }
    m.innerHTML = '<div class="bf-cust-box"><p class="bf-en small">DELIVERY</p><p class="bf-cust-t">お届け先とご連絡先</p>' + f("name", "お名前", "田中 太郎") + f("zip", "郵便番号", "123-4567") + f("addr", "ご住所（都道府県から）", "東京都〇〇区…") + f("email", "メールアドレス", "you@example.com", "email") + f("tel", "電話番号", "090-0000-0000", "tel") + '<p class="bf-note" id="cuErr"></p><div class="bf-actions"><button class="bf-btn ghost" id="cuX">戻る</button><button class="bf-btn" id="cuOk">決済へ進む</button></div></div>';
    document.body.appendChild(m);
    function v(id) { return document.getElementById("cu_" + id).value.trim(); }
    document.getElementById("cuX").addEventListener("click", function () { m.remove(); });
    document.getElementById("cuOk").addEventListener("click", function () {
      var c = { name: v("name"), zip: v("zip"), addr: v("addr"), email: v("email"), tel: v("tel") }, e = "";
      if (!c.name) e = "お名前を入れてください。";
      else if (!/^\d{3}-?\d{4}$/.test(c.zip.replace(/[０-９－ー]/g, function (ch) { return ch === "－" || ch === "ー" ? "-" : String.fromCharCode(ch.charCodeAt(0) - 65248); }))) e = "郵便番号を、7桁（例 123-4567）で入れてください。";
      else if (c.addr.length < 6) e = "ご住所を、都道府県から入れてください。";
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) e = "メールアドレスを確認してください。";
      else if (c.tel.replace(/\D/g, "").length < 10) e = "電話番号を確認してください。";
      if (e) { document.getElementById("cuErr").textContent = e; return; }
      c.zip = c.zip.replace(/[０-９]/g, function (ch) { return String.fromCharCode(ch.charCodeAt(0) - 65248); });
      cust = c; try { sessionStorage.setItem("charmix_cust", JSON.stringify(c)); } catch (er) {}
      m.remove(); done(c);
    });
  }
  function setLines(x) {
    var d = baseDef(x.base), chain = x.charms.filter(function (c) { return c.slot !== null; }).length, tray = x.charms.length - chain;
    return d.name + "　チェーンにつける " + chain + "個" + (tray ? "・チャーム単体 " + tray + "個" : "");
  }
  function renderCart() {
    var box = $("#cart"); if (!box) return;
    box.hidden = !cart.length; if (!cart.length) return;
    var total = cart.reduce(function (a, x) { return a + setPrice(x); }, 0);
    box.innerHTML = '<p class="bf-en small">CART</p>' + cart.map(function (x, i) {
      return '<div class="bf-cart-row">' + (x.img ? '<img src="' + x.img + '" alt="">' : "") + '<div class="bf-cart-t"><b>' + (i + 1) + ". " + baseDef(x.base).name + "</b><span>" + setLines(x) + '</span></div><span class="bf-cart-p">' + yen(setPrice(x)) + '</span><button class="bf-cart-x" data-i="' + i + '" aria-label="取り消す">×</button></div>';
    }).join("") + '<div class="bf-price"><span><em>送料（全国一律）</em></span><span>' + yen(CFG.shipping || 0) + '</span></div><div class="bf-price total"><span>TOTAL<small>（税込）</small></span><span>' + yen(total + (CFG.shipping || 0)) + '</span></div><button class="bf-btn wide" id="orderCart">カートの内容で注文する</button><p class="bf-note" id="cartNote"></p>';
    box.querySelectorAll(".bf-cart-x").forEach(function (b) { b.addEventListener("click", function () { cart.splice(+b.dataset.i, 1); saveCart(); }); });
    $("#orderCart").addEventListener("click", function () { var b = this; askCustomer(function (c) { placeOrder(cart, b, $("#cartNote"), c); }); });
  }
  function orderMail(sets) {
    var body = "チャームビュッフェ（オンライン）の注文について相談したいです。\n\n" + sets.map(function (x, i) {
      var d = baseDef(x.base);
      return "【" + (i + 1) + "本目】ベース：" + d.ja + "\n" + x.charms.map(function (l, j) { return "  " + (j + 1) + ". " + charmById[l.id].name + "（" + (l.slot === null ? "トレイ＝単体" : "ベースの位置 " + (l.slot + 1)) + "・" + (l.face === "back" ? "裏" : "表") + "）"; }).join("\n") + "\n  小計：" + yen(setPrice(x));
    }).join("\n\n") + "\n\n送料：" + yen(CFG.shipping || 0) + "\n合計：" + yen(sets.reduce(function (a, x) { return a + setPrice(x); }, 0) + (CFG.shipping || 0)) + "（税込・送料込み）\n";
    var to = (window.CHARMIX_INFO && CHARMIX_INFO.contact) || CFG.contact;
    return to + (to.indexOf("?") > -1 ? "&" : "?") + "subject=" + encodeURIComponent("オンラインチャームビュッフェのご相談") + "&body=" + encodeURIComponent(body);
  }
  // 注文：Square決済（/api/checkout）。キー未設定の間はメール相談に切り替わる
  function placeOrder(sets, btn, noteEl, customer) {
    if (!sets.length) return;
    if (window.CHARMIX_PROTO) { noteEl.textContent = "これは試作ページなので、注文はここまでです。本番ではこのあと、お届け先の入力とお支払いに進みます。"; return; }
    btn.disabled = true; noteEl.textContent = "決済ページを準備しています…";
    var payload = sets.map(function (x) { return { base: x.base, metal: x.metal, charms: x.charms, img: x.orderImg || "" }; });
    fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customer: customer, sets: payload }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (res.ok && res.j.url) { location.href = res.j.url; return; }
        if (res.j && res.j.error === "sold_out") {
          btn.disabled = false; var nm = (res.j.soldOut || []).map(function (i) { return charmById[i] ? charmById[i].name : i; }).join("、");
          noteEl.textContent = "ごめんなさい、「" + nm + "」はたった今売り切れました。選び直してください。"; loadStock(); return;
        }
        throw new Error("unavailable");
      })
      .catch(function () {
        btn.disabled = false;
        noteEl.innerHTML = '試作版のため、オンライン決済はまだ開通していません。<a href="' + orderMail(sets) + '" style="text-decoration:underline">この内容をメールで相談する</a>';
      });
  }
  $("#order").addEventListener("click", function () {
    if (!state.picked.length) return; var btn = this;
    currentSetAsync().then(function (cur) { askCustomer(function (c) { placeOrder(cart.concat([cur]), btn, $("#orderNote"), c); }); });
  });
  $("#addCart").addEventListener("click", function () {     // いまの1本をカートに入れて、次をつくる
    if (!state.picked.length) return;
    currentSetAsync().then(function (cur) {
      cart.push(cur); saveCart();
      state.picked = []; face = {}; E.setBase(); syncShelf(); renderCount();
      state.base = null; go(1);
    });
  });
  document.querySelectorAll("[data-metal]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.metal = b.dataset.metal;
      document.querySelectorAll("[data-metal]").forEach(function (x) { x.classList.toggle("is-active", x === b); });
      if (E.ready) paintBg();
    });
  });
  $("#reset").addEventListener("click", function () { E.toTrayAll(); });
  $("#auto").addEventListener("click", function () { E.autoAttach(); });
  $("#back3").addEventListener("click", function () { go(2); });
  $("#save").addEventListener("click", function () {
    if (!E.ready) return;
    finishedCanvas().toBlob(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "charmix-my-charm.png"; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); });
  });

  // ===== steps =====
  // 最初のエフェクト：チャームが上から降ってきて、棚に整列する（ベース選択から入った時の1回だけ）
  function dropIn() {
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var k = 0;
    shelf.querySelectorAll(".bf-charm").forEach(function (b, i) {
      if (b.classList.contains("is-hidden")) return;
      var dir = (i % 2 ? 1 : -1), rot = dir * (18 + (i * 37) % 40), dx = ((i * 53) % 61) - 30;
      b.animate([
        { transform: "translate(" + dx + "px," + (-Math.round(innerHeight * .55)) + "px) rotate(" + rot + "deg) scale(.7)", opacity: 0 },
        { opacity: 1, offset: .3 },
        { transform: "translate(0,0) rotate(0) scale(1)", opacity: 1 }
      ], { duration: 760, delay: Math.min(k++, 40) * 24, easing: "cubic-bezier(.2,.9,.3,1.18)", fill: "backwards" });
    });
  }
  function go(n) {
    var prev = state.step;
    state.step = n;
    [1, 3].forEach(function (i) { $("#step" + i).hidden = i !== n; });
    $("#step2").hidden = n !== 2;
    document.querySelectorAll("#steps li").forEach(function (li) { var i = +li.dataset.step; li.classList.toggle("is-current", i === n); li.classList.toggle("is-done", i < n); });
    document.body.classList.toggle("bf-lock", n === 2);
    if (n === 1) E.stop && E.stop();
    if (n === 2 && prev === 1) requestAnimationFrame(dropIn);
    if (n === 2) {
      threeP.then(function () { if (!E.ready) initEngine(); if (!E.slotOwner.length) E.setBase(); setDockOpen(dockOpen); placeDock(); });
    }
    if (n === 3) {
      threeP.then(function () { if (!E.ready) initEngine(); E.attach($("#stageMount")); updateSummary(); renderTrayX(); });
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
    emit("step", { step: n, prev: prev });
  }
  document.querySelectorAll("#steps li").forEach(function (li) {
    li.style.cursor = "pointer";
    li.addEventListener("click", function () { var i = +li.dataset.step; if (i === 1 || (i === 2 && state.base) || (i === 3 && state.base && state.picked.length)) go(i); });
  });
  renderCart();
  if (/[?&]paid=1/.test(location.search)) {
    try { sessionStorage.removeItem("charmix_cart"); } catch (e) {} cart = []; renderCart();
    $("#step1 .bf-lead").innerHTML = "ご注文ありがとうございます。決済が完了しました。内容を確認のうえ、メールでご連絡します。";
  }
  window.__bf = { charms: CHARMS, byId: charmById, srcOf: srcOf, soldOut: soldOut, add: pickedAdd, remove: pickedRemove, go: go, layout: orderLayout, baseDef: baseDef, yen: yen, setDockOpen: setDockOpen, isDockOpen: function () { return dockOpen; },
    cart: function () { return cart; }, setPrice: setPrice, drawFlat: drawFlat, flatSize: function () { return { w: VERT ? W - 120 : W, h: VERT ? H : BASE_H }; },
    openViewer: openViewer, state: state, E: E, face: face, geometry: geometry, finished: function () { return finishedCanvas().toDataURL("image/png"); } };
})();
