/* =====================================================================
   Mermaid. Порядок поиска:
   1) уже подключён страницей (обычный <script src="js/vendor/...">);
   2) локальный кэш библиотеки (IndexedDB, затем localStorage);
   3) несколько относительных путей обычным <script>;
   4) CDN — и сразу в кэш, чтобы дальше работать офлайн.

   Кнопка ⤒ на вкладке «Схемы» кладёт выбранный файл в кэш навсегда.
   Предупреждения «unreachable code after return» идут из самого
   минифицированного пакета Mermaid и на работу не влияют.
   ===================================================================== */
(function () {
  'use strict';
  var lib = null, state = 'loading', seq = 0, tried = [], from = '';

  var SOURCES = [
    'js/vendor/mermaid.min.js',
    'vendor/mermaid.min.js',
    'js/mermaid.min.js',
    'mermaid.min.js',
    'js/vendor/mermaid.js',
    'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js',
    'https://unpkg.com/mermaid@11/dist/mermaid.min.js'
  ];
  var KEY = 'mermaid-lib';

  function abs(p) {
    try { return new URL(p, document.baseURI).href; } catch (e) { return p; }
  }
  function expected() { return abs(SOURCES[0]); }

  /* ---------- кэш ---------- */
  function idb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('IndexedDB недоступен'));
      var r;
      try { r = indexedDB.open('geoconf', 1); } catch (e) { return rej(e); }
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('lib')) db.createObjectStore('lib');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('IndexedDB закрыт')); };
      r.onblocked = function () { rej(new Error('IndexedDB заблокирован')); };
    });
  }
  function cacheGet() {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('lib', 'readonly');
        var q = tx.objectStore('lib').get(KEY);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { rej(q.error); };
      });
    }).catch(function () {
      try { return localStorage.getItem('geoconf.' + KEY) || null; } catch (e) { return null; }
    });
  }
  function cacheSet(code) {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('lib', 'readwrite');
        tx.objectStore('lib').put(code, KEY);
        tx.oncomplete = function () { res('IndexedDB'); };
        tx.onerror = function () { res(null); };
      });
    }).catch(function () {
      try { localStorage.setItem('geoconf.' + KEY, code); return 'localStorage'; }
      catch (e) { return null; }
    });
  }
  function forget() {
    return idb().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction('lib', 'readwrite');
        tx.objectStore('lib').delete(KEY);
        tx.oncomplete = function () { res(true); };
        tx.onerror = function () { res(false); };
      });
    }).catch(function () {
      try { localStorage.removeItem('geoconf.' + KEY); } catch (e) {}
      return true;
    });
  }

  /* ---------- внедрение ---------- */
  function injectSrc(src, ms) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var done = false;
      var t = setTimeout(function () {
        if (done) return; done = true;
        s.onload = s.onerror = null; s.remove();
        reject(new Error('таймаут'));
      }, ms || 9000);
      s.onload = function () {
        if (done) return; done = true; clearTimeout(t);
        if (window.mermaid) resolve(window.mermaid);
        else { s.remove(); reject(new Error('файл загружен, но window.mermaid нет')); }
      };
      s.onerror = function () {
        if (done) return; done = true; clearTimeout(t);
        s.remove(); reject(new Error('не найден'));
      };
      s.async = false;
      s.src = src;
      document.head.appendChild(s);
    });
  }
  function injectCode(code) {
    return new Promise(function (resolve, reject) {
      try {
        var s = document.createElement('script');
        s.textContent = code;
        document.head.appendChild(s);
        if (window.mermaid) resolve(window.mermaid);
        else reject(new Error('в файле нет Mermaid'));
      } catch (e) { reject(e); }
    });
  }

  function notify() {
    var v = GC.views && GC.views.diagrams;
    if (GC.P && GC.P.ui.tab === 'diagrams' && v && v.repaint) v.repaint();
  }
  function adopt(m, src) {
    lib = m; state = 'ok'; from = src;
    tried.push({ src: src, resolved: abs(src), ok: true });
    notify();
    return m;
  }

  function load() {
    if (window.mermaid) return Promise.resolve(adopt(window.mermaid, 'подключён страницей'));
    state = 'loading'; tried = [];
    return cacheGet().then(function (code) {
      if (code) {
        return injectCode(code).then(function (m) { return adopt(m, 'локальный кэш'); });
      }
      throw new Error('кэш пуст');
    }).catch(function () {
      var chain = Promise.reject(new Error('start'));
      SOURCES.forEach(function (src) {
        chain = chain.catch(function () {
          var local = src.indexOf('http') !== 0;
          return injectSrc(src, local ? 3000 : 9000)
            .then(function (m) {
              adopt(m, src);
              if (!local) {
                return fetch(src).then(function (r) { return r.text(); })
                  .then(cacheSet).catch(function () { return null; })
                  .then(function () { return m; });
              }
              return m;
            })
            .catch(function (e) {
              tried.push({ src: src, resolved: abs(src), ok: false, err: e.message });
              throw e;
            });
        });
      });
      return chain;
    }).catch(function () {
      state = 'fail';
      notify();
      hint();
      return null;
    });
  }

  function hint() {
    var msg = 'Mermaid не найден. Ожидаемый путь: ' + expected() +
      '. Кнопка ⤒ на вкладке «Схемы» укажет файл и запомнит его навсегда.';
    try { console.info('[GeoConf] ' + msg); } catch (e) {}
    if (window.GC && GC.ui && GC.ui.toast) GC.ui.toast('Mermaid не найден локально — укажите файл кнопкой ⤒', 'warn');
  }

  function loadFile(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var code = String(r.result);
        injectCode(code).then(function (m) {
          adopt(m, 'файл ' + file.name);
          cacheSet(code).then(function (where) {
            if (GC.ui && GC.ui.toast) {
              GC.ui.toast(where
                ? 'Mermaid загружен и сохранён в кэш (' + where + ')'
                : 'Mermaid загружен на эту сессию: кэш недоступен', where ? 'ok' : 'warn');
            }
            resolve(m);
          });
        }).catch(reject);
      };
      r.onerror = function () { reject(new Error('не удалось прочитать файл')); };
      r.readAsText(file);
    });
  }

  /* ---------- конфигурация и рендер ---------- */
  function cssVar(n, f) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    return v || f;
  }
  function themeVars() {
    return {
      background: cssVar('--bg2', '#0A1319'),
      primaryColor: cssVar('--surface2', '#132530'),
      primaryTextColor: cssVar('--txt', '#DDEBF1'),
      primaryBorderColor: cssVar('--line3', '#3C7A8C'),
      lineColor: cssVar('--cyan', '#22D3EE'),
      secondaryColor: cssVar('--overlay', '#18313D'),
      tertiaryColor: cssVar('--surface', '#0E1A22'),
      clusterBkg: cssVar('--surface', '#0E1A22'),
      clusterBorder: cssVar('--line2', '#2A5666'),
      edgeLabelBackground: cssVar('--bg2', '#0A1319'),
      nodeBorder: cssVar('--line3', '#3C7A8C'),
      mainBkg: cssVar('--surface2', '#132530'),
      textColor: cssVar('--txt', '#DDEBF1'),
      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
      fontSize: (GC.P && GC.P.ui.mmCfg ? GC.P.ui.mmCfg.fontSize : 15) + 'px'
    };
  }
  function config() {
    var cfg = (GC.P && GC.P.ui.mmCfg) || {};
    var c = themeVars();
    if (cfg.usePalette === false && cfg.colors) {
      c.background = cfg.colors.bg; c.primaryColor = cfg.colors.node;
      c.primaryBorderColor = cfg.colors.border; c.lineColor = cfg.colors.line;
      c.primaryTextColor = cfg.colors.text; c.mainBkg = cfg.colors.node;
      c.nodeBorder = cfg.colors.border; c.textColor = cfg.colors.text;
    }
    return {
      startOnLoad: false,
      securityLevel: 'loose',
      theme: cfg.theme || 'base',
      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
      themeVariables: c,
      flowchart: {
        curve: cfg.curve || 'basis',
        nodeSpacing: cfg.nodeSpacing || 56,
        rankSpacing: cfg.rankSpacing || 62,
        padding: cfg.padding || 12,
        diagramPadding: cfg.padding || 12,
        useMaxWidth: !!cfg.useMaxWidth,
        htmlLabels: !!cfg.htmlLabels,
        wrappingWidth: 220
      },
      sequence: {
        useMaxWidth: !!cfg.useMaxWidth,
        diagramMarginX: cfg.rankSpacing || 62,
        diagramMarginY: cfg.padding || 12,
        actorMargin: cfg.nodeSpacing || 56,
        mirrorActors: false
      }
    };
  }
  function normalize(text) {
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    var svg = doc.documentElement;
    if (!svg || svg.nodeName.toLowerCase() !== 'svg') throw new Error('Mermaid вернул не SVG');
    var w = 0, h = 0, vb = svg.getAttribute('viewBox');
    if (vb) {
      var p = vb.split(/[\s,]+/).map(Number);
      if (p.length === 4 && p[2] > 0 && p[3] > 0) { w = p[2]; h = p[3]; }
    }
    if (!w || !h) {
      w = parseFloat(svg.getAttribute('width')) || 900;
      h = parseFloat(svg.getAttribute('height')) || 600;
    }
    w = Math.max(40, Math.round(w)); h = Math.max(40, Math.round(h));
    svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    svg.removeAttribute('style');
    svg.style.maxWidth = 'none';
    svg.style.display = 'block';
    return { svg: new XMLSerializer().serializeToString(svg), w: w, h: h };
  }
  function render(src) {
    if (!lib) return Promise.reject(new Error('Mermaid не загружен'));
    var id = 'dgsvg' + (++seq);
    try { lib.initialize(config()); } catch (e) { return Promise.reject(e); }
    var p;
    try { p = lib.render(id, src); } catch (e) { return Promise.reject(e); }
    return Promise.resolve(p).then(function (res) {
      return normalize(res && res.svg ? res.svg : String(res));
    });
  }

  GC.mm = {
    load: load, retry: load, loadFile: loadFile, forget: forget, render: render,
    available: function () { return state === 'ok' && !!lib; },
    state: function () { return state; },
    source: function () { return from; },
    log: function () { return tried.slice(); },
    expected: expected,
    report: function () { return { state: state, from: from, expected: expected(), tried: tried.slice() }; },
    sources: SOURCES.slice(),
    themeVars: themeVars
  };

  load();
})();