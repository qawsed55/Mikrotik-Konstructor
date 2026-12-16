/* =====================================================================
   Вкладка WAN: транспорт, аплинк, MAC порта, маршруты, доступ с нуля.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;
  var _expFile = 'wan.rsc';

  function W() { return GC.wan; }
  function S() { return GC.wan.S(); }

  function mutate(fn, msg, kind) {
    GC.store.snap(); fn(); GC.store.mark(); GC.ui.renderView();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }
  function soft() {
    var st = u.$('#wStats'); if (st) st.innerHTML = statHtml();
    var code = u.$('#wCode'); if (code) code.innerHTML = u.hl(W().pre() + '\n' + W().post());
    var ef = u.$('#wEffBig'); if (ef) ef.textContent = W().eff();
    var ch = u.$('#wChain'); if (ch) ch.innerHTML = chainHtml();
    var mc = u.$('#wMacCur'); if (mc) mc.textContent = macLabel();
    var cnt = u.$('#wRuleCount'); if (cnt) cnt.textContent = W().ruleCount() + ' команд';
    GC.ui.renderTabs();
  }

  function macLabel() {
    var w = S();
    if (w.macMode === 'keep') return 'без изменений';
    if (w.macMode === 'factory') return 'заводской';
    return w.mac || 'не задан';
  }
  function chainHtml() {
    var w = S(), parts = [w.phys];
    if (w.vlanOn) parts.push('wan-vlan');
    if (w.transport !== 'none') parts.push(w.transport === 'static' ? 'статика' : 'DHCP');
    if (w.uplink !== 'none') parts.push(W().eff());
    return parts.map(function (p, i) {
      return (i ? '<i>→</i>' : '') + '<b>' + u.esc(p) + '</b>';
    }).join('');
  }
  function statHtml() {
    var w = S(), ch = W().checks();
    var bad = ch.filter(function (x) { return x.lv === 'bad'; }).length;
    var warn = ch.filter(function (x) { return x.lv === 'warn'; }).length;
    return '<span>команд <b>' + W().ruleCount() + '</b></span>' +
      '<span>транспорт <b>' + w.transport + '</b></span>' +
      '<span>аплинк <b>' + w.uplink + '</b></span>' +
      '<span>MTU <b>' + (W().isTunnel() ? w.mtu : 1500) + '</b></span>' +
      '<span class="' + (bad ? 'bad' : 'ok') + '">ошибок <b>' + bad + '</b></span>' +
      (warn ? '<span class="warn">внимания <b>' + warn + '</b></span>' : '');
  }

  function modesHtml(kind, list, cur) {
    return '<div class="wmodes">' + list.map(function (m) {
      return '<div class="wmode ' + (cur === m.k ? 'on' : '') + '" data-wmode="' + kind + '" data-val="' + m.k + '" style="--wc:' + m.c + '">' +
        '<b>' + u.esc(m.n) + (cur === m.k ? '<em>выбрано</em>' : '') + '</b>' +
        '<p>' + u.esc(m.d) + '</p></div>';
    }).join('') + '</div>';
  }

  function render() {
    if (!W()) return '<div class="card"><div class="card-b"><div class="vitem bad"><div class="vi">!</div><div class="vt">' +
      '<b>Модуль WAN не загружен</b><span class="dim">Проверьте файл js/wan.js и подключение в index.html.</span></div></div></div></div>';
    var w = S(), st = GC.P.settings, ch = W().checks(), tun = W().isTunnel();
    var files = W().files();
    var cur = files.find(function (f) { return f.n === _expFile; }) || files[0];
    _expFile = cur.n;
    var text = '';
    try { text = cur.g(); } catch (e) { text = '# Ошибка генерации: ' + (e && e.message || e); }

    var chHtml = ch.length ? '<div class="vlist">' + ch.map(function (x) {
      return '<div class="vitem ' + x.lv + '"><div class="vi">' + (x.lv === 'bad' ? '!' : x.lv === 'warn' ? '?' : 'i') + '</div>' +
        '<div class="vt"><b>' + u.esc(x.t) + '</b><span class="dim">' + u.esc(x.d) + '</span></div></div>';
    }).join('') + '</div>' : '<div class="vitem info"><div class="vi">✓</div><div class="vt"><b>Замечаний нет</b>' +
      '<span class="dim">Транспорт, аплинк, маршруты и MAC согласованы.</span></div></div>';

    var boot = [
      ['auto', 'Мосты и порты', 'bridge и guestWiFiBridge создаются при отсутствии, ether2 нормализуется, порты вводятся в мост.'],
      ['auto', 'Адресация и DHCP офиса', 'Адрес шлюза, пулы, сети, резервации по MAC из списка устройств.'],
      ['auto', 'WAN', 'Транспорт, аплинк, VLAN провайдера, MAC порта, маршруты, MSS clamp.'],
      ['auto', 'Firewall и защита', 'Полный набор правил с нуля, списки, лестница эскалации, лимиты VPN-портов.'],
      ['auto', 'Шейпер', 'Метки по списку WAN, PCQ, дерево очередей под ваш канал.'],
      ['auto', 'Wi-Fi и CAPsMAN', 'Каналы, профили, provisioning, access-list по MAC, локальный fallback.'],
      ['auto', 'VPN', 'Интерфейсы WireGuard, пиры, маршруты, L2TP/IPsec-сервер и учётные записи.'],
      ['auto', 'DNS и отказоустойчивость', 'DNS роутера на Pi-hole, netwatch и переключение на DNS провайдера.'],
      ['hand', 'Реквизиты провайдера', 'Адрес, шлюз, логин, пароль, тег VLAN и MAC привязки — от оператора.'],
      ['hand', 'Кабели и питание', 'Физическая коммутация, POE, оптика, порядок портов.'],
      ['hand', 'Имена точек доступа', '/system identity на каждой точке должен совпадать с provisioning.'],
      ['hand', 'Белый список защиты', 'Внешние адреса дома и матери до включения эскалации.']
    ].map(function (x) {
      return '<div class="it ' + x[0] + '"><span class="m">' + (x[0] === 'auto' ? '✓' : '!') + '</span>' +
        '<div style="flex:1"><b>' + u.esc(x[1]) + '</b><p>' + u.esc(x[2]) + '</p></div></div>';
    }).join('');

    return '<div class="wdeck">' +
      '<div class="wr">' +
      '<select id="wTransport" title="Транспортный уровень">' +
      W().TRANSPORTS.map(function (m) { return '<option value="' + m.k + '" ' + (w.transport === m.k ? 'selected' : '') + '>Транспорт: ' + m.n + '</option>'; }).join('') + '</select>' +
      '<select id="wUplink" title="Аплинк провайдера">' +
      W().UPLINKS.map(function (m) { return '<option value="' + m.k + '" ' + (w.uplink === m.k ? 'selected' : '') + '>Аплинк: ' + m.n + '</option>'; }).join('') + '</select>' +
      '<div class="wsep"></div>' +
      '<input type="text" id="wPhys" class="mono" style="width:calc(112px * var(--fs))" value="' + u.esc(w.phys) + '" title="Физический порт провайдера">' +
      '<button class="btn sm g" id="wMacBtn" data-tip="w:mac">MAC порта</button>' +
      '<span class="sp"></span>' +
      '<button class="btn sm g" id="wVerify">Проверка</button>' +
      '<button class="btn sm g" id="wBoot">Порядок с нуля</button>' +
      '<button class="btn sm p" id="wBuild">Собрать WAN</button>' +
      '</div>' +
      '<div class="wr sub">' +
      '<div class="wstat" id="wStats">' + statHtml() + '</div>' +
      '<span class="sp"></span>' +
      '<span class="note">Блок входит в geo_main.rsc: база первым, WAN последним.</span>' +
      '</div></div>' +

      '<div class="weff" data-tip="w:eff"><div><div class="lb">рабочий интерфейс в списке WAN</div>' +
      '<div class="big" id="wEffBig">' + u.esc(W().eff()) + '</div></div>' +
      '<span class="sp"></span>' +
      '<div class="chain" id="wChain">' + chainHtml() + '</div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Транспортный уровень</h3>' +
      '<span class="sub">что происходит на физическом порту</span>' +
      '<span class="bdg mut" id="wRuleCount">' + W().ruleCount() + ' команд</span></div>' +
      '<div class="card-b">' + modesHtml('transport', W().TRANSPORTS, w.transport) +
      '<div class="hr"></div>' +
      '<div class="fgrid">' +
      '<div class="f"><label>Физический порт</label><input type="text" id="wPhys2" class="mono" value="' + u.esc(w.phys) + '">' +
      '<span class="hint">Порт, в который приходит кабель провайдера</span></div>' +
      '<div class="f"><label>VLAN провайдера</label><div class="sw ' + (w.vlanOn ? 'on' : '') + '" data-wsw="vlanOn"><span>' +
      (w.vlanOn ? 'тег ' + w.vlanId : 'без тега') + '</span><i></i></div>' +
      '<span class="hint">Некоторые операторы тегируют интернет</span></div>' +
      (w.vlanOn ? '<div class="f"><label>Тег VLAN</label><input type="number" id="wVlan" min="1" max="4094" value="' + w.vlanId + '"></div>' : '') +
      (w.transport === 'static'
        ? '<div class="f"><label>Адрес и маска</label><input type="text" id="wIp" class="mono" value="' + u.esc(w.ip) + '" placeholder="88.88.80.77/24">' +
          '<span class="hint">Ровно как выдал оператор</span></div>' +
          '<div class="f"><label>Шлюз</label><input type="text" id="wGw" class="mono" value="' + u.esc(w.gw) + '" placeholder="88.88.80.1"></div>'
        : '') +
      (w.transport === 'dhcp'
        ? '<div class="f"><label>DNS от провайдера</label><div class="sw ' + (w.usePeerDns ? 'on' : '') + '" data-wsw="usePeerDns"><span>' +
          (w.usePeerDns ? 'принимать' : 'игнорировать') + '</span><i></i></div>' +
          '<span class="hint">Обычно выключено: DNS указывает на Pi-hole</span></div>' +
          '<div class="f"><label>Имя хоста в DHCP</label><input type="text" id="wHostname" value="' + u.esc(w.hostname) + '" placeholder="не обязательно"></div>'
        : '') +
      '</div>' +
      (w.transport === 'dhcp' ? '<div class="wnote mt"><div class="vi">!</div><div style="flex:1">' +
        '<b>Привязка по MAC</b><p>Если оператор выдаёт адрес только знакомому устройству, клонируйте MAC прежнего роутера на этот порт. ' +
        'Иначе линк будет, а адреса не будет.</p></div></div>' : '') +
      '</div></div>' +

      '<div class="card"><div class="card-h"><h3>Аплинк провайдера</h3>' +
      '<span class="sub">нужна ли сессия поверх транспорта</span></div>' +
      '<div class="card-b">' + modesHtml('uplink', W().UPLINKS, w.uplink) +
      (tun ? '<div class="hr"></div><div class="wcred">' +
        (w.uplink !== 'pppoe' ? '<div class="f wide"><label>Сервер провайдера</label><input type="text" id="wServer" class="mono" value="' +
          u.esc(w.server) + '" placeholder="l2tp.operator.ru или IP"></div>' : '') +
        '<div class="f"><label>Логин</label><input type="text" id="wUser" value="' + u.esc(w.user) + '" autocomplete="off"></div>' +
        '<div class="f"><label>Пароль</label><div class="row tight"><input type="text" id="wPass" class="mono" value="' +
        u.esc(w.pass) + '" style="flex:1" autocomplete="off"><button class="btn sm g" id="wPassGen" title="Сгенерировать стойкий пароль">gen</button></div></div>' +
        (w.uplink === 'pppoe'
          ? '<div class="f"><label>AC-name</label><input type="text" id="wAc" value="' + u.esc(w.ac) + '" placeholder="обычно пусто"></div>' +
            '<div class="f"><label>Service-name</label><input type="text" id="wService" value="' + u.esc(w.service) + '" placeholder="обычно пусто"></div>'
          : '') +
        (w.uplink === 'l2tp'
          ? '<div class="f"><label>IPsec поверх L2TP</label><div class="sw ' + (w.useIpsec ? 'on' : '') + '" data-wsw="useIpsec"><span>' +
            (w.useIpsec ? 'включён' : 'выключен') + '</span><i></i></div></div>' +
            (w.useIpsec ? '<div class="f"><label>IPsec secret</label><input type="text" id="wIpsec" class="mono" value="' + u.esc(w.ipsecSecret) + '"></div>' : '')
          : '') +
        '</div>' +
        '<div class="note mt">MTU, MRU, keepalive и дистанции маршрутов — в панели справа. Для PPPoE обычно 1492, L2TP 1450, PPTP 1460.</div>'
        : '<div class="note mt">Прямой линк: маршрут придёт из статики или DHCP, туннель не создаётся.</div>') +
      '</div></div>' +
      '</div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>MAC физического порта</h3>' +
      '<span class="sub">привязка у оператора</span>' +
      '<button class="btn sm g" id="wMacCmd">Команды</button></div>' +
      '<div class="card-b">' +
      '<div class="wmac ' + (w.macMode === 'set' ? 'warn' : '') + ' mb"><div><div class="lb">что уйдёт в конфиг</div>' +
      '<div class="cur" id="wMacCur">' + u.esc(macLabel()) + '</div></div><span class="sp"></span>' +
      '<span class="bdg ' + (w.macMode === 'keep' ? 'mut' : 'warn') + '">' +
      (w.macMode === 'keep' ? 'не трогаем' : w.macMode === 'factory' ? 'сброс' : 'клонирование') + '</span></div>' +
      '<div class="row mb">' +
      '<button class="btn sm ' + (w.macMode === 'keep' ? 'p' : 'g') + '" data-wmac="keep">Не менять</button>' +
      '<button class="btn sm ' + (w.macMode === 'set' ? 'p' : 'g') + '" data-wmac="set">Прописать</button>' +
      '<button class="btn sm ' + (w.macMode === 'factory' ? 'p' : 'g') + '" data-wmac="factory">Заводской</button>' +
      '</div>' +
      (w.macMode === 'set' ? '<div class="fgrid">' +
        '<div class="f wide"><label>MAC порта</label><div class="row tight">' +
        '<input type="text" id="wMac" class="mono" maxlength="17" value="' + u.esc(w.mac) + '" placeholder="AA:BB:CC:DD:EE:FF" style="flex:1">' +
        '<button class="btn sm g" id="wMacRand">Случайный</button></div>' +
        '<span class="hint">Unicast, первый октет чётный. Обычно это MAC прежнего роутера или ПК, который был подключён напрямую.</span></div>' +
        '<div class="f wide"><label>Взять у устройства проекта</label><select id="wMacPick"><option value="">выберите устройство…</option>' +
        GC.P.devices.filter(function (x) { return u.isMac(x.mac); }).map(function (x) {
          return '<option value="' + u.esc(x.mac) + '">' + u.esc(x.name + ' · ' + x.mac) + '</option>';
        }).join('') + '</select></div>' +
        '</div>' : '') +
      '<div class="wnote info mt"><div class="vi">i</div><div style="flex:1"><b>Когда это нужно</b>' +
      '<p>При DHCP с привязкой и при статике с фильтрацией по MAC. Смена адреса кратко роняет линк, поэтому делайте её до импорта ' +
      'или подключайтесь по MAC через LAN.</p></div></div>' +
      '</div></div>' +

      '<div class="card"><div class="card-h"><h3>Доступ и DNS</h3>' +
      '<span class="sub">заведение устройства с нуля</span></div>' +
      '<div class="card-b"><div class="fgrid">' +
      '<div class="f"><label>Идентификатор роутера</label><input type="text" id="wIdentity" value="' + u.esc(w.identity) + '">' +
      '<span class="hint">Виден в WinBox Neighbors и в CAPsMAN provisioning</span></div>' +
      '<div class="f"><label>Мосты</label><div class="sw ' + (w.ensureBridge ? 'on' : '') + '" data-wsw="ensureBridge"><span>' +
      (w.ensureBridge ? 'создавать при отсутствии' : 'считать существующими') + '</span><i></i></div></div>' +
      '<div class="f"><label>Пароль в конфиге</label><div class="sw ' + (w.setAdminPass ? 'on' : '') + '" data-wsw="setAdminPass"><span>' +
      (w.setAdminPass ? 'задаётся' : 'не меняется') + '</span><i></i></div>' +
      '<span class="hint">Пароль попадёт в файл проекта и в .rsc</span></div>' +
      (w.setAdminPass ? '<div class="f"><label>Пользователь</label><input type="text" id="wAdminUser" value="' + u.esc(w.adminUser) + '"></div>' +
        '<div class="f wide"><label>Пароль</label><div class="row tight">' +
        '<input type="text" id="wAdminPass" class="mono" value="' + u.esc(w.adminPass) + '" style="flex:1">' +
        '<button class="btn sm g" id="wAdminGen">gen</button>' +
        '<button class="btn sm g" id="wAdminCopy">копия</button></div>' +
        '<span class="hint">Запишите до импорта: после применения вход будет по нему</span></div>' : '') +
      '<div class="f"><label>DNS провайдера 1</label><input type="text" id="wDns1" class="mono" value="' + u.esc(st.dns1) + '"></div>' +
      '<div class="f"><label>DNS провайдера 2</label><input type="text" id="wDns2" class="mono" value="' + u.esc(st.dns2) + '"></div>' +
      '</div>' +
      '<div class="note mt">DNS роутера указывает на Pi-hole, а эти два адреса — резерв на случай его аварии. ' +
      'Поэтому DNS от провайдера по DHCP или PPPoE по умолчанию не принимается.</div>' +
      '</div></div>' +
      '</div>' +

      '<div class="card mb"><div class="card-h"><h3>Что конфиг делает сам и что остаётся вам</h3>' +
      '<span class="sub">роутер заводится с нуля, от старого конфига ничего не нужно</span></div>' +
      '<div class="card-b"><div class="wboot">' + boot + '</div>' +
      '<div class="note mt">Единственный рудимент прежней сети — блок миграции старой подсети, и только если он включён во вкладке «Сеть».</div>' +
      '</div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Замечания</h3><span class="sub">' + ch.length + ' шт</span></div>' +
      '<div class="card-b">' + chHtml + '</div></div>' +
      '<div class="card"><div class="card-h"><h3>Проверка после применения</h3>' +
      '<span class="sub">по порядку, каждая команда отвечает на свой вопрос</span>' +
      '<button class="btn sm g" id="wVerify2">Скопировать</button></div>' +
      '<div class="card-b"><div class="codebox" style="max-height:340px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.hl(W().verifyCmd()) + '</pre></div></div></div>' +
      '</div>' +

      '<div class="card"><div class="card-h"><h3>Команды</h3><span class="sub">' + u.esc(cur.t) + '</span>' +
      '<button class="btn sm g" id="wCopy">Копировать</button>' +
      '<button class="btn sm p" id="wDl">Скачать</button></div>' +
      '<div class="codewrap" style="border:0;border-radius:0">' +
      '<div class="files">' + files.map(function (f) {
        return '<div class="file ' + (f.n === cur.n ? 'on' : '') + '" data-wfile="' + u.esc(f.n) + '">' +
          '<div style="min-width:0"><div class="fn">' + u.esc(f.n) + '</div>' +
          '<div class="fs11 mut">' + u.esc(f.t) + '</div></div>' +
          '<span class="fs">' + u.esc(f.n.split('.').pop()) + '</span></div>';
      }).join('') + '</div>' +
      '<div><div class="codebar"><b class="mono fs13">' + u.esc(cur.n) + '</b>' +
      '<span class="bdg mut">' + text.split('\n').length + ' строк</span></div>' +
      '<div class="codebox" style="max-height:460px"><pre id="wCode">' + u.hl(text) + '</pre></div></div>' +
      '</div></div>';
  }

  /* ---------- правая панель ---------- */
  function railHTML() {
    var w = S(), tun = W().isTunnel();
    return '<div class="rcard"><h4>Линк</h4>' +
      '<div class="ctl"><div class="ctl-l"><label>Транспорт</label></div><select id="wrTransport">' +
      W().TRANSPORTS.map(function (m) { return '<option value="' + m.k + '" ' + (w.transport === m.k ? 'selected' : '') + '>' + m.n + '</option>'; }).join('') + '</select></div>' +
      '<div class="ctl"><div class="ctl-l"><label>Аплинк</label></div><select id="wrUplink">' +
      W().UPLINKS.map(function (m) { return '<option value="' + m.k + '" ' + (w.uplink === m.k ? 'selected' : '') + '>' + m.n + '</option>'; }).join('') + '</select></div>' +
      '<div class="ctl"><div class="ctl-l"><label>MAC порта</label></div><select id="wrMac">' +
      '<option value="keep" ' + (w.macMode === 'keep' ? 'selected' : '') + '>не менять</option>' +
      '<option value="set" ' + (w.macMode === 'set' ? 'selected' : '') + '>прописать</option>' +
      '<option value="factory" ' + (w.macMode === 'factory' ? 'selected' : '') + '>заводской</option></select></div>' +
      GC.ui.toggle('wVlanOn', 'VLAN провайдера', w.vlanOn) +
      (w.vlanOn ? GC.ui.slider('wrVlan', 'Тег VLAN', w.vlanId, 1, 4094, 1, '') : '') +
      '</div>' +
      '<div class="rcard"><h4>Канал</h4>' +
      GC.ui.slider('wrDown', 'Канал вниз', GC.P.settings.wanDown, 5, 500, 5, ' Мбит') +
      GC.ui.slider('wrUp', 'Канал вверх', GC.P.settings.wanUp, 5, 500, 5, ' Мбит') +
      GC.ui.slider('wrLoad', 'Загрузка очереди', GC.P.settings.queueLoad, 80, 100, 1, ' %') +
      '<div class="note">Корень очередей считается от этих значений.</div></div>' +
      (tun ? '<div class="rcard"><h4>Сессия</h4>' +
        GC.ui.slider('wrMtu', 'MTU', w.mtu, 1280, 1500, 2, '') +
        GC.ui.slider('wrMru', 'MRU', w.mru, 1280, 1500, 2, '') +
        GC.ui.slider('wrKeep', 'Keepalive', w.keepalive, 0, 120, 5, ' с') +
        GC.ui.slider('wrUpDist', 'Дистанция туннеля', w.uplinkDistance, 1, 10, 1, '') +
        (w.transport === 'dhcp' ? GC.ui.slider('wrDhcpDist', 'Дистанция транспорта', w.dhcpDistance, 1, 20, 1, '') : '') +
        GC.ui.toggle('wClamp', 'MSS clamp', w.clampMss) +
        GC.ui.toggle('wDial', 'Dial on demand', w.dialOnDemand) +
        GC.ui.toggle('wPeerDns', 'DNS от провайдера', w.usePeerDns) +
        '</div>' : '<div class="rcard"><h4>Маршрут</h4>' +
        GC.ui.slider('wrDhcpDist', 'Дистанция маршрута', w.dhcpDistance, 1, 20, 1, '') +
        GC.ui.toggle('wClamp', 'MSS clamp', w.clampMss) +
        GC.ui.toggle('wCheckGw', 'Проверять шлюз ping', w.checkGateway) +
        GC.ui.toggle('wPeerDns', 'DNS от провайдера', w.usePeerDns) +
        '</div>') +
      '<div class="rcard"><h4>Действия</h4>' +
      '<div class="row tight"><button class="btn sm g" id="wrMacRand" style="flex:1">Случайный MAC</button>' +
      '<button class="btn sm g" id="wrPassGen" style="flex:1">Пароль</button></div>' +
      '<div class="row tight mt"><button class="btn sm g" id="wrReset" style="flex:1">Сброс</button>' +
      '<button class="btn sm g" id="wrPppoe" style="flex:1">Профиль PPPoE</button></div>' +
      '<div class="row tight mt"><button class="btn sm p" id="wrBuild" style="flex:1">Собрать WAN</button></div>' +
      '<div class="note mt">Профиль PPPoE ставит MTU 1492 и транспорт «без IP» — самый частый случай.</div></div>';
  }

  function bindRail() {
    var w = S(), st = GC.P.settings;
    function range(id, fn, unit, after) {
      var el = u.$('#' + id); if (!el) return;
      el.oninput = function () {
        var v = parseInt(el.value, 10); fn(v);
        var lb = u.$('#' + id + 'V'); if (lb) lb.textContent = v + (unit || '');
        GC.store.mark(); soft(); if (after) after(v);
      };
      el.onchange = function () { GC.ui.renderView(); };
    }
    range('wrVlan', function (v) { w.vlanId = v; }, '');
    range('wrDown', function (v) { st.wanDown = v; }, ' Мбит');
    range('wrUp', function (v) { st.wanUp = v; }, ' Мбит');
    range('wrLoad', function (v) { st.queueLoad = v; }, ' %');
    range('wrMtu', function (v) { w.mtu = v; }, '');
    range('wrMru', function (v) { w.mru = v; }, '');
    range('wrKeep', function (v) { w.keepalive = v; }, ' с');
    range('wrUpDist', function (v) { w.uplinkDistance = v; }, '');
    range('wrDhcpDist', function (v) { w.dhcpDistance = v; }, '');

    var t = u.$('#wrTransport');
    if (t) t.onchange = function () { mutate(function () { w.transport = t.value; }, 'Транспорт: ' + t.value); };
    var up = u.$('#wrUplink');
    if (up) up.onchange = function () { mutate(function () { applyUplink(up.value); }, 'Аплинк: ' + up.value); };
    var mc = u.$('#wrMac');
    if (mc) mc.onchange = function () { mutate(function () { w.macMode = mc.value; }, 'MAC: ' + mc.value); };

    [['wVlanOn', 'vlanOn'], ['wClamp', 'clampMss'], ['wDial', 'dialOnDemand'],
     ['wPeerDns', 'usePeerDns'], ['wCheckGw', 'checkGateway']].forEach(function (p) {
      var el = u.$('[data-sw="' + p[0] + '"]'); if (!el) return;
      el.onclick = function () { mutate(function () { w[p[1]] = !w[p[1]]; }, null); GC.store.tick(w[p[1]] ? 740 : 420); };
    });

    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('wrMacRand', function () { mutate(function () { w.macMode = 'set'; w.mac = W().randMac(); }, 'Случайный MAC: ' + w.mac, 'warn'); });
    on('wrPassGen', function () { mutate(function () { w.pass = GC.crypto.passGen(20); }, 'Пароль аплинка сгенерирован'); });
    on('wrReset', function () {
      mutate(function () { GC.P.wan = {}; S(); }, 'Настройки WAN сброшены');
    });
    on('wrPppoe', function () {
      mutate(function () {
        w.uplink = 'pppoe'; w.transport = 'none'; w.vlanOn = false;
        w.mtu = 1492; w.mru = 1492; w.keepalive = 30; w.uplinkDistance = 1;
        w.clampMss = true; w.usePeerDns = false; w.dialOnDemand = false;
      }, 'Профиль PPPoE применён');
    });
    on('wrBuild', build);
  }

  function applyUplink(k) {
    var w = S();
    w.uplink = k;
    if (k === 'pppoe') { w.mtu = 1492; w.mru = 1492; if (w.transport === 'static' && !w.ip) w.transport = 'none'; }
    else if (k === 'l2tp') { w.mtu = 1450; w.mru = 1450; if (w.transport === 'none') w.transport = 'dhcp'; if (w.dhcpDistance < 2) w.dhcpDistance = 2; }
    else if (k === 'pptp') { w.mtu = 1460; w.mru = 1460; if (w.transport === 'none') w.transport = 'dhcp'; if (w.dhcpDistance < 2) w.dhcpDistance = 2; }
    w.clampMss = true;
  }

  function build() {
    u.dlText('wan.rsc', W().pre() + '\n' + W().post());
    _expFile = 'wan.rsc';
    GC.ui.renderView();
    GC.ui.toast('wan.rsc сохранён. Он же входит в geo_main.rsc', 'ok');
    GC.store.tick(940, .06);
  }

  function bind() {
    if (!W()) return;
    var w = S(), st = GC.P.settings;

    var t = u.$('#wTransport');
    if (t) t.onchange = function () { mutate(function () { w.transport = t.value; }, 'Транспорт: ' + t.value); };
    var up = u.$('#wUplink');
    if (up) up.onchange = function () { mutate(function () { applyUplink(up.value); }, 'Аплинк: ' + up.value); };

    u.$$('[data-wmode]').forEach(function (el) {
      el.onclick = function () {
        var kind = el.getAttribute('data-wmode'), val = el.getAttribute('data-val');
        mutate(function () { if (kind === 'transport') w.transport = val; else applyUplink(val); }, null);
        GC.store.tick(700);
      };
    });
    u.$$('[data-wsw]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-wsw');
        mutate(function () {
          w[k] = !w[k];
          if (k === 'setAdminPass' && w.setAdminPass && !w.adminPass) w.adminPass = GC.crypto.passGen(18);
        }, null);
        GC.store.tick(w[k] ? 740 : 420);
      };
    });
    u.$$('[data-wmac]').forEach(function (el) {
      el.onclick = function () { mutate(function () { w.macMode = el.getAttribute('data-wmac'); }, null); };
    });

    function txt(id, fn, validate, msg) {
      var el = u.$('#' + id); if (!el) return;
      el.onchange = function () {
        var v = el.value.trim();
        if (validate && !validate(v)) { GC.ui.toast(msg || 'Некорректное значение', 'bad'); el.value = fn(); return; }
        mutate(function () { fn(v); }, null);
      };
    }
    txt('wPhys', function (v) { if (v != null) w.phys = v; return w.phys; }, function (v) { return /^[a-zA-Z0-9\-_.]+$/.test(v); }, 'Имя порта: буквы, цифры, дефис, точка');
    txt('wPhys2', function (v) { if (v != null) w.phys = v; return w.phys; }, function (v) { return /^[a-zA-Z0-9\-_.]+$/.test(v); }, 'Имя порта: буквы, цифры, дефис, точка');
    txt('wIp', function (v) { if (v != null) w.ip = v; return w.ip; }, u.isCIDR, 'Нужен адрес с маской, например 88.88.80.77/24');
    txt('wGw', function (v) { if (v != null) w.gw = v; return w.gw; }, u.isIP, 'Нужен корректный IP шлюза');
    txt('wServer', function (v) { if (v != null) w.server = v; return w.server; });
    txt('wUser', function (v) { if (v != null) w.user = v; return w.user; });
    txt('wPass', function (v) { if (v != null) w.pass = v; return w.pass; });
    txt('wAc', function (v) { if (v != null) w.ac = v; return w.ac; });
    txt('wService', function (v) { if (v != null) w.service = v; return w.service; });
    txt('wIpsec', function (v) { if (v != null) w.ipsecSecret = v; return w.ipsecSecret; });
    txt('wHostname', function (v) { if (v != null) w.hostname = v; return w.hostname; });
    txt('wIdentity', function (v) { if (v != null) w.identity = v; return w.identity; }, function (v) { return v.length > 0; }, 'Идентификатор не может быть пустым');
    txt('wAdminUser', function (v) { if (v != null) w.adminUser = v; return w.adminUser; }, function (v) { return v.length > 0; }, 'Имя пользователя пустое');
    txt('wAdminPass', function (v) { if (v != null) w.adminPass = v; return w.adminPass; });
    txt('wMac', function (v) { if (v != null) w.mac = v.toUpperCase(); return w.mac; }, W().unicastOk, 'Нужен unicast MAC вида AA:BB:CC:DD:EE:FF');
    txt('wDns1', function (v) { if (v != null) st.dns1 = v; return st.dns1; }, u.isIP, 'Нужен корректный IP');
    txt('wDns2', function (v) { if (v != null) st.dns2 = v; return st.dns2; }, u.isIP, 'Нужен корректный IP');

    var vl = u.$('#wVlan');
    if (vl) vl.onchange = function () {
      var v = parseInt(vl.value, 10);
      if (!(v >= 1 && v <= 4094)) { GC.ui.toast('Тег от 1 до 4094', 'bad'); vl.value = w.vlanId; return; }
      mutate(function () { w.vlanId = v; }, null);
    };

    var pick = u.$('#wMacPick');
    if (pick) pick.onchange = function () {
      if (!pick.value) return;
      mutate(function () { w.mac = pick.value.toUpperCase(); w.macMode = 'set'; }, 'MAC взят у устройства: ' + pick.value);
    };

    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('wMacRand', function () { mutate(function () { w.mac = W().randMac(); }, 'Случайный MAC: ' + w.mac, 'warn'); });
    on('wPassGen', function () { mutate(function () { w.pass = GC.crypto.passGen(20); }, 'Пароль аплинка сгенерирован'); });
    on('wAdminGen', function () { mutate(function () { w.adminPass = GC.crypto.passGen(18); }, 'Пароль роутера сгенерирован'); });
    on('wAdminCopy', function () { u.copy(w.adminPass); });
    on('wMacBtn', function () {
      var box = u.$('.wmac');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    on('wMacCmd', function () { u.copy(W().macCmd()); });
    on('wVerify', function () { u.copy(W().verifyCmd()); });
    on('wVerify2', function () { u.copy(W().verifyCmd()); });
    on('wBoot', function () { u.copy(W().bootstrapCmd()); });
    on('wBuild', build);

    u.$$('[data-wfile]').forEach(function (f) {
      f.onclick = function () { _expFile = f.getAttribute('data-wfile'); GC.ui.renderView(); };
    });
    var files = W().files(), cur = files.find(function (f) { return f.n === _expFile; }) || files[0];
    var cp = u.$('#wCopy'), dl = u.$('#wDl');
    if (cp) cp.onclick = function () { try { u.copy(cur.g()); } catch (e) { GC.ui.toast('Ошибка генерации', 'bad'); } };
    if (dl) dl.onclick = function () {
      try { u.dlText(cur.n, cur.g()); GC.ui.toast(cur.n + ' сохранён', 'ok'); GC.store.tick(880); }
      catch (e) { GC.ui.toast('Ошибка генерации', 'bad'); }
    };
  }

  function refresh() { if (GC.P && GC.P.ui.tab === 'wan') soft(); }
  function leave() {}

  GC.views.wan = {
    render: render, bind: bind, refresh: refresh, leave: leave,
    railHTML: railHTML, bindRail: bindRail
  };

  /* правая панель вкладки WAN */
  if (GC.ui && !GC.ui._wanRail) {
    var prevRail = GC.ui.renderRail;
    GC.ui.renderRail = function () {
      if (GC.P && GC.P.ui.tab === 'wan' && GC.views.wan) {
        var rail = u.$('#rail');
        document.documentElement.classList.remove('norail');
        if (rail) {
          rail.style.display = '';
          rail.innerHTML = '<div class="rail-h"><b>Параметры WAN</b><span class="ln"></span></div>' +
            GC.views.wan.railHTML();
          GC.views.wan.bindRail();
        }
        return;
      }
      prevRail();
    };
    GC.ui._wanRail = true;
  }
})();