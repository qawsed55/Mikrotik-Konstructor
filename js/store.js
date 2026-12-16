(function () {
  'use strict';
  var u = GC.u;
  var KEY = 'geoconf.v1';
  var undoStack = [];
  var dirty = false;
  var audioCtx = null;

  GC.P = null;
  GC.flashId = null;
  GC.sound = false;

  GC.tState = { q: '', seg: '', tier: '', inet: '', sort: 'ip', dir: 1, sel: new Set(), drag: null, activeView: '' };
  GC.wState = { q: '', group: '', sort: 'owner', dir: 1 };
  GC.vState = { q: '', type: '', access: '', sort: 'ip', dir: 1 };

  var store = {};

  store.paintSaved = function () {
    var el = u.$('#saved');
    if (!el) return;
    el.classList.toggle('dirty', dirty);
    el.querySelector('span').textContent = dirty ? 'изменения…' : 'сохранено';
  };

  var persist = u.debounce(function () {
    try {
      GC.P.meta.updated = Date.now();
      localStorage.setItem(KEY, JSON.stringify(GC.P));
      dirty = false;
      store.paintSaved();
    } catch (e) {
      dirty = false;
      store.paintSaved();
      if (GC.ui) GC.ui.toast('Автосохранение недоступно — используйте «Сохранить» в файл', 'warn');
    }
  }, 600);

  store.mark = function () { dirty = true; store.paintSaved(); persist(); };
  store.flush = function () {
    try { localStorage.setItem(KEY, JSON.stringify(GC.P)); } catch (e) {}
  };

  store.snap = function () {
    undoStack.push(JSON.stringify(GC.P));
    if (undoStack.length > 40) undoStack.shift();
  };

  store.undo = function () {
    if (!undoStack.length) { GC.ui.toast('Нечего отменять', 'warn'); return; }
    GC.P = GC.model.normalize(JSON.parse(undoStack.pop()));
    store.mark();
    GC.ui.render();
    GC.ui.toast('Действие отменено', 'ok');
    store.tick(420);
  };

  store.mut = function (fn, msg, kind) {
    store.snap();
    fn();
    store.mark();
    GC.ui.render();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    store.tick(kind === 'bad' ? 300 : 720);
  };

  store.load = function () {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && o.settings && o.devices) { GC.P = GC.model.normalize(o); return; }
      }
    } catch (e) {}
    GC.P = GC.model.normalize(GC.model.seed());
  };

  store.tick = function (freq, dur, gain) {
    if (!GC.sound) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      var osc = audioCtx.createOscillator();
      var vol = audioCtx.createGain();
      var d = dur || 0.05, g = gain || 0.03;
      osc.type = 'triangle';
      osc.frequency.value = freq || 660;
      vol.gain.setValueAtTime(0, audioCtx.currentTime);
      vol.gain.linearRampToValueAtTime(g, audioCtx.currentTime + 0.008);
      vol.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + d);
      osc.connect(vol); vol.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + d + 0.02);
    } catch (e) {}
  };

  store.saveProject = function () {
    var name = GC.P.meta.name.replace(/[^\wА-Яа-яЁё\-]+/g, '_') + '_project.json';
    u.dlText(name, JSON.stringify(GC.P, null, 2));
    GC.ui.toast('Проект сохранён в файл', 'ok');
    store.tick(880);
  };

  store.importProject = function (obj) {
    if (!obj || !obj.settings || !obj.devices) {
      GC.ui.toast('Это не проект GeoConf', 'bad');
      return false;
    }
    store.snap();
    GC.P = GC.model.normalize(obj);
    GC.tState.sel.clear();
    GC.tState.q = ''; GC.tState.seg = ''; GC.tState.tier = '';
    GC.tState.inet = ''; GC.tState.activeView = '';
    GC.wState.q = ''; GC.wState.group = '';
    GC.vState.q = ''; GC.vState.type = ''; GC.vState.access = '';
    store.mark();
    GC.ui.render();
    GC.ui.toast('Проект открыт: ' + GC.P.meta.name, 'ok');
    store.tick(880, 0.06);
    return true;
  };

  GC.store = store;
})();