(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  var SEL = new Set();
  var drag = null;
  var textDraft = {};

  var SORTS = [
    { k: 'order', n: 'Порядок добавления' },
    { k: 'value', n: 'По адресу' },
    { k: 'label', n: 'По подписи' },
    { k: 'source', n: 'По источнику' }
  ];
  var SEGS = [
    { k: '', n: 'Все сегменты' },
    { k: 'office', n: 'Офис' },
    { k: 'cnc', n: 'Цех' },
    { k: 'guest', n: 'Гости' },
    { k: 'vpnF', n: 'VPN' },
    { k: 'transit', n: 'Транзит' },
    { k: 'home', n: 'Дом' },
    { k: 'mother', n: 'Мать' },
    { k: 'wan', n: 'Внешние' }
  ];

  /* ---------- состояние ---------- */
  function ensure() {
    if (!GC.P.listsUI || typeof GC.P.listsUI !== 'object') GC.P.listsUI = {};
    var s = GC.P.listsUI;
    var def = {
      mode: 'cards', q: '', source: '', seg: '', sort: 'order', dir: 1,
      density: 1, cols: 2, showAuto: true, showNotes: true, onlyErrors: false,
      collapsed: {}, activeView: ''
    };
    Object.keys(def).forEach(function (k) { if (s[k] == null) s[k] = def[k]; });
    if (!s.collapsed || typeof s.collapsed !== 'object') s.collapsed = {};
    if (!Array.isArray(GC.P.listsViews)) GC.P.listsViews = [];
    return s;
  }
  function S() { return ensure(); }

  function valid(v) { return u.isIP(v) || u.isCIDR(v) || u.isRange(v); }
  function key(list, id) { return list + '|' + id; }
  function isBuiltin(n) { return GC.model.BASE_LISTS.some(function (x) { return x.n === n; }); }

  function hexOf(acc) {
    if (/^#[0-9a-f]{3,8}$/i.test(acc)) return acc;
    var m = /var\((--[\w-]+)\)/.exec(String(acc || ''));
    if (m) {
      var v = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
      if (/^#/.test(v)) return v;
    }
    return '#22D3EE';
  }

  function manual(list) { return GC.P.lists[list] || []; }
  function findEntry(list, id) { return manual(list).find(function (e) { return e.id === id; }); }

  function originOf(id) {
    var dev = GC.P.devices.find(function (x) { return x.id === id; });
    if (dev) return { kind: 'device', obj: dev, tab: 'devices' };
    var w = GC.P.wifi.find(function (x) { return x.id === id; });
    if (w) return { kind: 'wifi', obj: w, tab: 'wifi' };
    return null;
  }

  function allEntries() {
    var out = [];
    d.listNames().forEach(function (n) {
      d.effList(n).forEach(function (e) {
        out.push({ list: n, v: e.v, n: e.n, src: e.src, id: e.id });
      });
    });
    return out;
  }

  function matchQ(e, q) {
    if (!q) return true;
    return (e.v + ' ' + (e.n || '') + ' ' + e.list).toLowerCase().indexOf(q) >= 0;
  }

  function passFilters(e, s) {
    if (s.source && e.src !== s.source) return false;
    if (!s.showAuto && e.src === 'auto') return false;
    if (s.seg && d.segOf(e.v) !== s.seg) return false;
    if (s.onlyErrors && valid(e.v)) return false;
    if (!matchQ(e, s.q.toLowerCase())) return false;
    return true;
  }

  function entriesOf(name) {
    var s = S();
    var arr = d.effList(name).filter(function (e) { return passFilters(e, s); });
    if (s.sort === 'value') {
      arr.sort(function (a, b) { return (u.ipn(a.v) - u.ipn(b.v)) * s.dir; });
    } else if (s.sort === 'label') {
      arr.sort(function (a, b) {
        var x = String(a.n || '').toLowerCase(), y = String(b.n || '').toLowerCase();
        return (x > y ? 1 : x < y ? -1 : 0) * s.dir;
      });
    } else if (s.sort === 'source') {
      arr.sort(function (a, b) {
        var x = a.src + String(a.n || ''), y = b.src + String(b.n || '');
        return (x > y ? 1 : x < y ? -1 : 0) * s.dir;
      });
    } else if (s.dir < 0) arr.reverse();
    return arr;
  }

  function visibleLists() {
    var s = S(), q = s.q.toLowerCase();
    return d.listNames().filter(function (n) {
      if (!q) return true;
      if (n.toLowerCase().indexOf(q) >= 0) return true;
      if (String(d.listDef(n).d).toLowerCase().indexOf(q) >= 0) return true;
      return entriesOf(n).length > 0;
    });
  }

  function stats() {
    var all = allEntries();
    return {
      lists: d.listNames().length,
      total: all.length,
      man: all.filter(function (e) { return e.src === 'manual'; }).length,
      auto: all.filter(function (e) { return e.src === 'auto'; }).length,
      bad: all.filter(function (e) { return !valid(e.v); }).length,
      shown: visibleLists().reduce(function (a, n) { return a + entriesOf(n).length; }, 0)
    };
  }

  function nextFreeIp() {
    var used = {};
    allEntries().forEach(function (e) { used[e.v] = 1; });
    GC.P.devices.forEach(function (x) { used[x.ip] = 1; });
    for (var i = 20; i <= 250; i++) {
      var ip = u.swapNet('192.168.0.' + i, GC.P.settings.officeNet);
      if (!used[ip]) return ip;
    }
    return GC.P.settings.officeGw;
  }

  /* ---------- мутации ---------- */
  function focusTarget(t) {
    if (!t) return;
    var row = u.$('[data-list="' + t.list + '"][data-eid="' + t.id + '"]');
    if (!row) return;
    var inp = row.querySelector(t.field === 'n' ? '.lsin.n' : '.lsin.v');
    if (inp) { inp.focus(); if (inp.select) inp.select(); }
  }

  function structural(fn, msg, kind, focus) {
    GC.store.snap();
    fn();
    GC.store.mark();
    var y = window.scrollY;
    GC.ui.renderTabs();
    GC.ui.renderView();
    window.scrollTo(0, y);
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 720);
    focusTarget(focus);
  }

  function soft() {
    var st = stats();
    var box = u.$('#lsStats');
    if (box) box.innerHTML = statHtml(st);
    d.listNames().forEach(function (n) {
      var badge = u.$('[data-count="' + n + '"]');
      if (badge) {
        var shown = entriesOf(n).length, total = d.effList(n).length;
        badge.textContent = shown === total ? String(total) : shown + '/' + total;
      }
    });
    var err = u.$('#lsErr');
    if (err) err.style.display = st.bad ? '' : 'none';
    var eb = u.$('#lsErrTxt');
    if (eb) eb.textContent = st.bad + ' записей с некорректным адресом — исправьте их перед экспортом.';
  }

  function statHtml(st) {
    return '<span>списков <b>' + st.lists + '</b></span>' +
      '<span>записей <b>' + st.total + '</b></span>' +
      '<span>ручных <b>' + st.man + '</b></span>' +
      '<span>авто <b>' + st.auto + '</b></span>' +
      '<span>показано <b>' + st.shown + '</b></span>' +
      (st.bad ? '<span class="err">ошибок <b>' + st.bad + '</b></span>' : '');
  }

  function commit(list, id, field, raw, input) {
    var e = findEntry(list, id);
    if (!e) return;
    var val = String(raw || '').trim();

    if (field === 'n') {
      if (e.n === val) return;
      GC.store.snap();
      e.n = val;
      GC.store.mark();
      flash(list, id);
      soft();
      GC.store.tick(660, 0.035);
      return;
    }

    if (e.v === val) return;
    if (!valid(val)) {
      reject(input, 'Нужен IP, CIDR или диапазон вида 1.2.3.4-1.2.3.9');
      return;
    }
    var dup = manual(list).some(function (x) { return x.id !== id && x.v === val; });
    if (dup) {
      reject(input, 'Такая запись уже есть в списке ' + list);
      return;
    }
    GC.store.snap();
    e.v = val;
    GC.store.mark();
    GC.ui.toast(list + ': адрес изменён на ' + val, 'ok');
    GC.store.tick(760);
    structural(function () {}, null, 'ok', { list: list, id: id, field: 'v' });
  }

  function reject(input, msg) {
    GC.ui.toast(msg, 'bad');
    GC.store.tick(280, 0.06);
    if (!input) return;
    var row = input.closest('.lsrow') || input.closest('tr');
    if (row) {
      row.classList.add('shake');
      setTimeout(function () { row.classList.remove('shake'); }, 340);
    }
    input.classList.add('invalid');
    var e = null;
    var host = input.closest('[data-eid]');
    if (host) e = findEntry(host.getAttribute('data-list'), host.getAttribute('data-eid'));
    input.value = e ? e.v : '';
    setTimeout(function () { input.classList.remove('invalid'); }, 900);
    input.focus();
  }

  function flash(list, id) {
    var row = u.$('[data-list="' + list + '"][data-eid="' + id + '"]');
    if (!row) return;
    row.classList.add('flash');
    setTimeout(function () { row.classList.remove('flash'); }, 920);
  }

  function addEntry(list, value, note) {
    var v = value || nextFreeIp();
    var id = u.uid();
    structural(function () {
      GC.P.lists[list] = GC.P.lists[list] || [];
      GC.P.lists[list].push({ id: id, v: v, n: note || '' });
      S().collapsed[list] = false;
    }, 'Добавлено в ' + list + ': ' + v, 'ok', { list: list, id: id, field: value ? 'n' : 'v' });
    return id;
  }

  function delEntry(list, id) {
    var e = findEntry(list, id);
    if (!e) return;
    var cp = u.clone(e);
    SEL.delete(key(list, id));
    structural(function () {
      GC.P.lists[list] = manual(list).filter(function (x) { return x.id !== id; });
    }, 'Запись удалена', 'warn');
    GC.ui.toast(list + ': удалено ' + cp.v, 'warn', {
      label: 'Вернуть',
      fn: function () {
        structural(function () {
          GC.P.lists[list] = GC.P.lists[list] || [];
          GC.P.lists[list].push(cp);
        }, 'Восстановлено');
      }
    });
  }

  function pinEntry(list, autoEntry) {
    if (manual(list).some(function (x) { return x.v === autoEntry.v; })) return;
    structural(function () {
      GC.P.lists[list] = GC.P.lists[list] || [];
      GC.P.lists[list].push({ id: u.uid(), v: autoEntry.v, n: autoEntry.n || '' });
    }, 'Закреплено вручную: ' + autoEntry.v);
  }

  /* ---------- экспорт ---------- */
  function guardExport(run) {
    var bad = allEntries().filter(function (e) { return !valid(e.v); });
    if (!bad.length) { run(); return; }
    GC.ui.openModal(
      '<div class="card-h"><h3>Некорректные записи</h3><span class="sp"></span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div>' +
      '<div class="card-b"><div class="vitem bad mb"><div class="vi">!</div><div class="vt">' +
      '<b>' + bad.length + ' записей нельзя выгрузить в RouterOS</b>' +
      '<span class="dim mono">' + u.esc(bad.slice(0, 10).map(function (e) { return e.list + ' → ' + e.v; }).join('\n')) +
      '</span></div></div>' +
      '<div class="note">Address-list принимает IP, CIDR или диапазон. Удалите проблемные записи или исправьте их на странице.</div>' +
      '<div class="row mt"><button class="btn g" id="lsGoBad">Показать проблемные</button><span class="sp"></span>' +
      '<button class="btn d" id="lsClean">Удалить и скачать</button></div></div>');
    u.$('#lsGoBad').onclick = function () {
      S().onlyErrors = true;
      GC.store.mark();
      GC.ui.closeModal();
      GC.ui.renderView();
    };
    u.$('#lsClean').onclick = function () {
      structural(function () {
        d.listNames().forEach(function (n) {
          GC.P.lists[n] = manual(n).filter(function (e) { return valid(e.v); });
        });
      }, 'Удалено некорректных: ' + bad.length, 'warn');
      GC.ui.closeModal();
      run();
    };
  }

  /* ---------- разметка: панель ---------- */
  function deckHtml() {
    var s = S(), st = stats();
    var modeBtn = function (k, label, icon) {
      return '<button data-lsmode="' + k + '" class="' + (s.mode === k ? 'on' : '') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">' +
        icon + '</svg>' + label + '</button>';
    };
    var views = GC.P.listsViews.map(function (v) {
      return '<span class="vchip ' + (s.activeView === v.id ? 'on' : '') + '" data-lsview="' + v.id + '">' +
        '<b>' + u.esc(v.name) + '</b><span class="x" data-lsvdel="' + v.id + '">×</span></span>';
    }).join('');

    var bulk = SEL.size ? '<div class="lsbulk"><b class="fs12">Выбрано: ' + SEL.size + '</b>' +
      '<select id="lsMoveTo"><option value="">→ переместить в…</option>' +
      d.listNames().map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</select>' +
      '<select id="lsCopyTo"><option value="">→ скопировать в…</option>' +
      d.listNames().map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm g" id="lsBulkPin">Закрепить авто</button>' +
      '<button class="btn sm g" id="lsBulkCopy">Копировать значения</button>' +
      '<button class="btn sm d" id="lsBulkDel">Удалить</button>' +
      '<span class="sp"></span><button class="btn sm g" id="lsBulkClear">Снять выбор</button></div>' : '';

    return '<div class="lsdeck">' +
      '<div class="lsr">' +
      '<div class="lssearch"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      '<input id="q" placeholder="Поиск по адресам, подписям, спискам…  (Ctrl+K)" value="' + u.esc(s.q) + '"></div>' +
      '<select id="lsSource"><option value="">Все записи</option>' +
      '<option value="manual" ' + (s.source === 'manual' ? 'selected' : '') + '>только ручные</option>' +
      '<option value="auto" ' + (s.source === 'auto' ? 'selected' : '') + '>только авто</option></select>' +
      '<select id="lsSeg">' + SEGS.map(function (x) {
        return '<option value="' + x.k + '" ' + (s.seg === x.k ? 'selected' : '') + '>' + x.n + '</option>';
      }).join('') + '</select>' +
      '<select id="lsSort">' + SORTS.map(function (x) {
        return '<option value="' + x.k + '" ' + (s.sort === x.k ? 'selected' : '') + '>' + x.n + '</option>';
      }).join('') + '</select>' +
      '<button class="btn sm g ic" id="lsDir" title="Направление сортировки">' + (s.dir > 0 ? '↑' : '↓') + '</button>' +
      '<div class="lsmode">' +
      modeBtn('cards', 'Карточки', '<rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="8" height="7" rx="1"/><rect x="13" y="13" width="8" height="7" rx="1"/>') +
      modeBtn('table', 'Таблица', '<path d="M3 6h18M3 12h18M3 18h18M9 6v12"/>') +
      modeBtn('text', 'Текстом', '<path d="M4 6h16M4 10h12M4 14h16M4 18h9"/>') +
      '</div>' +
      '<span class="sp"></span>' +
      '<button class="btn sm p" id="lsAddList">+ Список</button>' +
      '<button class="btn sm g" id="lsPaste">Вставить текстом</button>' +
      '</div>' +

      '<div class="lsr sub">' +
      '<div class="lsslide"><label>Плотность</label><input type="range" id="lsDens" min="0.6" max="2" step="0.1" value="' + s.density + '"><b id="lsDensV">' + s.density + '</b></div>' +
      '<div class="lsslide"><label>Колонок</label><input type="range" id="lsCols" min="1" max="3" step="1" value="' + s.cols + '"><b id="lsColsV">' + s.cols + '</b></div>' +
      '<div class="lstog ' + (s.showAuto ? 'on' : '') + '" data-lstog="showAuto"><i></i>Авто-записи</div>' +
      '<div class="lstog ' + (s.showNotes ? 'on' : '') + '" data-lstog="showNotes"><i></i>Подписи</div>' +
      '<div class="lstog ' + (s.onlyErrors ? 'on' : '') + '" data-lstog="onlyErrors"><i></i>Только ошибки</div>' +
      '<span class="sp"></span>' +
      '<div class="lsstat" id="lsStats">' + statHtml(st) + '</div>' +
      '<button class="btn sm g" id="lsExpand" title="Развернуть все списки">▾</button>' +
      '<button class="btn sm g" id="lsCollapse" title="Свернуть все списки">▸</button>' +
      '<button class="btn sm g" id="lsReset">Сброс фильтров</button>' +
      '<button class="btn sm g" id="lsRsc">lists.rsc</button>' +
      '<button class="btn sm g" id="lsCsv">lists.csv</button>' +
      '</div>' +

      '<div class="lsr sub"><span class="fs11 mut mono">виды:</span>' +
      '<div class="lsviews"><span class="vchip ' + (!s.activeView ? 'on' : '') + '" data-lsview="">Все</span>' +
      views + '<span class="vchip" id="lsViewSave">+ сохранить вид</span></div>' +
      '<span class="sp"></span>' +
      '<span class="note">Правьте адрес и подпись прямо в строке. Enter — сохранить и перейти ниже, Esc — отменить.</span>' +
      '</div>' + bulk + '</div>';
  }

  /* ---------- разметка: строки ---------- */
  function rowHtml(list, e) {
    var s = S();
    var isMan = e.src === 'manual';
    var k = key(list, e.id);
    var bad = !valid(e.v);
    var cls = 'lsrow' + (SEL.has(k) ? ' sel' : '') + (isMan ? '' : ' auto') + (bad ? ' bad' : '');
    var handle = isMan && s.sort === 'order'
      ? '<span class="lshandle" title="Перетащить">⣿</span>'
      : '<span class="lshandle off">·</span>';
    var valInput = '<input class="lsin v' + (bad ? ' invalid' : '') + '" data-f="v" value="' + u.esc(e.v) + '"' +
      (isMan ? '' : ' disabled') + ' spellcheck="false" title="' + (isMan ? 'Адрес, CIDR или диапазон' : 'Авто-запись из карточки устройства') + '">';
    var noteInput = s.showNotes
      ? '<input class="lsin n" data-f="n" value="' + u.esc(e.n || '') + '"' + (isMan ? '' : ' disabled') +
        ' placeholder="подпись">'
      : '';
    var badge = isMan
      ? (bad ? '<span class="bdg bad">ошибка</span>' : '')
      : '<span class="bdg mut">авто</span>';
    var acts = '<div class="lsacts">' +
      (isMan
        ? '<button class="lsicon" data-act="dup" title="Дублировать"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5h10"/></svg></button>' +
          '<button class="lsicon d" data-act="del" title="Удалить">×</button>'
        : '<button class="lsicon pin" data-act="pin" title="Закрепить как ручную запись"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 17v5M9 3h6l-1 6 3 3H7l3-3z"/></svg></button>') +
      '<button class="lsicon" data-act="open" title="Карточка записи">→</button></div>';

    return '<div class="' + cls + '" data-list="' + list + '" data-eid="' + e.id + '" data-src="' + e.src + '"' +
      (isMan && s.sort === 'order' ? ' draggable="true"' : '') + '>' +
      handle +
      '<input type="checkbox" data-lssel="' + k + '" ' + (SEL.has(k) ? 'checked' : '') + '>' +
      valInput + noteInput + badge + acts + '</div>';
  }

  function cardHtml(name) {
    var s = S(), def = d.listDef(name);
    var entries = entriesOf(name);
    var total = d.effList(name).length;
    var manCount = manual(name).length;
    var autoCount = total - manCount;
    var collapsed = !!s.collapsed[name];
    var hex = hexOf(def.acc);

    var rows = collapsed ? '' : (entries.length
      ? entries.map(function (e) { return rowHtml(name, e); }).join('')
      : '<div class="lsempty">Ничего не найдено. Снимите фильтры или добавьте запись.</div>');

    var note = '';
    if (!collapsed && autoCount && s.showAuto) {
      note = '<div class="lsnote">Авто-записей: ' + autoCount + '. Они приходят из карточек устройств и Wi-Fi. ' +
        'Кнопка «закрепить» делает запись ручной — тогда её можно править здесь.</div>';
    }

    var foot = collapsed ? '' : '<div class="lscard-f">' +
      '<input class="lsqv" placeholder="IP / CIDR / диапазон" data-lsqv="' + name + '">' +
      '<input class="lsqn" placeholder="подпись" data-lsqn="' + name + '">' +
      '<button class="btn sm" data-lsquick="' + name + '">+</button></div>';

    return '<div class="lscard" data-lscard="' + name + '" style="--acc:' + u.esc(def.acc) + '">' +
      '<div class="lscard-h">' +
      '<input type="color" class="lsswatch" data-lsacc="' + name + '" value="' + hex + '" title="Цвет списка">' +
      '<b>' + u.esc(name) + '</b>' +
      '<span class="bdg mut" data-count="' + name + '">' + (entries.length === total ? total : entries.length + '/' + total) + '</span>' +
      '<span class="sp"></span>' +
      '<button class="lsicon" data-lscollapse="' + name + '" title="Свернуть / развернуть">' + (collapsed ? '▸' : '▾') + '</button>' +
      '<button class="lsicon" data-lscopy="' + name + '" title="Скопировать список"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5h10"/></svg></button>' +
      '<button class="lsicon" data-lsset="' + name + '" title="Настройки списка"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg></button>' +
      (isBuiltin(name) ? '' : '<button class="lsicon d" data-lsdel="' + name + '" title="Удалить список">×</button>') +
      '</div>' +
      '<div class="lscard-d">' + u.esc(def.d) + '</div>' +
      (collapsed ? '' : '<div class="lsrows">' + rows + '</div>' + note + foot) +
      '</div>';
  }

  function tableHtml() {
    var s = S();
    var rows = [];
    visibleLists().forEach(function (n) {
      entriesOf(n).forEach(function (e) { rows.push({ list: n, e: e }); });
    });
    if (s.sort === 'value') rows.sort(function (a, b) { return (u.ipn(a.e.v) - u.ipn(b.e.v)) * s.dir; });
    else if (s.sort === 'label') rows.sort(function (a, b) {
      var x = String(a.e.n || '').toLowerCase(), y = String(b.e.n || '').toLowerCase();
      return (x > y ? 1 : x < y ? -1 : 0) * s.dir;
    });
    else if (s.sort === 'source') rows.sort(function (a, b) {
      return (a.e.src > b.e.src ? 1 : a.e.src < b.e.src ? -1 : 0) * s.dir;
    });

    var head = '<tr>' +
      '<th style="width:32px"><input type="checkbox" id="lsSelAll"></th>' +
      '<th data-lsort="list">Список</th>' +
      '<th data-lsort="value">Адрес' + (s.sort === 'value' ? (s.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>' +
      '<th data-lsort="label">Подпись' + (s.sort === 'label' ? (s.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>' +
      '<th data-lsort="source">Источник' + (s.sort === 'source' ? (s.dir > 0 ? ' ▲' : ' ▼') : '') + '</th>' +
      '<th style="width:96px"></th></tr>';

    var body = rows.map(function (r) {
      var e = r.e, isMan = e.src === 'manual', k = key(r.list, e.id), bad = !valid(e.v);
      return '<tr data-list="' + r.list + '" data-eid="' + e.id + '" data-src="' + e.src + '" class="' +
        (SEL.has(k) ? 'sel ' : '') + (bad ? 'bad' : '') + '">' +
        '<td><input type="checkbox" data-lssel="' + k + '" ' + (SEL.has(k) ? 'checked' : '') + '></td>' +
        '<td class="lslist" style="--acc:' + u.esc(d.listDef(r.list).acc) + '">' + u.esc(r.list) + '</td>' +
        '<td><input class="lsin v' + (bad ? ' invalid' : '') + '" data-f="v" value="' + u.esc(e.v) + '"' +
        (isMan ? '' : ' disabled') + ' spellcheck="false"></td>' +
        '<td><input class="lsin n" data-f="n" value="' + u.esc(e.n || '') + '"' + (isMan ? '' : ' disabled') + ' placeholder="подпись"></td>' +
        '<td>' + (isMan ? '<span class="bdg blue">ручная</span>' : '<span class="bdg mut">авто</span>') + '</td>' +
        '<td><div class="lsacts">' +
        (isMan
          ? '<button class="lsicon" data-act="dup" title="Дублировать">⧉</button><button class="lsicon d" data-act="del" title="Удалить">×</button>'
          : '<button class="lsicon pin" data-act="pin" title="Закрепить">⚲</button>') +
        '<button class="lsicon" data-act="open" title="Карточка">→</button></div></td></tr>';
    }).join('') || '<tr><td colspan="6"><div class="empty">Ничего не найдено</div></td></tr>';

    return '<div class="card lstable"><div class="card-h"><h3>Все записи</h3>' +
      '<span class="sub">' + rows.length + ' строк · правка прямо в таблице</span>' +
      '<span class="note">Перетаскивание порядка доступно в режиме «Карточки» при сортировке «Порядок добавления».</span></div>' +
      '<div class="tw"><table><thead>' + head + '</thead><tbody id="lsTbody">' + body + '</tbody></table></div>' +
      '<div class="scrollhint">Enter — сохранить, Esc — отменить · двойной клик по строке — карточка записи</div></div>';
  }

  function textHtml() {
    var cards = visibleLists().map(function (n) {
      var def = d.listDef(n);
      var lines = manual(n).map(function (e) { return e.v + (e.n ? ' ; ' + e.n : ''); }).join('\n');
      if (textDraft[n] != null) lines = textDraft[n];
      var autoCount = d.effList(n).length - manual(n).length;
      return '<div class="lstcard" data-lstcard="' + n + '" style="--acc:' + u.esc(def.acc) + '">' +
        '<div class="lscard-h"><b>' + u.esc(n) + '</b><span class="bdg mut">' + manual(n).length + '</span>' +
        '<span class="sp"></span><span class="lsok" data-lststat="' + n + '">готово к правке</span></div>' +
        '<div class="lscard-d">' + u.esc(def.d) + '</div>' +
        '<textarea data-lstext="' + n + '" spellcheck="false" placeholder="192.168.11.60 ; инженерный ПК">' + u.esc(lines) + '</textarea>' +
        '<div class="lstcard-f"><button class="btn sm p" data-lsapply="' + n + '">Применить</button>' +
        '<button class="btn sm g" data-lsrevert="' + n + '">Отменить</button>' +
        '<span class="sp"></span>' +
        '<span class="note">Одна строка — одна запись: адрес ; подпись' +
        (autoCount ? ' · авто-записей вне текста: ' + autoCount : '') + '</span></div></div>';
    }).join('');
    return '<div class="lstext">' + cards + '</div>';
  }

  function howHtml() {
    return '<div class="card mt"><div class="card-h"><h3>Как устроены списки</h3>' +
      '<span class="sub">одна точка изменения политики</span></div>' +
      '<div class="card-b"><div class="lshow">' +
      '<div class="it"><b>Ручные записи</b><p>Живут в проекте и правятся прямо здесь: адрес, подпись, порядок, ' +
      'перенос между списками. Именно они выгружаются в <code>lists.rsc</code>.</p></div>' +
      '<div class="it"><b>Авто-записи</b><p>Приходят из карточек устройств и Wi-Fi: группа шейпера, флаг «Интернет», ' +
      'телефоны. Меняются там. Кнопка «закрепить» превращает авто-запись в ручную копию.</p></div>' +
      '<div class="it"><b>Порядок правил</b><p>Списки стоят до общих запретов, поэтому добавление строки открывает доступ, ' +
      'а удаление — закрывает. Сами правила firewall редактировать не нужно.</p></div>' +
      '<div class="it"><b>Пустой список</b><p>Безопасное состояние: правило никого не пропускает. ' +
      'Так цех остаётся изолированным, пока вы явно не внесёте инженерные ПК и SCADA.</p></div>' +
      '</div></div></div>';
  }

  function render() {
    ensure();
    var s = S(), st = stats();
    var err = '<div class="lserr" id="lsErr" style="' + (st.bad ? '' : 'display:none') + '">' +
      '<div class="vi">!</div><div style="flex:1"><b>Есть некорректные адреса</b>' +
      '<span class="mono" id="lsErrTxt">' + st.bad + ' записей с некорректным адресом — исправьте их перед экспортом.</span></div>' +
      '<button class="btn sm d" id="lsShowBad">Показать</button></div>';

    var body = s.mode === 'table' ? tableHtml()
      : s.mode === 'text' ? textHtml()
      : '<div class="lsgrid" style="--lsc:' + s.cols + '">' +
        visibleLists().map(cardHtml).join('') + '</div>';

    return '<div class="sect-h"><h2>Списки адресов <em>' + st.lists + ' списков · ' + st.total + ' записей</em></h2>' +
      '<p>Единственное место, где меняется политика. Адрес и подпись правятся прямо в строке, ' +
      'порядок — перетаскиванием, массово — через выделение. Режим «Текстом» принимает список построчно.</p></div>' +
      deckHtml() + err + body + howHtml();
  }

  /* ---------- привязка ---------- */
  function bind() {
    ensure();
    var s = S();
    document.documentElement.style.setProperty('--lsd', s.density);

    bindDeck();
    bindRows();
    if (s.mode === 'text') bindText();
    if (s.mode === 'table') bindTableHead();
  }

  function bindDeck() {
    var s = S();

    var q = u.$('#q');
    if (q) q.oninput = u.debounce(function () {
      s.q = q.value;
      s.activeView = '';
      GC.store.mark();
      var y = window.scrollY;
      GC.ui.renderView();
      window.scrollTo(0, y);
      var n = u.$('#q');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    }, 180);

    [['lsSource', 'source'], ['lsSeg', 'seg'], ['lsSort', 'sort']].forEach(function (p) {
      var el = u.$('#' + p[0]);
      if (el) el.onchange = function () {
        s[p[1]] = el.value;
        s.activeView = '';
        GC.store.mark();
        GC.ui.renderView();
      };
    });
    var dir = u.$('#lsDir');
    if (dir) dir.onclick = function () {
      s.dir *= -1; GC.store.mark(); GC.ui.renderView();
    };

    u.$$('[data-lsmode]').forEach(function (b) {
      b.onclick = function () {
        s.mode = b.getAttribute('data-lsmode');
        textDraft = {};
        GC.store.mark();
        GC.ui.renderView();
        GC.store.tick(700);
      };
    });

    var dens = u.$('#lsDens');
    if (dens) dens.oninput = function () {
      s.density = parseFloat(dens.value);
      document.documentElement.style.setProperty('--lsd', s.density);
      var v = u.$('#lsDensV'); if (v) v.textContent = s.density;
      GC.store.mark();
    };
    var cols = u.$('#lsCols');
    if (cols) cols.oninput = function () {
      s.cols = parseInt(cols.value, 10);
      var g = u.$('.lsgrid'); if (g) g.style.setProperty('--lsc', s.cols);
      var v = u.$('#lsColsV'); if (v) v.textContent = s.cols;
      GC.store.mark();
    };

    u.$$('[data-lstog]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-lstog');
        s[k] = !s[k];
        el.classList.toggle('on', s[k]);
        GC.store.mark();
        GC.ui.renderView();
        GC.store.tick(s[k] ? 740 : 420);
      };
    });

    var exp = u.$('#lsExpand'), col = u.$('#lsCollapse');
    if (exp) exp.onclick = function () {
      d.listNames().forEach(function (n) { s.collapsed[n] = false; });
      GC.store.mark(); GC.ui.renderView();
    };
    if (col) col.onclick = function () {
      d.listNames().forEach(function (n) { s.collapsed[n] = true; });
      GC.store.mark(); GC.ui.renderView();
    };

    var reset = u.$('#lsReset');
    if (reset) reset.onclick = function () {
      s.q = ''; s.source = ''; s.seg = ''; s.onlyErrors = false; s.showAuto = true;
      s.sort = 'order'; s.dir = 1; s.activeView = '';
      GC.store.mark(); GC.ui.renderView();
      GC.ui.toast('Фильтры сброшены');
    };

    var showBad = u.$('#lsShowBad');
    if (showBad) showBad.onclick = function () {
      s.onlyErrors = true; GC.store.mark(); GC.ui.renderView();
    };

    var addList = u.$('#lsAddList');
    if (addList) addList.onclick = newListModal;
    var paste = u.$('#lsPaste');
    if (paste) paste.onclick = function () { GC.ui.pasteModal('lists'); };

    var rsc = u.$('#lsRsc');
    if (rsc) rsc.onclick = function () {
      guardExport(function () {
        u.dlText('lists.rsc', GC.gen.listsRSC());
        GC.ui.toast('lists.rsc сохранён', 'ok');
      });
    };
    var csv = u.$('#lsCsv');
    if (csv) csv.onclick = function () {
      u.dlText('lists.csv', GC.gen.listsCSV());
      GC.ui.toast('lists.csv сохранён', 'ok');
    };

    var vs = u.$('#lsViewSave');
    if (vs) vs.onclick = saveViewModal;
    u.$$('[data-lsview]').forEach(function (el) {
      el.onclick = function (ev) {
        var del = ev.target.getAttribute && ev.target.getAttribute('data-lsvdel');
        if (del) {
          structural(function () {
            GC.P.listsViews = GC.P.listsViews.filter(function (x) { return x.id !== del; });
          }, 'Вид удалён');
          return;
        }
        var id = el.getAttribute('data-lsview');
        if (!id) {
          s.q = ''; s.source = ''; s.seg = ''; s.onlyErrors = false; s.activeView = '';
          GC.store.mark(); GC.ui.renderView(); return;
        }
        var v = GC.P.listsViews.find(function (x) { return x.id === id; });
        if (!v) return;
        s.q = v.q; s.source = v.source; s.seg = v.seg; s.sort = v.sort;
        s.dir = v.dir; s.mode = v.mode; s.onlyErrors = v.onlyErrors; s.activeView = id;
        GC.store.mark(); GC.ui.renderView();
        GC.ui.toast('Вид: ' + v.name);
      };
    });

    bindBulk();
    bindCardHeads();
  }

  function bindCardHeads() {
    u.$$('[data-lsacc]').forEach(function (inp) {
      inp.oninput = function () {
        var n = inp.getAttribute('data-lsacc');
        var def = d.listDef(n);
        def.acc = inp.value;
        var card = inp.closest('.lscard');
        if (card) card.style.setProperty('--acc', inp.value);
        GC.store.mark();
      };
      inp.onchange = function () { GC.ui.toast('Цвет списка обновлён'); GC.store.tick(680); };
    });
    u.$$('[data-lscollapse]').forEach(function (b) {
      b.onclick = function () {
        var n = b.getAttribute('data-lscollapse');
        S().collapsed[n] = !S().collapsed[n];
        GC.store.mark(); GC.ui.renderView();
      };
    });
    u.$$('[data-lscopy]').forEach(function (b) {
      b.onclick = function () {
        var n = b.getAttribute('data-lscopy');
        u.copy(d.effList(n).map(function (e) { return e.v + ' ; ' + (e.n || ''); }).join('\n'));
      };
    });
    u.$$('[data-lsset]').forEach(function (b) {
      b.onclick = function () { listDrawer(b.getAttribute('data-lsset')); };
    });
    u.$$('[data-lsdel]').forEach(function (b) {
      b.onclick = function () { removeList(b.getAttribute('data-lsdel')); };
    });
    u.$$('[data-lsquick]').forEach(function (b) {
      b.onclick = function () { quickAdd(b.getAttribute('data-lsquick')); };
    });
    u.$$('[data-lsqv]').forEach(function (inp) {
      inp.onkeydown = function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); quickAdd(inp.getAttribute('data-lsqv')); }
      };
    });
    u.$$('[data-lsqn]').forEach(function (inp) {
      inp.onkeydown = function (ev) {
        if (ev.key === 'Enter') { ev.preventDefault(); quickAdd(inp.getAttribute('data-lsqn')); }
      };
    });
  }

  function quickAdd(name) {
    var vi = u.$('[data-lsqv="' + name + '"]');
    var ni = u.$('[data-lsqn="' + name + '"]');
    var v = vi ? vi.value.trim() : '';
    var note = ni ? ni.value.trim() : '';
    if (v && !valid(v)) {
      GC.ui.toast('Нужен IP, CIDR или диапазон', 'bad');
      if (vi) { vi.classList.add('invalid'); setTimeout(function () { vi.classList.remove('invalid'); }, 900); vi.focus(); }
      return;
    }
    if (v && d.effList(name).some(function (e) { return e.v === v; })) {
      GC.ui.toast('Такая запись уже есть в ' + name, 'warn');
      if (vi) vi.focus();
      return;
    }
    addEntry(name, v || '', note);
  }

  function bindRows() {
    u.$$('[data-lssel]').forEach(function (c) {
      c.onclick = function (ev) {
        ev.stopPropagation();
        var k = c.getAttribute('data-lssel');
        if (c.checked) SEL.add(k); else SEL.delete(k);
        var row = c.closest('[data-eid]');
        if (row) row.classList.toggle('sel', c.checked);
        refreshBulk();
      };
    });
    var all = u.$('#lsSelAll');
    if (all) all.onclick = function (ev) {
      ev.stopPropagation();
      u.$$('#lsTbody tr[data-eid]').forEach(function (tr) {
        var k = key(tr.getAttribute('data-list'), tr.getAttribute('data-eid'));
        if (all.checked) SEL.add(k); else SEL.delete(k);
      });
      GC.ui.renderView();
    };

    u.$$('.lsin').forEach(function (inp) {
      var host = inp.closest('[data-eid]');
      if (!host || inp.disabled) return;
      var list = host.getAttribute('data-list'), id = host.getAttribute('data-eid');
      var field = inp.getAttribute('data-f');

      inp.oninput = function () {
        if (field !== 'v') return;
        var ok = valid(inp.value.trim());
        inp.classList.toggle('invalid', !ok && inp.value.trim().length > 0);
      };
      inp.onchange = function () { commit(list, id, field, inp.value, inp); };
      inp.onkeydown = function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          commit(list, id, field, inp.value, inp);
          if (field === 'v') {
            var next = nextRowInput(host, '.lsin.n');
            if (next) { next.focus(); next.select(); }
          } else {
            var nv = nextRowInput(host, '.lsin.v');
            if (nv) { nv.focus(); nv.select(); }
          }
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          var e = findEntry(list, id);
          if (e) inp.value = field === 'v' ? e.v : (e.n || '');
          inp.classList.remove('invalid');
          inp.blur();
        }
      };
    });

    u.$$('[data-act]').forEach(function (b) {
      b.onclick = function (ev) {
        ev.stopPropagation();
        var host = b.closest('[data-eid]');
        if (!host) return;
        var list = host.getAttribute('data-list'), id = host.getAttribute('data-eid');
        var act = b.getAttribute('data-act');
        if (act === 'del') delEntry(list, id);
        else if (act === 'dup') duplicate(list, id);
        else if (act === 'open') entryDrawer(list, id);
        else if (act === 'pin') {
          var e = d.effList(list).find(function (x) { return x.id === id; });
          if (e) pinEntry(list, e);
        }
      };
    });

    u.$$('[data-eid]').forEach(function (row) {
      row.ondblclick = function (ev) {
        if (ev.target.closest('input,button')) return;
        entryDrawer(row.getAttribute('data-list'), row.getAttribute('data-eid'));
      };
      if (!row.getAttribute('draggable')) return;
      row.addEventListener('dragstart', function (ev) {
        drag = { list: row.getAttribute('data-list'), id: row.getAttribute('data-eid') };
        row.classList.add('drag');
        ev.dataTransfer.effectAllowed = 'move';
        try { ev.dataTransfer.setData('text/plain', drag.id); } catch (err) {}
      });
      row.addEventListener('dragend', function () {
        row.classList.remove('drag');
        u.$$('.lsrow.over').forEach(function (x) { x.classList.remove('over'); });
        drag = null;
      });
      row.addEventListener('dragover', function (ev) {
        if (!drag || drag.list !== row.getAttribute('data-list')) return;
        ev.preventDefault();
        if (drag.id !== row.getAttribute('data-eid')) row.classList.add('over');
      });
      row.addEventListener('dragleave', function () { row.classList.remove('over'); });
      row.addEventListener('drop', function (ev) {
        ev.preventDefault();
        row.classList.remove('over');
        if (!drag) return;
        var list = row.getAttribute('data-list'), to = row.getAttribute('data-eid');
        if (drag.list !== list || drag.id === to) return;
        var from = drag.id;
        structural(function () {
          var arr = GC.P.lists[list];
          var i = arr.findIndex(function (x) { return x.id === from; });
          var j = arr.findIndex(function (x) { return x.id === to; });
          if (i < 0 || j < 0) return;
          var m = arr.splice(i, 1)[0];
          arr.splice(j, 0, m);
        }, 'Порядок изменён в ' + list);
      });
    });
  }

  function nextRowInput(host, selector) {
    var sib = host.nextElementSibling;
    while (sib) {
      if (sib.matches && sib.matches('[data-eid]')) {
        var i = sib.querySelector(selector);
        if (i && !i.disabled) return i;
      }
      sib = sib.nextElementSibling;
    }
    return null;
  }

  function bindTableHead() {
    u.$$('[data-lsort]').forEach(function (h) {
      h.onclick = function () {
        var k = h.getAttribute('data-lsort');
        var s = S();
        if (k === 'list') { s.sort = 'order'; s.dir = 1; }
        else if (s.sort === k) s.dir *= -1;
        else { s.sort = k; s.dir = 1; }
        GC.store.mark();
        GC.ui.renderView();
      };
    });
  }

  function bindText() {
    u.$$('[data-lstext]').forEach(function (ta) {
      var name = ta.getAttribute('data-lstext');
      ta.oninput = function () {
        textDraft[name] = ta.value;
        var lines = ta.value.split(/\r?\n/).map(function (x) { return x.trim(); })
          .filter(function (x) { return x && x.charAt(0) !== '#'; });
        var bad = 0;
        lines.forEach(function (l) {
          var v = l.split(/[;\t]/)[0].trim();
          if (!valid(v)) bad++;
        });
        var stat = u.$('[data-lststat="' + name + '"]');
        if (stat) {
          stat.className = bad ? 'lsdirty' : 'lsok';
          stat.textContent = lines.length + ' строк' + (bad ? ' · ошибок: ' + bad : ' · всё корректно');
        }
      };
    });
    u.$$('[data-lsapply]').forEach(function (b) {
      b.onclick = function () { applyText(b.getAttribute('data-lsapply')); };
    });
    u.$$('[data-lsrevert]').forEach(function (b) {
      b.onclick = function () {
        var n = b.getAttribute('data-lsrevert');
        delete textDraft[n];
        GC.ui.renderView();
        GC.ui.toast('Черновик отменён: ' + n);
      };
    });
  }

  function applyText(name) {
    var ta = u.$('[data-lstext="' + name + '"]');
    if (!ta) return;
    var lines = ta.value.split(/\r?\n/).map(function (x) { return x.trim(); })
      .filter(function (x) { return x && x.charAt(0) !== '#'; });
    var ok = [], bad = [], seen = {};
    lines.forEach(function (l, i) {
      var p = l.split(/[;\t]/).map(function (x) { return x.trim(); });
      if (!valid(p[0])) { bad.push((i + 1) + ': ' + p[0]); return; }
      if (seen[p[0]]) { bad.push((i + 1) + ': дубль ' + p[0]); return; }
      seen[p[0]] = 1;
      ok.push({ id: u.uid(), v: p[0], n: p[1] || '' });
    });
    delete textDraft[name];
    structural(function () { GC.P.lists[name] = ok; },
      name + ': применено ' + ok.length + (bad.length ? ', пропущено ' + bad.length : ''),
      bad.length ? 'warn' : 'ok');
    if (bad.length) GC.ui.toast('Пропущено: ' + bad.slice(0, 5).join('; '), 'warn');
  }

  /* ---------- массовые операции ---------- */
  function refreshBulk() {
    var deck = u.$('.lsdeck');
    if (!deck) return;
    var old = u.$('.lsbulk');
    if (old) old.remove();
    if (!SEL.size) return;
    var html = deckHtml();
    var tmp = document.createElement('div');
    tmp.innerHTML = html;
    var bar = tmp.querySelector('.lsbulk');
    if (bar) { deck.appendChild(bar); bindBulk(); }
  }

  function selected() {
    var out = [];
    SEL.forEach(function (k) {
      var p = k.split('|'), list = p[0], id = p[1];
      var e = d.effList(list).find(function (x) { return x.id === id; });
      if (e) out.push({ list: list, id: id, v: e.v, n: e.n, src: e.src });
    });
    return out;
  }

  function bindBulk() {
    var move = u.$('#lsMoveTo'), copy = u.$('#lsCopyTo');
    if (move) move.onchange = function () {
      var target = move.value;
      if (!target) return;
      var items = selected().filter(function (x) { return x.src === 'manual' && x.list !== target; });
      if (!items.length) { GC.ui.toast('Нечего переносить', 'warn'); move.value = ''; return; }
      var snapshot = items.map(function (x) { return { list: x.list, e: u.clone(findEntry(x.list, x.id)) }; });
      structural(function () {
        items.forEach(function (x) {
          GC.P.lists[x.list] = manual(x.list).filter(function (e) { return e.id !== x.id; });
          GC.P.lists[target] = GC.P.lists[target] || [];
          if (!GC.P.lists[target].some(function (e) { return e.v === x.v; })) {
            GC.P.lists[target].push({ id: u.uid(), v: x.v, n: x.n });
          }
        });
        SEL.clear();
      }, 'Перенесено в ' + target + ': ' + items.length);
      GC.ui.toast('Перенос выполнен', 'ok', {
        label: 'Вернуть',
        fn: function () {
          structural(function () {
            snapshot.forEach(function (x) {
              GC.P.lists[x.list] = GC.P.lists[x.list] || [];
              if (x.e) GC.P.lists[x.list].push(x.e);
            });
          }, 'Перенос отменён');
        }
      });
    };
    if (copy) copy.onchange = function () {
      var target = copy.value;
      if (!target) return;
      var items = selected().filter(function (x) { return x.list !== target; });
      if (!items.length) { GC.ui.toast('Нечего копировать', 'warn'); copy.value = ''; return; }
      var added = [];
      structural(function () {
        GC.P.lists[target] = GC.P.lists[target] || [];
        items.forEach(function (x) {
          if (!GC.P.lists[target].some(function (e) { return e.v === x.v; })) {
            var e = { id: u.uid(), v: x.v, n: x.n };
            GC.P.lists[target].push(e);
            added.push(e.id);
          }
        });
        SEL.clear();
      }, 'Скопировано в ' + target + ': ' + added.length);
      GC.ui.toast('Копирование выполнено', 'ok', {
        label: 'Вернуть',
        fn: function () {
          structural(function () {
            GC.P.lists[target] = manual(target).filter(function (e) { return added.indexOf(e.id) < 0; });
          }, 'Копирование отменено');
        }
      });
    };
    var pin = u.$('#lsBulkPin');
    if (pin) pin.onclick = function () {
      var items = selected().filter(function (x) { return x.src === 'auto'; });
      if (!items.length) { GC.ui.toast('Авто-записи не выбраны', 'warn'); return; }
      structural(function () {
        items.forEach(function (x) {
          GC.P.lists[x.list] = GC.P.lists[x.list] || [];
          if (!GC.P.lists[x.list].some(function (e) { return e.v === x.v; })) {
            GC.P.lists[x.list].push({ id: u.uid(), v: x.v, n: x.n });
          }
        });
        SEL.clear();
      }, 'Закреплено вручную: ' + items.length);
    };
    var cp = u.$('#lsBulkCopy');
    if (cp) cp.onclick = function () {
      u.copy(selected().map(function (x) { return x.v + ' ; ' + (x.n || ''); }).join('\n'));
    };
    var del = u.$('#lsBulkDel');
    if (del) del.onclick = function () {
      var items = selected().filter(function (x) { return x.src === 'manual'; });
      if (!items.length) { GC.ui.toast('Авто-записи удаляются в карточке устройства', 'warn'); return; }
      var backup = items.map(function (x) { return { list: x.list, e: u.clone(findEntry(x.list, x.id)) }; });
      structural(function () {
        items.forEach(function (x) {
          GC.P.lists[x.list] = manual(x.list).filter(function (e) { return e.id !== x.id; });
        });
        SEL.clear();
      }, 'Удалено записей: ' + items.length, 'warn');
      GC.ui.toast('Массовое удаление', 'warn', {
        label: 'Вернуть',
        fn: function () {
          structural(function () {
            backup.forEach(function (x) {
              GC.P.lists[x.list] = GC.P.lists[x.list] || [];
              if (x.e) GC.P.lists[x.list].push(x.e);
            });
          }, 'Восстановлено: ' + backup.length);
        }
      });
    };
    var clear = u.$('#lsBulkClear');
    if (clear) clear.onclick = function () { SEL.clear(); GC.ui.renderView(); };
  }

  /* ---------- операции над записями ---------- */
  function duplicate(list, id) {
    var e = findEntry(list, id);
    if (!e) return;
    var nid = u.uid();
    var used = {};
    d.effList(list).forEach(function (x) { used[x.v] = 1; });
    var base = u.isIP(e.v) ? e.v : nextFreeIp();
    var last = parseInt(u.lastOct(base), 10) || 20;
    var cand = base;
    for (var i = last + 1; i <= 254; i++) {
      var t = u.swapNet('192.168.0.' + i, base);
      if (!used[t]) { cand = t; break; }
    }
    structural(function () {
      var arr = GC.P.lists[list];
      var idx = arr.findIndex(function (x) { return x.id === id; });
      arr.splice(idx + 1, 0, { id: nid, v: cand, n: (e.n || '') + ' (копия)' });
    }, 'Дублировано: ' + cand, 'ok', { list: list, id: nid, field: 'v' });
  }

  function removeList(name) {
    if (isBuiltin(name)) { GC.ui.toast('Служебный список удалить нельзя', 'warn'); return; }
    var entries = u.clone(GC.P.lists[name] || []);
    var def = u.clone(d.listDef(name));
    structural(function () {
      delete GC.P.lists[name];
      GC.P.listDefs = GC.P.listDefs.filter(function (x) { return x.n !== name; });
      SEL.forEach(function (k) { if (k.split('|')[0] === name) SEL.delete(k); });
    }, 'Список удалён: ' + name, 'warn');
    GC.ui.toast('Удалён ' + name + ' (' + entries.length + ' записей)', 'warn', {
      label: 'Вернуть',
      fn: function () {
        structural(function () {
          GC.P.lists[name] = entries;
          GC.P.listDefs.push(def);
        }, 'Список восстановлен');
      }
    });
  }

  function newListModal() {
    GC.ui.openModal(
      '<div class="card-h"><h3>Новый список</h3><span class="sp"></span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div>' +
      '<div class="card-b"><div class="fgrid">' +
      '<div class="f"><label>Имя (латиница, без пробелов)</label><input id="nlName" placeholder="CAMERAS"></div>' +
      '<div class="f"><label>Цвет</label><input type="color" id="nlColor" value="#8B5CF6" style="height:34px"></div>' +
      '<div class="f wide"><label>Назначение — попадёт в комментарий конфига и в описание</label>' +
      '<textarea id="nlDesc" rows="2" placeholder="Камеры видеонаблюдения. Интернет запрещён."></textarea></div>' +
      '<div class="f wide"><label>Первые записи (по строкам: адрес ; подпись)</label>' +
      '<textarea id="nlBody" rows="5" placeholder="192.168.11.201 ; камера вход\n192.168.11.202 ; камера цех"></textarea></div>' +
      '</div>' +
      '<div class="note mt">Пользовательский список выгружается в address-list. Чтобы он влиял на политику, ' +
      'добавьте правило, ссылающееся на него, или используйте служебные списки.</div>' +
      '<div class="row mt"><span class="sp"></span><button class="btn p" id="nlOk">Создать</button></div></div>');
    u.$('#nlOk').onclick = function () {
      var n = u.$('#nlName').value.trim().replace(/[^\w]/g, '_');
      if (!n) { GC.ui.toast('Введите имя', 'bad'); return; }
      if (d.listNames().indexOf(n) >= 0) { GC.ui.toast('Такой список уже есть', 'warn'); return; }
      var desc = u.$('#nlDesc').value.trim() || 'Пользовательский список.';
      var color = u.$('#nlColor').value;
      var lines = u.$('#nlBody').value.split(/\r?\n/).map(function (x) { return x.trim(); })
        .filter(function (x) { return x && x.charAt(0) !== '#'; });
      var rows = [], bad = 0;
      lines.forEach(function (l) {
        var p = l.split(/[;\t]/).map(function (x) { return x.trim(); });
        if (!valid(p[0])) { bad++; return; }
        if (rows.some(function (r) { return r.v === p[0]; })) return;
        rows.push({ id: u.uid(), v: p[0], n: p[1] || '' });
      });
      structural(function () {
        GC.P.lists[n] = rows;
        GC.P.listDefs.push({ n: n, acc: color, d: desc });
      }, 'Список создан: ' + n + ' (' + rows.length + ' записей)' + (bad ? ', пропущено ' + bad : ''));
      GC.ui.closeModal();
    };
    u.$('#nlName').focus();
  }

  function saveViewModal() {
    var s = S();
    GC.ui.openModal(
      '<div class="card-h"><h3>Сохранить вид списков</h3><span class="sp"></span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div>' +
      '<div class="card-b"><div class="f"><label>Название</label>' +
      '<input id="lvName" placeholder="Например: только цех, ошибки"></div>' +
      '<div class="note mt">Сохраняются поиск, фильтры, сортировка и режим отображения.</div>' +
      '<div class="row mt"><span class="sp"></span><button class="btn p" id="lvOk">Сохранить</button></div></div>');
    u.$('#lvOk').onclick = function () {
      var name = u.$('#lvName').value.trim() || ('Вид ' + (GC.P.listsViews.length + 1));
      var id = u.uid();
      structural(function () {
        GC.P.listsViews.push({
          id: id, name: name, q: s.q, source: s.source, seg: s.seg,
          sort: s.sort, dir: s.dir, mode: s.mode, onlyErrors: s.onlyErrors
        });
        s.activeView = id;
      }, 'Вид сохранён: ' + name);
      GC.ui.closeModal();
    };
    u.$('#lvName').focus();
  }

  /* ---------- карточки ---------- */
  function entryDrawer(list, id) {
    var man = findEntry(list, id);
    var eff = d.effList(list).find(function (x) { return x.id === id; });
    if (!eff) return;
    var isMan = !!man;
    var e = man || eff;
    var inLists = d.listNames().filter(function (n) {
      return d.effList(n).some(function (x) { return x.v === e.v; });
    });
    var origin = eff.src === 'auto' ? originOf(id) : null;

    function cq(x) { return '"' + String(x || '').replace(/["\\]/g, "'") + '"'; }
    var snippet = '/ip firewall address-list add list=' + list + ' address=' + e.v + ' comment=' + cq(e.n || '');

    GC.ui.openDrawer(
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(e.v) + '</h3>' +
      '<div class="sub">' + u.esc(list) + ' · ' + (isMan ? 'ручная запись' : 'авто-запись') + '</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b">' +
      (isMan ? '' : '<div class="vitem info mb"><div class="vi">i</div><div class="vt">' +
        '<b>Запись приходит из карточки устройства</b><span class="dim">Меняйте группу, флаг «Интернет» или IP там. ' +
        'Чтобы править здесь — закрепите её как ручную.</span></div></div>') +
      '<div class="fgrid">' +
      '<div class="f"><label>Адрес, CIDR или диапазон</label>' +
      '<input data-le="v" value="' + u.esc(e.v) + '"' + (isMan ? '' : ' disabled') + ' spellcheck="false">' +
      '<span class="hint">' + (valid(e.v) ? 'сегмент: ' + d.segName(d.segOf(e.v)) : 'некорректное значение') + '</span></div>' +
      '<div class="f"><label>Список</label><select data-le="list"' + (isMan ? '' : ' disabled') + '>' +
      d.listNames().map(function (n) {
        return '<option ' + (n === list ? 'selected' : '') + '>' + n + '</option>';
      }).join('') + '</select></div>' +
      '<div class="f wide"><label>Подпись</label><input data-le="n" value="' + u.esc(e.n || '') + '"' +
      (isMan ? '' : ' disabled') + ' placeholder="например: инженерный ПК"></div>' +
      '</div>' +
      '<div class="hr"></div><b class="fs12">Этот адрес участвует в списках</b>' +
      '<div class="row tight mt">' + inLists.map(function (n) {
        return '<span class="bdg" style="--bc:' + d.listDef(n).acc + '">' + u.esc(n) + '</span>';
      }).join('') + '</div>' +
      '<div class="hr"></div><b class="fs12">Что уйдёт в конфиг</b>' +
      '<div class="codebox mt" style="max-height:150px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.hl(snippet) + '</pre></div>' +
      '<div class="row tight mt"><button class="btn sm g" id="leCopy">Скопировать строку</button></div>' +
      '</div>' +
      '<div class="drawer-f">' +
      (isMan
        ? '<button class="btn d" id="leDel">Удалить</button><button class="btn g" id="leDup">Дублировать</button>'
        : '<button class="btn a" id="lePin">Закрепить вручную</button>' +
          (origin ? '<button class="btn g" id="leOrigin">Открыть ' + (origin.kind === 'device' ? 'устройство' : 'Wi-Fi') + '</button>' : '')) +
      '<span class="sp"></span><button class="btn p" data-close>Готово</button></div>');

    u.$$('[data-le]').forEach(function (inp) {
      inp.onchange = function () {
        var k = inp.getAttribute('data-le');
        if (k === 'list') {
          var target = inp.value;
          if (target === list) return;
          structural(function () {
            GC.P.lists[list] = manual(list).filter(function (x) { return x.id !== id; });
            GC.P.lists[target] = GC.P.lists[target] || [];
            if (!GC.P.lists[target].some(function (x) { return x.v === e.v; })) {
              GC.P.lists[target].push({ id: id, v: e.v, n: e.n });
            }
          }, 'Перенесено в ' + target);
          entryDrawer(target, id);
          return;
        }
        if (k === 'v') {
          var val = inp.value.trim();
          if (!valid(val)) { GC.ui.toast('Нужен IP, CIDR или диапазон', 'bad'); inp.value = e.v; return; }
          if (manual(list).some(function (x) { return x.id !== id && x.v === val; })) {
            GC.ui.toast('Такая запись уже есть в списке', 'warn'); inp.value = e.v; return;
          }
          structural(function () { findEntry(list, id).v = val; }, 'Адрес изменён');
          entryDrawer(list, id);
          return;
        }
        structural(function () { findEntry(list, id).n = inp.value.trim(); }, 'Подпись обновлена');
        entryDrawer(list, id);
      };
    });
    var cp = u.$('#leCopy');
    if (cp) cp.onclick = function () { u.copy(snippet); };
    var dl = u.$('#leDel');
    if (dl) dl.onclick = function () { GC.ui.closeDrawer(); delEntry(list, id); };
    var du = u.$('#leDup');
    if (du) du.onclick = function () { duplicate(list, id); };
    var pn = u.$('#lePin');
    if (pn) pn.onclick = function () { pinEntry(list, eff); GC.ui.closeDrawer(); };
    var og = u.$('#leOrigin');
    if (og) og.onclick = function () {
      GC.P.ui.tab = origin.tab;
      GC.store.mark();
      GC.ui.closeDrawer();
      GC.ui.render();
      GC.ui.toast('Найдите запись: ' + (origin.obj.name || origin.obj.owner));
    };
  }

  function listDrawer(name) {
    var def = d.listDef(name);
    var entries = d.effList(name);
    var man = manual(name).length;
    var builtin = isBuiltin(name);

    GC.ui.openDrawer(
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(name) + '</h3>' +
      '<div class="sub">' + entries.length + ' записей · ' + man + ' ручных · ' +
      (builtin ? 'служебный' : 'пользовательский') + '</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b"><div class="fgrid">' +
      '<div class="f wide"><label>Имя списка</label><input data-ld="name" value="' + u.esc(name) + '"' +
      (builtin ? ' disabled' : '') + '><span class="hint">' +
      (builtin ? 'Служебный список переименовывать нельзя: на него ссылаются правила firewall.'
        : 'Переименование обновит список и его описание.') + '</span></div>' +
      '<div class="f wide"><label>Назначение</label><textarea rows="4" data-ld="desc">' + u.esc(def.d) + '</textarea>' +
      '<span class="hint">Этот текст попадает в комментарий lists.rsc и в описание сети.</span></div>' +
      '<div class="f"><label>Цвет списка</label><input type="color" data-ld="acc" value="' + hexOf(def.acc) + '" style="height:34px"></div>' +
      '<div class="f"><label>Записей всего</label><input value="' + entries.length + '" disabled></div>' +
      '</div>' +
      '<div class="hr"></div><b class="fs12">Состав</b>' +
      '<div class="row tight mt">' +
      '<span class="bdg blue">ручных ' + man + '</span>' +
      '<span class="bdg mut">авто ' + (entries.length - man) + '</span>' +
      '<span class="bdg ' + (entries.length ? 'ok' : 'warn') + '">' +
      (entries.length ? 'правило работает' : 'пусто — никого не пропускает') + '</span></div>' +
      '<div class="hr"></div><b class="fs12">Выгрузка этого списка</b>' +
      '<div class="codebox mt" style="max-height:220px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.hl('/ip firewall address-list\n' + entries.map(function (e) {
        return 'add list=' + name + ' address=' + e.v + ' comment="' + String(e.n || '').replace(/["\\]/g, "'") + '"';
      }).join('\n')) + '</pre></div>' +
      '</div>' +
      '<div class="drawer-f">' +
      '<button class="btn d" id="ldClear">Очистить записи</button>' +
      (builtin ? '' : '<button class="btn d" id="ldDel">Удалить список</button>') +
      '<span class="sp"></span>' +
      '<button class="btn g" id="ldCopy">Копировать</button>' +
      '<button class="btn p" data-close>Готово</button></div>');

    u.$$('[data-ld]').forEach(function (inp) {
      inp.onchange = function () {
        var k = inp.getAttribute('data-ld');
        if (k === 'desc') {
          structural(function () { d.listDef(name).d = inp.value.trim() || 'Пользовательский список.'; }, 'Описание обновлено');
          listDrawer(name);
        } else if (k === 'acc') {
          structural(function () { d.listDef(name).acc = inp.value; }, 'Цвет обновлён');
          listDrawer(name);
        } else if (k === 'name') {
          var nn = inp.value.trim().replace(/[^\w]/g, '_');
          if (!nn || nn === name) { inp.value = name; return; }
          if (d.listNames().indexOf(nn) >= 0) { GC.ui.toast('Такой список уже есть', 'warn'); inp.value = name; return; }
          var entriesCopy = u.clone(GC.P.lists[name] || []);
          structural(function () {
            GC.P.lists[nn] = entriesCopy;
            delete GC.P.lists[name];
            var dd = d.listDef(name);
            dd.n = nn;
          }, 'Список переименован: ' + nn);
          listDrawer(nn);
        }
      };
    });
    var cl = u.$('#ldClear');
    if (cl) cl.onclick = function () {
      var backup = u.clone(GC.P.lists[name] || []);
      if (!backup.length) { GC.ui.toast('Ручных записей нет', 'warn'); return; }
      structural(function () { GC.P.lists[name] = []; }, 'Очищено записей: ' + backup.length, 'warn');
      GC.ui.closeDrawer();
      GC.ui.toast(name + ' очищен', 'warn', {
        label: 'Вернуть',
        fn: function () { structural(function () { GC.P.lists[name] = backup; }, 'Записи восстановлены'); }
      });
    };
    var dl = u.$('#ldDel');
    if (dl) dl.onclick = function () { GC.ui.closeDrawer(); removeList(name); };
    var cp = u.$('#ldCopy');
    if (cp) cp.onclick = function () {
      u.copy(entries.map(function (e) { return e.v + ' ; ' + (e.n || ''); }).join('\n'));
    };
  }

  function refresh() { soft(); }
  function leave() { drag = null; }

  GC.views.lists = { render: render, bind: bind, refresh: refresh, leave: leave };
})();