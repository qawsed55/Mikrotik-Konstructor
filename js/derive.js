(function () {
  'use strict';
  var u = GC.u;
  var d = {};

  d.capAt = function (i) {
    return GC.P.caps[i] || {
      id: 'none', identity: '—', model: '—', ip: '—', ch: 1,
      role: '', uplink: '', cncPort: ''
    };
  };
  d.listNames = function () { return GC.P.listDefs.map(function (l) { return l.n; }); };
  d.listDef = function (n) {
    return GC.P.listDefs.find(function (l) { return l.n === n; }) ||
      { n: n, acc: 'var(--txt2)', d: 'Пользовательский список.' };
  };

  d.effList = function (name) {
    var out = [], seen = {};
    function push(v, n, src, id) {
      if (!v || seen[v]) return;
      seen[v] = 1;
      out.push({ v: v, n: n, src: src, id: id });
    }
    (GC.P.lists[name] || []).forEach(function (e) { push(e.v, e.n, 'manual', e.id); });
    var D = GC.P.devices;
    if (name === 'No_Inets') {
      D.filter(function (x) { return !x.inet && u.isIP(x.ip); })
        .forEach(function (x) { push(x.ip, x.name, 'auto', x.id); });
    }
    if (name === 'PRIO_HOSTS') {
      D.filter(function (x) { return x.tier === 'PRIO' && u.isIP(x.ip); })
        .forEach(function (x) { push(x.ip, x.name, 'auto', x.id); });
    }
    if (name === 'SIP_PHONES') {
      D.filter(function (x) { return x.tier === 'VOICE' && u.isIP(x.ip); })
        .forEach(function (x) { push(x.ip, x.name + ' (телефон)', 'auto', x.id); });
    }
    if (name === 'TRUSTED') {
      D.filter(function (x) { return x.tier === 'TRUSTED' && u.isIP(x.ip); })
        .forEach(function (x) { push(x.ip, x.name, 'auto', x.id); });
      GC.P.wifi.filter(function (w) { return w.group === 'TRUSTED' && u.isIP(w.ip); })
        .forEach(function (w) { push(w.ip, w.owner + ' (Wi-Fi)', 'auto', w.id); });
    }
    if (name === 'LOW') {
      D.filter(function (x) { return x.tier === 'LOW' && u.isIP(x.ip); })
        .forEach(function (x) { push(x.ip, x.name, 'auto', x.id); });
      GC.P.wifi.filter(function (w) { return w.group === 'LOW' && u.isIP(w.ip); })
        .forEach(function (w) { push(w.ip, w.owner + ' (Wi-Fi)', 'auto', w.id); });
    }
    return out;
  };

  d.rootDown = function () { return Math.max(1, Math.round(GC.P.settings.wanDown * GC.P.settings.queueLoad / 100)); };
  d.rootUp = function () { return Math.max(1, Math.round(GC.P.settings.wanUp * GC.P.settings.queueLoad / 100)); };
  d.tierOf = function (k) {
    return GC.P.qos.find(function (t) { return t.k === k; }) ||
      GC.model.TIERS.find(function (t) { return t.k === k; }) || GC.model.TIERS[3];
  };

  d.alloc = function () {
    var R = d.rootDown();
    var a = GC.P.qos.map(function (t) {
      var demand = t.clients * t.cap;
      return { t: t, demand: demand, got: Math.min(t.g, demand) };
    });
    var rem = Math.max(0, R - a.reduce(function (s, x) { return s + x.got; }, 0));
    a.slice().sort(function (x, y) { return x.t.prio - y.t.prio; }).forEach(function (x) {
      var room = Math.min(x.t.mx, x.demand) - x.got;
      var add = Math.max(0, Math.min(rem, room));
      x.got += add; rem -= add;
    });
    return a.map(function (x) {
      return { t: x.t, demand: x.demand, got: x.got, per: x.t.clients > 0 ? x.got / x.t.clients : 0 };
    });
  };

  d.segOf = function (ip) {
    var S = GC.P.settings;
    if (!u.isIP(ip)) return '—';
    if (u.inNet(ip, S.officeNet)) return 'office';
    if (u.inNet(ip, S.cncNet)) return 'cnc';
    if (u.inNet(ip, S.guestNet)) return 'guest';
    if (u.inNet(ip, S.trNet)) return 'transit';
    if (u.inNet(ip, S.wgNet)) return 'vpnF';
    if (u.inNet(ip, S.l2tpNet)) return 'vpnF';
    if (u.inNet(ip, S.homeNet)) return 'home';
    if (u.inNet(ip, S.motherNet)) return 'mother';
    if (u.inNet(ip, S.legacyNet)) return 'legacy';
    return 'wan';
  };

  var SEGNAMES = {
    office: 'Офис', cnc: 'Цех', guest: 'Гости', transit: 'Транзит', vpnF: 'VPN',
    home: 'Дом', mother: 'Мать', legacy: 'Старая сеть', wan: 'Внешний', '—': '—'
  };
  d.segName = function (k) { return SEGNAMES[k] || k; };

  function sortVal(o, k) {
    if (k === 'ip') return u.ipn(o.ip);
    if (k === 'inet') return o.inet ? 1 : 0;
    return String(o[k] == null ? '' : o[k]).toLowerCase();
  }
  function cmp(a, b, k, dir) {
    var x = sortVal(a, k), y = sortVal(b, k);
    return (x > y ? 1 : x < y ? -1 : 0) * dir;
  }

  d.devices = function () {
    var st = GC.tState, q = st.q.toLowerCase();
    return GC.P.devices.filter(function (x) {
      if (st.seg && x.seg !== st.seg) return false;
      if (st.tier && x.tier !== st.tier) return false;
      if (st.inet === 'yes' && !x.inet) return false;
      if (st.inet === 'no' && x.inet) return false;
      if (q) {
        var hay = (x.name + ' ' + x.ip + ' ' + x.mac + ' ' + x.role + ' ' + x.notes + ' ' + x.port).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return cmp(a, b, st.sort, st.dir); });
  };

  d.wifi = function () {
    var st = GC.wState, q = st.q.toLowerCase();
    return GC.P.wifi.filter(function (w) {
      if (st.group && w.group !== st.group) return false;
      if (q) {
        var hay = (w.mac + ' ' + w.owner + ' ' + w.ip + ' ' + w.notes).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return cmp(a, b, st.sort, st.dir); });
  };

  d.vpn = function () {
    var st = GC.vState, q = st.q.toLowerCase();
    return GC.P.vpn.filter(function (v) {
      if (st.type && v.type !== st.type) return false;
      if (st.access && v.access !== st.access) return false;
      if (q) {
        var hay = (v.name + ' ' + v.ip + ' ' + v.notes + ' ' + v.subnets.join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return cmp(a, b, st.sort, st.dir); });
  };

  d.validate = function () {
    var V = [], S = GC.P.settings;
    function add(lv, t, dd, go) { V.push({ lv: lv, t: t, d: dd, go: go }); }

    if (!GC.crypto.OK) add('bad', 'Самопроверка X25519 не пройдена', 'Ключи WireGuard могут быть некорректны.', 'vpn');

    var nets = [
      ['Офис', S.officeNet], ['Цех', S.cncNet], ['Гости', S.guestNet], ['WG', S.wgNet],
      ['Транзит', S.trNet], ['L2TP', S.l2tpNet], ['Дом', S.homeNet], ['Мать', S.motherNet]
    ];
    nets.forEach(function (x) {
      if (!u.isCIDR(x[1])) add('bad', 'Некорректная подсеть: ' + x[0], String(x[1]), 'network');
    });
    for (var i = 0; i < nets.length; i++) {
      for (var j = i + 1; j < nets.length; j++) {
        var a = nets[i], b = nets[j];
        if (u.isCIDR(a[1]) && u.isCIDR(b[1]) &&
          (u.inNet(a[1].split('/')[0], b[1]) || u.inNet(b[1].split('/')[0], a[1]))) {
          add('bad', 'Подсети пересекаются: ' + a[0] + ' и ' + b[0], a[1] + ' ↔ ' + b[1], 'network');
        }
      }
    }

    var gsum = GC.P.qos.reduce(function (s, t) { return s + t.g; }, 0);
    if (gsum > d.rootDown()) {
      add('bad', 'Сумма гарантий превышает канал',
        'Σ limit-at = ' + gsum + ' Мбит > потолка ' + d.rootDown() + ' Мбит.', 'qos');
    }
    if (S.queueLoad >= 100) add('warn', 'Очередь равна скорости канала', 'Ставьте 90–96 %, иначе буферизует провайдер.', 'qos');

    var ips = {};
    GC.P.devices.forEach(function (x) {
      if (!u.isIP(x.ip)) { add('bad', 'Некорректный IP устройства', x.name + ' → ' + x.ip, 'devices'); return; }
      (ips[x.ip] = ips[x.ip] || []).push(x.name);
    });
    Object.keys(ips).forEach(function (k) {
      if (ips[k].length > 1) add('bad', 'Конфликт IP ' + k, ips[k].join(', '), 'devices');
    });

    GC.P.devices.forEach(function (x) {
      if (x.mac && !u.isMac(x.mac)) add('warn', 'Некорректный MAC', x.name + ' → ' + x.mac, 'devices');
      if (!x.mac && x.dhcp === 'reserve') add('warn', 'Резервация без MAC', x.name + ' — резервация не будет создана.', 'devices');
      if (x.seg === 'cnc' && !u.inNet(x.ip, S.cncNet)) add('warn', 'Станок вне подсети цеха', x.name + ' → ' + x.ip, 'devices');
    });

    GC.P.wifi.forEach(function (w) {
      if (!u.isMac(w.mac)) add('bad', 'Некорректный MAC в Wi-Fi списке', w.owner + ' → ' + w.mac, 'wifi');
      else if (u.isRandomMac(w.mac)) add('warn', 'Похоже на случайный MAC', w.owner + ' (' + w.mac + ') — отключите частный MAC для этой сети.', 'wifi');
      if (w.group !== 'DEF' && !u.isIP(w.ip)) add('warn', 'Группа без IP не применится', w.owner + ': задайте IP, иначе клиент попадёт в DEFAULT.', 'wifi');
    });

    var seen = {};
    GC.P.vpn.forEach(function (v) {
      var net = v.type === 'transit' ? S.trNet : v.type === 'l2tp' ? S.l2tpNet : S.wgNet;
      if (!u.inNet(v.ip, net)) add('bad', 'Адрес VPN-клиента вне подсети', v.name + ' → ' + v.ip, 'vpn');
      if (seen[v.ip]) add('bad', 'Конфликт адресов VPN', v.name + ' и ' + seen[v.ip] + ' → ' + v.ip, 'vpn');
      seen[v.ip] = v.name;
      if (v.type !== 'l2tp' && !GC.crypto.wgPub(v.privateKey || '') && !v.publicKey) {
        add('bad', 'Нет публичного ключа', v.name + ' — нажмите «Сгенерировать пару».', 'vpn');
      }
      if (v.type === 'l2tp' && (!v.password || v.password.length < 12)) add('warn', 'Слабый пароль L2TP', v.name + ' — минимум 12 символов.', 'vpn');
      if (v.access === 'LIMITED' && !d.effList('VPN_LIMITED').some(function (e) { return e.v === v.ip; })) {
        add('warn', 'LIMITED без записи в списке', v.name + ': добавьте ' + v.ip + ' в VPN_LIMITED.', 'lists');
      }
      v.subnets.forEach(function (s) {
        if (!u.isCIDR(s)) add('bad', 'Некорректная подсеть за пиром', v.name + ' → ' + s, 'vpn');
      });
    });

    var aa = [];
    GC.P.vpn.filter(function (v) { return v.type !== 'l2tp'; }).forEach(function (v) {
      aa.push([v.name, v.ip + '/32']);
      v.subnets.forEach(function (s) { aa.push([v.name, s]); });
    });
    for (var m = 0; m < aa.length; m++) {
      for (var n = m + 1; n < aa.length; n++) {
        if (aa[m][1] === aa[n][1] && aa[m][0] !== aa[n][0]) {
          add('bad', 'Пересечение allowed-address', aa[m][0] + ' и ' + aa[n][0] + ' → ' + aa[m][1], 'vpn');
        }
      }
    }

    if (!S.officePass || S.officePass.length < 8) add('warn', 'Короткий пароль офисного Wi-Fi', 'Минимум 8 символов WPA2.', 'network');
    if (!S.ipsec || S.ipsec.length < 16) add('warn', 'Короткий IPsec secret', 'Для L2TP/IPsec минимум 16 символов.', 'vpn');

    var chs = GC.P.caps.map(function (c) { return c.ch; });
    if (chs.length && new Set(chs).size !== chs.length) add('warn', 'Совпадают каналы точек', 'Разнесите на 1 / 6 / 11.', 'wifi');
    GC.P.caps.forEach(function (c) {
      if ([1, 6, 11].indexOf(c.ch) < 0) add('info', 'Нестандартный канал', c.identity + ': канал ' + c.ch + '. Не перекрывающиеся — 1, 6, 11.', 'wifi');
    });

    [['CNC_TO_INET', S.cncNet], ['CNC_TO_LAN', S.cncNet],
     ['OFFICE_TO_CNC', S.officeNet], ['CNC_LAN_TARGETS', S.officeNet]].forEach(function (pair) {
      d.effList(pair[0]).forEach(function (e) {
        if (u.isIP(e.v) && !u.inNet(e.v, pair[1])) {
          add('warn', pair[0] + ': адрес вне подсети', e.v + ' (' + e.n + ')', 'lists');
        }
      });
    });

    d.listNames().forEach(function (nm) {
      d.effList(nm).forEach(function (e) {
        if (!u.isIP(e.v) && !u.isCIDR(e.v) && !u.isRange(e.v)) {
          add('bad', 'Некорректное значение в списке', nm + ' → ' + e.v, 'lists');
        }
      });
    });

    if (!GC.P.devices.some(function (x) { return x.ip === S.pihole; })) {
      add('warn', 'Pi-hole не найден среди устройств', S.pihole + ' — failover переключит на провайдера.', 'network');
    }
    if (GC.P.migration.on && GC.P.migration.mode === 'A' && !GC.P.migration.pairs.length) {
      add('warn', 'Режим A без сопоставлений', 'Добавьте пары старый → новый адрес.', 'network');
    }
    return V;
  };

  GC.d = d;
})();