(function () {
  'use strict';
  var u = GC.u;

  function bootError(msg, detail) {
    var box = u.$('#bootErr');
    if (!box) return;
    box.innerHTML = '<h3>' + u.esc(msg) + '</h3>' +
      '<div class="note">Проверьте, что все файлы лежат рядом с index.html в структуре из README.md.</div>' +
      (detail ? '<pre>' + u.esc(detail) + '</pre>' : '');
    box.classList.add('on');
  }

  var required = ['u', 'crypto', 'model', 'store', 'd', 'data', 'gen', 'topo', 'mm', 'ui', 'tips'];
  var missing = required.filter(function (k) { return !GC[k]; });
  if (missing.length) {
    bootError('Не загружены модули: ' + missing.join(', '),
      'Отсутствуют или повреждены файлы js/*.js. Порядок подключения указан в index.html.');
    return;
  }
  var needViews = ['overview', 'network', 'devices', 'wifi', 'lists', 'vpn', 'qos', 'access', 'export', 'docs'];
  var missViews = needViews.filter(function (k) { return !GC.views[k]; });
  if (missViews.length) {
    bootError('Не загружены разделы: ' + missViews.join(', '), 'Проверьте папку js/views/.');
    return;
  }

  var app = {};

  app.reset = function () {
    GC.store.snap();
    GC.P = GC.model.normalize(GC.model.seed());
    GC.data.sync();
    GC.tState.sel.clear();
    GC.tState.q = ''; GC.tState.dup = ''; GC.tState.activeView = '';
    GC.tState.col = {};
    GC.store.mark();
    GC.ui.render();
    GC.ui.toast('Проект очищен: записей нет', 'ok', {
      label: 'Вернуть', fn: function () { GC.store.undo(); }
    });
    GC.store.tick(420);
  };

  app.openProject = function () {
    var hasDemo = !!(GC.demo && GC.demo.available);
    var counts = GC.P.devices.length + ' устройств · ' + GC.P.vpn.length + ' VPN · ' +
      GC.P.views.length + ' видов';
    GC.ui.openModal(
      '<div class="card-h"><h3>Проект</h3><span class="sub">текущий: ' + u.esc(counts) + '</span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div>' +
      '<div class="card-b">' +
      '<div class="wfproj">' +
      '<button class="btn p" id="opFile">Открыть файл .json</button>' +
      (hasDemo ? '<button class="btn a" id="opDemo">Демо-проект</button>' +
        '<button class="btn g" id="opDemoDl">Скачать демо .json</button>' : '') +
      '<button class="btn d" id="opReset">Очистить проект</button>' +
      '</div>' +
      '<div class="note mt">Стартовое состояние чистое: записей нет, конфигурация подсетей и политик сохранена. ' +
      (hasDemo ? 'Демо-данные лежат отдельным файлом js/demo.js — их можно загрузить здесь или скачать и открыть позже.'
        : 'Модуль демо-данных не подключён — приложение работает без него.') + '</div>' +
      '<div class="hr"></div>' +
      '<div class="f"><label>Или вставьте JSON текстом</label>' +
      '<textarea id="opText" rows="8" placeholder="Вставьте содержимое project.json"></textarea></div>' +
      '<div class="row mt"><span class="sp"></span>' +
      '<button class="btn p" id="opPaste">Разобрать и открыть</button></div>' +
      '<div class="note mt">Любое действие попадает в стек отмены — Ctrl+Z вернёт прежнее состояние.</div></div>');

    u.$('#opFile').onclick = function () { u.$('#fileIn').click(); GC.ui.closeModal(); };
    u.$('#opPaste').onclick = function () {
      var obj;
      try { obj = JSON.parse(u.$('#opText').value); }
      catch (err) { GC.ui.toast('Не удалось разобрать JSON: ' + err.message, 'bad'); return; }
      if (GC.store.importProject(obj)) { GC.data.sync(); GC.ui.closeModal(); }
    };
    var dm = u.$('#opDemo');
    if (dm) dm.onclick = function () { GC.demo.load(); GC.ui.closeModal(); };
    var dd = u.$('#opDemoDl');
    if (dd) dd.onclick = function () { GC.demo.download(); };
    u.$('#opReset').onclick = function () {
      if (!GC.P.devices.length && !GC.P.vpn.length && !GC.P.caps.length) {
        GC.ui.toast('Проект уже пуст', 'warn'); return;
      }
      GC.ui.openModal('<div class="card-h"><h3>Очистить проект?</h3><span class="sp"></span>' +
        '<button class="btn g ic" data-close-modal>✕</button></div><div class="card-b">' +
        '<div class="vitem warn mb"><div class="vi">?</div><div class="vt">' +
        '<b>Будут удалены все записи</b><span class="dim">' + u.esc(counts) +
        ', точки доступа, списки адресов и пары миграции. Настройки подсетей, очередей и политик останутся.</span></div></div>' +
        '<div class="note">Действие можно отменить: Ctrl+Z или кнопка «Вернуть» в уведомлении. ' +
        'Если данные нужны — сначала сохраните проект в файл.</div>' +
        '<div class="row mt"><button class="btn g" id="rsSave">Сначала сохранить</button>' +
        '<button class="btn g" data-close-modal>Отмена</button><span class="sp"></span>' +
        '<button class="btn d" id="rsDo">Очистить</button></div></div>');
      u.$('#rsSave').onclick = function () { GC.store.saveProject(); };
      u.$('#rsDo').onclick = function () { GC.ui.closeModal(); app.reset(); };
    };
  };

  GC.app = app;

  u.$('#scrim').onclick = GC.ui.closeDrawer;
  u.$('#modal').onclick = function (e) { if (e.target.id === 'modal') GC.ui.closeModal(); };
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t.closest) return;
    if (t.closest('[data-close]')) GC.ui.closeDrawer();
    if (t.closest('[data-close-modal]')) GC.ui.closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { GC.ui.closeDrawer(); GC.ui.closeModal(); return; }
    var k = (e.key || '').toLowerCase();
    if (!(e.ctrlKey || e.metaKey)) return;
    if (k === 'z') { e.preventDefault(); GC.store.undo(); }
    else if (k === 's') { e.preventDefault(); GC.store.saveProject(); }
    else if (k === 'k') {
      e.preventDefault();
      var s = u.$('#q') || u.$('#wfQ') || u.$('#vq');
      if (s) s.focus();
    }
  });

  u.$('#fileIn').onchange = function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(reader.result); }
      catch (err) { GC.ui.toast('Не удалось разобрать JSON: ' + err.message, 'bad'); return; }
      if (GC.store.importProject(obj)) GC.data.sync();
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  u.$('#pname').onchange = function (e) {
    GC.store.snap(); GC.P.meta.name = e.target.value; GC.store.mark(); GC.ui.render();
  };
  u.$('#bUndo').onclick = GC.store.undo;
  u.$('#bSave').onclick = GC.store.saveProject;
  u.$('#bOpen').onclick = app.openProject;
  u.$('#bSound').onclick = function () {
    GC.P.ui.sound = !GC.P.ui.sound;
    GC.sound = GC.P.ui.sound;
    GC.ui.applyUI(); GC.store.mark();
    if (GC.sound) GC.store.tick(880, .06);
    GC.ui.toast(GC.sound ? 'Звук включён' : 'Звук выключен');
  };

  window.addEventListener('resize', u.debounce(function () {
    if (GC.P && GC.P.ui.tab === 'overview') GC.topo.start();
  }, 250));
  window.addEventListener('beforeunload', function () { GC.store.flush(); });

  try {
    GC.store.load();
    GC.data.sync();
    GC.ui.render();
    GC.store.paintSaved();
    GC.mm.load();
    setTimeout(function () { if (GC.P.ui.tab === 'overview') GC.topo.start(); }, 140);
  } catch (e) {
    bootError('Ошибка запуска приложения', (e && e.stack) || String(e));
    console.error(e);
  }
})();