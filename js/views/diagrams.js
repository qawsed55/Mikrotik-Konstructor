/* =====================================================================
   Схемы: полотно с масштабом и панорамой. Все инструменты — в шапке
   «Схемы сети» справа. Настройки рендера — в правой панели.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  var TAB = {
    k: 'diagrams', n: 'Схемы', count: 'diagrams',
    ic: '<rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/><path d="M6.5 9v3a3 3 0 0 0 3 3h4.5"/>'
  };
  if (!GC.model.TABS.some(function (t) { return t.k === 'diagrams'; })) {
    var at = GC.model.TABS.findIndex(function (t) { return t.k === 'export'; });
    GC.model.TABS.splice(at < 0 ? GC.model.TABS.length : at, 0, TAB);
  }

  var INFO = {
    topology: {
      lead: 'Физика объекта: серверная, оптика между щитами, точки доступа и сегмент станков.',
      read: [
        ['Сплошные линии', 'Медь и оптика — реальные линки. Подписи на линиях — порты роутера и скорости.'],
        ['Пунктир', 'Логические туннели: гостевой SSID до контроллера и VLAN станков поверх офисного L2.'],
        ['Узкое место', 'Оба гигабитных порта Cisco заняты Synology, поэтому аплинк к роутеру идёт в 100M.'],
        ['Обход Cisco', 'Если теги VLAN не проходят через свитч, патч медиаконвертера переносится на ether5 — конфиг менять не нужно.']
      ]
    },
    access: {
      lead: 'Матрица политик: кто куда ходит. Изоляция цеха и гостей держится порядком правил.',
      read: [
        ['Сплошная стрелка', 'Разрешено. Подпись уточняет условие — например «кроме No_Inets».'],
        ['Пунктир', 'Запрещено либо доступно только через список. Списки стоят до общих запретов.'],
        ['Транзит', 'Видит только свою подсеть: ни офиса, ни интернета.'],
        ['Станки', 'В офис — только CNC_TO_LAN к CNC_LAN_TARGETS, в интернет — только CNC_TO_INET.']
      ]
    },
    vpn: {
      lead: 'Офис — хаб на белом IP. Дом и сеть матери за серым NAT, соединение инициируют они.',
      read: [
        ['Дом ↔ Мать', 'Разрешено в обе стороны, транзитом через офис. NAT между туннелями не делается.'],
        ['Мать → Офис', 'Запрещено политикой офиса. Точечный доступ выдаётся отдельным клиентским VPN.'],
        ['Keepalive', '25 секунд на стороне, которая за NAT, иначе трансляция у провайдера закроется.'],
        ['Транзитные клиенты', 'Отдельный интерфейс и подсеть: общение только между собой.']
      ]
    },
    qos: {
      lead: 'Дерево HTB: корень канала и уровни с гарантиями, потолками и приоритетами.',
      read: [
        ['Приоритет 1', 'Голос SIP. Разметка по адресам телефонов, а не по портам — облачная АТС.'],
        ['Гарантия против потолка', 'limit-at отдаётся всегда, max-limit — максимум при свободном канале.'],
        ['PCQ', 'Внутри уровня каждый клиент получает свою подочередь: один «наглец» не забирает полосу.'],
        ['Корень ниже канала', 'Очередь должна быть узким местом, иначе буферизует провайдер и приоритеты не работают.']
      ]
    },
    dns: {
      lead: 'Pi-hole как основной DNS и переход на провайдерский при аварии.',
      read: [
        ['Клиенты офиса', 'Получают адрес Pi-hole напрямую — фильтрация и статистика по клиентам сохраняются.'],
        ['Проверка раз в минуту', 'TCP-подключение к порту 53 ловит не только мёртвый хост, но и мёртвый FTL.'],
        ['Авария', 'Включается dst-nat: запросы к Pi-hole уходят на DNS провайдера, клиенты этого не замечают.'],
        ['Гости и станки', 'Используют DNS роутера, который форвардит на Pi-hole.']
      ]
    },
    migration: {
      lead: 'Временный мост старой подсети: печать работает, пока порты на ПК не обновлены.',
      read: [
        ['Режим B', 'Старая подсеть живёт вторым адресом на bridge. Принтеры не тронуты, NAT не нужен.'],
        ['Режим A', 'Принтеры уже переведены: dst-nat старый→новый плюс парный src-nat.'],
        ['Зачем src-nat', 'Без него ответ принтера уйдёт мимо роутера, и клиент отбросит пакет как чужой.'],
        ['Удаление', 'Все правила помечены MIGRATION — снимаются одним фильтром по комментарию.']
      ]
    },
    pihole: {
      lead: 'Как назначения из конструктора попадают в Pi-hole и как клиенты получают свою фильтрацию.',
      read: [
        ['Обмен файлами', 'Конструктор читает вывод скрипта и отдаёт готовый скрипт. По сети он никуда не ходит.'],
        ['Сопоставление', 'Клиенты из базы ищутся по MAC, затем по IP, затем по имени.'],
        ['Ненайденные', 'Помечаются отдельно: из клиента можно создать устройство проекта.'],
        ['gravity.db', 'Единый источник истины. После правок FTL перечитывает списки.']
      ]
    },
    security: {
      lead: 'Путь внешнего пакета через слои защиты: от raw до лестницы эскалации.',
      read: [
        ['WhiteList первым', 'Свои адреса принимаются до всех проверок и никогда не банятся.'],
        ['Raw до conntrack', 'Забаненные отбрасываются дешевле всего — соединение не создаётся.'],
        ['Лестница', 'Первое обращение — короткая метка, повтор в окне — бан.'],
        ['Лимиты VPN', 'Считаются по всем пакетам, а не только по новым: флуд внутри сессии тоже ловится.']
      ]
    }
  };

  var nat = { w: 900, h: 600 };
  var lastSvg = '';
  var miniUrl = null;
  var expanded = false;
  var pointers = new Map();
  var drag = null, pinch = null;
  var repaintTimer = null;
  var renderToken = 0;

  function ensure() {
    if (!GC.P.ui.mmView) GC.P.ui.mmView = {};
    if (!GC.P.ui.mmCfg) GC.P.ui.mmCfg = {};
    var v = GC.P.ui.mmView, c = GC.P.ui.mmCfg;
    var dv = { zoom: 1, x: 0, y: 0, autoFit: true, height: 660, grid: true, mini: true, src: false, hintSeen: false };
    var dc = {
      theme: 'base', curve: 'basis', fontSize: 15, nodeSpacing: 56, rankSpacing: 62, padding: 12,
      useMaxWidth: false, htmlLabels: false, usePalette: true,
      colors: { bg: '#0A1319', node: '#132530', border: '#3C7A8C', line: '#22D3EE', text: '#DDEBF1' }
    };
    Object.keys(dv).forEach(function (k) { if (v[k] == null) v[k] = dv[k]; });
    Object.keys(dc).forEach(function (k) { if (c[k] == null) c[k] = dc[k]; });
    if (!c.colors) c.colors = dc.colors;
    if (!GC.gen.DIAGS[GC.P.ui.diag]) GC.P.ui.diag = 'topology';
    return v;
  }
  function view() { ensure(); return GC.P.ui.mmView; }
  function cfg() { ensure(); return GC.P.ui.mmCfg; }
  function diagKey() { return GC.P.ui.diag; }
  function diagSrc() { return GC.gen.DIAGS[diagKey()].f(); }
  function diagName() { return GC.gen.DIAGS[diagKey()].n; }
  var markSoon = u.debounce(function () { GC.store.mark(); }, 420);

  function mmHl(src) {
    var re = /(%%[^\n]*)|("[^"]*")|(\b(?:flowchart|graph|sequenceDiagram|subgraph|end|classDef|class|participant|actor|Note|note|over|loop|alt|else|opt|rect|TB|TD|BT|LR|RL)\b)|(-\.->|-->|---|==>|->>|-->>|-\.-|===)|(\b\d+(?:\.\d+)?\b)/g;
    return String(src).split('\n').map(function (line) {
      var out = '', last = 0, m; re.lastIndex = 0;
      while ((m = re.exec(line)) !== null) {
        out += u.esc(line.slice(last, m.index));
        var cls = m[1] ? 'm-com' : m[2] ? 'm-str' : m[3] ? 'm-kw' : m[4] ? 'm-ar' : 'm-num';
        out += '<span class="' + cls + '">' + u.esc(m[0]) + '</span>';
        last = m.index + m[0].length;
        if (re.lastIndex === m.index) re.lastIndex++;
      }
      return out + u.esc(line.slice(last));
    }).join('\n');
  }

  function zoomGroup(id) {
    return '<div class="dgzoom">' +
      '<button data-zoom="out" title="Уменьшить (−)">−</button>' +
      '<span class="val" id="' + id + '" data-zoom="reset" title="Сбросить к 100 %">100 %</span>' +
      '<button data-zoom="in" title="Увеличить (+)">+</button></div>';
  }

  function tools() {
    var opts = Object.keys(GC.gen.DIAGS).map(function (k) {
      return '<option value="' + k + '" ' + (k === diagKey() ? 'selected' : '') + '>' + u.esc(GC.gen.DIAGS[k].n) + '</option>';
    }).join('');
    return '<div class="dvtools">' +
      '<select id="dgSel" title="Какая схема">' + opts + '</select>' +
      zoomGroup('dgZoomVal') +
      '<button class="btn sm g ic" data-act="fit" title="Вписать целиком (F)">⤢</button>' +
      '<button class="btn sm g ic" data-act="one" title="Масштаб 100 % (0)">1:1</button>' +
      '<button class="btn sm g ic" data-act="width" title="По ширине холста">↔</button>' +
      '<button class="btn sm g ic" data-act="mini" title="Миникарта (M)">◱</button>' +
      '<button class="btn sm g ic" data-act="grid" title="Сетка холста (G)">▦</button>' +
      '<button class="btn sm g ic" data-act="src" title="Исходник Mermaid">&lt;/&gt;</button>' +
      '<button class="btn sm g ic" data-act="expand" title="На весь экран">⛶</button>' +
      '<button class="btn sm g" data-act="copysvg" title="Скопировать SVG в буфер">SVG</button>' +
      '<button class="btn sm g" data-act="png" title="Сохранить PNG 2×">PNG</button>' +
      '<button class="btn sm p" data-act="dlsvg" title="Скачать SVG в текущих цветах">Скачать</button>' +
      '<button class="btn sm g ic" data-act="mmretry" title="Перезагрузить библиотеку Mermaid">↻</button>' +
      '<button class="btn sm g ic" data-act="mmfile" title="Подсунуть mermaid.min.js файлом на эту сессию">⤒</button>' +
      '<input type="file" id="dgMMInput" accept=".js,.mjs,.txt" style="display:none">' +
      '</div>';
  }

  function render() {
    ensure();
    var v = view(), c = cfg();
    var info = INFO[diagKey()] || { lead: '', read: [] };
    var chips = Object.keys(GC.gen.DIAGS).map(function (k) {
      return '<button class="dgchip ' + (k === diagKey() ? 'on' : '') + '" data-diag="' + k + '">' +
        u.esc(GC.gen.DIAGS[k].n) + '</button>';
    }).join('');
    var reads = info.read.map(function (r) {
      return '<div class="it"><b>' + u.esc(r[0]) + '</b><p>' + u.esc(r[1]) + '</p></div>';
    }).join('');
    var keys = [
      ['var(--cyan)', 'solid', 'разрешено / физический линк'],
      ['var(--amber)', 'solid', 'цех, оптика, VLAN'],
      ['var(--mag)', 'dash', 'логический туннель'],
      ['var(--red)', 'dash', 'запрет / изоляция']
    ].map(function (k) {
      var dash = k[1] === 'dash' ? 'stroke-dasharray="5 4"' : '';
      return '<div class="dgkey"><svg viewBox="0 0 30 10"><path d="M1 5h28" stroke="' + k[0] + '" stroke-width="2.6" ' + dash + '/></svg>' + u.esc(k[2]) + '</div>';
    }).join('');

    return '<div class="sect-h dvhead"><h2>Схемы сети <em>' + u.esc(diagName()) + '</em></h2>' + tools() + '</div>' +
      '<div class="dvsub"><span class="note">' + u.esc(info.lead) +
      ' Колесо — масштаб, перетаскивание — панорама, двойной клик — приблизить.</span>' +
      '<span id="dgStatus" class="mm-status"></span></div>' +

      '<div class="card dgcard mb">' +
      '<div class="dgbody ' + (v.src ? 'withsrc' : '') + '" id="dgBody">' +
      '<div class="dgstage ' + (v.grid ? 'grid' : '') + '" id="dgStage" style="--dgh:' + v.height + 'px;--dghm:' + Math.min(v.height, 460) + 'px">' +
      '<div class="dgcanvas" id="dgCanvas"></div>' +
      '<div class="dgfloat">' + zoomGroup('dgZoomVal2') +
      '<button class="btn sm g" data-act="fit">Вписать</button>' +
      '<button class="btn sm g" data-act="expand">Выйти ✕</button></div>' +
      '<div class="dghint ' + (v.hintSeen ? 'off' : '') + '" id="dgHint">' +
      '<kbd>колесо</kbd> масштаб <kbd>тянуть</kbd> панорама <kbd>2×клик</kbd> приблизить <kbd>F</kbd> вписать</div>' +
      '<div class="dghud" id="dgHud"></div>' +
      '<div class="dgmini" id="dgMini" style="' + (v.mini ? '' : 'display:none') + '">' +
      '<span class="lbl">МИНИКАРТА</span><img id="dgMiniImg" alt=""><div class="dgvport" id="dgVport"></div></div>' +
      '</div>' +
      (v.src ? '<div class="dgsrc"><div class="dgsrc-h"><b>Исходник Mermaid</b><span class="sp"></span>' +
        '<button class="btn sm g" data-act="copysrc">копия</button>' +
        '<button class="btn sm g" data-act="dlmmd">.mmd</button></div>' +
        '<pre>' + mmHl(diagSrc()) + '</pre></div>' : '') +
      '</div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Все схемы</h3>' +
      '<span class="sub">строятся из текущих настроек проекта</span>' +
      '<button class="btn sm g" data-act="dlmd">Скачать всё .md</button></div>' +
      '<div class="card-b"><div class="dgchips">' + chips + '</div><div class="hr"></div>' + keys +
      '<div class="note mt">Схема обновляется сама при изменении адресов, политик, очередей и точек доступа.</div>' +
      '</div></div>' +
      '<div class="card"><div class="card-h"><h3>Как читать: ' + u.esc(diagName()) + '</h3>' +
      '<span class="sub">' + u.esc(c.theme) + ' · ' + u.esc(c.curve) + ' · ' + c.fontSize + ' px</span></div>' +
      '<div class="card-b"><div class="dgread">' + reads + '</div></div></div>' +
      '</div>';
  }

  /* ---------- правая панель ---------- */
  function railHTML() {
    var v = view(), c = cfg();
    var col = c.usePalette ? GC.mm.themeVars() : {
      background: c.colors.bg, primaryColor: c.colors.node, primaryBorderColor: c.colors.border,
      lineColor: c.colors.line, primaryTextColor: c.colors.text
    };
    var themes = ['base', 'dark', 'neutral', 'default', 'forest'].map(function (t) {
      return '<option value="' + t + '" ' + (c.theme === t ? 'selected' : '') + '>' + t + '</option>';
    }).join('');
    var curves = ['basis', 'linear', 'cardinal', 'monotoneX', 'natural', 'step', 'stepAfter', 'stepBefore'].map(function (t) {
      return '<option value="' + t + '" ' + (c.curve === t ? 'selected' : '') + '>' + t + '</option>';
    }).join('');
    var opts = Object.keys(GC.gen.DIAGS).map(function (k) {
      return '<option value="' + k + '" ' + (k === diagKey() ? 'selected' : '') + '>' + u.esc(GC.gen.DIAGS[k].n) + '</option>';
    }).join('');
    function ci(key, label, val) {
      return '<div class="dgcolor"><label>' + label + '</label><input type="color" data-mmc="' + key + '" value="' + u.esc(val) + '"></div>';
    }
    return '<div class="rcard dgrail"><h4>Схема</h4>' +
      '<div class="ctl"><div class="ctl-l"><label>Что показываем</label></div><select id="dgRailSel">' + opts + '</select></div>' +
      GC.ui.slider('dgZoom', 'Масштаб', Math.round(v.zoom * 100), 12, 600, 1, ' %') +
      GC.ui.slider('dgHeight', 'Высота холста', v.height, 380, 1400, 20, ' px') +
      '<div class="row tight"><button class="btn sm g" id="dgFit" style="flex:1">Вписать</button>' +
      '<button class="btn sm g" id="dgOne" style="flex:1">1:1</button>' +
      '<button class="btn sm g" id="dgCenter" style="flex:1">Центр</button></div>' +
      '<div class="mt">' +
      GC.ui.toggle('mmAutoFit', 'Автоподгонка при смене', v.autoFit) +
      GC.ui.toggle('mmGrid', 'Сетка холста', v.grid) +
      GC.ui.toggle('mmMini', 'Миникарта', v.mini) +
      GC.ui.toggle('mmSrc', 'Панель исходника', v.src) +
      '</div></div>' +
      '<div class="rcard dgrail"><h4>Рендер Mermaid</h4>' +
      '<div class="ctl"><div class="ctl-l"><label>Тема</label></div><select id="dgTheme">' + themes + '</select></div>' +
      '<div class="ctl"><div class="ctl-l"><label>Кривая связей</label></div><select id="dgCurve">' + curves + '</select></div>' +
      GC.ui.slider('dgFont', 'Размер шрифта', c.fontSize, 9, 26, 1, ' px') +
      GC.ui.slider('dgNode', 'Отступ узлов', c.nodeSpacing, 12, 140, 2, ' px') +
      GC.ui.slider('dgRank', 'Отступ уровней', c.rankSpacing, 16, 180, 2, ' px') +
      GC.ui.slider('dgPad', 'Внутренние поля', c.padding, 2, 40, 1, ' px') +
      GC.ui.toggle('mmMaxW', 'Ограничивать ширину (мелко)', c.useMaxWidth) +
      GC.ui.toggle('mmHtml', 'HTML-подписи узлов', c.htmlLabels) +
      '<div class="note">Для крупных схем «ограничивать ширину» держите выключенным.</div></div>' +
      '<div class="rcard dgrail"><h4>Цвета схемы</h4><div class="dgcolors">' +
      ci('bg', 'Фон', col.background) +
      ci('node', 'Узел', col.primaryColor) +
      ci('border', 'Рамка', col.primaryBorderColor) +
      ci('line', 'Связи', col.lineColor) +
      ci('text', 'Текст', col.primaryTextColor) +
      '</div><div class="mt">' + GC.ui.toggle('mmPalette', 'Брать из палитры интерфейса', c.usePalette) + '</div>' +
      '<div class="row tight mt"><button class="btn sm g" id="dgColReset" style="flex:1">Сбросить</button>' +
      '<button class="btn sm g" id="dgColRand" style="flex:1">Подобрать</button></div></div>' +
      '<div class="rcard dgrail"><h4>Выгрузка</h4>' +
      '<div class="row tight"><button class="btn sm g" id="dgExpSvg" style="flex:1">SVG</button>' +
      '<button class="btn sm g" id="dgExpPng" style="flex:1">PNG 2×</button></div>' +
      '<div class="row tight mt"><button class="btn sm g" id="dgExpMmd" style="flex:1">.mmd</button>' +
      '<button class="btn sm g" id="dgExpMd" style="flex:1">все .md</button></div></div>';
  }

  function bindRail() {
    var v = view(), c = cfg();
    function range(id, fn, unit, after) {
      var el = u.$('#' + id); if (!el) return;
      el.oninput = function () {
        var val = parseFloat(el.value); fn(val);
        var lb = u.$('#' + id + 'V'); if (lb) lb.textContent = val + (unit || '');
        GC.store.mark(); if (after) after(val);
      };
    }
    range('dgZoom', function (val) { setZoom(val / 100, true); }, ' %');
    range('dgHeight', function (val) { v.height = val; }, ' px', function () {
      applyHeight(); if (v.autoFit) fit(); else { updateHud(); updateMini(); }
    });
    range('dgFont', function (val) { c.fontSize = val; }, ' px', repaintSoon);
    range('dgNode', function (val) { c.nodeSpacing = val; }, ' px', repaintSoon);
    range('dgRank', function (val) { c.rankSpacing = val; }, ' px', repaintSoon);
    range('dgPad', function (val) { c.padding = val; }, ' px', repaintSoon);

    var sel = u.$('#dgRailSel'); if (sel) sel.onchange = function (e) { switchDiag(e.target.value); };
    var th = u.$('#dgTheme'); if (th) th.onchange = function (e) { c.theme = e.target.value; GC.store.mark(); repaint(); };
    var cv = u.$('#dgCurve'); if (cv) cv.onchange = function (e) { c.curve = e.target.value; GC.store.mark(); repaint(); };

    [['mmAutoFit', 'autoFit'], ['mmGrid', 'grid'], ['mmMini', 'mini'], ['mmSrc', 'src']].forEach(function (p) {
      var el = u.$('[data-sw="' + p[0] + '"]'); if (!el) return;
      el.onclick = function () {
        v[p[1]] = !v[p[1]];
        el.classList.toggle('on', v[p[1]]);
        GC.store.mark();
        if (p[1] === 'src') GC.ui.renderView();
        else { applyStageFlags(); updateMini(); if (p[1] === 'autoFit' && v.autoFit) fit(); }
        GC.store.tick(v[p[1]] ? 740 : 420);
      };
    });
    [['mmMaxW', 'useMaxWidth'], ['mmHtml', 'htmlLabels'], ['mmPalette', 'usePalette']].forEach(function (p) {
      var el = u.$('[data-sw="' + p[0] + '"]'); if (!el) return;
      el.onclick = function () {
        c[p[1]] = !c[p[1]];
        el.classList.toggle('on', c[p[1]]);
        GC.store.mark(); repaint();
        if (p[1] === 'usePalette') { GC.ui.renderRail(); bindRail(); }
        GC.store.tick(c[p[1]] ? 740 : 420);
      };
    });
    u.$$('[data-mmc]').forEach(function (inp) {
      inp.oninput = function () {
        c.usePalette = false;
        c.colors[inp.getAttribute('data-mmc')] = inp.value;
        var t = u.$('[data-sw="mmPalette"]'); if (t) t.classList.remove('on');
        GC.store.mark(); repaintSoon();
      };
    });
    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('dgFit', function () { fit(); });
    on('dgOne', function () { setZoom(1); center(); });
    on('dgCenter', center);
    on('dgColReset', function () {
      c.usePalette = true; GC.store.mark(); GC.ui.renderRail(); bindRail(); repaint();
      GC.ui.toast('Цвета взяты из палитры интерфейса', 'ok');
    });
    on('dgColRand', function () {
      var sets = [
        { bg: '#0A1319', node: '#132530', border: '#3C7A8C', line: '#22D3EE', text: '#DDEBF1' },
        { bg: '#14100A', node: '#241B11', border: '#8A6631', line: '#FBBF24', text: '#F5E9D8' },
        { bg: '#0A0E1C', node: '#141C36', border: '#4A63B0', line: '#F472B6', text: '#E2E8FA' },
        { bg: '#07100C', node: '#0F2119', border: '#2F7A55', line: '#A3E635', text: '#E6F5EA' }
      ];
      c.usePalette = false;
      c.colors = u.clone(sets[Math.floor(Math.random() * sets.length)]);
      GC.store.mark(); GC.ui.renderRail(); bindRail(); repaint();
      GC.ui.toast('Подобрана цветовая пара', 'ok');
    });
    on('dgExpSvg', downloadSvg);
    on('dgExpPng', downloadPng);
    on('dgExpMmd', downloadMmd);
    on('dgExpMd', downloadMd);
  }

  /* ---------- геометрия ---------- */
  function stage() { return u.$('#dgStage'); }
  function canvas() { return u.$('#dgCanvas'); }

  function applyTransform() {
    var v = view(), st = stage(), cv = canvas();
    if (!st || !cv) return;
    cv.style.transform = 'translate(' + v.x.toFixed(2) + 'px,' + v.y.toFixed(2) + 'px) scale(' + v.zoom.toFixed(4) + ')';
    var cell = Math.max(8, 40 * v.zoom);
    st.style.setProperty('--dgcell', cell.toFixed(2) + 'px');
    st.style.setProperty('--dgx', (v.x % cell).toFixed(2) + 'px');
    st.style.setProperty('--dgy', (v.y % cell).toFixed(2) + 'px');
    syncZoomLabels(); updateHud(); updateMini();
  }
  function applyHeight() {
    var v = view(), st = stage();
    if (st) {
      st.style.setProperty('--dgh', v.height + 'px');
      st.style.setProperty('--dghm', Math.min(v.height, 460) + 'px');
    }
    var src = u.$('.dgsrc'); if (src) src.style.height = v.height + 'px';
  }
  function applyStageFlags() {
    var v = view(), st = stage(), mini = u.$('#dgMini');
    if (st) st.classList.toggle('grid', !!v.grid);
    if (mini) mini.style.display = v.mini ? '' : 'none';
    applyTransform();
  }
  function syncZoomLabels() {
    var pct = Math.round(view().zoom * 100) + ' %';
    ['dgZoomVal', 'dgZoomVal2'].forEach(function (id) { var e = u.$('#' + id); if (e) e.textContent = pct; });
    var r = u.$('#dgZoom'), rv = u.$('#dgZoomV');
    if (r && document.activeElement !== r) r.value = Math.round(view().zoom * 100);
    if (rv) rv.textContent = Math.round(view().zoom * 100) + ' %';
  }
  function setZoom(z, keepCenter) {
    var st = stage(); if (!st) return;
    var nz = u.clamp(z, 0.12, 6);
    if (keepCenter !== false) zoomAt(st.clientWidth / 2, st.clientHeight / 2, nz);
    else { view().zoom = nz; applyTransform(); }
    view().autoFit = false; syncFitToggle(); markSoon();
  }
  function zoomAt(cx, cy, nz) {
    var v = view(); nz = u.clamp(nz, 0.12, 6);
    var px = (cx - v.x) / v.zoom, py = (cy - v.y) / v.zoom;
    v.zoom = nz; v.x = cx - px * nz; v.y = cy - py * nz;
    applyTransform();
  }
  function center() {
    var v = view(), st = stage(); if (!st) return;
    v.x = (st.clientWidth - nat.w * v.zoom) / 2;
    v.y = (st.clientHeight - nat.h * v.zoom) / 2;
    applyTransform(); markSoon();
  }
  function fit(mode) {
    var v = view(), st = stage(); if (!st || !nat.w || !nat.h) return;
    var pad = 28;
    var cw = Math.max(60, st.clientWidth - pad), ch = Math.max(60, st.clientHeight - pad);
    var z = mode === 'width' ? cw / nat.w : Math.min(cw / nat.w, ch / nat.h);
    v.zoom = u.clamp(z * 0.97, 0.12, 6);
    v.autoFit = mode !== 'width';
    center(); syncFitToggle();
  }
  function syncFitToggle() {
    var el = u.$('[data-sw="mmAutoFit"]');
    if (el) el.classList.toggle('on', !!view().autoFit);
  }
  function updateHud() {
    var v = view(), hud = u.$('#dgHud'), st = stage(); if (!hud || !st) return;
    hud.innerHTML = '<span>масштаб <b>' + Math.round(v.zoom * 100) + ' %</b></span>' +
      '<span>схема <b>' + nat.w + '×' + nat.h + '</b></span>' +
      '<span>смещение <b>' + Math.round(v.x) + ', ' + Math.round(v.y) + '</b></span>' +
      '<span>холст <b>' + st.clientWidth + '×' + st.clientHeight + '</b></span>';
  }
  function updateMini() {
    var v = view(), mini = u.$('#dgMini'), img = u.$('#dgMiniImg'), vp = u.$('#dgVport'), st = stage();
    if (!mini || !img || !vp || !st || !v.mini) return;
    var mw = mini.clientWidth, mh = mini.clientHeight;
    var k = Math.min(mw / nat.w, mh / nat.h) * 0.92;
    var ox = (mw - nat.w * k) / 2, oy = (mh - nat.h * k) / 2;
    img.style.width = nat.w + 'px'; img.style.height = nat.h + 'px';
    img.style.transform = 'translate(' + ox + 'px,' + oy + 'px) scale(' + k + ')';
    var left = (-v.x / v.zoom) * k + ox, top = (-v.y / v.zoom) * k + oy;
    var w = (st.clientWidth / v.zoom) * k, h = (st.clientHeight / v.zoom) * k;
    var cl = Math.max(0, left), ct = Math.max(0, top);
    var cr = Math.min(mw, left + w), cb = Math.min(mh, top + h);
    vp.style.left = cl + 'px'; vp.style.top = ct + 'px';
    vp.style.width = Math.max(4, cr - cl) + 'px';
    vp.style.height = Math.max(4, cb - ct) + 'px';
    mini._geo = { k: k, ox: ox, oy: oy };
  }
  function miniJump(e) {
    var mini = u.$('#dgMini'), st = stage(), v = view();
    if (!mini || !st || !mini._geo) return;
    var r = mini.getBoundingClientRect(), g = mini._geo;
    var dx = (e.clientX - r.left - g.ox) / g.k, dy = (e.clientY - r.top - g.oy) / g.k;
    v.x = st.clientWidth / 2 - dx * v.zoom;
    v.y = st.clientHeight / 2 - dy * v.zoom;
    v.autoFit = false; syncFitToggle(); applyTransform(); markSoon();
  }
  function setMiniImage(svg) {
    var img = u.$('#dgMiniImg'); if (!img) return;
    if (miniUrl) { URL.revokeObjectURL(miniUrl); miniUrl = null; }
    try {
      miniUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
      img.src = miniUrl;
    } catch (e) { img.removeAttribute('src'); }
  }

  /* ---------- рендер ---------- */
  function showState(html) {
    var st = stage(); if (!st) return;
    var old = u.$('#dgState'); if (old) old.remove();
    if (!html) return;
    var box = document.createElement('div');
    box.className = 'dgstate'; box.id = 'dgState';
    box.innerHTML = '<div class="in">' + html + '</div>';
    st.appendChild(box);
    u.$$('[data-act]', box).forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); action(b.getAttribute('data-act')); };
    });
  }
  function setStatus(kind, text) {
    var el = u.$('#dgStatus');
    if (el) el.innerHTML = '<span class="bdg ' + kind + '"><i class="dot"></i>' + u.esc(text) + '</span>';
  }

  function repaint() {
    var st = stage(), cv = canvas(); if (!st || !cv) return;
    var src = diagSrc(), token = ++renderToken;

    if (!GC.mm.available()) {
      cv.innerHTML = ''; lastSvg = '';
      var loading = GC.mm.state() === 'loading';
      setStatus(loading ? 'warn' : 'bad', loading ? 'загрузка' : 'нет библиотеки');
      showState('<div class="mono fs13" style="color:var(--amber)">Mermaid ' +
        (loading ? 'загружается…' : 'не загружен') + '</div>' +
        '<div class="row tight mt" style="justify-content:center">' +
        '<button class="btn sm p" data-act="mmfile">Подсунуть файл</button>' +
        '<button class="btn sm g" data-act="mmretry">Повторить</button>' +
        '<button class="btn sm g" data-act="copysrc">Скопировать исходник</button>' +
        '<button class="btn sm g" data-act="overview">Встроенная схема</button></div>' +
        '<pre>' + u.esc(src) + '</pre>');
      updateHud();
      return;
    }

    setStatus('warn', 'рендер…');
    showState('<div class="dgspin"></div><div class="note">Строим «' + u.esc(diagName()) + '»…</div>');
    GC.mm.render(src).then(function (res) {
      if (token !== renderToken) return;
      nat = { w: res.w, h: res.h };
      lastSvg = res.svg;
      var c2 = canvas(); if (!c2) return;
      c2.innerHTML = res.svg;
      showState('');
      setStatus('ok', 'готово');
      setMiniImage(res.svg);
      applyHeight();
      if (view().autoFit) fit(); else applyTransform();
      updateHud(); updateMini();
    }).catch(function (err) {
      if (token !== renderToken) return;
      setStatus('bad', 'ошибка');
      var c2 = canvas(); if (c2) c2.innerHTML = '';
      lastSvg = '';
      showState('<div class="mono fs13" style="color:var(--red)">Не удалось построить схему</div>' +
        '<p class="note mt">' + u.esc(err && err.message || String(err)) + '</p>' +
        '<div class="row tight mt" style="justify-content:center">' +
        '<button class="btn sm g" data-act="retry">Повторить</button>' +
        '<button class="btn sm g" data-act="copysrc">Скопировать исходник</button></div>' +
        '<pre>' + u.esc(src) + '</pre>');
    });
  }
  function repaintSoon() {
    clearTimeout(repaintTimer);
    repaintTimer = setTimeout(repaint, 220);
  }
  function switchDiag(key) {
    if (!GC.gen.DIAGS[key]) return;
    GC.P.ui.diag = key; view().autoFit = true;
    GC.store.mark(); GC.ui.render(); GC.store.tick(700);
  }

  /* ---------- выгрузка ---------- */
  function standalone(svg) {
    var c = cfg().usePalette ? GC.mm.themeVars() : { background: cfg().colors.bg };
    var doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    var el = doc.documentElement;
    var w = parseFloat(el.getAttribute('width')) || nat.w;
    var h = parseFloat(el.getAttribute('height')) || nat.h;
    var r = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
    r.setAttribute('x', '0'); r.setAttribute('y', '0');
    r.setAttribute('width', String(w)); r.setAttribute('height', String(h));
    r.setAttribute('fill', c.background || '#0A1319');
    el.insertBefore(r, el.firstChild);
    el.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    return { text: new XMLSerializer().serializeToString(el), w: w, h: h, bg: c.background || '#0A1319' };
  }
  function fileBase() {
    return 'geo_' + diagKey() + '_' + GC.P.meta.name.replace(/[^\wА-Яа-яЁё]+/g, '-').slice(0, 40);
  }
  function downloadSvg() {
    if (!lastSvg) { GC.ui.toast('Схема ещё не построена', 'warn'); return; }
    u.dlText(fileBase() + '.svg', standalone(lastSvg).text);
    GC.ui.toast('SVG сохранён', 'ok'); GC.store.tick(880);
  }
  function downloadMmd() { u.dlText(fileBase() + '.mmd', diagSrc()); GC.ui.toast('Исходник сохранён', 'ok'); }
  function downloadMd() { u.dlText('topology.md', GC.gen.mermaidMD()); GC.ui.toast('Все схемы сохранены', 'ok'); }
  function downloadPng() {
    if (!lastSvg) { GC.ui.toast('Схема ещё не построена', 'warn'); return; }
    var out = standalone(lastSvg);
    var scale = Math.min(2, 8000 / Math.max(out.w, out.h));
    var url = URL.createObjectURL(new Blob([out.text], { type: 'image/svg+xml;charset=utf-8' }));
    var img = new Image();
    img.onload = function () {
      try {
        var cnv = document.createElement('canvas');
        cnv.width = Math.round(out.w * scale); cnv.height = Math.round(out.h * scale);
        var ctx = cnv.getContext('2d');
        ctx.fillStyle = out.bg;
        ctx.fillRect(0, 0, cnv.width, cnv.height);
        ctx.drawImage(img, 0, 0, cnv.width, cnv.height);
        URL.revokeObjectURL(url);
        cnv.toBlob(function (blob) {
          if (!blob) { fb(); return; }
          var bu = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = bu; a.download = fileBase() + '@2x.png';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(bu); }, 4000);
          GC.ui.toast('PNG сохранён ' + cnv.width + '×' + cnv.height, 'ok');
        }, 'image/png');
      } catch (e) { fb(); }
    };
    img.onerror = function () { URL.revokeObjectURL(url); fb(); };
    img.src = url;
    function fb() { GC.ui.toast('Браузер не отдал PNG — сохраняю SVG', 'warn'); downloadSvg(); }
  }

  /* ---------- действия ---------- */
  function action(name) {
    var v = view();
    if (name === 'in') return setZoom(v.zoom * 1.25);
    if (name === 'out') return setZoom(v.zoom / 1.25);
    if (name === 'reset' || name === 'one') { setZoom(1); center(); return; }
    if (name === 'fit') { fit(); GC.ui.toast('Схема вписана'); return; }
    if (name === 'width') { fit('width'); GC.ui.toast('Масштаб по ширине'); return; }
    if (name === 'grid') { v.grid = !v.grid; GC.store.mark(); applyStageFlags(); syncTog('mmGrid', v.grid); return; }
    if (name === 'mini') { v.mini = !v.mini; GC.store.mark(); applyStageFlags(); syncTog('mmMini', v.mini); return; }
    if (name === 'src') { v.src = !v.src; GC.store.mark(); GC.ui.render(); return; }
    if (name === 'expand') return toggleExpand();
    if (name === 'copysvg') { if (!lastSvg) return GC.ui.toast('Схема не построена', 'warn'); u.copy(standalone(lastSvg).text); return; }
    if (name === 'copysrc') return u.copy(diagSrc());
    if (name === 'png') return downloadPng();
    if (name === 'dlsvg') return downloadSvg();
    if (name === 'dlmmd') return downloadMmd();
    if (name === 'dlmd') return downloadMd();
    if (name === 'retry') return repaint();
    if (name === 'mmretry') { GC.ui.toast('Пробую загрузить заново…'); GC.mm.load(); return; }
    if (name === 'mmfile') { var i = u.$('#dgMMInput'); if (i) i.click(); return; }
    if (name === 'overview') { GC.P.ui.tab = 'overview'; GC.store.mark(); GC.ui.render(); return; }
  }
  function syncTog(key, on) {
    var el = u.$('[data-sw="' + key + '"]');
    if (el) el.classList.toggle('on', !!on);
  }
  function toggleExpand() {
    var st = stage(); if (!st) return;
    expanded = !expanded;
    st.classList.toggle('expanded', expanded);
    GC.ui.toast(expanded ? 'Холст развёрнут. Esc — выйти' : 'Холст свёрнут');
    setTimeout(function () { applyHeight(); if (view().autoFit) fit(); else { updateHud(); updateMini(); } }, 60);
  }
  function hideHint() {
    var v = view(); if (v.hintSeen) return;
    v.hintSeen = true;
    var h = u.$('#dgHint'); if (h) h.classList.add('off');
    markSoon();
  }

  /* ---------- привязка ---------- */
  function bind() {
    ensure();
    var st = stage(); if (!st) return;
    expanded = false; st.classList.remove('expanded');
    applyHeight(); applyStageFlags();

    var sel = u.$('#dgSel'); if (sel) sel.onchange = function (e) { switchDiag(e.target.value); };
    u.$$('[data-diag]').forEach(function (b) { b.onclick = function () { switchDiag(b.getAttribute('data-diag')); }; });
    u.$$('[data-act]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); action(b.getAttribute('data-act')); }; });
    u.$$('[data-zoom]').forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); action(b.getAttribute('data-zoom')); }; });

    var fi = u.$('#dgMMInput');
    if (fi) fi.onchange = function () {
      var f = fi.files && fi.files[0]; if (!f) return;
      GC.ui.toast('Читаю ' + f.name + '…');
      GC.mm.loadFile(f).then(function () {
        GC.ui.toast('Mermaid загружен из файла', 'ok');
        GC.ui.renderView();
      }).catch(function (e) { GC.ui.toast('Не подошло: ' + (e && e.message || e), 'bad'); });
      fi.value = '';
    };

    pointers.clear(); drag = null; pinch = null;
    st.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.dgmini,.dgfloat,.dgstate')) return;
      try { st.setPointerCapture(e.pointerId); } catch (err) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var v = view();
      if (pointers.size === 1) {
        drag = { sx: e.clientX, sy: e.clientY, ox: v.x, oy: v.y };
        st.classList.add('grabbing');
      } else if (pointers.size === 2) {
        drag = null;
        var pts = Array.from(pointers.values());
        pinch = {
          dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1,
          zoom: v.zoom, x: v.x, y: v.y,
          mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
        };
      }
      hideHint();
    });
    st.addEventListener('pointermove', function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var v = view(), r = st.getBoundingClientRect();
      if (pointers.size >= 2 && pinch) {
        var pts = Array.from(pointers.values());
        var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
        var mid = { x: (pts[0].x + pts[1].x) / 2 - r.left, y: (pts[0].y + pts[1].y) / 2 - r.top };
        var nz = u.clamp(pinch.zoom * (dist / pinch.dist), 0.12, 6);
        var m0 = { x: pinch.mid.x - r.left, y: pinch.mid.y - r.top };
        var px = (m0.x - pinch.x) / pinch.zoom, py = (m0.y - pinch.y) / pinch.zoom;
        v.zoom = nz; v.x = mid.x - px * nz; v.y = mid.y - py * nz;
        v.autoFit = false; applyTransform(); syncFitToggle();
        return;
      }
      if (!drag) return;
      v.x = drag.ox + (e.clientX - drag.sx);
      v.y = drag.oy + (e.clientY - drag.sy);
      v.autoFit = false; applyTransform(); syncFitToggle();
    });
    function release(e) {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = null;
      if (pointers.size === 0) { drag = null; st.classList.remove('grabbing'); markSoon(); }
    }
    st.addEventListener('pointerup', release);
    st.addEventListener('pointercancel', release);
    st.addEventListener('lostpointercapture', release);

    st.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = st.getBoundingClientRect();
      var f = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
      zoomAt(e.clientX - r.left, e.clientY - r.top, view().zoom * f);
      view().autoFit = false; syncFitToggle(); hideHint(); markSoon();
    }, { passive: false });

    st.addEventListener('dblclick', function (e) {
      if (e.target.closest('.dgmini,.dgfloat,.dgstate')) return;
      var r = st.getBoundingClientRect();
      if (e.altKey) fit(); else zoomAt(e.clientX - r.left, e.clientY - r.top, view().zoom * 1.6);
      view().autoFit = false; syncFitToggle(); markSoon();
    });

    var mini = u.$('#dgMini');
    if (mini) {
      var md = false;
      mini.addEventListener('pointerdown', function (e) {
        e.stopPropagation(); md = true;
        try { mini.setPointerCapture(e.pointerId); } catch (err) {}
        miniJump(e);
      });
      mini.addEventListener('pointermove', function (e) { if (md) miniJump(e); });
      mini.addEventListener('pointerup', function () { md = false; markSoon(); });
      mini.addEventListener('pointercancel', function () { md = false; });
    }
    repaint();
  }

  document.addEventListener('keydown', function (e) {
    if (!GC.P || GC.P.ui.tab !== 'diagrams') return;
    var t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var v = view(), st = stage(); if (!st) return;
    var k = e.key;
    if (k === 'Escape' && expanded) { e.preventDefault(); toggleExpand(); return; }
    if (k === '+' || k === '=') { e.preventDefault(); setZoom(v.zoom * 1.25); return; }
    if (k === '-' || k === '_') { e.preventDefault(); setZoom(v.zoom / 1.25); return; }
    if (k === '0') { e.preventDefault(); setZoom(1); center(); return; }
    if (k === 'f' || k === 'F' || k === 'а' || k === 'А') { e.preventDefault(); fit(); return; }
    if (k === 'g' || k === 'G') { e.preventDefault(); action('grid'); return; }
    if (k === 'm' || k === 'M') { e.preventDefault(); action('mini'); return; }
    var step = e.shiftKey ? 160 : 60;
    if (k === 'ArrowLeft') { e.preventDefault(); v.x += step; v.autoFit = false; applyTransform(); markSoon(); }
    else if (k === 'ArrowRight') { e.preventDefault(); v.x -= step; v.autoFit = false; applyTransform(); markSoon(); }
    else if (k === 'ArrowUp') { e.preventDefault(); v.y += step; v.autoFit = false; applyTransform(); markSoon(); }
    else if (k === 'ArrowDown') { e.preventDefault(); v.y -= step; v.autoFit = false; applyTransform(); markSoon(); }
  });

  window.addEventListener('resize', u.debounce(function () {
    if (!GC.P || GC.P.ui.tab !== 'diagrams') return;
    if (view().autoFit) fit(); else { updateHud(); updateMini(); }
  }, 220));

  function refresh(src) {
    if (src === 'dgZoom') { applyTransform(); return; }
    if (src === 'dgHeight') { applyHeight(); updateHud(); updateMini(); return; }
    if (['dgFont', 'dgNode', 'dgRank', 'dgPad'].indexOf(src) >= 0) { repaintSoon(); return; }
  }
  function leave() {
    expanded = false;
    var st = stage(); if (st) st.classList.remove('expanded');
    pointers.clear(); drag = null; pinch = null;
    clearTimeout(repaintTimer); renderToken++;
    if (miniUrl) { URL.revokeObjectURL(miniUrl); miniUrl = null; }
  }

  GC.views.diagrams = {
    render: render, bind: bind, refresh: refresh, leave: leave,
    railHTML: railHTML, bindRail: bindRail, repaint: repaint
  };
})();