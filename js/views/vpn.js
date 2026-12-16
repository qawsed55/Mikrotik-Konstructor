(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  function th(key, label) {
    var st = GC.vState, on = st.sort === key;
    return '<th data-sort="' + key + '" class="' + (on ? 'sorted' : '') + '">' + u.esc(label) +
      '<span class="ar">' + (on ? (st.dir > 0 ? '▲' : '▼') : '◆') + '</span></th>';
  }

  function nextIp(type) {
    var S = GC.P.settings;
    var net = type === 'transit' ? S.trNet : type === 'l2tp' ? S.l2tpNet : S.wgNet;
    var used = {};
    GC.P.vpn.forEach(function (v) { used[v.ip] = 1; });
    for (var i = 11; i <= 250; i++) {
      var ip = u.swapNet('10.0.0.' + i, net);
      if (!used[ip]) return ip;
    }
    return S.wgGw;
  }

  function render() {
    var rows = d.vpn(), S = GC.P.settings;
    var body = rows.map(function (v) {
      var typeCls = v.type === 'transit' ? 'mag' : v.type === 'l2tp' ? 'vio' : '';
      var accCls = v.access === 'FULL' ? 'ok' : v.access === 'LIMITED' ? 'warn' : 'mag';
      var keyShort = v.type === 'l2tp'
        ? u.esc((v.password || '').slice(0, 10)) + '…'
        : u.esc((v.publicKey || '').slice(0, 14)) + '…';
      return '<tr data-v="' + v.id + '">' +
        '<td><b>' + u.esc(v.name) + '</b>' +
        (v.notes ? '<div class="fs11 mut">' + u.esc(v.notes.slice(0, 60)) + '</div>' : '') + '</td>' +
        '<td><span class="bdg ' + typeCls + '">' + v.type.toUpperCase() + '</span></td>' +
        '<td class="mono" style="color:var(--warm)">' + u.esc(v.ip) + '</td>' +
        '<td><span class="bdg ' + accCls + '">' + v.access + '</span></td>' +
        '<td class="mono fs11 dim">' + keyShort + '</td>' +
        '<td class="mono fs11 dim">' + u.esc(v.subnets.join(', ') || '—') + '</td>' +
        '<td><div class="sw ' + (v.enabled ? 'on' : '') + '" data-vtoggle="' + v.id + '" style="padding:0"><i></i></div></td>' +
        '<td><button class="btn sm g" data-vopen="' + v.id + '">→</button></td></tr>';
    }).join('') || '<tr><td colspan="8"><div class="empty">Клиентов нет</div></td></tr>';

    return '<div class="sect-h"><h2>VPN-клиенты <em>' + rows.length + ' из ' + GC.P.vpn.length + '</em></h2>' +
      '<p>Ключи WireGuard генерируются по-настоящему (X25519, RFC 7748) прямо в браузере и никуда не отправляются. ' +
      'Для L2TP генерируется стойкий пароль. Уровень LIMITED ограничивает клиента списком <code>VPN_ALLOWED_TARGETS</code>.</p></div>' +

      '<div class="card mb"><div class="card-b"><div class="row">' +
      '<div style="flex:1;min-width:240px"><b class="fs13">Ключевая пара этого роутера</b>' +
      '<div class="note">Публичный ключ офиса вписывается во все клиентские конфиги. ' +
      'Смена приватного ключа потребует обновления всех пиров.</div></div>' +
      (GC.crypto.OK
        ? '<span class="bdg ok"><i class="dot"></i>X25519 проверен по RFC 7748</span>'
        : '<span class="bdg bad"><i class="dot"></i>самопроверка не пройдена</span>') +
      '<button class="btn sm d" id="rkGen">Пересоздать пару</button></div>' +
      '<div class="fgrid mt">' +
      '<div class="f wide"><label>Публичный ключ офиса</label><div class="keybox"><span>' +
      u.esc(GC.P.routerKeys.publicKey) + '</span><button class="btn sm g" id="rkCopy">копия</button></div></div>' +
      '<div class="f wide"><label>Приватный ключ офиса (хранится только в проекте)</label><div class="keybox"><span>' +
      u.esc(GC.P.routerKeys.privateKey) + '</span><button class="btn sm g" id="rkCopyP">копия</button></div></div>' +
      '</div></div></div>' +

      '<div class="grid g3 mb">' +
      '<div class="stat" style="--acc:var(--cyan)"><b>' +
      GC.P.vpn.filter(function (v) { return v.type === 'wg'; }).length +
      '</b><span>WireGuard офис</span><small>' + S.wgNet + ' · UDP ' + S.wgPort + '</small></div>' +
      '<div class="stat" style="--acc:var(--mag)"><b>' +
      GC.P.vpn.filter(function (v) { return v.type === 'transit'; }).length +
      '</b><span>Транзит</span><small>' + S.trNet + ' · только между собой</small></div>' +
      '<div class="stat" style="--acc:var(--violet)"><b>' +
      GC.P.vpn.filter(function (v) { return v.type === 'l2tp'; }).length +
      '</b><span>L2TP/IPsec</span><small>' + S.l2tpNet + ' · пул ' +
      u.lastOct(S.l2tpFrom) + '–' + u.lastOct(S.l2tpTo) + '</small></div></div>' +

      '<div class="card"><div class="toolbar">' +
      '<div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
      '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>' +
      '<input id="vq" placeholder="Поиск: имя, адрес, подсеть…" value="' + u.esc(GC.vState.q) + '"></div>' +
      '<select id="vType"><option value="">Все типы</option>' +
      '<option value="wg" ' + (GC.vState.type === 'wg' ? 'selected' : '') + '>WireGuard</option>' +
      '<option value="l2tp" ' + (GC.vState.type === 'l2tp' ? 'selected' : '') + '>L2TP</option>' +
      '<option value="transit" ' + (GC.vState.type === 'transit' ? 'selected' : '') + '>Транзит</option></select>' +
      '<select id="vAcc"><option value="">Любой доступ</option>' +
      ['FULL', 'LIMITED', 'TRANSIT'].map(function (a) {
        return '<option ' + (GC.vState.access === a ? 'selected' : '') + '>' + a + '</option>';
      }).join('') + '</select><span class="sp"></span>' +
      '<button class="btn sm p" id="vAddWg">+ WireGuard</button>' +
      '<button class="btn sm" id="vAddL2">+ L2TP</button>' +
      '<button class="btn sm a" id="vAddTr">+ Транзит</button></div>' +
      '<div class="tw"><table><thead><tr>' +
      th('name', 'Клиент') + '<th>Тип</th>' + th('ip', 'Адрес') + th('access', 'Доступ') +
      '<th>Ключ / пароль</th><th>Подсети за пиром</th><th>Вкл</th><th></th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<div class="scrollhint">Клик по строке — карточка с ключами и готовым клиентским конфигом</div></div>';
  }

  function bind() {
    var q = u.$('#vq');
    if (q) q.oninput = u.debounce(function () {
      GC.vState.q = q.value;
      GC.ui.renderView();
      var n = u.$('#vq');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    }, 170);
    var t = u.$('#vType'), a = u.$('#vAcc');
    if (t) t.onchange = function () { GC.vState.type = t.value; GC.ui.renderView(); };
    if (a) a.onchange = function () { GC.vState.access = a.value; GC.ui.renderView(); };
    u.$$('th[data-sort]').forEach(function (h) {
      h.onclick = function () {
        var k = h.getAttribute('data-sort');
        if (GC.vState.sort === k) GC.vState.dir *= -1;
        else { GC.vState.sort = k; GC.vState.dir = 1; }
        GC.ui.renderView();
      };
    });

    function add(type, access, label) {
      var id = u.uid();
      var isL2 = type === 'l2tp';
      var keys = isL2 ? { privateKey: '', publicKey: '' } : GC.crypto.wgKeys();
      var ip = nextIp(type);
      GC.store.mut(function () {
        GC.P.vpn.push({
          id: id, name: label + ' ' + (GC.P.vpn.filter(function (v) { return v.type === type; }).length + 1),
          type: type, ip: ip, access: access, subnets: [],
          keepalive: isL2 ? 0 : 25, enabled: true, psk: '', notes: '',
          privateKey: keys.privateKey, publicKey: keys.publicKey,
          password: isL2 ? GC.crypto.passGen(20) : ''
        });
        if (access === 'LIMITED') {
          GC.P.lists.VPN_LIMITED = GC.P.lists.VPN_LIMITED || [];
          GC.P.lists.VPN_LIMITED.push({ id: u.uid(), v: ip, n: label });
        }
      }, 'Клиент создан, ключи сгенерированы');
      GC.store.tick(940, 0.06);
      drawer(id);
    }
    u.$('#vAddWg').onclick = function () { add('wg', 'FULL', 'WG клиент'); };
    u.$('#vAddL2').onclick = function () { add('l2tp', 'FULL', 'L2TP клиент'); };
    u.$('#vAddTr').onclick = function () { add('transit', 'TRANSIT', 'Транзит'); };

    u.$$('[data-vtoggle]').forEach(function (el) {
      el.onclick = function (e) {
        e.stopPropagation();
        var v = GC.P.vpn.find(function (x) { return x.id === el.getAttribute('data-vtoggle'); });
        GC.store.mut(function () { v.enabled = !v.enabled; }, v.name + ': ' + (v.enabled ? 'включён' : 'выключен'));
      };
    });
    u.$$('[data-vopen]').forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); drawer(b.getAttribute('data-vopen')); };
    });
    u.$$('[data-v]').forEach(function (tr) {
      tr.onclick = function (e) {
        if (e.target.closest('button,.sw')) return;
        drawer(tr.getAttribute('data-v'));
      };
    });
    u.$('#rkCopy').onclick = function () { u.copy(GC.P.routerKeys.publicKey); };
    u.$('#rkCopyP').onclick = function () { u.copy(GC.P.routerKeys.privateKey); };
    u.$('#rkGen').onclick = function () {
      GC.store.mut(function () { GC.P.routerKeys = GC.crypto.wgKeys(); }, 'Пара офиса пересоздана', 'warn');
      GC.ui.toast('Обновите публичный ключ во всех клиентах', 'warn');
    };
  }

  function drawer(id) {
    var v = GC.P.vpn.find(function (x) { return x.id === id; });
    if (!v) return;
    function cq(s) { return '"' + String(s || '').replace(/["\\]/g, "'") + '"'; }
    var conf = GC.gen.client(v);
    var peer = v.type === 'l2tp'
      ? '/ppp secret add name=' + cq(v.name.replace(/[^\wА-Яа-яЁё\-]/g, '_')) +
        ' password=' + cq(v.password) + ' service=l2tp profile=L2TP remote-address=' + v.ip
      : '/interface wireguard peers add interface=' + (v.type === 'transit' ? 'wg_transit' : 'wg_geo_income') +
        ' allowed-address=' + [v.ip + '/32'].concat(v.subnets).join(',') +
        ' public-key=' + cq(v.publicKey) +
        (v.keepalive ? ' persistent-keepalive=' + v.keepalive + 's' : '') +
        ' comment=' + cq(v.name);

    var accHint = {
      FULL: 'вся офисная сеть', LIMITED: 'только VPN_ALLOWED_TARGETS',
      TRANSIT: 'только другие транзитные клиенты'
    };
    var netFor = v.type === 'transit' ? GC.P.settings.trNet
      : v.type === 'l2tp' ? GC.P.settings.l2tpNet : GC.P.settings.wgNet;

    var cryptoBlock = v.type === 'l2tp'
      ? '<b class="fs12">Пароль</b><div class="keybox mt"><span>' + u.esc(v.password) + '</span>' +
        '<button class="btn sm g" id="vPassCopy">копия</button>' +
        '<button class="btn sm" id="vPassGen">новый</button></div>' +
        '<div class="note mt">IPsec secret общий: <span class="mono">' + u.esc(GC.P.settings.ipsec) + '</span></div>'
      : '<b class="fs12">Ключи</b>' +
        '<div class="f mt"><label>Публичный ключ (уходит на роутер)</label><div class="keybox"><span>' +
        u.esc(v.publicKey || '—') + '</span><button class="btn sm g" id="vPubCopy">копия</button></div></div>' +
        '<div class="f mt"><label>Приватный ключ (только у клиента)</label><div class="keybox"><span>' +
        u.esc(v.privateKey || '—') + '</span><button class="btn sm g" id="vPrivCopy">копия</button></div></div>' +
        '<div class="row tight mt"><button class="btn sm" id="vKeyGen">Сгенерировать пару</button>' +
        '<button class="btn sm g" id="vPskGen">PresharedKey</button>' +
        '<span class="note">PSK добавляет стойкости, необязателен.</span></div>' +
        (v.psk ? '<div class="keybox mt"><span>' + u.esc(v.psk) + '</span>' +
          '<button class="btn sm g" id="vPskCopy">копия</button></div>' : '') +
        '<div class="f mt"><label>Свой приватный ключ (если клиент уже существует)</label>' +
        '<div class="row tight"><input id="vPrivIn" placeholder="base64, 32 байта — публичный пересчитается" style="flex:1">' +
        '<button class="btn sm" id="vPrivSet">Применить</button></div></div>';

    GC.ui.openDrawer(
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(v.name) + '</h3>' +
      '<div class="sub">' + v.type.toUpperCase() + ' · ' + u.esc(v.ip) + ' · ' + v.access + '</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b"><div class="fgrid">' +
      '<div class="f wide"><label>Имя</label><input data-v="name" value="' + u.esc(v.name) + '"></div>' +
      '<div class="f"><label>Тип</label><select data-v="type">' +
      '<option value="wg" ' + (v.type === 'wg' ? 'selected' : '') + '>WireGuard офис</option>' +
      '<option value="transit" ' + (v.type === 'transit' ? 'selected' : '') + '>Транзит</option>' +
      '<option value="l2tp" ' + (v.type === 'l2tp' ? 'selected' : '') + '>L2TP/IPsec</option></select></div>' +
      '<div class="f"><label>Адрес</label><input data-v="ip" value="' + u.esc(v.ip) + '">' +
      '<span class="hint">' + (u.inNet(v.ip, netFor) ? 'в своей подсети' : 'вне подсети — проверьте') + '</span></div>' +
      '<div class="f"><label>Доступ</label><select data-v="access">' +
      ['FULL', 'LIMITED', 'TRANSIT'].map(function (x) {
        return '<option ' + (v.access === x ? 'selected' : '') + '>' + x + '</option>';
      }).join('') + '</select><span class="hint">' + (accHint[v.access] || '') + '</span></div>' +
      '<div class="f"><label>Keepalive, с</label><input type="number" data-v="keepalive" value="' + v.keepalive + '">' +
      '<span class="hint">25 для пиров за NAT</span></div>' +
      '<div class="f wide"><label>Подсети за пиром (сайт-ту-сайт)</label>' +
      '<input data-v="subnets" value="' + u.esc(v.subnets.join(', ')) + '">' +
      '<span class="hint">через запятую, например ' + u.esc(GC.P.settings.homeNet) + '</span></div>' +
      '<div class="f wide"><label>Примечание</label><textarea rows="2" data-v="notes">' + u.esc(v.notes) + '</textarea></div>' +
      '</div><div class="hr"></div>' + cryptoBlock +
      '<div class="hr"></div><b class="fs12">Строка для роутера</b>' +
      '<div class="codebox mt" style="max-height:150px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.hl(peer) + '</pre></div>' +
      '<div class="row tight mt"><button class="btn sm g" id="vPeerCopy">Скопировать</button></div>' +
      '<div class="hr"></div><b class="fs12">Готовый клиентский конфиг</b>' +
      '<div class="codebox mt" style="max-height:260px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.hl(conf) + '</pre></div>' +
      '<div class="row tight mt"><button class="btn sm g" id="vConfCopy">Скопировать</button>' +
      '<button class="btn sm p" id="vConfDl">Скачать файл</button></div></div>' +
      '<div class="drawer-f"><button class="btn d" id="vDel">Удалить</button><span class="sp"></span>' +
      '<button class="btn g" id="vLimit">' + (v.access === 'LIMITED' ? 'Снять ограничение' : 'Ограничить доступ') + '</button>' +
      '<button class="btn p" data-close>Готово</button></div>');

    u.$$('[data-v]').forEach(function (el) {
      el.onchange = function () {
        GC.store.snap();
        var k = el.getAttribute('data-v');
        if (k === 'subnets') {
          v.subnets = el.value.split(/[,\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        } else if (k === 'keepalive') {
          v.keepalive = parseInt(el.value, 10) || 0;
        } else {
          v[k] = el.value;
        }
        GC.store.mark(); GC.ui.render(); drawer(id);
      };
    });

    function on(sel, fn) { var e = u.$(sel); if (e) e.onclick = fn; }
    on('#vPassCopy', function () { u.copy(v.password); });
    on('#vPassGen', function () {
      GC.store.mut(function () { v.password = GC.crypto.passGen(20); }, 'Пароль сгенерирован');
      drawer(id);
    });
    on('#vPubCopy', function () { u.copy(v.publicKey); });
    on('#vPrivCopy', function () { u.copy(v.privateKey); });
    on('#vKeyGen', function () {
      GC.store.mut(function () {
        var k = GC.crypto.wgKeys();
        v.privateKey = k.privateKey; v.publicKey = k.publicKey;
      }, 'Пара сгенерирована');
      GC.store.tick(980, 0.06);
      drawer(id);
    });
    on('#vPskGen', function () {
      GC.store.mut(function () { v.psk = GC.crypto.pskGen(); }, 'PresharedKey сгенерирован');
      drawer(id);
    });
    on('#vPskCopy', function () { u.copy(v.psk); });
    on('#vPrivSet', function () {
      var s = u.$('#vPrivIn').value.trim();
      var pub = GC.crypto.wgPub(s);
      if (!pub) { GC.ui.toast('Некорректный приватный ключ: нужно 32 байта base64', 'bad'); return; }
      GC.store.mut(function () { v.privateKey = s; v.publicKey = pub; }, 'Публичный ключ пересчитан');
      drawer(id);
    });
    on('#vPeerCopy', function () { u.copy(peer); });
    on('#vConfCopy', function () { u.copy(conf); });
    on('#vConfDl', function () {
      var nm = v.name.replace(/[^\wА-Яа-яЁё\-]/g, '_');
      u.dlText((v.type === 'l2tp' ? 'l2tp_' : 'client_') + nm + (v.type === 'l2tp' ? '.txt' : '.conf'), conf);
      GC.ui.toast('Файл сохранён', 'ok');
    });
    on('#vLimit', function () {
      GC.store.mut(function () {
        if (v.access === 'LIMITED') {
          v.access = 'FULL';
          GC.P.lists.VPN_LIMITED = (GC.P.lists.VPN_LIMITED || []).filter(function (e) { return e.v !== v.ip; });
        } else {
          v.access = 'LIMITED';
          GC.P.lists.VPN_LIMITED = GC.P.lists.VPN_LIMITED || [];
          if (!GC.P.lists.VPN_LIMITED.some(function (e) { return e.v === v.ip; })) {
            GC.P.lists.VPN_LIMITED.push({ id: u.uid(), v: v.ip, n: v.name });
          }
        }
      }, 'Доступ: ' + v.access);
      drawer(id);
    });
    on('#vDel', function () {
      var cp = u.clone(v);
      GC.store.mut(function () {
        GC.P.vpn = GC.P.vpn.filter(function (x) { return x.id !== id; });
        GC.P.lists.VPN_LIMITED = (GC.P.lists.VPN_LIMITED || []).filter(function (e) { return e.v !== cp.ip; });
      }, 'Клиент удалён', 'warn');
      GC.ui.closeDrawer();
      GC.ui.toast('Удалено: ' + cp.name, 'warn', {
        label: 'Вернуть',
        fn: function () { GC.store.mut(function () { GC.P.vpn.push(cp); }, 'Восстановлено'); }
      });
    });
  }

  GC.views.vpn = { render: render, bind: bind };
})();