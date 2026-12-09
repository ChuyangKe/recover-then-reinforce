(function () {
  'use strict';

  var fig = document.querySelector('[data-control]');
  if (!fig) return;
  var NS = 'http://www.w3.org/2000/svg';
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function play(v) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
  function svgEl(name, attrs, parent, text) {
    var e = document.createElementNS(NS, name);
    for (var a in attrs) e.setAttribute(a, attrs[a]);
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  }

  function keyGame(row) {
    var canvas = row.querySelector('[data-game]');
    var ctx = canvas.getContext('2d');
    var readout = row.querySelector('[data-readout]');
    var keys = {};
    [].forEach.call(row.querySelectorAll('[data-key]'), function (k) { keys[k.dataset.key] = k; });
    var LABEL = { w: 'forward', a: 'turn left', s: 'back', d: 'turn right' };
    var SCRIPT = [['w', 1500], [null, 350], ['a', 900], [null, 300], ['w', 1300], [null, 300], ['d', 1100], [null, 300], ['s', 800], [null, 450]];
    var TILE = 120, FOCAL = 300, HY = 150, CAMH = 1.7;
    var cam = { x: 0, z: 0, yaw: 0 }, step = -1, left = 0, active = null, last = 0;
    var seed = 11;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    var trees = [];
    for (var i = 0; i < 70; i++) trees.push({ x: rnd() * TILE - TILE / 2, z: rnd() * TILE - TILE / 2, h: 3 + rnd() * 3.5, w: 1.1 + rnd() * 0.9, hue: 105 + rnd() * 35, l: 26 + rnd() * 12 });
    canvas.width = 640;
    canvas.height = 360;

    function wrap(v) { return ((v + TILE / 2) % TILE + TILE) % TILE - TILE / 2; }
    function toCam(dx, dz) { var c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); return [dx * c - dz * s, dx * s + dz * c]; }
    function project(cx, cz, y) { return [320 + FOCAL * cx / cz, HY + FOCAL * (CAMH - y) / cz]; }
    function gridLine(x1, z1, x2, z2) {
      ctx.beginPath();
      var pen = false;
      for (var k = 0; k <= 40; k++) {
        var u = k / 40, p = toCam(x1 + (x2 - x1) * u, z1 + (z2 - z1) * u);
        if (p[1] < 0.8) { pen = false; continue; }
        var s = project(p[0], p[1], 0);
        if (pen) ctx.lineTo(s[0], s[1]); else { ctx.moveTo(s[0], s[1]); pen = true; }
      }
      ctx.stroke();
    }
    function render() {
      var sky = ctx.createLinearGradient(0, 0, 0, HY);
      sky.addColorStop(0, '#9dc0e4');
      sky.addColorStop(1, '#e6eef2');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 640, HY);
      var ground = ctx.createLinearGradient(0, HY, 0, 360);
      ground.addColorStop(0, '#dbe6cf');
      ground.addColorStop(1, '#9ec486');
      ctx.fillStyle = ground;
      ctx.fillRect(0, HY, 640, 360 - HY);
      ctx.strokeStyle = 'rgba(55, 85, 45, 0.25)';
      ctx.lineWidth = 1;
      var G = 6, R = 60, ox = ((cam.x % G) + G) % G, oz = ((cam.z % G) + G) % G;
      for (var i = -10; i <= 10; i++) {
        gridLine(i * G - ox, -R, i * G - ox, R);
        gridLine(-R, i * G - oz, R, i * G - oz);
      }
      var list = [];
      trees.forEach(function (t) {
        var p = toCam(wrap(t.x - cam.x), wrap(t.z - cam.z));
        if (p[1] > 1.2) list.push([p[0], p[1], t]);
      });
      list.sort(function (a, b) { return b[1] - a[1]; });
      list.forEach(function (e) {
        var cx = e[0], cz = e[1], t = e[2];
        var base = project(cx, cz, 0), top = project(cx, cz, t.h), wpx = FOCAL * t.w / cz;
        if (base[0] < -wpx * 2 || base[0] > 640 + wpx * 2) return;
        ctx.globalAlpha = Math.max(0, Math.min(1, (62 - cz) / 30));
        var hgt = base[1] - top[1];
        ctx.fillStyle = '#7b5b3c';
        ctx.fillRect(base[0] - wpx * 0.12, base[1] - hgt * 0.34, wpx * 0.24, hgt * 0.34);
        ctx.fillStyle = 'hsl(' + t.hue.toFixed(0) + ', 38%, ' + t.l.toFixed(0) + '%)';
        ctx.beginPath();
        ctx.moveTo(base[0], top[1]);
        ctx.lineTo(base[0] + wpx * 0.85, base[1] - hgt * 0.26);
        ctx.lineTo(base[0] - wpx * 0.85, base[1] - hgt * 0.26);
        ctx.closePath();
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    }
    function press(k) {
      Object.keys(keys).forEach(function (n) { keys[n].classList.toggle('is-down', n === k); });
      readout.classList.toggle('is-on', !!k);
      if (k) readout.textContent = LABEL[k];
    }
    render();
    return {
      start: function () { last = 0; },
      stop: function () { press(null); step = -1; left = 0; },
      frame: function (now) {
        var dt = last ? Math.min(now - last, 60) : 0;
        last = now;
        left -= dt;
        if (left <= 0) {
          step = (step + 1) % SCRIPT.length;
          active = SCRIPT[step][0];
          left = SCRIPT[step][1];
          press(active);
        }
        var s = dt / 1000;
        if (active === 'w' || active === 's') {
          var v = (active === 'w' ? 7 : -5) * s;
          cam.x += Math.sin(cam.yaw) * v;
          cam.z += Math.cos(cam.yaw) * v;
        } else if (active === 'a') cam.yaw -= 0.95 * s;
        else if (active === 'd') cam.yaw += 0.95 * s;
        render();
      }
    };
  }

  function scanLayer(svg, id, d, color) {
    var defs = svgEl('defs', {}, svg);
    var pat = svgEl('pattern', { id: id + '-lines', width: 4, height: 4, patternUnits: 'userSpaceOnUse' }, defs);
    svgEl('rect', { width: 4, height: 1.3, fill: color }, pat);
    var grad = svgEl('linearGradient', { id: id + '-beam', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    svgEl('stop', { offset: 0, 'stop-color': color, 'stop-opacity': 0 }, grad);
    svgEl('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0.6 }, grad);
    var reveal = svgEl('rect', { x: 0, y: 0, width: 640, height: 0 }, svgEl('clipPath', { id: id + '-reveal' }, defs));
    svgEl('path', { d: d }, svgEl('clipPath', { id: id + '-shape' }, defs));
    var glow = svgEl('filter', { id: id + '-glow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
    svgEl('feGaussianBlur', { stdDeviation: 2.4, result: 'b' }, glow);
    var merge = svgEl('feMerge', {}, glow);
    svgEl('feMergeNode', { in: 'b' }, merge);
    svgEl('feMergeNode', { in: 'SourceGraphic' }, merge);

    var root = svgEl('g', { class: 'scan' }, svg);
    var body = svgEl('g', { class: 'scan-body', 'clip-path': 'url(#' + id + '-reveal)' }, root);
    svgEl('path', { d: d, fill: color, 'fill-opacity': 0.12 }, body);
    svgEl('path', { d: d, fill: 'url(#' + id + '-lines)', opacity: 0.4 }, body);
    var edge = svgEl('path', { d: d, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linejoin': 'round', filter: 'url(#' + id + '-glow)' }, body);
    var bb = edge.getBBox();

    var beam = svgEl('g', { class: 'scan-beam', opacity: 0 }, root);
    var trail = svgEl('rect', { x: 0, width: 640, height: 70, fill: 'url(#' + id + '-beam)', opacity: 0.4 }, beam);
    var line = svgEl('rect', { x: 0, width: 640, height: 1.5, fill: '#fff', opacity: 0.55 }, beam);
    var lit = svgEl('g', { 'clip-path': 'url(#' + id + '-shape)' }, beam);
    var trail2 = svgEl('rect', { x: 0, width: 640, height: 70, fill: 'url(#' + id + '-beam)' }, lit);
    var line2 = svgEl('rect', { x: 0, width: 640, height: 3, fill: '#fff' }, lit);

    var br = svgEl('g', { class: 'brackets' }, root), P = 10, C = 16;
    var x0 = bb.x - P, y0 = bb.y - P, x1 = bb.x + bb.width + P, y1 = bb.y + bb.height + P;
    [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(function (c) {
      svgEl('path', { d: 'M' + (c[0] + c[2] * C) + ' ' + c[1] + 'H' + c[0] + 'V' + (c[1] + c[3] * C), stroke: color }, br);
    });

    var raf = 0;
    function place(y) {
      reveal.setAttribute('height', Math.max(0, y));
      [trail, trail2].forEach(function (r) { r.setAttribute('y', y - 70); });
      [line, line2].forEach(function (r) { r.setAttribute('y', y - 1); });
    }
    return {
      bbox: bb,
      run: function (ms, done) {
        cancelAnimationFrame(raf);
        var from = bb.y - 30, to = bb.y + bb.height + 40, t0 = performance.now();
        beam.setAttribute('opacity', 1);
        (function step(now) {
          var u = Math.min((now - t0) / ms, 1), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
          place(from + (to - from) * e);
          if (u < 1) { raf = requestAnimationFrame(step); return; }
          place(360);
          beam.setAttribute('opacity', 0);
          if (done) done();
        })(t0);
      },
      reset: function () { cancelAnimationFrame(raf); place(0); beam.setAttribute('opacity', 0); }
    };
  }

  function velocityArrow(svg, color, glowId) {
    var g = svgEl('g', { class: 'vel', opacity: 0 }, svg);
    var body = svgEl('path', { fill: 'none', stroke: color, 'stroke-width': 2.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', filter: 'url(#' + glowId + ')' }, g);
    var flow = svgEl('path', { class: 'vel-flow', fill: 'none', stroke: '#fff', 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-dasharray': '3 9' }, g);
    var K = 20, R = 5.5;
    function f(n) { return n.toFixed(1); }
    return {
      show: function (c, v, alpha) {
        var len = Math.hypot(v[0], v[1]) * K;
        g.setAttribute('opacity', alpha * Math.max(0, Math.min(1, (len - 8) / 16)));
        var ring = 'M' + f(c[0] - R) + ' ' + f(c[1]) + 'a' + R + ' ' + R + ' 0 1 0 ' + 2 * R + ' 0a' + R + ' ' + R + ' 0 1 0 ' + -2 * R + ' 0';
        if (len < R + 4) { body.setAttribute('d', ring); flow.setAttribute('d', ''); return; }
        var ux = v[0] * K / len, uy = v[1] * K / len;
        var sx = c[0] + ux * (R + 3), sy = c[1] + uy * (R + 3), tx = c[0] + ux * len, ty = c[1] + uy * len;
        var hs = Math.min(13, len * 0.3), bx = tx - ux * hs, by = ty - uy * hs, w = hs * 0.62;
        body.setAttribute('d', ring + 'M' + f(sx) + ' ' + f(sy) + 'L' + f(tx) + ' ' + f(ty) +
          'M' + f(bx - uy * w) + ' ' + f(by + ux * w) + 'L' + f(tx) + ' ' + f(ty) + 'L' + f(bx + uy * w) + ' ' + f(by - ux * w));
        flow.setAttribute('d', 'M' + f(sx) + ' ' + f(sy) + 'L' + f(bx) + ' ' + f(by));
      },
      hide: function () { g.setAttribute('opacity', 0); }
    };
  }

  function breakdown(row) {
    var video = row.querySelector('video');
    var canvases = [].slice.call(row.querySelectorAll('canvas[data-panel]'));
    var ovIn = row.querySelector('[data-ov-in]');
    var ovOut = row.querySelector('[data-ov-out]');
    var status = row.querySelector('[data-status]');
    var model = status.parentNode;
    var data = null, timers = [], running = false;
    var scanIn = null, scanOut = null, arrow = null;
    var mode = 'off', modeAt = 0;
    var poster = new Image();
    poster.src = video.getAttribute('poster');
    canvases.forEach(function (c) { c.width = 640; c.height = 360; });

    function draw() {
      var src = video.readyState >= 2 ? video : (poster.naturalWidth ? poster : null);
      if (!src) return;
      var sw = (src.videoWidth || src.naturalWidth) / 3, sh = src.videoHeight || src.naturalHeight;
      canvases.forEach(function (c) {
        c.getContext('2d').drawImage(src, +c.dataset.panel * sw, 0, sw, sh, 0, 0, c.width, c.height);
      });
    }
    poster.addEventListener('load', draw);
    video.addEventListener('loadeddata', draw);
    video.addEventListener('seeked', draw);

    function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function chip(svg, cls, text, x, y) {
      var g = svgEl('g', { class: 'chip ' + cls }, svg);
      var r = svgEl('rect', { x: x, y: y, height: 28, rx: 14 }, g);
      var tx = svgEl('text', { x: x + 12, y: y + 19 }, g, text);
      r.setAttribute('width', (tx.getComputedTextLength() + 24).toFixed(0));
    }
    function build() {
      scanIn = scanLayer(ovIn, 'cin', data.person, '#5B7CFF');
      chip(ovIn, 'chip-action', 'ACTION: PUNCH', scanIn.bbox.x - 40, Math.max(6, scanIn.bbox.y - 40));
      scanOut = scanLayer(ovOut, 'cout', data.bag, '#F5A524');
      arrow = velocityArrow(ovOut, '#F5A524', 'cout-glow');
    }
    function trackAt(t) {
      var tr = data.bag_track, ft = Math.max(0, Math.min(tr.length - 1, t * data.fps)), i = Math.floor(ft), j = Math.min(i + 1, tr.length - 1), u = ft - i;
      return tr[i].map(function (a, k) { return a + (tr[j][k] - a) * u; });
    }
    function setMode(m) { mode = m; modeAt = performance.now(); }
    function clear() {
      timers.forEach(clearTimeout);
      timers = [];
      [ovIn, ovOut].forEach(function (o) { o.classList.remove('locked', 'is-fading'); });
      if (scanIn) { scanIn.reset(); scanOut.reset(); }
      setMode('off');
      if (arrow) arrow.hide();
    }
    function freeze() {
      if (!running) return;
      model.classList.add('is-thinking');
      scanIn.run(1300, function () { ovIn.classList.add('locked'); });
      later(1600, function () { scanOut.run(1100, function () { ovOut.classList.add('locked'); }); });
      later(2800, function () { setMode('grow'); });
      later(4700, function () {
        status.textContent = 'render the consequence';
        model.classList.remove('is-thinking');
        [ovIn, ovOut].forEach(function (o) { o.classList.add('is-fading'); });
        setMode('track');
        play(video);
      });
      later(5200, function () {
        [ovIn, ovOut].forEach(function (o) { o.classList.remove('locked', 'is-fading'); });
        scanIn.reset();
        scanOut.reset();
      });
    }
    function watch() {
      var freezeAt = (data.freeze_frame - 0.5) / data.fps;
      function check(now, meta) {
        if (!running) return;
        var t = meta ? meta.mediaTime : video.currentTime;
        if (t >= freezeAt) { video.pause(); freeze(); }
        else if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(check);
        else requestAnimationFrame(function () { check(); });
      }
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(check);
      else requestAnimationFrame(function () { check(); });
    }
    function loop() {
      if (!running || !data) return;
      clear();
      status.textContent = 'infer the action from pixels';
      model.classList.remove('is-thinking');
      video.currentTime = 0;
      play(video);
      watch();
    }
    video.addEventListener('ended', function () { if (running) later(700, loop); });
    fetch(row.dataset.breakdown).then(function (r) { return r.json(); }).then(function (j) {
      data = j;
      build();
      if (running) loop();
    });
    return {
      start: function () { if (running) return; running = true; loop(); },
      stop: function () {
        running = false;
        clear();
        video.pause();
        model.classList.remove('is-thinking');
      },
      frame: function (now) {
        draw();
        if (!data || !arrow || mode === 'off') return;
        var p = data.predicted, k = now - modeAt;
        if (mode === 'grow') {
          var c = data.bag_track[data.freeze_frame], g = Math.min(k / 550, 1), e = 1 - Math.pow(1 - g, 3);
          arrow.show([c[0], c[1]], [p[0] * e, p[1] * e], 1);
        } else {
          var s = trackAt(video.currentTime), b = Math.min(k / 350, 1);
          arrow.show([s[0], s[1]], [p[0] + (s[2] - p[0]) * b, p[1] + (s[3] - p[1]) * b], 1);
        }
      }
    };
  }

  var game = keyGame(fig.querySelector('.row-explicit'));
  var bd = breakdown(fig.querySelector('.row-implicit'));
  if (reduced) return;

  var raf = 0;
  function tick(now) {
    game.frame(now);
    bd.frame(now);
    raf = requestAnimationFrame(tick);
  }
  new IntersectionObserver(function (entries) {
    if (entries[0].isIntersecting) {
      if (!raf) { game.start(); bd.start(); raf = requestAnimationFrame(tick); }
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
      game.stop();
      bd.stop();
    }
  }, { threshold: 0.2 }).observe(fig);
})();
