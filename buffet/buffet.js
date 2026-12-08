(function () {
  var CFG = window.CHARMIX_BUFFET, CHARMS = window.CHARMIX_CHARMS || [];
  var $ = function (s) { return document.querySelector(s); };
  var yen = function (n) { return "¥" + n.toLocaleString("ja-JP"); };
  var state = { step: 1, base: null, picked: [], metal: "gold" };
  var charmById = {}; CHARMS.forEach(function (c) { charmById[c.id] = c; });
  var imgs = {}, imgsB = {}, face = {};   // face[id] = 1 なら裏を見せる
  CHARMS.forEach(function (c) {
    var im = new Image(); im.src = c.file; imgs[c.id] = im;
    if (c.back) { var ib = new Image(); ib.src = c.back; imgsB[c.id] = ib; }
  });
  function srcOf(id) { var c = charmById[id]; return face[id] && c.back ? c.back : c.file; }
  function imgOf(id) { return face[id] && imgsB[id] ? imgsB[id] : imgs[id]; }

  // ===== mobile menu / footer =====
  $(".menu-toggle").addEventListener("click", function () {
    this.setAttribute("aria-expanded", document.body.classList.toggle("menu-open"));
  });
  $("#year").textContent = new Date().getFullYear();
  if (window.CHARMIX_INFO && CHARMIX_INFO.contact) document.querySelectorAll(".js-contact").forEach(function (a) { a.href = CHARMIX_INFO.contact; });

  // ===== geometry (canvas logical size 800 x 1000) =====
  var W = 800, H = 1000;
  var METAL = { gold: { dark: "#A8832A", light: "#EBD684" }, silver: { dark: "#7D8087", light: "#E4E6EA" } };
  function baseDef(id) { return CFG.bases.filter(function (b) { return b.id === id; })[0]; }

  var CARAB = { "carabiner-s": { cw: 64, ch: 104, bar: 400 }, "carabiner-l": { cw: 104, ch: 170, bar: 560 } };
  function geometry(id, n) {
    var slots = [], i;
    if (id === "bracelet") {
      for (i = 0; i < n; i++) { var t = (i + 1) / (n + 1); var by = 220 + 4 * 150 * t * (1 - t), dr = i % 2 ? 52 : 0; slots.push({ x: 100 + 600 * t, y: by + dr, by: by }); }
    } else {
      var cb = CARAB[id], span = cb.bar - 80;
      for (i = 0; i < n; i++) slots.push({ x: 400 + (i - (n - 1) / 2) * (span / Math.max(n - 1, 1)), y: 338 + (i % 2 ? 52 : 0), by: 338 });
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

  function drawBase(c, id, n, metal, opts) {
    ctx = c; opts = opts || {};
    var m = METAL[metal], slots = geometry(id, n), pts = [], i;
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
  var basesEl = $("#bases");
  CFG.bases.forEach(function (b) {
    var el = document.createElement("button");
    el.className = "bf-base";
    el.innerHTML = '<canvas width="400" height="500"></canvas><p class="n">' + b.name + '</p><p class="j">' + b.ja + "</p>";
    var cv = el.querySelector("canvas"), c = cv.getContext("2d");
    c.scale(0.5, 0.5); drawBase(c, b.id, b.capacity, "gold", { preview: true });
    el.addEventListener("click", function () { selectBase(b.id); });
    basesEl.appendChild(el);
  });
  function selectBase(id) {
    if (state.base !== id) { state.base = id; state.picked = state.picked.slice(0, baseDef(id).capacity); resetStage = true; }
    renderShelf(); renderPlate(); go(2);
  }

  // ===== STEP 2: 画面いっぱいのチャーム棚 + 動かせるトレー =====
  var shelf = $("#shelf"), tray = $("#tray");
  function hash(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); }
  function renderShelf() {
    shelf.innerHTML = "";
    CHARMS.forEach(function (c) {
      var b = document.createElement("button"), hs = hash(c.id);
      b.className = "bf-charm"; b.dataset.id = c.id; b.setAttribute("aria-label", c.name);
      var rot = (hs % 41) - 20, sc = 0.82 + (hs % 17) / 100 * (c.scale || 1), dx = (hs % 13) - 6, dy = ((hs >> 3) % 13) - 6;
      b.innerHTML = '<img src="' + c.file + '" alt="' + c.name + '" draggable="false" style="transform:translate(' + dx + "px," + dy + "px) rotate(" + rot + "deg) scale(" + Math.min(sc, 1.05) + ')">';
      if (c.back) {
        var fb = document.createElement("span"); fb.className = "bf-flip"; fb.title = "裏を見る"; fb.textContent = "↻";
        fb.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
        fb.addEventListener("click", function (e) { e.stopPropagation(); flipShelf(c.id, b.querySelector("img")); });
        b.appendChild(fb);
      }
      b.addEventListener("pointerdown", function (e) { startDrag(e, c.id, b.querySelector("img"), "shelf"); });
      shelf.appendChild(b);
    });
    syncShelf();
  }
  function flipShelf(id, imgEl) {
    var base = imgEl.style.transform;
    imgEl.animate([{ transform: base + " rotateY(0deg)" }, { transform: base + " rotateY(90deg)" }], { duration: 160, easing: "ease-in" }).onfinish = function () {
      face[id] = face[id] ? 0 : 1; imgEl.src = srcOf(id); renderPlate();
      imgEl.animate([{ transform: base + " rotateY(-90deg)" }, { transform: base + " rotateY(0deg)" }], { duration: 180, easing: "ease-out" });
    };
  }
  function syncShelf() {
    shelf.querySelectorAll(".bf-charm").forEach(function (b) { b.classList.toggle("is-picked", state.picked.indexOf(b.dataset.id) > -1); });
  }
  function addCharm(id, fromImg) {
    var cap = baseDef(state.base).capacity;
    if (state.picked.indexOf(id) > -1) return;
    if (state.picked.length >= cap) { flash(tray); return; }
    state.picked.push(id); syncShelf(); renderPlate();
    if (fromImg) fly(fromImg, state.picked.length - 1);
  }
  function removeCharm(id) { var i = state.picked.indexOf(id); if (i > -1) state.picked.splice(i, 1); syncShelf(); renderPlate(); }
  function flash(el) { el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(0)" }], { duration: 260 }); }
  function fly(imgEl, slotIdx) {
    var target = $("#plateSlots").children[slotIdx]; if (!target) return;
    var a = imgEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    var g = document.createElement("img"); g.src = imgEl.src; g.className = "bf-fly";
    g.style.cssText += "left:" + a.left + "px;top:" + a.top + "px;width:" + a.width + "px;height:" + a.height + "px";
    document.body.appendChild(g);
    var anim = g.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + (b.left - a.left + (b.width - a.width) / 2) + "px," + (b.top - a.top + (b.height - a.height) / 2) + "px) scale(" + (b.width / a.width * .85) + ")", opacity: .9 }], { duration: 380, easing: "cubic-bezier(.3,.7,.3,1)" });
    anim.onfinish = function () { g.remove(); };
  }
  function renderPlate() {
    var def = baseDef(state.base), cap = def.capacity;
    $("#plateBase").textContent = def.name;
    $("#plateCount").textContent = state.picked.length + " / " + cap;
    var box = $("#plateSlots"); box.innerHTML = "";
    for (var i = 0; i < cap; i++) {
      var s = document.createElement("div"), id = state.picked[i];
      s.className = "bf-slot" + (id ? " has" : "");
      if (id) {
        s.innerHTML = '<img src="' + srcOf(id) + '" alt="" draggable="false">'; s.title = "タップで戻す・外にドラッグでも戻せます";
        s.addEventListener("pointerdown", (function (cid, el) { return function (e) { e.stopPropagation(); startDrag(e, cid, el.querySelector("img"), "tray"); }; })(id, s));
      }
      box.appendChild(s);
    }
    $("#next2").disabled = state.picked.length === 0;
  }
  // --- ドラッグ（マウス/ペン）。タッチはタップで出し入れ（スクロールを邪魔しないため） ---
  var dg = null;
  function overTray(x, y) { var r = tray.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  function startDrag(e, id, imgEl, from) {
    if (e.button > 0) return;
    dg = { id: id, img: imgEl, from: from, x0: e.clientX, y0: e.clientY, moved: false, ghost: null, touch: e.pointerType === "touch" };
  }
  document.addEventListener("pointermove", function (e) {
    if (trayDrag) { moveTray(e); return; }
    if (!dg || dg.touch) return;
    if (!dg.moved && Math.hypot(e.clientX - dg.x0, e.clientY - dg.y0) > 8) {
      dg.moved = true;
      var r = dg.img.getBoundingClientRect(), g = document.createElement("img");
      g.src = dg.img.src; g.className = "bf-ghost"; g.style.width = Math.min(r.width, 130) + "px"; g.style.height = Math.min(r.height, 130) + "px";
      document.body.appendChild(g); dg.ghost = g; document.body.classList.add("bf-dragging");
      if (dg.from === "shelf") dg.img.parentNode.classList.add("is-lifted");
    }
    if (dg.moved) {
      dg.ghost.style.left = e.clientX + "px"; dg.ghost.style.top = e.clientY + "px";
      tray.classList.toggle("is-over", dg.from === "shelf" && overTray(e.clientX, e.clientY));
    }
  });
  function endDrag(e, cancel) {
    if (trayDrag) { trayDrag = null; tray.classList.remove("is-moving"); return; }
    if (!dg) return;
    var d = dg; dg = null;
    document.body.classList.remove("bf-dragging"); tray.classList.remove("is-over");
    var cell = d.from === "shelf" ? d.img.parentNode : null; if (cell) cell.classList.remove("is-lifted");
    if (d.ghost) d.ghost.remove();
    if (cancel) return;
    if (d.moved) {
      var inTray = overTray(e.clientX, e.clientY);
      if (d.from === "shelf" && inTray) addCharm(d.id);
      else if (d.from === "tray" && !inTray) removeCharm(d.id);
    } else if (d.from === "shelf") { // クリック
      if (state.picked.indexOf(d.id) > -1) removeCharm(d.id); else addCharm(d.id, d.img);
    } else { removeCharm(d.id); }
  }
  document.addEventListener("pointerup", function (e) { endDrag(e, false); });
  document.addEventListener("pointercancel", function (e) { endDrag(e, true); });

  // --- トレーを画面のどこにでも動かせる ---
  var trayDrag = null, trayPosSet = false;
  function placeTrayDefault() {
    if (trayPosSet) { clampTray(); return; }
    var w = tray.offsetWidth, h = tray.offsetHeight;
    tray.style.left = Math.max(8, (innerWidth - w) / 2) + "px"; tray.style.top = Math.max(60, innerHeight - h - 24) + "px"; trayPosSet = true;
  }
  function clampTray() {
    var w = tray.offsetWidth, h = tray.offsetHeight, l = parseFloat(tray.style.left) || 0, t = parseFloat(tray.style.top) || 0;
    tray.style.left = Math.min(Math.max(0, l), Math.max(0, innerWidth - w)) + "px"; tray.style.top = Math.min(Math.max(0, t), Math.max(0, innerHeight - h)) + "px";
  }
  tray.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button") || e.target.closest(".bf-slot.has")) return;
    var r = tray.getBoundingClientRect();
    trayDrag = { dx: e.clientX - r.left, dy: e.clientY - r.top }; tray.classList.add("is-moving"); e.preventDefault();
  });
  function moveTray(e) { tray.style.left = (e.clientX - trayDrag.dx) + "px"; tray.style.top = (e.clientY - trayDrag.dy) + "px"; clampTray(); }
  window.addEventListener("resize", function () { if (state.step === 2) clampTray(); });
  $("#back2").addEventListener("click", function () { go(1); });
  $("#next2").addEventListener("click", function () { go(3); });

  // ===== STEP 3: stage =====
  var cv = $("#stage"), sctx = cv.getContext("2d"), SC = cv.width / W;
  var items = [];      // {id, img, w, h, px, py, tx, ty, a, av, s, ts, mode:'slot'|'tray'|'drag', slot, tray, lx, ly}
  var slotOwner = [], resetStage = true, running = false, last = 0, hot = -1;
  var drag = null, ptr = { x: -999, y: -999, vx: 0, vy: 0, t: 0, down: false };

  function trayPos(i) { var col = i % 5, row = Math.floor(i / 5); return { x: 160 + col * 120, y: 780 + row * 110 }; }
  function sizeOf(id) { var im = imgOf(id), k = (charmById[id].scale || 1) * 100 / Math.max(im.naturalWidth || 1, im.naturalHeight || 1); return { w: (im.naturalWidth || 100) * k, h: (im.naturalHeight || 100) * k }; }

  function syncItems() {
    var cap = baseDef(state.base).capacity;
    if (resetStage) { items = []; slotOwner = []; resetStage = false; }
    items = items.filter(function (it) { if (state.picked.indexOf(it.id) < 0) { if (it.mode === "slot") slotOwner[it.slot] = null; return false; } return true; });
    for (var s = 0; s < cap; s++) if (slotOwner[s] === undefined) slotOwner[s] = null;
    slotOwner.length = cap;
    state.picked.forEach(function (id, idx) {
      var it = items.filter(function (x) { return x.id === id; })[0];
      if (!it) {
        var sz = sizeOf(id), tp = trayPos(idx);
        it = { id: id, w: sz.w, h: sz.h, px: tp.x, py: tp.y, a: 0, av: 0, s: .75, mode: "tray", slot: -1, tray: idx, vx: 0, fl: -1 };
        items.push(it);
      }
      it.tray = idx;
    });
  }
  function sizesRefresh() { items.forEach(function (it) { var sz = sizeOf(it.id); it.w = sz.w; it.h = sz.h; }); }
  function flipItem(it) { if (!charmById[it.id].back || it.fl >= 0) return; it.fl = 0; it.swapped = false; }
  function target(it) {
    if (it.mode === "slot") { var g = geometry(state.base, slotOwner.length)[it.slot]; return { x: g.x, y: g.y, s: 1 }; }
    var t = trayPos(it.tray); return { x: t.x, y: t.y - it.h * .5 * .75, s: .75 };
  }

  function step(dt) {
    var hotNow = -1;
    items.forEach(function (it) {
      var t, ox = it.px;
      if (it.mode === "drag") { t = { x: drag.x - drag.ox, y: drag.y - drag.oy, s: 1.08 }; var k = Math.min(1, dt * 28); it.px += (t.x - it.px) * k; it.py += (t.y - it.py) * k; }
      else { t = target(it); var k2 = Math.min(1, dt * 13); it.px += (t.x - it.px) * k2; it.py += (t.y - it.py) * k2; }
      it.s += (t.s - it.s) * Math.min(1, dt * 14);
      if (it.fl >= 0) {
        it.fl += dt / 0.42;
        if (it.fl >= .5 && !it.swapped) { face[it.id] = face[it.id] ? 0 : 1; var z = sizeOf(it.id); it.w = z.w; it.h = z.h; it.swapped = true; }
        if (it.fl >= 1) it.fl = -1;
      }
      var ax = ((it.px - ox) / Math.max(dt, 1e-3) - (it.vx || 0)) / Math.max(dt, 1e-3);
      it.vx = (it.px - ox) / Math.max(dt, 1e-3);
      ax = Math.max(-9000, Math.min(9000, ax));
      var L = Math.max(46, it.h * .55), g = 2600;
      var kRest = it.mode === "tray" ? 90 : 0;               // trayでは平らに戻す
      var acc = -(g / L) * Math.sin(it.a) - (ax / L) * Math.cos(it.a) - kRest * it.a - (it.mode === "tray" ? 12 : 2.4) * it.av;
      it.av += acc * dt; it.a += it.av * dt;
      if (it.a > 1.4) { it.a = 1.4; it.av *= -.3; } if (it.a < -1.4) { it.a = -1.4; it.av *= -.3; }
    });
    // pointer swipe → impulse on hanging charms
    if (ptr.t && performance.now() - ptr.t < 60 && !drag) {
      items.forEach(function (it) {
        if (it.mode !== "slot") return;
        var d = Math.hypot(ptr.x - it.px, ptr.y - (it.py + it.h * .5));
        if (d < it.h * .7 + 40) it.av += -ptr.vx * 0.0016 * (1 - d / (it.h * .7 + 40)) * dt * 60;
      });
      ptr.vx *= .6;
    }
    if (drag) { hotNow = nearestSlot(drag.x - drag.ox, drag.y - drag.oy, 90); }
    hot = hotNow;
  }
  function nearestSlot(x, y, r) {
    var g = geometry(state.base, slotOwner.length), best = -1, bd = r;
    g.forEach(function (s, i) { var d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  function render(c, exportMode) {
    c.setTransform(SC, 0, 0, SC, 0, 0);
    c.clearRect(0, 0, W, H);
    c.fillStyle = exportMode ? "#F5F4F2" : "#F5F4F2"; c.fillRect(0, 0, W, H);
    drawBase(c, state.base, slotOwner.length, state.metal, { hot: exportMode ? -1 : hot, preview: exportMode });
    var m = METAL[state.metal];
    if (!exportMode) {
      c.fillStyle = "#FFFFFF"; rr(c, 40, 690, 720, 270, 8); c.fill();
      c.fillStyle = "#9A9A9A"; c.font = "300 20px Jost, sans-serif"; c.fillText("TRAY", 64, 726);
      // 空いている場所の目安
      items.forEach(function (it) { if (it.mode !== "tray") { var tp = trayPos(it.tray); c.beginPath(); c.arc(tp.x, tp.y - 40, 46, 0, 7); c.strokeStyle = "#E4E4E4"; c.setLineDash([5, 6]); c.lineWidth = 2; c.stroke(); c.setLineDash([]); } });
    }
    var order = items.slice().sort(function (a, b) { return (a.mode === "drag") - (b.mode === "drag") || (a.slot - b.slot); });
    order.forEach(function (it) {
      if (exportMode && it.mode !== "slot") return;
      var im = imgOf(it.id); if (!im.complete || !im.naturalWidth) im = imgs[it.id]; if (!im.complete || !im.naturalWidth) return;
      c.save(); c.translate(it.px, it.py); c.rotate(it.a); c.scale(it.s, it.s);
      if (it.fl >= 0) c.scale(Math.max(0.04, Math.abs(Math.cos(it.fl * Math.PI))), 1);
      if (it.mode !== "tray") {
        c.beginPath(); c.arc(0, 4, 8, 0, 7); c.lineWidth = 3.4; c.strokeStyle = m.dark; c.stroke();
        c.lineWidth = 1; c.strokeStyle = m.light; c.stroke();
      }
      c.shadowColor = "rgba(0,0,0,.2)"; c.shadowBlur = 10 * SC; c.shadowOffsetY = 5 * SC;
      c.drawImage(im, -it.w / 2, 10, it.w, it.h);
      c.restore();
    });
  }

  function loop(now) {
    if (!running) return;
    var dt = Math.min(1 / 30, (now - last) / 1000 || 1 / 60); last = now;
    step(dt); render(sctx, false); requestAnimationFrame(loop);
  }
  function startStage() { syncItems(); sizesRefresh(); updateStatus(); if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } }

  function toLogical(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height }; }
  function hit(x, y) {
    for (var i = items.length - 1; i >= 0; i--) {
      var it = items[i], dx = x - it.px, dy = y - it.py, ca = Math.cos(-it.a), sa = Math.sin(-it.a);
      var lx = (dx * ca - dy * sa) / it.s, ly = (dx * sa + dy * ca) / it.s;
      if (Math.abs(lx) <= it.w / 2 + 8 && ly >= -10 && ly <= it.h + 16) return it;
    }
    return null;
  }
  cv.addEventListener("pointerdown", function (e) {
    var p = toLogical(e), it = hit(p.x, p.y); ptr.down = true;
    if (!it) return;
    cv.setPointerCapture(e.pointerId); cv.classList.add("is-grab");
    items.splice(items.indexOf(it), 1); items.push(it);
    drag = { it: it, x: p.x, y: p.y, ox: p.x - it.px, oy: p.y - it.py, sx: p.x, sy: p.y, t: performance.now(), from: { mode: it.mode, slot: it.slot } };
    it.mode = "drag"; if (drag.from.mode === "slot") slotOwner[drag.from.slot] = null;
    e.preventDefault();
  });
  cv.addEventListener("pointermove", function (e) {
    var p = toLogical(e), now = performance.now();
    if (ptr.t) { var dt = Math.max(1, now - ptr.t); ptr.vx = (p.x - ptr.x) / dt * 1000; ptr.vy = (p.y - ptr.y) / dt * 1000; }
    ptr.x = p.x; ptr.y = p.y; ptr.t = now;
    if (drag) { drag.x = p.x; drag.y = p.y; }
  });
  function release() {
    if (!drag) return;
    var it = drag.it, from = drag.from, moved = Math.hypot(drag.x - drag.sx, drag.y - drag.sy), quick = performance.now() - drag.t < 300;
    var s = nearestSlot(drag.x - drag.ox, drag.y - drag.oy, 90);
    if (moved < 6 && quick) { // タップ：その場でゆらす
      s = -2; it.av += (Math.random() < .5 ? -1 : 1) * 5; flipItem(it);
    }
    if (s === -2) { put(it, from.mode === "slot" ? from.slot : -1, from); }
    else if (s >= 0) {
      var other = slotOwner[s];
      if (other) { // 入れ替え
        if (from.mode === "slot") { place(other, from.slot); } else { other.mode = "tray"; other.slot = -1; slotOwner[s] = null; }
      }
      place(it, s);
    } else { if (from.mode === "slot") place(it, from.slot); else { it.mode = "tray"; it.slot = -1; } }
    drag = null; cv.classList.remove("is-grab"); updateStatus();
  }
  function put(it, slot, from) { if (from.mode === "slot") place(it, slot); else { it.mode = "tray"; it.slot = -1; } }
  function place(it, s) { it.mode = "slot"; it.slot = s; slotOwner[s] = it; }
  cv.addEventListener("pointerup", release);
  cv.addEventListener("pointercancel", release);
  cv.addEventListener("pointerleave", function () { ptr.t = 0; });

  function updateStatus() {
    var placed = items.filter(function (i) { return i.mode === "slot" || i.mode === "drag"; }).length, left = items.length - placed;
    $("#status").textContent = left ? "トレーにあと " + left + " 個。ドラッグしてベースの●に近づけてください。" : (items.length ? "全部つきました。さわってゆらしたり、入れ替えたりできます。" : "");
    var def = baseDef(state.base), n = items.length, ch = CFG.charmPrice * n;
    $("#sBaseName").textContent = def.name + "  " + def.ja; $("#sBase").textContent = yen(def.price);
    $("#sN").textContent = "× " + n; $("#sCharms").textContent = yen(ch); $("#sTotal").textContent = yen(def.price + ch);
  }
  function orderMail() {
    var def = baseDef(state.base), n = state.picked.length;
    var body = "チャームビュッフェ（オンライン）の注文について相談したいです。\n\nベース：" + def.ja + "（" + state.metal.toUpperCase() + "）\nチャーム（" + n + "個）：\n" +
      state.picked.map(function (id, i) { var it = items.filter(function (x) { return x.id === id; })[0]; return (i + 1) + ". " + charmById[id].name + (it && it.mode === "slot" ? "（位置 " + (it.slot + 1) + "）" : ""); }).join("\n") +
      "\n\n合計：" + yen(def.price + CFG.charmPrice * n) + "（税込）\n";
    var to = (window.CHARMIX_INFO && CHARMIX_INFO.contact) || CFG.contact;
    return to + (to.indexOf("?") > -1 ? "&" : "?") + "subject=" + encodeURIComponent("オンラインチャームビュッフェのご相談") + "&body=" + encodeURIComponent(body);
  }
  // 注文：Stripe決済（/api/checkout）。キー未設定の間はメール相談に切り替わる
  $("#order").addEventListener("click", function () {
    var btn = this; if (!state.picked.length) return;
    btn.disabled = true; $("#orderNote").textContent = "決済ページを準備しています…";
    var layout = items.map(function (it) { return { id: it.id, slot: it.mode === "slot" ? it.slot : null, face: face[it.id] ? "back" : "front" }; });
    fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ base: state.base, metal: state.metal, charms: layout }) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (res.ok && res.j.url) { location.href = res.j.url; return; }
        throw new Error(res.j && res.j.error || "unavailable");
      })
      .catch(function () {
        btn.disabled = false;
        $("#orderNote").innerHTML = '試作版のため、オンライン決済はまだ開通していません。<a href="' + orderMail() + '" style="text-decoration:underline">この内容をメールで相談する</a>';
      });
  });
  document.querySelectorAll("[data-metal]").forEach(function (b) {
    b.addEventListener("click", function () {
      state.metal = b.dataset.metal;
      document.querySelectorAll("[data-metal]").forEach(function (x) { x.classList.toggle("is-active", x === b); });
    });
  });
  $("#auto").addEventListener("click", function () {
    var order = slotOwner.map(function (_, i) { return i; }), mid = (order.length - 1) / 2;
    order.sort(function (a, b) { return Math.abs(a - mid) - Math.abs(b - mid) || a - b; });
    items.forEach(function (it) { if (it.mode === "tray") { for (var k = 0; k < order.length; k++) if (!slotOwner[order[k]]) { place(it, order[k]); break; } } });
    updateStatus();
  });
  $("#reset").addEventListener("click", function () { items.forEach(function (it) { if (it.mode === "slot") { slotOwner[it.slot] = null; it.mode = "tray"; it.slot = -1; it.av += 3; } }); updateStatus(); });
  $("#back3").addEventListener("click", function () { go(2); });
  $("#save").addEventListener("click", function () {
    var c = document.createElement("canvas"); c.width = cv.width; c.height = cv.height;
    render(c.getContext("2d"), true);
    c.toBlob(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "charmix-my-charm.png"; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000); });
  });

  // ===== steps =====
  function go(n) {
    state.step = n; running = n === 3 ? running : false;
    [1, 2, 3].forEach(function (i) { $("#step" + i).hidden = i !== n; });
    document.querySelectorAll("#steps li").forEach(function (li) { var i = +li.dataset.step; li.classList.toggle("is-current", i === n); li.classList.toggle("is-done", i < n); });
    document.body.classList.toggle("bf-lock", n === 2);
    if (n === 2) { placeTrayDefault(); }
    if (n === 3) { startStage(); }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.querySelectorAll("#steps li").forEach(function (li) {
    li.style.cursor = "pointer";
    li.addEventListener("click", function () { var i = +li.dataset.step; if (i === 1 || (i === 2 && state.base) || (i === 3 && state.base && state.picked.length)) go(i); });
  });

  if (/[?&]paid=1/.test(location.search)) {
    $("#step1 .bf-lead").innerHTML = "ご注文ありがとうございます。決済が完了しました。内容を確認のうえ、メールでご連絡します。";
  }

  // debug hook for tests
  window.__bf = { state: state, items: function () { return items; }, geometry: geometry };
})();
