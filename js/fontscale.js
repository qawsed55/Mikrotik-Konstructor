/* =====================================================================
   Кегль интерфейса. Масштабирует содержимое, но не хром: шапка, вкладки
   и правая панель остаются с фиксированной геометрией, поэтому ползунок
   не уезжает из-под курсора во время перетаскивания.
   Событие resize отправляется только по отпусканию.
   ===================================================================== */
(function () {
  'use strict';
  window.GC = window.GC || {};

  var KEY = 'geoconf.fs';
  var MIN = 85, MAX = 170, STEP = 5, DEF = 100;
  var pct = DEF, ctl = null, range = null, val = null, observer = null;

  function read() {
    try {
      var v = parseInt(localStorage.getItem(KEY), 10);
      if (v >= MIN && v <= MAX) return v;
    } catch (e) {}
    return DEF;
  }
  var save = function (v) { try { localStorage.setItem(KEY, String(v)); } catch (e) {} };
  var saveSoon = (function () {
    var t = 0;
    return function (v) { clearTimeout(t); t = setTimeout(function () { save(v); }, 300); };
  })();
  var resizeSoon = (function () {
    var t = 0;
    return function () {
      clearTimeout(t);
      t = setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 120);
    };
  })();

  function clamp(v) { return Math.min(MAX, Math.max(MIN, Math.round(v / STEP) * STEP)); }

  function apply(v, announce, live) {
    pct = clamp(v);
    document.documentElement.style.setProperty('--fs', (pct / 100).toFixed(2));
    if (range && document.activeElement !== range) range.value = pct;
    if (val) val.textContent = pct + '%';
    if (ctl) {
      ctl.classList.toggle('hot', pct !== DEF);
      ctl.title = 'Размер шрифта интерфейса: ' + pct + ' % · Alt и «+» / «−» / «0»';
    }
    saveSoon(pct);
    if (!live) resizeSoon();
    if (announce && window.GC && GC.ui && GC.ui.toast) {
      GC.ui.toast(pct === DEF ? 'Кегль сброшен к 100 %' : 'Кегль интерфейса: ' + pct + '%');
    }
  }

  function pulse() {
    if (!ctl) return;
    ctl.classList.remove('pulse');
    void ctl.offsetWidth;
    ctl.classList.add('pulse');
  }

  function markup() {
    return '<span class="fsc-ic" aria-hidden="true">A</span>' +
      '<button class="fsc-b" type="button" data-fs="-1" title="Уменьшить шрифт (Alt + −)" aria-label="Уменьшить шрифт">A−</button>' +
      '<input class="fsc-r" id="fsRange" type="range" min="' + MIN + '" max="' + MAX + '" step="' + STEP +
      '" value="' + pct + '" aria-label="Размер шрифта интерфейса">' +
      '<span class="fsc-v" id="fsVal">' + pct + '%</span>' +
      '<button class="fsc-b" type="button" data-fs="1" title="Увеличить шрифт (Alt + +)" aria-label="Увеличить шрифт">A+</button>' +
      '<button class="fsc-b rst" type="button" data-fs="0" title="Вернуть 100 % (Alt + 0)" aria-label="Сбросить размер шрифта">⟲</button>';
  }

  function bindCtl() {
    if (!ctl || ctl._bound) return;
    ctl._bound = true;
    range = ctl.querySelector('#fsRange');
    val = ctl.querySelector('#fsVal');
    if (range) {
      range.addEventListener('input', function () { apply(parseInt(range.value, 10), false, true); });
      range.addEventListener('change', function () { apply(parseInt(range.value, 10), true, false); pulse(); });
    }
    ctl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-fs]');
      if (!b) return;
      var d = parseInt(b.getAttribute('data-fs'), 10);
      apply(d === 0 ? DEF : pct + d * STEP, true, false);
      pulse();
    });
  }

  function place() {
    if (!ctl) return;
    var top = document.querySelector('.top');
    if (!top || ctl.parentElement === top) return;
    var name = top.querySelector('#pname');
    if (name && name.nextSibling) top.insertBefore(ctl, name.nextSibling);
    else if (name) top.appendChild(ctl);
    else top.insertBefore(ctl, top.firstChild);
  }

  function build() {
    var existing = document.getElementById('fsCtl');
    if (existing) {
      ctl = existing; bindCtl(); place(); apply(pct, false, true); watch(); return;
    }
    if (!document.querySelector('.top')) return;
    ctl = document.createElement('div');
    ctl.className = 'fsc';
    ctl.id = 'fsCtl';
    ctl.innerHTML = markup();
    bindCtl(); place(); apply(pct, false, true); watch();
  }

  function watch() {
    if (observer) return;
    var top = document.querySelector('.top');
    if (!top || !window.MutationObserver) return;
    observer = new MutationObserver(function () {
      if (!document.getElementById('fsCtl')) {
        ctl = null; range = null; val = null; build();
      } else {
        ctl = document.getElementById('fsCtl'); place();
      }
    });
    observer.observe(top, { childList: true });
  }

  /* На время перетаскивания любого ползунка гасим анимации:
     иначе плавные переходы высоты строк догоняют курсор и всё дрожит. */
  function dragFreeze() {
    var on = false;
    function start(e) {
      var t = e.target;
      if (!t || t.tagName !== 'INPUT' || t.type !== 'range') return;
      on = true;
      document.documentElement.classList.add('uirange');
    }
    function stop() {
      if (!on) return;
      on = false;
      document.documentElement.classList.remove('uirange');
      resizeSoon();
    }
    document.addEventListener('pointerdown', start, true);
    document.addEventListener('pointerup', stop, true);
    document.addEventListener('pointercancel', stop, true);
    document.addEventListener('keydown', function (e) {
      var t = e.target;
      if (t && t.tagName === 'INPUT' && t.type === 'range') document.documentElement.classList.add('uirange');
    }, true);
    document.addEventListener('keyup', function () {
      document.documentElement.classList.remove('uirange');
    }, true);
    window.addEventListener('blur', stop);
  }

  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    if (k === '+' || k === '=' || k === 'Add') { e.preventDefault(); apply(pct + STEP, true, false); pulse(); }
    else if (k === '-' || k === '_' || k === 'Subtract') { e.preventDefault(); apply(pct - STEP, true, false); pulse(); }
    else if (k === '0') { e.preventDefault(); apply(DEF, true, false); pulse(); }
  });

  pct = read();
  document.documentElement.style.setProperty('--fs', (pct / 100).toFixed(2));

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { build(); dragFreeze(); });
  else { build(); dragFreeze(); }
  window.addEventListener('load', build);

  GC.fs = {
    get: function () { return pct; },
    set: function (v) { apply(v, true, false); pulse(); },
    reset: function () { apply(DEF, true, false); pulse(); },
    rebuild: build
  };
})();