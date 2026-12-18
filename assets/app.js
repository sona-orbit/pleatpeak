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

  // ── tour: real app screens; the one in the middle is the current one, tabs and arrows move it, advances by itself while visible ──
  var tr = d.getElementById('tour-track');
  if (tr) (function () {
    var slides = [].slice.call(tr.children), tabs = [].slice.call(d.querySelectorAll('.tour-tabs a')), cur = 0, auto = null, user = false;
    function mark(i) {
      cur = i;
      slides.forEach(function (s, k) { s.classList.toggle('on', k === i); });
      tabs.forEach(function (a, k) { if (k === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }
    function go(i) {
      i = (i + slides.length) % slides.length;
      var s = slides[i];
      tr.scrollTo({ left: s.offsetLeft - (tr.clientWidth - s.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
      mark(i);
    }
    var st = null;
    tr.addEventListener('scroll', function () {
      clearTimeout(st); st = setTimeout(function () {
        var mid = tr.scrollLeft + tr.clientWidth / 2, best = 0, bd = 1e9;
        slides.forEach(function (s, k) { var dd = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid); if (dd < bd) { bd = dd; best = k; } });
        if (best !== cur) mark(best);
      }, 80);
    }, { passive: true });
    function stopAuto() { user = true; clearInterval(auto); }
    tabs.forEach(function (a, k) { a.addEventListener('click', function (e) { e.preventDefault(); stopAuto(); go(k); }); });
    d.querySelector('.tour-nav.prev').addEventListener('click', function () { stopAuto(); go(cur - 1); });
    d.querySelector('.tour-nav.next').addEventListener('click', function () { stopAuto(); go(cur + 1); });
    slides.forEach(function (s, k) { s.addEventListener('click', function () { if (k !== cur) { stopAuto(); go(k); } }); });
    ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) { tr.addEventListener(ev, stopAuto, { passive: true }); });
    if (!reduce && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        clearInterval(auto);
        if (es[0].isIntersecting && !user) auto = setInterval(function () { go(cur + 1); }, 4500);
      }, { threshold: .5 }).observe(tr);
    }
    addEventListener('resize', function () { go(cur); });
  })();

  // ── guide route: drag the dot; more than 50 m from the dashed line shows the app's warning ──
  var rt = d.querySelector('[data-w="route"]');
  if (rt) (function () {
    var R = JSON.parse(rt.dataset.route), dot = rt.querySelector('.me-d'), dev = rt.querySelector('.dev'), msg = rt.querySelector('[data-dev]');
    var M_PER_UNIT = 2.2, was = false;   // map piece is ~880 m across
    function distTo(x, y) {
      var best = 1e9;
      for (var k = 0; k < R.length - 1; k++) {
        var ax = R[k][0], ay = R[k][1], bx = R[k + 1][0], by = R[k + 1][1], dx = bx - ax, dy = by - ay;
        var u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
        best = Math.min(best, Math.hypot(ax + u * dx - x, ay + u * dy - y));
      }
      return best * M_PER_UNIT;
    }
    function place(px, py) {   // px, py in 0..1 of the piece
      px = Math.max(.04, Math.min(.96, px)); py = Math.max(.12, Math.min(.82, py));
      dot.style.left = px * 100 + '%'; dot.style.top = py * 100 + '%';
      var m = Math.round(distTo(px * 400, py * 480)), off = m > 50;
      rt.classList.toggle('off', off); dev.hidden = !off;
      if (off) msg.textContent = fmt(S.dev, m);
      if (off && !was && navigator.vibrate) navigator.vibrate(60);
      was = off;
    }
    var drag = false;
    function at(e) { var r = rt.getBoundingClientRect(); place((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }
    dot.addEventListener('pointerdown', function (e) { drag = true; dot.setPointerCapture(e.pointerId); e.preventDefault(); });
    dot.addEventListener('pointermove', function (e) { if (drag) at(e); });
    dot.addEventListener('pointerup', function () { drag = false; });
    rt.addEventListener('click', function (e) { if (e.target === rt || e.target.closest('.rt')) at(e); });
    // keyboard: arrow keys move the dot
    dot.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!k) return;
      e.preventDefault(); place(parseFloat(dot.style.left) / 100 + k[0] * .03, parseFloat(dot.style.top) / 100 + k[1] * .03);
    });
  })();

  // ── trip profile: whole trip / day 1 / day 2, scrub for elevation, distance and time ──
  var pf = d.querySelector('[data-w="profile"]');
  if (pf && data.trip) (function () {
    var T = data.trip, svg = pf.querySelector('.pf'), area = svg.querySelector('.area'), ln = svg.querySelector('.ln'), cur = svg.querySelector('.cur'), dot = svg.querySelector('.dot');
    var ele = pf.querySelector('[data-ele]'), atx = pf.querySelector('[data-at]'), day = 0, pts = [];
    var nf1 = new Intl.NumberFormat(lang === 'en' ? 'en-US' : lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    function mins(s) { var a = s.split(' ')[1].split(':'); return +a[0] * 60 + +a[1]; }
    function dayOf(p) { return p[2].slice(0, 5) === T[0][2].slice(0, 5) ? 1 : 2; }
    function hm(m) { m = Math.round(m); return Math.floor(m / 60) + ':' + ('0' + m % 60).slice(-2); }
    function hhmm(m) { m = Math.round(m); return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
    function stats() {
      pts = T.filter(function (p) { return !day || dayOf(p) === day; });
      var gain = 0, loss = 0, mx = 0, mov = 0;
      for (var k = 0; k < pts.length; k++) {
        mx = Math.max(mx, pts[k][1]);
        if (k) {
          var a = pts[k - 1], b = pts[k]; if (a[0] === b[0]) continue;   // night at the hut
          if (b[1] > a[1]) gain += b[1] - a[1]; else loss += a[1] - b[1];
          mov += mins(b[2]) - mins(a[2]);
        }
      }
      pf.querySelector('[data-dist]').textContent = nf1.format(pts[pts.length - 1][0] - pts[0][0]);
      pf.querySelector('[data-mov]').textContent = hm(mov);
      pf.querySelector('[data-gain]').textContent = nf.format(gain);
      pf.querySelector('[data-loss]').textContent = nf.format(loss);
      pf.querySelector('[data-max]').textContent = nf.format(mx);
      pf.querySelector('[data-pk]').textContent = day ? data.trip_peaks[day - 1] : data.trip_peaks[0] + data.trip_peaks[1];
      var x0 = pts[0][0], x1 = pts[pts.length - 1][0], lo = 2000, hi = 4000;
      X = function (km) { return (km - x0) / (x1 - x0) * 400; }; Y = function (m) { return 150 - (m - lo) / (hi - lo) * 140; };
      var dp = pts.map(function (p, k) { return (k ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join(' ');
      ln.setAttribute('d', dp); area.setAttribute('d', dp + ' L400 150 L0 150 Z');
      svg.setAttribute('aria-valuemin', x0); svg.setAttribute('aria-valuemax', x1);
      var top = pts.reduce(function (a, p) { return p[1] > a[1] ? p : a; }); show(top[0]);
    }
    var X, Y, pos = 0;
    function show(km) {
      var x0 = pts[0][0], x1 = pts[pts.length - 1][0]; km = Math.max(x0, Math.min(x1, km)); pos = km;
      var k = 0; while (k < pts.length - 2 && (pts[k + 1][0] < km || (pts[k + 1][0] === km && pts[k + 2] && pts[k + 2][0] === km))) k++;
      var a = pts[k], b = pts[k + 1] || a, f = b[0] === a[0] ? 0 : (km - a[0]) / (b[0] - a[0]);
      var m = a[1] + (b[1] - a[1]) * f, t = mins(a[2]) + (mins(b[2]) - mins(a[2])) * f, dn = dayOf(f > 0 ? b : a);
      cur.setAttribute('x1', X(km)); cur.setAttribute('x2', X(km)); dot.setAttribute('cx', X(km)); dot.setAttribute('cy', Y(m));
      ele.textContent = nf.format(Math.round(m)) + ' m';
      atx.textContent = nf1.format(km) + ' ' + S.km + ' · ' + fmt(S.day, dn) + ' ' + hhmm(t);
      svg.setAttribute('aria-valuenow', km.toFixed(1)); svg.setAttribute('aria-valuetext', ele.textContent + ', ' + atx.textContent);
    }
    function at(e) { var r = svg.getBoundingClientRect(), x0 = pts[0][0], x1 = pts[pts.length - 1][0]; show(x0 + (e.clientX - r.left) / r.width * (x1 - x0)); }
    var drag = false;
    svg.addEventListener('pointerdown', function (e) { drag = true; svg.setPointerCapture(e.pointerId); at(e); });
    svg.addEventListener('pointermove', function (e) { if (drag || e.pointerType === 'mouse') at(e); });
    svg.addEventListener('pointerup', function () { drag = false; });
    svg.addEventListener('keydown', function (e) {
      var s = { ArrowLeft: -.2, ArrowRight: .2, ArrowDown: -.2, ArrowUp: .2 }[e.key]; if (s === undefined) return;
      e.preventDefault(); show(pos + s);
    });
    pf.querySelectorAll('[data-day]').forEach(function (b) {
      b.addEventListener('click', function () {
        day = +b.dataset.day;
        pf.querySelectorAll('[data-day]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        stats();
      });
    });
    stats();
  })();
})();
