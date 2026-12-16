(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  function field(key, label, hint, type) {
    return '<div class="f"><label>' + label + '</label>' +
      '<input type="' + (type || 'text') + '" data-set="' + key + '" value="' + u.esc(GC.P.settings[key]) + '">' +
      (hint ? '<span class="hint">' + hint + '</span>' : '') + '</div>';
  }

  function render() {
    var S = GC.P.settings, M = GC.P.migration;
    var modeHint = M.mode === 'B'
      ? 'Второй адрес старой подсети на bridge. Принтеры не трогаем, адреса источников настоящие.'
      : 'Парный src-nat обязателен: иначе ответ принтера уйдёт мимо роутера.';

    var capRows = GC.P.caps.map(function (c) {
      return '<tr data-cap="' + c.id + '">' +
        '<td class="mono">' + u.esc(c.identity) + '</td>' +
        '<td class="dim">' + u.esc(c.model) + '</td>' +
        '<td class="mono">' + u.esc(c.ip) + '</td>' +
        '<td><span class="bdg ok">ch ' + c.ch + ' · ' + (2407 + c.ch * 5) + ' МГц</span></td>' +
        '<td class="dim">' + u.esc(c.role) + '</td>' +
        '<td class="dim fs11">' + u.esc(c.uplink) + '</td>' +
        '<td class="mono">' + u.esc(c.cncPort || '—') + '</td>' +
        '<td><button class="btn sm d" data-capdel="' + c.id + '">×</button></td></tr>';
    }).join('');

    var pairRows = M.pairs.map(function (p) {
      return '<tr data-pair="' + p.id + '">' +
        '<td class="mono">' + u.esc(p.old) + '</td>' +
        '<td class="mono" style="color:var(--lime)">' + u.esc(p.nw) + '</td>' +
        '<td>' + u.esc(p.n) + '</td>' +
        '<td><button class="btn sm d" data-pairdel="' + p.id + '">×</button></td></tr>';
    }).join('') || '<tr><td colspan="4" class="empty">Пар нет</td></tr>';

    return '<div class="sect-h"><h2>Сегменты и параметры <em>применяется сразу</em></h2>' +
      '<p>Адресный план, DHCP, DNS, Wi-Fi и точки доступа. Последние октеты устройств сохраняются — при переносе меняется только третий октет.</p></div>' +

      '<div class="card mb"><div class="card-h"><h3>Проект</h3>' +
      '<span class="sub">эти тексты попадают в шапки конфигов и в описание</span></div>' +
      '<div class="card-b"><div class="fgrid">' +
      '<div class="f"><label>Название</label><input data-meta="name" value="' + u.esc(GC.P.meta.name) + '"></div>' +
      '<div class="f"><label>Объект</label><input data-meta="site" value="' + u.esc(GC.P.meta.site) + '"></div>' +
      '<div class="f"><label>Автор</label><input data-meta="author" value="' + u.esc(GC.P.meta.author) + '"></div>' +
      '<div class="f wide"><label>Описание сети</label><textarea rows="3" data-meta="desc">' + u.esc(GC.P.meta.desc) + '</textarea></div>' +
      '<div class="f wide"><label>Порядок работ / заметки</label><textarea rows="3" data-meta="notes">' + u.esc(GC.P.meta.notes) + '</textarea></div>' +
      '</div></div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Канал и офис</h3></div><div class="card-b"><div class="fgrid">' +
      field('wanIf', 'WAN-интерфейс', 'порт провайдера') +
      field('wanDown', 'Канал ↓, Мбит', '', 'number') +
      field('wanUp', 'Канал ↑, Мбит', '', 'number') +
      field('queueLoad', 'Загрузка очереди, %', '90–96 %', 'number') +
      field('officeNet', 'Подсеть офиса') + field('officeGw', 'Шлюз офиса') +
      field('dhcpFrom', 'DHCP с') + field('dhcpTo', 'DHCP по') +
      field('lease', 'Время аренды', 'на время миграции 10m') +
      '</div></div></div>' +
      '<div class="card"><div class="card-h"><h3>Цех и гости</h3></div><div class="card-b"><div class="fgrid">' +
      field('cncNet', 'Подсеть станков') + field('cncGw', 'Шлюз станков') +
      field('cncVlan', 'VLAN станков', 'тег поверх офисного L2', 'number') +
      field('cncFrom', 'DHCP цеха с') + field('cncTo', 'DHCP цеха по') +
      field('guestNet', 'Подсеть гостей') + field('guestGw', 'Шлюз гостей') +
      field('guestFrom', 'DHCP гостей с') + field('guestTo', 'DHCP гостей по') +
      '</div></div></div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>VPN-подсети</h3><span class="sub">хаб на белом IP</span></div>' +
      '<div class="card-b"><div class="fgrid">' +
      field('wgNet', 'WG офис') + field('wgGw', 'Адрес офиса в WG') + field('wgPort', 'Порт WG', '', 'number') +
      field('trNet', 'WG транзит') + field('trGw', 'Адрес в транзите') + field('trPort', 'Порт транзита', '', 'number') +
      field('l2tpNet', 'L2TP-подсеть') + field('l2tpGw', 'Адрес офиса в L2TP') +
      field('l2tpFrom', 'Пул L2TP с') + field('l2tpTo', 'Пул L2TP по') +
      field('homeNet', 'Домашняя подсеть') + field('motherNet', 'Подсеть матери') +
      '<div class="f wide"><label>IPsec secret</label><div class="row tight">' +
      '<input data-set="ipsec" value="' + u.esc(S.ipsec) + '" style="flex:1">' +
      '<button class="btn sm" id="genIpsec">Сгенерировать</button></div></div>' +
      '</div></div></div>' +

      '<div class="card"><div class="card-h"><h3>DNS и Wi-Fi</h3></div><div class="card-b"><div class="fgrid">' +
      field('pihole', 'Pi-hole', 'выдаётся клиентам напрямую') +
      field('dns1', 'DNS провайдера 1') + field('dns2', 'DNS провайдера 2') +
      '<div class="f"><label>Проверка живости</label><select data-set="dnsProbe">' +
      '<option value="tcp-conn" ' + (S.dnsProbe === 'tcp-conn' ? 'selected' : '') + '>TCP к порту 53 (ловит мёртвый FTL)</option>' +
      '<option value="icmp" ' + (S.dnsProbe === 'icmp' ? 'selected' : '') + '>ICMP ping</option></select>' +
      '<span class="hint">раз в минуту, Netwatch</span></div>' +
      field('officeSsid', 'SSID офиса', 'сохранён прежний') +
      '<div class="f"><label>Пароль офиса</label><div class="row tight">' +
      '<input data-set="officePass" value="' + u.esc(S.officePass) + '" style="flex:1">' +
      '<button class="btn sm g" data-gen="officePass">gen</button></div></div>' +
      field('guestSsid', 'SSID гостей') +
      '<div class="f"><label>Пароль гостей</label><div class="row tight">' +
      '<input data-set="guestPass" value="' + u.esc(S.guestPass) + '" style="flex:1">' +
      '<button class="btn sm g" data-gen="guestPass">gen</button></div></div>' +
      field('sshPort', 'Порт SSH', '', 'number') + field('tz', 'Часовой пояс') + field('ntp', 'NTP-серверы') +
      '</div></div></div></div>' +

      '<div class="card mb"><div class="card-h"><h3>Точки доступа CAPsMAN</h3>' +
      '<span class="sub">контроллер остаётся на RB951G — hAP lite слаб для этой роли</span>' +
      '<button class="btn sm" id="addCap">+ Точка</button></div>' +
      '<div class="card-b tight"><div class="tw"><table><thead><tr>' +
      '<th>Идентификатор</th><th>Модель</th><th>Адрес</th><th>Канал</th><th>Роль</th>' +
      '<th>Аплинк</th><th>Порт станков</th><th></th></tr></thead><tbody>' + capRows +
      '</tbody></table></div><div class="scrollhint">Клик по строке — редактирование. Не перекрывающиеся каналы: 1 / 6 / 11.</div></div></div>' +

      '<div class="card mb"><div class="card-h"><h3>Миграция старой подсети</h3>' +
      '<span class="sub">печать работает, пока порты на ПК не обновлены</span>' +
      '<div class="sw ' + (M.on ? 'on' : '') + '" data-mig="on" style="min-width:150px"><span>Включено</span><i></i></div></div>' +
      '<div class="card-b"><div class="fgrid mb">' +
      '<div class="f"><label>Режим</label><select data-migmode>' +
      '<option value="B" ' + (M.mode === 'B' ? 'selected' : '') + '>B · принтеры на старых адресах (без NAT)</option>' +
      '<option value="A" ' + (M.mode === 'A' ? 'selected' : '') + '>A · принтеры переведены (dst-nat + hairpin)</option>' +
      '</select><span class="hint">' + modeHint + '</span></div>' +
      field('legacyNet', 'Старая подсеть') + field('legacyGw', 'Старый шлюз') +
      '</div>' +
      '<div class="row mb"><b class="fs13">Сопоставление адресов</b><span class="sp"></span>' +
      '<button class="btn sm" id="addPair">+ Пара</button>' +
      '<button class="btn sm g" id="autoPairs">Из устройств</button></div>' +
      '<div class="tw"><table style="min-width:560px"><thead><tr>' +
      '<th>Старый адрес</th><th>Новый адрес</th><th>Устройство</th><th></th>' +
      '</tr></thead><tbody>' + pairRows + '</tbody></table></div>' +
      '<div class="note mt">WSD-порты и сканирование в папку сами не заработают: обнаружение broadcast не маршрутизируется. ' +
      'Переведите принтеры на Standard TCP/IP (RAW 9100) и обновите адрес получателя в МФУ.</div>' +
      '</div></div>';
  }

  function bind() {
    u.$$('[data-set]').forEach(function (el) {
      el.onchange = function () {
        GC.store.snap();
        var v = el.type === 'number' ? (parseFloat(el.value) || 0) : el.value;
        GC.P.settings[el.getAttribute('data-set')] = v;
        GC.store.mark();
        GC.ui.render();
      };
    });
    u.$$('[data-meta]').forEach(function (el) {
      el.onchange = function () {
        GC.store.snap();
        GC.P.meta[el.getAttribute('data-meta')] = el.value;
        GC.store.mark();
        u.$('#pname').value = GC.P.meta.name;
        GC.ui.renderView();
      };
    });
    u.$$('[data-gen]').forEach(function (b) {
      b.onclick = function () {
        GC.store.mut(function () {
          GC.P.settings[b.getAttribute('data-gen')] = GC.crypto.passGen(18);
        }, 'Пароль сгенерирован');
      };
    });
    var gi = u.$('#genIpsec');
    if (gi) gi.onclick = function () {
      GC.store.mut(function () { GC.P.settings.ipsec = GC.crypto.passGen(28); }, 'IPsec secret сгенерирован');
    };
    u.$$('[data-mig]').forEach(function (el) {
      el.onclick = function () {
        GC.store.mut(function () { GC.P.migration.on = !GC.P.migration.on; },
          'Миграция ' + (GC.P.migration.on ? 'включена' : 'выключена'));
      };
    });
    var mm = u.$('[data-migmode]');
    if (mm) mm.onchange = function () {
      GC.store.mut(function () { GC.P.migration.mode = mm.value; }, 'Режим миграции: ' + mm.value);
    };

    var ap = u.$('#addPair');
    if (ap) ap.onclick = function () {
      var id = u.uid();
      GC.store.mut(function () {
        GC.P.migration.pairs.push({
          id: id, old: '192.168.0.200',
          nw: u.swapNet('192.168.0.200', GC.P.settings.officeNet), n: 'Новое устройство'
        });
      }, 'Пара добавлена');
      pairDrawer(id);
    };
    var au = u.$('#autoPairs');
    if (au) au.onclick = function () {
      GC.store.mut(function () {
        var exists = {};
        GC.P.migration.pairs.forEach(function (p) { exists[p.nw] = 1; });
        GC.P.devices.filter(function (x) {
          return /Принтер|МФУ|Kyocera|Pantum|HP/i.test(x.role + x.name) && !exists[x.ip];
        }).forEach(function (x) {
          GC.P.migration.pairs.push({
            id: u.uid(), old: u.swapNet(x.ip, GC.P.settings.legacyNet), nw: x.ip, n: x.name
          });
        });
      }, 'Пары добавлены из устройств');
    };
    u.$$('[data-pairdel]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var id = b.getAttribute('data-pairdel');
        var p = GC.P.migration.pairs.find(function (x) { return x.id === id; });
        GC.store.mut(function () {
          GC.P.migration.pairs = GC.P.migration.pairs.filter(function (x) { return x.id !== id; });
        }, 'Пара удалена', 'warn');
        GC.ui.toast('Удалено: ' + p.n, 'warn', {
          label: 'Вернуть',
          fn: function () { GC.store.mut(function () { GC.P.migration.pairs.push(p); }, 'Восстановлено'); }
        });
      };
    });
    u.$$('[data-pair]').forEach(function (tr) {
      tr.onclick = function (e) {
        if (e.target.closest('button')) return;
        pairDrawer(tr.getAttribute('data-pair'));
      };
    });

    var ac = u.$('#addCap');
    if (ac) ac.onclick = function () {
      var id = u.uid();
      GC.store.mut(function () {
        GC.P.caps.push({
          id: id, identity: 'GeoCAP-' + (GC.P.caps.length + 1), model: 'hAP lite',
          ip: u.swapNet('192.168.0.8', GC.P.settings.officeNet), ch: 6,
          role: 'AP', uplink: '', cncPort: ''
        });
      }, 'Точка добавлена');
      capDrawer(id);
    };
    u.$$('[data-capdel]').forEach(function (b) {
      b.onclick = function (e) {
        e.stopPropagation();
        var id = b.getAttribute('data-capdel');
        var c = GC.P.caps.find(function (x) { return x.id === id; });
        GC.store.mut(function () {
          GC.P.caps = GC.P.caps.filter(function (x) { return x.id !== id; });
        }, 'Точка удалена', 'warn');
        GC.ui.toast('Удалено: ' + c.identity, 'warn', {
          label: 'Вернуть',
          fn: function () { GC.store.mut(function () { GC.P.caps.push(c); }, 'Восстановлено'); }
        });
      };
    });
    u.$$('[data-cap]').forEach(function (tr) {
      tr.onclick = function (e) {
        if (e.target.closest('button')) return;
        capDrawer(tr.getAttribute('data-cap'));
      };
    });
  }

  function pairDrawer(id) {
    var p = GC.P.migration.pairs.find(function (x) { return x.id === id; });
    if (!p) return;
    GC.ui.openDrawer(
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(p.n) + '</h3>' +
      '<div class="sub">' + u.esc(p.old) + ' → ' + u.esc(p.nw) + '</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b"><div class="fgrid">' +
      '<div class="f wide"><label>Устройство</label><input data-p="n" value="' + u.esc(p.n) + '"></div>' +
      '<div class="f"><label>Старый адрес</label><input data-p="old" value="' + u.esc(p.old) + '"></div>' +
      '<div class="f"><label>Новый адрес</label><input data-p="nw" value="' + u.esc(p.nw) + '"></div>' +
      '</div><div class="row tight mt"><button class="btn sm g" id="pAuto">Взять новый из старого</button></div>' +
      '<div class="note mt">В режиме B пара нужна для учёта: принтер остаётся на старом адресе, роутер маршрутизирует между подсетями. ' +
      'В режиме A пара превращается в dst-nat и парный src-nat.</div></div>' +
      '<div class="drawer-f"><button class="btn d" id="pDel">Удалить пару</button>' +
      '<span class="sp"></span><button class="btn p" data-close>Готово</button></div>');

    u.$$('[data-p]').forEach(function (el) {
      el.onchange = function () {
        GC.store.snap();
        p[el.getAttribute('data-p')] = el.value;
        GC.store.mark(); GC.ui.render(); pairDrawer(id);
      };
    });
    u.$('#pAuto').onclick = function () {
      GC.store.mut(function () { p.nw = u.swapNet(p.old, GC.P.settings.officeNet); }, 'Новый адрес пересчитан');
      pairDrawer(id);
    };
    u.$('#pDel').onclick = function () {
      var cp = u.clone(p);
      GC.store.mut(function () {
        GC.P.migration.pairs = GC.P.migration.pairs.filter(function (x) { return x.id !== id; });
      }, 'Пара удалена', 'warn');
      GC.ui.closeDrawer();
      GC.ui.toast('Удалено: ' + cp.n, 'warn', {
        label: 'Вернуть',
        fn: function () { GC.store.mut(function () { GC.P.migration.pairs.push(cp); }, 'Восстановлено'); }
      });
    };
  }

  function capDrawer(id) {
    var c = GC.P.caps.find(function (x) { return x.id === id; });
    if (!c) return;
    var chOpts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(function (n) {
      return '<option value="' + n + '" ' + (c.ch == n ? 'selected' : '') + '>' + n + ' · ' + (2407 + n * 5) + ' МГц</option>';
    }).join('');

    GC.ui.openDrawer(
      '<div class="drawer-h"><div style="flex:1"><h3>' + u.esc(c.identity) + '</h3>' +
      '<div class="sub">' + u.esc(c.model) + '</div></div>' +
      '<button class="btn g ic" data-close>✕</button></div>' +
      '<div class="drawer-b"><div class="fgrid">' +
      '<div class="f"><label>Идентификатор</label><input data-c="identity" value="' + u.esc(c.identity) + '">' +
      '<span class="hint">должен совпадать с /system identity на точке</span></div>' +
      '<div class="f"><label>Модель</label><input data-c="model" value="' + u.esc(c.model) + '"></div>' +
      '<div class="f"><label>Адрес управления</label><input data-c="ip" value="' + u.esc(c.ip) + '"></div>' +
      '<div class="f"><label>Канал</label><select data-c="ch">' + chOpts + '</select></div>' +
      '<div class="f wide"><label>Роль</label><input data-c="role" value="' + u.esc(c.role) + '"></div>' +
      '<div class="f"><label>Аплинк</label><input data-c="uplink" value="' + u.esc(c.uplink) + '"></div>' +
      '<div class="f"><label>Порт станков</label><input data-c="cncPort" value="' + u.esc(c.cncPort) + '">' +
      '<span class="hint">только для цеховой точки</span></div>' +
      '</div><div class="hr"></div>' +
      '<div class="note">Офисный SSID раздаётся локально — роуминг без потери скорости. ' +
      'Гостевой туннелем до контроллера. Локальный профиль на точке работает как fallback.</div></div>' +
      '<div class="drawer-f"><button class="btn d" id="capDel">Удалить точку</button>' +
      '<span class="sp"></span><button class="btn p" data-close>Готово</button></div>');

    u.$$('[data-c]').forEach(function (el) {
      el.onchange = function () {
        GC.store.snap();
        var k = el.getAttribute('data-c');
        c[k] = k === 'ch' ? parseInt(el.value, 10) : el.value;
        GC.store.mark(); GC.ui.render(); capDrawer(id);
      };
    });
    u.$('#capDel').onclick = function () {
      var cp = u.clone(c);
      GC.store.mut(function () {
        GC.P.caps = GC.P.caps.filter(function (x) { return x.id !== id; });
      }, 'Точка удалена', 'warn');
      GC.ui.closeDrawer();
      GC.ui.toast('Удалено: ' + cp.identity, 'warn', {
        label: 'Вернуть',
        fn: function () { GC.store.mut(function () { GC.P.caps.push(cp); }, 'Восстановлено'); }
      });
    };
  }

  GC.views.network = { render: render, bind: bind };
})();