/* =====================================================================
   Вкладка Pi-hole: группы, назначения, готовый скрипт. Обмен файлами.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u, d = GC.d;
  var _sel = new Set(), _raf = 0, _expFile = 'pihole-policy.sh';

  function P() { return GC.ph; }
  function S() { return GC.ph.S(); }
  function byId(id) { return GC.P.devices.find(function (x) { return x.id === id; }); }

  function missing() {
    return '<div class="card"><div class="card-b"><div class="vitem bad"><div class="vi">!</div>' +
      '<div class="vt"><b>Модуль Pi-hole не загружен</b>' +
      '<span class="dim">Проверьте, что файл js/pihole.js лежит на месте и подключён в index.html после js/ui.js.</span>' +
      '</div></div></div></div>';
  }

  function mutate(fn, msg, kind) {
    GC.store.snap(); fn(); GC.store.mark(); refresh();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }
  function full(fn, msg, kind) {
    GC.store.snap(); fn(); GC.store.mark(); GC.ui.renderView();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }

  function stateOf(r, plan) {
    if (!r.ident) return { k: 'none', t: 'нет ID' };
    var op = plan.ops.find(function (o) { return o.ident === r.ident; });
    if (op) return op.kind === 'add' ? { k: 'new', t: 'новый' } : { k: 'chg', t: op.kind === 'del' ? 'снять' : 'изменить' };
    if (r.dbGroups) return { k: 'same', t: 'совпадает' };
    return { k: 'none', t: r.managed ? 'готов' : '—' };
  }

  function dbChips(r) {
    if (!r.dbGroups) return '<span class="note">нет в базе</span>';
    if (!r.dbGroups.length) return '<span class="phchip miss">без групп → Default</span>';
    return '<div class="phchips">' + r.dbGroups.map(function (g) {
      return '<span class="phchip now">' + u.esc(g) + '</span>';
    }).join('') + '</div>';
  }
  function targetChips(r) {
    var s = S();
    if (!r.ident) return '<span class="note">нужен MAC или IP</span>';
    var names = s.groups.map(function (g) { return g.name; });
    r.groups.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    if (!names.length) return '<span class="note">групп нет — нажмите «Группы»</span>';
    return '<div class="phchips">' + names.map(function (n) {
      return '<span class="phchip ' + (r.groups.indexOf(n) >= 0 ? 'on' : '') + '" data-grp="' + u.esc(n) +
        '" data-ident="' + u.esc(r.ident) + '" data-name="' + u.esc(r.name) + '">' + u.esc(n) + '</span>';
    }).join('') + '</div>';
  }

  function rowHtml(r, plan) {
    var p = P(), st = stateOf(r, plan), warns = '';
    if (r.ident && r.mode === 'mac') {
      if (r.device && !p.sameL2(r.device)) warns += '<span class="phwarn" data-tip="ph:l2">MAC вне L2</span>';
      else if (u.isRandomMac(r.ident)) warns += '<span class="phwarn" data-tip="randMac">случ.</span>';
    }
    var segCls = r.seg === 'cnc' ? 'warn' : r.seg === 'guest' ? 'bad' : 'blue';
    return '<tr data-key="' + u.esc(r.key) + '" data-ident="' + u.esc(r.ident || '') + '" class="' + (_sel.has(r.key) ? 'sel' : '') + '">' +
      '<td><input type="checkbox" data-sel="' + u.esc(r.key) + '" ' + (_sel.has(r.key) ? 'checked' : '') + (r.ident ? '' : ' disabled') + '></td>' +
      '<td class="c-phname"><b>' + u.esc(r.name) + '</b>' +
      '<div class="fs11 mut">' + u.esc(r.role || '') + (r.kind === 'db' ? ' · только база' : '') + '</div></td>' +
      '<td class="c-phmac mono fs11" style="color:var(--warm)">' + u.esc(r.ident || '—') + '</td>' +
      '<td>' + (r.kind === 'device'
        ? '<div class="phident" data-tip="ph:ident">' +
          '<button data-mode="mac" data-dev="' + r.deviceId + '" class="' + (r.mode === 'mac' ? 'on' : '') + '"' + (u.isMac(r.device.mac) ? '' : ' disabled') + '>MAC</button>' +
          '<button data-mode="ip" data-dev="' + r.deviceId + '" class="' + (r.mode === 'ip' ? 'on' : '') + '"' + (u.isIP(r.device.ip) ? '' : ' disabled') + '>IP</button></div>'
        : '<span class="bdg mut">' + (r.mode === 'mac' ? 'MAC' : 'IP') + '</span>') + '</td>' +
      '<td>' + (r.seg ? '<span class="bdg ' + segCls + '" data-tip="seg:' + r.seg + '">' + d.segName(r.seg) + '</span>' : '<span class="note">—</span>') + '</td>' +
      '<td class="c-phgrp">' + dbChips(r) + '</td>' +
      '<td class="c-phtgt">' + targetChips(r) + '</td>' +
      '<td><span class="phrowstate ' + st.k + '">' + st.t + '</span>' + (warns ? ' ' + warns : '') + '</td>' +
      '<td><div class="cw">' +
      (r.managed ? '<button class="dvrowbtn" data-drop="' + u.esc(r.ident) + '" title="Убрать из назначений">×</button>' : '') +
      (r.kind === 'db' ? '<button class="dvrowbtn" data-mkdev="' + u.esc(r.ident) + '" title="Создать устройство проекта">+</button>' : '') +
      (r.deviceId ? '<button class="dvrowbtn" data-open="' + r.deviceId + '" title="Открыть устройства">→</button>' : '') +
      '</div></td></tr>';
  }

  function bulkHtml() {
    if (!_sel.size) return '';
    return '<div class="phbulk" id="phBulk"><span class="cnt">Выбрано: ' + _sel.size + '</span>' +
      '<button class="btn sm p" id="phBGroups">Группы для выбранных</button>' +
      '<button class="btn sm d" id="phBClearG">Снять все группы</button>' +
      '<button class="btn sm g" id="phBDrop">Убрать из назначений</button>' +
      '<span class="sp"></span><button class="btn sm g" id="phBNone">Снять выбор</button></div>';
  }

  function statHtml() {
    var s = S(), p = P().plan();
    return '<span>клиентов в работе <b>' + Object.keys(s.clients).length + '</b></span>' +
      '<span>групп <b>' + s.groups.length + '</b></span>' +
      '<span>в базе <b>' + Object.keys(s.db).length + '</b></span>' +
      '<span class="' + (p.ops.length ? 'warn' : 'ok') + '">изменений <b>' + p.ops.length + '</b></span>' +
      '<span class="' + (p.orphan.length ? 'warn' : '') + '">без устройства <b>' + p.orphan.length + '</b></span>' +
      (s.lastRead ? '<span>чтение <b>' + new Date(s.lastRead).toLocaleTimeString('ru-RU') + '</b></span>' : '<span class="warn">ещё не читали</span>');
  }

  function render() {
    if (!P()) return missing();
    var p = P(), s = S(), plan = p.plan(), list = p.rows(), files = p.files();
    var cur = files.find(function (f) { return f.n === _expFile; }) || files[0];
    _expFile = cur.n;
    var text = '';
    try { text = cur.g(); } catch (e) { text = '# Ошибка генерации: ' + (e && e.message || e); }

    var steps = p.help().map(function (h) {
      return '<div class="phstep"><span class="n">' + h.n + '</span><div class="tx">' +
        '<b>' + u.esc(h.t) + '</b><p>' + u.esc(h.d) + '</p>' +
        (h.cmd ? '<code>' + u.esc(h.cmd) + '</code><button class="btn sm g" data-helpcmd="' + h.n + '">Скопировать команду</button>' : '') +
        '</div></div>';
    }).join('');

    var groupRows = s.groups.length ? s.groups.map(function (g) {
      return '<div class="phgroup ' + (g.enabled ? '' : 'off') + '">' +
        '<b data-tip="ph:group">' + u.esc(g.name) + '</b>' +
        '<span class="gd">' + u.esc(g.description || '') + '</span>' +
        '<span class="gid">' + p.groupUsage(g.name) + ' кл.</span>' +
        '<span class="src ' + (g.source === 'db' ? 'remote' : '') + '">' + (g.source === 'db' ? 'из базы' : 'новая') + '</span>' +
        '</div>';
    }).join('') : '<div class="lsempty">Групп пока нет. Нажмите «Группы» и вставьте список — по одной в строке.</div>';

    var planHtml = plan.ops.length ? plan.ops.map(function (o) {
      return '<div class="phop ' + o.kind + '">' +
        '<span class="k">' + (o.kind === 'add' ? 'новый' : o.kind === 'del' ? 'снять' : 'изменить') + '</span>' +
        '<span class="id">' + u.esc(o.ident) + '</span>' +
        '<span class="nm">' + u.esc(o.name) + '</span>' +
        '<span class="gg">' + (o.groups.length ? u.esc(o.groups.join(', ')) : 'без групп') + '</span></div>';
    }).join('') : '<div class="lsempty">Изменений нет. Либо всё совпадает с базой, либо ничего не назначено.</div>';

    var warnHtml = plan.warn.length ? '<div class="hr"></div><div class="vlist">' + plan.warn.slice(0, 10).map(function (w) {
      return '<div class="vitem ' + w.lv + '"><div class="vi">' + (w.lv === 'bad' ? '!' : '?') + '</div>' +
        '<div class="vt"><b>' + u.esc(w.t) + '</b><span class="dim">' + u.esc(w.d) + '</span></div></div>';
    }).join('') + '</div>' : '';

    return '<div class="phdeck">' +
      '<div class="phr">' +
      '<div class="dvsearch" style="max-width:300px">' +
      '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      '<input id="phQ" placeholder="поиск: имя, MAC, IP, группа" value="' + u.esc(s.filter.q) + '"></div>' +
      '<select id="phSeg"><option value="">все сегменты</option>' +
      ['office', 'cnc', 'guest'].map(function (x) { return '<option value="' + x + '" ' + (s.filter.seg === x ? 'selected' : '') + '>' + d.segName(x) + '</option>'; }).join('') + '</select>' +
      '<select id="phSrc"><option value="">все клиенты</option>' +
      '<option value="device" ' + (s.filter.src === 'device' ? 'selected' : '') + '>из проекта</option>' +
      '<option value="db" ' + (s.filter.src === 'db' ? 'selected' : '') + '>есть в базе</option>' +
      '<option value="new" ' + (s.filter.src === 'new' ? 'selected' : '') + '>нет в базе</option></select>' +
      '<div class="dvsortwrap"><select id="phSort">' +
      [['name', 'По имени'], ['ident', 'По идентификатору'], ['groups', 'По числу групп'], ['state', 'По состоянию']]
        .map(function (x) { return '<option value="' + x[0] + '" ' + (s.sort === x[0] ? 'selected' : '') + '>' + x[1] + '</option>'; }).join('') +
      '</select><button class="dvdir" id="phDir" title="Направление">' + (s.dir > 0 ? '↑' : '↓') + '</button></div>' +
      '<span class="sp"></span>' +
      '<button class="btn sm g" id="phGroups">Группы</button>' +
      '<button class="btn sm g" id="phRead">Прочитать</button>' +
      '<button class="btn sm p" id="phBuild">Собрать скрипт</button>' +
      '</div>' +
      '<div class="phr sub">' +
      '<div class="lstog ' + (s.filter.onlyAssigned ? 'on' : '') + '" data-phf="onlyAssigned"><i></i>только назначенные</div>' +
      '<div class="lstog ' + (s.filter.onlyChanged ? 'on' : '') + '" data-phf="onlyChanged"><i></i>только изменения</div>' +
      '<div class="phsep"></div>' +
      '<div class="phstat" id="phStats">' + statHtml() + '</div>' +
      '<span class="sp"></span>' +
      '<button class="btn sm g" id="phCmdRead">Команда чтения</button>' +
      '<button class="btn sm g" id="phCmdApply">Команда применения</button>' +
      '</div></div>' +

      '<div class="card mb"><div class="card-h"><h3>Как пользоваться</h3>' +
      '<span class="sub">обмен только файлами: конструктор не ходит в Pi-hole по сети</span>' +
      '<span class="bdg ok" data-tip="ph:files"><i class="dot"></i>без пароля и прокси</span></div>' +
      '<div class="card-b"><div class="phhelp">' + steps + '</div>' +
      '<div class="note mt">Папка политики на NAS должна быть проброшена в контейнер — это сделал установочный скрипт. ' +
      'Проверить: <code>' + u.esc(p.cmdStatus()) + '</code>. Если файл правили в Windows, прогоните его через <code>tr -d \'\\r\'</code>.</div>' +
      '</div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Контейнер и пути</h3>' +
      '<span class="sub">используются при генерации скриптов</span>' +
      '<button class="btn sm g" id="phStatus">Проверить</button></div>' +
      '<div class="card-b"><div class="fgrid">' +
      '<div class="f"><label>Имя контейнера</label><input type="text" id="phContainer" class="mono" value="' + u.esc(s.container) + '"></div>' +
      '<div class="f"><label>Путь внутри контейнера</label><input type="text" id="phInPath" class="mono" value="' + u.esc(s.containerPath) + '"></div>' +
      '<div class="f wide"><label>Папка политики на NAS</label><input type="text" id="phPath" class="mono" value="' + u.esc(s.nasPath) + '">' +
      '<span class="hint">Она же видна в контейнере как ' + u.esc(s.containerPath) + '. Сюда скрипт положит apply.sh, read.sh и файлы политики.</span></div>' +
      '</div></div></div>' +

      '<div class="card"><div class="card-h"><h3>Группы фильтрации</h3>' +
      '<span class="sub">' + s.groups.length + ' шт · клик по названию в таблице назначает</span>' +
      '<button class="btn sm p" id="phGroups2">Управлять</button></div>' +
      '<div class="card-b"><div class="phgroups">' + groupRows + '</div>' +
      '<div class="note mt">Конструктор назначает клиентов в группы. Сами списки блокировок и их привязку к группам правьте в Pi-hole — ' +
      'ваши базы доменов набор не перезаписывает.</div></div></div>' +
      '</div>' +

      '<div class="card dvtable phtable mb" id="phCard"><div class="card-h"><h3>Клиенты и назначения</h3>' +
      '<span class="sub">показано ' + list.length + '</span></div>' + bulkHtml() +
      '<div class="dvscroll"><div class="dvinner"><table><thead><tr>' +
      '<th style="width:30px"><div class="hcell"><input type="checkbox" id="phSelAll"></div></th>' +
      '<th class="c-phname"><div class="hcell"><span class="hlabel">Клиент</span></div></th>' +
      '<th class="c-phmac"><div class="hcell"><span class="hlabel">Идентификатор</span></div></th>' +
      '<th style="width:96px"><div class="hcell"><span class="hlabel" data-tip="ph:ident">Тип ID</span></div></th>' +
      '<th style="width:84px"><div class="hcell"><span class="hlabel">Сегмент</span></div></th>' +
      '<th class="c-phgrp"><div class="hcell"><span class="hlabel">Сейчас в базе</span></div></th>' +
      '<th class="c-phtgt"><div class="hcell"><span class="hlabel" data-tip="ph:group">Назначить</span></div></th>' +
      '<th style="width:118px"><div class="hcell"><span class="hlabel" data-tip="ph:plan">Состояние</span></div></th>' +
      '<th style="width:78px"><div class="hcell"></div></th>' +
      '</tr></thead><tbody id="phBody">' +
      (list.length ? list.map(function (r) { return rowHtml(r, plan); }).join('')
        : '<tr><td colspan="9"><div class="empty">Ничего не найдено. Снимите фильтры или прочитайте базу.</div></td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="dvfoot">MAC работает только для устройств в подсети Pi-hole (' + u.esc(p.piholeNet()) + '). ' +
      'Для цеха, гостей и VPN переключайте тип ID на IP. Наведение на группу, сегмент или метку показывает пояснение.</div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>План изменений</h3>' +
      '<span class="sub">' + plan.ops.length + ' операций · в скрипт попадает только разница</span>' +
      '<button class="btn sm g" id="phCsv">CSV</button></div>' +
      '<div class="card-b"><div class="phplan" id="phPlan">' + planHtml + '</div>' + warnHtml + '</div></div>' +

      '<div class="card"><div class="card-h"><h3>Списки доменов</h3>' +
      '<span class="sub">по умолчанию выключено</span>' +
      '<div class="lstog ' + (s.includeLists ? 'on' : '') + '" id="phInc"><i></i>включать в набор</div></div>' +
      '<div class="card-b"><div class="fgrid">' +
      [['adlists', 'URL блокировочных списков'], ['allowExact', 'Точные разрешения'], ['denyExact', 'Точные запреты'],
       ['allowRegex', 'Regex-разрешения'], ['denyRegex', 'Regex-запреты']].map(function (x) {
        return '<div class="f' + (x[0] === 'adlists' ? ' wide' : '') + '"><label>' + x[1] + '</label>' +
          '<textarea rows="3" data-phlist="' + x[0] + '" placeholder="по одному в строке">' + u.esc(s.lists[x[0]]) + '</textarea></div>';
      }).join('') +
      '</div><div class="note mt">Включайте, только если хотите вести эти списки из конструктора. Иначе набор пишет лишь groups.txt и clients.txt.</div>' +
      '</div></div>' +
      '</div>' +

      '<div class="card"><div class="card-h"><h3>Экспорт</h3><span class="sub">' + u.esc(cur.t) + '</span>' +
      '<button class="btn sm g" id="phCopy">Копировать</button>' +
      '<button class="btn sm p" id="phDl">Скачать</button></div>' +
      '<div class="codewrap" style="border:0;border-radius:0">' +
      '<div class="files">' + files.map(function (f) {
        return '<div class="file ' + (f.n === cur.n ? 'on' : '') + '" data-phfile="' + u.esc(f.n) + '">' +
          '<div style="min-width:0"><div class="fn">' + u.esc(f.n) + '</div>' +
          '<div class="fs11 mut">' + u.esc(f.t) + '</div></div>' +
          '<span class="fs">' + u.esc(f.n.split('.').pop()) + '</span></div>';
      }).join('') + '</div>' +
      '<div><div class="codebar"><b class="mono fs13">' + u.esc(cur.n) + '</b>' +
      '<span class="bdg mut">' + text.split('\n').length + ' строк</span></div>' +
      '<div class="codebox" style="max-height:440px"><pre>' + u.hl(text) + '</pre></div></div>' +
      '</div></div>';
  }

  /* ---------- обновление ---------- */
  function refresh() {
    if (!P()) return;
    var body = u.$('#phBody');
    if (!body) { GC.ui.renderView(); return; }
    var p = P(), plan = p.plan(), list = p.rows();
    body.innerHTML = list.length ? list.map(function (r) { return rowHtml(r, plan); }).join('')
      : '<tr><td colspan="9"><div class="empty">Ничего не найдено.</div></td></tr>';
    var st = u.$('#phStats'); if (st) st.innerHTML = statHtml();
    var pl = u.$('#phPlan');
    if (pl) {
      pl.innerHTML = plan.ops.length ? plan.ops.map(function (o) {
        return '<div class="phop ' + o.kind + '">' +
          '<span class="k">' + (o.kind === 'add' ? 'новый' : o.kind === 'del' ? 'снять' : 'изменить') + '</span>' +
          '<span class="id">' + u.esc(o.ident) + '</span><span class="nm">' + u.esc(o.name) + '</span>' +
          '<span class="gg">' + (o.groups.length ? u.esc(o.groups.join(', ')) : 'без групп') + '</span></div>';
      }).join('') : '<div class="lsempty">Изменений нет.</div>';
    }
    var all = u.$('#phSelAll');
    if (all) all.checked = list.length > 0 && list.every(function (r) { return _sel.has(r.key); });
    var old = u.$('#phBulk'); if (old) old.remove();
    var h = bulkHtml();
    if (h) {
      var card = u.$('#phCard'), sc = card && card.querySelector('.dvscroll');
      if (card && sc) { var t = document.createElement('div'); t.innerHTML = h; card.insertBefore(t.firstChild, sc); bindBulk(); }
    }
    GC.ui.renderTabs();
  }
  function schedule() {
    if (_raf) cancelAnimationFrame(_raf);
    _raf = requestAnimationFrame(function () { _raf = 0; refresh(); });
  }

  /* ---------- окно чтения ---------- */
  function readModal() {
    var p = P();
    GC.ui.openModal('<div class="card-h"><h3>Прочитать состояние Pi-hole</h3>' +
      '<span class="sub">шаг 1 · выполните команду на NAS и вставьте вывод</span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div><div class="card-b">' +
      '<div class="f mb"><label>Команда</label><div class="keybox"><span>' + u.esc(p.cmdRead()) + '</span>' +
      '<button class="btn sm g" id="phCopyRead">копия</button></div>' +
      '<span class="hint">Строки G — группы, C — клиенты. Прежний формат клиент|комментарий|группа тоже понимается.</span></div>' +
      '<div class="f"><label>Вывод</label><textarea id="phPasteText" rows="12" class="mono" placeholder="G|Office|1|Офис&#10;C|AA:BB:CC:DD:EE:FF|Ноутбук|Office"></textarea></div>' +
      '<div class="row mt"><span class="sp"></span><button class="btn p" id="phPasteOk">Разобрать</button></div>' +
      '<div id="phPasteRep" class="mt"></div></div>');
    u.$('#phCopyRead').onclick = function () { u.copy(p.cmdRead()); };
    u.$('#phPasteOk').onclick = function () {
      var r = p.parseRead(u.$('#phPasteText').value);
      if (!r.clients && !r.groups) {
        u.$('#phPasteRep').innerHTML = '<div class="vitem bad"><div class="vi">!</div><div class="vt"><b>Ничего не разобрано</b>' +
          '<span class="dim">Проверьте, что вставлен именно вывод команды, а не сама команда.</span></div></div>';
        return;
      }
      GC.store.mark();
      GC.ui.closeModal();
      GC.ui.renderView();
      GC.ui.toast('Прочитано: групп ' + r.groups + ', клиентов ' + r.clients + ', сопоставлено ' + r.matched, 'ok');
      GC.store.tick(880);
    };
  }

  /* ---------- менеджер групп ---------- */
  function groupsModal() {
    var p = P(), s = S();
    var rows = s.groups.length ? s.groups.map(function (g) {
      return '<div class="phgrow">' +
        '<input class="gn" value="' + u.esc(g.name) + '" data-gname="' + u.esc(g.name) + '">' +
        '<input class="gdsc" value="' + u.esc(g.description || '') + '" placeholder="описание" data-gdesc="' + u.esc(g.name) + '">' +
        '<button class="phgtog ' + (g.enabled ? 'on' : '') + '" data-gen="' + u.esc(g.name) + '" title="Включена">' + (g.enabled ? 'вкл' : 'выкл') + '</button>' +
        '<span class="n">' + p.groupUsage(g.name) + '</span>' +
        '<span class="src ' + (g.source === 'db' ? 'remote' : '') + '">' + (g.source === 'db' ? 'база' : 'новая') + '</span>' +
        '<button class="dvrowbtn" data-gdel="' + u.esc(g.name) + '" title="Удалить группу">×</button>' +
        '</div>';
    }).join('') : '<div class="lsempty">Групп пока нет — вставьте список ниже.</div>';

    GC.ui.openModal('<div class="card-h"><h3>Группы фильтрации</h3>' +
      '<span class="sub">' + s.groups.length + ' шт · переименование обновит все назначения</span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div><div class="card-b">' +
      '<div class="phglist">' + rows + '</div>' +
      '<div class="hr"></div>' +
      '<div class="f"><label>Добавить списком — одна строка одна группа</label>' +
      '<textarea id="phGText" rows="6" placeholder="Office&#10;Phones&#10;Guests|1|Гостевые устройства&#10;CAD|1|Конструкторы"></textarea>' +
      '<span class="hint">Формат: имя или имя|включена(1/0)|описание. Уже существующие пропускаются.</span></div>' +
      '<div class="row mt"><input id="phGOne" placeholder="или одно имя группы" style="flex:1">' +
      '<button class="btn sm g" id="phGAddOne">Добавить одну</button>' +
      '<button class="btn sm p" id="phGAddList">Добавить списком</button></div>' +
      '<div class="note mt">Удаление группы убирает её из всех назначений. Сами списки блокировок в Pi-hole не трогаются.</div>' +
      '</div>');

    function reopen() { groupsModal(); }
    u.$('#phGAddList').onclick = function () {
      var r = p.addGroupsText(u.$('#phGText').value);
      GC.store.mark(); refresh(); reopen();
      GC.ui.toast('Добавлено групп: ' + r.added + (r.skipped ? ', пропущено: ' + r.skipped : ''), r.added ? 'ok' : 'warn');
    };
    u.$('#phGAddOne').onclick = function () {
      var v = u.$('#phGOne').value.trim();
      if (!v) return;
      if (!p.addGroup(v)) { GC.ui.toast('Такая группа уже есть', 'warn'); return; }
      GC.store.mark(); refresh(); reopen();
      GC.ui.toast('Группа добавлена: ' + v, 'ok');
    };
    u.$('#phGOne').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); u.$('#phGAddOne').click(); } };
    u.$$('[data-gname]').forEach(function (inp) {
      inp.onchange = function () {
        var from = inp.getAttribute('data-gname'), to = inp.value.trim();
        if (!to || to === from) { inp.value = from; return; }
        p.renameGroup(from, to);
        GC.store.mark(); refresh(); reopen();
        GC.ui.toast('Группа переименована: ' + to, 'ok');
      };
    });
    u.$$('[data-gdesc]').forEach(function (inp) {
      inp.onchange = function () {
        var g = S().groups.find(function (x) { return x.name === inp.getAttribute('data-gdesc'); });
        if (!g) return;
        g.description = inp.value.replace(/[|\r\n]/g, ' ');
        GC.store.mark(); refresh();
      };
    });
    u.$$('[data-gen]').forEach(function (b) {
      b.onclick = function () {
        var g = S().groups.find(function (x) { return x.name === b.getAttribute('data-gen'); });
        if (!g) return;
        g.enabled = !g.enabled;
        GC.store.mark(); refresh(); reopen();
      };
    });
    u.$$('[data-gdel]').forEach(function (b) {
      b.onclick = function () {
        var n = b.getAttribute('data-gdel'), used = p.groupUsage(n);
        p.removeGroup(n);
        GC.store.mark(); refresh(); reopen();
        GC.ui.toast('Группа удалена: ' + n + (used ? ' (снята у ' + used + ' клиентов)' : ''), 'warn');
      };
    });
  }

  /* ---------- назначение групп выбранным ---------- */
  function assignModal() {
    var p = P(), s = S();
    var idents = [];
    p.rows().forEach(function (r) { if (_sel.has(r.key) && r.ident && idents.indexOf(r.ident) < 0) idents.push(r.ident); });
    if (!idents.length) { GC.ui.toast('У выбранных строк нет идентификатора', 'warn'); return; }
    if (!s.groups.length) { GC.ui.toast('Сначала заведите группы', 'warn'); groupsModal(); return; }

    var boxes = s.groups.map(function (g) {
      return '<label class="phgbox"><input type="checkbox" data-pick="' + u.esc(g.name) + '">' +
        '<span>' + u.esc(g.name) + '</span><em>' + p.groupUsage(g.name) + '</em></label>';
    }).join('');

    GC.ui.openModal('<div class="card-h"><h3>Группы для выбранных</h3>' +
      '<span class="sub">' + idents.length + ' клиентов · отметьте любое количество</span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div><div class="card-b">' +
      '<div class="phgboxes">' + boxes + '</div>' +
      '<div class="row mt"><button class="btn sm g" id="phPickAll">Отметить все</button>' +
      '<button class="btn sm g" id="phPickNone">Снять отметки</button></div>' +
      '<div class="hr"></div>' +
      '<div class="row">' +
      '<button class="btn p" id="phDoAdd">Добавить</button>' +
      '<button class="btn a" id="phDoReplace">Заменить</button>' +
      '<button class="btn d" id="phDoRemove">Снять эти</button>' +
      '<span class="sp"></span><button class="btn g" data-close-modal>Отмена</button></div>' +
      '<div class="note mt">Добавить — дописать к текущим. Заменить — оставить только отмеченные. Снять эти — убрать отмеченные, остальные сохранить.</div>' +
      '</div>');

    function picked() {
      return u.$$('[data-pick]').filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-pick'); });
    }
    function nameOf(ident) {
      var r = p.rows().find(function (x) { return x.ident === ident; });
      return r ? r.name : ident;
    }
    function run(mode, label) {
      var g = picked();
      if (!g.length && mode !== 'replace') { GC.ui.toast('Отметьте хотя бы одну группу', 'warn'); return; }
      p.applyGroups(idents, g, mode, nameOf);
      GC.store.mark(); refresh(); GC.ui.closeModal();
      GC.ui.toast(label + ': ' + idents.length + ' клиентов, групп ' + g.length, mode === 'remove' ? 'warn' : 'ok');
      GC.store.tick(760);
    }
    u.$('#phPickAll').onclick = function () { u.$$('[data-pick]').forEach(function (c) { c.checked = true; }); };
    u.$('#phPickNone').onclick = function () { u.$$('[data-pick]').forEach(function (c) { c.checked = false; }); };
    u.$('#phDoAdd').onclick = function () { run('add', 'Группы добавлены'); };
    u.$('#phDoReplace').onclick = function () { run('replace', 'Группы заменены'); };
    u.$('#phDoRemove').onclick = function () { run('remove', 'Группы сняты'); };
  }

  /* ---------- сборка ---------- */
  function build() {
    var p = P(), s = S();
    if (!Object.keys(s.clients).length) {
      GC.ui.toast('Нечего выгружать: нет ни одного назначения. Прочитайте базу или назначьте группы', 'warn');
      return;
    }
    u.dlText('pihole-policy.sh', p.bundleScript());
    _expFile = 'pihole-policy.sh';
    GC.ui.renderView();
    GC.ui.toast('Скрипт сохранён. Положите на NAS и запустите: ' + p.cmdRun(), 'ok');
    GC.store.tick(940, .06);
  }

  /* ---------- привязка ---------- */
  function bind() {
    if (!P()) return;
    var p = P(), s = S();
    var q = u.$('#phQ');
    if (q) q.oninput = u.debounce(function () { s.filter.q = q.value; GC.store.mark(); schedule(); }, 130);
    [['phSeg', 'seg'], ['phSrc', 'src']].forEach(function (x) {
      var e = u.$('#' + x[0]); if (e) e.onchange = function () { s.filter[x[1]] = e.value; GC.store.mark(); refresh(); };
    });
    var ss = u.$('#phSort'); if (ss) ss.onchange = function () { s.sort = ss.value; GC.store.mark(); refresh(); };
    var dr = u.$('#phDir'); if (dr) dr.onclick = function () { s.dir *= -1; dr.textContent = s.dir > 0 ? '↑' : '↓'; GC.store.mark(); refresh(); };
    u.$$('[data-phf]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-phf');
        s.filter[k] = !s.filter[k];
        el.classList.toggle('on', s.filter[k]);
        GC.store.mark(); refresh();
      };
    });
    [['phContainer', 'container'], ['phInPath', 'containerPath'], ['phPath', 'nasPath']].forEach(function (x) {
      var e = u.$('#' + x[0]); if (!e) return;
      e.onchange = function () { full(function () { s[x[1]] = e.value.trim(); }, 'Сохранено: ' + e.value.trim()); };
    });

    var g1 = u.$('#phGroups'), g2 = u.$('#phGroups2');
    if (g1) g1.onclick = groupsModal;
    if (g2) g2.onclick = groupsModal;
    var rd = u.$('#phRead'); if (rd) rd.onclick = readModal;
    var bd = u.$('#phBuild'); if (bd) bd.onclick = build;
    var cr = u.$('#phCmdRead'); if (cr) cr.onclick = function () { u.copy(p.cmdRead()); };
    var ca = u.$('#phCmdApply'); if (ca) ca.onclick = function () { u.copy(p.cmdApply()); };
    var stt = u.$('#phStatus'); if (stt) stt.onclick = function () { u.copy(p.cmdStatus()); };
    var csv = u.$('#phCsv'); if (csv) csv.onclick = function () { u.dlText('pihole-assignments.csv', p.csvExport()); GC.ui.toast('CSV сохранён', 'ok'); };
    u.$$('[data-helpcmd]').forEach(function (b) {
      b.onclick = function () {
        var n = +b.getAttribute('data-helpcmd');
        var h = p.help().find(function (x) { return x.n === n; });
        if (h && h.cmd) u.copy(h.cmd);
      };
    });

    var inc = u.$('#phInc');
    if (inc) inc.onclick = function () {
      full(function () { s.includeLists = !s.includeLists; },
        s.includeLists ? 'Списки доменов войдут в набор' : 'Списки доменов не трогаем', s.includeLists ? 'warn' : 'ok');
    };
    u.$$('[data-phlist]').forEach(function (ta) {
      ta.onchange = function () { mutate(function () { s.lists[ta.getAttribute('data-phlist')] = ta.value; }, null); };
    });

    var sa = u.$('#phSelAll');
    if (sa) sa.onclick = function () {
      p.rows().forEach(function (r) { if (!r.ident) return; if (sa.checked) _sel.add(r.key); else _sel.delete(r.key); });
      refresh();
    };

    var card = u.$('#phCard');
    if (card) {
      card.addEventListener('change', function (e) {
        var c = e.target.closest('[data-sel]');
        if (!c) return;
        var k = c.getAttribute('data-sel');
        if (c.checked) _sel.add(k); else _sel.delete(k);
        var tr = c.closest('tr'); if (tr) tr.classList.toggle('sel', c.checked);
        refresh();
      });
      card.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-grp]');
        if (chip) {
          var ident = chip.getAttribute('data-ident'), g = chip.getAttribute('data-grp'), nm = chip.getAttribute('data-name');
          mutate(function () { p.toggleGroup(ident, g, nm); }, null);
          return;
        }
        var mb = e.target.closest('[data-mode]');
        if (mb && !mb.disabled) {
          var id = mb.getAttribute('data-dev'), mode = mb.getAttribute('data-mode'), dev = byId(id);
          if (!dev) return;
          var oldIdent = p.deviceIdent(dev, p.devMode(dev)), newIdent = p.deviceIdent(dev, mode);
          mutate(function () {
            s.devMode[id] = mode;
            if (oldIdent && newIdent && oldIdent !== newIdent && s.clients[oldIdent]) {
              s.clients[newIdent] = s.clients[oldIdent];
              delete s.clients[oldIdent];
            }
          }, dev.name + ': идентификатор ' + mode.toUpperCase());
          return;
        }
        var dp = e.target.closest('[data-drop]');
        if (dp) {
          var ident2 = dp.getAttribute('data-drop');
          mutate(function () { p.dropClient(ident2); }, 'Убрано из назначений: ' + ident2, 'warn');
          return;
        }
        var mk = e.target.closest('[data-mkdev]');
        if (mk) {
          var addr = mk.getAttribute('data-mkdev'), isMac = p.isMacIdent(addr), nid = u.uid();
          full(function () {
            GC.P.devices.push(GC.model.blankDevice({
              id: nid, name: 'Клиент Pi-hole ' + addr,
              ip: isMac ? '' : addr, mac: isMac ? p.macKey(addr) : '',
              role: 'Wi-Fi клиент', seg: 'office', tier: 'DEF', dhcp: isMac ? 'dynamic' : 'reserve'
            }));
            if (s.clients[addr]) s.clients[addr].deviceId = nid;
          }, 'Устройство создано из клиента базы');
          return;
        }
        var op = e.target.closest('[data-open]');
        if (op) { GC.P.ui.tab = 'devices'; GC.store.mark(); GC.ui.render(); return; }
        if (e.target.closest('input,button,select')) return;
        var tr = e.target.closest('tr[data-key]');
        if (tr && tr.getAttribute('data-ident')) {
          var k2 = tr.getAttribute('data-key');
          if (_sel.has(k2)) _sel.delete(k2); else _sel.add(k2);
          refresh();
        }
      });
    }

    bindBulk();

    u.$$('[data-phfile]').forEach(function (f) {
      f.onclick = function () { _expFile = f.getAttribute('data-phfile'); GC.ui.renderView(); };
    });
    var files = p.files(), cur = files.find(function (f) { return f.n === _expFile; }) || files[0];
    var cp = u.$('#phCopy'), dl = u.$('#phDl');
    if (cp) cp.onclick = function () { try { u.copy(cur.g()); } catch (e) { GC.ui.toast('Ошибка генерации', 'bad'); } };
    if (dl) dl.onclick = function () {
      try { u.dlText(cur.n, cur.g()); GC.ui.toast(cur.n + ' сохранён', 'ok'); GC.store.tick(880); }
      catch (e) { GC.ui.toast('Ошибка генерации', 'bad'); }
    };
  }

  function bindBulk() {
    if (!P()) return;
    var p = P();
    function cl(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    function idents() {
      var a = [];
      p.rows().forEach(function (r) { if (_sel.has(r.key) && r.ident && a.indexOf(r.ident) < 0) a.push(r.ident); });
      return a;
    }
    cl('phBGroups', assignModal);
    cl('phBClearG', function () {
      var a = idents();
      if (!a.length) { GC.ui.toast('Нет выбранных с идентификатором', 'warn'); return; }
      mutate(function () { a.forEach(function (i) { p.ensureClient(i).groups = []; }); },
        'Группы сняты у ' + a.length + ' клиентов', 'warn');
    });
    cl('phBDrop', function () {
      var a = idents();
      mutate(function () { a.forEach(p.dropClient); _sel.clear(); }, 'Убрано из назначений: ' + a.length, 'warn');
    });
    cl('phBNone', function () { _sel.clear(); refresh(); });
  }

  function leave() { if (_raf) { cancelAnimationFrame(_raf); _raf = 0; } }

  GC.views.pihole = {
    render: render, bind: bind,
    refresh: function () { if (GC.P && GC.P.ui.tab === 'pihole') refresh(); },
    leave: leave
  };
})();