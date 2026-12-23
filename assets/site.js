(function () {
  var products = window.CHARMIX_PRODUCTS || [];
  var events = window.CHARMIX_EVENTS || [];
  var info = window.CHARMIX_INFO || {};

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function src(p) {
    if (!p || /^https?:\/\//.test(p)) return p || "";
    return p.indexOf("images/") === 0 ? p : "images/" + p;
  }

  // mobile menu
  document.querySelector(".menu-toggle").addEventListener("click", function () {
    var open = document.body.classList.toggle("menu-open");
    this.setAttribute("aria-expanded", open);
  });
  document.querySelectorAll(".nav a").forEach(function (a) {
    a.addEventListener("click", function () { document.body.classList.remove("menu-open"); });
  });

  // hero slideshow
  var slides = document.querySelectorAll(".slide");
  var dots = document.querySelectorAll(".dots button");
  var cur = 0, timer;
  function show(i) {
    slides[cur].classList.remove("is-active"); dots[cur].classList.remove("is-active");
    cur = i;
    slides[cur].classList.add("is-active"); dots[cur].classList.add("is-active");
  }
  function start() { if (slides.length < 2) return; timer = setInterval(function () { show((cur + 1) % slides.length); }, 5000); }
  dots.forEach(function (d, i) { d.addEventListener("click", function () { clearInterval(timer); show(i); start(); }); });
  start();

  // products
  var grid = document.getElementById("grid");
  function render(cat) {
    var list = products.filter(function (p) { return !cat || p.category === cat; });
    if (!cat) list = list.slice(0, 8); // ALL ITEM は2行（4列×2）まで
    if (!list.length) { grid.innerHTML = '<p class="empty">COMING SOON<br><small>写真を準備中です。もうしばらくお待ちください。</small></p>'; return; }
    grid.innerHTML = list.map(function (p) {
      var price = p.price ? '<p class="item-price">¥' + Number(p.price).toLocaleString("ja-JP") + " (tax included)</p>" : "";
      return '<div class="item"><div class="item-img"><img src="' + esc(src(p.image)) + '" alt="' + esc(p.name) + '" loading="lazy"></div>' +
        '<p class="item-name">' + esc(p.en || p.name) + "</p>" + price + "</div>";
    }).join("");
  }
  document.querySelectorAll(".cats button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".cats button").forEach(function (x) { x.classList.remove("is-active"); });
      b.classList.add("is-active");
      render(b.dataset.cat);
    });
  });
  if (grid) render("");

  // event schedule
  var news = document.getElementById("news");
  var today = new Date(); today.setHours(0, 0, 0, 0);
  if (news) news.innerHTML = events.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (e) {
    var d = new Date(e.date + "T00:00:00");
    var past = d < today;
    return '<li class="' + (past ? "past" : "") + '"><span class="date">' + e.date.replace(/-/g, ".") + "</span>" +
      '<span class="place">' + esc(e.place) + (past ? "（終了）" : "") + "</span>" +
      '<span class="area">' + esc(e.area) + (e.note ? " / " + esc(e.note) : "") + "</span></li>";
  }).join("") || '<li class="soon"><span class="place">次回の出店は決まり次第、このページでお知らせします。</span></li>';

  // contact
  var mail = (info.contact || "mailto:officetanaka2026@gmail.com").replace(/^mailto:/, "");
  document.querySelectorAll(".js-contact").forEach(function (a) {
    a.href = "mailto:" + mail;
    a.addEventListener("click", function (e) {   // 押すとメールアドレスを表示（コピーもできる）
      e.preventDefault();
      var old = document.querySelector(".contact-pop"); if (old) { old.remove(); return; }
      var p = document.createElement("div"); p.className = "contact-pop";
      p.innerHTML = 'お問い合わせはこちらのメールへ<b>' + mail + '</b><button class="pri" data-c>コピー</button><button data-m>メールを開く</button><button data-x>閉じる</button>';
      p.addEventListener("click", function (ev) {
        var t = ev.target;
        if (t.hasAttribute("data-c")) { (navigator.clipboard ? navigator.clipboard.writeText(mail) : Promise.reject()).then(function () { t.textContent = "コピーしました"; }, function () { t.textContent = "長押しでコピー"; }); }
        else if (t.hasAttribute("data-m")) { location.href = "mailto:" + mail; }
        else if (t.hasAttribute("data-x")) { p.remove(); }
      });
      document.body.appendChild(p);
    });
  });
  document.getElementById("year").textContent = new Date().getFullYear();
})();
