(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  function cell(from, to) {
    var po = GC.P.policy;
    function K(s, t, ed, note) { return { s: s, t: t, ed: ed, note: note }; }
    if (from === to) return K('self', '—');

    if (from === 'office') {
      if (to === 'cnc') return K('list', 'OFFICE_TO_CNC', null, 'Список OFFICE_TO_CNC');
      if (to === 'guest') return K('deny', 'нет');
      if (to === 'wan') return K('allow', 'да', 'noInets', 'кроме No_Inets');
      if (to === 'home') return K(po.officeToHome ? 'allow' : 'deny', po.officeToHome ? 'да' : 'нет', 'officeToHome');
      if (to === 'mother') return K(po.officeToMother ? 'allow' : 'deny', po.officeToMother ? 'да' : 'нет', 'officeToMother');
      if (to === 'router') return K('allow', 'да');
      return K('deny', 'нет');
    }
    if (from === 'cnc') {
      if (to === 'office') return K('list', 'CNC_TO_LAN', null, 'CNC_TO_LAN → CNC_LAN_TARGETS');
      if (to === 'wan') return K('list', 'CNC_TO_INET', null, 'CNC_TO_INET');
      return K('deny', 'нет');
    }
    if (from === 'guest') {
      if (to === 'wan') return K('allow', 'шейпер');
      if (to === 'router') return K('list', 'DNS+DHCP');
      return K('deny', 'нет');
    }
    if (from === 'vpnF') {
      if (to === 'office' || to === 'router' || to === 'home' || to === 'mother') return K('allow', 'да');
      if (to === 'wan') return K(po.vpnToWan ? 'allow' : 'deny', po.vpnToWan ? 'да' : 'нет', 'vpnToWan');
      return K('deny', 'нет');
    }
    if (from === 'vpnL') {
      if (to === 'office') return K('list', 'VPN_TARGETS', null, 'VPN_ALLOWED_TARGETS');
      return K('deny', 'нет');
    }
    if (from === 'transit') return K('deny', 'нет');
    if (from === 'home') {
      if (to === 'office' || to === 'router') return K('allow', 'да');
      if (to === 'cnc') return K(po.homeToCnc ? 'allow' : 'deny', po.homeToCnc ? 'да' : 'нет', 'homeToCnc');
      if (to === 'mother') return K(po.homeToMother ? 'allow' : 'deny', po.homeToMother ? 'да' : 'нет', 'homeToMother');
      return K('deny', 'нет');
    }
    if (from === 'mother') {
      if (to === 'home') return K('allow', 'да');
      return K('deny', 'нет');
    }
    if (from === 'wan') {
      if (to === 'router') return K('list', 'WG+L2TP');
      return K('deny', 'нет');
    }
    return K('deny', 'нет');
  }

  function render() {
    var SEGS = GC.model.SEGS;
    var toggles = [
      ['officeToHome', 'Офис → Дом', 'доступ из офиса в домашнюю сеть'],
      ['officeToMother', 'Офис → Мать', 'по умолчанию не нужен'],
      ['homeToCnc', 'Дом → Цех', 'вы просили не открывать'],
      ['homeToMother', 'Дом → Мать', 'прозрачно в обе стороны'],
      ['vpnToWan', 'VPN → Интернет', 'выход в интернет через офис'],
      ['guestIso', 'Изоляция гостей', 'запрет клиент-клиент в гостевом SSID'],
      ['wanAclReject', 'Запрет прочим в офисном SSID', 'включать после заполнения MAC-списка']
    ];

    var head = '<tr><th style="min-width:112px">откуда \\ куда</th>' +
      SEGS.map(function (s) { return '<th style="color:' + s.c + '">' + u.esc(s.n) + '</th>'; }).join('') + '</tr>';

    var body = SEGS.map(function (f) {
      var cells = SEGS.map(function (t) {
        var c = cell(f.k, t.k);
        var icon = c.s === 'allow' ? '✓' : c.s === 'deny' ? '✕' : c.s === 'list' ? '≡' : '·';
        return '<td><button class="cell ' + c.s + (c.ed ? ' ed' : '') + '" data-cell="' +
          f.k + '|' + t.k + '" title="' + u.esc(c.note || '') + '">' +
          '<span>' + icon + '</span><small>' + u.esc(c.t) + '</small></button></td>';
      }).join('');
      return '<tr><td class="rowh" style="color:' + f.c + '">' + u.esc(f.n) + '</td>' + cells + '</tr>';
    }).join('');

    var toggleHtml = toggles.map(function (t) {
      return '<div class="sw ' + (GC.P.policy[t[0]] ? 'on' : '') + '" data-pol="' + t[0] + '">' +
        '<span><b class="fs12" style="color:var(--txt)">' + t[1] + '</b>' +
        '<div class="note">' + t[2] + '</div></span><i></i></div>';
    }).join('');

    return '<div class="sect-h"><h2>Матрица доступов <em>кто куда ходит</em></h2>' +
      '<p>Ячейки «≡» открывают соответствующий список — там и меняется политика. ' +
      'Ячейки с рамкой переключаются кликом. Изоляция цеха и гостей зафиксирована порядком правил: ' +
      'сначала запреты, потом точечные разрешения.</p></div>' +

      '<div class="card mb"><div class="card-h"><h3>Матрица</h3><span class="row tight">' +
      '<span class="bdg ok">разрешено</span><span class="bdg warn">по списку</span>' +
      '<span class="bdg bad">запрещено</span><span class="bdg mut">сам сегмент</span></span></div>' +
      '<div class="card-b tight"><div class="mx"><table><thead>' + head + '</thead><tbody>' + body +
      '</tbody></table></div>' +
      '<div class="scrollhint">Прокрутка по горизонтали · клик по «≡» открывает список · клик по ячейке с рамкой переключает политику</div></div></div>' +

      '<div class="grid g2">' +
      '<div class="card"><div class="card-h"><h3>Переключатели политик</h3>' +
      '<span class="sub">влияют на генерируемые правила</span></div>' +
      '<div class="card-b">' + toggleHtml + '</div></div>' +
      '<div class="card"><div class="card-h"><h3>Порядок правил</h3>' +
      '<span class="sub">почему изоляция не ломается</span></div>' +
      '<div class="card-b"><div class="docs" style="font-size:12.5px"><ul>' +
      '<li>established / related — обратный трафик уже разрешённых соединений.</li>' +
      '<li>drop invalid.</li>' +
      '<li>Транзит: разрешено только внутри своей подсети, дальше запрет.</li>' +
      '<li>Гости: запреты в офис, цех и приватные диапазоны, затем интернет через шейпер.</li>' +
      '<li>Станки: разрешения по спискам, затем полный запрет остального.</li>' +
      '<li>Офис → цех: только <code>OFFICE_TO_CNC</code>, дальше запрет.</li>' +
      '<li>VPN LIMITED: только цели из списка, дальше запрет.</li>' +
      '<li>Мать / Дом: точечные разрешения, дальше запрет.</li>' +
      '<li>Офис → интернет: сначала <code>No_Inets</code>, потом общее разрешение.</li>' +
      '<li>Финальный drop — всё, что не разрешено выше.</li></ul>' +
      '<blockquote>Списки стоят <strong>до</strong> общих запретов. Добавление строки открывает доступ, ' +
      'удаление — закрывает, и ничего больше не ломается.</blockquote></div></div></div></div>';
  }

  function bind() {
    u.$$('[data-pol]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-pol');
        GC.store.mut(function () { GC.P.policy[k] = !GC.P.policy[k]; },
          k + ': ' + (GC.P.policy[k] ? 'вкл' : 'выкл'));
        GC.store.tick(GC.P.policy[k] ? 760 : 420);
      };
    });
    u.$$('[data-cell]').forEach(function (b) {
      b.onclick = function () {
        var parts = b.getAttribute('data-cell').split('|');
        var c = cell(parts[0], parts[1]);
        if (c.ed && c.ed !== 'noInets') {
          GC.store.mut(function () { GC.P.policy[c.ed] = !GC.P.policy[c.ed]; },
            d.segName(parts[0]) + ' → ' + d.segName(parts[1]) + ': ' +
            (GC.P.policy[c.ed] ? 'разрешено' : 'запрещено'));
          return;
        }
        var map = {
          OFFICE_TO_CNC: 'OFFICE_TO_CNC', CNC_TO_LAN: 'CNC_TO_LAN',
          CNC_TO_INET: 'CNC_TO_INET', VPN_TARGETS: 'VPN_ALLOWED_TARGETS'
        };
        if (map[c.t]) {
          var target = map[c.t];
          GC.P.ui.tab = 'lists';
          GC.store.mark();
          GC.ui.render();
          GC.ui.toast('Список ' + target + ' — редактируйте записи');
          setTimeout(function () {
            var el = u.$$('.lcard-h b').find(function (x) { return x.textContent === target; });
            if (el) el.closest('.lcard').scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 90);
          return;
        }
        if (c.note) GC.ui.toast(c.note);
      };
    });
  }

  GC.views.access = { render: render, bind: bind };
})();