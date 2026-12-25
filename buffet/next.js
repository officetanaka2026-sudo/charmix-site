/* チャームビュッフェの新デザイン（試作）：入口・レシート・完成カード。チャームやチェーンの仕組みは buffet.js */
(function () {
  var B = window.__bf, $ = function (s) { return document.querySelector(s); };
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var RED = "#96161f", PINK = "#f284b5", BUTTER = "#f0de80";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  // ===== 入口：ふたが開いて、チャームが飛び出す =====
  var enter = $("#enter"), pile = $("#pile"), plate = $("#plate"), opened = false, phys = null, timer = 0;
  var STARS = ["018", "052", "066", "126", "067", "119", "111", "072", "096", "103", "045", "117", "062", "048", "004", "123", "120", "118", "027", "129", "010", "024", "110", "114", "090", "128", "077", "034"];
  // お皿は斜め上からの写真なので、奥と手前の2段に分けて積む（段どうしはぶつからない）
  function startPile() {
    var M = window.Matter; if (!M) return null;
    var vw = innerWidth, vh = innerHeight, r = plate.getBoundingClientRect(), small = vw < 760;
    var k = r.width / 300, en = M.Engine.create(), W = M.Bodies, cx = r.left + r.width / 2;
    en.gravity.y = 1.15;
    [.5, .84].forEach(function (d, layer) {
      var st = { isStatic: true, friction: .95, collisionFilter: { category: 2 << layer, mask: 2 << layer } }, y = r.top + r.height * d, hw = r.width * (layer ? .33 : .37);
      function wall(x, yy, w, h, a) { return W.rectangle(x, yy, w, h, Object.assign({ angle: a || 0 }, st)); }
      M.Composite.add(en.world, [wall(cx, y + 20, hw * 2, 40), wall(cx - hw, y - r.height * .1, r.width * .16, 14, .75), wall(cx + hw, y - r.height * .1, r.width * .16, 14, -.75),
        wall(vw / 2, Math.min(vh - 6, r.bottom + r.height * .16) + 60, vw * 3, 120), wall((small ? 0 : vw * .31) - 60, vh / 2, 120, vh * 6), wall(vw + 60, vh / 2, 120, vh * 6)]);
    });
    var items = STARS.slice(0, small ? 24 : 28).map(function (n) { return B.byId["ch-" + n]; }).filter(function (c) { return c && c.fmm && !B.soldOut(c.id); }).map(function (c, i) {
      var layer = i % 2, w = c.fmm.w * k, h = c.fmm.h * k, im = el("img"); im.src = c.file; im.alt = ""; im.style.width = w + "px"; im.style.height = h + "px"; im.style.zIndex = layer; pile.appendChild(im);
      var x = cx + r.width * (Math.random() - .5) * .4, y = r.top + r.height * .2 - Math.random() * r.width * .16;
      var o = { friction: .75, restitution: .2, frictionAir: .014, angle: Math.random() * 1.4 - .7, collisionFilter: { category: 2 << layer, mask: 2 << layer } }, sq = Math.abs(w / h - 1) < .22;
      var b = sq ? W.circle(x, y, (w + h) / 4 * .86, o) : W.rectangle(x, y, w * .86, h * .86, Object.assign(o, { chamfer: { radius: Math.min(w, h) * .22 } }));
      M.Body.setVelocity(b, { x: (Math.random() - .5) * (small ? 5 : 9), y: -(small ? 12 : 13) - Math.random() * (small ? 8 : 9) }); M.Body.setAngularVelocity(b, (Math.random() - .5) * .25);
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
  });

  // ===== 完成カード =====
  var foil = $("#foil"), cardBlob = null;
  var STAR = [[37.6, 1.6], [52.2, 27.6], [67.3, 13.9], [66.1, 34.3], [92.8, 30.6], [72.4, 48.3], [84.7, 59.7], [68.3, 63.1], [78.2, 91.3], [55.6, 71.8], [45.8, 91.8], [40.3, 70.3], [14.9, 84.2], [29.5, 59.3], [12.1, 52.9], [28.3, 43.9], [13.4, 23.8], [37.3, 31.4]];   // next.css の --star と同じ形
  var PAPER = {}; ["pink", "butter"].forEach(function (n) { PAPER[n] = new Image(); PAPER[n].src = "buffet/scene/" + n + ".webp"; });
  function cover(c, im, x, y, w, h) { if (!im.naturalWidth) return; var k = Math.max(w / im.naturalWidth, h / im.naturalHeight); c.drawImage(im, x + (w - im.naturalWidth * k) / 2, y + (h - im.naturalHeight * k) / 2, im.naturalWidth * k, im.naturalHeight * k); }
  function makeCard() {
    var W = 1000, H = 1400, cv = el("canvas"), c = cv.getContext("2d"); cv.width = W; cv.height = H;
    c.fillStyle = PINK; c.fillRect(0, 0, W, H); cover(c, PAPER.pink, 0, 0, W, H);
    c.save(); c.fillStyle = BUTTER; c.beginPath(); STAR.forEach(function (p) { c.lineTo(W / 2 + (p[0] - 50) * 12.4, 760 + (p[1] - 50) * 12.4); }); c.closePath();
    c.shadowColor = "rgba(110,14,58,.62)"; c.shadowBlur = 10; c.shadowOffsetX = 34; c.shadowOffsetY = 26; c.fill(); c.shadowColor = "transparent"; c.clip(); cover(c, PAPER.butter, -120, 120, 1240, 1280); c.restore();
    return Promise.all([document.fonts.load('900 90px "Archivo"', "MY CHARM SET"), document.fonts.load('900 40px "Noto Sans JP"', "世界に1本だけ")]).catch(function () {}).then(function () {
      c.fillStyle = RED; c.textAlign = "left"; c.textBaseline = "alphabetic"; if ("letterSpacing" in c) c.letterSpacing = "-5px"; if ("fontStretch" in c) c.fontStretch = "expanded";
      c.font = '900 112px "Archivo",sans-serif'; c.fillText("MY", 56, 158); c.fillText("CHARM SET", 56, 254);
      var s = B.flatSize(), k = Math.min(960 / s.h, 900 / s.w); c.save(); c.translate((W - s.w * k) / 2, 285); c.scale(k, k);
      c.shadowColor = "rgba(90,10,40,.42)"; c.shadowBlur = 14; c.shadowOffsetX = 16; c.shadowOffsetY = 16; return B.drawFlat(c);
    }).then(function () {
      c.restore(); c.fillStyle = RED; c.font = '900 36px "Noto Sans JP",sans-serif'; if ("letterSpacing" in c) c.letterSpacing = "0px"; c.textAlign = "left"; c.fillText("世界に1本だけ", 58, H - 58);
      c.textAlign = "right"; if ("letterSpacing" in c) c.letterSpacing = "-2px"; c.font = '900 44px "Archivo",sans-serif'; c.fillText("CHARMIX", W - 56, H - 58);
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
})();
