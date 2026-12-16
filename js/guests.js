/* =====================================================================
   Гости: весь DNS через Pi-hole под одним идентификатором.

   Идентификатор — обычная запись в «Устройствах» с именем Pi-hole Guests.
   Есть запись → гостевая политика работает. Удалили запись → DNS через
   Pi-hole и все связанные правила MikroTik выключаются. Адрес правится
   прямо в списке устройств и сразу подхватывается генератором.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  var DOH = [
    ['1.1.1.1', 'Cloudflare'], ['1.0.0.1', 'Cloudflare'],
    ['8.8.8.8', 'Google'], ['8.8.4.4', 'Google'],
    ['9.9.9.9', 'Quad9'], ['149.112.112.112', 'Quad9'],
    ['94.140.14.14', 'AdGuard'], ['94.140.15.15', 'AdGuard'],
    ['208.67.222.222', 'OpenDNS'], ['208.67.220.220', 'OpenDNS'],
    ['185.228.168.9', 'CleanBrowsing'], ['76.76.19.19', 'ControlD']
  ];
  var VPN_UDP = '500,4500,1701,1194,51820,53321,53322,1197';
  var VPN_TCP = '1723,1194';
  var NAME = 'Pi-hole Guests';

  var busy = false;
  var lastHad = null;
  var lastIp = null;

  function freeIp() {
    var st = GC.P.settings, used = {};
    used[st.officeGw] = 1; used[st.pihole] = 1;
    GC.P.devices.forEach(function (x) { if (x.ip) used[x.ip] = 1; });
    Object.keys(GC.P.lists).forEach(function (n) {
      (GC.P.lists[n] || []).forEach(function (e) { if (e.v) used[e.v] = 1; });
    });
    var lo = u.ipn(st.dhcpFrom), hi = u.ipn(st.dhcpTo);
    for (var i = 2; i <= 254; i++) {
      var ip = u.swapNet('192.168.0.' + i, st.officeNet);
      var n = u.ipn(ip);
      if (!used[ip] && !(n >= lo && n <= hi)) return ip;
    }
    return u.swapNet('192.168.0.254', st.officeNet);
  }

  function S() {
    if (!GC.P) return null;
    if (!GC.P.guest || typeof GC.P.guest !== 'object') GC.P.guest = {};
    var g = GC.P.guest;
    var def = {
      deviceId: null, migrated: false, identMode: 'ip', identMac: '02:11:22:33:45:99', group: 'Guests',
      perDown: 2, perUp: 1, totalDown: 8, totalUp: 3, guarantee: 1, prio: 7,
      connLimit: 64, newRate: 20,
      blockDot: true, blockDoh: true, blockQuic: true, blockVpn: true,
      udpStrict: false, icmp: true, iso: true, on: false, identIp: ''
    };
    Object.keys(def).forEach(function (k) { if (g[k] == null) g[k] = def[k]; });
    if (!busy) { busy = true; try { reconcile(g); } finally { busy = false; } }
    return g;
  }

  function devOf(g) {
    if (!g.deviceId) return null;
    return GC.P.devices.find(function (x) { return x.id === g.deviceId; }) || null;
  }
  function dev() { var g = S(); return devOf(g); }
  function has() { return !!dev(); }
  function ident() { var d = dev(); return d ? d.ip : (S().identIp || ''); }

  /* Состояние всегда следует за наличием записи в устройствах. */
  function reconcile(g) {
    var d = devOf(g);

    if (!d && g.on && !g.migrated) {
      var ip = u.isIP(g.identIp) ? g.identIp : freeIp();
      var id = u.uid();
      GC.P.devices.unshift(GC.model.blankDevice({
        id: id, name: NAME, ip: ip, role: 'Служебный адрес', seg: 'office',
        tier: 'DEF', inet: true, dhcp: 'static', port: 'bridge',
        notes: 'Адрес-идентификатор гостей: все гостевые DNS-запросы приходят в Pi-hole с него. Удаление записи выключает гостевую политику.'
      }));
      g.deviceId = id; g.migrated = true;
      d = devOf(g);
    }

    var had = !!d;
    g.on = had;
    if (had) {
      g.migrated = true;
      if (g.identIp !== d.ip) {
        var old = g.identIp;
        g.identIp = d.ip;
        if (old && GC.ph) { try { GC.ph.dropClient(old); } catch (e) {} }
        registerInto(d.ip, g.group);
      }
      if (!isRegistered()) registerInto(d.ip, g.group);
    }

    if (lastHad === null) { lastHad = had; lastIp = g.identIp; return; }
    if (had !== lastHad) {
      lastHad = had;
      if (GC.ui && GC.ui.toast) {
        GC.ui.toast(had
          ? 'Гостевой DNS через Pi-hole включён: ' + g.identIp
          : 'Гостевой DNS через Pi-hole выключен — запись Pi-hole Guests удалена',
          had ? 'ok' : 'warn');
      }
    }
    lastIp = g.identIp;
  }

  function add() {
    var g = S();
    if (devOf(g)) return { ok: false, msg: 'Запись Pi-hole Guests уже есть' };
    var id = u.uid(), ip = freeIp();
    GC.P.devices.unshift(GC.model.blankDevice({
      id: id, name: NAME, ip: ip, role: 'Служебный адрес', seg: 'office',
      tier: 'DEF', inet: true, dhcp: 'static', port: 'bridge',
      notes: 'Адрес-идентификатор гостей: все гостевые DNS-запросы приходят в Pi-hole с него. Удаление записи выключает гостевую политику.'
    }));
    g.deviceId = id; g.identIp = ip; g.migrated = true;
    registerInto(ip, g.group);
    return { ok: true, id: id, ip: ip };
  }

  function drop() {
    var g = S(), d = devOf(g);
    if (d) GC.P.devices = GC.P.devices.filter(function (x) { return x.id !== d.id; });
    if (g.identIp && GC.ph) { try { GC.ph.dropClient(g.identIp); } catch (e) {} }
    g.deviceId = null;
    return { ok: true };
  }

  function setIp(ip) {
    var g = S(), d = devOf(g);
    if (!d) return { ok: false, msg: 'Сначала добавьте запись Pi-hole Guests' };
    if (!u.isIP(ip)) return { ok: false, msg: 'Нужен корректный IP-адрес' };
    if (ip === d.ip) return { ok: true, ip: ip };
    var clash = GC.P.devices.find(function (x) { return x.id !== d.id && x.ip === ip; });
    if (clash) return { ok: false, msg: 'Адрес занят: ' + clash.name };
    if (ip === GC.P.settings.pihole) return { ok: false, msg: 'Адрес совпадает с самим Pi-hole' };
    if (ip === GC.P.settings.officeGw) return { ok: false, msg: 'Адрес совпадает со шлюзом офиса' };
    if (!u.inNet(ip, GC.P.settings.officeNet)) return { ok: false, msg: 'Адрес должен быть внутри подсети Pi-hole' };
    var old = d.ip;
    d.ip = ip;
    if (GC.ph) { try { GC.ph.dropClient(old); } catch (e) {} }
    g.identIp = ip;
    registerInto(ip, g.group);
    return { ok: true, ip: ip };
  }

  function registerInto(ip, group) {
    if (!GC.ph || !u.isIP(ip)) return false;
    var ph = GC.ph.S();
    if (!ph.groups.some(function (x) { return x.name === group; })) {
      GC.ph.addGroup(group, true, 'Гости Wi-Fi: строгая фильтрация', 'local');
    }
    var c = GC.ph.ensureClient(ip, 'Гости Wi-Fi (NAT)');
    c.name = 'Гости Wi-Fi (NAT)';
    if (c.groups.indexOf(group) < 0) c.groups.push(group);
    return true;
  }
  function register() {
    var g = S();
    if (!devOf(g)) return { ok: false, msg: 'Сначала добавьте запись Pi-hole Guests' };
    registerInto(g.identIp, g.group);
    return { ok: true, msg: 'Клиент ' + g.identIp + ' зарегистрирован в группе «' + g.group + '»' };
  }
  function unregister() {
    var g = S();
    if (GC.ph && g.identIp) GC.ph.dropClient(g.identIp);
  }
  function isRegistered() {
    var g = S();
    if (!GC.ph || !g.identIp) return false;
    var c = GC.ph.S().clients[g.identIp];
    return !!(c && c.groups.indexOf(g.group) >= 0);
  }

  function checks() {
    var g = S(); if (!g) return [];
    var st = GC.P.settings, out = [];
    var d = devOf(g);
    if (!d) {
      out.push({ lv: 'warn', t: 'Гостевая политика выключена', d: 'Нет записи Pi-hole Guests в устройствах. Добавьте её кнопкой в строке поиска — гости снова пойдут через Pi-hole.' });
      return out;
    }
    if (!u.isIP(d.ip)) out.push({ lv: 'bad', t: 'Некорректный адрес идентификатора', d: d.ip });
    else if (!u.inNet(d.ip, st.officeNet)) {
      out.push({ lv: 'bad', t: 'Идентификатор вне подсети Pi-hole', d: d.ip + ' должен быть внутри ' + st.officeNet + ', иначе Pi-hole не увидит отдельного клиента.' });
    }
    if (d.ip === st.pihole) out.push({ lv: 'bad', t: 'Идентификатор совпадает с Pi-hole', d: 'Возьмите свободный адрес.' });
    if (d.ip === st.officeGw) out.push({ lv: 'bad', t: 'Идентификатор совпадает со шлюзом', d: 'Возьмите свободный адрес.' });
    var clash = GC.P.devices.find(function (x) { return x.id !== d.id && x.ip === d.ip; });
    if (clash) out.push({ lv: 'bad', t: 'Адрес занят устройством', d: clash.name + ' уже использует ' + d.ip });
    if (u.ipn(d.ip) >= u.ipn(st.dhcpFrom) && u.ipn(d.ip) <= u.ipn(st.dhcpTo)) {
      out.push({ lv: 'warn', t: 'Идентификатор внутри пула DHCP', d: 'Роутер не выдаст его другому клиенту, но лучше взять адрес вне пула.' });
    }
    if (g.identMode === 'mac') {
      out.push({ lv: 'warn', t: 'Режим MAC для гостей не даёт выигрыша', d: 'Все гости приходят в Pi-hole с одного адреса после src-nat. Регистрация по IP надёжнее.' });
      if (!u.isMac(g.identMac)) out.push({ lv: 'bad', t: 'Некорректный MAC', d: g.identMac });
    }
    if (GC.ph) {
      var ph = GC.ph.S();
      if (!ph.groups.some(function (x) { return x.name === g.group; })) {
        out.push({ lv: 'warn', t: 'Группа не заведена в Pi-hole', d: '«' + g.group + '» появится при регистрации. Пока её нет, гости фильтруются группой Default.' });
      }
      if (!isRegistered()) out.push({ lv: 'warn', t: 'Клиент не зарегистрирован', d: 'Нажмите «Зарегистрировать в Pi-hole», иначе адрес ' + d.ip + ' попадёт в Default.' });
    }
    if (g.totalDown < g.perDown) out.push({ lv: 'warn', t: 'Потолок ниже лимита на клиента', d: 'Один гость выберет весь потолок.' });
    var gsum = GC.P.qos.filter(function (t) { return t.k !== 'GUEST'; }).reduce(function (a, t) { return a + t.g; }, 0);
    if (gsum + g.guarantee > GC.d.rootDown()) {
      out.push({ lv: 'bad', t: 'Гарантии не влезают в канал', d: 'Офис ' + gsum + ' + гости ' + g.guarantee + ' Мбит против потолка ' + GC.d.rootDown() + ' Мбит.' });
    }
    if (!g.blockDot || !g.blockDoh) out.push({ lv: 'warn', t: 'Остался обходной путь DNS', d: 'Без запрета DoT и DoH часть гостей уйдёт от фильтрации шифрованным DNS.' });
    if (g.udpStrict) out.push({ lv: 'info', t: 'Строгий UDP включён', d: 'Кроме DNS и NTP весь UDP запрещён. Гасит QUIC, P2P и большинство VPN, но может сломать звонки.' });
    return out;
  }

  function ruleCount() {
    return block().split('\n').filter(function (l) {
      var t = l.trim();
      return t && t.charAt(0) !== '#' && (t.indexOf('add ') === 0 || t.indexOf('set ') >= 0);
    }).length;
  }

  function block() {
    var g = S(); if (!g) return '';
    var d = devOf(g);
    if (!d) {
      return '# [GUEST] Гостевая политика выключена: в устройствах нет записи Pi-hole Guests.\n' +
        '# Добавьте её кнопкой в строке поиска на вкладке «Устройства» — блок соберётся сам.';
    }
    var st = GC.P.settings, gn = st.guestNet, ph = st.pihole, id = d.ip;
    var L = [];

    L.push('# ---------- 13. ГОСТИ: DNS ЧЕРЕЗ PI-HOLE И ЖЁСТКАЯ ПОЛОСА ----------');
    L.push('# Идентификатор: ' + cmt(d.name) + ' ' + id + ' (запись в устройствах).');
    L.push('# Все гости приходят в Pi-hole как один клиент и фильтруются группой "' + g.group + '".');
    L.push('# Порт 53 заворачивается на Pi-hole даже если адрес прописан на устройстве вручную.');

    L.push('', '/ip address');
    L.push('add address=' + id + '/32 interface=bridge comment="[GUEST] идентификатор гостей для Pi-hole"');

    L.push('', '# гостям выдаём Pi-hole напрямую, а не DNS роутера');
    L.push('/ip dhcp-server network');
    L.push('set [find where address="' + gn + '"] dns-server=' + ph);

    if (g.blockDoh) {
      L.push('', '/ip firewall address-list');
      DOH.forEach(function (x) {
        L.push('add list=GUEST_DOH address=' + x[0] + ' comment="[GUEST] DoH ' + x[1] + '"');
      });
    }

    L.push('', '# любой DNS гостя уходит на Pi-hole');
    L.push('/ip firewall nat');
    L.push('add chain=dstnat action=dst-nat src-address=' + gn + ' dst-address!=' + ph + ' protocol=udp dst-port=53 to-addresses=' + ph + ' comment="[GUEST] DNS UDP на Pi-hole"');
    L.push('add chain=dstnat action=dst-nat src-address=' + gn + ' dst-address!=' + ph + ' protocol=tcp dst-port=53 to-addresses=' + ph + ' comment="[GUEST] DNS TCP на Pi-hole"');
    L.push('# подмена источника: Pi-hole видит гостей как одного клиента');
    L.push('add chain=srcnat action=src-nat src-address=' + gn + ' dst-address=' + ph + ' protocol=udp dst-port=53 to-addresses=' + id + ' comment="[GUEST] гости как клиент ' + id + '"');
    L.push('add chain=srcnat action=src-nat src-address=' + gn + ' dst-address=' + ph + ' protocol=tcp dst-port=53 to-addresses=' + id + ' comment="[GUEST] гости как клиент ' + id + ' TCP"');

    L.push('', '# политика гостей ставится ДО запрета доступа в офис,');
    L.push('# иначе DNS к Pi-hole отбросится раньше, чем будет разрешён');
    L.push('/ip firewall filter');
    L.push(':local gAnchor [/ip firewall filter find where comment="[FW] гости в офис нельзя"]');
    L.push(':if ([:len $gAnchor]=0) do={ :set gAnchor [/ip firewall filter find where comment="[FW] гости в интернет"] }');
    L.push('add chain=forward action=jump jump-target=GUEST_POL src-address=' + gn + ' comment="[GUEST] политика гостей" place-before=($gAnchor->0)');

    L.push('', '/ip firewall filter');
    if (g.iso) L.push('add chain=GUEST_POL action=drop dst-address=' + gn + ' comment="[GUEST] гость к гостю запрещён"');
    L.push('add chain=GUEST_POL action=accept protocol=udp dst-port=53 comment="[GUEST] DNS разрешён"');
    L.push('add chain=GUEST_POL action=accept protocol=tcp dst-port=53 comment="[GUEST] DNS TCP разрешён"');
    if (g.icmp) {
      L.push('add chain=GUEST_POL action=accept protocol=icmp limit=20/5s,2:packet comment="[GUEST] ICMP в пределах лимита"');
      L.push('add chain=GUEST_POL action=drop protocol=icmp comment="[GUEST] ICMP сверх лимита"');
    }
    if (g.blockDot) {
      L.push('add chain=GUEST_POL action=drop protocol=udp dst-port=853 comment="[GUEST] DoT запрещён"');
      L.push('add chain=GUEST_POL action=drop protocol=tcp dst-port=853 comment="[GUEST] DoT TCP запрещён"');
    }
    if (g.blockDoh) {
      L.push('add chain=GUEST_POL action=drop dst-address-list=GUEST_DOH protocol=tcp dst-port=443 comment="[GUEST] DoH запрещён"');
      L.push('add chain=GUEST_POL action=drop dst-address-list=GUEST_DOH protocol=udp dst-port=443 comment="[GUEST] DoH QUIC запрещён"');
    }
    if (g.blockQuic) L.push('add chain=GUEST_POL action=drop protocol=udp dst-port=443 comment="[GUEST] QUIC запрещён, остаётся управляемый TCP"');
    if (g.blockVpn) {
      L.push('add chain=GUEST_POL action=drop protocol=udp dst-port=' + VPN_UDP + ' comment="[GUEST] типовые VPN-порты UDP"');
      L.push('add chain=GUEST_POL action=drop protocol=tcp dst-port=' + VPN_TCP + ' comment="[GUEST] типовые VPN-порты TCP"');
    }
    if (g.udpStrict) {
      L.push('add chain=GUEST_POL action=accept protocol=udp dst-port=123 comment="[GUEST] NTP разрешён"');
      L.push('add chain=GUEST_POL action=drop protocol=udp comment="[GUEST] прочий UDP запрещён"');
    }
    if (g.connLimit > 0) L.push('add chain=GUEST_POL action=drop connection-limit=' + g.connLimit + ',32 protocol=tcp comment="[GUEST] не более ' + g.connLimit + ' соединений на гостя"');
    if (g.newRate > 0) {
      L.push('add chain=GUEST_POL action=return dst-limit=' + g.newRate + '/1s,' + g.newRate + ',src-address/1m comment="[GUEST] темп новых соединений в норме"');
      L.push('add chain=GUEST_POL action=drop comment="[GUEST] темп новых соединений превышен"');
    }
    L.push('add chain=GUEST_POL action=return comment="[GUEST] остальное по общим правилам"');

    L.push('', '# полоса: потолок гостей и лимит на каждого');
    L.push('/queue tree');
    L.push('set [find where name=DN_GUEST] max-limit=' + g.totalDown + 'M limit-at=' + g.guarantee + 'M priority=' + g.prio);
    L.push('set [find where name=UP_GUEST] max-limit=' + g.totalUp + 'M limit-at=' + g.guarantee + 'M priority=' + g.prio);
    L.push('/queue type');
    L.push('set [find where name=pcq-dn-guest] pcq-rate=' + g.perDown + 'M');
    L.push('set [find where name=pcq-up-guest] pcq-rate=' + g.perUp + 'M');
    L.push('# ---------- КОНЕЦ ГОСТЕВОГО БЛОКА ----------');
    return L.join('\n');
  }

  function cmt(s) { return String(s == null ? '' : s).replace(/["\r\n]/g, ' ').slice(0, 160); }

  function offBlock() {
    var st = GC.P.settings;
    return '# [GUEST] Выключение гостевого блока на роутере.\n' +
      '# Применять, если запись Pi-hole Guests удалена, а старый конфиг ещё жив.\n' +
      '/ip firewall filter remove [find where comment~"[GUEST]"]\n' +
      '/ip firewall nat remove [find where comment~"[GUEST]"]\n' +
      '/ip firewall address-list remove [find where list=GUEST_DOH]\n' +
      '/ip address remove [find where comment~"[GUEST]"]\n' +
      '/ip dhcp-server network set [find where address="' + st.guestNet + '"] dns-server=' + st.guestGw;
  }

  function verifyCmd() {
    var st = GC.P.settings;
    return [
      '# правила гостей и их счётчики',
      '/ip firewall filter print stats where comment~"[GUEST]"',
      '/ip firewall nat print stats where comment~"[GUEST]"',
      '',
      '# адрес-идентификатор поднят',
      '/ip address print where comment~"[GUEST]"',
      '',
      '# гости получают Pi-hole, а не роутер',
      '/ip dhcp-server network print where address="' + st.guestNet + '"',
      '',
      '# потолок и лимит на гостя',
      '/queue tree print where name~"GUEST"',
      '/queue type print where name~"guest"'
    ].join('\n');
  }

  function guestTestCmd() {
    var st = GC.P.settings;
    return [
      '# с гостевого устройства: любой DNS должен отвечать через Pi-hole',
      'nslookup ya.ru 8.8.8.8',
      'nslookup doubleclick.net ' + st.pihole,
      '',
      '# в Pi-hole все эти запросы видны от одного клиента ' + ident(),
      '# DoT должен не отвечать',
      'nslookup -port=853 ya.ru 1.1.1.1'
    ].join('\n');
  }

  function files() {
    return [
      { n: 'guests.rsc', t: 'Гостевой блок: DNS через Pi-hole и полоса', g: block },
      { n: 'guests-off.rsc', t: 'Снять гостевой блок с роутера', g: offBlock },
      { n: 'guest-verify.rsc', t: 'Команды проверки на роутере', g: verifyCmd },
      { n: 'guest-test.txt', t: 'Проверка с гостевого устройства', g: guestTestCmd }
    ];
  }

  /* ---------- интеграция ---------- */
  var TAB = {
    k: 'guests', n: 'Гости', count: 'guests',
    ic: '<path d="M12 3v6M5 21a7 7 0 0 1 14 0"/><circle cx="12" cy="12" r="2.2"/><path d="M4 8h4M16 8h4"/>'
  };
  try {
    if (GC.model && GC.model.TABS) {
      var ex = GC.model.TABS.find(function (t) { return t.k === 'guests'; });
      if (!ex) {
        var at = GC.model.TABS.findIndex(function (t) { return t.k === 'export'; });
        GC.model.TABS.splice(at < 0 ? GC.model.TABS.length : at, 0, TAB);
      } else { ex.count = 'guests'; ex.ic = TAB.ic; }
    }
  } catch (e) { console.error('guests: вкладка', e); }

  try {
    if (GC.ui && !GC.ui._guestTabs) {
      var prevTabs = GC.ui.renderTabs;
      GC.ui.renderTabs = function () {
        prevTabs();
        if (!GC.P) return;
        var tab = u.$('#tabs .tab[data-tab="guests"]');
        if (!tab) return;
        var c = tab.querySelector('.tcount');
        if (!c) { c = document.createElement('span'); c.className = 'tcount'; tab.appendChild(c); }
        c.textContent = has() ? 'вкл' : 'выкл';
      };
      GC.ui._guestTabs = true;
    }
  } catch (e) { console.error('guests: счётчик вкладки', e); }

  try {
    if (GC.store && !GC.store._guestWrapped) {
      var prevMark = GC.store.mark;
      GC.store.mark = function () { S(); prevMark(); };
      GC.store._guestWrapped = true;
    }
  } catch (e) { console.error('guests: синхронизация', e); }

  try {
    if (GC.gen && !GC.gen._guestWrapped) {
      var origMain = GC.gen.main;
      GC.gen.main = function () { return origMain() + '\n\n' + block(); };
      var origFiles = GC.gen.files;
      GC.gen.files = function () { return origFiles().concat(files()); };
      GC.gen._guestWrapped = true;
    }
  } catch (e) { console.error('guests: генератор', e); }

  try {
    if (GC.d && !GC.d._guestWrapped) {
      var origVal = GC.d.validate;
      GC.d.validate = function () {
        var v = origVal();
        if (!GC.P) return v;
        checks().forEach(function (c) { v.push({ lv: c.lv, t: c.t, d: c.d, go: 'guests' }); });
        return v;
      };
      GC.d._guestWrapped = true;
    }
  } catch (e) { console.error('guests: проверки', e); }

  try {
    if (GC.data && GC.data.staticMeta && !GC.data._guestWrapped) {
      var origMeta = GC.data.staticMeta;
      GC.data.staticMeta = function (id) {
        var g = S() || {};
        var own = {
          'g:ident': {
            title: 'Pi-hole Guests', kind: 'служебная запись', color: 'var(--cyan)',
            desc: 'Обычная запись в устройствах, задающая адрес-идентификатор гостей. Все гостевые DNS-запросы приходят в Pi-hole с него, поэтому гости выглядят одним клиентом со своей группой.',
            rows: [['Адрес', ident() || '—'], ['Группа', g.group || '—'], ['Подсеть', GC.P ? GC.P.settings.officeNet : '—'], ['Запись в базе', 'client.ip = ' + (ident() || '—')]],
            note: 'Удаление записи выключает гостевой DNS и все связанные правила. Добавление — включает обратно.'
          },
          'g:nat': {
            title: 'Двойной NAT для DNS', kind: 'схема', color: 'var(--amber)',
            desc: 'dst-nat заворачивает любой порт 53 гостя на Pi-hole. src-nat подменяет источник на адрес-идентификатор. Ответы возвращаются через conntrack, гость ничего не замечает.',
            rows: [['dst-nat', 'гость:53 → Pi-hole:53'], ['src-nat', 'гость → ' + (ident() || '—')], ['Обратный путь', 'conntrack снимает обе подмены']],
            note: 'Без src-nat гости пришли бы в Pi-hole с адреса роутера и смешались с цехом и другими подсетями.'
          },
          'g:order': {
            title: 'Почему политика ставится раньше', kind: 'порядок правил', color: 'var(--mag)',
            desc: 'В основном конфиге гостям запрещено ходить в офисную подсеть. Если поставить гостевую политику после этого запрета, DNS к Pi-hole отбросится раньше, чем будет разрешён.',
            rows: [['Якорь', '[FW] гости в офис нельзя'], ['Цепочка', 'GUEST_POL'], ['DNS', 'разрешается внутри GUEST_POL']],
            note: 'Переход в GUEST_POL вставляется перед первым гостевым запретом, а не перед разрешением в интернет.'
          },
          'g:vpn': {
            title: 'Гость со своим VPN', kind: 'ограничение', color: 'var(--red)',
            desc: 'Если гость поднял VPN, DNS он разрешает внутри туннеля, и фильтрация его не видит. Запрет типовых VPN-портов и всего UDP закрывает большинство таких клиентов.',
            rows: [['UDP-порты', VPN_UDP], ['TCP-порты', VPN_TCP], ['Строгий UDP', 'кроме DNS и NTP весь UDP запрещён']],
            note: 'VPN поверх TCP 443 останется. Его лечат только политикой на устройстве или запретом гостевого доступа вовсе.'
          },
          'g:band': {
            title: 'Полоса гостей', kind: 'шейпер', color: 'var(--red)',
            desc: 'Общий потолок уровня GUEST ограничивает всех гостей вместе, PCQ делит его между гостями поровну. Гарантия офиса при этом не уменьшается.',
            rows: [['Потолок вниз', (g.totalDown || 0) + ' Мбит'], ['Потолок вверх', (g.totalUp || 0) + ' Мбит'], ['На гостя', (g.perDown || 0) + ' / ' + (g.perUp || 0) + ' Мбит'], ['Гарантия', (g.guarantee || 0) + ' Мбит'], ['Приоритет', String(g.prio || 7)]],
            note: 'Гарантия офиса остаётся нетронутой: гости получают только остаток канала.'
          }
        };
        return own[id] || origMeta(id);
      };
      GC.data._guestWrapped = true;
    }
  } catch (e) { console.error('guests: балуны', e); }

  try {
    if (GC.gen && GC.gen.DIAGS) {
      GC.gen.DIAGS.guests = {
        n: 'Гости: DNS и полоса',
        f: function () {
          var g = S() || {}, st = GC.P.settings;
          if (!has()) {
            return [
              'flowchart TB',
              '  G["Гость Wi-Fi<br/>' + st.guestNet + '"] --> R["DNS роутера ' + st.guestGw + '"]',
              '  R --> PH["Pi-hole ' + st.pihole + '"]',
              '  PH --> D["Группа Default<br/>гости не выделены"]',
              '  N["Запись Pi-hole Guests удалена<br/>гостевая политика выключена"]',
              '  N -.-> G',
              '  classDef mid fill:#3A2A0C,stroke:#F59E0B,color:#F5E9D8',
              '  class N,D mid'
            ].join('\n');
          }
          var L = [
            'flowchart TB',
            '  DEV["Запись Pi-hole Guests<br/>' + ident() + '"] -.->|"задаёт идентификатор"| SN',
            '  G["Гость Wi-Fi<br/>' + st.guestNet + '"] --> Q{"Порт 53?"}',
            '  Q -->|"да, любой адрес"| DN["dst-nat<br/>цель = ' + st.pihole + '"]',
            '  DN --> SN["src-nat<br/>источник = ' + ident() + '"]',
            '  SN --> PH["Pi-hole<br/>клиент ' + ident() + '"]',
            '  PH --> GR["Группа ' + g.group + '<br/>строгая фильтрация"]',
            '  GR --> UP["Upstream провайдера"]',
            '  Q -->|"нет"| POL["Цепочка GUEST_POL"]'
          ];
          if (g.blockDot) L.push('  POL --> DOT["DoT 853 · запрещён"]');
          if (g.blockDoh) L.push('  POL --> DOH["DoH 443 к известным резолверам · запрещён"]');
          if (g.blockQuic) L.push('  POL --> QU["QUIC udp/443 · запрещён"]');
          if (g.blockVpn) L.push('  POL --> VP["типовые VPN-порты · запрещены"]');
          if (g.udpStrict) L.push('  POL --> UD["прочий UDP · запрещён"]');
          L.push('  POL --> OK["разрешённый TCP<br/>очередь GUEST ' + g.totalDown + '/' + g.totalUp + ' Мбит"]');
          L.push('  OK --> PCQ["PCQ · ' + g.perDown + '/' + g.perUp + ' Мбит на гостя"]');
          L.push('  DOT -.-> X["Дроп"]');
          L.push('  DOH -.-> X');
          L.push('  QU -.-> X');
          L.push('  VP -.-> X');
          if (g.udpStrict) L.push('  UD -.-> X');
          L.push('  classDef ok fill:#14332A,stroke:#A3E635,color:#E6F5EA');
          L.push('  classDef mid fill:#3A2A0C,stroke:#F59E0B,color:#F5E9D8');
          L.push('  classDef bad fill:#7F1D2E,stroke:#F43F5E,color:#FFE4E6');
          L.push('  class PH,GR,UP ok');
          L.push('  class DEV,DN,SN,POL,PCQ mid');
          L.push('  class X,DOT,DOH,QU,VP bad');
          if (g.udpStrict) L.push('  class UD bad');
          return L.join('\n');
        }
      };
    }
  } catch (e) { console.error('guests: схема', e); }

  GC.guest = {
    S: S, NAME: NAME, dev: dev, has: has, add: add, drop: drop, setIp: setIp,
    ident: ident, freeIp: freeIp, checks: checks, block: block, offBlock: offBlock, ruleCount: ruleCount,
    verifyCmd: verifyCmd, guestTestCmd: guestTestCmd,
    register: register, unregister: unregister, isRegistered: isRegistered,
    files: files, DOH: DOH
  };
})();