/* チャームの食堂（試作）：入口・見せ方の切り替え・レシート・完成カード。チャームやチェーンの仕組みは buffet.js */
(function () {
  var B = window.__bf, $ = function (s) { return document.querySelector(s); };
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INK = "#1c1410";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var r = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[r]; a[r] = t; } return a; }

  var uid = 0;
  function domeSVG() {
    var g = "dg" + (++uid), k = "dc" + uid;
    return '<svg viewBox="0 0 600 332"><defs><linearGradient id="' + g + '"><stop offset="0" stop-color="#8f979c"/><stop offset=".16" stop-color="#f7fafb"/><stop offset=".34" stop-color="#c4cbd0"/><stop offset=".62" stop-color="#eef2f4"/><stop offset=".86" stop-color="#9aa3a9"/><stop offset="1" stop-color="#6f787e"/></linearGradient><clipPath id="' + k + '"><path d="M22 306C22 140 146 52 300 52s278 88 278 254z"/></clipPath></defs><circle cx="300" cy="26" r="21" fill="url(#' + g + ')" stroke="' + INK + '" stroke-width="6"/><path d="M22 306C22 140 146 52 300 52s278 88 278 254z" fill="url(#' + g + ')" stroke="' + INK + '" stroke-width="7"/><g clip-path="url(#' + k + ')"><path d="M92 300C96 186 150 108 232 82c-62 50-92 122-94 218z" fill="#fff" opacity=".85"/><path d="M470 300c0-90-30-160-84-204 90 30 136 104 140 204z" fill="#5f6a72" opacity=".3"/></g><rect x="4" y="300" width="592" height="27" rx="13" fill="url(#' + g + ')" stroke="' + INK + '" stroke-width="7"/></svg>';
  }

  // ===== 入口：ふたが開いて、チャームが飛び出す =====
  var enter = $("#enter"), pile = $("#pile"), plate = $("#plate"), opened = false, phys = null, timer = 0;
  $("#dome").innerHTML = domeSVG();
  plate.innerHTML = '<svg viewBox="0 0 700 92"><ellipse cx="350" cy="40" rx="345" ry="34" fill="#dfe5e8" stroke="' + INK + '" stroke-width="7"/><ellipse cx="350" cy="35" rx="285" ry="20" fill="#aab4ba"/><path d="M8 48c40 40 200 40 342 40s302 0 342-40c-60 26-200 28-342 28S70 74 8 48z" fill="#8b959b" stroke="' + INK + '" stroke-width="6"/></svg>';
  var STARS = ["018", "052", "066", "126", "067", "119", "111", "072", "096", "103", "045", "117", "062", "048", "004", "123", "120", "118", "027", "129", "010", "024", "110", "114", "090", "128", "077", "034"];
  function startPile() {
    var M = window.Matter; if (!M) return null;
    var vw = innerWidth, vh = innerHeight, r = plate.getBoundingClientRect(), small = vw < 760;
    var k = Math.min(r.width / 330, 2.3), en = M.Engine.create(), W = M.Bodies, fl = parseFloat(getComputedStyle(enter, "::after").height) || 40;
    en.gravity.y = 1.15;
    var st = { isStatic: true, friction: .9 };
    M.Composite.add(en.world, [
      W.rectangle(r.left + r.width / 2, r.top + r.height * .42 + 20, r.width * .86, 40, st),
      W.rectangle(r.left + r.width * .03, r.top + r.height * .2, 12, 40, { isStatic: true, angle: -.5 }), W.rectangle(r.right - r.width * .03, r.top + r.height * .2, 12, 40, { isStatic: true, angle: .5 }),
      W.rectangle(vw / 2, vh - fl * .5 + 60, vw * 3, 120, st),
      W.rectangle(-60, vh / 2, 120, vh * 6, st), W.rectangle(vw + 60, vh / 2, 120, vh * 6, st)
    ]);
    var items = STARS.slice(0, small ? 17 : 28).map(function (n) { return B.byId["ch-" + n]; }).filter(function (c) { return c && c.fmm && !B.soldOut(c.id); }).map(function (c, i) {
      var w = c.fmm.w * k, h = c.fmm.h * k, im = el("img"); im.src = c.file; im.alt = ""; im.style.width = w + "px"; im.style.height = h + "px"; pile.appendChild(im);
      var x = r.left + r.width * (.3 + .4 * Math.random()), y = r.top - 30 - Math.random() * r.width * .16;
      var o = { friction: .6, restitution: .28, frictionAir: .012, angle: Math.random() * 2 - 1 }, sq = Math.abs(w / h - 1) < .22;
      var b = sq ? W.circle(x, y, (w + h) / 4 * .9, o) : W.rectangle(x, y, w * .9, h * .9, Object.assign(o, { chamfer: { radius: Math.min(w, h) * .22 } }));
      M.Body.setVelocity(b, { x: (Math.random() - .5) * (small ? 11 : 19), y: -(small ? 13 : 15) - Math.random() * (small ? 9 : 11) }); M.Body.setAngularVelocity(b, (Math.random() - .5) * .35);
      M.Composite.add(en.world, b); return { im: im, b: b, w: w, h: h };
    });
    function draw() { items.forEach(function (t) { t.im.style.transform = "translate(" + (t.b.position.x - t.w / 2) + "px," + (t.b.position.y - t.h / 2) + "px) rotate(" + t.b.angle + "rad)"; }); }
    var P = { on: true, items: items, kick: function (x, y, R, f) { items.forEach(function (t) { var dx = t.b.position.x - x, dy = t.b.position.y - y, d = Math.hypot(dx, dy) || 1; if (d < R) { M.Sleeping.set(t.b, false); M.Body.setVelocity(t.b, { x: dx / d * f * (1 - d / R) + (Math.random() - .5) * 4, y: -Math.abs(f) * (1 - d / R * .5) }); M.Body.setAngularVelocity(t.b, (Math.random() - .5) * .3); } }); } };
    if (calm) { for (var i = 0; i < 700; i++) M.Engine.update(en, 16.6); draw(); return P; }
    var last = performance.now(), acc = 0;
    (function loop(now) { if (!P.on) return; acc = Math.min(acc + Math.max(0, now - last), 60); last = now; while (acc >= 16.6) { M.Engine.update(en, 16.6); acc -= 16.6; } draw(); requestAnimationFrame(loop); })(last);
    return P;
  }
  function openLid() { if (opened) return; opened = true; clearTimeout(timer); enter.classList.add("is-open"); phys = startPile(); }
  function leave() {
    if (enter.classList.contains("is-gone")) return;
    var wait = 0; if (!opened) { openLid(); wait = calm ? 0 : 650; }
    setTimeout(function () {
      if (phys && !calm) phys.kick(innerWidth / 2, innerHeight, innerHeight * 2, 30);
      setTimeout(function () { enter.classList.add("is-gone"); document.documentElement.style.overflow = ""; $("#steps").scrollIntoView({ block: "nearest" }); }, calm ? 0 : 260);
      setTimeout(function () { if (phys) phys.on = false; enter.remove(); }, 1300);
    }, wait);
  }
  if (/[?&](paid=1|skip)/.test(location.search)) enter.remove();
  else {
    document.documentElement.style.overflow = "hidden";
    $("#dome").addEventListener("click", openLid); $("#enterGo").addEventListener("click", leave);
    pile.addEventListener("pointerdown", function (e) { if (phys) phys.kick(e.clientX, e.clientY + 30, 230, 19); });   // 山をつつくと跳ねる
    var arm = function () { timer = setTimeout(openLid, calm ? 0 : 2600); };
    if (document.readyState === "complete") arm(); else addEventListener("load", arm);
  }

  // ===== 見せ方の切り替え（ならべて見る／めくって選ぶ） =====
  var table = $("#step2"), shelf = $("#shelf"), cards = $("#cards"), view = "grid";
  try { if (localStorage.getItem("charmix_view") === "card") view = "card"; } catch (e) {}
  function wide() { return innerWidth >= 1080; }
  function setView(v, byUser) {
    view = v; try { localStorage.setItem("charmix_view", v); } catch (e) {}
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.view === v); });
    shelf.hidden = v === "card"; cards.hidden = v !== "card"; table.classList.toggle("is-card", v === "card");
    if (v === "card") { buildDeck(); if (wide() && B.state.step === 2 && B.E.ready && !B.isDockOpen()) B.setDockOpen(true); }
  }
  document.querySelectorAll("[data-view]").forEach(function (b) { b.addEventListener("click", function () { setView(b.dataset.view, true); }); });

  // ===== めくって選ぶ =====
  var deckEl = $("#deck"), order = [], deck = [], past = [], busy = false, COL = ["#ffd45c", "#ffb3c7", "#a6efcf", "#ff9a6b", "#c9b8ff", "#ffe9a8"];
  function avail(id) { var b = shelf.querySelector('[data-id="' + id + '"]'); return B.state.picked.indexOf(id) < 0 && !B.soldOut(id) && !(b && b.classList.contains("is-hidden")); }
  function buildDeck() {
    if (!order.length) order = shuffle(B.charms.map(function (c) { return c.id; }));
    deck = order.filter(avail); past = past.filter(function (p) { return B.byId[p.id]; }); drawDeck();
  }
  function cardEl(id, depth) {
    var c = B.byId[id], n = B.charms.indexOf(c), root = el("div", "nx-card"), box = el("div", "nx-in"), hd = el("header"), pic = el("div", "nx-pic"), im = el("img");
    hd.append(el("span", "", "No." + String(n + 1).padStart(3, "0")), el("b", "", "1点もの"));
    pic.style.setProperty("--c", COL[n % COL.length]); im.alt = ""; im.draggable = false; im.src = B.srcOf(id); pic.append(im);
    var p = el("p"), mm = c.fmm || c.mm, lie = !!c.sr; p.append(el("span", "", mm ? "よこ" + (lie ? mm.h : mm.w) + "mm たて" + (lie ? mm.w : mm.h) + "mm" : ""), el("span", "", B.yen(window.CHARMIX_BUFFET.charmPrice)));
    box.append(hd, pic, el("h3", "", c.name), p); root.append(box, el("div", "nx-stamp y", "つける"), el("div", "nx-stamp n", "あとで"));
    root.dataset.id = id; root._pic = pic; root._im = im; root._v = 0; rest(root, depth); return root;
  }
  function fit(root) {   // 実寸の比率のまま。大きいものは枠に合わせる
    var c = B.byId[root.dataset.id], m = c.fmm, w = root._pic.clientWidth, h = root._pic.clientHeight; if (!m || !w) return;
    var lie = !!c.sr, bw = lie ? m.h : m.w, bh = lie ? m.w : m.h, k = Math.min(w / 62, w * .9 / bw, h * .9 / bh);
    root._im.style.width = m.w * k + "px"; root._im.style.height = m.h * k + "px"; root._im.style.transform = lie ? "rotate(" + c.sr + "deg)" : "";
  }
  var REST = [[0, 0, 1.5], [-10, 8, -5], [12, 14, 7]];
  function rest(root, d) { var r = REST[d] || REST[2]; root.style.zIndex = 5 - d; root.style.transform = "translate(" + r[0] + "px," + r[1] + "px) rotate(" + r[2] + "deg)"; }
  function drawDeck(from) {
    deckEl.textContent = "";
    if (!deck.length) {
      var d = el("div", "nx-done"), again = el("button", "nx-btn", "もう一度めくる"); d.append(el("div", "", "これで全部めくりました。"), again);
      again.addEventListener("click", function () { order = []; past = []; buildDeck(); }); deckEl.append(d);
    }
    deck.slice(0, 3).reverse().forEach(function (id, i, a) { var root = cardEl(id, a.length - 1 - i); deckEl.append(root); fit(root); });
    if (deck[3]) new Image().src = B.srcOf(deck[3]);
    var top = deckEl.lastElementChild; if (deck.length) bind(top);
    if (from && deck.length) { var end = top.style.transform; top.style.transform = "translateX(" + from + "vw) rotate(" + from / 5 + "deg)"; top.offsetWidth; top.classList.add("move"); top.style.transform = end; }
    $("#cYes").disabled = $("#cNo").disabled = !deck.length; $("#cBack").disabled = !past.length;
  }
  function bind(root) {
    var s = null, y = root.querySelector(".y"), n = root.querySelector(".n");
    root.addEventListener("pointerdown", function (e) { if (busy || e.button > 0) return; s = { x: e.clientX, y: e.clientY, dx: 0, t: performance.now() }; root.classList.remove("move"); root.setPointerCapture(e.pointerId); });
    root.addEventListener("pointermove", function (e) {
      if (!s) return; s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
      root.style.transform = "translate(" + s.dx + "px," + s.dy * .4 + "px) rotate(" + s.dx / 14 + "deg)"; y.style.opacity = Math.min(1, Math.max(0, s.dx / 90)); n.style.opacity = Math.min(1, Math.max(0, -s.dx / 90));
    });
    function up(cancel) {
      if (!s) return; var d = s, quick = performance.now() - d.t < 300; s = null; root.classList.add("move");
      if (!cancel && Math.abs(d.dx) > (quick ? 45 : 90)) { send(d.dx > 0); return; }
      rest(root, 0); y.style.opacity = n.style.opacity = 0;
      if (!cancel && quick && Math.abs(d.dx) < 6) turn(root);
    }
    root.addEventListener("pointerup", function () { up(false); }); root.addEventListener("pointercancel", function () { up(true); });
  }
  function turn(root) {   // タップで表・裏（4面あるものは順番に）
    var c = B.byId[root.dataset.id], v = c.views && c.views.length > 1 ? c.views : c.back ? [{ img: c.file, label: "表" }, { img: c.back, label: "裏" }] : null; if (!v) return;
    var box = root.firstChild; root._v = (root._v + 1) % v.length; box.style.transform = "rotateY(90deg)";
    setTimeout(function () { root._im.src = root._v ? v[root._v].img : B.srcOf(c.id); root._im.style.objectFit = "contain"; box.style.transform = ""; $("#cMsg").textContent = v[root._v].label + "を見ています（" + (root._v + 1) + "／" + v.length + "）"; }, calm ? 0 : 160);
  }
  function send(yes) {
    if (busy || !deck.length) return; var id = deck[0], root = deckEl.lastElementChild;
    if (yes && !B.add(id, null, null, true)) { root.classList.add("move"); rest(root, 0); root.querySelectorAll(".nx-stamp").forEach(function (x) { x.style.opacity = 0; }); $("#cMsg").textContent = "チェーンもトレイもいっぱいです。どれかはずすと、つけられます。"; return; }
    busy = true; root.classList.add("move"); root.querySelector(yes ? ".y" : ".n").style.opacity = 1;
    var tg = yes ? (B.isDockOpen() ? $("#dockStage") : $("#strip").offsetParent ? $("#strip") : $("#dockHead")).getBoundingClientRect() : null, r = deckEl.getBoundingClientRect();
    root.style.transform = tg ? "translate(" + (tg.left + tg.width / 2 - r.left - r.width / 2) + "px," + (tg.top + tg.height / 2 - r.top - r.height / 2) + "px) scale(.12) rotate(14deg)" : "translate(-110vw,30px) rotate(-26deg)";
    past.push({ id: id, yes: yes }); $("#cMsg").textContent = yes ? "「" + B.byId[id].name + "」をつけました" : "あとでもう一度出てきます";
    setTimeout(function () { busy = false; order.splice(order.indexOf(id), 1); order.push(id); deck.shift(); if (!yes) deck.push(id); drawDeck(); }, calm ? 0 : 300);
  }
  $("#cYes").addEventListener("click", function () { send(true); }); $("#cNo").addEventListener("click", function () { send(false); });
  $("#cBack").addEventListener("click", function () {
    var p = past.pop(); if (!p || busy) return; if (p.yes && B.state.picked.indexOf(p.id) > -1) B.remove(p.id);
    order.splice(order.indexOf(p.id), 1); order.unshift(p.id); deck = order.filter(avail); drawDeck(p.yes ? 90 : -90); $("#cMsg").textContent = "ひとつ戻しました";
  });
  document.addEventListener("keydown", function (e) {
    if (view !== "card" || B.state.step !== 2 || document.activeElement === $("#q") || !$("#viewer").hidden || (enter.isConnected)) return;
    if (e.key === "ArrowRight") send(true); else if (e.key === "ArrowLeft") send(false);
  });
  function drawStrip() {
    var s = $("#strip"); s.textContent = ""; var on = B.state.picked;
    for (var i = 0; i < 8; i++) {
      if (!on[i]) { s.append(el("i")); continue; }
      (function (id) { var b = el("button"), im = el("img"); b.type = "button"; b.setAttribute("aria-label", B.byId[id].name + "をはずす"); im.src = B.srcOf(id); im.alt = ""; b.append(im); b.addEventListener("click", function () { B.remove(id); $("#cMsg").textContent = "「" + B.byId[id].name + "」をはずしました"; }); s.append(b); })(on[i]);
    }
  }
  // 別の場所（棚・おまかせ・トレイ）で選び直されたら、山札も合わせる
  document.addEventListener("bf:change", function () { drawStrip(); if (view === "card" && !busy) setTimeout(function () { if (busy) return; var top = deck[0]; deck = order.filter(avail); if (deck[0] !== top) drawDeck(); }, 0); });
  document.addEventListener("bf:filter", function () { if (view === "card" && order.length) buildDeck(); });

  // ===== シェフのおまかせ：トレイにふたをして、開けると中身が変わっている =====
  function lid() {
    if (calm) return; var st = $("#dockStage"), old = st.querySelector(".nx-lid"); if (old) old.remove();
    var d = el("div", "nx-lid"); d.innerHTML = domeSVG(); st.append(d);
    d.animate([
      { transform: "translateY(-130%)" }, { transform: "translateY(0)", offset: .14, easing: "ease-out" }, { transform: "translateY(-3%) rotate(-2deg)", offset: .2 }, { transform: "none", offset: .26 },
      { transform: "rotate(1.6deg)", offset: .4 }, { transform: "rotate(-1.6deg)", offset: .48 }, { transform: "rotate(1.6deg)", offset: .56 }, { transform: "none", offset: .66, easing: "cubic-bezier(.6,-.4,.7,1)" }, { transform: "translate(18%,-150%) rotate(28deg)" }
    ], { duration: 2100 }).onfinish = function () { d.remove(); };
  }
  $("#omakase").addEventListener("click", lid); $("#omakase2").addEventListener("click", lid);

  // ===== 注文：レシートが印刷される =====
  function line(a, b, cls) { var p = el("p", cls); p.append(el("span", "", a), el("span", "", b)); return p; }
  function receipt() {
    if (!B.state.base) return; var r = $("#rcpt"), def = B.baseDef(B.state.base), pr = window.CHARMIX_BUFFET.charmPrice; r.textContent = "";
    r.append(el("h3", "", "Charm Buffet"), el("hr"), line(def.ja, B.yen(def.price)));
    B.layout().forEach(function (l) { r.append(line(B.byId[l.id].name + (l.slot === null ? "（単体）" : ""), B.yen(pr))); });
    B.cart().forEach(function (x, i) { r.append(line("カートの" + (i + 1) + "本目（チャーム" + x.charms.length + "コ）", B.yen(B.setPrice(x)))); });
    r.append(el("hr"), line("送料（全国一律）", $("#sShip").textContent), line("合計", $("#sTotal").textContent, "t"), el("span", "d", "税込"));
    r.style.setProperty("--n", r.children.length); r.style.setProperty("--t", Math.min(3, r.children.length * .17) + "s");
  }
  document.addEventListener("bf:summary", receipt);
  document.addEventListener("bf:step", function (e) {
    if (e.detail.step === 3) { $("#orderNote").textContent = ""; var r = $("#rcpt"); r.classList.remove("print"); r.offsetWidth; r.classList.add("print"); }
    if (e.detail.step === 2) setTimeout(function () { setView(view); drawStrip(); }, 60);
  });

  // ===== 完成カード =====
  var foil = $("#foil"), cardBlob = null;
  function star(c, x, y, r) { c.beginPath(); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, q = i % 2 ? r * .26 : r; c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fill(); c.stroke(); }
  function makeCard() {
    var W = 1000, H = 1400, cv = el("canvas"), c = cv.getContext("2d"); cv.width = W; cv.height = H;
    var g = c.createConicGradient ? c.createConicGradient(.6, W * .42, H * .46) : c.createLinearGradient(0, 0, W, H);
    ["#ffb0d6", "#ffe24d", "#a6efcf", "#8cc9ff", "#c9b8ff", "#ffb0d6"].forEach(function (x, i) { g.addColorStop(i / 5, x); });
    c.fillStyle = g; c.fillRect(0, 0, W, H); c.save(); c.rotate(.42); c.fillStyle = "#ffffff55"; for (var i = -4; i < 14; i++) { c.fillRect(i * 170, -700, 34, 2600); c.fillRect(i * 170 + 62, -700, 10, 2600); } c.restore();
    c.fillStyle = "#fff"; c.strokeStyle = INK; c.lineWidth = 7; c.lineJoin = "round"; [[130, 330, 62], [860, 420, 82], [150, 1010, 78], [870, 980, 54]].forEach(function (s) { star(c, s[0], s[1], s[2]); });
    return Promise.all([document.fonts.load('90px "Shrikhand"', "Charm"), document.fonts.load('40px "Dela Gothic One"', "世界に1本だけ")]).catch(function () {}).then(function () {
      c.textBaseline = "alphabetic"; c.font = '400 112px "Shrikhand",serif'; c.textAlign = "center"; c.lineWidth = 14; c.strokeText("My Charm Set", W / 2, 150); c.fillStyle = "#ffd45c"; c.fillText("My Charm Set", W / 2, 150);
      var s = B.flatSize(), k = Math.min(1060 / s.h, 900 / s.w); c.save(); c.translate((W - s.w * k) / 2, 195); c.scale(k, k);
      return B.drawFlat(c);
    }).then(function () {
      c.restore(); c.fillStyle = INK; c.font = '400 40px "Dela Gothic One",sans-serif'; c.textAlign = "left"; c.fillText("世界に1本だけ", 60, H - 62); c.textAlign = "right"; c.font = '400 52px "Shrikhand",serif'; c.fillText("Charmix", W - 60, H - 60);
      c.lineWidth = 28; c.strokeStyle = INK; c.beginPath(); if (c.roundRect) c.roundRect(0, 0, W, H, 60); else c.rect(0, 0, W, H); c.stroke();
      return new Promise(function (ok) { cv.toBlob(function (b) { cardBlob = b; ok(URL.createObjectURL(b)); }, "image/png"); });
    });
  }
  $("#cardOpen").addEventListener("click", function () {
    var b = this; b.disabled = true;
    makeCard().then(function (u) { b.disabled = false; $("#foilImg").src = u; $("#cardModal").hidden = false; $("#cardSave").focus({ preventScroll: true }); }, function () { b.disabled = false; });
  });
  function closeCard() { $("#cardModal").hidden = true; }
  $("#cardClose").addEventListener("click", closeCard);
  $("#cardModal").addEventListener("click", function (e) { if (e.target === this) closeCard(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeCard(); });
  $("#cardModal").addEventListener("pointermove", function (e) {
    var r = foil.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1)), y = Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1));
    foil.style.setProperty("--ry", x * 16 + "deg"); foil.style.setProperty("--rx", -y * 12 + "deg"); foil.style.setProperty("--sh", x * 32 + "%");
  });
  $("#cardSave").addEventListener("click", function () {
    if (!cardBlob) return; var f = null; try { f = new File([cardBlob], "charmix-card.png", { type: "image/png" }); } catch (e) {}
    if (matchMedia("(pointer: coarse)").matches && f && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f] }).catch(function () {}); return; }   // スマホ：写真に保存・SNSへ
    var a = el("a"); a.href = URL.createObjectURL(cardBlob); a.download = "charmix-card.png"; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
  addEventListener("resize", function () { if (view === "card") deckEl.querySelectorAll(".nx-card").forEach(fit); });
})();
