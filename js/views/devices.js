/* =====================================================================
   Устройства: единый источник истины. Флаг CAP выводит устройство
   на вкладку Wi-Fi. Дубликаты IP и MAC считаются по всем устройствам.
   Массовые действия НЕ снимают выделение — для этого отдельная кнопка.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  var TIERS = ['PRIO', 'VOICE', 'TRUSTED', 'DEF', 'LOW'];
  var SEGS = ['office', 'cnc', 'guest'];
  var COLS = [
    { k: 'name', n: 'Имя', kind: 'text' },
    { k: 'ip', n: 'IP', kind: 'ip' },
    { k: 'mac', n: 'MAC', kind: 'list' },
    { k: 'role', n: 'Тип', kind: 'types' },
    { k: 'cap', n: 'CAP', kind: 'list', tip: 'cap' },
    { k: 'seg', n: 'Сегмент', kind: 'list' },
    { k: 'dhcp', n: 'DHCP', kind: 'list' },
    { k: 'inet', n: 'Интернет', kind: 'list' },
    { k: 'tier', n: 'Группа', kind: 'list' }
  ];
  var SORTS = [{ k: 'manual', n: 'Ручная' }].concat(COLS.map(function (c) { return { k: c.k, n: c.n }; }));
  var ICON = {
    sort: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M8 9l4-4 4 4M8 15l4 4 4-4"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>',
    filt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>',
    clr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    search: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>'
  };

  var _dup = { ip: {}, mac: {} };
  var _draft = null, _focus = null, _raf = 0, _pop = null, _drag = null;

  function ensure() {
    if (!GC.P.ui.dev || typeof GC.P.ui.dev !== 'object') GC.P.ui.dev = {};
    var s = GC.P.ui.dev;
    delete s.perf; delete s.density; delete s.classic; delete s.inline; delete s.dupHi; delete s.dupField;
    document.documentElement.classList.remove('perf');
    var st = GC.tState;
    if (!st.col || typeof st.col !== 'object') st.col = {};
    COLS.forEach(function (c) {
      if (c.kind === 'ip') { if (!st.col.ip) st.col.ip = { a: '', b: '' }; }
      else if (st.col[c.k] == null) st.col[c.k] = '';
    });
    if (st.dup == null) st.dup = '';
    else if (st.dup && st.dup !== 'on') st.dup = 'on';
    if (!st.sort) st.sort = 'ip';
    if (!Array.isArray(GC.P.deviceOrder)) GC.P.deviceOrder = null;
    if (!Array.isArray(GC.P.deviceTypes)) GC.P.deviceTypes = GC.model.DEFAULT_TYPES.slice();
    return s;
  }
  function T() { return GC.tState; }
  function byId(id) { return GC.P.devices.find(function (x) { return x.id === id; }); }

  if (!GC.ui._devWrapped) {
    var origRail = GC.ui.renderRail;
    GC.ui.renderRail = function () {
      var rail = u.$('#rail');
      if (GC.P && GC.P.ui.tab === 'devices') {
        document.documentElement.classList.add('norail');
        if (rail) { rail.innerHTML = ''; rail.style.display = 'none'; }
        return;
      }
      document.documentElement.classList.remove('norail');
      if (rail) rail.style.display = '';
      origRail();
    };
    var origTabs = GC.ui.renderTabs;
    GC.ui.renderTabs = function () {
      origTabs();
      if (!GC.P || GC.P.ui.tab !== 'devices') return;
      var tab = u.$('#tabs .tab[data-tab="devices"]');
      if (!tab || u.$('#dvTabAdd')) return;
      var b = document.createElement('button');
      b.className = 'dvadd'; b.id = 'dvTabAdd'; b.type = 'button';
      b.title = 'Добавить устройство'; b.textContent = '+';
      b.onclick = function (e) { e.stopPropagation(); addDevice(); };
      tab.parentElement.insertBefore(b, tab.nextSibling);
    };
    GC.ui._devWrapped = true;
  }

  function typeList() {
    ensure();
    var set = {};
    GC.P.deviceTypes.forEach(function (t) { if (t) set[t] = 1; });
    GC.P.devices.forEach(function (x) { if (x.role) set[x.role.trim()] = 1; });
    return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, 'ru'); });
  }
  function typeUsage(t) { return GC.P.devices.filter(function (x) { return (x.role || '') === t; }).length; }
  function addType(t) {
    t = String(t || '').trim();
    if (!t || GC.P.deviceTypes.indexOf(t) >= 0) return false;
    GC.P.deviceTypes.push(t);
    GC.P.deviceTypes.sort(function (a, b) { return a.localeCompare(b, 'ru'); });
    return true;
  }
  function refreshTypeList() {
    var dl = u.$('#dvTypes');
    if (dl) dl.innerHTML = typeList().map(function (t) { return '<option value="' + u.esc(t) + '">'; }).join('');
  }

  function computeDup() { _dup = GC.data.dupIndex(); }
  function dupInfo(x) { return GC.data.dupInfo(x, _dup); }
  function dupCount() { return GC.data.dupDeviceCount(_dup); }
  function twinsOfSelected() {
    var st = T(), out = {};
    if (st.dup !== 'on' || !st.sel.size) return out;
    st.sel.forEach(function (id) {
      var x = byId(id); if (!x) return;
      var inf = dupInfo(x);
      [inf.ip, inf.mac].forEach(function (g) {
        if (!g) return;
        g.forEach(function (i) { if (!st.sel.has(i)) out[i] = 1; });
      });
    });
    return out;
  }

  function macHex(v) { return String(v || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase().slice(0, 12); }
  function macFormat(h) { var m = h.match(/.{1,2}/g); return m ? m.join(':') : ''; }
  function macState(v) {
    var h = macHex(v);
    if (!h.length) return 'empty';
    if (h.length < 12) return 'partial';
    return u.isRandomMac(macFormat(h)) ? 'rand' : 'ok';
  }
  function caretFromHex(f, n, ins) {
    if (n <= 0) return 0;
    var p = 0, s = 0;
    while (p < f.length && s < n) { if (f.charAt(p) !== ':') s++; p++; }
    if (ins && p < f.length && f.charAt(p) === ':') p++;
    return p;
  }
  function maskInput(inp, ev) {
    var old = inp.value;
    var caret = inp.selectionStart == null ? old.length : inp.selectionStart;
    var before = macHex(old.slice(0, caret)).length;
    var next = macFormat(macHex(old));
    if (next !== old) {
      inp.value = next;
      var ins = !ev || !ev.inputType || ev.inputType.indexOf('insert') === 0;
      var p = caretFromHex(next, before, ins);
      try { inp.setSelectionRange(p, p); } catch (e) {}
    }
    paintMac(inp);
  }
  function paintMac(inp) {
    var st = macState(inp.value);
    inp.classList.remove('invalid', 'partial', 'rand');
    if (st === 'partial') inp.classList.add('partial');
    else if (st === 'rand') inp.classList.add('rand');
    var b = inp.parentElement && inp.parentElement.querySelector('.macb');
    if (b) {
      if (st === 'rand') { b.textContent = 'случ.'; b.style.display = ''; }
      else if (st === 'partial') { b.textContent = macHex(inp.value).length + '/12'; b.style.display = ''; }
      else b.style.display = 'none';
    }
  }

  function colActive(k) {
    var c = T().col;
    if (k === 'ip') return !!(c.ip && (c.ip.a || c.ip.b));
    return !!c[k];
  }
  function clearCol(k) { if (k === 'ip') T().col.ip = { a: '', b: '' }; else T().col[k] = ''; }
  function cellText(x, k) {
    if (k === 'seg') return d.segName(x.seg);
    if (k === 'inet') return x.inet ? 'да' : 'нет';
    if (k === 'cap') return x.cap ? 'да' : 'нет';
    if (k === 'mac') return String(x.mac || '').toUpperCase();
    if (k === 'role') return x.role || '';
    return String(x[k] == null ? '' : x[k]);
  }
  function distinct(k) {
    var m = {};
    GC.P.devices.forEach(function (x) { var v = cellText(x, k); if (v) m[v] = (m[v] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return m[b] - m[a] || a.localeCompare(b, 'ru'); })
      .map(function (v) { return { v: v, n: m[v] }; });
  }
  function ipTok(t) {
    t = String(t || '').trim();
    if (!t) return null;
    if (/^\d{1,3}$/.test(t)) { var n = parseInt(t, 10); return n <= 255 ? { oct: n } : null; }
    if (u.isIP(t)) return { full: u.ipn(t) };
    if (u.isCIDR(t)) return { cidr: t };
    return null;
  }
  function ipMatch(x, f) {
    if (!f || (!f.a && !f.b)) return true;
    if (!u.isIP(x.ip)) return false;
    var full = u.ipn(x.ip), oct = parseInt(String(x.ip).split('.')[3], 10);
    var raw = String(f.a || '').trim();
    if (!f.b) {
      var m = raw.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
      if (m) return oct >= +m[1] && oct <= +m[2];
      var m2 = raw.match(/^((?:\d{1,3}\.){3}\d{1,3})\s*-\s*((?:\d{1,3}\.){3}\d{1,3})$/);
      if (m2) return full >= u.ipn(m2[1]) && full <= u.ipn(m2[2]);
      var p = ipTok(raw);
      if (!p) return true;
      if (p.cidr) return u.inNet(x.ip, p.cidr);
      if (p.oct != null) return oct === p.oct;
      return full === p.full;
    }
    var a = ipTok(f.a), b = ipTok(f.b);
    if (!a && !b) return true;
    var useOct = (a && a.oct != null) || (b && b.oct != null);
    function lo(p) { return p == null ? 0 : (p.oct != null ? p.oct : p.full); }
    function hi(p) { return p == null ? 4294967295 : (p.oct != null ? p.oct : p.full); }
    var v = useOct ? oct : full;
    return v >= lo(a) && v <= hi(b);
  }
  function colMatch(x) {
    var c = T().col;
    for (var i = 0; i < COLS.length; i++) {
      var col = COLS[i];
      if (col.kind === 'ip') { if (!ipMatch(x, c.ip)) return false; continue; }
      var f = String(c[col.k] || '').trim().toLowerCase();
      if (!f) continue;
      var v = cellText(x, col.k).toLowerCase();
      if (col.k === 'mac') {
        var fh = macHex(f);
        if (fh && fh.length >= 2) { if (macHex(v).indexOf(fh) < 0) return false; continue; }
      }
      if (v.indexOf(f) < 0) return false;
    }
    return true;
  }

  function sortVal(x, k) {
    if (k === 'ip') return u.ipn(x.ip);
    if (k === 'inet') return x.inet ? 1 : 0;
    if (k === 'cap') return x.cap ? 1 : 0;
    if (k === 'mac') return String(x.mac || '').toUpperCase();
    if (k === 'seg') return d.segName(x.seg);
    if (k === 'role') return String(x.role || '').toLowerCase();
    return String(x[k] == null ? '' : x[k]).toLowerCase();
  }
  function sortList(arr, k, dir) {
    if (k === 'manual') return arr;
    return arr.slice().sort(function (a, b) {
      var va = sortVal(a, k), vb = sortVal(b, k);
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });
  }
  function normalizeOrder(o) {
    var seen = {}, out = [];
    (o || []).forEach(function (id) { if (byId(id) && !seen[id]) { seen[id] = 1; out.push(id); } });
    GC.P.devices.forEach(function (x) { if (!seen[x.id]) { seen[x.id] = 1; out.push(x.id); } });
    return out;
  }
  function enterManual() {
    var st = T();
    if (GC.P.deviceOrder && GC.P.deviceOrder.length) _draft = normalizeOrder(GC.P.deviceOrder);
    else _draft = sortList(GC.P.devices, st.sort === 'manual' ? 'ip' : st.sort, st.dir).map(function (x) { return x.id; });
  }
  function draftDirty() {
    if (T().sort !== 'manual' || !_draft) return false;
    var s = GC.P.deviceOrder;
    if (!s || !s.length) return true;
    var n = normalizeOrder(s);
    if (n.length !== _draft.length) return true;
    for (var i = 0; i < n.length; i++) if (n[i] !== _draft[i]) return true;
    return false;
  }
  function rows() {
    var st = T(), q = st.q.trim().toLowerCase();
    var out = GC.P.devices.filter(function (x) {
      if (!colMatch(x)) return false;
      if (st.dup === 'on' && !dupInfo(x).any) return false;
      if (q) {
        var hay = (x.name + ' ' + x.ip + ' ' + x.mac + ' ' + (x.role || '') + ' ' + x.notes + ' ' + x.port + ' ' +
          d.segName(x.seg) + ' ' + x.tier + ' ' + x.dhcp + (x.cap ? ' cap wifi' : '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    if (st.sort === 'manual') {
      if (!_draft) enterManual();
      var idx = {};
      _draft.forEach(function (id, i) { idx[id] = i; });
      out.sort(function (a, b) { return (idx[a.id] == null ? 1e9 : idx[a.id]) - (idx[b.id] == null ? 1e9 : idx[b.id]); });
      if (st.dir < 0) out.reverse();
    } else out = sortList(out, st.sort, st.dir);
    return out;
  }

  function mutate(fn, msg, kind) {
    GC.store.snap(); fn(); GC.data.sync(); GC.store.mark(); computeDup(); refreshRows();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }
  /* Массовое действие: выделение СОХРАНЯЕТСЯ. Снимается кнопкой «Снять выбор». */
  function applyBulk(fn, msg, kind) {
    GC.store.snap(); fn(); GC.data.sync(); GC.store.mark(); computeDup(); refreshRows();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }
  function restoreFocus() {
    if (!_focus) return;
    var f = _focus; _focus = null;
    var tr = u.$('#dvBody tr[data-id="' + f.id + '"]');
    if (!tr) return;
    var inp = tr.querySelector('.din[data-f="' + f.field + '"]');
    if (!inp) return;
    inp.focus();
    try { var p = f.caret == null ? inp.value.length : Math.min(f.caret, inp.value.length); inp.setSelectionRange(p, p); } catch (e) {}
  }
  function reject(inp, prev, msg) {
    GC.ui.toast(msg, 'bad'); GC.store.tick(280, .06);
    if (!inp) return;
    var tr = inp.closest('tr');
    if (tr) { tr.classList.add('shake'); setTimeout(function () { tr.classList.remove('shake'); }, 320); }
    inp.classList.add('invalid'); inp.value = prev || '';
    setTimeout(function () { inp.classList.remove('invalid'); }, 900);
    inp.focus();
  }
  function commit(id, field, raw, inp) {
    var x = byId(id); if (!x) return;
    var val = String(raw == null ? '' : raw).trim();
    if (field === 'name') {
      if (!val) { reject(inp, x.name, 'Имя не может быть пустым'); return; }
      if (x.name === val) return;
      GC.store.snap(); x.name = val; GC.data.sync(); GC.store.mark();
      var tr = inp.closest('tr');
      if (tr) { tr.classList.add('flash'); setTimeout(function () { tr.classList.remove('flash'); }, 820); }
      GC.store.tick(650, .03); return;
    }
    if (field === 'role') {
      if ((x.role || '') === val) return;
      var isNew = val && addType(val);
      GC.store.snap(); x.role = val; GC.data.sync(); GC.store.mark(); computeDup(); refreshRows(); refreshTypeList();
      GC.ui.toast(isNew ? 'Тип «' + val + '» добавлен в справочник' : 'Тип изменён', 'ok');
      GC.store.tick(700); return;
    }
    if (field === 'ip') {
      if (x.ip === val) return;
      if (!u.isIP(val)) { reject(inp, x.ip, 'Нужен корректный IP-адрес'); return; }
      GC.store.snap(); x.ip = val; GC.data.sync(); GC.store.mark(); computeDup(); refreshRows();
      var g = _dup.ip[val];
      GC.ui.toast(g ? 'Дубликат IP ' + val + ' — ' + g.length + ' записи' : 'IP изменён: ' + val, g ? 'warn' : 'ok');
      GC.store.tick(g ? 380 : 720); return;
    }
    if (field === 'mac') {
      var hex = macHex(val), f = macFormat(hex);
      if ((x.mac || '').toUpperCase() === f) { if (inp) inp.value = f; return; }
      if (hex.length && hex.length !== 12) { reject(inp, x.mac, 'MAC должен содержать 12 hex-символов'); return; }
      GC.store.snap(); x.mac = f; GC.data.sync(); GC.store.mark(); computeDup(); refreshRows();
      var gm = _dup.mac[f];
      GC.ui.toast(gm ? 'Дубликат MAC ' + f + ' — ' + gm.length + ' записи'
        : f && u.isRandomMac(f) ? 'MAC сохранён, но он локально администрируемый'
        : f ? 'MAC сохранён' : 'MAC очищен', gm || (f && u.isRandomMac(f)) ? 'warn' : 'ok');
      GC.store.tick(gm ? 380 : 720); return;
    }
  }
  function addDevice() {
    var id = u.uid(), used = {};
    GC.P.devices.forEach(function (x) { used[x.ip] = 1; });
    var free = GC.P.settings.officeGw;
    for (var i = 20; i <= 250; i++) {
      var ip = u.swapNet('192.168.0.' + i, GC.P.settings.officeNet);
      if (!used[ip]) { free = ip; break; }
    }
    mutate(function () {
      GC.P.devices.unshift(GC.model.blankDevice({ id: id, name: 'Новое устройство', ip: free }));
      if (_draft) _draft.unshift(id);
      if (GC.P.deviceOrder) GC.P.deviceOrder.unshift(id);
    }, 'Устройство добавлено');
    var wrap = u.$('#dvScroll'); if (wrap) wrap.scrollTop = 0;
    _focus = { id: id, field: 'name', caret: 0 };
    restoreFocus();
  }

  function headCell(c) {
    var st = T(), on = st.sort === c.k, fa = colActive(c.k);
    return '<th class="c-' + c.k + (fa ? ' factive' : '') + (on ? ' sactive' : '') + '" data-col="' + c.k + '">' +
      '<div class="hcell"><span class="hlabel"' + (c.tip ? ' data-tip="' + c.tip + '"' : '') + '>' + c.n + '</span>' +
      '<button class="hbtn sort' + (on ? ' act' : '') + '" data-sort="' + c.k + '" title="Сортировать по «' + c.n + '»">' +
      (on ? (st.dir > 0 ? ICON.up : ICON.down) : ICON.sort) + '</button>' +
      '<button class="hbtn filt' + (fa ? ' on' : '') + '" data-filt="' + c.k + '" title="Фильтр по «' + c.n + '»">' + ICON.filt + '</button>' +
      (fa ? '<button class="hbtn clr" data-clr="' + c.k + '" title="Сбросить фильтр «' + c.n + '»">' + ICON.clr + '</button>' : '') +
      '</div></th>';
  }
  function headHtml() {
    return '<th style="width:30px"><div class="hcell"><input type="checkbox" id="dvSelAll"></div></th>' +
      '<th style="width:24px"><div class="hcell"></div></th>' +
      COLS.map(headCell).join('') + '<th style="width:34px"><div class="hcell"></div></th>';
  }
  function rowHtml(x) {
    var st = T(), inf = dupInfo(x), cls = [];
    if (st.sel.has(x.id)) cls.push('sel');
    if (inf.ip) cls.push('dupip');
    if (inf.mac) cls.push('dupmac');
    var manual = st.sort === 'manual';
    var ms = macState(x.mac), mb = '';
    if (ms === 'rand') mb = '<span class="macb" data-tip="randMac">случ.</span>';
    else if (ms === 'partial') mb = '<span class="macb">' + macHex(x.mac).length + '/12</span>';
    var segCls = x.seg === 'cnc' ? 'warn' : x.seg === 'guest' ? 'bad' : 'blue';
    var tierCls = x.tier === 'VOICE' ? 'mag' : x.tier === 'TRUSTED' ? 'ok' : x.tier === 'LOW' ? 'warn' : x.tier === 'PRIO' ? '' : 'mut';
    function inp(f, v, c2, ph, ex) {
      return '<input class="din ' + (c2 || '') + '" data-f="' + f + '" value="' + u.esc(v || '') +
        '" placeholder="' + u.esc(ph || '') + '" spellcheck="false" autocomplete="off"' + (ex || '') + '>';
    }
    return '<tr data-id="' + x.id + '" class="' + cls.join(' ') + '">' +
      '<td><input type="checkbox" data-sel="' + x.id + '" ' + (st.sel.has(x.id) ? 'checked' : '') + '></td>' +
      '<td><span class="dvgrip' + (manual ? '' : ' off') + '" data-grip="' + x.id + '" title="' +
      (manual ? 'Перетащить строку' : 'Перетаскивание доступно в ручной сортировке') + '">⣿</span></td>' +
      '<td class="c-name"><div class="cw">' + inp('name', x.name, '', 'имя') +
      (x.port ? '<span class="portchip" title="Где подключено">' + u.esc(x.port) + '</span>' : '') + '</div></td>' +
      '<td class="c-ip"><div class="cw">' + inp('ip', x.ip, 'm', '0.0.0.0') +
      (inf.ip ? '<span class="dupb" data-tip="dupIp" title="Одинаковый IP у ' + inf.ip.length + ' записей">×' + inf.ip.length + '</span>' : '') + '</div></td>' +
      '<td class="c-mac"><div class="cw">' + inp('mac', String(x.mac || '').toUpperCase(), 'm', 'AA:BB:CC:DD:EE:FF', ' maxlength="17"') +
      mb + (inf.mac ? '<span class="dupb mac" data-tip="dupMac" title="Одинаковый MAC у ' + inf.mac.length + ' записей">×' + inf.mac.length + '</span>' : '') + '</div></td>' +
      '<td class="c-role"><div class="cw">' + inp('role', x.role, '', 'тип', ' list="dvTypes"') + '</div></td>' +
      '<td class="c-cap"><input type="checkbox" data-cap="' + x.id + '" ' + (x.cap ? 'checked' : '') +
      ' data-tip="cap" title="Показывать на вкладке Wi-Fi"></td>' +
      '<td class="c-seg"><span class="bdg ' + segCls + '" data-tip="seg:' + x.seg + '">' + d.segName(x.seg) + '</span></td>' +
      '<td class="c-dhcp fs11 mut mono"><span data-tip="dhcp:' + x.dhcp + '">' + u.esc(x.dhcp) + '</span></td>' +
      '<td class="c-inet"><button class="inetb" data-inet="' + x.id + '" title="Переключить интернет">' +
      (x.inet ? '<span class="bdg ok" data-tip="inet:on">да</span>' : '<span class="bdg bad" data-tip="inet:off">нет</span>') + '</button></td>' +
      '<td class="c-tier"><span class="bdg ' + tierCls + '" data-tip="tier:' + x.tier + '">' + u.esc(x.tier) + '</span></td>' +
      '<td><button class="dvrowbtn" data-open="' + x.id + '" title="Карточка устройства">→</button></td></tr>';
  }
  function bodyHtml(list) {
    if (!list.length) {
      var empty = !GC.P.devices.length;
      return '<tr><td colspan="12"><div class="empty">' +
        (empty ? 'Проект пуст. Добавьте устройство кнопкой «+» во вкладке, вставьте список или загрузите демо-проект через кнопку «Проект».'
          : 'Ничего не найдено. Сбросьте фильтры или добавьте устройство.') + '</div></td></tr>';
    }
    return list.map(rowHtml).join('');
  }
  function bulkHtml() {
    var n = T().sel.size;
    if (!n) return '';
    return '<div class="dvbulk" id="dvBulk"><span class="cnt">Выбрано: ' + n + '</span>' +
      '<select id="dvBTier"><option value="">→ группа…</option>' + TIERS.map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
      '<select id="dvBType"><option value="">→ тип…</option>' + typeList().map(function (t) { return '<option>' + u.esc(t) + '</option>'; }).join('') + '</select>' +
      '<select id="dvBSeg"><option value="">→ сегмент…</option>' + SEGS.map(function (s) { return '<option value="' + s + '">' + d.segName(s) + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" id="dvBCapOn" data-tip="cap">CAP ВКЛ</button>' +
      '<button class="btn sm" id="dvBCapOff">CAP ВЫКЛ</button>' +
      '<button class="btn sm" id="dvBOn">Интернет ВКЛ</button>' +
      '<button class="btn sm" id="dvBOff">Интернет ВЫКЛ</button>' +
      '<button class="btn sm" id="dvBCnc">→ OFFICE_TO_CNC</button>' +
      '<button class="btn sm d" id="dvBDel">Удалить</button>' +
      '<span class="sp"></span>' +
      '<span class="note">выделение сохраняется после применения</span>' +
      '<button class="btn sm g" id="dvBClear">Снять выбор</button></div>';
  }
  function viewsHtml() {
    var st = T();
    return '<div class="dvviews" id="dvViews">' +
      GC.P.views.map(function (v) {
        return '<span class="vchip ' + (st.activeView === v.id ? 'on' : '') + '" data-view="' + v.id + '" title="' + u.esc(v.name) + '">' +
          '<b>' + u.esc(v.name) + '</b></span>';
      }).join('') + '</div>';
  }

  function render() {
    ensure(); GC.data.sync(); computeDup();
    var st = T();
    if (st.sort === 'manual' && !_draft) enterManual();
    var list = rows();
    var manual = st.sort === 'manual';
    var active = GC.P.views.find(function (v) { return v.id === st.activeView; });
    var capN = GC.data.capDevices().length;

    return '<div class="dvdeck">' +
      '<div class="dvsearch">' + ICON.search +
      '<input id="q" placeholder="Поиск по всем полям  (Ctrl+K)" value="' + u.esc(st.q) + '">' +
      (st.q ? '<button class="cl" id="dvQClr" title="Очистить поиск">' + ICON.clr + '</button>' : '') + '</div>' +
      '<div class="dvsortwrap"><select id="dvSort" title="Сортировка">' +
      SORTS.map(function (x) { return '<option value="' + x.k + '" ' + (st.sort === x.k ? 'selected' : '') + '>' + x.n + '</option>'; }).join('') +
      '</select><button class="dvdir" id="dvDir" title="Направление сортировки">' + (st.dir > 0 ? '↑' : '↓') + '</button></div>' +
      (manual ? '<button class="btn sm ' + (draftDirty() ? 'a' : 'g') + ' dvpin' + (draftDirty() ? ' dirty' : '') + '" id="dvPin" data-tip="manual" title="Сохранить текущее расположение">Закрепить</button>' +
        '<button class="btn sm g" id="dvUnpin"' + (GC.P.deviceOrder ? '' : ' disabled') + ' title="Забыть закреплённый ручной порядок">Сбросить</button>' : '') +
      '<button class="dvdup ' + (st.dup === 'on' ? 'on' : '') + '" id="dvDup" data-tip="dupFilter" title="Показать только записи с реально одинаковым IP или MAC">' +
      ICON.filt + 'Дубли<em>' + dupCount() + '</em></button>' +
      '<div class="dvsep"></div>' + viewsHtml() +
      '<button class="btn sm ' + (active ? 'd' : 'g') + '" id="dvViewBtn">' + (active ? 'Удалить вид' : 'Сохранить вид') + '</button>' +
      '<div class="dvsep"></div>' +
      '<button class="btn sm g" id="dvPaste" title="Вставить устройства списком">Вставить</button>' +
      '<button class="btn sm g" id="dvCsv" title="Выгрузить показанные строки в CSV">CSV</button>' +
      '</div>' +

      '<datalist id="dvTypes">' + typeList().map(function (t) { return '<option value="' + u.esc(t) + '">'; }).join('') + '</datalist>' +

      '<div class="card dvtable" id="dvCard">' + bulkHtml() +
      '<div class="dvscroll" id="dvScroll"><div class="dvinner" id="dvInner">' +
      '<table><thead><tr id="dvHead">' + headHtml() + '</tr></thead>' +
      '<tbody id="dvBody">' + bodyHtml(list) + '</tbody></table>' +
      '<div class="dvline" id="dvLine"></div>' +
      '</div></div>' +
      '<div class="dvfoot">Показано ' + list.length + ' из ' + GC.P.devices.length + ' · беспроводных с флагом CAP: ' + capN +
      '. Правка в ячейке: Enter — дальше, Esc — отмена. Воронка в заголовке — фильтр, стрелка — сортировка. ' +
      'Наведение на группу, сегмент или значок дубля показывает пояснение.</div>' +
      '</div>';
  }

  function refreshRows() {
    var body = u.$('#dvBody');
    if (!body) { GC.ui.renderView(); return; }
    computeDup();
    var list = rows();
    body.innerHTML = bodyHtml(list);
    var head = u.$('#dvHead');
    if (head) head.innerHTML = headHtml();
    var all = u.$('#dvSelAll');
    if (all) all.checked = list.length > 0 && list.every(function (x) { return T().sel.has(x.id); });
    updateTwins(); syncToolbar(); restoreFocus();
    u.$$('#dvBody .din[data-f="mac"]').forEach(paintMac);
    GC.ui.renderTabs();
    var foot = u.$('.dvfoot');
    if (foot) {
      foot.textContent = 'Показано ' + list.length + ' из ' + GC.P.devices.length + ' · беспроводных с флагом CAP: ' +
        GC.data.capDevices().length + '. Правка в ячейке: Enter — дальше, Esc — отмена. Воронка в заголовке — фильтр, стрелка — сортировка. Наведение на группу, сегмент или значок дубля показывает пояснение.';
    }
  }
  function updateTwins() {
    var tw = twinsOfSelected();
    u.$$('#dvBody tr[data-id]').forEach(function (tr) {
      tr.classList.toggle('twin', !!tw[tr.getAttribute('data-id')]);
    });
  }
  function syncToolbar() {
    var st = T();
    var old = u.$('#dvBulk'), html = bulkHtml();
    if (old) old.remove();
    document.documentElement.classList.toggle('dvsel', st.sel.size > 0);
    if (html) {
      var card = u.$('#dvCard'), sc = card && card.querySelector('.dvscroll');
      if (card && sc) { var t = document.createElement('div'); t.innerHTML = html; card.insertBefore(t.firstChild, sc); bindBulk(); }
    }
    var dup = u.$('#dvDup');
    if (dup) {
      dup.classList.toggle('on', st.dup === 'on');
      var em = dup.querySelector('em'); if (em) em.textContent = dupCount();
    }
    var pin = u.$('#dvPin');
    if (pin) pin.className = 'btn sm ' + (draftDirty() ? 'a' : 'g') + ' dvpin' + (draftDirty() ? ' dirty' : '');
    var un = u.$('#dvUnpin'); if (un) un.disabled = !GC.P.deviceOrder;
    var vw = u.$('#dvViews'); if (vw) vw.outerHTML = viewsHtml();
    bindViews();
    var vb = u.$('#dvViewBtn');
    if (vb) {
      var active = GC.P.views.find(function (v) { return v.id === st.activeView; });
      vb.className = 'btn sm ' + (active ? 'd' : 'g');
      vb.textContent = active ? 'Удалить вид' : 'Сохранить вид';
      bindViewBtn();
    }
    var sw = u.$('.dvsearch'), qc = u.$('#dvQClr');
    if (sw && st.q && !qc) {
      var b = document.createElement('button');
      b.className = 'cl'; b.id = 'dvQClr'; b.title = 'Очистить поиск'; b.innerHTML = ICON.clr;
      b.onclick = function () { st.q = ''; var i = u.$('#q'); if (i) i.value = ''; GC.store.mark(); refreshRows(); b.remove(); };
      sw.appendChild(b);
    } else if (qc && !st.q) qc.remove();
  }
  function scheduleRows() {
    if (_raf) cancelAnimationFrame(_raf);
    _raf = requestAnimationFrame(function () { _raf = 0; refreshRows(); });
  }

  function closePop() {
    if (_pop) { _pop.remove(); _pop = null; }
    document.removeEventListener('pointerdown', outsidePop, true);
    window.removeEventListener('resize', closePop);
  }
  function outsidePop(e) {
    if (_pop && !_pop.contains(e.target) && !e.target.closest('[data-filt]')) closePop();
  }
  function openPop(key, anchor) {
    closePop();
    var col = COLS.find(function (c) { return c.k === key; });
    if (!col) return;
    var st = T();
    var el = document.createElement('div');
    el.className = 'dvpop';
    var h = '<h5>' + ICON.filt + '<span>Фильтр · ' + col.n + '</span><span class="sp"></span>' +
      '<button class="hbtn clr" data-popclr title="Сбросить фильтр">' + ICON.clr + '</button></h5>';
    if (col.kind === 'ip') {
      h += '<div class="two"><input id="popA" class="mono" placeholder="от / точно" value="' + u.esc(st.col.ip.a) + '">' +
        '<input id="popB" class="mono" placeholder="до" value="' + u.esc(st.col.ip.b) + '"></div>' +
        '<div class="hint">Принимается: <b>49</b> — последний октет, <b>20-99</b> — диапазон октетов, ' +
        '<b>192.168.0.49</b> — точный адрес, <b>192.168.0.0/24</b> — подсеть, либо два поля «от» и «до».</div>';
    } else if (col.kind === 'text') {
      h += '<input id="popA" placeholder="часть имени" value="' + u.esc(st.col.name) + '">' +
        '<div class="hint">Поиск по подстроке, регистр не важен.</div>';
    } else {
      var vals = distinct(col.k);
      h += '<input id="popA" list="popList" placeholder="введите или выберите" value="' + u.esc(st.col[col.k]) + '">' +
        '<datalist id="popList">' + vals.map(function (v) { return '<option value="' + u.esc(v.v) + '">'; }).join('') + '</datalist>' +
        '<div class="vals">' + (vals.length ? vals.slice(0, 26).map(function (v) {
          return '<span class="val ' + (st.col[col.k] === v.v ? 'on' : '') + '" data-val="' + u.esc(v.v) + '">' +
            u.esc(v.v) + '<em>' + v.n + '</em></span>';
        }).join('') : '<span class="hint">Значений пока нет</span>') + '</div>';
      if (col.k === 'tier') h += '<div class="hint">Наведите на группу в таблице — балун покажет лимиты, приоритет и ограничения.</div>';
      if (col.k === 'cap') h += '<div class="hint">CAP — беспроводное устройство. Такие записи видны на вкладке Wi-Fi и попадают в access-list офисного SSID.</div>';
      if (col.kind === 'types') {
        h += '<div class="hr"></div><div class="sub">Справочник типов</div>' +
          '<div class="mg">' + typeList().map(function (t) {
            return '<div class="mgrow"><input value="' + u.esc(t) + '" data-mg="' + u.esc(t) + '">' +
              '<span class="n">' + typeUsage(t) + '</span>' +
              '<button class="hbtn clr" data-mgdel="' + u.esc(t) + '" title="Удалить тип">' + ICON.clr + '</button></div>';
          }).join('') + '</div>' +
          '<div class="two mt" style="grid-template-columns:1fr auto">' +
          '<input id="popNew" placeholder="новый тип"><button class="btn sm p" id="popAdd">+</button></div>' +
          '<div class="hint">Переименование в существующий тип объединяет их. Удаление типа очистит его у устройств.</div>';
      }
    }
    h += '<div class="acts"><button class="btn sm g" data-popclr>Сбросить</button>' +
      '<button class="btn sm p" data-popok>Готово</button></div>';
    el.innerHTML = h;
    document.body.appendChild(el);
    _pop = el;
    var r = anchor.getBoundingClientRect();
    var w = el.offsetWidth, hh = el.offsetHeight;
    el.style.left = Math.min(Math.max(8, r.left - 8), window.innerWidth - w - 8) + 'px';
    var top = r.bottom + 6;
    if (top + hh > window.innerHeight - 8) top = Math.max(8, r.top - hh - 6);
    el.style.top = top + 'px';

    var a = el.querySelector('#popA'), b = el.querySelector('#popB');
    function apply() {
      if (col.kind === 'ip') { st.col.ip.a = a.value; st.col.ip.b = b ? b.value : ''; }
      else st.col[col.k] = a.value;
      st.activeView = '';
      GC.store.mark(); scheduleRows();
      var th = u.$('#dvHead th[data-col="' + col.k + '"]');
      if (th) th.classList.toggle('factive', colActive(col.k));
      el.querySelectorAll('.val').forEach(function (v) { v.classList.toggle('on', v.getAttribute('data-val') === a.value); });
    }
    var deb = u.debounce(apply, 120);
    if (a) {
      a.oninput = deb;
      a.onkeydown = function (e) { if (e.key === 'Enter') { apply(); closePop(); } if (e.key === 'Escape') closePop(); };
    }
    if (b) {
      b.oninput = deb;
      b.onkeydown = function (e) { if (e.key === 'Enter') { apply(); closePop(); } if (e.key === 'Escape') closePop(); };
    }
    el.querySelectorAll('[data-val]').forEach(function (v) { v.onclick = function () { a.value = v.getAttribute('data-val'); apply(); }; });
    el.querySelectorAll('[data-popclr]').forEach(function (x) {
      x.onclick = function () { clearCol(col.k); st.activeView = ''; GC.store.mark(); closePop(); refreshRows(); };
    });
    var ok = el.querySelector('[data-popok]');
    if (ok) ok.onclick = function () { apply(); closePop(); };

    if (col.kind === 'types') {
      el.querySelectorAll('[data-mg]').forEach(function (inp) {
        inp.onchange = function () {
          var from = inp.getAttribute('data-mg'), to = inp.value.trim();
          if (!to || to === from) { inp.value = from; return; }
          var used = typeUsage(from);
          GC.store.snap();
          GC.P.devices.forEach(function (x) { if ((x.role || '') === from) x.role = to; });
          GC.P.deviceTypes = GC.P.deviceTypes.filter(function (t) { return t !== from; });
          addType(to);
          if (st.col.role === from) st.col.role = to;
          GC.data.sync(); GC.store.mark(); computeDup(); refreshRows(); refreshTypeList();
          GC.ui.toast(used ? 'Тип «' + from + '» → «' + to + '» у ' + used + ' устройств' : 'Тип переименован', 'ok');
          closePop();
        };
      });
      el.querySelectorAll('[data-mgdel]').forEach(function (btn) {
        btn.onclick = function () {
          var t = btn.getAttribute('data-mgdel'), used = typeUsage(t);
          GC.store.snap();
          GC.P.devices.forEach(function (x) { if ((x.role || '') === t) x.role = ''; });
          GC.P.deviceTypes = GC.P.deviceTypes.filter(function (x) { return x !== t; });
          if (st.col.role === t) st.col.role = '';
          GC.data.sync(); GC.store.mark(); computeDup(); refreshRows(); refreshTypeList();
          GC.ui.toast('Тип удалён' + (used ? ', очищен у ' + used + ' устройств' : ''), 'warn');
          closePop();
        };
      });
      var addBtn = el.querySelector('#popAdd'), newInp = el.querySelector('#popNew');
      function doAdd() {
        var v = newInp.value.trim();
        if (!v) return;
        if (!addType(v)) { GC.ui.toast('Такой тип уже есть', 'warn'); return; }
        GC.store.mark(); refreshTypeList();
        GC.ui.toast('Тип добавлен: ' + v, 'ok');
        closePop();
      }
      if (addBtn) addBtn.onclick = doAdd;
      if (newInp) newInp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } };
    }
    setTimeout(function () { if (a) { a.focus(); a.select(); } }, 20);
    document.addEventListener('pointerdown', outsidePop, true);
    window.addEventListener('resize', closePop);
  }

  function dragStart(e) {
    var grip = e.target.closest('[data-grip]');
    if (!grip) return;
    if (T().sort !== 'manual') { GC.ui.toast('Перетаскивание работает в ручной сортировке — выберите «Ручная»', 'warn'); return; }
    var tr = grip.closest('tr[data-id]'), inner = u.$('#dvInner');
    if (!tr || !inner) return;
    e.preventDefault();
    var ir = inner.getBoundingClientRect(), infos = [];
    u.$$('#dvBody tr[data-id]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      infos.push({ id: el.getAttribute('data-id'), top: r.top - ir.top, h: r.height });
    });
    if (!infos.length) return;
    _drag = { id: tr.getAttribute('data-id'), infos: infos, y: e.clientY, index: null, pid: e.pointerId, el: grip, raf: 0 };
    tr.classList.add('dvdrag');
    inner.classList.add('dvdragging');
    try { grip.setPointerCapture(e.pointerId); } catch (err) {}
    _drag.raf = requestAnimationFrame(dragFrame);
  }
  function dragFrame() {
    if (!_drag) return;
    var wrap = u.$('#dvScroll'), inner = u.$('#dvInner'), line = u.$('#dvLine');
    if (!wrap || !inner || !line) { dragEnd(false); return; }
    var wr = wrap.getBoundingClientRect(), edge = 46, y = _drag.y;
    if (y < wr.top + edge) wrap.scrollTop -= Math.ceil((wr.top + edge - y) / 3);
    else if (y > wr.bottom - edge) wrap.scrollTop += Math.ceil((y - (wr.bottom - edge)) / 3);
    var ir = inner.getBoundingClientRect(), cy = y - ir.top;
    var idx = _drag.infos.length, i;
    for (i = 0; i < _drag.infos.length; i++) {
      var f = _drag.infos[i];
      if (cy < f.top + f.h / 2) { idx = i; break; }
    }
    _drag.index = idx;
    var last = _drag.infos[_drag.infos.length - 1];
    var top = idx < _drag.infos.length ? _drag.infos[idx].top : (last ? last.top + last.h : 0);
    line.style.display = 'block';
    line.style.top = Math.max(0, top - 1) + 'px';
    _drag.raf = requestAnimationFrame(dragFrame);
  }
  function dragEnd(commit) {
    if (!_drag) return;
    var dd = _drag; _drag = null;
    cancelAnimationFrame(dd.raf);
    var line = u.$('#dvLine'); if (line) line.style.display = 'none';
    var inner = u.$('#dvInner'); if (inner) inner.classList.remove('dvdragging');
    var tr = u.$('#dvBody tr[data-id="' + dd.id + '"]'); if (tr) tr.classList.remove('dvdrag');
    try { dd.el.releasePointerCapture(dd.pid); } catch (err) {}
    if (!commit || dd.index == null || !_draft) return;
    var target = dd.index < dd.infos.length ? dd.infos[dd.index].id : null;
    var prev = dd.index > 0 ? dd.infos[dd.index - 1].id : null;
    if (target === dd.id || prev === dd.id) return;
    mutate(function () {
      var i = _draft.indexOf(dd.id);
      if (i < 0) return;
      _draft.splice(i, 1);
      if (target == null) _draft.push(dd.id);
      else { var j = _draft.indexOf(target); _draft.splice(j < 0 ? _draft.length : j, 0, dd.id); }
    }, 'Порядок изменён — нажмите «Закрепить»');
    var moved = u.$('#dvBody tr[data-id="' + dd.id + '"]');
    if (moved) { moved.classList.add('flash'); setTimeout(function () { moved.classList.remove('flash'); }, 820); }
  }

  function bind() {
    ensure();
    var st = T();
    var q = u.$('#q');
    if (q) q.oninput = u.debounce(function () { st.q = q.value; st.activeView = ''; GC.store.mark(); scheduleRows(); }, 120);
    var qc = u.$('#dvQClr');
    if (qc) qc.onclick = function () { st.q = ''; if (q) q.value = ''; GC.store.mark(); refreshRows(); };
    var ss = u.$('#dvSort');
    if (ss) ss.onchange = function () {
      if (ss.value === 'manual') { st.sort = 'manual'; enterManual(); } else st.sort = ss.value;
      GC.store.mark(); GC.ui.renderView();
    };
    var dir = u.$('#dvDir');
    if (dir) dir.onclick = function () { st.dir *= -1; dir.textContent = st.dir > 0 ? '↑' : '↓'; GC.store.mark(); refreshRows(); };
    var pin = u.$('#dvPin');
    if (pin) pin.onclick = function () { if (!_draft) return; mutate(function () { GC.P.deviceOrder = _draft.slice(); }, 'Ручной порядок закреплён'); };
    var unpin = u.$('#dvUnpin');
    if (unpin) unpin.onclick = function () { mutate(function () { GC.P.deviceOrder = null; }, 'Закреплённый порядок сброшен', 'warn'); };
    var dup = u.$('#dvDup');
    if (dup) dup.onclick = function () {
      st.dup = st.dup === 'on' ? '' : 'on';
      GC.store.mark(); refreshRows();
      GC.ui.toast(st.dup ? 'Показаны только реальные дубликаты. Отметьте строку — двойники подсветятся' : 'Фильтр дублей выключен');
      GC.store.tick(st.dup ? 720 : 420);
    };
    var paste = u.$('#dvPaste'); if (paste) paste.onclick = function () { GC.ui.pasteModal('devices'); };
    var csv = u.$('#dvCsv'); if (csv) csv.onclick = exportCsv;
    bindViews(); bindViewBtn();

    var head = u.$('#dvHead');
    if (head) head.addEventListener('click', function (e) {
      var s = e.target.closest('[data-sort]');
      if (s) {
        var k = s.getAttribute('data-sort');
        if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = 1; }
        GC.store.mark(); GC.ui.renderView(); return;
      }
      var f = e.target.closest('[data-filt]');
      if (f) { openPop(f.getAttribute('data-filt'), f); return; }
      var c = e.target.closest('[data-clr]');
      if (c) { clearCol(c.getAttribute('data-clr')); st.activeView = ''; GC.store.mark(); refreshRows(); return; }
      if (e.target.id === 'dvSelAll') {
        var list = rows();
        list.forEach(function (x) { if (e.target.checked) st.sel.add(x.id); else st.sel.delete(x.id); });
        refreshRows();
      }
    });

    var card = u.$('#dvCard');
    if (card) {
      card.addEventListener('pointerdown', dragStart);
      card.addEventListener('click', function (e) {
        var inet = e.target.closest('[data-inet]');
        if (inet) {
          var x = byId(inet.getAttribute('data-inet'));
          if (x) mutate(function () { x.inet = !x.inet; }, x.name + ': интернет ' + (x.inet ? 'разрешён' : 'запрещён'));
          return;
        }
        var open = e.target.closest('[data-open]');
        if (open) { drawer(open.getAttribute('data-open')); return; }
        if (e.target.closest('input,button,select,[data-grip]')) return;
        var tr = e.target.closest('tr[data-id]');
        if (tr) toggleSel(tr);
      });
      card.addEventListener('dblclick', function (e) {
        if (e.target.closest('input,button,select')) return;
        var tr = e.target.closest('tr[data-id]');
        if (tr) drawer(tr.getAttribute('data-id'));
      });
      card.addEventListener('change', function (e) {
        var cap = e.target.closest('[data-cap]');
        if (cap) {
          var xd = byId(cap.getAttribute('data-cap'));
          if (xd) mutate(function () { xd.cap = cap.checked; },
            xd.name + (xd.cap ? ': показывается на вкладке Wi-Fi' : ': убрано с вкладки Wi-Fi'));
          return;
        }
        var sel = e.target.closest('[data-sel]');
        if (sel) {
          var id = sel.getAttribute('data-sel');
          if (sel.checked) st.sel.add(id); else st.sel.delete(id);
          var tr = sel.closest('tr'); if (tr) tr.classList.toggle('sel', sel.checked);
          updateTwins(); syncToolbar(); return;
        }
        var inp = e.target.closest('.din');
        if (inp) {
          var row = inp.closest('tr[data-id]');
          if (row) commit(row.getAttribute('data-id'), inp.getAttribute('data-f'), inp.value, inp);
        }
      });
      card.addEventListener('input', function (e) {
        var inp = e.target.closest('.din'); if (!inp) return;
        var f = inp.getAttribute('data-f');
        if (f === 'mac') { maskInput(inp, e); return; }
        if (f === 'ip') { var v = inp.value.trim(); inp.classList.toggle('invalid', v.length > 0 && !u.isIP(v)); }
      });
      card.addEventListener('keydown', function (e) {
        var inp = e.target.closest('.din'); if (!inp) return;
        var tr = inp.closest('tr[data-id]'); if (!tr) return;
        var id = tr.getAttribute('data-id'), f = inp.getAttribute('data-f');
        if (e.key === 'Enter') {
          e.preventDefault(); _focus = null;
          commit(id, f, inp.value, inp);
          var order = ['name', 'ip', 'mac', 'role'], i = order.indexOf(f);
          var nf = order[i + 1], nr = tr;
          if (!nf) { nf = 'name'; nr = tr.nextElementSibling; }
          if (nr && nr.getAttribute && nr.getAttribute('data-id')) { _focus = { id: nr.getAttribute('data-id'), field: nf, caret: 0 }; restoreFocus(); }
        } else if (e.key === 'Escape') {
          e.preventDefault();
          var x = byId(id);
          if (x) {
            inp.value = f === 'role' ? (x.role || '') : f === 'mac' ? String(x.mac || '').toUpperCase() : (x[f] || '');
            inp.classList.remove('invalid');
            if (f === 'mac') paintMac(inp);
          }
          inp.blur();
        }
      });
    }
    document.addEventListener('pointermove', function (e) { if (_drag && e.pointerId === _drag.pid) _drag.y = e.clientY; });
    document.addEventListener('pointerup', function (e) { if (_drag && e.pointerId === _drag.pid) dragEnd(true); });
    document.addEventListener('pointercancel', function (e) { if (_drag && e.pointerId === _drag.pid) dragEnd(false); });
    document.addEventListener('keydown', function (e) { if (_drag && e.key === 'Escape') { e.preventDefault(); dragEnd(false); } });
    bindBulk();
    u.$$('#dvBody .din[data-f="mac"]').forEach(paintMac);
    document.documentElement.classList.toggle('dvsel', st.sel.size > 0);
  }

  function toggleSel(tr) {
    var st = T(), id = tr.getAttribute('data-id');
    if (st.sel.has(id)) st.sel.delete(id); else st.sel.add(id);
    var cb = tr.querySelector('[data-sel]');
    if (cb) cb.checked = st.sel.has(id);
    tr.classList.toggle('sel', st.sel.has(id));
    updateTwins(); syncToolbar();
  }
  function bindViews() {
    u.$$('[data-view]').forEach(function (el) {
      el.onclick = function () {
        var st = T(), id = el.getAttribute('data-view');
        if (st.activeView === id) { st.activeView = ''; GC.store.mark(); syncToolbar(); return; }
        var v = GC.P.views.find(function (x) { return x.id === id; });
        if (!v) return;
        st.q = v.q || '';
        COLS.forEach(function (c) { clearCol(c.k); });
        if (v.col) {
          COLS.forEach(function (c) {
            if (c.kind === 'ip') st.col.ip = { a: (v.col.ip && v.col.ip.a) || '', b: (v.col.ip && v.col.ip.b) || '' };
            else if (v.col[c.k] != null) st.col[c.k] = v.col[c.k];
          });
        }
        st.dup = v.dup ? 'on' : '';
        if (v.sort === 'manual') { st.sort = 'manual'; enterManual(); } else st.sort = v.sort || 'ip';
        st.dir = v.dir || 1;
        st.activeView = id;
        GC.store.mark(); GC.ui.renderView();
        GC.ui.toast('Вид: ' + v.name);
      };
    });
  }
  function bindViewBtn() {
    var b = u.$('#dvViewBtn');
    if (!b) return;
    b.onclick = function () {
      var st = T();
      var active = GC.P.views.find(function (v) { return v.id === st.activeView; });
      if (active) {
        var cp = u.clone(active);
        mutate(function () {
          GC.P.views = GC.P.views.filter(function (x) { return x.id !== cp.id; });
          st.activeView = '';
        }, 'Вид удалён: ' + cp.name, 'warn');
        GC.ui.toast('Удалён вид «' + cp.name + '»', 'warn', {
          label: 'Вернуть', fn: function () { mutate(function () { GC.P.views.push(cp); }, 'Вид восстановлен'); }
        });
        return;
      }
      GC.ui.openModal('<div class="card-h"><h3>Сохранить вид</h3><span class="sp"></span>' +
        '<button class="btn g ic" data-close-modal>✕</button></div><div class="card-b">' +
        '<div class="f"><label>Название</label><input id="dvVName" placeholder="Например: Wi-Fi без MAC"></div>' +
        '<div class="note mt">Сохраняются поиск, фильтры столбцов, режим дублей и сортировка.</div>' +
        '<div class="row mt"><span class="sp"></span><button class="btn p" id="dvVOk">Сохранить</button></div></div>');
      u.$('#dvVOk').onclick = function () {
        var name = u.$('#dvVName').value.trim() || ('Вид ' + (GC.P.views.length + 1));
        var id = u.uid();
        mutate(function () {
          GC.P.views.push({ id: id, name: name, q: st.q, col: u.clone(st.col), dup: st.dup, sort: st.sort, dir: st.dir });
          st.activeView = id;
        }, 'Вид сохранён: ' + name);
        GC.ui.closeModal();
      };
      u.$('#dvVName').focus();
    };
  }
  function bindBulk() {
    var st = T();
    function sel() { return GC.P.devices.filter(function (x) { return st.sel.has(x.id); }); }
    function ch(id, fn) { var e = u.$('#' + id); if (e) e.onchange = fn; }
    function cl(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    ch('dvBTier', function (e) { if (!e.target.value) return; var v = e.target.value; applyBulk(function () { sel().forEach(function (x) { x.tier = v; }); }, 'Группа ' + v + ' применена к ' + st.sel.size); });
    ch('dvBType', function (e) { if (!e.target.value) return; var v = e.target.value; applyBulk(function () { addType(v); sel().forEach(function (x) { x.role = v; }); }, 'Тип «' + v + '» применён к ' + st.sel.size); refreshTypeList(); });
    ch('dvBSeg', function (e) { if (!e.target.value) return; var v = e.target.value; applyBulk(function () { sel().forEach(function (x) { x.seg = v; }); }, 'Сегмент изменён у ' + st.sel.size); });
    cl('dvBCapOn', function () { applyBulk(function () { sel().forEach(function (x) { x.cap = true; }); }, 'Отмечены как беспроводные: ' + st.sel.size); });
    cl('dvBCapOff', function () { applyBulk(function () { sel().forEach(function (x) { x.cap = false; }); }, 'Флаг CAP снят у ' + st.sel.size); });
    cl('dvBOn', function () { applyBulk(function () { sel().forEach(function (x) { x.inet = true; }); }, 'Интернет разрешён: ' + st.sel.size); });
    cl('dvBOff', function () { applyBulk(function () { sel().forEach(function (x) { x.inet = false; }); }, 'Интернет запрещён → No_Inets: ' + st.sel.size); });
    cl('dvBCnc', function () {
      var n = st.sel.size;
      applyBulk(function () {
        sel().forEach(function (x) {
          if (!GC.P.lists.OFFICE_TO_CNC.some(function (e) { return e.v === x.ip; })) GC.P.lists.OFFICE_TO_CNC.push({ id: u.uid(), v: x.ip, n: x.name });
        });
      }, 'Добавлено в OFFICE_TO_CNC: ' + n);
    });
    cl('dvBDel', function () {
      var removed = sel().map(function (x) { return u.clone(x); });
      var ids = removed.map(function (x) { return x.id; });
      applyBulk(function () {
        GC.P.devices = GC.P.devices.filter(function (x) { return ids.indexOf(x.id) < 0; });
        ids.forEach(function (i) { st.sel.delete(i); });
        if (_draft) _draft = _draft.filter(function (i) { return byId(i); });
        if (GC.P.deviceOrder) GC.P.deviceOrder = GC.P.deviceOrder.filter(function (i) { return byId(i); });
      }, 'Удалено: ' + removed.length, 'warn');
      GC.ui.toast('Удалено устройств: ' + removed.length, 'warn', {
        label: 'Вернуть', fn: function () { mutate(function () { GC.P.devices = GC.P.devices.concat(removed); }, 'Восстановлено'); }
      });
    });
    cl('dvBClear', function () { st.sel.clear(); refreshRows(); });
  }
  function exportCsv() {
    var list = rows();
    var data = [['Имя', 'IP', 'MAC', 'Тип', 'CAP', 'Сегмент', 'DHCP', 'Интернет', 'Группа', 'Порт', 'Дубль IP', 'Дубль MAC', 'Примечание']];
    list.forEach(function (x) {
      var i = dupInfo(x);
      data.push([x.name, x.ip, x.mac, x.role || '', x.cap ? 'да' : 'нет', d.segName(x.seg), x.dhcp,
        x.inet ? 'да' : 'нет', x.tier, x.port, i.ip ? 'ДА' : '', i.mac ? 'ДА' : '', x.notes]);
    });
    u.dlText('devices.csv', u.csv(data));
    GC.ui.toast('Выгружено строк: ' + list.length, 'ok');
  }

  function drawer(id) {
    var x = byId(id); if (!x) return;
    computeDup();
    var inf = dupInfo(x);
    var inLists = d.listNames().filter(function (n) { return d.effList(n).some(function (e) { return e.v === x.ip; }); });
    function cq(s) { return '"' + String(s || '').replace(/["\\]/g, "'") + '"'; }
    var snip = [];
    if (u.isMac(x.mac)) snip.push('/ip dhcp-server lease add server=' + (x.seg === 'cnc' ? 'dhcp_cnc' : 'dhcp_office') + ' address=' + x.ip + ' mac-address=' + x.mac.toUpperCase() + ' comment=' + cq(x.name));
    if (x.cap && u.isMac(x.mac)) snip.push('/caps-man access-list add action=accept mac-address=' + x.mac.toUpperCase() + ' ssid-regexp="^' + GC.P.settings.officeSsid + '$" comment=' + cq(x.name));
    var auto = { PRIO: 'PRIO_HOSTS', VOICE: 'SIP_PHONES', TRUSTED: 'TRUSTED', LOW: 'LOW' };
    if (!x.inet) snip.push('/ip firewall address-list add list=No_Inets address=' + x.ip + ' comment=' + cq(x.name));
    if (auto[x.tier]) snip.push('/ip firewall address-list add list=' + auto[x.tier] + ' address=' + x.ip + ' comment=' + cq(x.name));
    if (!snip.length) snip.push('# Для этого устройства отдельных строк не требуется.');
    function conf(g, label, cls, tip) {
      if (!g) return '';
      var others = g.filter(function (i) { return i !== x.id; }).map(function (i) { var o = byId(i); return o ? o.name + (o.cap ? ' (Wi-Fi)' : '') : i; });
      return '<div class="vitem ' + cls + ' mb" data-tip="' + tip + '"><div class="vi">!</div><div class="vt"><b>' + label + '</b>' +
        '<span class="dim">Совпадает с: ' + u.esc(others.join(', ')) + '</span></div></div>';
    }
    var ms = macState(x.mac);
    var macHint = ms === 'empty' ? 'нужен для резервации DHCP' : ms === 'partial' ? macHex(x.mac).length + ' из 12 символов'
      : ms === 'rand' ? 'локально администрируемый — вероятно, рандомизация' : 'формат корректен';

    GC.ui.openDrawer('<div class="dvdraw" style="display:flex;flex-direction:column;height:100%">' +
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(x.name) + '</h3>' +
      '<div class="sub">' + u.esc(x.ip || 'без адреса') + ' · ' + d.segName(d.segOf(x.ip)) + (x.cap ? ' · Wi-Fi' : '') + '</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b">' + conf(inf.ip, 'Дубликат IP-адреса', 'bad', 'dupIp') + conf(inf.mac, 'Дубликат MAC-адреса', 'warn', 'dupMac') +
      '<div class="fgrid">' +
      '<div class="f wide"><label>Имя</label><input data-d="name" value="' + u.esc(x.name) + '"></div>' +
      '<div class="f"><label>IP-адрес</label><input data-d="ip" class="mono" value="' + u.esc(x.ip) + '">' +
      '<span class="hint">' + (u.isIP(x.ip) ? 'сегмент: ' + d.segName(d.segOf(x.ip)) : 'некорректный адрес') + '</span></div>' +
      '<div class="f"><label>MAC-адрес</label><input data-d="mac" id="dvDMac" class="macfield" maxlength="17" spellcheck="false" autocomplete="off" ' +
      'value="' + u.esc(String(x.mac || '').toUpperCase()) + '" placeholder="AA:BB:CC:DD:EE:FF">' +
      '<span class="hint" id="dvDMacHint">' + macHint + '</span></div>' +
      '<div class="f wide"><label>Тип</label><input data-d="role" list="dvDTypes" value="' + u.esc(x.role || '') + '" placeholder="выберите или впишите новый">' +
      '<datalist id="dvDTypes">' + typeList().map(function (t) { return '<option value="' + u.esc(t) + '">'; }).join('') + '</datalist>' +
      '<span class="hint">новый тип сохранится в общий справочник</span></div>' +
      '<div class="f"><label>Где подключено</label><input data-d="port" value="' + u.esc(x.port) + '"></div>' +
      '<div class="f"><label>Сегмент</label><select data-d="seg" data-tip="seg:' + x.seg + '">' + SEGS.map(function (s) {
        return '<option value="' + s + '" ' + (x.seg === s ? 'selected' : '') + '>' + d.segName(s) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="f"><label>Адресация</label><select data-d="dhcp" data-tip="dhcp:' + x.dhcp + '">' +
      '<option value="static" ' + (x.dhcp === 'static' ? 'selected' : '') + '>статика в устройстве</option>' +
      '<option value="reserve" ' + (x.dhcp === 'reserve' ? 'selected' : '') + '>резервация DHCP</option>' +
      '<option value="dynamic" ' + (x.dhcp === 'dynamic' ? 'selected' : '') + '>динамический</option></select></div>' +
      '<div class="f"><label>Группа шейпера</label><select data-d="tier" data-tip="tier:' + x.tier + '">' + TIERS.map(function (t) {
        return '<option value="' + t + '" ' + (x.tier === t ? 'selected' : '') + '>' + t + '</option>';
      }).join('') + '</select><span class="hint">наведите — балун покажет лимиты и приоритет</span></div>' +
      '<div class="f"><label>CAP · беспроводное</label><div class="sw ' + (x.cap ? 'on' : '') + '" data-dcap data-tip="cap">' +
      '<span>' + (x.cap ? 'виден на вкладке Wi-Fi' : 'только в устройствах') + '</span><i></i></div></div>' +
      '<div class="f"><label>Интернет</label><div class="sw ' + (x.inet ? 'on' : '') + '" data-dinet data-tip="' + (x.inet ? 'inet:on' : 'inet:off') + '">' +
      '<span>' + (x.inet ? 'разрешён' : 'запрещён (No_Inets)') + '</span><i></i></div></div>' +
      '<div class="f wide"><label>Примечание</label><textarea rows="3" data-d="notes">' + u.esc(x.notes) + '</textarea></div>' +
      '</div><div class="hr"></div><b class="fs12">Участие в списках</b><div class="row tight mt">' +
      (inLists.length ? inLists.map(function (n) { return '<span class="bdg" style="--bc:' + d.listDef(n).acc + '" data-tip="list:' + n + '">' + u.esc(n) + '</span>'; }).join('')
        : '<span class="note">не входит ни в один список</span>') + '</div>' +
      '<div class="row tight mt"><select id="dvDList" style="flex:1">' + d.listNames().map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" id="dvDListAdd">Добавить в список</button></div>' +
      '<div class="hr"></div><b class="fs12">Что уйдёт в конфиг</b>' +
      '<div class="codebox mt" style="max-height:220px;border:1px solid var(--line);border-radius:9px"><pre>' + u.hl(snip.join('\n')) + '</pre></div></div>' +
      '<div class="drawer-f"><button class="btn d" id="dvDDel">Удалить</button><span class="sp"></span>' +
      '<button class="btn g" id="dvDDup">Дублировать</button><button class="btn p" data-close>Готово</button></div></div>');

    var mi = u.$('#dvDMac');
    if (mi) mi.oninput = function (ev) {
      var old = mi.value, caret = mi.selectionStart == null ? old.length : mi.selectionStart;
      var before = macHex(old.slice(0, caret)).length;
      var next = macFormat(macHex(old));
      if (next !== old) {
        mi.value = next;
        var ins = !ev || !ev.inputType || ev.inputType.indexOf('insert') === 0;
        var p = caretFromHex(next, before, ins);
        try { mi.setSelectionRange(p, p); } catch (e) {}
      }
      var stt = macState(mi.value);
      mi.classList.remove('invalid', 'partial', 'rand');
      if (stt === 'partial') mi.classList.add('partial');
      else if (stt === 'rand') mi.classList.add('rand');
      var hh = u.$('#dvDMacHint');
      if (hh) hh.textContent = stt === 'empty' ? 'нужен для резервации DHCP' : stt === 'partial' ? macHex(mi.value).length + ' из 12 символов'
        : stt === 'rand' ? 'локально администрируемый — вероятно, рандомизация' : 'формат корректен';
    };
    u.$$('[data-d]').forEach(function (inp) {
      inp.onchange = function () {
        var f = inp.getAttribute('data-d'), val = inp.value.trim();
        if (f === 'mac') {
          var hex = macHex(val);
          if (hex.length && hex.length !== 12) { GC.ui.toast('MAC должен содержать 12 hex-символов', 'bad'); inp.value = String(x.mac || '').toUpperCase(); return; }
          val = macFormat(hex);
        }
        if (f === 'ip' && val && !u.isIP(val)) { GC.ui.toast('Нужен корректный IP', 'bad'); inp.value = x.ip; return; }
        if (f === 'name' && !val) { GC.ui.toast('Имя не может быть пустым', 'bad'); inp.value = x.name; return; }
        if (f === 'role' && val) addType(val);
        mutate(function () { x[f] = val; }, 'Изменено: ' + x.name);
        refreshTypeList(); drawer(id);
      };
    });
    var dc = u.$('[data-dcap]');
    if (dc) dc.onclick = function () {
      mutate(function () { x.cap = !x.cap; }, x.cap ? 'Убрано с вкладки Wi-Fi' : 'Показывается на вкладке Wi-Fi');
      drawer(id);
    };
    var di = u.$('[data-dinet]');
    if (di) di.onclick = function () { mutate(function () { x.inet = !x.inet; }, x.inet ? 'Интернет запрещён' : 'Интернет разрешён'); drawer(id); };
    u.$('#dvDListAdd').onclick = function () {
      var n = u.$('#dvDList').value;
      mutate(function () {
        GC.P.lists[n] = GC.P.lists[n] || [];
        if (!GC.P.lists[n].some(function (e) { return e.v === x.ip; })) GC.P.lists[n].push({ id: u.uid(), v: x.ip, n: x.name });
      }, 'Добавлено в ' + n);
      drawer(id);
    };
    u.$('#dvDDel').onclick = function () {
      var cp = u.clone(x);
      mutate(function () {
        GC.P.devices = GC.P.devices.filter(function (v) { return v.id !== id; });
        if (_draft) _draft = _draft.filter(function (i) { return i !== id; });
        if (GC.P.deviceOrder) GC.P.deviceOrder = GC.P.deviceOrder.filter(function (i) { return i !== id; });
        T().sel.delete(id);
      }, 'Устройство удалено', 'warn');
      GC.ui.closeDrawer();
      GC.ui.toast('Удалено: ' + cp.name, 'warn', { label: 'Вернуть', fn: function () { mutate(function () { GC.P.devices.push(cp); }, 'Восстановлено'); } });
    };
    u.$('#dvDDup').onclick = function () {
      var cp = u.clone(x); cp.id = u.uid(); cp.name = x.name + ' (копия)'; cp.mac = '';
      var used = {}; GC.P.devices.forEach(function (v) { used[v.ip] = 1; });
      var n = 20; while (n < 250 && used[u.swapNet('192.168.0.' + n, GC.P.settings.officeNet)]) n++;
      cp.ip = u.swapNet('192.168.0.' + n, GC.P.settings.officeNet);
      mutate(function () { GC.P.devices.unshift(cp); if (_draft) _draft.unshift(cp.id); }, 'Дублировано');
      drawer(cp.id);
    };
  }

  function refresh() { if (GC.P.ui.tab === 'devices') refreshRows(); }
  function leave() {
    closePop(); dragEnd(false); _focus = null;
    document.documentElement.classList.remove('dvsel');
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
  }

  GC.views.devices = { render: render, bind: bind, refresh: refresh, leave: leave, add: addDevice };
})();