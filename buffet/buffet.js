(function () {
  var CFG = window.CHARMIX_BUFFET, CHARMS = window.CHARMIX_CHARMS || [];
  var $ = function (s) { return document.querySelector(s); };
  var yen = function (n) { return "¥" + n.toLocaleString("ja-JP"); };
  var state = { step: 1, base: null, picked: [], metal: "gold" };
  var charmById = {}; CHARMS.forEach(function (c) { charmById[c.id] = c; });
  var imgs = {};
  CHARMS.forEach(function (c) { var im = new Image(); im.src = c.file; imgs[c.id] = im; });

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

  function geometry(id, n) {
    var slots = [], i;
    if (id === "bracelet") {
      for (i = 0; i < n; i++) { var t = (i + 1) / (n + 1); var by = 220 + 4 * 150 * t * (1 - t), dr = i % 2 ? 52 : 0; slots.push({ x: 100 + 600 * t, y: by + dr, by: by }); }
    } else {
      for (i = 0; i < n; i++) slots.push({ x: 400 + (i - (n - 1) / 2) * (440 / Math.max(n - 1, 1)), y: 338 + (i % 2 ? 52 : 0), by: 338 });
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
      ctx.beginPath(); ctx.arc(400, 150, 50, 0, 7); ctx.lineWidth = 9; ctx.strokeStyle = m.dark; ctx.stroke();
      ctx.lineWidth = 2.4; ctx.strokeStyle = m.light; ctx.stroke();
      for (i = 0; i <= 50; i++) pts.push({ x: 400, y: 206 + (i / 50) * 112 });
      drawChainLine(c, pts, metal);
      var g = ctx.createLinearGradient(0, 322, 0, 346);
      g.addColorStop(0, m.light); g.addColorStop(1, m.dark);
      ctx.fillStyle = g; rr(ctx, 160, 322, 480, 18, 9); ctx.fill();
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
    el.className = "bf-base" + (b.available ? "" : " is-off");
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

  // ===== STEP 2: choose charms =====
  var shelf = $("#shelf");
  function renderShelf() {
    shelf.innerHTML = "";
    CHARMS.forEach(function (c) {
      var b = document.createElement("button");
      b.className = "bf-charm"; b.dataset.id = c.id; b.setAttribute("aria-label", c.name);
      b.innerHTML = '<img src="' + c.file + '" alt="' + c.name + '" loading="lazy">';
      b.addEventListener("click", function () { toggleCharm(c.id, b); });
      shelf.appendChild(b);
    });
    syncShelf();
  }
  function syncShelf() {
    shelf.querySelectorAll(".bf-charm").forEach(function (b) { b.classList.toggle("is-picked", state.picked.indexOf(b.dataset.id) > -1); });
  }
  function toggleCharm(id, srcEl) {
    var i = state.picked.indexOf(id), cap = baseDef(state.base).capacity;
    if (i > -1) { state.picked.splice(i, 1); }
    else {
      if (state.picked.length >= cap) { flash($("#plateCount")); return; }
      state.picked.push(id);
      fly(srcEl.querySelector("img"), state.picked.length - 1);
    }
    syncShelf(); renderPlate();
  }
  function flash(el) { el.animate([{ opacity: 1 }, { opacity: .2 }, { opacity: 1 }], { duration: 400 }); }
  function fly(imgEl, slotIdx) {
    setTimeout(function () {
      var target = $("#plateSlots").children[slotIdx]; if (!target || !imgEl.getBoundingClientRect) return;
      var a = imgEl.getBoundingClientRect(), b = target.getBoundingClientRect();
      var g = document.createElement("img"); g.src = imgEl.src; g.className = "bf-fly";
      g.style.cssText += "left:" + a.left + "px;top:" + a.top + "px;width:" + a.width + "px;height:" + a.height + "px";
      document.body.appendChild(g);
      var anim = g.animate([{ transform: "none", opacity: 1 }, { transform: "translate(" + (b.left - a.left + (b.width - a.width) / 2) + "px," + (b.top - a.top + (b.height - a.height) / 2) + "px) scale(" + (b.width / a.width * .85) + ")", opacity: .9 }], { duration: 420, easing: "cubic-bezier(.3,.7,.3,1)" });
      anim.onfinish = function () { g.remove(); };
    }, 0);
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
        s.innerHTML = '<img src="' + charmById[id].file + '" alt="">'; s.title = "タップで戻す";
        s.addEventListener("click", (function (cid) { return function () { toggleCharm(cid); }; })(id));
      }
      box.appendChild(s);
    }
    var n = state.picked.length, base = CFG.prices.base, ch = CFG.prices.charm * n;
    $("#pBase").textContent = yen(base); $("#pN").textContent = "× " + n; $("#pCharms").textContent = yen(ch); $("#pTotal").textContent = yen(base + ch);
    $("#next2").disabled = n === 0;
  }
  $("#back2").addEventListener("click", function () { go(1); });
  $("#next2").addEventListener("click", function () { go(3); });

  // ===== STEP 3: stage =====
  var cv = $("#stage"), sctx = cv.getContext("2d"), SC = cv.width / W;
  var items = [];      // {id, img, w, h, px, py, tx, ty, a, av, s, ts, mode:'slot'|'tray'|'drag', slot, tray, lx, ly}
  var slotOwner = [], resetStage = true, running = false, last = 0, hot = -1;
  var drag = null, ptr = { x: -999, y: -999, vx: 0, vy: 0, t: 0, down: false };

  function trayPos(i) { var col = i % 5, row = Math.floor(i / 5); return { x: 160 + col * 120, y: 780 + row * 110 }; }
  function sizeOf(id) { var im = imgs[id], k = (charmById[id].scale || 1) * 90 / Math.max(im.naturalWidth || 1, im.naturalHeight || 1); return { w: (im.naturalWidth || 100) * k, h: (im.naturalHeight || 100) * k }; }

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
        it = { id: id, w: sz.w, h: sz.h, px: tp.x, py: tp.y, a: 0, av: 0, s: .75, mode: "tray", slot: -1, tray: idx, vx: 0 };
        items.push(it);
      }
      it.tray = idx;
    });
  }
  function sizesRefresh() { items.forEach(function (it) { var sz = sizeOf(it.id); it.w = sz.w; it.h = sz.h; }); }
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
      var im = imgs[it.id]; if (!im.complete || !im.naturalWidth) return;
      c.save(); c.translate(it.px, it.py); c.rotate(it.a); c.scale(it.s, it.s);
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
      s = -2; it.av += (Math.random() < .5 ? -1 : 1) * 5;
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
    var n = items.length, ch = CFG.prices.charm * n;
    $("#sBase").textContent = yen(CFG.prices.base); $("#sN").textContent = "× " + n; $("#sCharms").textContent = yen(ch); $("#sTotal").textContent = yen(CFG.prices.base + ch);
    $("#order").href = orderMail();
  }
  function orderMail() {
    var def = baseDef(state.base), n = state.picked.length;
    var body = "チャームビュッフェ（オンライン）の注文について相談したいです。\n\nベース：" + def.ja + "（" + state.metal.toUpperCase() + "）\nチャーム（" + n + "個）：\n" +
      state.picked.map(function (id, i) { var it = items.filter(function (x) { return x.id === id; })[0]; return (i + 1) + ". " + charmById[id].name + (it && it.mode === "slot" ? "（位置 " + (it.slot + 1) + "）" : ""); }).join("\n") +
      "\n\n合計：" + yen(CFG.prices.base + CFG.prices.charm * n) + "（税込）\n";
    var to = (window.CHARMIX_INFO && CHARMIX_INFO.contact) || CFG.contact;
    return to + (to.indexOf("?") > -1 ? "&" : "?") + "subject=" + encodeURIComponent("オンラインチャームビュッフェのご相談") + "&body=" + encodeURIComponent(body);
  }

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
    if (n === 3) { startStage(); }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.querySelectorAll("#steps li").forEach(function (li) {
    li.style.cursor = "pointer";
    li.addEventListener("click", function () { var i = +li.dataset.step; if (i === 1 || (i === 2 && state.base) || (i === 3 && state.base && state.picked.length)) go(i); });
  });

  // debug hook for tests
  window.__bf = { state: state, items: function () { return items; }, geometry: geometry };
})();
