/* Connected Mate project site — shared behaviour.
   Every feature fails safe: no storage, no network, no clipboard → the page still works. */
(function () {
  'use strict';

  // Remember an explicit language choice so the root redirect never fights the visitor.
  document.querySelectorAll('[data-lang][data-lang-key]').forEach(function (link) {
    link.addEventListener('click', function () {
      try { localStorage.setItem(link.getAttribute('data-lang-key'), link.getAttribute('data-lang')); } catch (e) {}
    });
  });

  // Copy-the-command buttons.
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    var target = btn.querySelector('span') || btn;
    var original = target.textContent;
    var busy = false;
    btn.addEventListener('click', function () {
      if (busy) return;
      var text = btn.getAttribute('data-copy');
      var done = function () {
        busy = true;
        announce(btn.getAttribute('data-copied'));
        target.textContent = btn.getAttribute('data-copied');
        setTimeout(function () { target.textContent = original; busy = false; }, 1800);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { legacyCopy(text) ? done() : selectCode(btn); });
      } else {
        legacyCopy(text) ? done() : selectCode(btn);
      }
    });
  });
  // Polite live region, present from load so screen readers already watch it on the first copy.
  var live = document.createElement('p');
  live.className = 'sr-only';
  live.setAttribute('aria-live', 'polite');
  document.body.appendChild(live);
  function announce(msg) {
    live.textContent = '';
    setTimeout(function () { live.textContent = msg; }, 50);
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function selectCode(btn) {
    var code = btn.parentNode.querySelector('code') || document.querySelector('.prompt__box code');
    if (!code || !window.getSelection) return;
    var range = document.createRange();
    range.selectNodeContents(code);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  // Scroll reveals live in motion.js (one owner for motion).

  // Quick-nav capsule appears once the hero is scrolled past.
  var capsule = document.querySelector('.capsule');
  var hero = document.querySelector('.hero');
  if (capsule && hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      capsule.classList.toggle('is-on', !entries[0].isIntersecting);
    }).observe(hero);
  }
})();
