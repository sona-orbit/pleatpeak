// Sona Orbit App 隨機輪播（res.sonaorbit.app 的版位）。從教室白板 site/assets/promo.js 複製（大腦 ability-site-ad-slots），
// 資料是 res_promo.py 建置時從主站 build.py 的 APPS 產生的 /assets/apps.json。工具操作頁與著色頁不載入。
(function () {
  var d = document;
  var boxes = d.querySelectorAll('[data-promo]');
  var me = d.currentScript;
  if (!boxes.length || !window.fetch) return;
  var lang = (d.documentElement.lang || 'en');
  var zh = /^zh/.test(lang);
  var reduce = matchMedia('(prefers-reduced-motion: reduce)');
  var ARROW = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (ch) { return '&#' + ch.charCodeAt(0) + ';'; }); };

  fetch((me && me.dataset.apps) || '/assets/apps.json').then(function (r) { return r.json(); }).then(function (apps) {
    if (!apps || !apps.length) return;
    for (var i = apps.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = apps[i]; apps[i] = apps[j]; apps[j] = t; }
    // 同一頁有好幾個版位時，各自從不同的 App 開始，不會整頁都是同一張
    var step = Math.max(1, Math.floor(apps.length / boxes.length));
    boxes.forEach(function (box, k) { init(box, apps.slice(k * step).concat(apps.slice(0, k * step))); });
  }).catch(function () {});

  function card(a, n, i, newtab) {
    var name = zh && a.zh ? a.zh : a.en;
    var blurb = (zh && a.blurb.zh) || a.blurb.en;
    var img = a.img
      ? '<span class="promo-img"><img src="' + esc(a.img) + '" alt="" width="560" height="840" loading="lazy" decoding="async"></span>'
      : '<span class="promo-img ini" aria-hidden="true">' + esc(zh ? name.charAt(0) : name.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2)) + '</span>';
    var pf = a.platforms.map(function (p) { return '<span>' + esc(p) + '</span>'; }).join('');
    return '<li class="promo-s" role="group" aria-roledescription="slide" aria-label="' + (i + 1) + ' / ' + n + '">' +
      '<a href="' + esc(a.url) + '" target="_blank" rel="noopener" data-app="' + esc(a.id) + '">' + img +
      '<span class="promo-x"><b>' + esc(name) + '</b><span class="promo-pf">' + pf + '</span><small>' + esc(blurb) + '</small>' +
      '<span class="promo-go">sonaorbit.app' + ARROW + '</span></span><span class="sr">(' + esc(newtab) + ')</span></a></li>';
  }

  function init(box, apps) {
    var view = box.querySelector('.promo-v'), track = box.querySelector('.promo-track');
    var nav = box.querySelector('.promo-nav'), dots = box.querySelector('.promo-dots');
    var n = apps.length, idx = 0, per = 1, timer = null;
    var hold = { hover: false, focus: false, off: false };
    track.innerHTML = apps.map(function (a, i) { return card(a, n, i, box.dataset.newtab || ''); }).join('');
    var slides = track.children;
    var max = function () { return Math.max(0, n - per); };

    function render() {
      track.style.transform = 'translateX(' + (-idx * 100 / per) + '%)';
      for (var i = 0; i < n; i++) {
        var on = i >= idx && i < idx + per;
        slides[i].inert = !on;
        slides[i].setAttribute('aria-hidden', String(!on));
      }
      var b = dots.children;
      for (var k = 0; k < b.length; k++) b[k].setAttribute('aria-current', String(k === idx));
    }
    function measure() {
      per = parseInt(getComputedStyle(view).getPropertyValue('--per'), 10) || 1;
      if (idx > max()) idx = max();
      var pages = max() + 1;
      nav.hidden = pages < 2;
      if (dots.children.length !== (pages < 2 ? 0 : pages)) {
        var html = '';
        if (pages > 1) for (var k = 0; k < pages; k++) html += '<button type="button" aria-label="' + (k + 1) + ' / ' + pages + '"></button>';
        dots.innerHTML = html;
      }
      render();
    }
    function go(i) { var m = max(); idx = i > m ? 0 : i < 0 ? m : i; render(); }
    function tick() {
      clearInterval(timer);
      timer = null;
      if (reduce.matches || hold.hover || hold.focus || hold.off || d.hidden || max() < 1) return;
      timer = setInterval(function () { go(idx + 1); }, 6000);
    }

    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-dir]');
      if (b) { go(idx + Number(b.dataset.dir)); tick(); }
    });
    dots.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) { go(Array.prototype.indexOf.call(dots.children, b)); tick(); }
    });
    box.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var rtl = getComputedStyle(box).direction === 'rtl';
      go(idx + ((e.key === 'ArrowRight') !== rtl ? 1 : -1));
      e.preventDefault();
    });
    box.addEventListener('mouseenter', function () { hold.hover = true; tick(); });
    box.addEventListener('mouseleave', function () { hold.hover = false; tick(); });
    box.addEventListener('focusin', function () { hold.focus = true; tick(); });
    box.addEventListener('focusout', function (e) { if (!box.contains(e.relatedTarget)) { hold.focus = false; tick(); } });
    track.addEventListener('click', function (e) {
      var a = e.target.closest('a[data-app]');
      if (a && window.gtag) gtag('event', 'promo_click', { app: a.dataset.app, slot: (box.closest('[data-slot-kind]') || box).getAttribute('data-slot-kind') || '' });
    });
    d.addEventListener('visibilitychange', tick);
    if (reduce.addEventListener) reduce.addEventListener('change', tick);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (list) { hold.off = !list[0].isIntersecting; tick(); }).observe(box);
    }
    if ('ResizeObserver' in window) new ResizeObserver(measure).observe(box);
    else addEventListener('resize', measure);
    measure();
    tick();
  }
})();
