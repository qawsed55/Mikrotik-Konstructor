(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  function barInner(a) {
    var R = d.rootDown();
    var used = a.reduce(function (s, x) { return s + x.got; }, 0);
    var h = '';
    a.forEach(function (x) {
      var w = x.got / R * 100;
      if (w <= 0) return;
      var p = GC.model.PAT[x.t.pat] || GC.model.PAT.diag;
      h += '<div class="simseg" style="width:' + w.toFixed(3) + '%;background-color:' + x.t.c +
        ';background-image:' + p.img + ';background-size:' + p.size + '" title="' +
        u.esc(x.t.n) + ': ' + x.got.toFixed(1) + ' Мбит">' +
        (w > 9 ? u.esc(x.t.k) + ' ' + x.got.toFixed(0) + 'M' : '') + '</div>';
    });
    if (used < R) {
      h += '<div class="simseg" style="width:' + ((R - used) / R * 100).toFixed(3) +
        '%;background-image:repeating-linear-gradient(45deg,var(--surface2) 0 6px,var(--bg2) 6px 12px);color:var(--txt3)">свободно ' +
        (R - used).toFixed(0) + 'M</div>';
    }
    return h;
  }
  GC.simBar = function (a) { return '<div class="simbar">' + barInner(a) + '</div>'; };
  GC.simBarInner = barInner;

  function allocRows(a) {
    return a.map(function (x) {
      return '<div class="row" style="justify-content:space-between;padding:5px 0;border-bottom:1px solid color-mix(in oklab,var(--line) 55%,transparent)">' +
        '<span class="row tight"><i class="qsw" style="background:' + x.t.c + '"></i>' +
        '<b class="fs12">' + u.esc(x.t.n) + '</b><span class="bdg mut">prio ' + x.t.prio + '</span></span>' +
        '<span class="mono fs11 dim">' + x.t.clients + ' кл · ' + x.got.toFixed(1) + ' Мбит · <b style="color:' +
        x.t.c + '">' + x.per.toFixed(1) + '</b> на клиента</span></div>';
    }).join('');
  }

  function render() {
    var V = d.validate();
    var bad = V.filter(function (v) { return v.lv === 'bad'; }).length;
    var warn = V.filter(function (v) { return v.lv === 'warn'; }).length;
    var a = d.alloc();
    var S = GC.P.settings;
    var randCount = GC.P.wifi.filter(function (w) { return u.isRandomMac(w.mac); }).length;

    var legend = [
      ['var(--dom)', 'Провайдер / WAN', 'solid'],
      ['var(--cyan)', 'Офис LAN', 'solid'],
      ['var(--lime)', 'Wi-Fi / CAPsMAN', 'solid'],
      ['var(--amber)', 'Цех и оптика', 'solid'],
      ['var(--mag)', 'VLAN ' + S.cncVlan + ' поверх LAN', 'dash'],
      ['var(--red)', 'Гостевой туннель', 'dash'],
      ['var(--violet)', 'Виртуализация', 'solid'],
      ['var(--warm)', 'Оптическое волокно', 'dot']
    ];

    var stats =
      '<div class="grid g4 mb">' +
      '<div class="stat" style="--acc:var(--cyan)"><b>' + GC.P.devices.length + '</b><span>устройств</span><small>' +
      GC.P.devices.filter(function (x) { return x.dhcp === 'reserve'; }).length + ' резерваций · ' +
      GC.P.devices.filter(function (x) { return !x.inet; }).length + ' без интернета</small></div>' +
      '<div class="stat" style="--acc:var(--lime)"><b>' + GC.P.wifi.length + '</b><span>Wi-Fi клиентов</span><small>' +
      GC.P.wifi.filter(function (w) { return w.group === 'TRUSTED'; }).length + ' доверенных · ' + randCount + ' случайных MAC</small></div>' +
      '<div class="stat" style="--acc:var(--mag)"><b>' + GC.P.vpn.length + '</b><span>VPN-клиентов</span><small>' +
      GC.P.vpn.filter(function (v) { return v.type !== 'l2tp'; }).length + ' WireGuard · ' +
      GC.P.vpn.filter(function (v) { return v.type === 'l2tp'; }).length + ' L2TP</small></div>' +
      '<div class="stat" style="--acc:' + (bad ? 'var(--red)' : warn ? 'var(--amber)' : 'var(--lime)') + '"><b>' +
      bad + '/' + warn + '</b><span>ошибок / внимания</span><small>' +
      (bad ? 'есть блокирующие замечания' : warn ? 'можно работать, но проверьте' : 'конфиг согласован') + '</small></div>' +
      '</div>';

    var topoCard =
      '<div class="card mb"><div class="card-h"><h3>Структура сети</h3>' +
      '<span class="sub">Наведите на узел — подсветятся его связи. Клик — переход к разделу.</span>' +
      '<span class="pill mono">' + GC.P.caps.length + ' радио · каналы ' +
      GC.P.caps.map(function (c) { return c.ch; }).join(' / ') + '</span></div>' +
      '<div class="topo" id="topoSvg">' + GC.topo.svg() + '<div class="ttip" id="ttip"></div></div>' +
      '<div class="legend">' + legend.map(function (l) {
        var dash = l[2] === 'dash' ? 'stroke-dasharray="5 4"' : l[2] === 'dot' ? 'stroke-dasharray="1 4"' : '';
        return '<div class="lgi"><svg viewBox="0 0 26 9"><path d="M1 5h24" stroke="' + l[0] +
          '" stroke-width="2.6" ' + dash + '/></svg>' + u.esc(l[1]) + '</div>';
      }).join('') + '</div></div>';

    var diagChips = Object.keys(GC.gen.DIAGS).map(function (k) {
      return '<button class="dgchip" data-diag="' + k + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">' +
        '<rect x="3" y="3" width="7" height="6" rx="1"/><rect x="14" y="15" width="7" height="6" rx="1"/>' +
        '<path d="M6.5 9v3a3 3 0 0 0 3 3h4.5"/></svg>' +
        u.esc(GC.gen.DIAGS[k].n) + '</button>';
    }).join('');

    var midGrid =
      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Распределение канала</h3>' +
      '<span class="sub">' + d.rootDown() + ' Мбит вниз · PCQ + приоритеты</span></div>' +
      '<div class="card-b"><div class="simbar" id="ovBar">' + barInner(a) + '</div>' +
      '<div class="mt" id="ovRows">' + allocRows(a) + '</div>' +
      '<div class="note mt">Модель HTB: сначала гарантии, затем остаток по приоритету. ' +
      'Число клиентов и пороги — раздел «Очереди».</div></div></div>' +

      '<div class="card"><div class="card-h"><h3>Схемы Mermaid</h3>' +
      '<span class="sub">отдельная вкладка с масштабом и панорамой</span>' +
      '<button class="btn sm p" id="ovDiag">Открыть холст</button></div>' +
      '<div class="card-b"><div class="dgchips">' + diagChips + '</div>' +
      '<div class="note mt">Схемы строятся из текущих настроек: адресный план, изоляция цеха, VPN-хаб, ' +
      'дерево очередей, DNS-failover и миграция принтеров. На холсте доступны масштаб колесом, ' +
      'перетаскивание мышью, миникарта и выгрузка SVG / PNG.</div>' +
      '<div class="hr"></div>' +
      '<div class="row tight"><span class="dgbadge">6 схем</span>' +
      '<span class="dgbadge">экспорт SVG · PNG · .mmd</span>' +
      '<span class="dgbadge">масштаб 12–600 %</span></div>' +
      '</div></div>' +
      '</div>';

    var vlist = V.length ? V.slice(0, 14).map(function (v) {
      var icon = v.lv === 'bad' ? '!' : v.lv === 'warn' ? '?' : 'i';
      return '<div class="vitem ' + v.lv + '"><div class="vi">' + icon + '</div>' +
        '<div class="vt"><b>' + u.esc(v.t) + '</b><span class="dim">' + u.esc(v.d) + '</span></div>' +
        (v.go ? '<button class="btn sm g" data-go="' + v.go + '">→</button>' : '') + '</div>';
    }).join('') : '<div class="empty">Замечаний нет — конфиг согласован.</div>';

    var bottomGrid =
      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Замечания конфигуратора</h3>' +
      '<span class="sub">' + V.length + ' шт · адреса, ключи, очереди, списки</span></div>' +
      '<div class="card-b"><div class="vlist">' + vlist +
      (V.length > 14 ? '<div class="note mt">…и ещё ' + (V.length - 14) + '. Полный список — в разделе «Описание».</div>' : '') +
      '</div></div></div>' +
      '<div class="card"><div class="card-h"><h3>Как этим управлять</h3>' +
      '<span class="sub">одна точка изменения — списки</span></div>' +
      '<div class="card-b"><div class="docs" style="font-size:12.5px">' +
      '<p>Правила firewall и очереди ссылаются <strong>только на списки</strong>. ' +
      'Чтобы что-то поменять, допишите строку в список — правила трогать не нужно.</p><ul>' +
      '<li>Новый сотрудник по Wi-Fi → раздел <strong>Wi-Fi</strong>: MAC, владелец, группа.</li>' +
      '<li>Разрешить нагрузить канал → <code>TRUSTED</code>. Прижать → <code>LOW</code>.</li>' +
      '<li>Закрыть интернет устройству → выключить «Интернет» в карточке (<code>No_Inets</code>).</li>' +
      '<li>Дать ПК доступ к станкам → <code>OFFICE_TO_CNC</code>.</li>' +
      '<li>Ограничить VPN-клиента → <code>VPN_LIMITED</code> + <code>VPN_ALLOWED_TARGETS</code>.</li></ul>' +
      '<blockquote>Работаете на живую: WinBox подключайте <strong>по MAC</strong>, ' +
      'конфиг применяйте через <code>/import</code>, а не вставкой в терминал.</blockquote></div>' +
      '<div class="hr"></div><dl class="kv">' +
      '<dt>Ключ офиса</dt><dd class="row tight"><span style="flex:1">' + u.esc(GC.P.routerKeys.publicKey) +
      '</span><button class="btn sm g" id="cpPub">копия</button></dd>' +
      '<dt>X25519</dt><dd>' + (GC.crypto.OK
        ? '<span class="bdg ok"><i class="dot"></i>RFC 7748 вектор пройден</span>'
        : '<span class="bdg bad"><i class="dot"></i>самопроверка не пройдена</span>') + '</dd>' +
      '<dt>IPsec secret</dt><dd class="row tight"><span style="flex:1">' + u.esc(GC.P.settings.ipsec) +
      '</span><button class="btn sm g" id="cpIpsec">копия</button></dd>' +
      '</dl></div></div></div>';

    return '<div class="sect-h"><h2>Обзор сети <em>' + u.esc(GC.P.meta.name) + '</em></h2>' +
      '<p>' + u.esc(GC.P.meta.desc) + '</p></div>' + stats + topoCard + midGrid + bottomGrid;
  }

  function bind() {
    GC.topo.bind();
    var p = u.$('#cpPub');
    if (p) p.onclick = function () { u.copy(GC.P.routerKeys.publicKey); };
    var i = u.$('#cpIpsec');
    if (i) i.onclick = function () { u.copy(GC.P.settings.ipsec); };
    u.$$('[data-go]').forEach(function (b) {
      b.onclick = function () {
        GC.P.ui.tab = b.getAttribute('data-go');
        GC.store.mark();
        GC.ui.render();
      };
    });
    function openDiag(key) {
      GC.P.ui.diag = key;
      GC.P.ui.tab = 'diagrams';
      GC.P.ui.mmView.autoFit = true;
      GC.store.mark();
      GC.ui.render();
      GC.store.tick(760);
    }
    var od = u.$('#ovDiag');
    if (od) od.onclick = function () { openDiag(GC.P.ui.diag); };
    u.$$('[data-diag]').forEach(function (b) {
      b.onclick = function () { openDiag(b.getAttribute('data-diag')); };
    });
  }

  function refresh() {
    var a = d.alloc();
    var bar = u.$('#ovBar');
    if (bar) bar.innerHTML = GC.simBarInner(a);
    var rows = u.$('#ovRows');
    if (rows) rows.innerHTML = allocRows(a);
  }

  GC.views.overview = { render: render, bind: bind, refresh: refresh };
})();