/* GPT Image Studio site — motion layer (pairs with motion.css).
   Only adds classes and decorative, aria-hidden overlays. Every feature fails safe:
   reduced motion, no IntersectionObserver or a missing element → nothing is hidden, nothing moves. */
(function () {
  'use strict';

  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  if ((mq && mq.matches) || !('IntersectionObserver' in window)) return;
  root.classList.add('mo-ready');

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function el(tag, cls) { var n = document.createElement(tag); n.className = cls; n.setAttribute('aria-hidden', 'true'); return n; }

  /* ---------------------------------------------------------------- 1. Scroll reveals
     Each section below the hero reveals its pieces in reading order: heading, lede,
     then every item of its lists/grids, staggered. Lists are found by structure,
     not by class, so the reveal survives markup changes. */
  var STAGGER = 70, MAX_DELAY = 560;
  var sections = $$('main [data-reveal], main > section').filter(function (sec, i, all) {
    return !sec.matches('.hero, [data-hero]') && all.indexOf(sec) === i && !sec.parentNode.closest('[data-reveal]');
  });
  // The pieces that reveal one after another, in reading order. Named hooks first
  // (data-tile, data-step, data-window…), then text blocks; nested matches are dropped.
  var PIECES = [
    '[data-tile]', '[data-step]', '[data-window]', '.agent', '.lineage > li', '.ledger__col',
    '.pair__item', '.qa', '.duo__tile', '.duo__link', '.honest', '.manual',
    '.eyebrow', 'h2', '.h2', '.h3', '.section__lede', '.link', '.btn',
    '.spot__text > p', '.duo__text > p', '.origin__head > p', '.panel > p', 'section > p'
  ].join(',');

  function itemsOf(section) {
    var found = $$(PIECES, section).filter(function (n) {
      if (n.closest('[hidden]')) return false;
      for (var up = n.parentElement; up && up !== section; up = up.parentElement) if (up.matches(PIECES)) return false;
      return true;
    });
    if (found.length) return found;
    // Unknown markup: fall back to the section's own children.
    return Array.prototype.slice.call(section.children);
  }

  var revealIO = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var sec = e.target;
      sec.classList.add('mo-in');
      revealIO.unobserve(sec);
      // Once arrived, hand each piece back to its own hover/press transitions.
      setTimeout(function () {
        $$('.mo-item', sec).forEach(function (it) { it.classList.remove('mo-item'); it.style.removeProperty('--mo-d'); });
      }, MAX_DELAY + 1000);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.01 });

  var vh = window.innerHeight || 800;
  sections.forEach(function (section) {
    var items = itemsOf(section);
    if (!items.length) return;
    section.classList.add('mo-section');
    // Already on screen at load (deep link, reload mid-page): show it, don't hide-then-show.
    var r = section.getBoundingClientRect();
    if (r.top < vh * 0.92 && r.bottom > 0) { section.classList.add('mo-in'); return; }
    items.forEach(function (it, i) {
      it.classList.add('mo-item');
      it.style.setProperty('--mo-d', Math.min(i * STAGGER, MAX_DELAY) + 'ms');
    });
    revealIO.observe(section);
  });

  /* ---------------------------------------------------------------- 2. Hero visual life
     Over the real screenshot: (a) the gallery tiles develop one by one in the app's
     cell mosaic, then every few seconds one tile re-develops; (b) a slow, quiet sheen
     crosses the prompt bar. Geometry is in % of the screenshot (shot-gallery.png, 16:10). */
  var fig = $('[data-hero-window]') || $('.hero__visual') || $('.hero figure');
  var img = fig && ($('img[src*="shot-gallery"]', fig) || $('img', fig));
  if (fig && img && /shot-gallery/.test(img.getAttribute('src') || '')) {
    var stage = el('div', 'mo-stage');
    // Tile boxes measured on the 2880×1800 capture: 5 columns, 7 images (5 + 2).
    var COLS = [0.69, 20.56, 40.35, 60.21, 80.0], TW = 19.31, ROWS = [1.11, 32.78], TH = 30.89;
    var spots = COLS.map(function (x) { return [x, ROWS[0]]; }).concat([[COLS[0], ROWS[1]], [COLS[1], ROWS[1]]]);
    var GRID = 6;
    var tiles = spots.map(function (p, t) {
      var tile = el('div', 'mo-tile');
      tile.style.cssText = 'left:' + (p[0] - 0.15) + '%;top:' + (p[1] - 0.25) + '%;width:' + (TW + 0.3) + '%;height:' + (TH + 0.5) + '%';
      for (var y = 0; y < GRID; y++) for (var x = 0; x < GRID; x++) {
        var c = el('span', 'mo-cell');
        // Diagonal developing front with a little per-cell jitter, like the app's mosaic.
        var jitter = ((x * 7 + y * 13 + t * 5) % 5) * 18;
        c.style.setProperty('--mo-c', ((x + y) * 55 + jitter) + 'ms');
        tile.appendChild(c);
      }
      tile.appendChild(el('span', 'mo-tile__glow'));
      tile.style.setProperty('--mo-t', (520 + t * 170) + 'ms');
      stage.appendChild(tile);
      return tile;
    });
    var bar = el('div', 'mo-bar');
    bar.appendChild(el('span', 'mo-bar__sweep'));
    stage.appendChild(bar);

    function place() {
      // Sit exactly on the image, whatever frame/chrome the figure has around it.
      stage.style.left = img.offsetLeft + 'px';
      stage.style.top = img.offsetTop + 'px';
      stage.style.width = img.offsetWidth + 'px';
      stage.style.height = img.offsetHeight + 'px';
      // 1 capture pixel (2420-wide reference) in page pixels, for radii that match the app.
      stage.style.setProperty('--mo-px', (img.offsetWidth / 2420) + 'px');
    }
    fig.classList.add('mo-host');
    fig.appendChild(stage);
    place();
    if (window.ResizeObserver) new ResizeObserver(place).observe(img);
    else window.addEventListener('resize', place);
    if (!img.complete) img.addEventListener('load', place);

    // After the first fill, re-develop one tile at a time, only while the hero is visible.
    var next = 0, timer = null, heroOn = true;
    function redevelop() {
      if (!heroOn || document.hidden) return;
      var tile = tiles[next % tiles.length]; next += 2; // skip around the gallery, not left to right
      if (next >= tiles.length * 2) next = (next % 2) ? 0 : 1;
      tile.classList.remove('is-again');
      void tile.offsetWidth; // restart the keyframes
      tile.classList.add('is-again');
    }
    setTimeout(function () { timer = setInterval(redevelop, 5200); }, 3600);
    new IntersectionObserver(function (e) {
      heroOn = e[0].isIntersecting;
      stage.classList.toggle('is-paused', !heroOn);
    }).observe(fig);
  }

  /* ---------------------------------------------------------------- 3. Copy buttons
     site.js swaps the label to data-copied for 1.8 s; mark that state so CSS can celebrate it. */
  $$('[data-copy][data-copied]').forEach(function (btn) {
    var watch = new MutationObserver(function () {
      var on = btn.textContent.trim() === btn.getAttribute('data-copied').trim();
      if (on) { btn.classList.remove('mo-copied'); void btn.offsetWidth; }
      btn.classList.toggle('mo-copied', on);
    });
    watch.observe(btn, { childList: true, characterData: true, subtree: true });
  });

  /* ---------------------------------------------------------------- 4. "Works with gptimage" flow
     Dots travel slowly both ways between the studio tile and the gptimage tile, passing
     behind the shared-history hub (~/.gptimage/). Hook: [data-sync] (fallback .duo__visual). */
  var pair = $('[data-sync]') || $('.duo__visual');
  var ends = pair ? $$('.duo__tile', pair) : [];
  if (ends.length < 2 && pair) ends = Array.prototype.slice.call(pair.children);
  if (pair && ends.length >= 2) {
    var a = ends[0], b = ends[ends.length - 1];
    var flow = el('div', 'mo-flow');
    for (var i = 0; i < 4; i++) {
      // A full-length lane slides by its own length (transform only); the dot rides on it.
      var lane = el('span', 'mo-flow__lane' + (i % 2 ? ' is-back' : ''));
      lane.style.setProperty('--mo-f', (i * 1.6) + 's');
      lane.appendChild(el('span', 'mo-flow__dot'));
      flow.appendChild(lane);
    }
    pair.classList.add('mo-pair');
    var placeFlow = function () {
      var pr = pair.getBoundingClientRect(), ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      // Offsets are relative to the padding box of the pair (it becomes the containing block).
      var ox = pr.left + pair.clientLeft, oy = pr.top + pair.clientTop;
      var stacked = br.top >= ar.bottom - 4;
      flow.classList.toggle('is-v', stacked);
      if (stacked) {
        flow.style.cssText = 'left:' + (ar.left - ox + ar.width / 2 - 1) + 'px;top:' + (ar.bottom - oy + 4) + 'px;width:2px;height:' + Math.max(br.top - ar.bottom - 8, 8) + 'px';
      } else {
        flow.style.cssText = 'left:' + (ar.right - ox + 4) + 'px;top:' + (ar.top - oy + ar.height / 2 - 1) + 'px;width:' + Math.max(br.left - ar.right - 8, 8) + 'px;height:2px';
      }
    };
    pair.appendChild(flow);
    placeFlow();
    if (window.ResizeObserver) new ResizeObserver(placeFlow).observe(pair);
    else window.addEventListener('resize', placeFlow);
    // Only travel while the block is on screen.
    new IntersectionObserver(function (e) { flow.classList.toggle('is-paused', !e[0].isIntersecting); }).observe(pair);
  }
})();
