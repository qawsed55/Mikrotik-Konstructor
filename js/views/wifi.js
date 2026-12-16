/* =====================================================================
   Wi-Fi — представление устройств с флагом CAP.
   Отдельной таблицы нет: правки уходят в устройство, дубликаты общие.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  var TIERS = ['TRUSTED', 'DEF', 'LOW', 'PRIO', 'VOICE'];
  var SORTS = [
    { k: 'name', n: 'По имени' }, { k: 'mac', n: 'По MAC' },
    { k: 'ip', n: 'По IP' }, { k: 'tier', n: 'По группе' }
  ];
  var ICON = {
    search: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
    clr: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    filt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>'
  };
  var _dup = { ip: {}, mac: {} };
  var _raf = 0;

  function st() {
    if (!GC.P.ui.wf || typeof GC.P.ui.wf !== 'object') GC.P.ui.wf = {};
    var s = GC.P.ui.wf;
    if (s.q == null) s.q = '';
    if (s.tier == null) s.tier = '';
    if (s.sort == null) s.sort = 'name';
    if (s.dir == null) s.dir = 1;
    if (s.dup == null) s.dup = '';
    if (!s.sel) s.sel = [];
    return s;
  }
  function selSet() { return new Set(st().sel); }
  function saveSel(set) { st().sel = Array.from(set); }
  function byId(id) { return GC.P.devices.find(function (x) { return x.id === id; }); }
  function computeDup() { _dup = GC.data.dupIndex(); }
  function dupInfo(x) { return GC.data.dupInfo(x, _dup); }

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
  function mask(inp, ev) {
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
    var s = macState(inp.value);
    inp.classList.remove('invalid', 'partial', 'rand');
    if (s === 'partial') inp.classList.add('partial');
    else if (s === 'rand') inp.classList.add('rand');
    var b = inp.parentElement && inp.parentElement.querySelector('.macb');
    if (b) {
      if (s === 'rand') { b.textContent = 'случ.'; b.style.display = ''; }
      else if (s === 'partial') { b.textContent = macHex(inp.value).length + '/12'; b.style.display = ''; }
      else b.style.display = 'none';
    }
  }

  function sortVal(x, k) {
    if (k === 'ip') return u.ipn(x.ip);
    if (k === 'mac') return String(x.mac || '').toUpperCase();
    if (k === 'tier') return TIERS.indexOf(x.tier);
    return String(x.name || '').toLowerCase();
  }
  function rows() {
    var s = st(), q = s.q.trim().toLowerCase();
    var out = GC.data.capDevices().filter(function (x) {
      if (s.tier && x.tier !== s.tier) return false;
      if (s.dup === 'on' && !dupInfo(x).any) return false;
      if (q) {
        var hay = (x.name + ' ' + x.ip + ' ' + x.mac + ' ' + x.tier + ' ' + (x.role || '') + ' ' + x.notes).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    out.sort(function (a, b) {
      var va = sortVal(a, s.sort), vb = sortVal(b, s.sort);
      return (va > vb ? 1 : va < vb ? -1 : 0) * s.dir;
    });
    return out;
  }
  function twins() {
    var s = st(), out = {}, sel = selSet();
    if (s.dup !== 'on' || !sel.size) return out;
    sel.forEach(function (id) {
      var x = byId(id); if (!x) return;
      var inf = dupInfo(x);
      [inf.ip, inf.mac].forEach(function (g) {
        if (!g) return;
        g.forEach(function (i) { if (!sel.has(i)) out[i] = 1; });
      });
    });
    return out;
  }

  function mutate(fn, msg, kind) {
    GC.store.snap(); fn(); GC.data.sync(); GC.store.mark(); refresh();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }

  function aclPreview() {
    var S = GC.P.settings;
    var L = ['/caps-man access-list'];
    GC.data.capDevices().forEach(function (x) {
      if (!u.isMac(x.mac)) return;
      L.push('add action=accept mac-address=' + x.mac.toUpperCase() + ' ssid-regexp="^' + S.officeSsid + '$" comment="' +
        String(x.name + ' · ' + x.tier).replace(/["\\]/g, "'") + '"');
    });
    L.push('add action=reject ssid-regexp="^' + S.officeSsid + '$" disabled=' + (GC.P.policy.wanAclReject ? 'no' : 'yes') +
      ' comment="[ACL] запрет прочим в офисном SSID"');
    if (L.length === 2) L.splice(1, 0, '# беспроводных устройств пока нет — отметьте CAP в устройствах');
    return L.join('\n');
  }

  function rowHtml(x, sel) {
    var inf = dupInfo(x), cls = [];
    if (sel.has(x.id)) cls.push('sel');
    if (inf.ip) cls.push('dupip');
    if (inf.mac) cls.push('dupmac');
    var ms = macState(x.mac), mb = '';
    if (ms === 'rand') mb = '<span class="macb" data-tip="randMac">случ.</span>';
    else if (ms === 'partial') mb = '<span class="macb">' + macHex(x.mac).length + '/12</span>';
    var tierCls = x.tier === 'VOICE' ? 'mag' : x.tier === 'TRUSTED' ? 'ok' : x.tier === 'LOW' ? 'warn' : x.tier === 'PRIO' ? '' : 'mut';
    var t = d.tierOf(x.tier);
    var acl = u.isMac(x.mac)
      ? '<span class="bdg ok" data-tip="cap">в списке</span>'
      : '<span class="bdg bad" data-tip="cap">нет MAC</span>';
    return '<tr data-id="' + x.id + '" class="' + cls.join(' ') + '">' +
      '<td><input type="checkbox" data-sel="' + x.id + '" ' + (sel.has(x.id) ? 'checked' : '') + '></td>' +
      '<td class="c-mac"><div class="cw"><input class="din m" data-f="mac" maxlength="17" spellcheck="false" autocomplete="off" ' +
      'value="' + u.esc(String(x.mac || '').toUpperCase()) + '" placeholder="AA:BB:CC:DD:EE:FF">' + mb +
      (inf.mac ? '<span class="dupb mac" data-tip="dupMac" title="Одинаковый MAC у ' + inf.mac.length + ' записей">×' + inf.mac.length + '</span>' : '') + '</div></td>' +
      '<td class="c-name"><div class="cw"><input class="din" data-f="name" value="' + u.esc(x.name) + '" placeholder="владелец или устройство"></div></td>' +
      '<td class="c-tier"><select class="din tiersel" data-f="tier" data-tip="tier:' + x.tier + '">' +
      TIERS.map(function (k) { return '<option value="' + k + '" ' + (x.tier === k ? 'selected' : '') + '>' + k + '</option>'; }).join('') + '</select></td>' +
      '<td class="c-lim mono fs11 dim">' + t.cap + ' / ' + Math.max(1, Math.round(t.cap / 2)) + ' Мбит</td>' +
      '<td class="c-ip"><div class="cw"><input class="din m" data-f="ip" value="' + u.esc(x.ip) + '" placeholder="0.0.0.0">' +
      (inf.ip ? '<span class="dupb" data-tip="dupIp" title="Одинаковый IP у ' + inf.ip.length + ' записей">×' + inf.ip.length + '</span>' : '') + '</div></td>' +
      '<td>' + acl + '</td>' +
      '<td><span class="bdg ' + tierCls + '" data-tip="tier:' + x.tier + '">' + u.esc(x.tier) + '</span></td>' +
      '<td class="c-note fs11 mut">' + u.esc(x.notes || '') + '</td>' +
      '<td><div class="cw">' +
      '<button class="dvrowbtn" data-open="' + x.id + '" title="Карточка устройства">→</button>' +
      '<button class="dvrowbtn" data-uncap="' + x.id + '" title="Снять флаг CAP — устройство останется в общем списке">×</button>' +
      '</div></td></tr>';
  }

  function render() {
    st(); GC.data.sync(); computeDup();
    var s = st(), list = rows(), sel = selSet();
    var caps = GC.data.capDevices();
    var rnd = caps.filter(function (x) { return u.isRandomMac(x.mac); }).length;
    var noMac = caps.filter(function (x) { return !u.isMac(x.mac); }).length;
    var dupN = caps.filter(function (x) { return dupInfo(x).any; }).length;

    var body = list.length ? list.map(function (x) { return rowHtml(x, sel); }).join('')
      : '<tr><td colspan="10"><div class="empty">' +
        (caps.length ? 'Ничего не найдено. Сбросьте фильтры.'
          : 'Беспроводных устройств пока нет. Отметьте флаг CAP в таблице устройств — запись появится здесь. Или добавьте новое кнопкой «+ Wi-Fi клиент».') +
        '</div></td></tr>';

    var apRows = GC.P.caps.length ? GC.P.caps.map(function (c) {
      return '<div class="wfap"><b>' + u.esc(c.identity) + '</b>' +
        '<span class="mono fs11 dim">' + u.esc(c.ip) + '</span>' +
        '<span class="bdg ok">канал ' + c.ch + ' · ' + (2407 + c.ch * 5) + ' МГц</span>' +
        '<span class="fs11 mut">' + u.esc(c.role) + '</span></div>';
    }).join('') : '<div class="note">Точки доступа не заданы. Добавьте их в разделе «Сеть» → «Точки доступа CAPsMAN».</div>';

    var bulk = sel.size ? '<div class="dvbulk" id="wfBulk"><span class="cnt">Выбрано: ' + sel.size + '</span>' +
      '<select id="wfBTier"><option value="">→ группа…</option>' + TIERS.map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" id="wfBTrusted">Сделать доверенными</button>' +
      '<button class="btn sm" id="wfBLow">Прижать до LOW</button>' +
      '<button class="btn sm d" id="wfBUncap">Снять CAP</button>' +
      '<button class="btn sm g" id="wfBClear">Готово</button></div>' : '';

    return '<div class="dvdeck">' +
      '<div class="dvsearch">' + ICON.search +
      '<input id="wfQ" placeholder="Поиск: MAC, имя, IP, группа" value="' + u.esc(s.q) + '">' +
      (s.q ? '<button class="cl" id="wfQClr" title="Очистить">' + ICON.clr + '</button>' : '') + '</div>' +
      '<select id="wfTier" title="Группа шейпера"><option value="">Все группы</option>' +
      TIERS.map(function (t) { return '<option value="' + t + '" ' + (s.tier === t ? 'selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
      '<div class="dvsortwrap"><select id="wfSort" title="Сортировка">' +
      SORTS.map(function (x) { return '<option value="' + x.k + '" ' + (s.sort === x.k ? 'selected' : '') + '>' + x.n + '</option>'; }).join('') +
      '</select><button class="dvdir" id="wfDir" title="Направление">' + (s.dir > 0 ? '↑' : '↓') + '</button></div>' +
      '<button class="dvdup ' + (s.dup === 'on' ? 'on' : '') + '" id="wfDup" data-tip="dupFilter">' + ICON.filt + 'Дубли<em>' + dupN + '</em></button>' +
      '<div class="dvsep"></div>' +
      '<button class="btn sm p" id="wfAdd">+ Wi-Fi клиент</button>' +
      '<button class="btn sm g" id="wfPaste">Вставить</button>' +
      '<button class="btn sm g" id="wfCsv">CSV</button>' +
      '<button class="btn sm g" id="wfAll">Все устройства</button>' +
      '</div>' +

      '<div class="grid g4 mb">' +
      '<div class="stat" style="--acc:var(--lime)"><b>' + caps.length + '</b><span>беспроводных</span><small>флаг CAP в устройствах</small></div>' +
      '<div class="stat" style="--acc:var(--cyan)"><b>' + caps.filter(function (x) { return x.tier === 'TRUSTED'; }).length + '</b><span>без шейпера</span><small>группа TRUSTED · до ' + d.tierOf('TRUSTED').cap + ' Мбит</small></div>' +
      '<div class="stat" style="--acc:var(--amber)"><b>' + rnd + '</b><span>случайных MAC</span><small>отключите рандомизацию на устройствах</small></div>' +
      '<div class="stat" style="--acc:' + (dupN ? 'var(--red)' : 'var(--lime)') + '"><b>' + dupN + '</b><span>в конфликтах</span><small>' +
      (noMac ? noMac + ' без MAC · ' : '') + 'считается по всем устройствам</small></div>' +
      '</div>' +

      '<div class="card dvtable" id="wfCard"><div class="card-h"><h3>Беспроводные клиенты</h3>' +
      '<span class="sub">показано ' + list.length + ' из ' + caps.length + ' · правка уходит в устройство</span>' +
      '<span class="pill mono">SSID ' + u.esc(GC.P.settings.officeSsid) + '</span></div>' +
      '<div class="dvscroll" id="wfScroll"><div class="dvinner">' +
      '<table><thead><tr>' +
      '<th style="width:30px"><div class="hcell"><input type="checkbox" id="wfSelAll"></div></th>' +
      '<th class="c-mac"><div class="hcell"><span class="hlabel">MAC</span></div></th>' +
      '<th class="c-name"><div class="hcell"><span class="hlabel">Имя / владелец</span></div></th>' +
      '<th class="c-tier"><div class="hcell"><span class="hlabel">Группа</span></div></th>' +
      '<th style="width:104px"><div class="hcell"><span class="hlabel">Лимит</span></div></th>' +
      '<th class="c-ip"><div class="hcell"><span class="hlabel">IP</span></div></th>' +
      '<th style="width:92px"><div class="hcell"><span class="hlabel" data-tip="cap">access-list</span></div></th>' +
      '<th style="width:78px"><div class="hcell"><span class="hlabel">Приоритет</span></div></th>' +
      '<th><div class="hcell"><span class="hlabel">Примечание</span></div></th>' +
      '<th style="width:60px"><div class="hcell"></div></th>' +
      '</tr></thead><tbody id="wfBody">' + body + '</tbody></table>' +
      '</div></div>' +
      '<div class="dvfoot">Wi-Fi в той же подсети, что и проводные устройства, поэтому дубликаты IP и MAC считаются по общему списку. ' +
      'Красная ячейка IP и янтарная MAC — реальное совпадение. В режиме дублей отметка строки подсвечивает двойников.</div>' +
      '</div>' +

      '<div class="grid g2 mt">' +
      '<div class="card"><div class="card-h"><h3>Точки доступа</h3>' +
      '<span class="sub">контроллер на RB951G, каналы разнесены</span>' +
      '<button class="btn sm g" id="wfNet">Настроить</button></div>' +
      '<div class="card-b"><div class="wfaps">' + apRows + '</div>' +
      '<div class="note mt">Офисный SSID раздаётся локально, гостевой — туннелем до контроллера. ' +
      'На каждой точке прописан локальный профиль: при недоступности контроллера Wi-Fi продолжает работать.</div></div></div>' +
      '<div class="card"><div class="card-h"><h3>Что уйдёт в CAPsMAN</h3>' +
      '<span class="sub">access-list офисного SSID</span>' +
      '<button class="btn sm g" id="wfCopyAcl">Скопировать</button></div>' +
      '<div class="card-b tight"><div class="codebox" style="max-height:300px"><pre id="wfAcl">' + u.hl(aclPreview()) + '</pre></div>' +
      '<div class="note mt">Запрет прочим включается в разделе «Доступы» после заполнения списка MAC. ' +
      'До этого офисный SSID пускает любого, кто знает пароль.</div></div></div>' +
      '</div>' + bulk;
  }

  function refresh() {
    var body = u.$('#wfBody');
    if (!body) { GC.ui.renderView(); return; }
    computeDup();
    var list = rows(), sel = selSet(), tw = twins();
    body.innerHTML = list.length ? list.map(function (x) { return rowHtml(x, sel); }).join('')
      : '<tr><td colspan="10"><div class="empty">Ничего не найдено. Сбросьте фильтры или добавьте клиента.</div></td></tr>';
    u.$$('#wfBody tr[data-id]').forEach(function (tr) { tr.classList.toggle('twin', !!tw[tr.getAttribute('data-id')]); });
    var all = u.$('#wfSelAll');
    if (all) all.checked = list.length > 0 && list.every(function (x) { return sel.has(x.id); });
    var acl = u.$('#wfAcl'); if (acl) acl.innerHTML = u.hl(aclPreview());
    var old = u.$('#wfBulk'); if (old) old.remove();
    var caps = GC.data.capDevices();
    var dupN = caps.filter(function (x) { return dupInfo(x).any; }).length;
    var dupBtn = u.$('#wfDup');
    if (dupBtn) {
      dupBtn.classList.toggle('on', st().dup === 'on');
      var em = dupBtn.querySelector('em'); if (em) em.textContent = dupN;
    }
    if (sel.size) {
      var view = u.$('#view');
      var html = '<div class="dvbulk" id="wfBulk"><span class="cnt">Выбрано: ' + sel.size + '</span>' +
        '<select id="wfBTier"><option value="">→ группа…</option>' + TIERS.map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</select>' +
        '<button class="btn sm" id="wfBTrusted">Сделать доверенными</button>' +
        '<button class="btn sm" id="wfBLow">Прижать до LOW</button>' +
        '<button class="btn sm d" id="wfBUncap">Снять CAP</button>' +
        '<button class="btn sm g" id="wfBClear">Готово</button></div>';
      var t = document.createElement('div'); t.innerHTML = html;
      view.appendChild(t.firstChild);
      bindBulk();
    }
    document.documentElement.classList.toggle('dvsel', sel.size > 0);
    u.$$('#wfBody .din[data-f="mac"]').forEach(function (i) { mask(i, null); });
    GC.ui.renderTabs();
  }
  function schedule() {
    if (_raf) cancelAnimationFrame(_raf);
    _raf = requestAnimationFrame(function () { _raf = 0; refresh(); });
  }

  function commit(id, field, raw, inp) {
    var x = byId(id); if (!x) return;
    var val = String(raw == null ? '' : raw).trim();
    if (field === 'mac') {
      var hex = macHex(val), f = macFormat(hex);
      if ((x.mac || '').toUpperCase() === f) return;
      if (hex.length && hex.length !== 12) {
        GC.ui.toast('MAC должен содержать 12 hex-символов', 'bad');
        inp.value = String(x.mac || '').toUpperCase(); mask(inp, null); return;
      }
      mutate(function () { x.mac = f; },
        _dup.mac[f] ? 'Дубликат MAC ' + f : f ? 'MAC сохранён' : 'MAC очищен',
        _dup.mac[f] ? 'warn' : 'ok');
      return;
    }
    if (field === 'ip') {
      if (x.ip === val) return;
      if (val && !u.isIP(val)) { GC.ui.toast('Нужен корректный IP', 'bad'); inp.value = x.ip; return; }
      mutate(function () { x.ip = val; if (val && x.dhcp === 'dynamic') x.dhcp = 'reserve'; },
        _dup.ip[val] ? 'Дубликат IP ' + val : 'IP сохранён', _dup.ip[val] ? 'warn' : 'ok');
      return;
    }
    if (field === 'name') {
      if (!val) { GC.ui.toast('Имя не может быть пустым', 'bad'); inp.value = x.name; return; }
      if (x.name === val) return;
      GC.store.snap(); x.name = val; GC.data.sync(); GC.store.mark(); refresh();
      GC.store.tick(650, .03); return;
    }
    if (field === 'tier') {
      if (x.tier === val) return;
      mutate(function () { x.tier = val; }, x.name + ': группа ' + val);
      return;
    }
  }

  function addClient() {
    var id = u.uid(), used = {};
    GC.P.devices.forEach(function (x) { used[x.ip] = 1; });
    var free = '';
    for (var i = 20; i <= 250; i++) {
      var ip = u.swapNet('192.168.0.' + i, GC.P.settings.officeNet);
      if (!used[ip]) { free = ip; break; }
    }
    mutate(function () {
      GC.P.devices.unshift(GC.model.blankDevice({
        id: id, name: 'Wi-Fi клиент', ip: free, role: 'Wi-Fi клиент',
        seg: 'office', tier: 'DEF', cap: true, dhcp: 'reserve'
      }));
    }, 'Беспроводное устройство добавлено');
    var wrap = u.$('#wfScroll'); if (wrap) wrap.scrollTop = 0;
    var inp = u.$('#wfBody tr[data-id="' + id + '"] .din[data-f="mac"]');
    if (inp) { inp.focus(); inp.select(); }
  }

  function pasteModal() {
    GC.ui.openModal('<div class="card-h"><h3>Вставить беспроводные клиенты</h3>' +
      '<span class="sub">одна строка — одно устройство</span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div><div class="card-b">' +
      '<div class="f"><label>Текст</label><textarea id="wfPs" rows="10" placeholder="' +
      u.esc('AA:BB:CC:DD:EE:FF ; TRUSTED ; Ноутбук Петрова ; 192.168.11.57\n11:22:33:44:55:66 ; DEF ; Телефон Сидорова') + '"></textarea>' +
      '<span class="hint">MAC ; группа (TRUSTED|DEF|LOW|PRIO|VOICE) ; имя ; IP. Пустые поля можно опускать. ' +
      'Если MAC или IP уже есть в устройствах, запись будет объединена и помечена CAP.</span></div>' +
      '<div class="row mt"><button class="btn g sm" id="wfPsDemo">Пример</button><span class="sp"></span>' +
      '<button class="btn p" id="wfPsOk">Разобрать и добавить</button></div><div id="wfPsRep" class="mt"></div></div>');
    u.$('#wfPsDemo').onclick = function () {
      u.$('#wfPs').value = 'AA:BB:CC:DD:EE:FF ; TRUSTED ; Ноутбук Петрова ; 192.168.11.57\n11:22:33:44:55:66 ; DEF ; Телефон Сидорова';
    };
    u.$('#wfPsOk').onclick = function () {
      var lines = u.$('#wfPs').value.split(/\r?\n/).map(function (s) { return s.trim(); })
        .filter(function (s) { return s && s.charAt(0) !== '#'; });
      var added = 0, merged = 0, bad = [];
      GC.store.snap();
      lines.forEach(function (l, i) {
        var p = l.split(/[;\t]/).map(function (s) { return s.trim(); });
        var mac = macFormat(macHex(p[0]));
        if (!u.isMac(mac)) { bad.push((i + 1) + ': нет MAC'); return; }
        var tier = TIERS.indexOf(p[1]) >= 0 ? p[1] : 'DEF';
        var name = p[2] || 'Wi-Fi клиент';
        var ip = u.isIP(p[3]) ? p[3] : '';
        var hit = GC.P.devices.find(function (x) { return String(x.mac).toUpperCase() === mac; });
        if (!hit && ip) hit = GC.P.devices.find(function (x) { return x.ip === ip; });
        if (hit) {
          hit.cap = true; hit.mac = mac;
          if (tier !== 'DEF') hit.tier = tier;
          if (p[2]) hit.name = name;
          if (ip) hit.ip = ip;
          if (!hit.role) hit.role = 'Wi-Fi клиент';
          merged++;
        } else {
          GC.P.devices.push(GC.model.blankDevice({
            name: name, ip: ip, mac: mac, role: 'Wi-Fi клиент', seg: 'office',
            tier: tier, cap: true, dhcp: ip ? 'reserve' : 'dynamic'
          }));
          added++;
        }
      });
      GC.data.sync(); GC.store.mark(); refresh();
      u.$('#wfPsRep').innerHTML = '<div class="vlist">' +
        '<div class="vitem info"><div class="vi">✓</div><div class="vt"><b>Добавлено ' + added + ' · объединено ' + merged + '</b>' +
        (bad.length ? '<span class="dim">Пропущено: ' + u.esc(bad.slice(0, 6).join('; ')) + '</span>' : '') + '</div></div></div>';
      GC.ui.toast('Добавлено ' + added + ', объединено ' + merged, bad.length ? 'warn' : 'ok');
      GC.store.tick(880);
    };
  }

  function bind() {
    st();
    var s = st();
    var q = u.$('#wfQ');
    if (q) q.oninput = u.debounce(function () { s.q = q.value; GC.store.mark(); schedule(); }, 120);
    var qc = u.$('#wfQClr');
    if (qc) qc.onclick = function () { s.q = ''; if (q) q.value = ''; GC.store.mark(); GC.ui.renderView(); };
    var tf = u.$('#wfTier');
    if (tf) tf.onchange = function () { s.tier = tf.value; GC.store.mark(); refresh(); };
    var ss = u.$('#wfSort');
    if (ss) ss.onchange = function () { s.sort = ss.value; GC.store.mark(); refresh(); };
    var dir = u.$('#wfDir');
    if (dir) dir.onclick = function () { s.dir *= -1; dir.textContent = s.dir > 0 ? '↑' : '↓'; GC.store.mark(); refresh(); };
    var dup = u.$('#wfDup');
    if (dup) dup.onclick = function () {
      s.dup = s.dup === 'on' ? '' : 'on';
      GC.store.mark(); refresh();
      GC.ui.toast(s.dup ? 'Показаны только дубликаты. Отметьте строку — двойники подсветятся' : 'Фильтр дублей выключен');
    };
    var add = u.$('#wfAdd'); if (add) add.onclick = addClient;
    var paste = u.$('#wfPaste'); if (paste) paste.onclick = pasteModal;
    var all = u.$('#wfAll');
    if (all) all.onclick = function () { GC.P.ui.tab = 'devices'; GC.tState.col.cap = 'да'; GC.store.mark(); GC.ui.render(); };
    var net = u.$('#wfNet');
    if (net) net.onclick = function () { GC.P.ui.tab = 'network'; GC.store.mark(); GC.ui.render(); };
    var cp = u.$('#wfCopyAcl'); if (cp) cp.onclick = function () { u.copy(aclPreview()); };
    var csv = u.$('#wfCsv');
    if (csv) csv.onclick = function () {
      var list = rows();
      var data = [['MAC', 'Имя', 'Группа', 'IP', 'Лимит Мбит', 'Дубль IP', 'Дубль MAC', 'Примечание']];
      list.forEach(function (x) {
        var i = dupInfo(x), t = d.tierOf(x.tier);
        data.push([x.mac, x.name, x.tier, x.ip, t.cap + '/' + Math.max(1, Math.round(t.cap / 2)),
          i.ip ? 'ДА' : '', i.mac ? 'ДА' : '', x.notes]);
      });
      u.dlText('wifi.csv', u.csv(data));
      GC.ui.toast('Выгружено строк: ' + list.length, 'ok');
    };
    var sa = u.$('#wfSelAll');
    if (sa) sa.onclick = function () {
      var set = selSet();
      rows().forEach(function (x) { if (sa.checked) set.add(x.id); else set.delete(x.id); });
      saveSel(set); refresh();
    };

    var card = u.$('#wfCard');
    if (card) {
      card.addEventListener('click', function (e) {
        var open = e.target.closest('[data-open]');
        if (open) { GC.views.devices.render; GC.P.ui.tab = 'devices'; GC.store.mark(); GC.ui.render(); return; }
        var un = e.target.closest('[data-uncap]');
        if (un) {
          var x = byId(un.getAttribute('data-uncap'));
          if (x) {
            mutate(function () { x.cap = false; }, x.name + ': убрано с вкладки Wi-Fi', 'warn');
            GC.ui.toast('Устройство осталось в общем списке', 'warn', {
              label: 'Вернуть', fn: function () { mutate(function () { x.cap = true; }, 'Возвращено на вкладку Wi-Fi'); }
            });
          }
          return;
        }
        if (e.target.closest('input,button,select')) return;
        var tr = e.target.closest('tr[data-id]');
        if (tr) {
          var set = selSet(), id = tr.getAttribute('data-id');
          if (set.has(id)) set.delete(id); else set.add(id);
          saveSel(set); refresh();
        }
      });
      card.addEventListener('change', function (e) {
        var sel = e.target.closest('[data-sel]');
        if (sel) {
          var set = selSet(), id = sel.getAttribute('data-sel');
          if (sel.checked) set.add(id); else set.delete(id);
          saveSel(set); refresh(); return;
        }
        var inp = e.target.closest('.din');
        if (inp) {
          var tr = inp.closest('tr[data-id]');
          if (tr) commit(tr.getAttribute('data-id'), inp.getAttribute('data-f'), inp.value, inp);
        }
      });
      card.addEventListener('input', function (e) {
        var inp = e.target.closest('.din[data-f="mac"]');
        if (inp) mask(inp, e);
      });
      card.addEventListener('keydown', function (e) {
        var inp = e.target.closest('.din'); if (!inp) return;
        var tr = inp.closest('tr[data-id]'); if (!tr) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          commit(tr.getAttribute('data-id'), inp.getAttribute('data-f'), inp.value, inp);
        } else if (e.key === 'Escape') {
          var x = byId(tr.getAttribute('data-id'));
          var f = inp.getAttribute('data-f');
          if (x) {
            inp.value = f === 'mac' ? String(x.mac || '').toUpperCase() : (x[f] || '');
            if (f === 'mac') mask(inp, null);
          }
          inp.blur();
        }
      });
    }
    bindBulk();
    u.$$('#wfBody .din[data-f="mac"]').forEach(function (i) { mask(i, null); });
    document.documentElement.classList.toggle('dvsel', selSet().size > 0);
  }

  function bindBulk() {
    function setTier(v, msg) {
      var set = selSet();
      GC.store.snap();
      GC.P.devices.forEach(function (x) { if (set.has(x.id)) x.tier = v; });
      saveSel(new Set());
      GC.data.sync(); GC.store.mark(); refresh();
      GC.ui.toast(msg, 'ok'); GC.store.tick(700);
    }
    var t = u.$('#wfBTier');
    if (t) t.onchange = function () { if (t.value) setTier(t.value, 'Группа ' + t.value + ' применена'); };
    var tr = u.$('#wfBTrusted');
    if (tr) tr.onclick = function () { setTier('TRUSTED', 'Клиенты сделаны доверенными — без шейпера'); };
    var lo = u.$('#wfBLow');
    if (lo) lo.onclick = function () { setTier('LOW', 'Клиенты прижаты до LOW'); };
    var un = u.$('#wfBUncap');
    if (un) un.onclick = function () {
      var set = selSet(), names = [];
      GC.store.snap();
      GC.P.devices.forEach(function (x) { if (set.has(x.id)) { x.cap = false; names.push(x.id); } });
      saveSel(new Set());
      GC.data.sync(); GC.store.mark(); refresh();
      GC.ui.toast('Флаг CAP снят у ' + names.length + ' устройств', 'warn', {
        label: 'Вернуть',
        fn: function () {
          GC.store.snap();
          GC.P.devices.forEach(function (x) { if (names.indexOf(x.id) >= 0) x.cap = true; });
          GC.data.sync(); GC.store.mark(); refresh();
          GC.ui.toast('Возвращено на вкладку Wi-Fi', 'ok');
        }
      });
    };
    var cl = u.$('#wfBClear');
    if (cl) cl.onclick = function () { saveSel(new Set()); refresh(); };
  }

  function refreshView() { if (GC.P.ui.tab === 'wifi') refresh(); }
  function leave() {
    document.documentElement.classList.remove('dvsel');
    if (_raf) { cancelAnimationFrame(_raf); _raf = 0; }
  }

  GC.views.wifi = { render: render, bind: bind, refresh: refreshView, leave: leave };
})();