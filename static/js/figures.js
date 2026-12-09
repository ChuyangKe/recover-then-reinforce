(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function timeline(fig, durations, hooks) {
    var buttons = fig.querySelectorAll('.anim-step');
    var prev = fig.querySelector('[data-prev]'), next = fig.querySelector('[data-next]');
    var cur = 0, elapsed = 0, last = 0, raf = 0, visible = false, manual = reduced;

    function go(k) {
      cur = k;
      elapsed = 0;
      prev.disabled = k === 0;
      next.disabled = k === durations.length - 1;
      buttons.forEach(function (b, j) {
        b.classList.toggle('is-active', j === k);
        if (j === k) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
      for (var j = 1; j <= durations.length; j++) fig.classList.toggle('at-' + j, j <= k + 1);
      fig.style.setProperty('--progress', 0);
      hooks.step(k);
    }

    function tick(now) {
      raf = 0;
      if (!visible) return;
      if (last) elapsed += now - last;
      last = now;
      if (!manual) {
        fig.style.setProperty('--progress', Math.min(elapsed / durations[cur], 1));
        if (elapsed >= durations[cur]) go((cur + 1) % durations.length);
      }
      raf = requestAnimationFrame(tick);
    }

    function pick(k) {
      manual = true;
      fig.classList.add('is-manual');
      go(k);
    }
    buttons.forEach(function (b, j) { b.addEventListener('click', function () { pick(j); }); });
    prev.addEventListener('click', function () { if (cur > 0) pick(cur - 1); });
    next.addEventListener('click', function () { if (cur < durations.length - 1) pick(cur + 1); });
    if (manual) fig.classList.add('is-manual');

    var list = fig.querySelector('.anim-steps');
    function reserve() {
      list.style.minHeight = '';
      var max = 0;
      buttons.forEach(function (b) {
        buttons.forEach(function (o) { o.classList.toggle('is-active', o === b); });
        max = Math.max(max, list.offsetHeight);
      });
      buttons.forEach(function (b, j) { b.classList.toggle('is-active', j === cur); });
      list.style.minHeight = max + 'px';
    }
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(reserve, 150); });
    if (document.fonts) document.fonts.ready.then(reserve);
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (hooks.visible) hooks.visible(visible);
      if (visible && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    }, { threshold: 0.25 }).observe(fig);
    go(0);
    reserve();
  }

  function initRecovery(fig) {
    var svg = fig.querySelector('.train-scene');
    var models = fig.querySelector('.train-models');
    var boxes = { orig: models.querySelector('[data-model="orig"]'), rt: models.querySelector('[data-model="rt"]') };
    var chip = models.querySelector('.adapter-chip');

    var X0 = 40, X1 = 660, BASE = 300, SCALE = 5280;
    var STATES = [
      { orig: [[1, 300, 110], [0, 545, 38]], rt: [[1, 270, 24], [0, 545, 24]] },
      { orig: [[0.55, 300, 110], [0.45, 545, 38]], rt: [[1, 270, 24], [0, 545, 24]] },
      { orig: [[0.55, 300, 110], [0.45, 545, 38]], rt: [[0.5, 270, 24], [0.5, 545, 24]] }
    ];
    var curveOrig = svg.querySelector('[data-curve="orig"]');
    var curveRt = svg.querySelector('[data-curve="rt"]');
    var areaRt = svg.querySelector('[data-area="rt"]');
    var shown = STATES[0], tween = 0;

    function density(mix, x) {
      var d = 0;
      mix.forEach(function (c) { var z = (x - c[1]) / c[2]; d += c[0] / c[2] * Math.exp(-0.5 * z * z); });
      return BASE - SCALE * d;
    }
    function line(mix) {
      var s = '';
      for (var x = X0; x <= X1; x += 4) s += (s ? 'L' : 'M') + x + ' ' + density(mix, x).toFixed(1);
      return s;
    }
    function render(st) {
      var l = line(st.rt);
      curveOrig.setAttribute('d', line(st.orig));
      curveRt.setAttribute('d', l);
      areaRt.setAttribute('d', l + 'L' + X1 + ' ' + BASE + 'L' + X0 + ' ' + BASE + 'Z');
    }
    function lerp(a, b, u) {
      return a.map(function (c, i) { return c.map(function (v, j) { return v + (b[i][j] - v) * u; }); });
    }
    function tweenTo(target) {
      var from = shown, t0 = performance.now(), dur = reduced ? 0 : 1000;
      if (tween) cancelAnimationFrame(tween);
      (function frame(now) {
        var u = dur ? Math.min((now - t0) / dur, 1) : 1;
        var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        shown = { orig: lerp(from.orig, target.orig, e), rt: lerp(from.rt, target.rt, e) };
        render(shown);
        tween = u < 1 ? requestAnimationFrame(frame) : 0;
      })(t0);
    }
    render(shown);

    var chipAt = 'orig';
    function placeChip() {
      var b = boxes[chipAt];
      chip.style.setProperty('--x', (b.offsetLeft + b.offsetWidth - chip.offsetWidth + 12) + 'px');
      chip.style.setProperty('--y', (b.offsetTop - chip.offsetHeight / 2) + 'px');
    }
    window.addEventListener('resize', placeChip);
    if (document.fonts) document.fonts.ready.then(placeChip);

    var weights = weightsStrip(fig.querySelector('[data-weights]'));

    timeline(fig, [4500, 3500, 3500, 4500], {
      step: function (k) {
        tweenTo(STATES[k === 0 ? 0 : k <= 2 ? 1 : 2]);
        chipAt = k >= 3 ? 'rt' : 'orig';
        placeChip();
        chip.classList.toggle('is-on', k >= 2);
        boxes.orig.classList.toggle('is-active', k === 1 || k === 2);
        boxes.rt.classList.toggle('is-active', k >= 3);
        boxes.rt.classList.toggle('is-updated', k === 3);
        weights(k);
      }
    });
  }

  function initDavpo(fig) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = fig.querySelector('.davpo-scene');
    var PRE = 2, WIN = 3, COLS = 14, PICK = 1;
    var REWARD = [
      [.3, .8, .9, .9, .9, .85, .9, .9, .85, .9, .9, .9],
      [.3, .8, .9, .75, .45, .2, .1, .1, .1, .1, .1, .1],
      [.2, .15, .1, .15, .3, .6, .85, .9, .9, .9, .9, .9],
      [.2, .15, .1, .15, .1, .1, .1, .15, .1, .1, .1, .1]
    ];
    var GAMMA = 0.6, OMEGA = 1;
    var X0 = 110, PITCH = 29, CW = 25, CH = 26, Y0 = 53, ROWP = 34;
    var cx = function (c) { return X0 + c * PITCH; };
    var ry = function (j) { return Y0 + j * ROWP; };
    var g = svg.querySelector('[data-davpo]');

    function el(name, attrs, parent, text) {
      var e = document.createElementNS(NS, name);
      for (var a in attrs) e.setAttribute(a, attrs[a]);
      if (text) e.textContent = text;
      parent.appendChild(e);
      return e;
    }
    function mix(a, b, u) { return 'rgb(' + a.map(function (c, i) { return Math.round(c + (b[i] - c) * u); }).join(',') + ')'; }
    var GREEN = [5, 150, 105], RED = [212, 84, 44], GREY = [236, 236, 236];
    function rewardColor(v) { return v >= 0.5 ? mix(GREY, GREEN, (v - 0.5) * 2) : mix(GREY, RED, (0.5 - v) * 2); }
    function advColor(a) { var u = Math.min(Math.abs(a) / 2.5, 1); return mix(GREY, a >= 0 ? GREEN : RED, 0.25 + 0.75 * u); }

    function z(u) {
      var m = u.reduce(function (s, x) { return s + x; }, 0) / u.length;
      var sd = Math.sqrt(u.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / u.length);
      return u.map(function (x) { return (x - m) / (sd + 1e-6); });
    }
    var R = REWARD.map(function (r) { return r.reduce(function (s, x) { return s + x; }, 0) / r.length; });
    function shortReturn(r, i) {
      var num = 0, den = 0;
      for (var t = i; t < r.length; t++) { var w = Math.pow(GAMMA, t - i); num += w * r[t]; den += w; }
      return num / den;
    }
    var zR = z(R);
    var A = [], U = [];
    for (var i = 0; i < WIN; i++) {
      var u = REWARD.map(function (r) { return shortReturn(r, i); });
      var zu = z(u);
      A.push(zR.map(function (v, j) { return v + OMEGA * zu[j]; }));
      U.push({ raw: u, z: zu });
    }

    function bracket(c0, c1, title, cls) {
      var x0 = cx(c0) - 1, x1 = cx(c1) + CW + 1, y = 38;
      var b = el('g', { class: 'dv-bracket ' + cls }, g);
      el('path', { d: 'M' + x0 + ' ' + (y + 5) + 'V' + y + 'H' + x1 + 'V' + (y + 5) }, b);
      var lines = title.split('\n');
      lines.forEach(function (line, n) {
        el('text', { x: (x0 + x1) / 2, y: 28 - (lines.length - 1 - n) * 15, 'text-anchor': 'middle', class: 'dv-title' }, b, line);
      });
    }
    bracket(0, PRE - 1, 'History', 'b-pre');
    bracket(PRE, PRE + WIN - 1, 'Training\nwindow', 'b-win');
    bracket(PRE + WIN, COLS - 1, 'Continuation', 'b-cont');

    REWARD.forEach(function (r, j) {
      el('text', { x: X0 - 12, y: ry(j) + CH / 2, 'text-anchor': 'end', 'dominant-baseline': 'central', class: 'dv-row' }, g, 'Rollout ' + (j + 1));
      for (var c = 0; c < COLS; c++) {
        var kind = c < PRE ? 'pre' : c < PRE + WIN ? 'win' : 'cont';
        var cell = el('g', { class: 'dv-cell is-' + kind, transform: 'translate(' + cx(c) + ' ' + ry(j) + ')' }, g);
        cell.style.setProperty('--d', (c * 0.07 + (kind === 'win' ? j * 0.05 : 0)).toFixed(2) + 's');
        var rect = el('rect', { width: CW, height: CH, rx: 4 }, cell);
        if (kind !== 'pre') {
          var v = r[c - PRE];
          rect.style.setProperty('--rc', rewardColor(v));
          if (kind === 'win') {
            var a = A[c - PRE][j];
            rect.style.setProperty('--ac', advColor(a));
            el('text', { x: CW / 2, y: CH / 2, class: 'dv-arrow' }, cell, a > 0.15 ? '↑' : a < -0.15 ? '↓' : '·');
          }
        }
      }
    });
    var pickX = cx(PRE + PICK);
    el('rect', { class: 'dv-pick', x: pickX - 3, y: Y0 - 3, width: CW + 6, height: ROWP * 3 + CH + 6, rx: 6 }, g);
    var yLab = ry(3) + CH + 15;

    var hz = el('g', { class: 'dv-horizons' }, g);
    var yL = yLab + 14, yS = yL + 30;
    [['Long', yL, 'h-long'], ['Short', yS, 'h-short']].forEach(function (h) {
      var t = el('text', { x: X0 - 12, y: h[1] + 10, 'text-anchor': 'end', 'dominant-baseline': 'central', class: 'dv-hlab ' + h[2] }, hz, h[0]);
      el('tspan', { class: 'dv-hword' }, t, ' horizon');
    });
    for (var c = PRE; c < COLS; c++) {
      var lc = el('rect', { class: 'dv-h h-long', x: cx(c), y: yL, width: CW, height: 20, rx: 4 }, hz);
      lc.style.setProperty('--d', ((c - PRE) * 0.05).toFixed(2) + 's');
      var k = c - PRE - PICK;
      var sc = el('rect', { class: 'dv-h h-short' + (k < 0 ? ' is-empty' : ''), x: cx(c), y: yS, width: CW, height: 20, rx: 4 }, hz);
      sc.style.setProperty('--o', k < 0 ? 0 : Math.max(Math.pow(GAMMA, k), 0.06).toFixed(2));
      sc.style.setProperty('--d', (Math.max(k, 0) * 0.08 + 0.4).toFixed(2) + 's');
    }

    var PX = 548, BW = 40;
    var panel = el('g', { class: 'dv-panel' }, g);
    var cols = [['long', 'h-long'], ['short', 'h-short'], ['credit', 'h-adv']];
    cols.forEach(function (col, n) {
      var x = PX + n * (BW + 12);
      var head = el('text', { x: x + BW / 2, y: 29, 'text-anchor': 'middle', class: 'dv-phead ' + col[1] }, panel, col[0]);
      if (n === 2) head.classList.add('is-adv');
      REWARD.forEach(function (r, j) {
        var y = ry(j) + 6, h = CH - 12;
        el('rect', { class: 'dv-track' + (n === 2 ? ' is-adv' : ''), x: x, y: y, width: BW, height: h, rx: 3 }, panel);
        if (n < 2) {
          var raw = n === 0 ? R[j] : U[PICK].raw[j];
          var bar = el('rect', { class: 'dv-raw ' + col[1], x: x, y: y, width: BW, height: h, rx: 3 }, panel);
          bar.style.setProperty('--s', raw.toFixed(3));
          bar.style.setProperty('--d', (j * 0.08 + n * 0.3 + 0.6).toFixed(2) + 's');
        }
        var zv = n === 0 ? zR[j] : n === 1 ? U[PICK].z[j] : A[PICK][j];
        var span = n === 2 ? 2.8 : 1.5, half = BW / 2, len = Math.min(Math.abs(zv) / span, 1) * half;
        var zb = el('rect', {
          class: 'dv-z' + (n === 2 ? ' is-adv' : ''), x: zv >= 0 ? x + half : x + half - len, y: y, width: Math.max(len, 1), height: h,
          fill: zv >= 0 ? 'rgb(5,150,105)' : 'rgb(212,84,44)'
        }, panel);
        zb.style.setProperty('--d', (j * 0.08 + (n === 2 ? 0.6 : 0)).toFixed(2) + 's');
      });
      el('line', { class: 'dv-mean' + (n === 2 ? ' is-adv' : ''), x1: x + BW / 2, x2: x + BW / 2, y1: Y0 - 2, y2: ry(3) + CH + 2 }, panel);
    });
    el('text', { x: PX + BW + 6, y: ry(3) + CH + 15, 'text-anchor': 'middle', class: 'dv-pnote dv-praw' }, panel, 'outlined chunk');
    el('text', { x: PX + BW + 6, y: ry(3) + CH + 15, 'text-anchor': 'middle', class: 'dv-pnote dv-pz' }, panel, 'vs. group average');
    el('text', { x: PX + 3 * BW + 24, y: ry(3) + CH + 31, 'text-anchor': 'end', class: 'dv-pnote dv-pz' }, panel, 'credit = long + short');

    var key = el('g', { class: 'dv-key', transform: 'translate(' + X0 + ' 296)' }, g);
    el('text', { x: 0, y: 4 }, key, 'reward');
    [0, .25, .5, .75, 1].forEach(function (v, n) { el('rect', { x: 62 + n * 16, y: -6, width: 14, height: 14, rx: 3, fill: rewardColor(v) }, key); });
    el('text', { x: 150, y: 4 }, key, 'low → high');
    var upd = el('g', { class: 'dv-upd', transform: 'translate(' + X0 + ' 296)' }, g);
    el('text', { x: 0, y: 4, class: 'dv-upd-text' }, upd, 'Only window chunks train: ↑ more likely, ↓ less likely.');

    var at = 0;
    function play() { fig.classList.remove('dv-play'); void fig.offsetWidth; fig.classList.add('dv-play'); }
    timeline(fig, [6000, 5500, 6500], {
      step: function (k) { at = k; if (k === 0) play(); },
      visible: function (on) { if (on && at === 0) play(); }
    });
  }

  function weightsStrip(box) {
    var N = 36, seed = 7, i;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var teacher = [], dist = [], delta = [];
    for (i = 0; i < N; i++) { teacher.push(rnd() * 2 - 1); delta.push(0); }
    for (i = 0; i < N; i++) dist.push(0.6 * teacher[i] + 0.5 * (rnd() * 2 - 1));
    [3, 8, 10, 15, 20, 22, 27, 33].forEach(function (j, n) { delta[j] = (n % 3 === 1 ? -1 : 1) * (0.6 + 0.4 * rnd()); });
    var sft = teacher.map(function (v, j) { return v + delta[j]; });
    var init = dist.map(function (v, j) { return v + delta[j]; });
    function wcolor(v) { var u = Math.max(-1, Math.min(1, v / 1.6)); return 'hsl(224, 72%, ' + (70 - 24 * u).toFixed(1) + '%)'; }
    function dcolor(v) {
      if (!v) return '#efefef';
      var a = (0.35 + 0.6 * Math.min(1, Math.abs(v))).toFixed(2);
      return v > 0 ? 'rgba(5, 150, 105, ' + a + ')' : 'rgba(212, 84, 44, ' + a + ')';
    }
    function grid(vals, color, label, opts) {
      var cell = document.createElement('div');
      cell.className = 'wcell' + (opts && opts.delta ? ' is-delta' : '');
      var g = document.createElement('div');
      g.className = 'wgrid';
      vals.forEach(function (v, j) {
        var sp = document.createElement('span');
        sp.style.background = color(v);
        if (opts && opts.hits && delta[j]) sp.className = 'hit';
        g.appendChild(sp);
      });
      var l = document.createElement('span');
      l.className = 'wlabel';
      l.textContent = label;
      cell.appendChild(g);
      cell.appendChild(l);
      return cell;
    }
    function op(text) { var sp = document.createElement('span'); sp.className = 'wop'; sp.textContent = text; return sp; }
    function arrow(label) { var sp = document.createElement('span'); sp.className = 'warrow'; sp.innerHTML = '<em>' + label + '</em><b>→</b>'; return sp; }
    var L = { t: 'Teacher', sft: 'Fine-tuned', d: 'Distilled', dt: 'Task vector', init: 'Recovered' };
    var rows = [
      [grid(teacher, wcolor, L.t), arrow('distill'), grid(dist, wcolor, L.d)],
      [grid(teacher, wcolor, L.t), arrow('fine-tune'), grid(sft, wcolor, L.sft, { hits: true })],
      [grid(sft, wcolor, L.sft, { hits: true }), op('−'), grid(teacher, wcolor, L.t), op('='), grid(delta, dcolor, L.dt, { delta: true })],
      [grid(dist, wcolor, L.d), op('+'), grid(delta, dcolor, L.dt, { delta: true }), op('='), grid(init, wcolor, L.init, { hits: true })]
    ];
    var els = rows.map(function (items) {
      var r = document.createElement('div');
      r.className = 'wrow';
      items.forEach(function (x) { r.appendChild(x); });
      box.appendChild(r);
      return r;
    });
    return function (b) { els.forEach(function (r, j) { r.classList.toggle('is-on', j === b); }); };
  }

  var rec = document.querySelector('[data-anim="recovery"]');
  if (rec) initRecovery(rec);
  var rl = document.querySelector('[data-anim="reinforce"]');
  if (rl) initDavpo(rl);
})();
