(function () {
  'use strict';
  var u = GC.u;

  var DEF = {
    on: true,
    raw: true,
    bogons: true,
    parasitic: true,
    tcpFlags: true,
    fragments: false,
    scan: true, psd: 21, psdWindow: '3s', scanTimeout: '2m',
    noise: true, noiseTimeout: '5m',
    banTimeout: '8h',
    l2tp: true, l2tpWhitelistOnly: false,
    ike: true, ikeRate: 60,
    wgRate: false, wgRateLimit: 60,
    serviceAcl: true,
    harden: true,
    logEsc: true, logBuffer: 2000,
    banScript: false, banInterval: '15m'
  };

  var BOGONS = [
    '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
    '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
    '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
    '224.0.0.0/4', '240.0.0.0/4', '255.255.255.255/32'
  ];
  var PARASITIC = '53,137,138,139,161,389,1900,11211';

  function ensureList(name, acc, desc) {
    if (!Array.isArray(GC.P.lists[name])) GC.P.lists[name] = [];
    if (!GC.P.listDefs.some(function (x) { return x.n === name; })) {
      GC.P.listDefs.push({ n: name, acc: acc, d: desc });
    }
  }

  function ensure() {
    if (!GC.P) return null;
    if (!GC.P.sec || typeof GC.P.sec !== 'object') GC.P.sec = {};
    Object.keys(DEF).forEach(function (k) {
      if (GC.P.sec[k] == null) GC.P.sec[k] = DEF[k];
    });
    ensureList('WhiteList', 'var(--lime)',
      'Свои внешние адреса: домой, к матери, доверенные подрядчики. Никогда не блокируются и не попадают под эскалацию. Заполните обязательно.');
    ensureList('BlockDangerAddress', 'var(--red)',
      'Чёрный список, который наполняет скрипт разбора логов (script1) и лестница эскалации. Дропается в raw до conntrack.');
    return GC.P.sec;
  }

  function banLog(s) {
    return s.logEsc ? ' log=yes log-prefix="SEC-BAN"' : '';
  }

  function gen() {
    var s = ensure();
    if (!s) return '';
    if (!s.on) return '# [SEC] Защита отключена в конфигураторе — блок не применяется.';
    var S = GC.P.settings;
    var L = [];

    L.push('# ---------- 12. ЗАЩИТА ОТ ВНЕШНИХ АТАК ----------');
    L.push('# Порядок: raw-дроп до conntrack -> лестница эскалации -> лимиты на VPN-порты.');
    L.push('# Свои адреса обязательно в WhiteList: эскалация иначе может закрыть и ваш доступ.');
    L.push('# Динамические списки SEC_BANNED / SEC_SCAN / SEC_NOISE создаются правилами сами.');

    if (s.bogons) {
      L.push('', '/ip firewall address-list');
      BOGONS.forEach(function (b) {
        L.push('add list=SEC_BOGONS address=' + b + ' comment="[SEC] bogon"');
      });
    }

    L.push('', '/ip firewall raw');
    L.push('add chain=prerouting action=accept src-address-list=WhiteList comment="[SEC] whitelist"');
    if (s.raw) {
      L.push('add chain=prerouting action=drop in-interface-list=WAN src-address-list=SEC_BANNED comment="[SEC] ban drop"');
      L.push('add chain=prerouting action=drop in-interface-list=WAN src-address-list=BlockDangerAddress comment="[SEC] script blacklist"');
    }
    if (s.bogons) {
      L.push('add chain=prerouting action=drop in-interface-list=WAN src-address-list=SEC_BOGONS comment="[SEC] bogons"');
    }
    if (s.parasitic) {
      L.push('add chain=prerouting action=drop in-interface-list=WAN protocol=udp dst-port=' + PARASITIC + ' comment="[SEC] parasitic UDP"');
    }

    L.push('', '/ip firewall filter');
    L.push(':local secAnchor [/ip firewall filter find where comment="[IN] ICMP"]');
    L.push(':if ([:len $secAnchor]=0) do={ :set secAnchor [/ip firewall filter find where comment="[IN] DROP WAN"] }');
    L.push('/ip firewall filter add chain=input action=jump jump-target=SEC_WAN in-interface-list=WAN comment="[SEC] трафик с WAN на проверку" place-before=($secAnchor->0)');
    L.push('# Правила WAN из основного блока ниже заменяются цепочкой SEC_WAN:');
    ['[IN] WireGuard', '[IN] L2TP/IPsec', '[IN] IPsec ESP'].forEach(function (c) {
      L.push(':do { /ip firewall filter disable [find where comment="' + c + '"] } on-error={}');
    });

    L.push('', '# --- SEC_WAN: единая точка решения по внешним пакетам ---');
    var W = [];
    W.push('add chain=SEC_WAN action=accept src-address-list=WhiteList comment="[SEC] свои адреса"');
    if (s.l2tp && s.ike) {
      W.push('add chain=SEC_WAN action=jump jump-target=SEC_IKE connection-state=new protocol=udp dst-port=500,4500,1701 comment="[SEC] лимит IKE"');
    }
    if (s.wgRate) {
      W.push('add chain=SEC_WAN action=jump jump-target=SEC_WG connection-state=new protocol=udp dst-port=' + S.wgPort + ',' + S.trPort + ' comment="[SEC] лимит WG"');
    }
    W.push('add chain=SEC_WAN action=accept connection-state=established,related comment="[SEC] уже разрешённые соединения"');
    W.push('add chain=SEC_WAN action=accept protocol=icmp limit=50/5s,2:packet comment="[SEC] ICMP в пределах лимита"');
    W.push('add chain=SEC_WAN action=drop protocol=icmp comment="[SEC] ICMP сверх лимита"');
    if (s.tcpFlags) {
      W.push('add chain=SEC_WAN action=drop protocol=tcp tcp-flags=fin,syn comment="[SEC] аномалия FIN+SYN"');
      W.push('add chain=SEC_WAN action=drop protocol=tcp tcp-flags=syn,rst comment="[SEC] аномалия SYN+RST"');
      W.push('add chain=SEC_WAN action=drop protocol=tcp tcp-flags=!fin,!syn,!rst,!ack comment="[SEC] NULL-скан"');
      W.push('add chain=SEC_WAN action=drop protocol=tcp tcp-flags=fin,syn,rst,psh,urg,ack comment="[SEC] XMAS-скан"');
    }
    if (s.fragments) {
      W.push('add chain=SEC_WAN action=drop fragment=yes comment="[SEC] фрагменты"');
    }
    if (s.scan) {
      W.push('add chain=SEC_WAN action=add-src-to-address-list connection-state=new src-address-list=SEC_SCAN address-list=SEC_BANNED address-list-timeout=' + s.banTimeout + banLog(s) + ' comment="[SEC] повторный скан -> бан"');
      W.push('add chain=SEC_WAN action=add-src-to-address-list connection-state=new protocol=tcp psd=' + s.psd + ',' + s.psdWindow + ',3,1 address-list=SEC_SCAN address-list-timeout=' + s.scanTimeout + ' comment="[SEC] детектор скана портов"');
    }
    if (s.noise) {
      W.push('add chain=SEC_WAN action=add-src-to-address-list connection-state=new src-address-list=SEC_NOISE address-list=SEC_BANNED address-list-timeout=' + s.banTimeout + banLog(s) + ' comment="[SEC] повторный стук в закрытое -> бан"');
    }
    W.push('add chain=SEC_WAN action=accept protocol=udp dst-port=' + S.wgPort + ',' + S.trPort + ' comment="[SEC] WireGuard"');
    if (s.l2tp) {
      var wl = s.l2tpWhitelistOnly ? ' src-address-list=WhiteList' : '';
      W.push('add chain=SEC_WAN action=accept protocol=udp dst-port=500,4500,1701' + wl + ' comment="[SEC] L2TP/IPsec"');
      W.push('add chain=SEC_WAN action=accept protocol=ipsec-esp' + wl + ' comment="[SEC] IPsec ESP"');
    }
    if (s.noise) {
      W.push('add chain=SEC_WAN action=add-src-to-address-list connection-state=new address-list=SEC_NOISE address-list-timeout=' + s.noiseTimeout + ' comment="[SEC] стук в закрытый порт"');
    }
    W.push('add chain=SEC_WAN action=drop comment="[SEC] остальное с WAN запрещено"');
    W.forEach(function (x) { L.push(x); });

    if (s.l2tp && s.ike) {
      L.push('', '# --- SEC_IKE: флуд IKE / подбор PSK ---');
      L.push('add chain=SEC_IKE action=return dst-limit=' + s.ikeRate + '/1m,' + s.ikeRate + ',src-address/2m comment="[SEC] IKE в пределах лимита"');
      L.push('add chain=SEC_IKE action=add-src-to-address-list address-list=SEC_BANNED address-list-timeout=' + s.banTimeout + banLog(s) + ' comment="[SEC] IKE сверх лимита -> бан"');
      L.push('add chain=SEC_IKE action=drop comment="[SEC] IKE флуд"');
    }
    if (s.wgRate) {
      L.push('', '# --- SEC_WG: лимит handshake (осторожно: много клиентов за одним NAT) ---');
      L.push('add chain=SEC_WG action=return dst-limit=' + s.wgRateLimit + '/1m,' + s.wgRateLimit + ',src-address/2m comment="[SEC] WG в пределах лимита"');
      L.push('add chain=SEC_WG action=add-src-to-address-list address-list=SEC_BANNED address-list-timeout=' + s.banTimeout + banLog(s) + ' comment="[SEC] WG сверх лимита -> бан"');
      L.push('add chain=SEC_WG action=drop comment="[SEC] WG флуд"');
    }

    if (!s.l2tp) {
      L.push('', '# L2TP выключен: поверхности подбора PSK не остаётся.');
      L.push('/interface l2tp-server server set enabled=no');
    }

    if (s.serviceAcl) {
      var nets = [S.officeNet, S.wgNet, S.l2tpNet, S.homeNet].join(',');
      L.push('', '# Второй контур: сервисы сами не пускают чужие адреса, даже если firewall ошибётся.');
      L.push('/ip service set winbox address=' + nets);
      L.push('/ip service set ssh address=' + nets);
    }

    if (s.harden) {
      L.push('', '# Выключаем всё, что не используется.');
      [
        '/tool bandwidth-server set enabled=no',
        '/ip proxy set enabled=no',
        '/ip socks set enabled=no',
        '/ip upnp set enabled=no',
        '/ip cloud set ddns-enabled=no update-time=no',
        '/ip smb set enabled=no',
        '/ip firewall service-port set tftp disabled=yes',
        '/ip firewall service-port set h323 disabled=yes',
        '/ip firewall service-port set rtsp disabled=yes',
        '/ip firewall service-port set udplite disabled=yes',
        '/ip firewall service-port set dccp disabled=yes',
        '/ip firewall service-port set sctp disabled=yes'
      ].forEach(function (x) { L.push(':do { ' + x + ' } on-error={}'); });
    }

    L.push('', '# Буфер логов: скрипт разбора должен успевать находить события.');
    L.push('/system logging action set memory memory-lines=' + s.logBuffer);

    if (s.banScript) {
      L.push('', '# Разбор логов: ловит неудачные аутентификации L2TP/IPsec, которых firewall не видит.');
      L.push(':do { /system scheduler set [find where name="ban-danger"] interval=' + s.banInterval + ' disabled=no } on-error={}');
      L.push('# В самом script1 держите firewallUsage=false и extremeScan=false,');
      L.push('# иначе он начнёт ставить свои правила и сканировать логи расширенно.');
    } else {
      L.push('# Разбор логов выключен: лестница эскалации работает без чтения логов.');
    }

    L.push('# ---------- КОНЕЦ БЛОКА ЗАЩИТЫ ----------');
    return L.join('\n');
  }

  function ruleCount() {
    var txt = gen();
    return txt.split('\n').filter(function (l) {
      var t = l.trim();
      return t && t.charAt(0) !== '#' && t.indexOf('add ') >= 0;
    }).length;
  }

  function surface() {
    var s = ensure(), S = GC.P.settings;
    var rows = [];
    rows.push({
      p: 'UDP ' + S.wgPort, svc: 'WireGuard офис',
      st: 'открыт', cls: 'ok',
      risk: 'Подбора пароля не существует: пакет без верного ключа молча отбрасывается.',
      note: s.wgRate ? 'Лимит ' + s.wgRateLimit + ' пакетов/мин на адрес.' : 'Лимит выключен — сканеры видят filtered.'
    });
    rows.push({
      p: 'UDP ' + S.trPort, svc: 'WireGuard транзит',
      st: 'открыт', cls: 'ok',
      risk: 'Тот же принцип: криптографическая маршрутизация вместо аутентификации по паролю.',
      note: 'Клиенты видят только друг друга.'
    });
    rows.push({
      p: 'UDP 500 / 4500 / 1701 + ESP', svc: 'L2TP/IPsec',
      st: !s.l2tp ? 'закрыт' : (s.l2tpWhitelistOnly ? 'только WhiteList' : 'открыт'),
      cls: !s.l2tp ? 'ok' : (s.l2tpWhitelistOnly ? 'warn' : 'bad'),
      risk: !s.l2tp ? 'Служба выключена — подбирать нечего.'
        : 'Единственная реальная поверхность подбора: PSK и логин L2TP. Именно она даёт записи в логах.',
      note: s.ike && s.l2tp ? 'Флуд ограничен ' + s.ikeRate + ' пакетов/мин на адрес.' : 'Лимит IKE выключен.'
    });
    rows.push({
      p: 'ICMP', svc: 'ping',
      st: 'ограничен', cls: 'warn',
      risk: '50 пакетов за 5 секунд, остальное отбрасывается.',
      note: 'Диагностика остаётся, флуд — нет.'
    });
    rows.push({
      p: 'TCP все порты', svc: 'сканеры, боты',
      st: 'закрыт', cls: 'ok',
      risk: 'Ни один TCP-порт наружу не открыт, включая WinBox и SSH.',
      note: s.noise ? 'Стук в закрытое ведёт в SEC_NOISE, повтор — в бан на ' + s.banTimeout + '.' : 'Лестница стука выключена.'
    });
    rows.push({
      p: 'TCP 8291 / ' + S.sshPort, svc: 'WinBox / SSH',
      st: 'только LAN и VPN', cls: 'ok',
      risk: 'Из интернета недостижимы.',
      note: s.serviceAcl ? 'Дополнительно ограничен адресами в /ip service.' : 'Второй контур /ip service выключен.'
    });
    return rows;
  }

  function checks() {
    var s = ensure();
    if (!s) return [];
    var out = [];
    var wl = (GC.P.lists.WhiteList || []).length;
    if (s.on && !wl) {
      out.push({
        lv: 'bad', t: 'WhiteList пуст',
        d: 'Лестница эскалации может забанить ваш же адрес, если клиент однажды постучится в закрытый порт. Внесите внешние адреса дома и матери.'
      });
    }
    if (s.on && s.l2tp && !s.l2tpWhitelistOnly) {
      out.push({
        lv: 'warn', t: 'L2TP/IPsec виден всему интернету',
        d: 'Это главный источник записей о подборе. Либо ограничьте порты 500/4500/1701 белым списком, либо выключите L2TP и оставьте только WireGuard.'
      });
    }
    if (s.on && !s.l2tp) {
      out.push({ lv: 'info', t: 'L2TP выключен', d: 'Остаются только UDP-порты WireGuard — поверхности подбора пароля нет.' });
    }
    if (s.on && s.psd < 12) {
      out.push({ lv: 'warn', t: 'Низкий порог детектора скана', d: 'PSD ' + s.psd + ' может срабатывать на обычный браузер: он открывает много соединений подряд. Разумно 18–25.' });
    }
    if (s.on && s.wgRate) {
      out.push({ lv: 'warn', t: 'Лимит на WireGuard включён', d: 'Несколько клиентов за одним NAT делят внешний адрес. При ложных банах поднимите порог или выключите лимит.' });
    }
    if (s.on && !s.raw) {
      out.push({ lv: 'warn', t: 'Raw-дроп выключен', d: 'Забаненные адреса будут обрабатываться conntrack и filter — это лишняя нагрузка на CPU RB951G.' });
    }
    if (s.on && s.banScript && !wl) {
      out.push({ lv: 'warn', t: 'Скрипт разбора логов без белого списка', d: 'script1 пытается создать запись-заглушку в WhiteList и падает с ошибкой. Заполните список.' });
    }
    if (!s.on) {
      out.push({ lv: 'bad', t: 'Защита выключена', d: 'Блок [SEC] не попадёт в конфиг. WAN остаётся закрытым основным firewall, но эскалации и лимитов не будет.' });
    }
    return out;
  }

  /* ---------- интеграция ---------- */
  if (!GC.gen._secWrapped) {
    var origMain = GC.gen.main;
    GC.gen.main = function () { return origMain() + '\n\n' + gen(); };
    GC.gen._secWrapped = true;
  }

  /* ---------- схема пути пакета ----------
     Узлы объявляются один раз, рёбра ссылаются только на id.
     Никаких вложенных фигурных скобок в прямоугольных узлах. */
  function buildDiagram() {
    var s = ensure() || DEF, S = GC.P.settings;
    var N = {}, E = [], order = [];
    var cls = { ok: [], mid: [], bad: [] };

    function put(id, label, shape, group) {
      if (!N[id]) order.push(id);
      N[id] = { label: label, shape: shape || 'rect' };
      if (group && cls[group].indexOf(id) < 0) cls[group].push(id);
      return id;
    }
    function rect(id, label, group) { return put(id, label, 'rect', group); }
    function dec(id, label, group) { return put(id, label, 'dec', group); }
    function link(a, b, label) { E.push([a, b, label || '']); }

    rect('IN', 'Пакет из интернета<br/>ether1 · WAN');

    if (!s.on) {
      dec('WL0', 'Блок SEC выключен', 'mid');
      rect('MAIN', 'Основной firewall<br/>WAN закрыт, кроме VPN');
      dec('Q', 'Порт VPN разрешён?');
      rect('OK', 'Принят', 'ok');
      rect('DR', 'Дроп', 'bad');
      rect('NOTE', 'Эскалации, лимитов и raw-дропа нет<br/>включите защиту во вкладке «Защита»', 'mid');
      link('IN', 'WL0');
      link('WL0', 'MAIN');
      link('MAIN', 'Q');
      link('Q', 'OK', 'да');
      link('Q', 'DR', 'нет');
      link('MAIN', 'NOTE');
    } else {
      dec('WL', 'Адрес в WhiteList?', 'ok');
      rect('OK', 'Принят', 'ok');
      rect('RAW', 'raw prerouting<br/>до conntrack');
      rect('JUMP', 'filter input<br/>jump SEC_WAN');
      dec('EST', 'Уже разрешённое<br/>соединение?');
      rect('BAN', 'SEC_BANNED ' + s.banTimeout + '<br/>источник закрыт', 'bad');
      rect('DROP2', 'Дроп', 'bad');

      link('IN', 'WL');
      link('WL', 'OK', 'да');
      link('WL', 'RAW', 'нет');

      var cur = 'RAW', lbl = '';

      if (s.raw || s.bogons || s.parasitic) {
        rect('DROP', 'Дроп до conntrack<br/>дёшево по CPU', 'bad');
      }
      if (s.raw) {
        dec('BL', 'В чёрном списке?<br/>SEC_BANNED · BlockDangerAddress', 'mid');
        link('RAW', 'BL');
        link('BL', 'DROP', 'да');
        cur = 'BL'; lbl = 'нет';
      }
      if (s.bogons || s.parasitic) {
        var bl = s.bogons && s.parasitic
          ? 'Богон или<br/>паразитный UDP?'
          : (s.bogons ? 'Источник — богон?' : 'Паразитный UDP?');
        dec('BOG', bl, 'mid');
        link(cur, 'BOG', lbl);
        link('BOG', 'DROP', 'да');
        cur = 'BOG'; lbl = 'нет';
      }
      link(cur, 'JUMP', lbl);
      cur = 'JUMP'; lbl = '';

      if (s.l2tp && s.ike) {
        dec('IKE', 'UDP 500/4500/1701<br/>сверх ' + s.ikeRate + ' пак/мин?', 'mid');
        link(cur, 'IKE', lbl);
        link('IKE', 'BAN', 'да');
        cur = 'IKE'; lbl = 'нет';
      }
      if (s.wgRate) {
        dec('WGR', 'UDP ' + S.wgPort + '/' + S.trPort + '<br/>сверх ' + s.wgRateLimit + ' пак/мин?', 'mid');
        link(cur, 'WGR', lbl);
        link('WGR', 'BAN', 'да');
        cur = 'WGR'; lbl = 'нет';
      }
      link(cur, 'EST', lbl);
      link('EST', 'OK', 'да');
      cur = 'EST'; lbl = 'нет';

      if (s.tcpFlags) {
        dec('FLAGS', 'Аномалия TCP-флагов?<br/>NULL · XMAS · FIN+SYN', 'mid');
        link(cur, 'FLAGS', lbl);
        link('FLAGS', 'DROP2', 'да');
        cur = 'FLAGS'; lbl = 'нет';
      }
      if (s.fragments) {
        dec('FRAG', 'Фрагментированный пакет?', 'mid');
        link(cur, 'FRAG', lbl);
        link('FRAG', 'DROP2', 'да');
        cur = 'FRAG'; lbl = 'нет';
      }

      var ports = 'WG ' + S.wgPort + '/' + S.trPort + (s.l2tp ? ' · L2TP 500/4500/1701' : '');
      dec('PORT', 'Порт разрешён?<br/>' + ports);

      if (s.scan) {
        dec('SCAN', 'Скан портов?<br/>PSD ' + s.psd + ' за ' + s.psdWindow, 'mid');
        rect('MARK', 'SEC_SCAN ' + s.scanTimeout + '<br/>повтор приведёт к бану', 'mid');
        link(cur, 'SCAN', lbl);
        link('SCAN', 'BAN', 'повтор');
        link('SCAN', 'MARK', 'первый');
        link('MARK', 'PORT');
        link('SCAN', 'PORT', 'нет');
      } else {
        link(cur, 'PORT', lbl);
      }

      link('PORT', 'OK', 'да');
      if (s.noise) {
        rect('NOISE', 'SEC_NOISE ' + s.noiseTimeout + '<br/>повтор приведёт к бану', 'mid');
        link('PORT', 'NOISE', 'нет');
        link('NOISE', 'DROP2');
      } else {
        link('PORT', 'DROP2', 'нет');
      }
      link('BAN', 'DROP2');
    }

    var L = ['flowchart TB'];
    order.forEach(function (id) {
      var n = N[id];
      L.push('  ' + id + (n.shape === 'dec' ? '{"' + n.label + '"}' : '["' + n.label + '"]'));
    });
    E.forEach(function (e) {
      L.push('  ' + e[0] + (e[2] ? ' -->|"' + e[2] + '"| ' : ' --> ') + e[1]);
    });

    L.push('  classDef okc fill:#14332A,stroke:#A3E635,color:#E6F5EA');
    L.push('  classDef midc fill:#3A2A0C,stroke:#F59E0B,color:#F5E9D8');
    L.push('  classDef badc fill:#7F1D2E,stroke:#F43F5E,color:#FFE4E6');
    [['ok', 'okc'], ['mid', 'midc'], ['bad', 'badc']].forEach(function (p) {
      var ids = cls[p[0]].filter(function (id) { return !!N[id]; });
      if (ids.length) L.push('  class ' + ids.join(',') + ' ' + p[1]);
    });
    return L.join('\n');
  }

  GC.gen.DIAGS.security = { n: 'Путь пакета и защита', f: buildDiagram };

  if (!GC.d._secWrapped) {
    var origValidate = GC.d.validate;
    GC.d.validate = function () {
      var v = origValidate();
      if (!GC.P) return v;
      checks().forEach(function (c) {
        v.push({ lv: c.lv, t: c.t, d: c.d, go: 'security' });
      });
      return v;
    };
    GC.d._secWrapped = true;
  }

  GC.sec = {
    DEF: DEF, BOGONS: BOGONS, PARASITIC: PARASITIC,
    ensure: ensure, gen: gen, ruleCount: ruleCount,
    surface: surface, checks: checks, diagram: buildDiagram
  };
})();