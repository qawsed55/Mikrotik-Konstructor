/* =====================================================================
   Вкладка «Гости» + оформление вкладки «Устройства»:
   кнопка добавления записи Pi-hole Guests в строке поиска и метка NAT.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u, d = GC.d;
  var _expFile = 'guests.rsc';
  var _obs = null;

  function G() { return GC.guest; }
  function S() { return GC.guest.S(); }

  function mutate(fn, msg, kind) {
    GC.store.snap(); fn(); GC.store.mark(); GC.ui.renderView();
    if (msg) GC.ui.toast(msg, kind || 'ok');
    GC.store.tick(kind === 'bad' ? 300 : 700);
  }

  /* ---------- оформление «Устройств» ---------- */
  function decorateDevices() {
    if (!G() || !GC.P || GC.P.ui.tab !== 'devices') return;
    var g = S(), dv = G().dev();
    var deck = u.$('.dvdeck');
    if (deck && !u.$('#dvGuestAdd')) {
      var b = document.createElement('button');
      b.type = 'button'; b.id = 'dvGuestAdd';
      b.className = 'btn sm dvgnatbtn ' + (dv ? 'on' : 'off');
      b.innerHTML = dv
        ? '<span class="pl">✓</span><span class="tx">Pi-hole Guests</span>'
        : '<span class="pl">+</span><span class="tx">Pi-hole Guests</span>';
      b.setAttribute('data-tip', 'g:ident');
      b.title = dv
        ? 'Запись есть: ' + dv.ip + '. Клик — показать строку. Удаление строки выключит гостевой DNS.'
        : 'Добавить служебную запись Pi-hole Guests и включить гостевой DNS через Pi-hole';
      b.onclick = function (e) {
        e.stopPropagation();
        var cur = G().dev();
        if (cur) { revealRow(cur.id); return; }
        GC.store.snap();
        var r = G().add();
        GC.store.mark();
        GC.ui.renderView();
        if (r.ok) {
          GC.ui.toast('Добавлена запись Pi-hole Guests · ' + r.ip + '. Гостевой DNS включён', 'ok');
          GC.store.tick(880);
          setTimeout(function () { revealRow(r.id); }, 60);
        }
      };
      var search = deck.querySelector('.dvsearch');
      if (search && search.nextSibling) deck.insertBefore(b, search.nextSibling);
      else if (search) deck.appendChild(b);
      else deck.insertBefore(b, deck.firstChild);
    } else if (deck) {
      var ex = u.$('#dvGuestAdd');
      if (ex) {
        ex.className = 'btn sm dvgnatbtn ' + (dv ? 'on' : 'off');
        ex.innerHTML = dv
          ? '<span class="pl">✓</span><span class="tx">Pi-hole Guests</span>'
          : '<span class="pl">+</span><span class="tx">Pi-hole Guests</span>';
        ex.title = dv
          ? 'Запись есть: ' + dv.ip + '. Клик — показать строку. Удаление строки выключит гостевой DNS.'
          : 'Добавить служебную запись Pi-hole Guests и включить гостевой DNS через Pi-hole';
      }
    }

    u.$$('#dvBody tr[data-id]').forEach(function (tr) {
      var isIt = !!(dv && tr.getAttribute('data-id') === dv.id);
      tr.classList.toggle('gnatrow', isIt);
      var cell = tr.querySelector('td.c-name .cw');
      if (!cell) return;
      var badge = cell.querySelector('.gnatbadge');
      if (isIt && !badge) {
        var s = document.createElement('span');
        s.className = 'gnatbadge';
        s.setAttribute('data-tip', 'g:ident');
        s.title = 'Служебный адрес гостей для Pi-hole';
        s.textContent = 'NAT';
        cell.appendChild(s);
      } else if (!isIt && badge) badge.remove();
    });
    void g;
  }

  function revealRow(id) {
    var tr = u.$('#dvBody tr[data-id="' + id + '"]');
    if (!tr) {
      GC.tState.q = '';
      GC.tState.dup = '';
      Object.keys(GC.tState.col).forEach(function (k) {
        if (k === 'ip') GC.tState.col.ip = { a: '', b: '' }; else GC.tState.col[k] = '';
      });
      GC.ui.renderView();
      tr = u.$('#dvBody tr[data-id="' + id + '"]');
    }
    if (!tr) return;
    tr.scrollIntoView({ behavior: 'smooth', block: 'center' });
    tr.classList.add('flash');
    setTimeout(function () { tr.classList.remove('flash'); }, 900);
  }

  function watchDevices() {
    if (_obs) { _obs.disconnect(); _obs = null; }
    if (!window.MutationObserver) return;
    var body = u.$('#dvBody'), deck = u.$('.dvdeck');
    if (!body && !deck) return;
    _obs = new MutationObserver(function () { decorateDevices(); });
    if (body) _obs.observe(body, { childList: true });
    if (deck) _obs.observe(deck, { childList: true });
  }

  function installDevicesHook() {
    if (!GC.views.devices || GC.views.devices._guestHook) return false;
    var origBind = GC.views.devices.bind;
    GC.views.devices.bind = function () {
      origBind();
      decorateDevices();
      watchDevices();
    };
    var origRefresh = GC.views.devices.refresh;
    GC.views.devices.refresh = function () {
      origRefresh();
      decorateDevices();
    };
    var origLeave = GC.views.devices.leave;
    GC.views.devices.leave = function () {
      if (_obs) { _obs.disconnect(); _obs = null; }
      if (origLeave) origLeave();
    };
    GC.views.devices._guestHook = true;
    return true;
  }
  if (!installDevicesHook()) document.addEventListener('DOMContentLoaded', installDevicesHook);

  /* ---------- состояние вкладки ---------- */
  function soft() {
    var bar = u.$('#gBar'); if (bar) bar.innerHTML = barInner();
    var stat = u.$('#gStats'); if (stat) stat.innerHTML = statHtml();
    var code = u.$('#gCode'); if (code) code.innerHTML = u.hl(G().block());
    var idb = u.$('#gIdentBig'); if (idb) idb.textContent = G().ident() || '—';
    var lg = u.$('#gLegend'); if (lg) lg.innerHTML = legendHtml();
    var cnt = u.$('#gRuleCount'); if (cnt) cnt.textContent = G().ruleCount() + ' правил';
  }

  function statHtml() {
    var g = S(), ch = G().checks(), has = G().has();
    var bad = ch.filter(function (x) { return x.lv === 'bad'; }).length;
    var warn = ch.filter(function (x) { return x.lv === 'warn'; }).length;
    var reg = G().isRegistered();
    return '<span class="' + (has ? 'ok' : 'bad') + '">запись <b>' + (has ? 'есть' : 'нет') + '</b></span>' +
      '<span>правил <b>' + G().ruleCount() + '</b></span>' +
      '<span class="' + (reg ? 'ok' : 'warn') + '">в Pi-hole <b>' + (reg ? 'зарегистрирован' : 'нет') + '</b></span>' +
      '<span>потолок <b>' + g.totalDown + '/' + g.totalUp + ' Мбит</b></span>' +
      '<span>на гостя <b>' + g.perDown + '/' + g.perUp + ' Мбит</b></span>' +
      (bad ? '<span class="bad">ошибок <b>' + bad + '</b></span>' : '') +
      (warn ? '<span class="warn">внимания <b>' + warn + '</b></span>' : '');
  }

  function barInner() {
    var g = S(), R = d.rootDown();
    var office = GC.P.qos.filter(function (t) { return t.k !== 'GUEST'; }).reduce(function (a, t) { return a + t.g; }, 0);
    var guests = G().has() ? Math.min(g.totalDown, Math.max(0, R - office)) : 0;
    var free = Math.max(0, R - office - guests);
    function seg(w, color, label, txt) {
      if (w <= 0) return '';
      return '<div class="gseg" style="width:' + (w / R * 100).toFixed(2) + '%;background:' + color + '" title="' + u.esc(label) + '">' +
        (w / R > 0.09 ? u.esc(txt) : '') + '</div>';
    }
    return seg(office, 'linear-gradient(135deg,var(--dom),var(--cyan))', 'Гарантии офиса', 'офис ' + office + 'M') +
      seg(guests, 'linear-gradient(135deg,var(--red),var(--amber))', 'Потолок гостей', 'гости ' + guests + 'M') +
      seg(free, 'repeating-linear-gradient(45deg,var(--surface2) 0 6px,var(--bg2) 6px 12px)', 'Свободный остаток', 'свободно ' + free.toFixed(0) + 'M');
  }
  function legendHtml() {
    var g = S();
    var office = GC.P.qos.filter(function (t) { return t.k !== 'GUEST'; }).reduce(function (a, t) { return a + t.g; }, 0);
    return '<span class="gl"><i style="background:linear-gradient(135deg,var(--dom),var(--cyan))"></i>гарантии офиса ' + office + ' Мбит</span>' +
      '<span class="gl"><i style="background:linear-gradient(135deg,var(--red),var(--amber))"></i>потолок гостей ' + (G().has() ? g.totalDown : 0) + ' Мбит</span>' +
      '<span class="gl"><i style="background:var(--surface2);border:1px solid var(--line2)"></i>остаток канала</span>' +
      '<span class="gl"><i style="background:var(--txt4)"></i>корень очереди ' + d.rootDown() + ' Мбит</span>';
  }

  function steps() {
    var g = S(), st = GC.P.settings, id = G().ident() || 'адрес записи';
    return [
      {
        n: 1, c: 'var(--cyan)', t: 'Запись Pi-hole Guests задаёт идентификатор',
        d: 'Это обычная строка в «Устройствах». Есть строка — политика работает, удалили — гостевой DNS и все связанные правила выключаются. Адрес правится прямо в списке.',
        cmd: ''
      },
      {
        n: 2, c: 'var(--cyan)', t: 'Гость получает Pi-hole как DNS',
        d: 'DHCP гостевой подсети выдаёт адрес Pi-hole, а не адрес роутера. Гость отправляет запрос шлюзу, роутер маршрутизирует его в офисную подсеть.',
        cmd: '/ip dhcp-server network set [find where address="' + st.guestNet + '"] dns-server=' + st.pihole
      },
      {
        n: 3, c: 'var(--amber)', t: 'Любой порт 53 заворачивается на Pi-hole',
        d: 'Даже если гость прописал себе 8.8.8.8 руками, dst-nat подменит цель. Уйти от фильтрации обычным способом уже нельзя.',
        cmd: '/ip firewall nat add chain=dstnat action=dst-nat src-address=' + st.guestNet + ' dst-address!=' + st.pihole + ' protocol=udp dst-port=53 to-addresses=' + st.pihole
      },
      {
        n: 4, c: 'var(--mag)', t: 'Источник подменяется на адрес записи',
        d: 'Без этого все гости пришли бы в Pi-hole с адреса роутера и смешались с цехом. src-nat делает их одним отдельным клиентом ' + id + '.',
        cmd: '/ip firewall nat add chain=srcnat action=src-nat src-address=' + st.guestNet + ' dst-address=' + st.pihole + ' protocol=udp dst-port=53 to-addresses=' + id
      },
      {
        n: 5, c: 'var(--red)', t: 'Группа, обходные пути и полоса',
        d: 'Адрес регистрируется в группе «' + g.group + '». DoT, DoH, QUIC и типовые VPN-порты запрещены. Потолок ' + g.totalDown + '/' + g.totalUp + ' Мбит делится по ' + g.perDown + '/' + g.perUp + ' Мбит на гостя.',
        cmd: ''
      }
    ];
  }

  function switches() {
    var g = S();
    return [
      ['blockDot', 'var(--red)', 'Запретить DoT', 'Порт 853 UDP и TCP. Шифрованный DNS в обход Pi-hole.', 2],
      ['blockDoh', 'var(--red)', 'Запретить DoH', 'Порт 443 к известным публичным резолверам по списку GUEST_DOH.', 2],
      ['blockQuic', 'var(--amber)', 'Запретить QUIC', 'UDP 443. Остаётся TCP TLS — им проще управлять и он честнее делит полосу.', 1],
      ['blockVpn', 'var(--mag)', 'Запретить типовые VPN', 'UDP 500/4500/1701/1194/51820 и TCP 1723/1194.', 2],
      ['udpStrict', 'var(--red)', 'Строгий UDP', 'Кроме DNS и NTP весь UDP запрещён. Гасит P2P и почти все VPN, но может сломать звонки.', 2],
      ['icmp', 'var(--cyan)', 'Ограничить ICMP', '20 пакетов за 5 секунд, остальное отбрасывается.', 2],
      ['iso', 'var(--violet)', 'Изоляция гостей', 'Гость не может обращаться к другому гостю.', 1]
    ].map(function (x) {
      return { k: x[0], c: x[1], t: x[2], d: x[3], n: x[4], on: !!g[x[0]] };
    });
  }

  function render() {
    if (!G()) return '<div class="card"><div class="card-b"><div class="vitem bad"><div class="vi">!</div><div class="vt">' +
      '<b>Модуль гостей не загружен</b><span class="dim">Проверьте файл js/guests.js и его подключение в index.html.</span></div></div></div></div>';
    var g = S(), st = GC.P.settings, ch = G().checks(), dv = G().dev(), has = !!dv;
    var reg = G().isRegistered();
    var groups = GC.ph ? GC.ph.S().groups.map(function (x) { return x.name; }) : [];
    if (groups.indexOf(g.group) < 0) groups.push(g.group);
    var files = G().files();
    var cur = files.find(function (f) { return f.n === _expFile; }) || files[0];
    _expFile = cur.n;
    var text = '';
    try { text = cur.g(); } catch (e) { text = '# Ошибка генерации: ' + (e && e.message || e); }

    var stepsHtml = steps().map(function (s) {
      return '<div class="gstep" style="--sc:' + s.c + '"><span class="n">' + s.n + '</span><div class="tx">' +
        '<b>' + u.esc(s.t) + '</b><p>' + u.esc(s.d) + '</p>' +
        (s.cmd ? '<code>' + u.esc(s.cmd) + '</code>' : '') + '</div></div>';
    }).join('');

    var swHtml = switches().map(function (x) {
      return '<div class="gsw ' + (x.on ? 'on' : '') + '" data-gsw="' + x.k + '" style="--gc:' + x.c + '">' +
        '<i></i><div class="tx"><b>' + u.esc(x.t) + '</b><p>' + u.esc(x.d) + '</p></div>' +
        '<span class="cnt">' + (x.on ? '+' + x.n : 'выкл') + '</span></div>';
    }).join('');

    var chHtml = ch.length ? '<div class="vlist">' + ch.map(function (x) {
      return '<div class="vitem ' + x.lv + '"><div class="vi">' + (x.lv === 'bad' ? '!' : x.lv === 'warn' ? '?' : 'i') + '</div>' +
        '<div class="vt"><b>' + u.esc(x.t) + '</b><span class="dim">' + u.esc(x.d) + '</span></div></div>';
    }).join('') + '</div>' : '<div class="vitem info"><div class="vi">✓</div><div class="vt"><b>Замечаний нет</b>' +
      '<span class="dim">Адрес свободен, группа заведена, гарантии влезают в канал.</span></div></div>';

    return '<div class="gdeck">' +
      '<div class="gr">' +
      '<button class="btn sm ' + (has ? 'd' : 'p') + '" id="gToggle">' +
      (has ? 'Удалить запись Pi-hole Guests' : '+ Добавить Pi-hole Guests') + '</button>' +
      '<div class="gsep"></div>' +
      '<input type="text" id="gIp" class="mono" style="width:calc(148px * var(--fs))" value="' + u.esc(G().ident()) + '"' +
      (has ? '' : ' disabled') + ' title="Адрес записи Pi-hole Guests">' +
      '<select id="gMode" title="Чем регистрировать гостей в Pi-hole">' +
      '<option value="ip" ' + (g.identMode === 'ip' ? 'selected' : '') + '>по IP · работает всегда</option>' +
      '<option value="mac" ' + (g.identMode === 'mac' ? 'selected' : '') + '>по MAC · только свой L2</option></select>' +
      '<select id="gGroup" title="Группа фильтрации Pi-hole">' +
      groups.map(function (n) { return '<option ' + (n === g.group ? 'selected' : '') + '>' + u.esc(n) + '</option>'; }).join('') + '</select>' +
      '<span class="sp"></span>' +
      '<button class="btn sm ' + (reg ? 'g' : 'p') + '" id="gReg"' + (has ? '' : ' disabled') + '>' +
      (reg ? 'Убрать из Pi-hole' : 'Зарегистрировать в Pi-hole') + '</button>' +
      '<button class="btn sm p" id="gBuild"' + (has ? '' : ' disabled') + '>Собрать правила</button>' +
      '</div>' +
      '<div class="gr sub">' +
      '<div class="gstat" id="gStats">' + statHtml() + '</div>' +
      '<span class="sp"></span>' +
      '<button class="btn sm g" id="gGoDevices">Открыть устройства</button>' +
      '<button class="btn sm g" id="gVerify">Команды проверки</button>' +
      '<button class="btn sm g" id="gTest">Проверка с гостя</button>' +
      '</div></div>' +

      (has ? '' : '<div class="gnatnote"><div class="vi">i</div><div style="flex:1">' +
        '<b>Гостевая политика выключена</b>' +
        '<p>В устройствах нет записи <b>Pi-hole Guests</b>. Добавьте её кнопкой выше или в строке поиска на вкладке «Устройства». ' +
        'Пока записи нет, гости получают DNS роутера и не выделены в отдельного клиента Pi-hole.</p></div></div>') +

      '<div class="card mb"><div class="card-h"><h3>Как гости попадают под фильтр</h3>' +
      '<span class="sub">запись в устройствах включает и выключает всю схему</span>' +
      '<span class="bdg ok" data-tip="g:nat"><i class="dot"></i>двойной NAT</span>' +
      '<span class="bdg" data-tip="g:order">порядок правил важен</span></div>' +
      '<div class="card-b"><div class="gflow">' + stepsHtml + '</div>' +
      '<div class="note mt">Гость со своим VPN разрешает DNS внутри туннеля — фильтрация его не увидит. ' +
      'Запрет типовых VPN-портов и строгого UDP закрывает большинство таких клиентов; VPN поверх TCP 443 остаётся.</div>' +
      '</div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Запись Pi-hole Guests</h3>' +
      '<span class="sub">служебный адрес в списке устройств</span>' +
      '<button class="btn sm g" id="gFree"' + (has ? '' : ' disabled') + ' title="Подобрать свободный адрес">Подобрать адрес</button></div>' +
      '<div class="card-b">' +
      '<div class="gident ' + (has ? '' : 'off') + ' mb"><div><div class="lb">адрес клиента в базе</div>' +
      '<div class="big" id="gIdentBig">' + u.esc(G().ident() || '—') + '</div></div>' +
      '<span class="sp"></span>' +
      '<span class="bdg ' + (has ? (reg ? 'ok' : 'warn') : 'bad') + '"><i class="dot"></i>' +
      (has ? (reg ? 'зарегистрирован' : 'не зарегистрирован') : 'записи нет') + '</span></div>' +
      '<div class="fgrid">' +
      '<div class="f"><label>Имя записи</label><input type="text" id="gName" value="' + u.esc(dv ? dv.name : G().NAME) + '"' + (has ? '' : ' disabled') + '>' +
      '<span class="hint">Имя видно в списке устройств и в комментариях конфига</span></div>' +
      '<div class="f"><label>Адрес</label><input type="text" id="gIp2" class="mono" value="' + u.esc(G().ident()) + '"' + (has ? '' : ' disabled') + '>' +
      '<span class="hint">Свободный адрес внутри ' + u.esc(st.officeNet) + ', вне пула DHCP</span></div>' +
      '<div class="f"><label>Группа фильтрации</label><input type="text" id="gGroup2" value="' + u.esc(g.group) + '">' +
      '<span class="hint">Содержание блокировок группы правится в Pi-hole</span></div>' +
      (g.identMode === 'mac' ? '<div class="f"><label>MAC для регистрации</label><input type="text" id="gMac" class="mono" maxlength="17" value="' + u.esc(g.identMac) + '">' +
        '<span class="hint">Для гостей надёжнее регистрация по IP</span></div>' : '') +
      '</div>' +
      '<div class="note mt">Адрес можно менять и прямо в «Устройствах» — генератор подхватит его сразу. ' +
      'Удаление записи выключает гостевой DNS, добавление включает обратно.</div>' +
      '</div></div>' +

      '<div class="card"><div class="card-h"><h3>Полоса гостей</h3>' +
      '<span class="sub">гарантии офиса не уменьшаются</span>' +
      '<span class="bdg" data-tip="g:band">PCQ на каждого</span></div>' +
      '<div class="card-b">' +
      '<div class="gbar" id="gBar">' + barInner() + '</div>' +
      '<div class="glegend" id="gLegend">' + legendHtml() + '</div>' +
      '<div class="hr"></div>' +
      '<div class="fgrid">' +
      '<div class="f"><label>Потолок вниз, Мбит</label><input type="number" id="gTd" min="1" max="100" value="' + g.totalDown + '"></div>' +
      '<div class="f"><label>Потолок вверх, Мбит</label><input type="number" id="gTu" min="1" max="100" value="' + g.totalUp + '"></div>' +
      '<div class="f"><label>На гостя вниз, Мбит</label><input type="number" id="gPd" min="1" max="50" value="' + g.perDown + '"></div>' +
      '<div class="f"><label>На гостя вверх, Мбит</label><input type="number" id="gPu" min="1" max="50" value="' + g.perUp + '"></div>' +
      '</div>' +
      '<div class="note mt">Ползунки потолка, лимита на гостя, гарантии и приоритета — в панели справа.</div>' +
      '</div></div>' +
      '</div>' +

      '<div class="card mb"><div class="card-h"><h3>Что запрещаем гостям</h3>' +
      '<span class="sub">каждый переключатель добавляет правила в цепочку GUEST_POL</span>' +
      '<span class="bdg" data-tip="g:vpn">остаточные пути</span>' +
      '<span class="bdg mut" id="gRuleCount">' + G().ruleCount() + ' правил</span></div>' +
      '<div class="card-b"><div class="ggrid">' + swHtml + '</div></div></div>' +

      '<div class="grid g2 mb">' +
      '<div class="card"><div class="card-h"><h3>Замечания</h3><span class="sub">' + ch.length + ' шт</span></div>' +
      '<div class="card-b">' + chHtml + '</div></div>' +
      '<div class="card"><div class="card-h"><h3>Проверка</h3>' +
      '<span class="sub">роутер и гостевое устройство</span></div>' +
      '<div class="card-b">' +
      '<div class="f mb"><label>На роутере</label><div class="codebox" style="max-height:190px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.hl(G().verifyCmd()) + '</pre></div>' +
      '<button class="btn sm g mt" id="gVerify2">Скопировать</button></div>' +
      '<div class="f"><label>С гостевого устройства</label><div class="codebox" style="max-height:150px;border:1px solid var(--line);border-radius:9px"><pre>' +
      u.esc(G().guestTestCmd()) + '</pre></div>' +
      '<button class="btn sm g mt" id="gTest2">Скопировать</button></div>' +
      '</div></div>' +
      '</div>' +

      '<div class="card"><div class="card-h"><h3>Правила</h3>' +
      '<span class="sub">' + u.esc(cur.t) + ' · рабочий блок входит в geo_main.rsc</span>' +
      '<button class="btn sm g" id="gCopy">Копировать</button>' +
      '<button class="btn sm p" id="gDl">Скачать</button></div>' +
      '<div class="codewrap" style="border:0;border-radius:0">' +
      '<div class="files">' + files.map(function (f) {
        return '<div class="file ' + (f.n === cur.n ? 'on' : '') + '" data-gfile="' + u.esc(f.n) + '">' +
          '<div style="min-width:0"><div class="fn">' + u.esc(f.n) + '</div>' +
          '<div class="fs11 mut">' + u.esc(f.t) + '</div></div>' +
          '<span class="fs">' + u.esc(f.n.split('.').pop()) + '</span></div>';
      }).join('') + '</div>' +
      '<div><div class="codebar"><b class="mono fs13">' + u.esc(cur.n) + '</b>' +
      '<span class="bdg mut">' + text.split('\n').length + ' строк</span></div>' +
      '<div class="codebox" style="max-height:460px"><pre id="gCode">' + u.hl(text) + '</pre></div></div>' +
      '</div></div>';
  }

  /* ---------- правая панель ---------- */
  function railHTML() {
    var g = S(), has = G().has();
    var groups = GC.ph ? GC.ph.S().groups.map(function (x) { return x.name; }) : [];
    if (groups.indexOf(g.group) < 0) groups.push(g.group);
    return '<div class="rcard"><h4>Запись гостей</h4>' +
      '<div class="row tight"><button class="btn sm ' + (has ? 'd' : 'p') + '" id="grToggle" style="flex:1">' +
      (has ? 'Удалить запись' : '+ Pi-hole Guests') + '</button></div>' +
      '<div class="ctl mt"><div class="ctl-l"><label>Чем регистрировать</label></div>' +
      '<select id="grMode"><option value="ip" ' + (g.identMode === 'ip' ? 'selected' : '') + '>по IP</option>' +
      '<option value="mac" ' + (g.identMode === 'mac' ? 'selected' : '') + '>по MAC</option></select></div>' +
      '<div class="ctl"><div class="ctl-l"><label>Группа Pi-hole</label></div>' +
      '<select id="grGroup">' + groups.map(function (n) { return '<option ' + (n === g.group ? 'selected' : '') + '>' + u.esc(n) + '</option>'; }).join('') + '</select></div>' +
      '<div class="row tight"><button class="btn sm g" id="grFree" style="flex:1"' + (has ? '' : ' disabled') + '>Подобрать адрес</button>' +
      '<button class="btn sm ' + (G().isRegistered() ? 'g' : 'p') + '" id="grReg" style="flex:1"' + (has ? '' : ' disabled') + '>' +
      (G().isRegistered() ? 'Убрать' : 'Зарегистрировать') + '</button></div>' +
      '<div class="note">Запись живёт в «Устройствах»: там её можно переименовать, перенумеровать или удалить.</div></div>' +
      '<div class="rcard"><h4>Полоса</h4>' +
      GC.ui.slider('grTd', 'Потолок вниз', g.totalDown, 1, 60, 1, ' Мбит') +
      GC.ui.slider('grTu', 'Потолок вверх', g.totalUp, 1, 40, 1, ' Мбит') +
      GC.ui.slider('grPd', 'На гостя вниз', g.perDown, 1, 30, 1, ' Мбит') +
      GC.ui.slider('grPu', 'На гостя вверх', g.perUp, 1, 20, 1, ' Мбит') +
      GC.ui.slider('grGuar', 'Гарантия гостям', g.guarantee, 0, 10, 1, ' Мбит') +
      GC.ui.slider('grPrio', 'Приоритет', g.prio, 1, 8, 1, '') +
      '<div class="note">Гарантии офиса не меняются: гости берут только остаток канала.</div></div>' +
      '<div class="rcard"><h4>Соединения</h4>' +
      GC.ui.slider('grConn', 'Соединений на гостя', g.connLimit, 0, 256, 8, '') +
      GC.ui.slider('grRate', 'Новых в секунду', g.newRate, 0, 100, 5, '') +
      '<div class="note">Ноль выключает ограничение. Темп считается по каждому гостю отдельно.</div></div>' +
      '<div class="rcard"><h4>Запреты</h4>' +
      GC.ui.toggle('gBlockDot', 'DoT · порт 853', g.blockDot) +
      GC.ui.toggle('gBlockDoh', 'DoH к публичным DNS', g.blockDoh) +
      GC.ui.toggle('gBlockQuic', 'QUIC · UDP 443', g.blockQuic) +
      GC.ui.toggle('gBlockVpn', 'Типовые VPN-порты', g.blockVpn) +
      GC.ui.toggle('gUdpStrict', 'Строгий UDP', g.udpStrict) +
      GC.ui.toggle('gIcmp', 'Лимит ICMP', g.icmp) +
      GC.ui.toggle('gIso', 'Изоляция гостей', g.iso) +
      '</div>' +
      '<div class="rcard"><h4>Действия</h4>' +
      '<div class="row tight"><button class="btn sm g" id="grReset" style="flex:1">Сброс</button>' +
      '<button class="btn sm g" id="grStrict" style="flex:1">Максимально жёстко</button></div>' +
      '<div class="row tight mt"><button class="btn sm p" id="grBuild" style="flex:1"' + (has ? '' : ' disabled') + '>Собрать правила</button></div>' +
      '<div class="note mt">Рабочий блок дописывается в geo_main.rsc. guests-off.rsc снимает его с роутера.</div></div>';
  }

  function bindRail() {
    var g = S();
    function range(id, key, unit) {
      var el = u.$('#' + id); if (!el) return;
      el.oninput = function () {
        g[key] = parseInt(el.value, 10);
        var lb = u.$('#' + id + 'V'); if (lb) lb.textContent = el.value + (unit || '');
        GC.store.mark(); soft();
      };
      el.onchange = function () { GC.ui.renderView(); };
    }
    range('grTd', 'totalDown', ' Мбит');
    range('grTu', 'totalUp', ' Мбит');
    range('grPd', 'perDown', ' Мбит');
    range('grPu', 'perUp', ' Мбит');
    range('grGuar', 'guarantee', ' Мбит');
    range('grPrio', 'prio', '');
    range('grConn', 'connLimit', '');
    range('grRate', 'newRate', '');

    var m = u.$('#grMode');
    if (m) m.onchange = function () { mutate(function () { g.identMode = m.value; }, 'Регистрация ' + (m.value === 'ip' ? 'по IP' : 'по MAC')); };
    var gr = u.$('#grGroup');
    if (gr) gr.onchange = function () { mutate(function () { g.group = gr.value; G().register(); }, 'Группа: ' + gr.value); };

    [['gBlockDot', 'blockDot'], ['gBlockDoh', 'blockDoh'], ['gBlockQuic', 'blockQuic'],
     ['gBlockVpn', 'blockVpn'], ['gUdpStrict', 'udpStrict'], ['gIcmp', 'icmp'], ['gIso', 'iso']].forEach(function (p) {
      var el = u.$('[data-sw="' + p[0] + '"]'); if (!el) return;
      el.onclick = function () { mutate(function () { g[p[1]] = !g[p[1]]; }, null); GC.store.tick(g[p[1]] ? 740 : 420); };
    });

    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('grToggle', toggleDevice);
    on('grFree', pickFree);
    on('grReg', toggleReg);
    on('grBuild', build);
    on('grReset', function () {
      mutate(function () {
        var keepId = g.deviceId, keepIp = g.identIp, keepMig = g.migrated;
        GC.P.guest = {};
        var n = S();
        n.deviceId = keepId; n.identIp = keepIp; n.migrated = keepMig;
        G().register();
      }, 'Гостевая политика сброшена к разумным значениям');
    });
    on('grStrict', function () {
      mutate(function () {
        g.blockDot = true; g.blockDoh = true; g.blockQuic = true;
        g.blockVpn = true; g.udpStrict = true; g.icmp = true; g.iso = true;
        g.totalDown = 4; g.totalUp = 2; g.perDown = 1; g.perUp = 1;
        g.guarantee = 1; g.prio = 8; g.connLimit = 48; g.newRate = 10;
      }, 'Максимально жёсткий профиль применён', 'warn');
    });
  }

  /* ---------- действия ---------- */
  function toggleDevice() {
    if (G().has()) {
      var ip = G().ident();
      mutate(function () { G().drop(); }, 'Запись Pi-hole Guests удалена · гостевой DNS выключен (' + ip + ')', 'warn');
      return;
    }
    var r = null;
    mutate(function () { r = G().add(); }, null);
    if (r && r.ok) {
      GC.ui.toast('Добавлена запись Pi-hole Guests · ' + r.ip + '. Гостевой DNS включён', 'ok');
      GC.store.tick(880);
    }
  }
  function pickFree() {
    var ip = G().freeIp();
    var r = G().setIp(ip);
    if (!r.ok) { GC.ui.toast(r.msg, 'bad'); return; }
    mutate(function () {}, 'Подобран свободный адрес: ' + ip);
  }
  function toggleReg() {
    if (G().isRegistered()) {
      mutate(function () { G().unregister(); }, 'Клиент убран из Pi-hole', 'warn');
      return;
    }
    var r = G().register();
    if (!r.ok) { GC.ui.toast(r.msg, 'bad'); return; }
    mutate(function () {}, r.msg + '. Соберите набор на вкладке Pi-hole');
    GC.store.tick(880);
  }
  function build() {
    if (!G().has()) { GC.ui.toast('Сначала добавьте запись Pi-hole Guests', 'warn'); return; }
    u.dlText('guests.rsc', G().block());
    _expFile = 'guests.rsc';
    GC.ui.renderView();
    GC.ui.toast('guests.rsc сохранён. Он же входит в geo_main.rsc', 'ok');
    GC.store.tick(940, .06);
  }
  function applyIp(v) {
    var r = G().setIp(v);
    if (!r.ok) { GC.ui.toast(r.msg, 'bad'); return false; }
    mutate(function () {}, 'Адрес записи Pi-hole Guests: ' + r.ip);
    return true;
  }

  function bind() {
    if (!G()) return;
    var g = S(), dv = G().dev();

    var tg = u.$('#gToggle'); if (tg) tg.onclick = toggleDevice;
    var gd = u.$('#gGoDevices');
    if (gd) gd.onclick = function () {
      GC.P.ui.tab = 'devices'; GC.store.mark(); GC.ui.render();
      var cur = G().dev();
      if (cur) setTimeout(function () { revealRow(cur.id); }, 80);
    };

    [u.$('#gIp'), u.$('#gIp2')].forEach(function (el) {
      if (!el) return;
      el.onchange = function () {
        var v = el.value.trim();
        if (!applyIp(v)) el.value = G().ident();
      };
    });
    var nm = u.$('#gName');
    if (nm && dv) nm.onchange = function () {
      var v = nm.value.trim();
      if (!v) { nm.value = dv.name; return; }
      mutate(function () { G().dev().name = v; }, 'Имя записи: ' + v);
    };
    var mode = u.$('#gMode');
    if (mode) mode.onchange = function () { mutate(function () { g.identMode = mode.value; }, 'Регистрация ' + (mode.value === 'ip' ? 'по IP' : 'по MAC')); };
    var grp = u.$('#gGroup');
    if (grp) grp.onchange = function () { mutate(function () { g.group = grp.value; G().register(); }, 'Группа: ' + grp.value); };
    var grp2 = u.$('#gGroup2');
    if (grp2) grp2.onchange = function () {
      var v = grp2.value.trim();
      if (!v) { grp2.value = g.group; return; }
      mutate(function () { g.group = v; G().register(); }, 'Группа: ' + v);
    };
    var mac = u.$('#gMac');
    if (mac) mac.onchange = function () {
      var v = mac.value.trim().toUpperCase();
      if (!u.isMac(v)) { GC.ui.toast('Нужен MAC вида AA:BB:CC:DD:EE:FF', 'bad'); mac.value = g.identMac; return; }
      mutate(function () { g.identMac = v; }, 'MAC: ' + v);
    };

    [['gTd', 'totalDown'], ['gTu', 'totalUp'], ['gPd', 'perDown'], ['gPu', 'perUp']].forEach(function (p) {
      var el = u.$('#' + p[0]); if (!el) return;
      el.onchange = function () {
        var v = parseInt(el.value, 10);
        if (!(v > 0)) { el.value = g[p[1]]; return; }
        mutate(function () { g[p[1]] = v; }, null);
      };
    });

    u.$$('[data-gsw]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-gsw');
        mutate(function () { g[k] = !g[k]; }, null);
        GC.store.tick(g[k] ? 740 : 420);
      };
    });

    function on(id, fn) { var e = u.$('#' + id); if (e) e.onclick = fn; }
    on('gFree', pickFree);
    on('gReg', toggleReg);
    on('gBuild', build);
    on('gVerify', function () { u.copy(G().verifyCmd()); });
    on('gVerify2', function () { u.copy(G().verifyCmd()); });
    on('gTest', function () { u.copy(G().guestTestCmd()); });
    on('gTest2', function () { u.copy(G().guestTestCmd()); });

    u.$$('[data-gfile]').forEach(function (f) {
      f.onclick = function () { _expFile = f.getAttribute('data-gfile'); GC.ui.renderView(); };
    });
    var files = G().files(), cur = files.find(function (f) { return f.n === _expFile; }) || files[0];
    var cp = u.$('#gCopy'), dl = u.$('#gDl');
    if (cp) cp.onclick = function () { try { u.copy(cur.g()); } catch (e) { GC.ui.toast('Ошибка генерации', 'bad'); } };
    if (dl) dl.onclick = function () {
      try { u.dlText(cur.n, cur.g()); GC.ui.toast(cur.n + ' сохранён', 'ok'); GC.store.tick(880); }
      catch (e) { GC.ui.toast('Ошибка генерации', 'bad'); }
    };
  }

  function refresh() { if (GC.P && GC.P.ui.tab === 'guests') soft(); }
  function leave() {}

  GC.views.guests = {
    render: render, bind: bind, refresh: refresh, leave: leave,
    railHTML: railHTML, bindRail: bindRail
  };
})();