/* =====================================================================
   WAN с нуля: транспорт (нет / статика / DHCP), аплинк (нет / PPPoE /
   L2TP / PPTP), VLAN провайдера, MAC на физическом порту, маршруты,
   MSS clamp и метки шейпера по списку WAN.

   Блок делится на две части:
   · pre  — база устройства, идёт ПЕРЕД основным конфигом;
   · post — сам WAN, идёт ПОСЛЕ основного конфига и гостевого блока.

   Файловые описания несут оба ключа: gen — для общего конвейера экспорта,
   g — для собственной вкладки. Обёртка gen.files дополнительно приводит
   описания всех модулей к одному виду.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  var TRANSPORTS = [
    { k: 'none', n: 'Без IP', c: 'var(--txt3)', d: 'Порт отдаётся туннелю целиком. Так работает PPPoE: адрес приходит внутри сессии.' },
    { k: 'static', n: 'Статический IP', c: 'var(--cyan)', d: 'Адрес, маска и шлюз от провайдера прописаны вручную. Самый предсказуемый вариант.' },
    { k: 'dhcp', n: 'DHCP от провайдера', c: 'var(--lime)', d: 'Адрес приходит автоматически. Часто привязан к MAC порта — клонируйте прежний MAC.' }
  ];
  var UPLINKS = [
    { k: 'none', n: 'Прямой линк', c: 'var(--cyan)', d: 'Провайдер отдаёт интернет прямо в порт. Шлюз или DHCP решают всё.' },
    { k: 'pppoe', n: 'PPPoE', c: 'var(--lime)', d: 'Самый частый вариант на домашнем и офисном ШПД: логин и пароль, MTU 1492.' },
    { k: 'l2tp', n: 'L2TP', c: 'var(--amber)', d: 'Встречается у части операторов. Нужен адрес сервера и транспортный IP под ним.' },
    { k: 'pptp', n: 'PPTP', c: 'var(--red)', d: 'Устаревший и небезопасный. Оставлен для старых подключений, включать только при необходимости.' }
  ];

  function S() {
    if (!GC.P) return null;
    if (!GC.P.wan || typeof GC.P.wan !== 'object') GC.P.wan = {};
    var w = GC.P.wan;
    var def = {
      phys: 'ether1',
      transport: 'static', uplink: 'none',
      macMode: 'keep', mac: '',
      vlanOn: false, vlanId: 10,
      ip: '', gw: '',
      usePeerDns: false, dhcpDistance: 1, hostname: '',
      server: '', user: '', pass: '', ac: '', service: '',
      useIpsec: false, ipsecSecret: '',
      mtu: 1492, mru: 1492, keepalive: 30, dialOnDemand: false, uplinkDistance: 1,
      clampMss: true, checkGateway: false,
      identity: 'GeoMain', ensureBridge: true,
      setAdminPass: false, adminUser: 'admin', adminPass: ''
    };
    Object.keys(def).forEach(function (k) { if (w[k] == null) w[k] = def[k]; });
    if ('clientId' in w) delete w.clientId;
    if (w.setAdminPass && !w.adminPass) w.adminPass = GC.crypto.passGen(18);
    GC.P.settings.wanIf = w.phys;
    return w;
  }

  function transportIface() {
    var w = S();
    return w.vlanOn ? 'wan-vlan' : w.phys;
  }
  function eff() {
    var w = S();
    if (w.uplink === 'pppoe') return 'pppoe-out1';
    if (w.uplink === 'l2tp') return 'l2tp-out1';
    if (w.uplink === 'pptp') return 'pptp-out1';
    return transportIface();
  }
  function isTunnel() { var w = S(); return w.uplink !== 'none'; }
  function clientMenu() {
    var w = S();
    if (w.uplink === 'pppoe') return 'pppoe-client';
    if (w.uplink === 'l2tp') return 'l2tp-client';
    if (w.uplink === 'pptp') return 'pptp-client';
    return '';
  }

  function randMac() {
    var h = '0123456789ABCDEF', a = [];
    for (var i = 0; i < 6; i++) a.push(h[Math.floor(Math.random() * 16)] + h[Math.floor(Math.random() * 16)]);
    a[0] = a[0][0] + '02468ACE'[Math.floor(Math.random() * 8)];
    return a.join(':');
  }
  function unicastOk(m) {
    if (!u.isMac(m)) return false;
    return (parseInt(m.slice(0, 2), 16) & 1) === 0;
  }

  function checks() {
    var w = S(); if (!w) return [];
    var out = [];
    if (!/^[a-zA-Z0-9\-_.]+$/.test(w.phys)) out.push({ lv: 'bad', t: 'Имя физического порта', d: 'Допустимы буквы, цифры, дефис, точка, подчёркивание.' });
    if (w.vlanOn && !(w.vlanId >= 1 && w.vlanId <= 4094)) out.push({ lv: 'bad', t: 'VLAN провайдера', d: 'Тег должен быть от 1 до 4094.' });

    if (w.transport === 'static') {
      if (!u.isCIDR(w.ip)) out.push({ lv: 'bad', t: 'Адрес провайдера', d: 'Нужен адрес с маской, например 88.88.80.77/24.' });
      if (!u.isIP(w.gw)) out.push({ lv: 'bad', t: 'Шлюз провайдера', d: 'Нужен корректный IP шлюза.' });
      if (u.isCIDR(w.ip) && u.isIP(w.gw) && !u.inNet(w.gw, w.ip)) {
        out.push({ lv: 'warn', t: 'Шлюз вне подсети', d: 'Некоторые операторы так делают, но чаще это опечатка: ' + w.gw + ' не входит в ' + w.ip + '.' });
      }
    }
    if (w.transport === 'none' && (w.uplink === 'l2tp' || w.uplink === 'pptp')) {
      out.push({ lv: 'bad', t: 'Туннелю нужен транспорт', d: 'L2TP и PPTP работают поверх IP. Выберите статику или DHCP на порту.' });
    }
    if (w.transport === 'none' && w.uplink === 'none') {
      out.push({ lv: 'bad', t: 'Интернета не будет', d: 'Ни адресации на порту, ни туннеля. Выберите транспорт или аплинк.' });
    }
    if (w.transport === 'static' && w.uplink === 'pppoe') {
      out.push({ lv: 'info', t: 'Статика под PPPoE', d: 'Обычно PPPoE поднимается на порту без IP. Оставьте статику только если оператор так требует.' });
    }
    if (isTunnel()) {
      if (!w.user) out.push({ lv: 'bad', t: 'Логин провайдера', d: 'Без логина сессия не поднимется.' });
      if (!w.pass) out.push({ lv: 'bad', t: 'Пароль провайдера', d: 'Без пароля сессия не поднимется.' });
      if ((w.uplink === 'l2tp' || w.uplink === 'pptp') && !u.isIP(w.server) && !/^[a-z0-9.\-]+$/i.test(w.server)) {
        out.push({ lv: 'bad', t: 'Адрес сервера', d: 'Для L2TP и PPTP нужен IP или имя сервера провайдера.' });
      }
      if (w.uplink === 'l2tp' && w.useIpsec && (!w.ipsecSecret || w.ipsecSecret.length < 12)) {
        out.push({ lv: 'warn', t: 'Короткий IPsec secret', d: 'Для L2TP/IPsec минимум 12 символов.' });
      }
      if (w.uplink === 'pptp') out.push({ lv: 'warn', t: 'PPTP небезопасен', d: 'Шифрование MPPE взломано. Если оператор умеет PPPoE или L2TP/IPsec — перейдите.' });
      if (w.mtu < 1280 || w.mtu > 1500) out.push({ lv: 'warn', t: 'MTU вне разумного', d: 'Для PPPoE обычно 1492, для L2TP 1450, для PPTP 1460.' });
      if (w.transport === 'dhcp' && w.dhcpDistance <= w.uplinkDistance) {
        out.push({ lv: 'bad', t: 'Дистанции маршрутов', d: 'Транспортный маршрут должен быть менее приоритетным: distance транспорта больше, чем у туннеля.' });
      }
      if (w.transport === 'static' && u.isIP(w.gw) && w.server && !u.isIP(w.server)) {
        out.push({ lv: 'warn', t: 'Сервер задан именем', d: 'Маршрут /32 до сервера строится только по IP. При имени транспортный маршрут должен приходить по DHCP.' });
      }
    }
    if (w.macMode === 'set') {
      if (!unicastOk(w.mac)) out.push({ lv: 'bad', t: 'MAC порта', d: 'Нужен unicast-адрес вида AA:BB:CC:DD:EE:FF, первый октет чётный.' });
      else if (u.isRandomMac(w.mac)) out.push({ lv: 'info', t: 'Локально администрируемый MAC', d: 'Похоже на случайный. Привязка у оператора обычно к заводскому адресу устройства.' });
    }
    if (w.transport === 'dhcp' && w.macMode === 'keep') {
      out.push({ lv: 'warn', t: 'DHCP и привязка по MAC', d: 'Если оператор привязал выдачу к MAC прежнего роутера, клонируйте его — иначе адрес не придёт.' });
    }
    if (w.setAdminPass && (!w.adminPass || w.adminPass.length < 12)) {
      out.push({ lv: 'warn', t: 'Короткий пароль роутера', d: 'Минимум 12 символов, иначе доступ к устройству слишком легко подобрать.' });
    }
    if (!GC.P.settings.dns1 || !u.isIP(GC.P.settings.dns1)) {
      out.push({ lv: 'warn', t: 'Резервный DNS', d: 'При аварии Pi-hole роутеру нужен рабочий DNS провайдера.' });
    }
    return out;
  }

  function cq(s) { return '"' + String(s == null ? '' : s).replace(/["\\]/g, "'") + '"'; }
  function cmt(s) { return String(s == null ? '' : s).replace(/["\r\n]/g, ' ').slice(0, 160); }
  function rx(s) { return String(s || '').replace(/\./g, '\\.'); }

  /* ---------- часть до основного конфига ---------- */
  function pre() {
    var w = S(); if (!w) return '';
    var L = [];
    L.push('# ===========================================================');
    L.push('# 0. БАЗА УСТРОЙСТВА — выполняется первым');
    L.push('# Проект: ' + cmt(GC.P.meta.name) + '   ' + new Date().toLocaleString('ru-RU'));
    L.push('# ===========================================================');
    L.push('/system identity set name=' + cq(w.identity));
    if (w.ensureBridge) {
      L.push(':do { /interface bridge add name=bridge comment="[LAN] офисный bridge" } on-error={}');
      L.push(':do { /interface bridge add name=guestWiFiBridge comment="[GUEST] CAPsMAN-туннель" } on-error={}');
    }
    L.push(':do { /interface ethernet set [find default-name=ether2] name=ether2 } on-error={}');
    if (w.macMode === 'set' && unicastOk(w.mac)) {
      L.push('# MAC физического WAN-порта: привязка у оператора');
      L.push('/interface ethernet set [find default-name=' + w.phys + '] mac-address=' + w.mac.toUpperCase());
    } else if (w.macMode === 'factory') {
      L.push('# Возврат заводского MAC физического WAN-порта');
      L.push(':do { /interface ethernet reset-mac-address [find default-name=' + w.phys + '] } on-error={}');
    } else {
      L.push('# MAC WAN-порта оставлен без изменений');
    }
    if (w.setAdminPass && w.adminPass) {
      L.push('# Пароль управляющего пользователя. Запишите его до импорта.');
      L.push(':do { /user set [find name=' + cq(w.adminUser) + '] password=' + cq(w.adminPass) + ' } on-error={}');
    }
    L.push('');
    return L.join('\n');
  }

  /* ---------- метки шейпера по списку WAN ---------- */
  function marks() {
    var st = GC.P.settings, L = [];
    L.push('/ip firewall mangle remove [find]');
    L.push('/ip firewall mangle');
    if (S().clampMss) {
      L.push('# MSS clamp первым: метки ниже останавливают обработку через passthrough=no');
      L.push('add chain=forward action=change-mss new-mss=clamp-to-pmtu protocol=tcp tcp-flags=syn out-interface-list=WAN comment="[WAN] MSS вниз"');
      L.push('add chain=forward action=change-mss new-mss=clamp-to-pmtu protocol=tcp tcp-flags=syn in-interface-list=WAN comment="[WAN] MSS вверх"');
    }
    function up(sel, mark, note) {
      L.push('add chain=forward action=mark-packet ' + sel + ' out-interface-list=WAN new-packet-mark=UP_' + mark + ' passthrough=no comment="[QOS] UP_' + mark + (note ? ' ' + note : '') + '"');
    }
    function dn(sel, mark, note) {
      L.push('add chain=forward action=mark-packet ' + sel + ' in-interface-list=WAN new-packet-mark=DN_' + mark + ' passthrough=no comment="[QOS] DN_' + mark + (note ? ' ' + note : '') + '"');
    }
    up('src-address-list=SIP_PHONES', 'VOICE');
    dn('dst-address-list=SIP_PHONES', 'VOICE');
    up('src-address-list=PRIO_HOSTS', 'PRIO');
    dn('dst-address-list=PRIO_HOSTS', 'PRIO');
    up('src-address-list=TRUSTED', 'TRUSTED');
    dn('dst-address-list=TRUSTED', 'TRUSTED');
    up('src-address-list=LOW', 'LOW');
    dn('dst-address-list=LOW', 'LOW');
    up('src-address=' + st.cncNet, 'LOW', 'цех');
    dn('dst-address=' + st.cncNet, 'LOW', 'цех');
    up('src-address=' + st.guestNet, 'GUEST');
    dn('dst-address=' + st.guestNet, 'GUEST');
    up('src-address=' + st.officeNet, 'DEF');
    dn('dst-address=' + st.officeNet, 'DEF');
    return L;
  }

  /* ---------- часть после основного конфига ---------- */
  function post() {
    var w = S(); if (!w) return '';
    var st = GC.P.settings, ti = transportIface(), ef = eff();
    var L = [];
    L.push('# ---------- 14. WAN ----------');
    L.push('# Транспорт: ' + w.transport + ' на ' + ti + ' · аплинк: ' + w.uplink + ' · рабочий интерфейс: ' + ef);

    L.push('', '# VLAN провайдера, если оператор тегирует интернет');
    L.push(':do { /interface vlan remove [find where name="wan-vlan"] } on-error={}');
    if (w.vlanOn) {
      L.push('/interface vlan add name=wan-vlan interface=' + w.phys + ' vlan-id=' + w.vlanId + ' comment="[WAN] тег провайдера"');
    }

    L.push('', '# адресация транспортного уровня');
    L.push('/ip address remove [find where interface=' + cq(w.phys) + ']');
    L.push(':do { /ip address remove [find where interface="wan-vlan"] } on-error={}');
    if (w.transport === 'static' && u.isCIDR(w.ip)) {
      L.push('/ip address add address=' + w.ip + ' interface=' + ti + ' comment="[WAN] адрес провайдера"');
    }

    L.push('', '/ip dhcp-client remove [find]');
    if (w.transport === 'dhcp') {
      if (w.hostname) {
        L.push('# своя опция hostname: код 12, значение строкой');
        L.push(':do { /ip dhcp-client option remove [find where name="geo-hostname"] } on-error={}');
        L.push('/ip dhcp-client option add name=geo-hostname code=12 value=' + cq("'" + w.hostname + "'"));
      }
      var dd = isTunnel() ? Math.max(2, w.dhcpDistance) : w.dhcpDistance;
      var line = '/ip dhcp-client add interface=' + ti + ' disabled=no add-default-route=yes default-route-distance=' + dd +
        ' use-peer-dns=' + (w.usePeerDns ? 'yes' : 'no') + ' use-peer-ntp=no comment="[WAN] DHCP провайдера"';
      if (w.hostname) line += ' dhcp-options=geo-hostname';
      L.push(line);
    }

    L.push('', '# туннель провайдера');
    [['pppoe-client', 'pppoe-out1'], ['l2tp-client', 'l2tp-out1'], ['pptp-client', 'pptp-out1']].forEach(function (p) {
      L.push(':do { /interface ' + p[0] + ' remove [find where name="' + p[1] + '"] } on-error={}');
    });
    if (w.uplink === 'pppoe') {
      var pp = '/interface pppoe-client add name=pppoe-out1 interface=' + ti + ' disabled=no' +
        ' user=' + cq(w.user) + ' password=' + cq(w.pass) +
        ' max-mtu=' + w.mtu + ' max-mru=' + w.mru +
        ' add-default-route=yes default-route-distance=' + w.uplinkDistance +
        ' use-peer-dns=' + (w.usePeerDns ? 'yes' : 'no') +
        ' dial-on-demand=' + (w.dialOnDemand ? 'yes' : 'no') +
        ' keepalive-timeout=' + w.keepalive + ' comment="[WAN] PPPoE провайдера"';
      if (w.ac) pp += ' ac-name=' + cq(w.ac);
      if (w.service) pp += ' service-name=' + cq(w.service);
      L.push(pp);
    } else if (w.uplink === 'l2tp') {
      var lt = '/interface l2tp-client add name=l2tp-out1 connect-to=' + cq(w.server) + ' disabled=no' +
        ' user=' + cq(w.user) + ' password=' + cq(w.pass) +
        ' max-mtu=' + w.mtu + ' max-mru=' + w.mru +
        ' add-default-route=yes default-route-distance=' + w.uplinkDistance +
        ' use-peer-dns=' + (w.usePeerDns ? 'yes' : 'no') +
        ' use-ipsec=' + (w.useIpsec ? 'yes' : 'no') +
        ' keepalive-timeout=' + w.keepalive + ' comment="[WAN] L2TP провайдера"';
      if (w.useIpsec && w.ipsecSecret) lt += ' ipsec-secret=' + cq(w.ipsecSecret);
      L.push(lt);
    } else if (w.uplink === 'pptp') {
      L.push('/interface pptp-client add name=pptp-out1 connect-to=' + cq(w.server) + ' disabled=no' +
        ' user=' + cq(w.user) + ' password=' + cq(w.pass) +
        ' max-mtu=' + w.mtu + ' max-mru=' + w.mru +
        ' add-default-route=yes default-route-distance=' + w.uplinkDistance +
        ' use-peer-dns=' + (w.usePeerDns ? 'yes' : 'no') +
        ' allow=pap,chap,mschap1,mschap2 keepalive-timeout=' + w.keepalive + ' comment="[WAN] PPTP провайдера"');
    }

    L.push('', '# маршруты');
    L.push('/ip route remove [find where dst-address="0.0.0.0/0" and !dynamic]');
    if (w.transport === 'static' && u.isIP(w.gw)) {
      if (isTunnel() && w.server) {
        if (u.isIP(w.server)) {
          L.push('# сервер провайдера доступен через транспортный шлюз, а не через туннель');
          L.push('/ip route add dst-address=' + w.server + '/32 gateway=' + w.gw + ' comment="[WAN] доступ до сервера провайдера"');
        } else {
          L.push('# сервер задан именем: транспортный маршрут должен прийти по DHCP или быть добавлен вручную');
        }
      } else {
        var r = '/ip route add dst-address=0.0.0.0/0 gateway=' + w.gw + ' distance=1 comment="[WAN] шлюз провайдера"';
        if (w.checkGateway) r += ' check-gateway=ping';
        L.push(r);
      }
    }

    L.push('', '# рабочий интерфейс в списке WAN — от него зависят NAT, firewall и шейпер');
    L.push('/interface list member remove [find where list=WAN]');
    L.push('/interface list member add interface=' + ef + ' list=WAN');

    L.push('', '# метки шейпера по списку WAN: работает при любом типе аплинка');
    marks().forEach(function (x) { L.push(x); });

    L.push('', '# ---------- КОНЕЦ БЛОКА WAN ----------');
    return L.join('\n');
  }

  function bootstrapCmd() {
    return [
      '# порядок применения с нуля',
      '/system backup save name=pre-geoconf',
      '/export file=pre-geoconf',
      '# WinBox подключать по MAC, вкладка Neighbors',
      '/import file=geo_main.rsc',
      '',
      '# страховка на 20 минут, снять после проверки',
      '/system scheduler add name=ROLLBACK start-time=startup interval=20m on-event="/system backup load name=pre-geoconf"',
      '/system scheduler remove [find name=ROLLBACK]'
    ].join('\n');
  }

  function verifyCmd() {
    var w = S(), L = [];
    L.push('# физический порт и его MAC');
    L.push('/interface ethernet print detail where default-name=' + w.phys);
    if (w.vlanOn) {
      L.push('', '# тег провайдера');
      L.push('/interface vlan print detail where name=wan-vlan');
    }
    L.push('', '# адресация транспорта');
    L.push('/ip address print detail where interface=' + cq(w.phys));
    if (w.vlanOn) L.push('/ip address print detail where interface=wan-vlan');
    if (w.transport === 'dhcp') L.push('/ip dhcp-client print detail');
    if (isTunnel()) {
      L.push('', '# состояние сессии провайдера');
      L.push('/interface ' + clientMenu() + ' monitor ' + eff() + ' once');
    }
    L.push('', '# рабочий интерфейс в списке WAN');
    L.push('/interface list member print where list=WAN');
    L.push('', '# маршруты');
    L.push('/ip route print where dst-address~"0.0.0.0/0"');
    if (isTunnel() && w.server) L.push('/ip route print where dst-address~"' + rx(w.server) + '"');
    L.push('', '# доступность');
    L.push('/ping 8.8.8.8 count=4');
    L.push('/ping ya.ru count=3');
    L.push('', '# метки и очереди видят трафик');
    L.push('/ip firewall mangle print stats where comment~"QOS"');
    L.push('/queue tree print stats');
    return L.join('\n');
  }

  function macCmd() {
    var w = S();
    return [
      '# посмотреть текущий MAC физического WAN-порта',
      '/interface ethernet print detail where default-name=' + w.phys,
      '',
      '# клонировать MAC прежнего устройства (привязка у оператора)',
      '/interface ethernet set [find default-name=' + w.phys + '] mac-address=' + (unicastOk(w.mac) ? w.mac.toUpperCase() : 'AA:BB:CC:DD:EE:FF'),
      '',
      '# вернуть заводской MAC',
      '/interface ethernet reset-mac-address [find default-name=' + w.phys + ']'
    ].join('\n');
  }

  function desc(n, t, fn) { return { n: n, t: t, gen: fn, g: fn }; }

  function files() {
    return [
      desc('wan.rsc', 'WAN целиком: база устройства и аплинк', function () { return pre() + '\n' + post(); }),
      desc('wan-bootstrap.rsc', 'Только база устройства (до основного конфига)', pre),
      desc('wan-uplink.rsc', 'Только WAN (после основного конфига)', post),
      desc('wan-verify.rsc', 'Проверка после применения', verifyCmd),
      desc('wan-mac.rsc', 'Команды работы с MAC порта', macCmd),
      desc('wan-bootstrap.txt', 'Порядок заведения роутера с нуля', bootstrapCmd)
    ];
  }

  function ruleCount() {
    return (pre() + '\n' + post()).split('\n').filter(function (l) {
      var t = l.trim();
      return t && t.charAt(0) !== '#' && !/^:/.test(t);
    }).length;
  }

  /* ---------- интеграция ---------- */
  var TAB = {
    k: 'wan', n: 'WAN', count: 'wan',
    ic: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>'
  };
  try {
    if (GC.model && GC.model.TABS) {
      var ex = GC.model.TABS.find(function (t) { return t.k === 'wan'; });
      if (!ex) {
        var at = GC.model.TABS.findIndex(function (t) { return t.k === 'devices'; });
        GC.model.TABS.splice(at < 0 ? GC.model.TABS.length : at, 0, TAB);
      } else { ex.ic = TAB.ic; ex.count = 'wan'; }
    }
  } catch (e) { console.error('wan: вкладка', e); }

  try {
    if (GC.ui && !GC.ui._wanTabs) {
      var prevTabs = GC.ui.renderTabs;
      GC.ui.renderTabs = function () {
        prevTabs();
        if (!GC.P) return;
        var tab = u.$('#tabs .tab[data-tab="wan"]');
        if (!tab) return;
        var c = tab.querySelector('.tcount');
        if (!c) { c = document.createElement('span'); c.className = 'tcount'; tab.appendChild(c); }
        var bad = checks().filter(function (x) { return x.lv === 'bad'; }).length;
        c.textContent = bad ? '!' : (S().uplink === 'none' ? S().transport : S().uplink);
      };
      GC.ui._wanTabs = true;
    }
  } catch (e) { console.error('wan: счётчик', e); }

  /* Единый вид файловых описаний: общий экспорт ждёт gen, вкладки — g. */
  function normalizeDesc(f) {
    if (!f || typeof f !== 'object') return f;
    if (typeof f.gen !== 'function' && typeof f.g === 'function') f.gen = f.g;
    if (typeof f.g !== 'function' && typeof f.gen === 'function') f.g = f.gen;
    return f;
  }

  try {
    if (GC.gen && !GC.gen._wanWrapped) {
      var origMain = GC.gen.main;
      GC.gen.main = function () { return pre() + '\n' + origMain() + '\n\n' + post(); };
      var origFiles = GC.gen.files;
      GC.gen.files = function () {
        return files().concat(origFiles()).map(normalizeDesc);
      };
      GC.gen._wanWrapped = true;
    }
  } catch (e) { console.error('wan: генератор', e); }

  try {
    if (GC.d && !GC.d._wanWrapped) {
      var origVal = GC.d.validate;
      GC.d.validate = function () {
        var v = origVal();
        if (!GC.P) return v;
        checks().forEach(function (c) { v.push({ lv: c.lv, t: c.t, d: c.d, go: 'wan' }); });
        return v;
      };
      GC.d._wanWrapped = true;
    }
  } catch (e) { console.error('wan: проверки', e); }

  try {
    if (GC.data && GC.data.staticMeta && !GC.data._wanWrapped) {
      var origMeta = GC.data.staticMeta;
      GC.data.staticMeta = function (id) {
        var w = S() || {};
        var own = {
          'w:eff': {
            title: 'Рабочий интерфейс WAN', kind: 'WAN', color: 'var(--cyan)',
            desc: 'Именно он попадает в список WAN. От него зависят masquerade, правила защиты, метки шейпера и MSS clamp. При PPPoE это сессия, а не физический порт.',
            rows: [['Физический порт', w.phys || '—'], ['VLAN провайдера', w.vlanOn ? String(w.vlanId) : 'нет'], ['Транспорт', w.transport || '—'], ['Аплинк', w.uplink || '—'], ['В списке WAN', eff()]],
            note: 'Метки шейпера идут по списку WAN, а не по имени порта — поэтому смена типа аплинка ничего не ломает.'
          },
          'w:mac': {
            title: 'MAC на WAN-порту', kind: 'привязка', color: 'var(--macink)',
            desc: 'Многие операторы выдают адрес только знакомому MAC. При замене роутера прежний адрес нужно клонировать на новый порт, иначе DHCP не выдаст ничего.',
            rows: [['Режим', w.macMode === 'keep' ? 'не менять' : w.macMode === 'set' ? 'прописать' : 'заводской'], ['Адрес', w.mac || '—'], ['Порт', w.phys || '—']],
            note: 'Смена MAC кратко роняет линк. Делайте её до импорта или подключайтесь по MAC через LAN.'
          },
          'w:mss': {
            title: 'MSS clamp', kind: 'MTU', color: 'var(--amber)',
            desc: 'Туннель уменьшает MTU. Без подгонки MSS часть сайтов открывается частично: TCP-сессия устанавливается, а большие пакеты теряются.',
            rows: [['MTU', String(w.mtu)], ['MRU', String(w.mru)], ['Правило', 'change-mss clamp-to-pmtu на SYN'], ['Порядок', 'до меток с passthrough=no']],
            note: 'Поэтому clamp стоит первым в mangle: метки останавливают обработку и до clamp дело не дойдёт.'
          },
          'w:route': {
            title: 'Маршруты при туннеле', kind: 'маршрутизация', color: 'var(--lime)',
            desc: 'Сервер провайдера должен быть доступен через транспортный шлюз, иначе туннель не поднимется: маршрут до сервера уйдёт в сам туннель.',
            rows: [['Транспортный маршрут', 'distance ' + (isTunnel() ? Math.max(2, w.dhcpDistance) : w.dhcpDistance)], ['Маршрут туннеля', 'distance ' + w.uplinkDistance], ['Сервер', w.server || '—']],
            note: 'При статике добавляется /32 до сервера. При DHCP транспортный default получает большую distance.'
          },
          'w:boot': {
            title: 'Заведение с нуля', kind: 'bootstrap', color: 'var(--violet)',
            desc: 'Конфиг создаёт мосты, нормализует имена портов, поднимает адресацию, DHCP, firewall, шейпер, CAPsMAN, VPN и WAN. От старого роутера ничего не требуется.',
            rows: [['Идентификатор', w.identity || '—'], ['Мосты', w.ensureBridge ? 'создаются при отсутствии' : 'считаются существующими'], ['Пароль', w.setAdminPass ? 'задаётся конфигом' : 'не меняется']],
            note: 'Единственный рудимент прежней сети — блок миграции, и только если он включён.'
          }
        };
        return own[id] || origMeta(id);
      };
      GC.data._wanWrapped = true;
    }
  } catch (e) { console.error('wan: балуны', e); }

  try {
    if (GC.gen && GC.gen.DIAGS) {
      GC.gen.DIAGS.wan = {
        n: 'WAN: транспорт и аплинк',
        f: function () {
          var w = S() || {}, st = GC.P.settings;
          var L = ['flowchart TB'];
          L.push('  ISP["Провайдер"] --> PHY["Физический порт ' + w.phys + '<br/>MAC ' + (w.macMode === 'set' ? w.mac : 'заводской') + '"]');
          var cur = 'PHY';
          if (w.vlanOn) { L.push('  ' + cur + ' --> VLAN["wan-vlan · тег ' + w.vlanId + '"]'); cur = 'VLAN'; }
          if (w.transport === 'static') { L.push('  ' + cur + ' --> TR["Статика ' + (w.ip || 'адрес/маска') + '<br/>шлюз ' + (w.gw || '—') + '"]'); cur = 'TR'; }
          else if (w.transport === 'dhcp') { L.push('  ' + cur + ' --> TR["DHCP-клиент<br/>distance ' + (isTunnel() ? Math.max(2, w.dhcpDistance) : w.dhcpDistance) + '"]'); cur = 'TR'; }
          if (w.uplink === 'pppoe') { L.push('  ' + cur + ' --> UP["pppoe-out1 · MTU ' + w.mtu + '<br/>логин ' + (w.user || '—') + '"]'); cur = 'UP'; }
          else if (w.uplink === 'l2tp') { L.push('  ' + cur + ' --> UP["l2tp-out1 · сервер ' + (w.server || '—') + '"]'); cur = 'UP'; }
          else if (w.uplink === 'pptp') { L.push('  ' + cur + ' --> UP["pptp-out1 · сервер ' + (w.server || '—') + '"]'); cur = 'UP'; }
          L.push('  ' + cur + ' --> LIST["Список WAN: ' + eff() + '"]');
          L.push('  LIST --> NAT["masquerade"]');
          L.push('  LIST --> SEC["SEC_WAN · защита"]');
          L.push('  LIST --> MSS["MSS clamp на SYN"]');
          L.push('  MSS --> MARK["Метки UP_/DN_"]');
          L.push('  MARK --> QT["queue tree ' + GC.d.rootDown() + '/' + GC.d.rootUp() + ' Мбит"]');
          L.push('  QT --> LAN["Офис ' + st.officeNet + '"]');
          if (isTunnel() && w.transport === 'static' && w.server) {
            L.push('  SRV["Маршрут /32 до ' + w.server + '<br/>через ' + (w.gw || 'шлюз') + '"] -.-> UP');
          }
          L.push('  classDef ok fill:#14332A,stroke:#A3E635,color:#E6F5EA');
          L.push('  classDef mid fill:#3A2A0C,stroke:#F59E0B,color:#F5E9D8');
          L.push('  class LIST,NAT,QT,LAN ok');
          L.push('  class UP,MSS,MARK,SRV mid');
          return L.join('\n');
        }
      };
    }
  } catch (e) { console.error('wan: схема', e); }

  try {
    if (GC.gen && typeof GC.gen.docs === 'function' && !GC.gen._wanDocs) {
      var origDocs = GC.gen.docs;
      GC.gen.docs = function () {
        var w = S();
        var t = origDocs();
        t += '\n## 16. WAN и заведение роутера с нуля\n\n';
        t += 'Конфиг собирается целиком и не опирается на то, что было на устройстве. Единственный рудимент прежней сети — блок миграции, и только если он включён.\n\n';
        t += '### 16.1. Что делает блок базы\n\n';
        t += 'Выполняется первым: задаёт идентификатор устройства, создаёт мосты при их отсутствии, нормализует имя второго порта, при необходимости прописывает MAC физического WAN-порта и пароль управляющего пользователя.\n\n';
        t += '### 16.2. Транспорт и аплинк\n\n';
        t += '| Уровень | Вариант | Когда применяется |\n|---|---|---|\n';
        t += '| Транспорт | Без IP | PPPoE поднимается прямо на порту |\n';
        t += '| Транспорт | Статический IP | Оператор выдал адрес, маску и шлюз |\n';
        t += '| Транспорт | DHCP | Адрес приходит автоматически, часто с привязкой к MAC |\n';
        t += '| Аплинк | Прямой линк | Интернет отдаётся прямо в порт |\n';
        t += '| Аплинк | PPPoE | Логин и пароль, MTU 1492 |\n';
        t += '| Аплинк | L2TP | Нужен адрес сервера и транспортный IP |\n';
        t += '| Аплинк | PPTP | Только для старых подключений, небезопасен |\n\n';
        t += 'Текущая схема: транспорт **' + w.transport + '** на `' + transportIface() + '`, аплинк **' + w.uplink + '**, рабочий интерфейс `' + eff() + '`.\n\n';
        t += '### 16.3. Тонкости RouterOS\n\n';
        t += '- **Список WAN содержит рабочий интерфейс**, а не физический порт. При PPPoE это `pppoe-out1`. Masquerade, защита и метки шейпера смотрят на список, поэтому смена типа аплинка ничего не ломает.\n';
        t += '- **MSS clamp идёт первым в mangle.** Метки ставятся с `passthrough=no` и останавливают обработку: если clamp окажется после них, до него дело не дойдёт и часть сайтов будет открываться частично.\n';
        t += '- **Маршрут до сервера туннеля** при статике добавляется как `/32` через транспортный шлюз. При DHCP транспортный default получает большую distance, чем маршрут туннеля, иначе получится петля.\n';
        t += '- **MAC порта и привязка.** При DHCP у оператора с привязкой клонируйте MAC прежнего устройства, иначе адрес не придёт. Смена MAC кратко роняет линк.\n';
        t += '- **`use-peer-dns=no` по умолчанию.** DNS роутера указывает на Pi-hole, а резерв прописан вручную. Иначе DHCP или PPPoE перепишут DNS и сломают схему с netwatch.\n';
        t += '- **Опция hostname создаётся до DHCP-клиента.** Код 12, значение строкой в кавычках. Ссылка на несуществующую опцию сделала бы команду невалидной.\n';
        t += '- **VLAN провайдера** поднимается на физическом порту и становится транспортным интерфейсом. Тег уточняется у оператора.\n\n';
        t += '### 16.4. Порядок заведения\n\n';
        t += '1. Подключиться WinBox по MAC через вкладку Neighbors.\n';
        t += '2. Сохранить `backup` и `export`, скачать оба файла.\n';
        t += '3. Поставить планировщик откатa на 20 минут.\n';
        t += '4. Загрузить `geo_main.rsc` в Files и выполнить `/import`.\n';
        t += '5. Проверить WAN командами из `wan-verify.rsc`.\n';
        t += '6. Проверить офис, DHCP, печать, Wi-Fi, VPN.\n';
        t += '7. Снять планировщик откатa.\n\n';
        t += '### 16.5. Параметры WAN\n\n';
        t += '| Параметр | Значение |\n|---|---|\n';
        t += '| Физический порт | ' + w.phys + ' |\n';
        t += '| VLAN провайдера | ' + (w.vlanOn ? String(w.vlanId) : 'нет') + ' |\n';
        t += '| Транспорт | ' + w.transport + ' |\n';
        t += '| Адрес и шлюз | ' + (w.transport === 'static' ? (w.ip || '—') + ' через ' + (w.gw || '—') : '—') + ' |\n';
        t += '| Имя хоста в DHCP | ' + (w.hostname || '—') + ' |\n';
        t += '| Аплинк | ' + w.uplink + ' |\n';
        t += '| Сервер | ' + (w.server || '—') + ' |\n';
        t += '| MTU / MRU | ' + w.mtu + ' / ' + w.mru + ' |\n';
        t += '| MSS clamp | ' + (w.clampMss ? 'включён' : 'выключен') + ' |\n';
        t += '| MAC порта | ' + (w.macMode === 'keep' ? 'без изменений' : w.macMode === 'factory' ? 'заводской' : w.mac) + ' |\n';
        t += '| Идентификатор устройства | ' + w.identity + ' |\n';
        t += '| Пароль в конфиге | ' + (w.setAdminPass ? 'задаётся' : 'не меняется') + ' |\n\n';
        var ch = checks();
        if (ch.length) {
          t += 'Замечания по WAN:\n\n';
          t += ch.map(function (c) {
            return '- **' + (c.lv === 'bad' ? 'Ошибка' : c.lv === 'warn' ? 'Внимание' : 'Инфо') + '** · ' + c.t + ' — ' + c.d;
          }).join('\n') + '\n\n';
        }
        return t;
      };
      GC.gen._wanDocs = true;
    }
  } catch (e) { console.error('wan: описание', e); }

  GC.wan = {
    S: S, TRANSPORTS: TRANSPORTS, UPLINKS: UPLINKS,
    transportIface: transportIface, eff: eff, isTunnel: isTunnel, clientMenu: clientMenu,
    randMac: randMac, unicastOk: unicastOk, checks: checks,
    pre: pre, post: post, marks: marks, ruleCount: ruleCount,
    verifyCmd: verifyCmd, macCmd: macCmd, bootstrapCmd: bootstrapCmd, files: files
  };
})();