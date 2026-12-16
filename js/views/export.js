/* =====================================================================
   Вкладка «Экспорт»: наборы по назначению, пошаговый план, плоский список.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;
  var _cat = null;

  function E() { return GC.exp; }
  function S() { return GC.exp.S(); }

  function mutate(fn, msg, kind) {
    GC.store.snap(); fn(); GC.store.mark(); GC.ui.renderView();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }
  function rebuild() { _cat = E().build(); return _cat; }

  function visible(m) {
    var s = S(), q = s.q.trim().toLowerCase();
    if (s.onlyNeeded && !m.need && !m.required) return false;
    if (s.target && m.group !== s.target) return false;
    if (q && (m.name + ' ' + m.title + ' ' + m.desc).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }
  function groupItems(g) {
    var s = S(), arr = g.items.filter(visible);
    if (s.sort === 'name') arr = arr.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (s.sort === 'size') arr = arr.slice().sort(function (a, b) { return b.bytes - a.bytes; });
    return arr;
  }
  function doneCount() {
    var s = S(), c = _cat || rebuild(), n = 0;
    c.steps.forEach(function (x) { if (s.done[x.id]) n++; });
    return n;
  }

  function statHtml() {
    var s = S(), c = _cat || rebuild();
    var shown = c.all.filter(visible).length;
    var dn = doneCount();
    return '<span>файлов <b>' + c.all.length + '</b></span>' +
      '<span>показано <b>' + shown + '</b></span>' +
      '<span>наборов <b>' + c.groups.length + '</b></span>' +
      '<span>шагов <b>' + c.steps.length + '</b></span>' +
      '<span class="' + (dn === c.steps.length ? 'ok' : 'warn') + '">пройдено <b>' + dn + '/' + c.steps.length + '</b></span>';
  }

  function fileRow(m, g) {
    var s = S();
    return '<div class="efile" data-file="' + u.esc(m.base) + '" style="--ec:' + g.c + '">' +
      '<span class="ord">' + m.num + '</span>' +
      '<span class="nm">' + u.esc(m.name) + '</span>' +
      (s.descs ? '<span class="ds">' + u.esc(m.desc || m.title) + '</span>' : '') +
      '<span class="meta">' +
      '<span class="etag">' + u.esc(m.ext) + '</span>' +
      '<span class="etag">' + m.lines + ' стр.</span>' +
      (m.required ? '<span class="etag req">обязательный</span>' : '') +
      (m.included ? '<span class="etag inc">в составе main</span>' : (!m.need ? '<span class="etag opt">по ситуации</span>' : '')) +
      '</span>' +
      '<span class="acts">' +
      '<button class="dvrowbtn" data-copy="' + u.esc(m.base) + '" title="Скопировать содержимое">⧉</button>' +
      '<button class="dvrowbtn" data-dl="' + u.esc(m.base) + '" title="Скачать файл">↓</button>' +
      '<button class="dvrowbtn" data-open="' + u.esc(m.base) + '" title="Открыть предпросмотр">→</button>' +
      '</span></div>';
  }

  function setsHtml() {
    var s = S(), c = _cat || rebuild();
    var blocks = c.groups.map(function (g, gi) {
      var items = groupItems(g);
      if (!items.length) return '';
      var collapsed = !!s.collapsed[g.k];
      return '<div class="eset" style="--ec:' + g.c + '">' +
        '<div class="eset-h">' +
        '<span class="idx">' + (gi + 1) + '</span>' +
        '<b>' + u.esc(g.n) + '</b>' +
        '<span class="bdg" style="--bc:' + g.c + '">' + u.esc(g.target) + '</span>' +
        '<span class="bdg mut">' + u.esc(g.method) + '</span>' +
        '<span class="sub">' + items.length + ' из ' + g.items.length + ' файлов</span>' +
        '<button class="btn sm g" data-setdl="' + g.k + '">Скачать набор</button>' +
        '<button class="dvrowbtn" data-setcollapse="' + g.k + '" title="Свернуть / развернуть">' + (collapsed ? '▸' : '▾') + '</button>' +
        '</div>' +
        (collapsed ? '' : '<div class="eset-d">' + u.esc(g.d) + '</div>' +
          '<div class="eset-b">' + items.map(function (m) { return fileRow(m, g); }).join('') + '</div>') +
        '</div>';
    }).join('');
    return blocks ? '<div class="esets">' + blocks + '</div>'
      : '<div class="card"><div class="card-b"><div class="empty">Ничего не найдено. Снимите фильтр или очистите поиск.</div></div></div>';
  }

  function stepsHtml() {
    var s = S(), c = _cat || rebuild();
    var dn = doneCount(), pct = c.steps.length ? Math.round(dn / c.steps.length * 100) : 0;
    var head = '<div class="card mb"><div class="card-b"><div class="eprog">' +
      '<span class="num">' + dn + ' / ' + c.steps.length + '</span>' +
      '<span class="bar"><i style="width:' + pct + '%"></i></span>' +
      '<span class="num">' + pct + ' %</span>' +
      '<button class="btn sm g" id="ePlanCopy">Копировать план</button>' +
      '<button class="btn sm p" id="ePlanDl">Скачать PLAN.md</button>' +
      '</div><div class="note mt">Отметки сохраняются в проекте. Порядок рассчитан на заведение роутера с нуля: ' +
      'сначала страховка, потом основной конфиг, потом точки, политика и проверка.</div></div></div>';

    var body = c.steps.filter(function (x) { return !(s.hideDone && s.done[x.id]); }).map(function (x) {
      var done = !!s.done[x.id];
      return '<div class="estep ' + (done ? 'done' : '') + '" style="--sc:' + x.c + '" data-step="' + x.id + '">' +
        '<span class="n">' + (done ? '✓' : x.n) + '</span>' +
        '<div class="tx">' +
        '<div class="hd"><b>' + u.esc(x.t) + '</b>' +
        '<span class="bdg" style="--bc:' + x.c + '">' + u.esc(x.target) + '</span>' +
        (done ? '<span class="bdg ok">пройдено</span>' : '') + '</div>' +
        '<p>' + u.esc(x.d) + '</p>' +
        (x.files.length ? '<div class="fl">' + x.files.map(function (f) {
          return '<span class="fchip" data-open="' + u.esc(f.base) + '">' + f.num + ' · ' + u.esc(f.name) + '</span>';
        }).join('') + '</div>' : '') +
        (x.cmd ? '<code>' + u.esc(x.cmd) + '</code>' : '') +
        (x.note ? '<div class="note mt">' + u.esc(x.note) + '</div>' : '') +
        '<div class="row tight">' +
        '<button class="btn sm ' + (done ? 'g' : 'p') + '" data-stepdone="' + x.id + '">' + (done ? 'Снять отметку' : 'Отметить пройденным') + '</button>' +
        (x.cmd ? '<button class="btn sm g" data-stepcopy="' + x.id + '">Копировать команды</button>' : '') +
        (x.files.length === 1 ? '<button class="btn sm g" data-dl="' + u.esc(x.files[0].base) + '">Скачать файл</button>' : '') +
        '</div></div></div>';
    }).join('');
    return head + '<div class="esteps">' + (body || '<div class="card"><div class="card-b"><div class="empty">Все шаги пройдены. Снимите фильтр «скрыть пройденные», чтобы увидеть их снова.</div></div></div>') + '</div>';
  }

  function flatHtml() {
    var s = S(), c = _cat || rebuild();
    var arr = c.all.filter(visible);
    if (s.sort === 'name') arr = arr.slice().sort(function (a, b) { return a.name.localeCompare(b.name); });
    else if (s.sort === 'size') arr = arr.slice().sort(function (a, b) { return b.bytes - a.bytes; });
    var gname = {};
    c.groups.forEach(function (g) { gname[g.k] = g; });
    var rows = arr.map(function (m) {
      var g = gname[m.group] || { n: '—', c: 'var(--cyan)', target: '—' };
      return '<tr data-file="' + u.esc(m.base) + '">' +
        '<td class="mono fs11" style="color:' + g.c + '">' + m.num + '</td>' +
        '<td class="nm">' + u.esc(m.name) + '</td>' +
        '<td class="gp">' + u.esc(g.n) + '</td>' +
        '<td class="fs11 dim">' + u.esc(m.desc || m.title) + '</td>' +
        '<td class="mono fs11 mut">' + m.lines + '</td>' +
        '<td><div class="cw">' +
        '<button class="dvrowbtn" data-copy="' + u.esc(m.base) + '" title="Скопировать">⧉</button>' +
        '<button class="dvrowbtn" data-dl="' + u.esc(m.base) + '" title="Скачать">↓</button>' +
        '<button class="dvrowbtn" data-open="' + u.esc(m.base) + '" title="Предпросмотр">→</button>' +
        '</div></td></tr>';
    }).join('');
    return '<div class="card dvtable etable"><div class="card-h"><h3>Все файлы</h3>' +
      '<span class="sub">' + arr.length + ' строк · сортировка и поиск в панели</span></div>' +
      '<div class="dvscroll"><div class="dvinner"><table><thead><tr>' +
      '<th style="width:44px"><div class="hcell"><span class="hlabel">№</span></div></th>' +
      '<th><div class="hcell"><span class="hlabel">Файл</span></div></th>' +
      '<th style="width:180px"><div class="hcell"><span class="hlabel">Набор</span></div></th>' +
      '<th><div class="hcell"><span class="hlabel">Назначение</span></div></th>' +
      '<th style="width:70px"><div class="hcell"><span class="hlabel">Строк</span></div></th>' +
      '<th style="width:86px"><div class="hcell"></div></th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="6"><div class="empty">Ничего не найдено</div></td></tr>') + '</tbody></table></div></div></div>';
  }

  function render() {
    if (!E()) return '<div class="card"><div class="card-b"><div class="vitem bad"><div class="vi">!</div><div class="vt">' +
      '<b>Каталог экспорта не загружен</b><span class="dim">Проверьте файл js/export-catalog.js и его подключение в index.html.</span></div></div></div></div>';
    var s = S();
    rebuild();
    var c = _cat;
    var modeBtn = function (k, n, ic) {
      return '<button data-emode="' + k + '" class="' + (s.mode === k ? 'on' : '') + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">' + ic + '</svg>' + n + '</button>';
    };
    var body = s.mode === 'steps' ? stepsHtml() : s.mode === 'flat' ? flatHtml() : setsHtml();

    return '<div class="edeck">' +
      '<div class="er">' +
      '<div class="esearch">' +
      '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      '<input id="eQ" placeholder="поиск по имени и назначению" value="' + u.esc(s.q) + '">' +
      (s.q ? '<button class="cl" id="eQClr" title="Очистить">✕</button>' : '') + '</div>' +
      '<select id="eTarget"><option value="">все назначения</option>' +
      c.groups.map(function (g) { return '<option value="' + g.k + '" ' + (s.target === g.k ? 'selected' : '') + '>' + u.esc(g.n) + '</option>'; }).join('') + '</select>' +
      '<div class="emode">' +
      modeBtn('sets', 'Наборы', '<rect x="3" y="4" width="18" height="6" rx="1"/><rect x="3" y="14" width="18" height="6" rx="1"/>') +
      modeBtn('steps', 'Шаги', '<path d="M4 6h4M4 12h4M4 18h4M12 6h8M12 12h8M12 18h8"/>') +
      modeBtn('flat', 'Список', '<path d="M3 6h18M3 12h18M3 18h18"/>') +
      '</div>' +
      '<span class="sp"></span>' +
      '<button class="btn sm g" id="ePlanDl2">План .md</button>' +
      '<button class="btn sm p" id="eAll">Скачать всё</button>' +
      '</div>' +
      '<div class="er sub">' +
      '<div class="estat" id="eStats">' + statHtml() + '</div>' +
      '<span class="sp"></span>' +
      '<span class="note">' + (s.numbered ? 'Имена файлов с номерами порядка.' : 'Имена без номеров.') +
      ' ' + (s.headers ? 'В каждый файл вшита шапка-инструкция.' : 'Шапки выключены — чистое содержимое.') + '</span>' +
      '</div></div>' + body;
  }

  /* ---------- предпросмотр ---------- */
  function drawer(base) {
    var m = E().find(base);
    if (!m) return;
    var c = _cat || rebuild();
    var g = c.groups.find(function (x) { return x.k === m.group; }) || {};
    var st = c.steps.filter(function (x) { return x.files.some(function (f) { return f.base === base; }); });
    var code = (m.ext === 'rsc' || m.ext === 'sh') ? u.hl(m.text) : u.esc(m.text);

    GC.ui.openDrawer('<div class="dvdraw edraw" style="display:flex;flex-direction:column;height:100%">' +
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(m.name) + '</h3>' +
      '<div class="sub">' + u.esc(g.n || '') + ' · файл ' + m.num + ' · ' + m.lines + ' строк</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b">' +
      '<div class="row tight mb">' +
      '<span class="bdg" style="--bc:' + (g.c || 'var(--cyan)') + '">' + u.esc(g.target || '') + '</span>' +
      '<span class="bdg mut">' + u.esc(m.how || g.method || '') + '</span>' +
      (m.required ? '<span class="bdg ok">обязательный</span>' : '') +
      (m.included ? '<span class="bdg mut">в составе main</span>' : '') +
      (!m.need && !m.required ? '<span class="bdg warn">по ситуации</span>' : '') +
      '</div>' +
      '<p class="fs13 dim" style="line-height:1.6;margin-bottom:12px">' + u.esc(m.desc || m.title) + '</p>' +
      '<dl class="kv">' +
      '<dt>Перед этим</dt><dd>' + u.esc(m.pre || '—') + '</dd>' +
      '<dt>Как применять</dt><dd>' + u.esc(m.how || g.method || '—') + '</dd>' +
      '<dt>Проверка</dt><dd>' + u.esc(m.verify || '—') + '</dd>' +
      '<dt>Имя на диске</dt><dd>' + u.esc(m.base) + '</dd>' +
      '</dl>' +
      (st.length ? '<div class="hr"></div><b class="fs12">Шаги, где нужен этот файл</b><div class="row tight mt">' +
        st.map(function (x) { return '<span class="bdg" style="--bc:' + x.c + '">' + x.n + ' · ' + u.esc(x.t) + '</span>'; }).join('') + '</div>' : '') +
      '<div class="hr"></div><b class="fs12">Содержимое</b>' +
      '<div class="codebox mt"><pre>' + code + '</pre></div>' +
      '</div>' +
      '<div class="drawer-f">' +
      '<button class="btn g" id="eDrawCopy">Копировать</button>' +
      (st.length ? '<button class="btn g" id="eDrawDone">Отметить шаг ' + st[0].n + '</button>' : '') +
      '<span class="sp"></span>' +
      '<button class="btn p" id="eDrawDl">Скачать</button></div></div>');

    u.$('#eDrawCopy').onclick = function () { u.copy(m.text); };
    u.$('#eDrawDl').onclick = function () { E().dl(m); GC.ui.toast(m.name + ' сохранён', 'ok'); GC.store.tick(880); };
    var dn = u.$('#eDrawDone');
    if (dn) dn.onclick = function () {
      var s = S();
      mutate(function () { s.done[st[0].id] = true; }, 'Шаг ' + st[0].n + ' отмечен пройденным');
      GC.ui.closeDrawer();
    };
  }

  /* ---------- правая панель ---------- */
  function railHTML() {
    var s = S(), c = _cat || rebuild();
    var dn = doneCount();
    return '<div class="rcard"><h4>Вид каталога</h4>' +
      '<div class="ctl"><div class="ctl-l"><label>Раскладка</label></div><select id="erMode">' +
      '<option value="sets" ' + (s.mode === 'sets' ? 'selected' : '') + '>Наборы по назначению</option>' +
      '<option value="steps" ' + (s.mode === 'steps' ? 'selected' : '') + '>Пошаговый план</option>' +
      '<option value="flat" ' + (s.mode === 'flat' ? 'selected' : '') + '>Плоский список</option></select></div>' +
      '<div class="ctl"><div class="ctl-l"><label>Сортировка</label></div><select id="erSort">' +
      '<option value="order" ' + (s.sort === 'order' ? 'selected' : '') + '>По порядку применения</option>' +
      '<option value="name" ' + (s.sort === 'name' ? 'selected' : '') + '>По имени файла</option>' +
      '<option value="size" ' + (s.sort === 'size' ? 'selected' : '') + '>По объёму</option></select></div>' +
      GC.ui.slider('erDens', 'Плотность строк', s.density, 0.6, 2, 0.1, '') +
      GC.ui.toggle('eNumbered', 'Номера в именах файлов', s.numbered) +
      GC.ui.toggle('eHeaders', 'Шапка-инструкция в файле', s.headers) +
      GC.ui.toggle('eDescs', 'Описания в списке', s.descs) +
      GC.ui.toggle('eNeeded', 'Только применимое', s.onlyNeeded) +
      GC.ui.toggle('eHideDone', 'Скрывать пройденные шаги', s.hideDone) +
      '</div>' +
      '<div class="rcard"><h4>Прогресс</h4>' +
      '<div class="eprog mb"><span class="num">' + dn + ' / ' + c.steps.length + '</span>' +
      '<span class="bar"><i style="width:' + (c.steps.length ? Math.round(dn / c.steps.length * 100) : 0) + '%"></i></span></div>' +
      '<div class="row tight"><button class="btn sm g" id="erAllDone" style="flex:1">Отметить все</button>' +
      '<button class="btn sm d" id="erReset" style="flex:1">Сбросить</button></div>' +
      '<div class="note mt">Отметки хранятся в проекте и попадают в выгруженный project.json.</div></div>' +
      '<div class="rcard"><h4>Наборы</h4>' +
      '<div class="row tight"><button class="btn sm g" id="erExpand" style="flex:1">Развернуть</button>' +
      '<button class="btn sm g" id="erCollapse" style="flex:1">Свернуть</button></div>' +
      '<div class="mt">' + c.groups.map(function (g) {
        return '<div class="row tight" style="justify-content:space-between;padding:4px 0">' +
          '<span class="fs12" style="color:' + g.c + '">' + u.esc(g.n) + '</span>' +
          '<button class="btn sm g" data-setdl="' + g.k + '">↓ ' + g.items.length + '</button></div>';
      }).join('') + '</div></div>' +
      '<div class="rcard"><h4>Выгрузка</h4>' +
      '<div class="row tight"><button class="btn sm g" id="erPlanCopy" style="flex:1">Копировать план</button>' +
      '<button class="btn sm g" id="erPlanDl" style="flex:1">PLAN.md</button></div>' +
      '<div class="row tight mt"><button class="btn sm p" id="erAll" style="flex:1">Скачать всё одним .txt</button></div>' +
      '<div class="row tight mt"><button class="btn sm g" id="erProject" style="flex:1">project.json</button></div>' +
      '<div class="note mt">Общий .txt содержит маркеры FILE — блоки сохраняются отдельными файлами.</div></div>';
  }

  function bindRail() {
    var s = S();
    var md = u.$('#erMode');
    if (md) md.onchange = function () { mutate(function () { s.mode = md.value; }, null); };
    var so = u.$('#erSort');
    if (so) so.onchange = function () { mutate(function () { s.sort = so.value; }, null); };
    var de = u.$('#erDens');
    if (de) de.oninput = function () {
      s.density = parseFloat(de.value);
      document.documentElement.style.setProperty('--ed', s.density);
      var lb = u.$('#erDensV'); if (lb) lb.textContent = s.density;
      GC.store.mark();
    };
    [['eNumbered', 'numbered'], ['eHeaders', 'headers'], ['eDescs', 'descs'],
     ['eNeeded', 'onlyNeeded'], ['eHideDone', 'hideDone']].forEach(function (p) {
      var el = u.$('[data-sw="' + p[0] + '"]'); if (!el) return;
      el.onclick = function () {
        mutate(function () { s[p[1]] = !s[p[1]]; }, null);
        GC.store.tick(s[p[1]] ? 740 : 420);
      };
    });
    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('erExpand', function () { mutate(function () { s.collapsed = {}; }, 'Наборы развёрнуты'); });
    on('erCollapse', function () {
      mutate(function () { (_cat || rebuild()).groups.forEach(function (g) { s.collapsed[g.k] = true; }); }, 'Наборы свёрнуты');
    });
    on('erAllDone', function () {
      mutate(function () { (_cat || rebuild()).steps.forEach(function (x) { s.done[x.id] = true; }); }, 'Все шаги отмечены');
    });
    on('erReset', resetProgress);
    on('erPlanCopy', function () { u.copy(E().planMD()); });
    on('erPlanDl', function () { u.dlText('PLAN.md', E().planMD()); GC.ui.toast('PLAN.md сохранён', 'ok'); });
    on('erAll', function () { E().dlAll(); GC.ui.toast('Общий файл сохранён', 'ok'); GC.store.tick(940, .06); });
    on('erProject', function () { GC.store.saveProject(); });
    u.$$('[data-setdl]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        E().dlGroup(b.getAttribute('data-setdl'));
        GC.ui.toast('Набор сохранён одним .txt', 'ok');
        GC.store.tick(880);
      };
    });
  }

  function resetProgress() {
    var s = S(), backup = u.clone(s.done);
    if (!Object.keys(backup).length) { GC.ui.toast('Отметок пока нет', 'warn'); return; }
    mutate(function () { s.done = {}; }, 'Прогресс сброшен', 'warn');
    GC.ui.toast('Сброшено отметок: ' + Object.keys(backup).length, 'warn', {
      label: 'Вернуть',
      fn: function () { mutate(function () { S().done = backup; }, 'Отметки восстановлены'); }
    });
  }

  /* ---------- привязка ---------- */
  function bind() {
    if (!E()) return;
    var s = S();
    document.documentElement.style.setProperty('--ed', s.density);

    var q = u.$('#eQ');
    if (q) q.oninput = u.debounce(function () {
      s.q = q.value; GC.store.mark();
      var y = window.scrollY;
      GC.ui.renderView();
      window.scrollTo(0, y);
      var n = u.$('#eQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    }, 150);
    var qc = u.$('#eQClr');
    if (qc) qc.onclick = function () { mutate(function () { s.q = ''; }, null); };
    var tg = u.$('#eTarget');
    if (tg) tg.onchange = function () { mutate(function () { s.target = tg.value; }, null); };
    u.$$('[data-emode]').forEach(function (b) {
      b.onclick = function () { mutate(function () { s.mode = b.getAttribute('data-emode'); }, null); GC.store.tick(700); };
    });

    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('eAll', function () { E().dlAll(); GC.ui.toast('Общий файл сохранён', 'ok'); GC.store.tick(940, .06); });
    on('ePlanDl2', function () { u.dlText('PLAN.md', E().planMD()); GC.ui.toast('PLAN.md сохранён', 'ok'); });
    on('ePlanDl', function () { u.dlText('PLAN.md', E().planMD()); GC.ui.toast('PLAN.md сохранён', 'ok'); });
    on('ePlanCopy', function () { u.copy(E().planMD()); });

    var view = u.$('#view');
    if (view) {
      view.addEventListener('click', function (e) {
        var cp = e.target.closest('[data-copy]');
        if (cp) {
          e.stopPropagation();
          var m = E().find(cp.getAttribute('data-copy'));
          if (m) u.copy(m.text);
          return;
        }
        var dl = e.target.closest('[data-dl]');
        if (dl) {
          e.stopPropagation();
          var m2 = E().find(dl.getAttribute('data-dl'));
          if (m2) { E().dl(m2); GC.ui.toast(m2.name + ' сохранён', 'ok'); GC.store.tick(880); }
          return;
        }
        var sd = e.target.closest('[data-setdl]');
        if (sd) {
          e.stopPropagation();
          E().dlGroup(sd.getAttribute('data-setdl'));
          GC.ui.toast('Набор сохранён одним .txt', 'ok');
          return;
        }
        var sc = e.target.closest('[data-setcollapse]');
        if (sc) {
          e.stopPropagation();
          var k = sc.getAttribute('data-setcollapse');
          mutate(function () { s.collapsed[k] = !s.collapsed[k]; }, null);
          return;
        }
        var sd2 = e.target.closest('[data-stepdone]');
        if (sd2) {
          e.stopPropagation();
          var id = sd2.getAttribute('data-stepdone');
          mutate(function () { s.done[id] = !s.done[id]; }, null);
          GC.store.tick(s.done[id] ? 780 : 420);
          return;
        }
        var scopy = e.target.closest('[data-stepcopy]');
        if (scopy) {
          e.stopPropagation();
          var sid = scopy.getAttribute('data-stepcopy');
          var step = (_cat || rebuild()).steps.find(function (x) { return x.id === sid; });
          if (step && step.cmd) u.copy(step.cmd);
          return;
        }
        var op = e.target.closest('[data-open]');
        if (op) { e.stopPropagation(); drawer(op.getAttribute('data-open')); return; }
        var row = e.target.closest('[data-file]');
        if (row) { drawer(row.getAttribute('data-file')); }
      });
    }
  }

  function refresh() { if (GC.P && GC.P.ui.tab === 'export') { rebuild(); GC.ui.renderView(); } }
  function leave() {}

  GC.views.export = {
    render: render, bind: bind, refresh: refresh, leave: leave,
    railHTML: railHTML, bindRail: bindRail
  };

  if (GC.ui && !GC.ui._expRail) {
    var prevRail = GC.ui.renderRail;
    GC.ui.renderRail = function () {
      if (GC.P && GC.P.ui.tab === 'export' && GC.views.export) {
        var rail = u.$('#rail');
        document.documentElement.classList.remove('norail');
        if (rail) {
          rail.style.display = '';
          rail.innerHTML = '<div class="rail-h"><b>Параметры экспорта</b><span class="ln"></span></div>' +
            GC.views.export.railHTML();
          GC.views.export.bindRail();
        }
        return;
      }
      prevRail();
    };
    GC.ui._expRail = true;
  }
})();