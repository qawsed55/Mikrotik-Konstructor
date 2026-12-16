/* =====================================================================
   Каталог экспорта: файлы разложены по назначению и пронумерованы
   в порядке применения. В каждый файл вшивается шапка-инструкция.
   Отдельно собирается пошаговый план с проверками и страховкой.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  var GROUPS = [
    { k: 'prep', n: 'Подготовка и страховка', c: 'var(--amber)', target: 'Главный роутер', method: '/import',
      d: 'Снять facts и поставить откат до любых изменений. Делается первым и занимает минуту.' },
    { k: 'router', n: 'Главный роутер', c: 'var(--cyan)', target: 'Главный роутер', method: '/import',
      d: 'Один импорт поднимает устройство целиком: база, WAN, адресация, DHCP, firewall, шейпер, CAPsMAN, VPN, гости.' },
    { k: 'caps', n: 'Точки доступа', c: 'var(--lime)', target: 'Каждая точка отдельно', method: '/import',
      d: 'По файлу на каждую точку. Применять на самой точке, подключаясь WinBox по MAC.' },
    { k: 'remote', n: 'Удалённые роутеры', c: 'var(--blue)', target: 'Дом и сеть матери', method: '/import',
      d: 'Сайт-ту-сайт. После импорта вписать белый адрес офиса вместо заглушки.' },
    { k: 'pihole', n: 'Pi-hole на NAS', c: 'var(--mag)', target: 'NAS с контейнером', method: 'sh под root',
      d: 'Группы фильтрации и клиенты. Основной файл сам раскладывает остальные и применяет их.' },
    { k: 'vpn', n: 'VPN-клиенты', c: 'var(--violet)', target: 'Устройства сотрудников', method: 'Импорт в клиент',
      d: 'Готовые конфиги WireGuard и реквизиты L2TP. Содержат приватные ключи — передавать лично.' },
    { k: 'extra', n: 'Роутер · по ситуации', c: 'var(--amber)', target: 'Главный роутер', method: '/import',
      d: 'Точечные обновления и снятия политик. Нужны не всегда — смотрите пометки.' },
    { k: 'parts', n: 'Роутер · фрагменты', c: 'var(--txt3)', target: 'Главный роутер', method: '/import',
      d: 'Те же блоки по отдельности. Всё это уже входит в основной файл, отдельно применять не требуется.' },
    { k: 'verify', n: 'Проверка и откат', c: 'var(--lime)', target: 'Роутер и рабочие места', method: 'Консоль',
      d: 'Команды проверки по разделам и аварийный возврат к сохранённому состоянию.' },
    { k: 'docs', n: 'Таблицы и описание', c: 'var(--warm)', target: 'Документация', method: 'Открыть локально',
      d: 'Инвентарь для Excel, руководство, схемы и переносимая копия проекта.' }
  ];

  function S() {
    if (!GC.P.ui.exp || typeof GC.P.ui.exp !== 'object') GC.P.ui.exp = {};
    var s = GC.P.ui.exp;
    var def = {
      mode: 'sets', q: '', target: '', numbered: true, headers: true, descs: true,
      onlyNeeded: true, hideDone: false, density: 1, sort: 'order', collapsed: {}, done: {}
    };
    Object.keys(def).forEach(function (k) { if (s[k] == null) s[k] = def[k]; });
    if (!s.collapsed || typeof s.collapsed !== 'object') s.collapsed = {};
    if (!s.done || typeof s.done !== 'object') s.done = {};
    return s;
  }

  function cq(s) { return '"' + String(s == null ? '' : s).replace(/["\\]/g, "'") + '"'; }
  function stamp() { return new Date().toLocaleString('ru-RU'); }

  /* ---------- собственные файлы каталога ---------- */
  function preflight() {
    var st = GC.P.settings;
    return [
      '# Что сейчас на устройстве. Выполнить до импорта, вывод сохранить.',
      '/system resource print',
      '/system routerboard print',
      '/system identity print',
      '/interface ethernet print detail',
      '/interface print',
      '/ip address print detail',
      '/ip route print detail',
      '/ip dhcp-server print detail',
      '/ip dhcp-server network print detail',
      '/ip pool print detail',
      '/ip dns print',
      '/interface list member print',
      '/interface bridge port print',
      '/caps-man provisioning print detail',
      '/caps-man remote-cap print',
      '/interface wireguard peers print detail',
      '/ip firewall nat print terse where chain=dstnat',
      '/queue tree print',
      '/system scheduler print terse',
      '/file print',
      '',
      '# Целевая адресация из проекта, для сверки',
      '# офис ' + st.officeNet + ' шлюз ' + st.officeGw,
      '# цех ' + st.cncNet + ' VLAN ' + st.cncVlan,
      '# гости ' + st.guestNet,
      '# Pi-hole ' + st.pihole
    ].join('\n');
  }
  function safetyArm() {
    return [
      '# Страховка: через 20 минут роутер сам вернётся к сохранённому состоянию.',
      '# Снять задачу после успешной проверки — файл safety-off.rsc.',
      '/system backup save name=pre-geoconf password=""',
      '/export file=pre-geoconf',
      '/system scheduler add name=ROLLBACK start-time=startup interval=20m on-event="/system backup load name=pre-geoconf"',
      '',
      '# Скачать оба файла на ноутбук: Files → pre-geoconf.backup и pre-geoconf.rsc'
    ].join('\n');
  }
  function safetyOff() {
    return [
      '# Проверка прошла — снимаем автоматический откат.',
      '/system scheduler remove [find name=ROLLBACK]',
      '/system scheduler print terse'
    ].join('\n');
  }
  function restore() {
    return [
      '# Аварийный возврат. Роутер перезагрузится и вернётся к состоянию до импорта.',
      '# Подключаться WinBox по MAC: адресация LAN вернётся прежней.',
      '/system scheduler remove [find name=ROLLBACK]',
      '/system backup load name=pre-geoconf'
    ].join('\n');
  }

  function capConfig(c) {
    var st = GC.P.settings;
    var all = ['ether1', 'ether2', 'ether3', 'ether4'];
    var cnc = c.cncPort || '';
    var office = all.filter(function (p) { return p !== cnc; });
    var L = [];
    L.push(':local OfficeSSID ' + cq(st.officeSsid));
    L.push(':local OfficePass ' + cq(st.officePass));
    L.push(':local MgmtIP ' + cq(c.ip + '/24'));
    L.push(':local GW ' + cq(st.officeGw));
    L.push(':local DNSsrv ' + cq(st.pihole));
    L.push(':local CapsMan ' + cq(st.officeGw));
    L.push(':local Chan ' + (2407 + c.ch * 5));
    L.push('');
    L.push('# доступ по MAC до того, как адресация поменяется');
    L.push('/tool mac-server set allowed-interface-list=all');
    L.push('/tool mac-server mac-winbox set allowed-interface-list=all');
    L.push('/system identity set name=' + cq(c.identity));
    L.push('');
    L.push('# снятие прежней конфигурации точки');
    L.push('/interface wireless cap set enabled=no');
    L.push(':do { /interface wifi cap set enabled=no } on-error={}');
    L.push('/ip firewall filter remove [find]');
    L.push('/ip firewall nat remove [find]');
    L.push('/ip firewall mangle remove [find]');
    L.push('/ip address remove [find]');
    L.push('/ip dhcp-client remove [find]');
    L.push(':do { /ip dhcp-server remove [find] } on-error={}');
    L.push(':do { /ip pool remove [find] } on-error={}');
    L.push(':do { /interface vlan remove [find] } on-error={}');
    L.push('/interface bridge port remove [find]');
    L.push('/interface bridge remove [find]');
    L.push(':do { /interface wireless security-profiles remove [find where name!="default"] } on-error={}');
    L.push('');
    L.push('# офисная сеть: ' + office.join(', '));
    L.push('/interface bridge add name=bridge arp=enabled comment="[LAN] офисная сеть точки"');
    L.push(':foreach p in={' + office.map(function (p) { return '"' + p + '"'; }).join(';') + '} do={ /interface bridge port add bridge=bridge interface=$p }');
    if (cnc) {
      L.push('');
      L.push('# сегмент станков: порт ' + cnc + ' изолирован от офиса');
      L.push('/interface vlan add name=vlan' + st.cncVlan + ' interface=bridge vlan-id=' + st.cncVlan + ' comment="[CNC] транспорт тегом до роутера"');
      L.push('/interface bridge add name=br_cnc arp=enabled comment="[CNC] изолированный сегмент станков"');
      L.push('/interface bridge port add bridge=br_cnc interface=' + cnc);
      L.push('/interface bridge port add bridge=br_cnc interface=vlan' + st.cncVlan);
      L.push('# порт станков НЕ включать в офисный bridge');
    }
    L.push('');
    L.push('/ip address add address=$MgmtIP interface=bridge comment="[LAN] управление точкой"');
    L.push('/ip route add dst-address=0.0.0.0/0 gateway=$GW');
    L.push('/ip dns set servers=$DNSsrv allow-remote-requests=no');
    L.push('');
    L.push('# локальный профиль: работает, даже если контроллер недоступен');
    L.push('/interface wireless security-profiles add name=fbOffice mode=dynamic-keys authentication-types=wpa2-psk unicast-ciphers=aes-ccm group-ciphers=aes-ccm wpa2-pre-shared-key=$OfficePass management-protection=allowed');
    L.push('/interface wireless set [find default-name=wlan1] mode=ap-bridge ssid=$OfficeSSID band=2ghz-g/n frequency=$Chan channel-width=20mhz security-profile=fbOffice disabled=no wps-mode=disabled station-roaming=enabled country=russia4 installation=indoor');
    L.push('/interface wireless cap set enabled=yes interfaces=wlan1 bridge=bridge discovery-interfaces=bridge caps-man-addresses=$CapsMan');
    L.push('');
    ['telnet', 'ftp', 'www', 'api', 'api-ssl'].forEach(function (s) { L.push('/ip service set ' + s + ' disabled=yes'); });
    L.push('/ip neighbor discovery-settings set discover-interface-list=all');
    return L.join('\n');
  }

  /* ---------- сборка каталога ---------- */
  var _cache = null;

  function sourceMap() {
    var m = {};
    function take(list) {
      (list || []).forEach(function (f) {
        if (!f || !f.n) return;
        var fn = typeof f.gen === 'function' ? f.gen : typeof f.g === 'function' ? f.g : null;
        if (!fn) return;
        m[f.n] = { base: f.n, title: f.t || '', fn: fn };
      });
    }
    try { take(GC.gen.files()); } catch (e) { console.error('exp: gen.files', e); }
    try { if (GC.ph) take(GC.ph.files()); } catch (e) { console.error('exp: ph.files', e); }
    return m;
  }

  function meta(base, group, opts) {
    opts = opts || {};
    return {
      base: base, group: group,
      title: opts.title || '', desc: opts.desc || '',
      need: opts.need !== false, required: !!opts.required, included: !!opts.included,
      pre: opts.pre || '', verify: opts.verify || '', how: opts.how || ''
    };
  }

  function build() {
    var s = S(), st = GC.P.settings, src = sourceMap(), used = {};
    var plan = [];

    function add(group, base, opts) {
      var rec = src[base];
      if (!rec) return null;
      used[base] = 1;
      var m = meta(base, group, opts);
      m.title = m.title || rec.title;
      m.fn = rec.fn;
      plan.push(m);
      return m;
    }
    function own(group, base, title, fn, opts) {
      opts = opts || {};
      var m = meta(base, group, opts);
      m.title = title; m.fn = fn;
      used[base] = 1;
      plan.push(m);
      return m;
    }

    /* 1. подготовка */
    own('prep', 'preflight.rsc', 'Что сейчас на устройстве', preflight, {
      desc: 'Снимок текущего состояния: адреса, маршруты, DHCP, радио, туннели, пробросы.',
      pre: 'Первым делом, до любых изменений',
      how: 'WinBox → New Terminal, вставить целиком, вывод сохранить в файл',
      verify: 'Вывод сохранён и просмотрен'
    });
    own('prep', 'safety-arm.rsc', 'Бэкап и страховка откатa', safetyArm, {
      desc: 'Сохраняет backup и export, ставит планировщик возврата на 20 минут.',
      required: true, pre: 'После preflight, до основного импорта',
      how: '/import file=safety-arm.rsc, затем скачать оба файла из Files на ноутбук',
      verify: '/system scheduler print — задача ROLLBACK на месте'
    });

    /* 2. главный роутер */
    add('router', 'geo_main.rsc', {
      desc: 'Полная конфигурация главного роутера одним файлом.', required: true,
      pre: 'Бэкап снят, WinBox подключён по MAC',
      how: 'Files → загрузить файл → /import file=geo_main.rsc',
      verify: 'wan-verify.rsc, затем офис, DHCP, печать, Wi-Fi'
    });

    /* 3. точки доступа — по файлу на каждую */
    GC.P.caps.forEach(function (c, i) {
      var nm = 'cap_' + String(c.identity || ('cap' + (i + 1))).replace(/[^\w\-]/g, '_') + '.rsc';
      own('caps', nm, 'Точка ' + c.identity, function () { return capConfig(c); }, {
        desc: c.role + ' · ' + c.ip + ' · канал ' + c.ch + (c.cncPort ? ' · порт станков ' + c.cncPort : ''),
        pre: 'Главный роутер уже настроен, контроллер CAPsMAN доступен',
        how: 'WinBox по MAC на самой точке → Files → /import',
        verify: 'На контроллере: /caps-man remote-cap print — точка в списке'
      });
    });

    /* 4. удалённые роутеры */
    var hasHome = GC.P.vpn.some(function (v) { return /дом/i.test(v.name); });
    var hasMom = GC.P.vpn.some(function (v) { return /мат/i.test(v.name); });
    add('remote', 'geo_home.rsc', {
      desc: 'Домашний MikroTik: туннель к офису, видит офис и сеть матери.', need: hasHome,
      pre: 'Офис поднят, белый адрес известен',
      how: '/import на домашнем роутере, затем вписать OfficeEndpoint',
      verify: '/interface wireguard peers print — есть last-handshake'
    });
    add('remote', 'geo_mother.rsc', {
      desc: 'MikroTik у матери: туннель к офису, доступ только в домашнюю сеть.', need: hasMom,
      pre: 'Офис поднят, белый адрес известен',
      how: '/import на удалённом роутере, затем вписать OfficeEndpoint',
      verify: '/interface wireguard peers print — есть last-handshake'
    });

    /* 5. Pi-hole */
    var ph = GC.ph ? GC.ph.S() : null;
    add('pihole', 'pihole-policy.sh', {
      desc: 'Основной набор: раскладывает скрипты и файлы политики, применяет их в контейнере.',
      required: !!ph, pre: 'Контейнер запущен, папка политики проброшена',
      how: 'Положить на NAS → sh pihole-policy.sh под root',
      verify: 'Вывод в конце скрипта вставить в конструктор: Pi-hole → Прочитать'
    });
    add('pihole', 'apply.sh', { desc: 'Применение политики внутри контейнера.', included: true,
      how: 'docker exec ' + (ph ? ph.container : 'pihole6') + ' sh /policy/apply.sh',
      pre: 'Файлы политики уже разложены', verify: 'Состав базы в выводе скрипта' });
    add('pihole', 'read.sh', { desc: 'Чтение групп и клиентов для обратной сверки.',
      how: 'docker exec ' + (ph ? ph.container : 'pihole6') + ' sh /policy/read.sh',
      pre: 'Не требуется', verify: 'План изменений в конструкторе обнулился' });
    add('pihole', 'pihole-standalone.sh', { desc: 'Автономное применение на самом хосте Pi-hole, без папки политики.',
      need: false, how: 'sh pihole-standalone.sh на хосте Pi-hole', pre: 'Доступ к gravity.db', verify: 'pihole -g отработал' });
    ['groups.txt', 'clients.txt', 'adlists.txt', 'allow-exact.txt', 'deny-exact.txt', 'allow-regex.txt', 'deny-regex.txt'].forEach(function (n) {
      add('pihole', n, { desc: 'Файл политики. Основной скрипт кладёт его сам.', included: true,
        how: 'Кладётся в папку политики набором pihole-policy.sh', pre: '—', verify: 'Состав базы после применения' });
    });
    add('pihole', 'pihole-proxy.php', { desc: 'Прокси для живого API. Нужен только при работе через браузер.', need: false,
      how: 'Положить на Web Station, прописать URL и токен во вкладке Pi-hole',
      pre: 'PHP с cURL, доступность Pi-hole с NAS', verify: 'Кнопка Авторизовать отрабатывает' });

    /* 6. VPN-клиенты */
    Object.keys(src).forEach(function (n) {
      if (!/^(client_|l2tp_)/.test(n)) return;
      add('vpn', n, { desc: src[n].title || 'Клиентский конфиг.',
        pre: 'Офис поднят, публичный ключ офиса вписан',
        how: /\.conf$/.test(n) ? 'Импорт в приложение WireGuard' : 'Реквизиты для встроенного VPN Windows',
        verify: 'Туннель поднялся, офисные адреса открываются' });
    });

    /* 7. роутер по ситуации */
    add('extra', 'lists.rsc', { desc: 'Только списки адресов. Обновляет политику, не трогая правила.',
      pre: 'Основной конфиг уже применён', how: '/import file=lists.rsc',
      verify: '/ip firewall address-list print where list=ИМЯ' });
    add('extra', 'migration.rsc', { desc: 'Мост старой подсети: печать работает, пока порты на ПК не обновлены.',
      need: !!GC.P.migration.on, pre: 'Основной конфиг применён',
      how: '/import file=migration.rsc', verify: 'Печать со старых портов идёт' });
    add('extra', 'router-dns.rsc', { desc: 'Заворачивает DNS офиса на Pi-hole и запрещает DoT в обход.',
      need: !!ph, pre: 'Pi-hole работает и отвечает',
      how: '/import file=router-dns.rsc', verify: 'nslookup ya.ru 8.8.8.8 с офисного ПК отвечает через Pi-hole' });
    add('extra', 'guests-off.rsc', { desc: 'Снимает гостевой блок с роутера, если запись Pi-hole Guests удалена.',
      need: false, pre: 'Гостевая политика больше не нужна',
      how: '/import file=guests-off.rsc', verify: '/ip firewall filter print where comment~"GUEST" пусто' });

    /* 8. фрагменты */
    ['wan-bootstrap.rsc', 'wan-uplink.rsc', 'wan.rsc', 'guests.rsc'].forEach(function (n) {
      add('parts', n, { desc: src[n] ? src[n].title : '', included: true,
        pre: 'Обычно не нужен: входит в geo_main.rsc',
        how: '/import отдельно, если правите только этот блок', verify: 'Профильный файл проверки' });
    });

    /* 9. проверка и откат */
    add('verify', 'wan-verify.rsc', { desc: 'Проверка WAN: порт, адресация, сессия, маршруты, метки.',
      pre: 'Основной конфиг применён', how: 'New Terminal, вставить целиком', verify: 'Пинги проходят, счётчики растут' });
    add('verify', 'guest-verify.rsc', { desc: 'Проверка гостевого DNS и полосы.', need: !!(GC.guest && GC.guest.has()),
      pre: 'Гостевая политика включена', how: 'New Terminal, вставить целиком', verify: 'Счётчики GUEST растут, DNS идёт через Pi-hole' });
    add('verify', 'wan-mac.rsc', { desc: 'Команды работы с MAC физического WAN-порта.', need: false,
      pre: 'Известен MAC, к которому привязан оператор', how: 'New Terminal по необходимости', verify: '/interface ethernet print detail' });
    add('verify', 'guest-test.txt', { desc: 'Проверка с гостевого устройства.', need: !!(GC.guest && GC.guest.has()),
      pre: 'Гость подключён к гостевому SSID', how: 'Командная строка на гостевом устройстве', verify: 'DoT не отвечает, DNS фильтруется' });
    own('verify', 'safety-off.rsc', 'Снять автоматический откат', safetyOff, {
      desc: 'Убирает планировщик возврата после успешной проверки.', required: true,
      pre: 'Все проверки пройдены', how: '/import file=safety-off.rsc', verify: '/system scheduler print — задачи ROLLBACK нет'
    });
    own('verify', 'restore.rsc', 'Аварийный возврат к бэкапу', restore, {
      desc: 'Возвращает роутер в состояние до импорта. Перезагрузка.', need: false,
      pre: 'Что-то пошло не так', how: '/import file=restore.rsc, подключаться по MAC', verify: 'Прежняя адресация вернулась'
    });
    add('verify', 'wan-bootstrap.txt', { desc: 'Краткий порядок заведения роутера с нуля.', need: false,
      how: 'Открыть в блокноте', pre: '—', verify: '—' });

    /* 10. таблицы и описание */
    ['devices.csv', 'wifi.csv', 'lists.csv', 'vpn.csv', 'pihole-assignments.csv'].forEach(function (n) {
      add('docs', n, { desc: src[n] ? src[n].title : 'Таблица', how: 'Открыть в Excel', pre: '—', verify: '—' });
    });
    own('docs', 'PLAN.md', 'План применения', function () { return planMD(); }, {
      desc: 'Нумерованный порядок работ со всеми файлами, проверками и командами.',
      how: 'Открыть в любом Markdown-просмотрщике или блокноте', pre: '—', verify: '—'
    });
    add('docs', 'README.md', { desc: 'Руководство по сети и по работе с конструктором.',
      how: 'Открыть локально, приложить к проекту', pre: '—', verify: '—' });
    add('docs', 'topology.md', { desc: 'Все схемы в формате Mermaid.', how: 'Вставить в Mermaid-редактор', pre: '—', verify: '—' });
    add('docs', 'project.json', { desc: 'Переносимая копия проекта для доработки.', required: true,
      how: 'Кнопка «Проект» → Открыть файл', pre: '—', verify: 'Проект открылся без замечаний' });
    add('docs', 'pihole-state.json', { desc: 'Состояние вкладки Pi-hole.', need: false, how: 'Открыть локально', pre: '—', verify: '—' });

    /* всё, что не попало явно — не теряем */
    Object.keys(src).forEach(function (n) {
      if (used[n]) return;
      add('docs', n, { desc: src[n].title || 'Файл проекта', need: false, how: 'Открыть локально', pre: '—', verify: '—' });
    });

    /* нумерация и тексты */
    var seq = 0, byGroup = {};
    GROUPS.forEach(function (g) { byGroup[g.k] = []; });
    plan.forEach(function (m) {
      seq++;
      m.order = seq;
      m.num = (seq < 10 ? '0' : '') + seq;
      m.name = s.numbered ? m.num + '_' + m.base : m.base;
      m.ext = (m.base.split('.').pop() || '').toLowerCase();
      var raw = '';
      try { raw = m.fn(); } catch (e) { raw = '# Ошибка генерации: ' + (e && e.message || e); }
      m.raw = raw;
      m.text = s.headers ? decorate(m, raw) : raw;
      m.lines = m.text.split('\n').length;
      m.bytes = m.text.length;
      byGroup[m.group].push(m);
    });

    var groups = GROUPS.map(function (g) {
      var items = byGroup[g.k] || [];
      return Object.assign({}, g, { items: items });
    }).filter(function (g) { return g.items.length; });

    _cache = { groups: groups, all: plan, steps: steps(plan), at: Date.now() };
    return _cache;
  }

  function decorate(m, raw) {
    var g = GROUPS.find(function (x) { return x.k === m.group; }) || {};
    var head = [
      '============================================================',
      'GeoConf · ' + g.n + ' · файл ' + m.num,
      'Имя: ' + m.name,
      'Что это: ' + (m.desc || m.title),
      'Где применять: ' + (g.target || '—'),
      'Как применять: ' + (m.how || g.method || '—'),
      'Перед этим: ' + (m.pre || '—'),
      'Проверка: ' + (m.verify || '—'),
      m.included ? 'Внимание: этот блок уже входит в geo_main.rsc отдельно применять не требуется' : '',
      m.need ? '' : 'Пометка: файл по ситуации, не обязательный',
      'Проект: ' + GC.P.meta.name + ' · сформировано ' + stamp(),
      '============================================================'
    ].filter(function (x) { return x !== ''; });

    if (m.ext === 'json') return raw;
    if (m.ext === 'csv') return raw;
    if (m.ext === 'php') {
      var i = raw.indexOf('<?php');
      if (i === 0) {
        return '<?php\n/*\n' + head.join('\n') + '\n*/\n' + raw.slice(5).replace(/^\s*\n/, '');
      }
      return raw;
    }
    if (m.ext === 'md') {
      return head.map(function (l) { return '> ' + l; }).join('\n') + '\n\n' + raw;
    }
    return head.map(function (l) { return '# ' + l; }).join('\n') + '\n\n' + raw;
  }

  /* ---------- пошаговый план ---------- */
  function steps(plan) {
    var by = {};
    plan.forEach(function (m) { by[m.base] = m; });
    var out = [], n = 0;
    function push(o) {
      n++;
      out.push({
        id: 's' + n, n: n, t: o.t, target: o.target, c: o.c || 'var(--cyan)',
        d: o.d, files: (o.files || []).filter(function (b) { return !!by[b]; }).map(function (b) { return by[b]; }),
        cmd: o.cmd || '', note: o.note || ''
      });
    }

    push({
      t: 'Снять текущее состояние и поставить страховку', target: 'Главный роутер', c: 'var(--amber)',
      d: 'Подключиться WinBox по MAC через Neighbors. Снять facts, сохранить backup и export, скачать оба файла на ноутбук, поставить планировщик возврата.',
      files: ['preflight.rsc', 'safety-arm.rsc'],
      cmd: '/import file=' + (by['preflight.rsc'] ? by['preflight.rsc'].name : 'preflight.rsc') + '\n/import file=' + (by['safety-arm.rsc'] ? by['safety-arm.rsc'].name : 'safety-arm.rsc'),
      note: 'Без этого шага откат при неудаче будет нечем делать.'
    });
    push({
      t: 'Применить основной конфиг', target: 'Главный роутер', c: 'var(--cyan)',
      d: 'Загрузить файл в Files и импортировать. Именно /import, а не вставка в терминал: импорт переживает обрыв WinBox.',
      files: ['geo_main.rsc'],
      cmd: '/import file=' + (by['geo_main.rsc'] ? by['geo_main.rsc'].name : 'geo_main.rsc'),
      note: 'Файл поднимает базу, WAN, адресацию, DHCP, firewall, шейпер, CAPsMAN, VPN и гостей.'
    });
    push({
      t: 'Проверить WAN и офис', target: 'Главный роутер',
      d: 'Порт и MAC, адресация транспорта, сессия провайдера, маршруты, метки шейпера. Затем интернет, 1С, DHCP, печать.',
      files: ['wan-verify.rsc'], cmd: '/ping 8.8.8.8 count=4\n/ip dhcp-server lease print where status=bound'
    });
    GC.P.caps.forEach(function (c) {
      var nm = 'cap_' + String(c.identity || '').replace(/[^\w\-]/g, '_') + '.rsc';
      push({
        t: 'Точка доступа ' + c.identity, target: c.identity + ' · ' + c.ip, c: 'var(--lime)',
        d: c.role + '. Подключиться WinBox по MAC на самой точке, загрузить файл, импортировать. Идентификатор должен совпасть с provisioning на контроллере.',
        files: [nm], cmd: '/import file=' + (by[nm] ? by[nm].name : nm),
        note: c.cncPort ? 'Порт ' + c.cncPort + ' уходит в сегмент станков и не входит в офисный мост.' : ''
      });
    });
    if (GC.P.caps.length) {
      push({
        t: 'Проверить радио и клиентов', target: 'Главный роутер', c: 'var(--lime)',
        d: 'Точки должны появиться у контроллера, каналы разнесены, клиенты подключаются к офисному SSID.',
        cmd: '/caps-man remote-cap print\n/caps-man radio print\n/caps-man registration-table print'
      });
    }
    if (GC.P.migration.on) {
      push({
        t: 'Включить мост старой подсети', target: 'Главный роутер', c: 'var(--amber)',
        d: 'Печать и доступ к серверам работают, пока адреса на клиентах не обновлены. Режим ' + GC.P.migration.mode + '.',
        files: ['migration.rsc'], cmd: '/import file=' + (by['migration.rsc'] ? by['migration.rsc'].name : 'migration.rsc'),
        note: 'WSD-порты и сканирование в папку сами не заработают — их правят на ПК и в МФУ.'
      });
    }
    var ph = GC.ph ? GC.ph.S() : null;
    if (ph) {
      push({
        t: 'Разложить политику Pi-hole', target: 'NAS · ' + ph.container, c: 'var(--mag)',
        d: 'Положить набор на NAS и запустить под root. Скрипт сам создаст apply.sh и read.sh, разложит файлы политики, сделает копии и применит изменения.',
        files: ['pihole-policy.sh'], cmd: 'sh ' + ph.nasPath.replace(/\/policy\/?$/, '') + '/pihole-policy.sh'
      });
      push({
        t: 'Завести DNS офиса на Pi-hole', target: 'Главный роутер', c: 'var(--mag)',
        d: 'Заворачивает любой порт 53 офисной подсети на Pi-hole и запрещает DoT в обход.',
        files: ['router-dns.rsc'], cmd: '/import file=' + (by['router-dns.rsc'] ? by['router-dns.rsc'].name : 'router-dns.rsc')
      });
      push({
        t: 'Сверить состояние Pi-hole', target: 'NAS и конструктор', c: 'var(--mag)',
        d: 'Прочитать группы и клиентов, вставить вывод во вкладку Pi-hole. План изменений должен обнулиться.',
        files: ['read.sh'], cmd: 'docker exec ' + ph.container + ' sh ' + ph.containerPath + '/read.sh'
      });
    }
    if (GC.guest && GC.guest.has()) {
      push({
        t: 'Проверить гостей', target: 'Гостевой SSID', c: 'var(--red)',
        d: 'Гость получает Pi-hole как DNS, любой порт 53 заворачивается, DoT и DoH закрыты, полоса ограничена.',
        files: ['guest-verify.rsc', 'guest-test.txt'], cmd: 'nslookup ya.ru 8.8.8.8'
      });
    }
    var rem = plan.filter(function (m) { return m.group === 'remote' && m.need; });
    if (rem.length) {
      push({
        t: 'Поднять удалённые роутеры', target: 'Дом и сеть матери', c: 'var(--blue)',
        d: 'Импортировать конфиг на каждом удалённом устройстве и вписать белый адрес офиса вместо заглушки.',
        files: rem.map(function (m) { return m.base; }),
        cmd: '/interface wireguard peers print', note: 'Keepalive 25 секунд обязателен на стороне, которая за NAT.'
      });
    }
    var vpn = plan.filter(function (m) { return m.group === 'vpn'; });
    if (vpn.length) {
      push({
        t: 'Раздать клиентские конфиги', target: 'Устройства сотрудников', c: 'var(--violet)',
        d: 'Файлы содержат приватные ключи и пароли. Передавать лично, не почтой и не мессенджером.',
        files: vpn.map(function (m) { return m.base; })
      });
    }
    push({
      t: 'Финальная проверка и снятие страховки', target: 'Главный роутер', c: 'var(--lime)',
      d: 'Счётчики защиты растут, очереди видят трафик, туннели поднялись, печать и 1С работают. После этого снять планировщик возврата.',
      files: ['safety-off.rsc'],
      cmd: '/ip firewall filter print stats where comment~"SEC"\n/queue tree print stats\n/import file=' + (by['safety-off.rsc'] ? by['safety-off.rsc'].name : 'safety-off.rsc'),
      note: 'Если что-то не так — restore.rsc вернёт роутер к состоянию до импорта.'
    });
    return out;
  }

  function planMD() {
    var c = _cache || build();
    var t = '# ' + GC.P.meta.name + ' · план применения\n\n';
    t += 'Сформировано ' + stamp() + '. Файлы пронумерованы в порядке работ. ';
    t += 'Каждый файл содержит шапку с назначением, местом применения и проверкой.\n\n';
    t += '## Порядок работ\n\n';
    c.steps.forEach(function (s) {
      t += '### ' + s.n + '. ' + s.t + '\n\n';
      t += '**Где:** ' + s.target + '  \n' + s.d + '\n\n';
      if (s.files.length) {
        t += 'Файлы: ' + s.files.map(function (f) { return '`' + f.name + '`'; }).join(', ') + '\n\n';
      }
      if (s.cmd) t += '```\n' + s.cmd + '\n```\n\n';
      if (s.note) t += '> ' + s.note + '\n\n';
    });
    t += '## Файлы по назначению\n\n';
    c.groups.forEach(function (g) {
      t += '### ' + g.n + ' · ' + g.target + '\n\n';
      t += g.d + '\n\n';
      t += '| № | Файл | Что это | Как применять | Проверка |\n|---|---|---|---|---|\n';
      g.items.forEach(function (m) {
        t += '| ' + m.num + ' | `' + m.name + '` | ' + String(m.desc || m.title).replace(/\|/g, '/') +
          ' | ' + String(m.how || g.method).replace(/\|/g, '/') + ' | ' + String(m.verify || '—').replace(/\|/g, '/') + ' |\n';
      });
      t += '\n';
    });
    t += '## Откат\n\n';
    t += 'Планировщик ROLLBACK вернёт роутер к бэкапу через 20 минут после загрузки, если его не снять. ';
    t += 'Снять вручную — `safety-off.rsc`. Вернуться принудительно — `restore.rsc`, подключение по MAC.\n';
    return t;
  }

  /* ---------- выдача ---------- */
  function cat() { return _cache || build(); }
  function find(base) { return cat().all.find(function (m) { return m.base === base; }) || null; }

  function dl(m) { u.dlText(m.name, m.text); }
  function bundle(items, title) {
    var s = S();
    var t = 'GeoConf · ' + title + '\n' + GC.P.meta.name + ' · ' + stamp() + '\n';
    t += 'Разделите по маркерам FILE и сохраните каждый блок отдельным файлом.\n';
    t += 'Порядок применения — в плане работ на вкладке «Экспорт».\n';
    items.forEach(function (m) {
      if (m.ext === 'csv' || m.ext === 'json') return;
      t += '\n=============== FILE ' + m.num + ': ' + m.name + ' ===============\n';
      t += m.text.replace(/\n$/, '') + '\n';
    });
    void s;
    u.dlText('geoconf_' + title.replace(/[^\wА-Яа-яЁё]+/g, '-').slice(0, 40) + '.txt', t);
  }
  function dlGroup(k) {
    var g = cat().groups.find(function (x) { return x.k === k; });
    if (!g) return;
    bundle(g.items, g.n);
  }
  function dlAll() { bundle(cat().all, 'все-файлы'); }

  GC.exp = {
    S: S, GROUPS: GROUPS, build: build, cat: cat, find: find,
    dl: dl, dlGroup: dlGroup, dlAll: dlAll, planMD: planMD,
    capConfig: capConfig, preflight: preflight
  };
})();