/* チャームビュッフェの新デザイン（試作）：入口・レシート・完成カード。チャームやチェーンの仕組みは buffet.js */
(function () {
  var B = window.__bf, $ = function (s) { return document.querySelector(s); };
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var INK = "#8a1c42";
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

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
  function star(c, x, y, r) { c.beginPath(); for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, q = i % 2 ? r * .26 : r; c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fill(); c.stroke(); }
  function makeCard() {
    var W = 1000, H = 1400, cv = el("canvas"), c = cv.getContext("2d"); cv.width = W; cv.height = H;
    var g = c.createConicGradient ? c.createConicGradient(.6, W * .42, H * .46) : c.createLinearGradient(0, 0, W, H);
    ["#ffb3d1", "#fff0a3", "#c8f0dd", "#bfe0ff", "#d6c8fa", "#ffb3d1"].forEach(function (x, i) { g.addColorStop(i / 5, x); });
    c.fillStyle = g; c.fillRect(0, 0, W, H); c.save(); c.rotate(.42); c.fillStyle = "#ffffff55"; for (var i = -4; i < 14; i++) { c.fillRect(i * 170, -700, 34, 2600); c.fillRect(i * 170 + 62, -700, 10, 2600); } c.restore();
    c.fillStyle = "#fff"; c.strokeStyle = INK; c.lineWidth = 7; c.lineJoin = "round"; [[130, 330, 62], [860, 420, 82], [150, 1010, 78], [870, 980, 54]].forEach(function (s) { star(c, s[0], s[1], s[2]); });
    return Promise.all([document.fonts.load('90px "Shrikhand"', "Charm"), document.fonts.load('40px "Mochiy Pop One"', "世界に1本だけ")]).catch(function () {}).then(function () {
      c.textBaseline = "alphabetic"; c.font = '400 112px "Shrikhand",serif'; c.textAlign = "center"; c.lineWidth = 14; c.strokeText("My Charm Set", W / 2, 150); c.fillStyle = "#fff0a3"; c.fillText("My Charm Set", W / 2, 150);
      var s = B.flatSize(), k = Math.min(1060 / s.h, 900 / s.w); c.save(); c.translate((W - s.w * k) / 2, 195); c.scale(k, k);
      return B.drawFlat(c);
    }).then(function () {
      c.restore(); c.fillStyle = INK; c.font = '400 40px "Mochiy Pop One",sans-serif'; c.textAlign = "left"; c.fillText("世界に1本だけ", 60, H - 62); c.textAlign = "right"; c.font = '400 52px "Shrikhand",serif'; c.fillText("Charmix", W - 60, H - 60);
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
})();
