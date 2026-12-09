(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var LINKS = {
    arxiv: 'https://arxiv.org/pdf/2612.09450'
  };

  function applyLinks() {
    document.querySelectorAll('[data-link]').forEach(function (a) {
      var url = LINKS[a.dataset.link];
      if (!url) return;
      a.href = url;
      a.removeAttribute('aria-disabled');
      a.removeAttribute('title');
    });
  }
  applyLinks();

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[aria-disabled="true"]');
    if (a) e.preventDefault();
  });

  var navToggle = document.querySelector('.nav-toggle');
  var navLinks = document.getElementById('navLinks');
  if (navToggle && navLinks) {
    navToggle.addEventListener('click', function () {
      var open = navLinks.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    navLinks.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        navLinks.classList.remove('is-open');
        navToggle.setAttribute('aria-expanded', 'false');
        navToggle.setAttribute('aria-label', 'Open menu');
      }
    });
  }

  var visible = new WeakMap();
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var v = e.target;
      visible.set(v, e.isIntersecting);
      if (e.isIntersecting) { if (!reduced && !v.dataset.userPaused) play(v); }
      else v.pause();
    });
  }, { threshold: 0.2 });

  function play(v) {
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  function clickToPause(stage, video) {
    stage.addEventListener('click', function () {
      if (video.paused) { delete video.dataset.userPaused; play(video); }
      else { video.dataset.userPaused = '1'; video.pause(); }
    });
    video.addEventListener('play', function () { stage.classList.remove('is-paused'); });
    video.addEventListener('pause', function () {
      stage.classList.toggle('is-paused', reduced || !!video.dataset.userPaused);
    });
  }

  function initSegments(seg, stage) {
    var buttons = seg.querySelectorAll('button');
    buttons.forEach(function (b, k) {
      b.addEventListener('click', function () {
        seg.style.setProperty('--seg', k);
        stage.style.setProperty('--panel', b.dataset.panel);
        buttons.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      });
    });
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var copyBtn = document.getElementById('bibtexCopy');
  var bibText = document.getElementById('bibtexText');
  if (copyBtn && bibText) {
    copyBtn.addEventListener('click', function () {
      var done = function () {
        copyBtn.textContent = 'Copied';
        setTimeout(function () { copyBtn.textContent = 'Copy BibTeX'; }, 1500);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(bibText.textContent).then(done, function () {});
      } else {
        var r = document.createRange();
        r.selectNodeContents(bibText);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        try { if (document.execCommand('copy')) done(); } catch (e) {}
        sel.removeAllRanges();
      }
    });
  }

  document.querySelectorAll('[data-player]').forEach(function (el) {
    var stage = el.querySelector('.player-stage');
    var video = stage.querySelector('video');
    var promptEl = el.querySelector('.card-prompt[data-prompt]');
    var countEl = el.querySelector('[data-count]');
    var clips = el.querySelectorAll('.clip');
    if (!clips.length) return;
    var n = +el.dataset.panels || 3;
    var quote = !('caption' in el.dataset);
    el.style.setProperty('--n', n);

    initSegments(el.querySelector('.segments'), stage);

    function select(i) {
      var c = clips[i];
      var w = +c.dataset.w, h = +c.dataset.h;
      el.style.setProperty('--ar', w / h);
      el.style.setProperty('--ar1', w / n / h);
      video.poster = c.querySelector('img').getAttribute('src');
      video.src = c.dataset.src;
      if (promptEl) promptEl.textContent = quote ? '“' + c.dataset.prompt + '”' : c.dataset.prompt;
      countEl.textContent = pad(i + 1) + ' / ' + pad(clips.length);
      clips.forEach(function (o, j) { o.setAttribute('aria-pressed', String(j === i)); });
      delete video.dataset.userPaused;
      if (!reduced && visible.get(video)) play(video);
    }

    clips.forEach(function (c, i) {
      c.setAttribute('aria-label', 'Clip ' + (i + 1) + ': ' + c.dataset.prompt);
      c.addEventListener('click', function () { select(i); });
    });

    if (reduced) video.controls = true;
    else clickToPause(stage, video);

    select(0);
    observer.observe(video);
  });

  var teaser = document.querySelector('.teaser-video video');
  if (teaser) {
    if (reduced) teaser.controls = true;
    observer.observe(teaser);
  }
})();
