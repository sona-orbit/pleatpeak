// 山褶 Pleatpeak website: behaviour for the partial app screens (markup comes from tools/build.py and reads fine without this file).
// Strings come from #ui-data, which build.py fills from the app's own translation table.
(function () {
  var d = document, data = {};
  try { data = JSON.parse(d.getElementById('ui-data').textContent); } catch (e) {}
  var S = data.s || {}, lang = data.lang || 'en';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var nf = new Intl.NumberFormat(lang === 'en' ? 'en-US' : lang);
  // %@ / %lld / %1$@ / %2$lld / %% like the app's format strings
  function fmt(s) {
    var args = [].slice.call(arguments, 1), n = 0;
    return String(s).replace(/%(?:(\d+)\$)?(@|lld|%)/g, function (_, pos, t) {
      if (t === '%') return '%';
      var v = args[pos ? pos - 1 : n++];
      return t === 'lld' ? nf.format(v) : v;
    });
  }
  function toast(box, msg) {
    var t = box.querySelector('.toast'); if (!t) return;
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 1600);
  }

  // reveal section by section
  var rv = d.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { rootMargin: '0px 0px -12% 0px' });
    rv.forEach(function (el) { io.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('in'); });

  // ── offline download card ──
  var maps = d.querySelector('[data-w="maps"]');
  if (maps) (function () {
    var pct = 62, running = false, timer = null;
    var bar = maps.querySelector('.bar'), fill = bar.querySelector('i'), label = maps.querySelector('[data-pct]');
    var btn = maps.querySelector('[data-toggle]'), hatch = maps.querySelector('.hatch'), strip = maps.querySelector('[data-strip]');
    function draw() {
      fill.style.width = pct + '%'; bar.setAttribute('aria-valuenow', Math.round(pct));
      label.textContent = pct >= 100 ? S.dl_ok : fmt(S.downloading, Math.round(pct));
      hatch.style.width = Math.max(0, 100 - pct) * 0.95 + '%';
      strip.style.opacity = pct >= 100 ? 0 : 1;
    }
    function stop() { running = false; clearInterval(timer); }
    function start() {
      running = true;
      timer = setInterval(function () {
        pct = Math.min(100, pct + 0.5); draw();
        if (pct >= 100) { stop(); btn.textContent = S.works_offline; btn.disabled = true; btn.classList.remove('go'); }
      }, reduce ? 40 : 180);
    }
    btn.addEventListener('click', function () {
      if (running) { stop(); btn.textContent = btn.dataset.resume; btn.classList.add('go'); }
      else { start(); btn.textContent = btn.dataset.pause; btn.classList.remove('go'); }
    });
    // starts downloading when it scrolls into view, like the app keeps going in the background
    if ('IntersectionObserver' in window) {
      var o = new IntersectionObserver(function (es) { if (es[0].isIntersecting && !running && pct < 100 && !maps._seen) { maps._seen = 1; start(); o.disconnect(); } }, { threshold: .4 });
      o.observe(maps);
    }
    maps.querySelectorAll('[data-area]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.classList.contains('busy')) return;
        var p = 0, li = b.closest('li'), sub = li.querySelector('[data-sub]');
        b.classList.add('busy');
        var h = setInterval(function () {
          p += 8; b.style.setProperty('--p', p + '%'); sub.textContent = fmt(S.downloading, Math.min(p, 100));
          if (p >= 100) {
            clearInterval(h); sub.textContent = S.downloaded;
            var ok = d.createElement('span'); ok.className = 'ok';
            ok.innerHTML = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
            ok.appendChild(d.createTextNode(S.works_offline)); b.replaceWith(ok);
          }
        }, reduce ? 20 : 90);
      });
    });
  })();

  // ── coordinate card: TWD97 → TWD67 → WGS84 decimal → DMS; long-press copies ──
  var co = d.querySelector('[data-w="coords"]');
  if (co) (function () {
    var f = JSON.parse(co.dataset.fmts), i = 0, card = co.querySelector('.coord');
    var lab = card.querySelector('.c-l'), val = card.querySelector('.c-v'), held = false, t = null;
    function show() {
      lab.innerHTML = '<b></b> <span></span><span class="dots" aria-hidden="true">' + f.map(function (_, k) { return '<i' + (k === i ? ' class="on"' : '') + '></i>'; }).join('') + '</span>';
      lab.querySelector('b').textContent = f[i][0]; lab.querySelector('span').textContent = f[i][1];
      val.textContent = f[i][2]; val.classList.remove('swap'); void val.offsetWidth; val.classList.add('swap');
    }
    card.addEventListener('pointerdown', function () {
      held = false; t = setTimeout(function () {
        held = true;
        if (navigator.clipboard) navigator.clipboard.writeText(f[i][2]).catch(function () {});
        toast(co, co.dataset.copied);
      }, 550);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { card.addEventListener(ev, function () { clearTimeout(t); }); });
    card.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    card.addEventListener('click', function () { if (held) { held = false; return; } i = (i + 1) % f.length; show(); });
  })();

  // ── recording panel: clock, pause, hold 1 second to end ──
  var rec = d.querySelector('[data-w="record"]');
  if (rec) (function () {
    var secs = 2 * 3600 + 5 * 60 + 12, paused = false, tick;
    var timeEl = rec.querySelector('[data-time]'), state = rec.querySelector('[data-state]');
    var pb = rec.querySelector('.pause'), end = rec.querySelector('.end'), done = rec.querySelector('.done');
    function clock() { var h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60; timeEl.textContent = h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
    function run() { clearInterval(tick); tick = setInterval(function () { if (!paused) { secs++; clock(); } }, 1000); }
    run();
    pb.addEventListener('click', function () {
      paused = !paused; rec.classList.toggle('paused', paused);
      pb.querySelector('span').textContent = paused ? pb.dataset.cont : pb.dataset.pause;
      pb.querySelector('svg').innerHTML = paused ? '<path d="M7 5v14l12-7z"/>' : '<path d="M9 5v14M15 5v14"/>';
      state.textContent = paused ? rec.dataset.paused : rec.dataset.recording;
    });
    var hold = null, started = 0;
    function cancel() {
      if (!hold) return;
      clearTimeout(hold); hold = null; end.classList.remove('holding');
      if (Date.now() - started < 950) toast(rec, rec.dataset.hold);
    }
    end.addEventListener('pointerdown', function (e) {
      e.preventDefault(); started = Date.now(); end.classList.add('holding');
      hold = setTimeout(function () {
        hold = null; end.classList.remove('holding'); clearInterval(tick);
        if (navigator.vibrate) navigator.vibrate(30);
        done.hidden = false;
        setTimeout(function () { done.hidden = true; secs = 0; paused = false; rec.classList.remove('paused'); pb.querySelector('span').textContent = pb.dataset.pause; pb.querySelector('svg').innerHTML = '<path d="M9 5v14M15 5v14"/>'; state.textContent = rec.dataset.recording; clock(); run(); }, 2600);
      }, 1000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { end.addEventListener(ev, cancel); });
    end.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    // keyboard: holding Space/Enter works the same way
    end.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !hold && !e.repeat) { e.preventDefault(); end.dispatchEvent(new PointerEvent('pointerdown')); } });
    end.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') cancel(); });
    // the celebration image follows the colour scheme
    if (matchMedia('(prefers-color-scheme: dark)').matches) { var im = done.querySelector('img'); im.src = im.src.replace('-light', '-dark'); }
  })();

  // ── 100 Peaks grid ──
  var pk = d.querySelector('[data-w="peaks"]');
  if (pk && data.peaks) (function () {
    var P = data.peaks, count = pk.querySelector('[data-count]'), nw = pk.querySelector('[data-new]');
    var row = pk.querySelector('.pk-row'), box = row.querySelector('.box'), name = row.querySelector('[data-name]'), st = row.querySelector('[data-st]'), ele = row.querySelector('[data-ele]');
    function total() {
      var a = 0, b = 0; P.forEach(function (p) { if (p[2]) a++; if (p[2] === 2) b++; });
      count.textContent = a; nw.textContent = fmt(b === 1 ? S.new_one : S['new'], b); nw.style.visibility = b ? 'visible' : 'hidden';
    }
    function detail(p) {
      box.className = 'box c' + p[2]; name.textContent = p[0]; ele.textContent = nf.format(p[1]) + ' m';
      st.textContent = p[2] === 2 ? S.just : p[2] === 1 ? '✓' : S.notyet;
      st.className = p[2] ? 'gold' : 'muted';
    }
    pk.querySelector('.grid').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var p = P[+b.dataset.i];
      p[2] = p[2] ? 0 : 2;
      b.className = 'c' + p[2]; b.setAttribute('aria-pressed', p[2] ? 'true' : 'false');
      total(); detail(p);
    });
    total();
  })();
})();
