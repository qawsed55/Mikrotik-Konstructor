/* =====================================================================
   Гостевой DNS: все запросы гостей принудительно идут в Pi-hole и
   приходят к нему с ОДНОГО выделенного адреса. Этот адрес регистрируется
   в Pi-hole как клиент и получает свою группу фильтрации.

   Почему это нужно: изоляция гостей запрещает им офисную подсеть, а Pi-hole
   живёт именно в ней. Запрос к Pi-hole отбрасывался, а запрос к любому
   внешнему DNS разрешался правилом «гости в интернет». Гость был вынужден
   обходить фильтр, чтобы вообще получить DNS.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  function S() {
    if (!GC.P) return null;
    if (!GC.P.guestDns || typeof GC.P.guestDns !== 'object') GC.P.guestDns = {};
    var s = GC.P.guestDns, net = GC.P.settings.officeNet || '192.168.11.0/24';
    if (s.on == null) s.on = true;
    if (!s.ip) s.ip = u.swapNet('0.0.0.254', net);
    if (s.vrrp == null) s.vrrp = false;
    if (s.vrid == null) s.vrid = 77;
    if (s.identMode == null) s.identMode = 'ip';
    if (s.force == null) s.force = true;
    if (s.blockDot == null) s.blockDot = true;
    if (s.blockQuic == null) s.blockQuic = true;
    if (!s.clientName) s.clientName = 'Гости · общий вход DNS';
    return s;
  }

  function vrrpMac(vrid) {
    var n = Math.max(1, Math.min(255, parseInt(vrid, 10) || 1));
    var hex = n.toString(16).toUpperCase().padStart(2, '0');
    return '00:00:5E:00:01:' + hex;
  }
  function ident() {
    var s = S();
    if (!s) return '';
    return s.identMode === 'mac' && s.vrrp ? vrrpMac(s.vrid) : s.ip;
  }
  function iface() { var s = S(); return s.vrrp ? 'vrrp-guestdns' : 'bridge'; }
  function guestTier() { return GC.d.tierOf('GUEST'); }

  function clientRec() {
    var s = S(), ph = GC.ph ? GC.ph.S() : null;
    if (!ph) return null;
    var id = ident();
    return ph.clients[id] || null;
  }
  function ensureClient() {
    var ph = GC.ph, s = S();
    if (!ph) return null;
    return ph.ensureClient(ident(), s.clientName);
  }

  /* ---------- генератор RouterOS ---------- */
  function gen() {
    var s = S();
    if (!s) return '';
    if (!s.on) return '# [GUEST-DNS] Выключено в конфигураторе: гости ходят в DNS напрямую.';
    var St = GC.P.settings, ph = St.pihole, gn = St.guestNet, t = guestTier();
    var L = [];

    L.push('# ---------- ГОСТЕВОЙ DNS: один вход в Pi-hole ----------');
    L.push('# Изоляция гостей режет офисную подсеть, а Pi-hole живёт в ней.');
    L.push('# Поэтому разрешение на DNS стоит ДО запрета, а источник подменяется');
    L.push('# на выделенный адрес — Pi-hole видит всех гостей одним клиентом.');
    L.push('# Клиент для группы: ' + ident() + (s.identMode === 'mac' && s.vrrp ? ' (MAC виртуального интерфейса)' : ' (IP)'));
    L.push('# Группа шейпера GUEST: приоритет ' + t.prio + ', гарантия ' + t.g + 'M, потолок ' + t.mx + 'M, на клиента ' + t.cap + 'M.');

    if (s.vrrp) {
      L.push('', '/interface vrrp');
      L.push('add name=vrrp-guestdns interface=bridge vrid=' + s.vrid + ' version=3 comment="[GUEST-DNS] отдельный MAC ' + vrrpMac(s.vrid) + '"');
      L.push('# VRRP даёт собственный MAC в офисном L2. Раз в секунду он рассылает');
      L.push('# advertisement на 224.0.0.18 — это служебный шум, не трафик гостей.');
    }
    L.push('', '/ip address');
    L.push('add address=' + s.ip + '/24 interface=' + iface() + ' comment="[GUEST-DNS] источник DNS гостей"');

    L.push('', '/ip firewall nat');
    L.push('add chain=dstnat action=dst-nat src-address=' + gn + ' dst-address!=' + ph + ' protocol=udp dst-port=53 to-addresses=' + ph + ' comment="[GUEST-DNS] весь UDP/53 в Pi-hole"');
    L.push('add chain=dstnat action=dst-nat src-address=' + gn + ' dst-address!=' + ph + ' protocol=tcp dst-port=53 to-addresses=' + ph + ' comment="[GUEST-DNS] весь TCP/53 в Pi-hole"');
    L.push('add chain=srcnat action=src-nat src-address=' + gn + ' dst-address=' + ph + ' protocol=udp dst-port=53 to-addresses=' + s.ip + ' comment="[GUEST-DNS] агрегация UDP"');
    L.push('add chain=srcnat action=src-nat src-address=' + gn + ' dst-address=' + ph + ' protocol=tcp dst-port=53 to-addresses=' + s.ip + ' comment="[GUEST-DNS] агрегация TCP"');

    L.push('', '/ip firewall filter');
    L.push(':local gPos [/ip firewall filter find where comment~"гости в офис нельзя"]');
    L.push(':if ([:len $gPos]=0) do={ :set gPos [/ip firewall filter find where comment~"гости в интернет"] }');
    L.push(':if ([:len $gPos]=0) do={ :set gPos [/ip firewall filter find where comment~"[FW] DROP rest"] }');
    L.push('# Разрешение DNS ставим до запрета офисной подсети, иначе Pi-hole недоступен.');
    L.push('/ip firewall filter add chain=forward action=accept src-address=' + gn + ' dst-address=' + ph + ' protocol=udp dst-port=53 comment="[GUEST-DNS] DNS в Pi-hole разрешён" place-before=($gPos->0)');
    L.push('/ip firewall filter add chain=forward action=accept src-address=' + gn + ' dst-address=' + ph + ' protocol=tcp dst-port=53 comment="[GUEST-DNS] DNS TCP разрешён" place-before=($gPos->0)');
    if (s.force) {
      L.push('/ip firewall filter add chain=forward action=drop src-address=' + gn + ' dst-address!=' + ph + ' protocol=udp dst-port=53 comment="[GUEST-DNS] DNS в обход запрещён" place-before=($gPos->0)');
      L.push('/ip firewall filter add chain=forward action=drop src-address=' + gn + ' dst-address!=' + ph + ' protocol=tcp dst-port=53 comment="[GUEST-DNS] DNS TCP в обход запрещён" place-before=($gPos->0)');
    }
    if (s.blockDot) {
      L.push('/ip firewall filter add chain=forward action=drop src-address=' + gn + ' protocol=udp dst-port=853 comment="[GUEST-DNS] DoT запрещён" place-before=($gPos->0)');
      L.push('/ip firewall filter add chain=forward action=drop src-address=' + gn + ' protocol=tcp dst-port=853 comment="[GUEST-DNS] DoT TCP запрещён" place-before=($gPos->0)');
    }
    if (s.blockQuic) {
      L.push('/ip firewall filter add chain=forward action=drop src-address=' + gn + ' protocol=udp dst-port=443 comment="[GUEST-DNS] QUIC и DoH3 запрещены" place-before=($gPos->0)');
      L.push('# QUIC гасим осознанно: он же транспорт для DoH поверх HTTP/3, и он');
      L.push('# охотно съедает слабый канал. Браузеры откатятся на TCP TLS.');
    }
    L.push('# Порядок в цепочке: accept DNS → drop обход → остальные запреты гостей.');
    L.push('# Во время аварии Pi-hole правило DNS-FALLBACK уводит запросы на DNS');
    L.push('# провайдера — в этот момент фильтрация групп не работает, это цена доступности.');
    return L.join('\n');
  }

  function standalone() {
    return '# GeoConf · гостевой DNS отдельно от основного конфига\n' +
      '# Вставлять ПОСле geo_main.rsc: блок опирается на его комментарии-якоря.\n' +
      gen() + '\n';
  }

  /* ---------- проверки ---------- */
  function checks() {
    var s = S();
    if (!s) return [];
    var out = [], St = GC.P.settings, t = guestTier();
    if (!s.on) {
      out.push({ lv: 'warn', t: 'Гостевой DNS выключен', d: 'Гости смогут ходить в любой DNS мимо Pi-hole. Включите агрегацию, чтобы фильтрация работала.' });
      return out;
    }
    if (!u.isIP(s.ip)) out.push({ lv: 'bad', t: 'Некорректный адрес агрегации', d: s.ip });
    else {
      if (!u.inNet(s.ip, St.officeNet)) out.push({ lv: 'bad', t: 'Адрес агрегации вне офисной подсети', d: s.ip + ' должен быть в ' + St.officeNet + ', иначе Pi-hole не увидит его по ARP' });
      if (s.ip === St.pihole) out.push({ lv: 'bad', t: 'Адрес агрегации совпадает с Pi-hole', d: 'Выберите свободный адрес офисной подсети' });
      if (s.ip === St.officeGw) out.push({ lv: 'warn', t: 'Адрес агрегации совпадает со шлюзом', d: 'Тогда гости и сам роутер станут одним клиентом Pi-hole и попадут в одну группу' });
      var clash = GC.P.devices.filter(function (x) { return x.ip === s.ip; });
      if (clash.length) out.push({ lv: 'bad', t: 'Адрес агрегации занят устройством', d: clash.map(function (x) { return x.name; }).join(', ') });
    }
    if (s.vrrp && (s.vrid < 1 || s.vrid > 255)) out.push({ lv: 'bad', t: 'VRID вне диапазона', d: 'Допустимо 1–255' });
    if (s.vrrp) out.push({ lv: 'info', t: 'Виртуальный интерфейс VRRP', d: 'MAC ' + vrrpMac(s.vrid) + '. Раз в секунду рассылает advertisement на 224.0.0.18 — это нормально.' });
    if (!s.vrrp && s.identMode === 'mac') out.push({ lv: 'warn', t: 'MAC без виртуального интерфейса', d: 'Без VRRP адрес отвечает MAC основного bridge — гости и роутер сольются. Включите VRRP или используйте IP.' });
    if (!s.force) out.push({ lv: 'warn', t: 'Обход DNS не запрещён', d: 'Запросы перенаправляются, но правило запрета выключено: при отключении NAT гости уйдут напрямую.' });
    if (!s.blockQuic) out.push({ lv: 'info', t: 'QUIC разрешён гостям', d: 'DoH поверх HTTP/3 останется доступен, и QUIC будет забирать канал.' });
    if (t.cap > 6) out.push({ lv: 'warn', t: 'Гостям разрешено ' + t.cap + ' Мбит на клиента', d: 'При слабом канале это много. Разумно 2–3 Мбит вниз и 1 вверх.' });
    if (t.mx > 12) out.push({ lv: 'warn', t: 'Потолок гостей ' + t.mx + ' Мбит', d: 'Это общий предел на всех гостей. При канале ' + GC.P.settings.wanDown + ' Мбит стоит держать 6–8.' });
    if (t.g > 4) out.push({ lv: 'warn', t: 'Гарантия гостям ' + t.g + ' Мбит', d: 'Гарантия отдаётся всегда и отнимается у рабочих групп. Для гостей достаточно 1–2.' });
    var ph = GC.ph ? GC.ph.S() : null;
    if (ph && !ph.clients[ident()]) out.push({ lv: 'warn', t: 'Клиент агрегации не назначен', d: 'Отметьте группы для «' + s.clientName + '» — иначе гости попадут в Default.' });
    return out;
  }

  /* ---------- строка в таблице Pi-hole ---------- */
  function aggRow() {
    var s = S(), ph = GC.ph ? GC.ph.S() : null;
    if (!ph || !s.on) return null;
    var id = ident(), rec = ph.clients[id], db = ph.db[id];
    return {
      key: 'gd-agg', kind: 'agg', device: null, deviceId: null,
      ident: id, mode: s.identMode === 'mac' && s.vrrp ? 'mac' : 'ip',
      name: s.clientName, seg: 'guest', role: 'агрегат DNS гостей',
      groups: rec ? rec.groups.slice() : [],
      dbGroups: db ? db.groups.slice() : null,
      managed: !!rec, agg: true
    };
  }

  function wrapRows() {
    if (!GC.ph || GC.ph._gdRows) return false;
    var orig = GC.ph.rows;
    GC.ph.rows = function () {
      var out = orig();
      var r = aggRow();
      if (!r) return out;
      var f = GC.ph.S().filter, q = String(f.q || '').trim().toLowerCase();
      if (f.seg && r.seg !== f.seg) return out;
      if (f.src === 'device') return out;
      if (f.src === 'db' && !r.dbGroups) return out;
      if (f.src === 'new' && r.dbGroups) return out;
      if (f.onlyAssigned && !r.managed) return out;
      if (f.onlyChanged) {
        var changed = GC.ph.plan().ops.some(function (o) { return o.ident === r.ident; });
        if (!changed) return out;
      }
      if (q && (r.name + ' ' + r.ident + ' ' + r.role + ' ' + r.groups.join(' ')).toLowerCase().indexOf(q) < 0) return out;
      out.push(r);
      return out;
    };
    GC.ph._gdRows = true;
    return true;
  }

  /* ---------- карточка на вкладке Pi-hole ---------- */
  function card() {
    var s = S(), St = GC.P.settings, t = guestTier();
    var ph = GC.ph ? GC.ph.S() : null;
    var id = ident(), rec = ph ? ph.clients[id] : null;
    var want = rec ? rec.groups : [];
    var names = ph ? ph.groups.map(function (g) { return g.name; }) : [];
    want.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
    var chips = names.length ? names.map(function (n) {
      return '<span class="phchip ' + (want.indexOf(n) >= 0 ? 'on' : '') + '" data-gdgrp="' + u.esc(n) + '">' + u.esc(n) + '</span>';
    }).join('') : '<span class="note">Групп пока нет — заведите их кнопкой «Группы» выше.</span>';

    var text = '';
    try { text = gen(); } catch (e) { text = '# Ошибка генерации: ' + (e && e.message || e); }

    return '<div class="card gdcard mb" id="gdCard"><div class="card-h"><h3>Гостевой DNS</h3>' +
      '<span class="sub">все гости идут в Pi-hole с одного адреса и получают свою группу</span>' +
      '<div class="lstog ' + (s.on ? 'on' : '') + '" id="gdOn"><i></i>включено</div>' +
      '<button class="btn sm g" id="gdCopy">Копировать блок</button>' +
      '<button class="btn sm p" id="gdDl">Скачать .rsc</button></div>' +
      '<div class="card-b">' +

      '<div class="gdwhy"><div class="vi">!</div><div style="flex:1">' +
      '<b>Почему гости уходили мимо фильтра</b>' +
      '<p>Изоляция запрещает гостям офисную подсеть, а Pi-hole живёт именно в ней — адрес <code>' + u.esc(St.pihole) + '</code>. ' +
      'Запрос к Pi-hole отбрасывался правилом «гости в офис нельзя», а запрос к любому внешнему DNS разрешался правилом «гости в интернет». ' +
      'Гость был вынужден прописать себе чужой DNS, чтобы вообще получить имена. Здесь разрешение на DNS ставится <b>до</b> запрета, ' +
      'весь порт 53 заворачивается в Pi-hole, а источник подменяется на выделенный адрес.</p></div></div>' +

      '<div class="fgrid mb">' +
      '<div class="f"><label>Адрес агрегации в офисной подсети</label>' +
      '<input type="text" id="gdIp" class="mono" value="' + u.esc(s.ip) + '">' +
      '<span class="hint">Свободный адрес из ' + u.esc(St.officeNet) + '. Pi-hole увидит всех гостей как клиента с этим адресом.</span></div>' +
      '<div class="f"><label>Чем опознавать в Pi-hole</label>' +
      '<div class="gdident"><button data-gdident="ip" class="' + (s.identMode === 'ip' ? 'on' : '') + '">IP</button>' +
      '<button data-gdident="mac" class="' + (s.identMode === 'mac' ? 'on' : '') + '">MAC</button></div>' +
      '<span class="hint">IP достаточно: Pi-hole ключует клиентов по адресу источника. MAC нужен, только если хотите привязку по железу.</span></div>' +
      '<div class="f"><label>Отдельный MAC через VRRP</label>' +
      '<div class="sw ' + (s.vrrp ? 'on' : '') + '" id="gdVrrp" data-tip="gd:vrrp"><span>' + (s.vrrp ? 'виртуальный интерфейс' : 'адрес на bridge') + '</span><i></i></div>' +
      '<span class="hint">' + (s.vrrp ? 'MAC ' + vrrpMac(s.vrid) + ' — отдельный от MAC роутера' : 'Без VRRP адрес отвечает MAC основного bridge') + '</span></div>' +
      '<div class="f"><label>VRID</label><input type="number" id="gdVrid" min="1" max="255" value="' + s.vrid + '"' + (s.vrrp ? '' : ' disabled') + '>' +
      '<span class="hint">Уникален в пределах L2. MAC = 00:00:5E:00:01:VRID</span></div>' +
      '<div class="f wide"><label>Имя клиента в Pi-hole</label><input type="text" id="gdName" value="' + u.esc(s.clientName) + '"></div>' +
      '</div>' +

      '<div class="row tight mb">' +
      '<div class="lstog ' + (s.force ? 'on' : '') + '" data-gdt="force" data-tip="gd:force"><i></i>запретить обход DNS</div>' +
      '<div class="lstog ' + (s.blockDot ? 'on' : '') + '" data-gdt="blockDot"><i></i>запретить DoT (853)</div>' +
      '<div class="lstog ' + (s.blockQuic ? 'on' : '') + '" data-gdt="blockQuic" data-tip="gd:quic"><i></i>запретить QUIC (UDP 443)</div>' +
      '<span class="sp"></span><span class="gdmac">' + u.esc(id) + '</span></div>' +

      '<b class="fs12">Группы для этого клиента</b>' +
      '<div class="phchips mt">' + chips + '</div>' +
      '<div class="note mt">Отметьте группы — они уйдут в <code>clients.txt</code> вместе с остальными назначениями. ' +
      'Без групп гости попадут в Default.</div>' +

      '<div class="hr"></div><b class="fs12">Полоса для гостей</b>' +
      '<div class="gdlimit mt">' +
      '<div class="it"><b>' + t.cap + ' / ' + Math.max(1, Math.round(t.cap / 2)) + '</b><span>Мбит на клиента</span>' +
      '<small>PCQ делит честно: один гость не заберёт полосу у остальных</small></div>' +
      '<div class="it"><b>' + t.mx + '</b><span>Мбит потолок на всех</span>' +
      '<small>Жёсткий предел суммарно, даже если гостей много</small></div>' +
      '<div class="it"><b>' + t.g + '</b><span>Мбит гарантия</span>' +
      '<small>Отдаётся всегда и отнимается у рабочих групп — держите малой</small></div>' +
      '<div class="it"><b>' + t.prio + '</b><span>приоритет</span>' +
      '<small>Из 8. Чем больше, тем позже гости получают остаток канала</small></div>' +
      '</div>' +
      '<div class="gdgrid mt">' +
      slider('gdCap', 'На клиента, Мбит', t.cap, 1, 20, 1) +
      slider('gdMx', 'Потолок на всех, Мбит', t.mx, 2, 40, 1) +
      slider('gdG', 'Гарантия, Мбит', t.g, 0, 10, 1) +
      slider('gdPrio', 'Приоритет', t.prio, 1, 8, 1) +
      '</div>' +
      '<div class="note mt">Значения пишутся в группу GHEST раздела «Очереди» — двойного шейпинга нет. ' +
      'Гостевой SSID идёт туннелем CAPsMAN до контроллера, поэтому его трафик проходит через роутер и очереди на него действуют.</div>' +

      '<div class="hr"></div><b class="fs12">Путь запроса</b>' +
      '<div class="gdpath">' +
      hop(1, 'Гость отправляет DNS на любой адрес', u.esc(St.guestNet)) +
      hop(2, 'dst-nat подменяет получателя на Pi-hole', u.esc(St.pihole) + ':53') +
      hop(3, 'Разрешение в forward стоит до запрета офисной подсети', 'accept') +
      hop(4, 'src-nat подменяет источник на адрес агрегации', u.esc(s.ip)) +
      hop(5, 'Pi-hole видит одного клиента и применяет его группу', u.esc(id)) +
      hop(6, 'Ответ возвращается через conntrack обратно гостю', 'обратная трансляция') +
      '</div>' +

      '<div class="hr"></div><b class="fs12">Что остаётся необходимо не всегда</b>' +
      '<div class="note mt">Гость со своим VPN или DoH поверх обычного HTTPS уводит резолвинг внутрь шифрованного туннеля — ' +
      'это не лечится правилами по портам. Против этого работают блокировка известных DoH-хостов в самом Pi-hole, ' +
      'запрет браузерного DoH политиками на управляемых машинах и жёсткий потолок полосы: даже обойдя фильтр, ' +
      'гость не сможет мешать работе. Для гостей это приемлемый уровень риска.</div>' +

      '<div class="hr"></div><b class="fs12">Блок для роутера</b>' +
      '<div class="codebox mt" style="max-height:340px;border:1px solid var(--line);border-radius:9px"><pre id="gdCode">' +
      u.hl(text) + '</pre></div>' +
      '<div class="note mt">Блок уже включён в <code>geo_main.rsc</code>. Отдельный файл нужен, только если правите живой роутер точечно.</div>' +
      '</div></div>';
  }

  function hop(n, t, a) {
    return '<div class="gdhop"><span class="n">' + n + '</span><span class="t">' + t + '</span><span class="a">' + a + '</span></div>';
  }
  function slider(id, label, val, min, max, step) {
    return '<div class="ctl"><div class="ctl-l"><label for="' + id + '">' + label + '</label>' +
      '<span class="ctl-v" id="' + id + 'V">' + val + '</span></div>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></div>';
  }

  function bindCard() {
    var s = S();
    if (!u.$('#gdCard')) return;
    function mut(fn, msg, kind) {
      GC.store.snap(); fn(); GC.data.sync(); GC.store.mark();
      GC.ui.renderView();
      if (msg) GC.ui.toast(msg, kind || 'ok');
      GC.store.tick(kind === 'bad' ? 300 : 700);
    }
    var on = u.$('#gdOn');
    if (on) on.onclick = function () { mut(function () { s.on = !s.on; }, 'Гостевой DNS ' + (s.on ? 'включён' : 'выключен'), s.on ? 'ok' : 'warn'); };
    var vr = u.$('#gdVrrp');
    if (vr) vr.onclick = function () {
      mut(function () { s.vrrp = !s.vrrp; if (!s.vrrp && s.identMode === 'mac') s.identMode = 'ip'; },
        s.vrrp ? 'Виртуальный интерфейс VRRP: MAC ' + vrrpMac(s.vrid) : 'Адрес живёт на bridge');
    };
    u.$$('[data-gdident]').forEach(function (b) {
      b.onclick = function () {
        var m = b.getAttribute('data-gdident');
        if (m === 'mac' && !s.vrrp) { GC.ui.toast('Для привязки по MAC включите виртуальный интерфейс VRRP', 'warn'); return; }
        mut(function () { s.identMode = m; }, 'Опознавание в Pi-hole: ' + m.toUpperCase());
      };
    });
    u.$$('[data-gdt]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-gdt');
        mut(function () { s[k] = !s[k]; }, null);
      };
    });
    [['gdIp', 'ip'], ['gdName', 'clientName']].forEach(function (p) {
      var e = u.$('#' + p[0]); if (!e) return;
      e.onchange = function () { mut(function () { s[p[1]] = e.value.trim(); }, 'Сохранено: ' + e.value.trim()); };
    });
    var vrid = u.$('#gdVrid');
    if (vrid) vrid.onchange = function () {
      mut(function () { s.vrid = Math.max(1, Math.min(255, parseInt(vrid.value, 10) || 1)); }, 'VRID: ' + s.vrid);
    };
    u.$$('[data-gdgrp]').forEach(function (chip) {
      chip.onclick = function () {
        var g = chip.getAttribute('data-gdgrp');
        GC.store.snap();
        var c = ensureClient();
        var i = c.groups.indexOf(g);
        if (i >= 0) c.groups.splice(i, 1); else c.groups.push(g);
        GC.store.mark(); GC.ui.renderView();
        GC.store.tick(700);
      };
    });
    var t = guestTier();
    [['gdCap', 'cap'], ['gdMx', 'mx'], ['gdG', 'g'], ['gdPrio', 'prio']].forEach(function (p) {
      var el = u.$('#' + p[0]); if (!el) return;
      el.oninput = function () {
        t[p[1]] = parseInt(el.value, 10);
        var lb = u.$('#' + p[0] + 'V'); if (lb) lb.textContent = el.value;
        GC.store.mark();
        var code = u.$('#gdCode'); if (code) code.innerHTML = u.hl(gen());
      };
      el.onchange = function () { GC.ui.renderView(); GC.ui.toast('Группа GUEST обновлена'); };
    });
    var cp = u.$('#gdCopy'); if (cp) cp.onclick = function () { u.copy(gen()); };
    var dl = u.$('#gdDl'); if (dl) dl.onclick = function () { u.dlText('guest-dns.rsc', standalone()); GC.ui.toast('guest-dns.rsc сохранён', 'ok'); };
  }

  function wrapView() {
    if (!GC.views || !GC.views.pihole || GC.views.pihole._gdCard) return false;
    var origRender = GC.views.pihole.render;
    GC.views.pihole.render = function () { return origRender() + card(); };
    var origBind = GC.views.pihole.bind;
    GC.views.pihole.bind = function () { origBind(); bindCard(); };
    GC.views.pihole._gdCard = true;
    return true;
  }

  /* ---------- глава в описании ---------- */
  function chapter() {
    var s = S();
    if (!s) return '';
    var St = GC.P.settings, t = guestTier();
    var c = '\n## 16. Гостевой DNS и ограничение гостей\n\n';
    c += '### Почему гости уходили мимо Pi-hole\n\n';
    c += 'Изоляция запрещает гостям офисную подсеть `' + St.officeNet + '`, а Pi-hole живёт именно в ней — `' + St.pihole + '`. ' +
      'Запрос к Pi-hole отбрасывался правилом «гости в офис нельзя», а запрос к любому внешнему DNS разрешался правилом «гости в интернет». ' +
      'Получалось наоборот: чтобы вообще получить имена, гость был вынужден прописать себе чужой DNS.\n\n';
    c += '### Как исправлено\n\n';
    c += '1. Разрешение `guest → Pi-hole:53` поставлено **до** запрета офисной подсети.\n';
    c += '2. Весь порт 53 от гостей принудительно заворачивается на Pi-hole через `dst-nat` — это ловит и вручную прописанный `8.8.8.8`.\n';
    c += '3. Источник подменяется через `src-nat` на выделенный адрес `' + s.ip + '`. Pi-hole видит всех гостей **одним клиентом**.\n';
    c += '4. Этот адрес регистрируется в Pi-hole как клиент и получает свою группу фильтрации.\n\n';
    c += '> Порядок обработки в RouterOS: `dst-nat` в prerouting, затем routing, затем `forward`, затем `src-nat` в postrouting. ' +
      'Поэтому правило в forward видит ещё исходный адрес гостя и получателя Pi-hole — разрешение срабатывает корректно.\n\n';
    c += '### Отдельный MAC\n\n';
    if (s.vrrp) {
      c += 'Включён виртуальный интерфейс VRRP с VRID ' + s.vrid + ', его MAC `' + vrrpMac(s.vrid) + '` отличен от MAC основного bridge. ' +
        'Клиент в Pi-hole опознаётся по ' + (s.identMode === 'mac' ? 'MAC' : 'IP') + '. VRRP раз в секунду рассылает advertisement на 224.0.0.18 — ' +
        'это служебный шум самого протокола, не трафик гостей.\n\n';
    } else {
      c += 'Адрес живёт на основном bridge, поэтому отвечает его MAC. Для Pi-hole этого достаточно: он ключует клиентов по адресу источника. ' +
        'Если нужна привязка именно по железу, включите виртуальный интерфейс VRRP — он даёт собственный MAC в офисном L2.\n\n';
    }
    c += '### Полоса для гостей\n\n';
    c += '| Параметр | Значение | Смысл |\n|---|---|---|\n';
    c += '| На клиента | ' + t.cap + ' / ' + Math.max(1, Math.round(t.cap / 2)) + ' Мбит | PCQ делит честно между гостями |\n';
    c += '| Потолок на всех | ' + t.mx + ' Мбит | жёсткий предел суммарно |\n';
    c += '| Гарантия | ' + t.g + ' Мбит | отдаётся всегда, отнимается у рабочих групп |\n';
    c += '| Приоритет | ' + t.prio + ' из 8 | гости получают остаток канала последними |\n\n';
    c += 'Гостевой SSID работает с `local-forwarding=no`, то есть трафик идёт туннелем CAPsMAN до контроллера. ' +
      'Именно поэтому он проходит через роутер и очереди на него действуют. Для офисного SSID наоборот включена локальная коммутация — ' +
      'там трафик не грузит процессор, но и не шейпится.\n\n';
    c += '### Что закрыто, а что нет\n\n';
    c += '| Канал обхода | Состояние |\n|---|---|\n';
    c += '| Вручную прописанный DNS | закрыт: dst-nat заворачивает любой порт 53 |\n';
    c += '| DNS в обход при отключённом NAT | ' + (s.force ? 'закрыт правилом drop' : 'не закрыт, включите запрет обхода') + ' |\n';
    c += '| DoT, порт 853 | ' + (s.blockDot ? 'закрыт' : 'открыт') + ' |\n';
    c += '| DoH поверх HTTP/3, UDP 443 | ' + (s.blockQuic ? 'закрыт вместе с QUIC' : 'открыт') + ' |\n';
    c += '| DoH поверх обычного HTTPS | не закрывается портами, лечится списком DoH-хостов в Pi-hole |\n';
    c += '| Свой VPN у гостя | не закрывается, ограничивается только полосой |\n\n';
    c += 'Даже обойдя фильтр, гость остаётся под потолком ' + t.mx + ' Мбит и приоритетом ' + t.prio +
      ', поэтому мешать работе он не сможет. Для гостевого сегмента это приемлемый уровень риска.\n\n';
    c += '### Авария Pi-hole\n\n';
    c += 'Когда `netwatch` фиксирует недоступность Pi-hole, правило DNS-FALLBACK уводит запросы на DNS провайдера. ' +
      'В этот момент гости резолвят имена мимо фильтра — это осознанная цена доступности. Если для гостей важнее фильтрация, ' +
      'чем доступность DNS, отключите failover для гостевой подсети отдельным правилом.\n\n';
    return c;
  }

  /* ---------- интеграция ---------- */
  function install() {
    var ok = true;
    try {
      if (GC.gen && typeof GC.gen.main === 'function' && !GC.gen._gdMain) {
        var om = GC.gen.main;
        GC.gen.main = function () { return om() + '\n\n' + gen(); };
        GC.gen._gdMain = true;
      }
    } catch (e) { ok = false; console.error('guestdns: main', e); }
    try {
      if (GC.gen && typeof GC.gen.docs === 'function' && !GC.gen._gdDocs) {
        var od = GC.gen.docs;
        GC.gen.docs = function () { return od() + chapter(); };
        GC.gen._gdDocs = true;
      }
    } catch (e) { console.error('guestdns: docs', e); }
    try {
      if (GC.d && typeof GC.d.validate === 'function' && !GC.d._gdVal) {
        var ov = GC.d.validate;
        GC.d.validate = function () {
          var v = ov();
          if (!GC.P) return v;
          checks().forEach(function (c) { v.push({ lv: c.lv, t: c.t, d: c.d, go: 'pihole' }); });
          return v;
        };
        GC.d._gdVal = true;
      }
    } catch (e) { console.error('guestdns: validate', e); }
    try {
      if (GC.gen && GC.gen.DIAGS && !GC.gen.DIAGS.guestdns) {
        GC.gen.DIAGS.guestdns = {
          n: 'Гостевой DNS: путь запроса',
          f: function () {
            var s = S() || {}, St = GC.P.settings;
            return [
              'flowchart TB',
              '  G["Гость<br/>' + St.guestNet + '"] -->|"DNS на любой адрес"| DN["dst-nat prerouting<br/>получатель → ' + St.pihole + '"]',
              '  DN --> FW{"forward: разрешение DNS<br/>стоит до запрета офиса"}',
              '  FW -->|"разрешено"| SN["src-nat postrouting<br/>источник → ' + (s.ip || '') + '"]',
              '  FW -->|"порт 53 в обход"| DR["Дроп"]',
              '  FW -->|"DoT 853 или QUIC 443"| DR',
              '  SN --> PH["Pi-hole видит одного клиента<br/>' + ident() + '"]',
              '  PH --> GR["Группа гостей<br/>потолок ' + guestTier().mx + 'M · prio ' + guestTier().prio + '"]',
              '  GR --> ANS["Ответ через conntrack<br/>обратная трансляция гостю"]',
              '  PH -.->|"авария Pi-hole"| FB["DNS-FALLBACK<br/>провайдер, без фильтра"]',
              '  VPN["Свой VPN или DoH по HTTPS"] -.->|"шифрованный туннель"| LIM["Только потолок полосы"]',
              '  G -.-> VPN',
              '  classDef ok fill:#14332A,stroke:#A3E635,color:#E6F5EA',
              '  classDef bad fill:#7F1D2E,stroke:#F43F5E,color:#FFE4E6',
              '  classDef mid fill:#3A2A0C,stroke:#F59E0B,color:#F5E9D8',
              '  class PH,GR,ANS ok',
              '  class DR bad',
              '  class FB,LIM,VPN mid'
            ].join('\n');
          }
        };
      }
    } catch (e) { console.error('guestdns: diag', e); }
    try {
      if (GC.data && GC.data.staticMeta && !GC.data._gdTips) {
        var om2 = GC.data.staticMeta;
        GC.data.staticMeta = function (id) {
          var s = S() || {};
          var own = {
            'gd:agg': {
              title: 'Агрегат DNS гостей', kind: 'Pi-hole', color: 'var(--amber)',
              desc: 'Все запросы гостей приходят в Pi-hole с этого адреса. Один клиент вместо десятков неизвестных MAC.',
              rows: [['Адрес', s.ip || '—'], ['Опознавание', s.identMode === 'mac' ? 'MAC виртуального интерфейса' : 'IP'],
                ['Группа шейпера', 'GUEST'], ['Потолок', guestTier().mx + ' Мбит на всех']],
              note: 'MAC гостя сюда не доходит: он в другой подсети, ARP через маршрутизатор не проходит.'
            },
            'gd:vrrp': {
              title: 'Виртуальный интерфейс VRRP', kind: 'приём', color: 'var(--cyan)',
              desc: 'VRRP даёт собственный MAC в офисном L2: 00:00:5E:00:01:VRID. Нужен, если хотите опознавать агрегат по MAC, а не по IP.',
              rows: [['MAC', vrrpMac(s.vrid || 1)], ['VRID', String(s.vrid || 1)], ['Служебный шум', 'advertisement на 224.0.0.18 раз в секунду']],
              note: 'Для самой фильтрации MAC не нужен — Pi-hole ключует клиентов по адресу источника.'
            },
            'gd:force': {
              title: 'Запрет обхода DNS', kind: 'защита', color: 'var(--red)',
              desc: 'Помимо перенаправления ставится запрет любого порта 53 в обход Pi-hole. Страховка на случай отключения NAT.',
              rows: [['UDP 53', 'drop, если получатель не Pi-hole'], ['TCP 53', 'drop, если получатель не Pi-hole']],
              note: 'Разрешение на Pi-hole стоит выше запрета офисной подсети — иначе гости остались бы без DNS.'
            },
            'gd:quic': {
              title: 'QUIC и DoH поверх HTTP/3', kind: 'ограничение', color: 'var(--amber)',
              desc: 'UDP 443 гасится: это транспорт QUIC и DoH поверх HTTP/3. Браузеры откатятся на TCP TLS, где DoH лечится списком хостов.',
              rows: [['Побочный эффект', 'HTTP/3 недоступен гостям'], ['Выигрыш', 'меньше нагрузки на слабый канал']],
              note: 'DoH поверх обычного HTTPS портами не закрыть — нужен список DoH-хостов в Pi-hole.'
            }
          };
          return own[id] || om2(id);
        };
        GC.data._gdTips = true;
      }
    } catch (e) { console.error('guestdns: tips', e); }
    wrapRows();
    wrapView();
    return ok;
  }

  if (!install()) document.addEventListener('DOMContentLoaded', install);
  else document.addEventListener('DOMContentLoaded', function () { wrapRows(); wrapView(); });

  GC.guestDns = {
    S: S, gen: gen, standalone: standalone, checks: checks, ident: ident,
    vrrpMac: vrrpMac, iface: iface, aggRow: aggRow, ensureClient: ensureClient,
    clientRec: clientRec, chapter: chapter, card: card, bindCard: bindCard, install: install
  };
})();