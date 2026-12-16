(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  var TAB = {
    k: 'security', n: 'Защита', count: 'security',
    ic: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'
  };
  if (!GC.model.TABS.some(function (t) { return t.k === 'security'; })) {
    var at = GC.model.TABS.findIndex(function (t) { return t.k === 'export'; });
    GC.model.TABS.splice(at < 0 ? GC.model.TABS.length : at, 0, TAB);
  }

  var LAYERS = [
    {
      k: 'raw', acc: 'var(--red)', n: 'Дроп до conntrack',
      d: 'Забаненные и внесённые скриптом адреса отбрасываются в raw prerouting — соединение даже не создаётся. На RB951G это главная экономия процессора.',
      f: 'raw prerouting · 2 правила'
    },
    {
      k: 'bogons', acc: 'var(--amber)', n: 'Богоны с WAN',
      d: 'Источник из интернета не может быть приватным, петлевым или служебным. Такие пакеты — подделка или ошибка провайдера.',
      f: 'SEC_BOGONS · ' + GC.sec.BOGONS.length + ' подсетей'
    },
    {
      k: 'parasitic', acc: 'var(--amber)', n: 'Паразитный UDP',
      d: 'DNS, NetBIOS, SNMP, CLDAP, SSDP, memcached снаружи не нужны и используются для амплификации. Дропаются до conntrack.',
      f: 'порты ' + GC.sec.PARASITIC
    },
    {
      k: 'tcpFlags', acc: 'var(--mag)', n: 'Аномалии TCP-флагов',
      d: 'NULL и XMAS-сканы, комбинации FIN+SYN и SYN+RST. Легитимный стек таких пакетов не отправляет.',
      f: '4 правила'
    },
    {
      k: 'scan', acc: 'var(--mag)', n: 'Детектор скана портов',
      d: 'Родной матчер PSD считает взвешенные обращения к разным портам. Первый срыв — короткая метка, повтор в окне — бан.',
      f: 'SEC_SCAN → SEC_BANNED',
      params: ['psd', 'psdWindow', 'scanTimeout']
    },
    {
      k: 'noise', acc: 'var(--violet)', n: 'Стук в закрытые порты',
      d: 'Всё, что не разрешено, попадает в SEC_NOISE. Повторное обращение в окне — бан. Именно так отсекаются массовые обходы ботов.',
      f: 'SEC_NOISE → SEC_BANNED',
      params: ['noiseTimeout']
    },
    {
      k: 'ike', acc: 'var(--red)', n: 'Лимит IKE / L2TP',
      d: 'Ограничение пакетов на адрес для портов 500, 4500, 1701. Работает и на уже установленные соединения, поэтому ловит флуд, а не только новые.',
      f: 'SEC_IKE · dst-limit',
      params: ['ikeRate'], needs: 'l2tp'
    },
    {
      k: 'wgRate', acc: 'var(--cyan)', n: 'Лимит WireGuard',
      d: 'По умолчанию выключен: WG и так молчит без ключа. Включайте, если видите флуд handshake. Осторожно — клиенты за одним NAT делят адрес.',
      f: 'SEC_WG · dst-limit',
      params: ['wgRateLimit']
    },
    {
      k: 'fragments', acc: 'var(--txt3)', n: 'Дроп фрагментов',
      d: 'Обычно не нужен и может мешать крупным IKE-пакетам с сертификатами. Включайте только при явных фрагментных атаках.',
      f: 'fragment=yes'
    },
    {
      k: 'serviceAcl', acc: 'var(--lime)', n: 'Второй контур сервисов',
      d: 'WinBox и SSH сами ограничены адресами офиса, VPN и дома. Работает независимо от firewall — страховка от ошибки в правилах.',
      f: '/ip service address'
    },
    {
      k: 'harden', acc: 'var(--lime)', n: 'Выключить лишнее',
      d: 'bandwidth-server, proxy, socks, UPnP, cloud, SMB и неиспользуемые ALG. Меньше служб — меньше поверхность.',
      f: '12 команд'
    },
    {
      k: 'logEsc', acc: 'var(--blue)', n: 'Логировать только баны',
      d: 'Никакого log=yes на массовых правилах. В лог попадает только факт бана с префиксом SEC-BAN — читать становится реально.',
      f: 'log-prefix SEC-BAN'
    }
  ];

  function S() { return GC.sec.ensure(); }
  var markSoon = u.debounce(function () { GC.store.mark(); }, 350);

  function sl(id, label, val, min, max, step, unit) {
    return '<div class="secslide"><label for="' + id + '">' + label + '</label>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" value="' + val + '">' +
      '<b id="' + id + 'V">' + val + (unit || '') + '</b></div>';
  }
  function tg(k, label, on, extra) {
    return '<div class="sectog ' + (on ? 'on' : '') + ' ' + (extra || '') + '" data-sec="' + k + '"><i></i>' + label + '</div>';
  }
  function sel(id, opts, cur) {
    return '<select id="' + id + '">' + opts.map(function (o) {
      var v = typeof o === 'string' ? o : o.v, n = typeof o === 'string' ? o : o.n;
      return '<option value="' + u.esc(v) + '" ' + (String(cur) === String(v) ? 'selected' : '') + '>' + u.esc(n) + '</option>';
    }).join('') + '</select>';
  }

  function statHtml() {
    var s = S();
    var checks = GC.sec.checks();
    var bad = checks.filter(function (c) { return c.lv === 'bad'; }).length;
    var warn = checks.filter(function (c) { return c.lv === 'warn'; }).length;
    var wl = (GC.P.lists.WhiteList || []).length;
    return '<span>правил <b>' + GC.sec.ruleCount() + '</b></span>' +
      '<span class="' + (wl ? 'ok' : 'bad') + '">WhiteList <b>' + wl + '</b></span>' +
      '<span class="' + (s.l2tp ? 'warn' : 'ok') + '">L2TP <b>' + (s.l2tp ? 'вкл' : 'выкл') + '</b></span>' +
      '<span>бан <b>' + s.banTimeout + '</b></span>' +
      (bad ? '<span class="bad">ошибок <b>' + bad + '</b></span>' : '') +
      (warn ? '<span class="warn">внимания <b>' + warn + '</b></span>' : '') +
      (s.on ? '<span class="ok">защита <b>вкл</b></span>' : '<span class="bad">защита <b>выкл</b></span>');
  }

  function deckHtml() {
    var s = S();
    return '<div class="secdeck">' +
      '<div class="secr">' +
      tg('on', 'Защита включена', s.on, 'master') +
      '<div class="secstat" id="secStats">' + statHtml() + '</div>' +
      '<span class="sp"></span>' +
      '<button class="btn sm g" id="secWl">Белый список</button>' +
      '<button class="btn sm g" id="secDiag">Схема пути пакета</button>' +
      '<button class="btn sm g" id="secCopy">Копировать блок</button>' +
      '<button class="btn sm p" id="secDl">Скачать security.rsc</button>' +
      '</div>' +
      '<div class="secr sub">' +
      sl('secPsd', 'Порог скана', s.psd, 8, 40, 1, '') +
      sl('secIke', 'IKE пакетов/мин', s.ikeRate, 20, 300, 10, '') +
      sl('secLog', 'Буфер логов', s.logBuffer, 500, 5000, 100, '') +
      '<div class="secslide"><label>Срок бана</label>' +
      sel('secBan', ['1h', '4h', '8h', '24h', '7d'], s.banTimeout) + '</div>' +
      '<div class="secslide"><label>Окно скана</label>' +
      sel('secScanTo', ['30s', '1m', '2m', '5m', '10m'], s.scanTimeout) + '</div>' +
      '<div class="secslide"><label>Окно стука</label>' +
      sel('secNoiseTo', ['1m', '5m', '15m', '30m'], s.noiseTimeout) + '</div>' +
      '</div>' +
      '<div class="secr sub">' +
      tg('l2tp', 'Оставить L2TP/IPsec', s.l2tp) +
      tg('l2tpWhitelistOnly', 'L2TP только из WhiteList', s.l2tpWhitelistOnly) +
      tg('banScript', 'Разбор логов (script1)', s.banScript) +
      '<div class="secslide"><label>Интервал разбора</label>' +
      sel('secBanInt', ['10m', '15m', '20m', '30m'], s.banInterval) + '</div>' +
      '<span class="sp"></span>' +
      '<span class="note">WireGuard подбора не имеет. Если L2TP не нужен — выключите его, и записи о подборе исчезнут.</span>' +
      '</div></div>';
  }

  function surfaceHtml() {
    var rows = GC.sec.surface().map(function (r) {
      return '<tr><td class="p">' + u.esc(r.p) + '</td>' +
        '<td><b>' + u.esc(r.svc) + '</b></td>' +
        '<td><span class="bdg ' + (r.cls === 'ok' ? 'ok' : r.cls === 'warn' ? 'warn' : 'bad') + '">' + u.esc(r.st) + '</span></td>' +
        '<td class="risk">' + u.esc(r.risk) + '<div class="note mt">' + u.esc(r.note) + '</div></td></tr>';
    }).join('');
    return '<div class="card secsurf mb"><div class="card-h"><h3>Что видно снаружи</h3>' +
      '<span class="sub">реальная поверхность атаки при текущих настройках</span></div>' +
      '<div class="tw"><table><thead><tr><th>Порт</th><th>Служба</th><th>Состояние</th>' +
      '<th>Что это значит</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="scrollhint">Счётчики и забаненные адреса смотрятся на роутере — команды ниже.</div></div>';
  }

  function layerHtml(L) {
    var s = S();
    var on = !!s[L.k];
    var params = '';
    (L.params || []).forEach(function (p) {
      if (p === 'psd') params += sl('lp_psd', 'Порог PSD', s.psd, 8, 40, 1, '');
      else if (p === 'psdWindow') params += '<div class="secslide"><label>Окно PSD</label>' + sel('lp_psdWin', ['2s', '3s', '5s', '10s'], s.psdWindow) + '</div>';
      else if (p === 'scanTimeout') params += '<div class="secslide"><label>Метка скана</label>' + sel('lp_scanTo', ['30s', '1m', '2m', '5m'], s.scanTimeout) + '</div>';
      else if (p === 'noiseTimeout') params += '<div class="secslide"><label>Метка стука</label>' + sel('lp_noiseTo', ['1m', '5m', '15m', '30m'], s.noiseTimeout) + '</div>';
      else if (p === 'ikeRate') params += sl('lp_ike', 'Пакетов/мин', s.ikeRate, 20, 300, 10, '');
      else if (p === 'wgRateLimit') params += sl('lp_wg', 'Пакетов/мин', s.wgRateLimit, 20, 300, 10, '');
    });
    var disabled = L.needs === 'l2tp' && !s.l2tp;
    return '<div class="seclayer ' + (on && !disabled ? '' : 'off') + '" style="--acc:' + L.acc + '">' +
      '<div class="seclayer-h"><span class="num">' + (on && !disabled ? 'вкл' : 'выкл') + '</span>' +
      '<b>' + u.esc(L.n) + '</b><span class="sp"></span>' +
      tg(L.k, '', on && !disabled) + '</div>' +
      '<div class="seclayer-d">' + u.esc(L.d) + '</div>' +
      (params ? '<div class="seclayer-b">' + params + '</div>' : '') +
      '<div class="seclayer-f">' + u.esc(L.f) +
      (disabled ? ' · <b>L2TP выключен</b>' : '') + '</div></div>';
  }

  function whitelistHtml() {
    var rows = (GC.P.lists.WhiteList || []).map(function (e) {
      var ok = u.isIP(e.v) || u.isCIDR(e.v) || u.isRange(e.v);
      return '<div class="secwlrow ' + (ok ? '' : 'bad') + '" data-wl="' + e.id + '">' +
        '<input class="v ' + (ok ? '' : 'invalid') + '" data-wlf="v" value="' + u.esc(e.v) + '" spellcheck="false">' +
        '<input class="n" data-wlf="n" value="' + u.esc(e.n || '') + '" placeholder="чей адрес">' +
        '<button class="lsicon d" data-wldel="' + e.id + '" title="Удалить">×</button></div>';
    }).join('') || '<div class="lsempty">Пусто. Внесите внешний адрес дома и матери — иначе эскалация может закрыть и вам.</div>';

    return '<div class="card mb"><div class="card-h"><h3>Белый список</h3>' +
      '<span class="sub">никогда не банится и не проверяется</span>' +
      '<button class="btn sm g" id="secWlFull">Открыть в списках</button></div>' +
      '<div class="card-b">' +
      '<div class="row mb"><input id="secWlIp" placeholder="внешний IP или CIDR" style="flex:1;min-width:150px">' +
      '<input id="secWlNote" placeholder="дом / мать / подрядчик" style="flex:1;min-width:130px">' +
      '<button class="btn sm p" id="secWlAdd">Добавить</button></div>' +
      '<div class="secwl">' + rows + '</div>' +
      '<div class="note mt">Свой текущий внешний адрес видно на роутере: <span class="mono">/ip address print</span> на домашнем MikroTik ' +
      'или в <span class="mono">/interface wireguard peers print</span> по endpoint. Динамический адрес удобно держать через DDNS-имя в списке.</div>' +
      '</div></div>';
  }

  function checksHtml() {
    var cs = GC.sec.checks();
    if (!cs.length) {
      return '<div class="card mb"><div class="card-b"><div class="vitem info"><div class="vi">✓</div>' +
        '<div class="vt"><b>Замечаний по защите нет</b><span class="dim">Слои согласованы, белый список заполнен.</span></div></div></div></div>';
    }
    return '<div class="card mb"><div class="card-h"><h3>Замечания по защите</h3>' +
      '<span class="sub">' + cs.length + ' шт</span></div><div class="card-b"><div class="vlist">' +
      cs.map(function (c) {
        return '<div class="vitem ' + c.lv + '"><div class="vi">' + (c.lv === 'bad' ? '!' : c.lv === 'warn' ? '?' : 'i') + '</div>' +
          '<div class="vt"><b>' + u.esc(c.t) + '</b><span class="dim">' + u.esc(c.d) + '</span></div></div>';
      }).join('') + '</div></div></div>';
  }

  function codeHtml() {
    return '<div class="card mb"><div class="card-h"><h3>Блок для роутера</h3>' +
      '<span class="sub">добавляется в конец geo_main.rsc автоматически</span>' +
      '<button class="btn sm g" id="secCopy2">Копировать</button>' +
      '<button class="btn sm p" id="secDl2">Скачать</button></div>' +
      '<div class="card-b tight"><div class="codebox" style="max-height:460px"><pre id="secCode">' +
      u.hl(GC.sec.gen()) + '</pre></div></div></div>';
  }

  function verifyHtml() {
    var items = [
      ['Счётчики срабатываний', 'Видно, какой слой реально работает и сколько пакетов отбросил.',
        '/ip firewall filter print stats where comment~"[SEC]"\n/ip firewall raw print stats'],
      ['Кто в бане', 'Динамические записи с остатком времени. Здесь же видно ложные срабатывания.',
        '/ip firewall address-list print where list=SEC_BANNED\n/ip firewall address-list print where list=SEC_SCAN'],
      ['Снять бан вручную', 'Если забанило своего — удаляем запись и сразу вносим адрес в WhiteList.',
        '/ip firewall address-list remove [find where list=SEC_BANNED address=1.2.3.4]\n/ip firewall address-list add list=WhiteList address=1.2.3.4 comment="мой адрес"'],
      ['Только события банов', 'Массовый шум больше не логируется, в логе остаются единичные записи.',
        '/log print where message~"SEC-BAN"'],
      ['Живой взгляд на WAN', 'Смотрим, что вообще приходит на внешний порт. Ставить на 10–20 секунд, не дольше.',
        '/tool torch interface=ether1 port=any ip-protocol=udp'],
      ['Проверка второго контура', 'WinBox и SSH должны быть ограничены адресами офиса, VPN и дома.',
        '/ip service print detail where name~"winbox|ssh"']
    ];
    return '<div class="card mb"><div class="card-h"><h3>Проверка на роутере</h3>' +
      '<span class="sub">что смотреть после применения</span></div><div class="card-b"><div class="seccheck">' +
      items.map(function (it, i) {
        return '<div class="it"><b>' + u.esc(it[0]) + '</b><p>' + u.esc(it[1]) + '</p>' +
          '<code>' + u.esc(it[2]) + '</code>' +
          '<button class="btn sm g seccopy" data-vcopy="' + i + '">Скопировать</button></div>';
      }).join('') + '</div>' +
      '<div class="note mt">Применять блок на живую — через <span class="mono">/import</span> и WinBox по MAC. ' +
      'Перед включением эскалации заполните WhiteList, иначе есть риск закрыть себе доступ по VPN.</div>' +
      '</div></div>';
  }

  function render() {
    GC.sec.ensure();
    return '<div class="sect-h"><h2>Защита от внешних атак <em>' + GC.sec.ruleCount() + ' правил</em></h2>' +
      '<p>Три слоя: дешёвый дроп до conntrack, лестница эскалации для сканеров и лимиты на VPN-порты. ' +
      'WireGuard подбора пароля не имеет, L2TP/IPsec — имеет, поэтому именно он даёт записи в логах. ' +
      'Все настройки применяются сразу и попадают в основной конфиг.</p></div>' +
      deckHtml() + checksHtml() + surfaceHtml() +
      '<div class="secgrid mb">' + LAYERS.map(layerHtml).join('') + '</div>' +
      whitelistHtml() + codeHtml() + verifyHtml() +
      '<div class="card"><div class="card-h"><h3>Почему так, а не иначе</h3></div>' +
      '<div class="card-b"><div class="lshow">' +
      '<div class="it"><b>Raw вместо filter для бана</b><p>Забаненный адрес отбрасывается до создания записи conntrack. ' +
      'На одноядерном RB951G это разница между «роутер держит» и «роутер задыхается» при массовом обходе.</p></div>' +
      '<div class="it"><b>Лестница, а не мгновенный бан</b><p>Первое обращение — короткая метка, повтор в окне — бан. ' +
      'Одиночная опечатка клиента не закрывает доступ, а систематический обход закрывается.</p></div>' +
      '<div class="it"><b>Без tarpit</b><p>Tarpit удерживает соединения и тратит память и процессор. ' +
      'Для нашей задачи дешевле молча дропнуть и забыть.</p></div>' +
      '<div class="it"><b>Разбор логов — вторым эшелоном</b><p>Неудачные аутентификации L2TP и IPsec видны только в логах. ' +
      'Скрипт ловит их раз в 15 минут, а не каждую минуту: чтение логов на этом железе дорогое.</p></div>' +
      '</div></div></div>';
  }

  function bind() {
    var s = S();

    function rerender(keepScroll) {
      var y = window.scrollY;
      GC.ui.renderTabs();
      GC.ui.renderView();
      if (keepScroll !== false) window.scrollTo(0, y);
    }
    function mutate(fn, msg, kind) {
      GC.store.snap();
      fn();
      GC.store.mark();
      rerender();
      if (msg) GC.ui.toast(msg, kind || 'ok');
      GC.store.tick(kind === 'bad' ? 300 : 720);
    }

    u.$$('[data-sec]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-sec');
        mutate(function () { s[k] = !s[k]; },
          (k === 'on' ? 'Защита ' : '') + (s[k] ? 'включено' : 'выключено') + (k === 'on' ? '' : ': ' + k));
      };
    });

    function range(id, key, unit, parse) {
      var el = u.$('#' + id);
      if (!el) return;
      el.oninput = function () {
        s[key] = parse ? parse(el.value) : parseFloat(el.value);
        var lb = u.$('#' + id + 'V');
        if (lb) lb.textContent = el.value + (unit || '');
        markSoon();
        softRefresh();
      };
      el.onchange = function () { rerender(); };
    }
    range('secPsd', 'psd', '');
    range('lp_psd', 'psd', '');
    range('secIke', 'ikeRate', '');
    range('lp_ike', 'ikeRate', '');
    range('lp_wg', 'wgRateLimit', '');
    range('secLog', 'logBuffer', '');

    function select(id, key, msg) {
      var el = u.$('#' + id);
      if (!el) return;
      el.onchange = function () {
        mutate(function () { s[key] = el.value; }, msg + ': ' + el.value);
      };
    }
    select('secBan', 'banTimeout', 'Срок бана');
    select('secScanTo', 'scanTimeout', 'Метка скана');
    select('lp_scanTo', 'scanTimeout', 'Метка скана');
    select('secNoiseTo', 'noiseTimeout', 'Метка стука');
    select('lp_noiseTo', 'noiseTimeout', 'Метка стука');
    select('lp_psdWin', 'psdWindow', 'Окно PSD');
    select('secBanInt', 'banInterval', 'Интервал разбора');

    function copyBlock() { u.copy(GC.sec.gen()); }
    function dlBlock() {
      u.dlText('security.rsc', GC.sec.gen());
      GC.ui.toast('security.rsc сохранён', 'ok');
      GC.store.tick(880);
    }
    ['secCopy', 'secCopy2'].forEach(function (id) {
      var e = u.$('#' + id); if (e) e.onclick = copyBlock;
    });
    ['secDl', 'secDl2'].forEach(function (id) {
      var e = u.$('#' + id); if (e) e.onclick = dlBlock;
    });

    var diag = u.$('#secDiag');
    if (diag) diag.onclick = function () {
      GC.P.ui.diag = 'security';
      GC.P.ui.tab = 'diagrams';
      GC.P.ui.mmView.autoFit = true;
      GC.store.mark();
      GC.ui.render();
    };
    var wlTop = u.$('#secWl');
    if (wlTop) wlTop.onclick = function () {
      var box = u.$('.secwl');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
      var inp = u.$('#secWlIp');
      if (inp) inp.focus();
    };
    var wlFull = u.$('#secWlFull');
    if (wlFull) wlFull.onclick = function () {
      GC.P.ui.tab = 'lists';
      GC.store.mark();
      GC.ui.render();
      GC.ui.toast('Список WhiteList — редактируйте записи');
      setTimeout(function () {
        var el = u.$$('.lscard-h b').find(function (x) { return x.textContent === 'WhiteList'; });
        if (el) el.closest('.lscard').scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 90);
    };

    bindWhitelist(mutate, rerender);

    u.$$('[data-vcopy]').forEach(function (b) {
      b.onclick = function () {
        var codes = u.$$('.seccheck code');
        var idx = Number(b.getAttribute('data-vcopy'));
        if (codes[idx]) u.copy(codes[idx].textContent);
      };
    });
  }

  function bindWhitelist(mutate, rerender) {
    var add = u.$('#secWlAdd');
    function doAdd() {
      var ip = u.$('#secWlIp').value.trim();
      var note = u.$('#secWlNote').value.trim();
      if (!u.isIP(ip) && !u.isCIDR(ip) && !u.isRange(ip)) {
        GC.ui.toast('Нужен IP, CIDR или диапазон', 'bad');
        u.$('#secWlIp').focus();
        return;
      }
      if ((GC.P.lists.WhiteList || []).some(function (e) { return e.v === ip; })) {
        GC.ui.toast('Такой адрес уже в списке', 'warn');
        return;
      }
      mutate(function () {
        GC.P.lists.WhiteList.push({ id: u.uid(), v: ip, n: note });
      }, 'В WhiteList добавлено: ' + ip);
    }
    if (add) add.onclick = doAdd;
    ['secWlIp', 'secWlNote'].forEach(function (id) {
      var el = u.$('#' + id);
      if (el) el.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); doAdd(); } };
    });

    u.$$('[data-wl]').forEach(function (row) {
      var id = row.getAttribute('data-wl');
      u.$$('input', row).forEach(function (inp) {
        var f = inp.getAttribute('data-wlf');
        inp.onchange = function () {
          var e = (GC.P.lists.WhiteList || []).find(function (x) { return x.id === id; });
          if (!e) return;
          var val = inp.value.trim();
          if (f === 'v') {
            if (!u.isIP(val) && !u.isCIDR(val) && !u.isRange(val)) {
              GC.ui.toast('Нужен IP, CIDR или диапазон', 'bad');
              inp.value = e.v;
              return;
            }
            if (GC.P.lists.WhiteList.some(function (x) { return x.id !== id && x.v === val; })) {
              GC.ui.toast('Такой адрес уже есть', 'warn');
              inp.value = e.v;
              return;
            }
          }
          GC.store.snap();
          e[f] = val;
          GC.store.mark();
          row.classList.add('flash');
          setTimeout(function () { row.classList.remove('flash'); }, 920);
          softRefresh();
          GC.store.tick(680);
        };
        inp.onkeydown = function (ev) {
          if (ev.key === 'Escape') {
            var e = (GC.P.lists.WhiteList || []).find(function (x) { return x.id === id; });
            if (e) inp.value = f === 'v' ? e.v : (e.n || '');
            inp.blur();
          }
        };
      });
    });
    u.$$('[data-wldel]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-wldel');
        var cp = u.clone((GC.P.lists.WhiteList || []).find(function (x) { return x.id === id; }));
        if (!cp) return;
        mutate(function () {
          GC.P.lists.WhiteList = GC.P.lists.WhiteList.filter(function (x) { return x.id !== id; });
        }, 'Удалено из WhiteList', 'warn');
        GC.ui.toast('Удалён ' + cp.v, 'warn', {
          label: 'Вернуть',
          fn: function () {
            mutate(function () { GC.P.lists.WhiteList.push(cp); }, 'Восстановлено');
          }
        });
      };
    });
  }

  function softRefresh() {
    var st = u.$('#secStats');
    if (st) st.innerHTML = statHtml();
    var code = u.$('#secCode');
    if (code) code.innerHTML = u.hl(GC.sec.gen());
  }

  function refresh() { softRefresh(); }

  GC.views.security = { render: render, bind: bind, refresh: refresh };
})();