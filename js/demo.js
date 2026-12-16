/* =====================================================================
   НЕОБЯЗАТЕЛЬНЫЙ модуль. Демонстрационный проект завода: офис + цех.
   Удалите файл или тег script — приложение работает без него.
   Загрузка: кнопка «Проект» → «Демо-проект» или «Скачать демо .json».
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  var DEV = [
    ['Сервер 1С', '192.168.11.3', 'A2:7C:4E:91:3B:6F', 'Сервер приложений', 'office', 'PRIO', 1, 'static', 'ether4', 'Прямой гигабитный порт роутера.', 0],
    ['Synology основная', '192.168.11.220', '5E:8B:21:D4:9A:C3', 'NAS', 'office', 'PRIO', 0, 'reserve', 'Cisco 1G', 'Чертежи и общие папки. Интернет закрыт.', 0],
    ['Synology резерв', '192.168.11.222', 'C7:3F:6A:12:E8:5D', 'NAS', 'office', 'PRIO', 0, 'reserve', 'Cisco 1G', 'Реплика основной. Место под будущий Proxmox.', 0],
    ['SCADA', '192.168.11.233', '9B:4D:E2:77:1C:A5', 'Сбор данных со станков', 'office', 'PRIO', 0, 'reserve', 'VM host', 'Опрашивает станки. Протокол уточняется у инженера.', 0],
    ['Virt RDP', '192.168.11.225', '3A:6E:C8:54:F1:2B', 'Терминальный доступ', 'office', 'DEF', 0, 'reserve', 'VM host', 'Проброс дисков и буфера обмена запрещён.', 0],
    ['Redmine VM', '192.168.11.250', 'D1:9C:47:8E:2A:6F', 'Задачи и объекты', 'office', 'PRIO', 1, 'reserve', 'VM host', 'Доступ по VPN, снаружи закрыт.', 0],
    ['Pi-hole DNS', '192.168.11.253', '7F:2B:A4:19:C6:8E', 'Фильтрация DNS', 'office', 'PRIO', 1, 'reserve', 'VM host', 'Upstream — DNS провайдера, не роутер.', 0],
    ['Хост виртуализации', '192.168.11.252', 'E4:5A:9D:63:1F:C2', 'Hyper-V', 'office', 'DEF', 1, 'reserve', 'Cisco', '', 0],
    ['Видеорегистратор IP', '192.168.11.210', '6C:8E:31:B5:D2:4A', 'NVR', 'office', 'DEF', 0, 'reserve', 'POE серверная', '', 0],
    ['Видеорегистратор аналог', '192.168.11.200', 'B8:1F:73:4C:9E:2D', 'NVR', 'office', 'DEF', 0, 'static', 'POE серверная', '', 0],
    ['SIP Основной', '192.168.11.115', '2D:94:E6:7A:3C:5B', 'IP-телефон', 'office', 'VOICE', 1, 'reserve', 'Кабинет', 'Менеджеры.', 0],
    ['SIP Склад', '192.168.11.117', 'A6:3B:5F:C8:1D:7E', 'IP-телефон', 'office', 'VOICE', 1, 'reserve', 'Склад', '', 0],
    ['SIP Главбух', '192.168.11.118', '4E:71:D2:9A:6C:3F', 'IP-телефон', 'office', 'VOICE', 1, 'reserve', 'Бухгалтерия', '', 0],
    ['SIP Королев', '192.168.11.119', 'C3:8A:1E:5B:F7:2D', 'IP-телефон', 'office', 'VOICE', 1, 'reserve', 'Кабинет', '', 0],
    ['Kyocera Proizv', '192.168.11.110', '9F:2C:64:E1:8A:5B', 'МФУ', 'office', 'DEF', 0, 'static', 'Производство', 'Порт печати на ПК пока указывает на старый адрес.', 0],
    ['Kyocera Office', '192.168.11.120', '3B:7D:A9:14:C6:E2', 'МФУ', 'office', 'DEF', 0, 'static', 'Офис', '', 0],
    ['Kyocera Королев', '192.168.11.130', 'D8:4E:26:9C:1F:73', 'МФУ', 'office', 'DEF', 0, 'static', 'Кабинет', '', 0],
    ['Pantum TiHO', '192.168.11.49', '5A:C1:8F:37:E4:2B', 'Принтер', 'office', 'DEF', 0, 'static', 'Тихий кабинет', '', 0],
    ['Pantum Manager WiFi', '192.168.11.75', 'E2:6B:9D:41:A7:5C', 'Принтер', 'office', 'DEF', 0, 'reserve', 'Кабинет менеджера', '', 1],
    ['Pantum Manager Eth', '192.168.11.77', '7C:3F:52:B8:1D:E6', 'Принтер', 'office', 'DEF', 0, 'reserve', 'Кабинет менеджера', '', 0],
    ['Ноутбук менеджера', '192.168.11.52', 'A9:14:D7:6E:3B:C8', 'Ноутбук', 'office', 'TRUSTED', 1, 'reserve', 'Wi-Fi / офис', 'Заменяет кабель — без шейпера.', 1],
    ['ПК Михайлов', '192.168.11.53', '4D:E8:31:9A:5F:72', 'Рабочая станция', 'office', 'DEF', 1, 'reserve', 'Комната 2', '', 0],
    ['ПК Королев', '192.168.11.41', 'B2:6C:87:1E:D4:3A', 'Рабочая станция', 'office', 'DEF', 1, 'reserve', 'Комната 1', '', 0],
    ['ПК Четверенков', '192.168.11.71', '6F:9A:2D:C5:18:E7', 'Рабочая станция', 'office', 'DEF', 1, 'reserve', 'Комната 3', '', 0],
    ['ПК Кадры', '192.168.11.29', 'C5:3E:71:4B:A2:9D', 'Рабочая станция', 'office', 'DEF', 1, 'reserve', 'Кадры', '', 0],
    ['ПК Главбух', '192.168.11.11', '1A:7F:D4:68:3C:B5', 'Рабочая станция', 'office', 'DEF', 1, 'reserve', 'Бухгалтерия', '', 0],
    ['ПК конструктора', '192.168.11.16', '8E:2B:5C:F1:6A:47', 'Рабочая станция', 'office', 'TRUSTED', 1, 'reserve', 'Wi-Fi / офис', 'Работает по Wi-Fi вместо кабеля.', 1],
    ['Новый конструктор', '192.168.11.28', 'D3:6A:19:8C:E5:2F', 'Ноутбук', 'office', 'TRUSTED', 1, 'reserve', 'Wi-Fi / офис', '', 1],
    ['Телефон Королев', '192.168.11.22', '57:C4:E2:9B:1D:86', 'Телефон', 'office', 'DEF', 1, 'reserve', 'Wi-Fi', '', 1],
    ['Ноутбук Королев', '192.168.11.41', 'F8:A2:D6:F4:69:4C', 'Ноутбук', 'office', 'DEF', 1, 'reserve', 'Wi-Fi', 'Проверить', 1],
    ['Телефон Четверенкова', '192.168.11.62', '9A:1E:6D:3F:C7:52', 'Телефон', 'office', 'DEF', 1, 'reserve', 'Wi-Fi', '', 1],
    ['Телефон Доруша', '192.168.11.31', '2C:8F:74:B1:5E:D9', 'Телефон', 'office', 'DEF', 1, 'reserve', 'Wi-Fi', 'Случайный MAC — отключить рандомизацию.', 1],
    ['Планшет склада', '192.168.11.35', '6B:D3:1A:9E:47:C2', 'Планшет', 'office', 'LOW', 1, 'reserve', 'Wi-Fi', 'Случайный MAC — уточнить.', 1],
    ['Станок DMG-1', '192.168.66.101', '', 'ЧПУ', 'cnc', 'LOW', 0, 'reserve', 'Правый щит / 1', 'Интернет закрыт. Доступ со SCADA и инженерного ПК.', 0],
    ['Станок Haas-2', '192.168.66.102', '', 'ЧПУ', 'cnc', 'LOW', 0, 'reserve', 'Правый щит / 2', '', 0],
    ['Станок 16K20-3', '192.168.66.103', '', 'ЧПУ', 'cnc', 'LOW', 0, 'reserve', 'Правый щит / 3', 'Шлюз обязателен для доступа из офиса.', 0],
    ['hAP lite офис', '192.168.11.5', '', 'CAP / точка доступа', 'office', 'DEF', 1, 'static', 'ether2', 'Другое крыло, канал 6.', 0],
    ['hAP lite цех', '192.168.11.6', '', 'CAP / точка доступа', 'office', 'DEF', 1, 'static', 'Правый щит', 'ether4 — станки, ether1-3 — офис.', 0],
    ['Cisco (свитч)', '192.168.11.7', '', 'Свитч', 'office', 'DEF', 0, 'static', 'ether3', 'Управляемость не используется. Позже замена на гигабит.', 0]
];

  var PAIRS = [
    ['192.168.0.49', 'Pantum TiHO'], ['192.168.0.75', 'Pantum Manager WiFi'],
    ['192.168.0.77', 'Pantum Manager Eth'], ['192.168.0.110', 'Kyocera Proizv'],
    ['192.168.0.120', 'Kyocera Office'], ['192.168.0.130', 'Kyocera Kovaleva']
  ];

  var VPN = [
    ['Дом (мой MikroTik)', 'wg', '10.10.0.2', 'FULL', ['192.168.22.0/24'], 'Серый IP, инициирует соединение к офису. Видит офис и сеть матери.'],
    ['Мать (MikroTik)', 'wg', '10.10.0.3', 'FULL', ['192.168.55.0/24'], 'Серый IP. Ходит только в домашнюю сеть, офис закрыт.'],
    ['Мой телефон', 'wg', '10.10.0.11', 'FULL', [], 'Полный доступ.'],
    ['Михайлов', 'wg', '10.10.0.5', 'FULL', [], ''],
    ['Ольга 1С', 'wg', '10.10.0.6', 'LIMITED', [], 'Только сервер 1С и Redmine.'],
    ['svt', 'l2tp', '10.10.20.11', 'FULL', [], 'Windows-клиент, встроенный VPN.'],
    ['mar', 'l2tp', '10.10.20.12', 'LIMITED', [], 'Ограниченный доступ.'],
    ['kov_kep', 'l2tp', '10.10.20.13', 'FULL', [], ''],
    ['Подрядчик A', 'transit', '10.10.99.11', 'TRANSIT', [], 'Только общение с другими транзитными клиентами.'],
    ['Подрядчик B', 'transit', '10.10.99.12', 'TRANSIT', [], '']
  ];

  function build() {
    var P = GC.model.normalize(GC.model.seed());
    P.meta = {
      name: 'Георесурс · офис + цех (демо)',
      site: 'Завод: серверная, левый щит, правый щит',
      author: 'Пётр Михайлович',
      desc: 'Демонстрационный проект: офис 192.168.11.0/24, станки изолированы VLAN 66, гости отдельной подсетью. Wi-Fi клиенты живут в той же подсети и помечены флагом CAP. Управление политиками — только через списки.',
      notes: 'Порядок работ: 1) бэкап и export; 2) WinBox по MAC; 3) /import основного файла; 4) точки доступа; 5) статика вручную; 6) списки; 7) VPN.',
      ver: 2, updated: Date.now()
    };
    P.settings.officeSsid = 'ge';
    P.settings.officePass = 'geo-office-2026';
    P.settings.guestPass = 'guest-welcome-7';

    P.devices = DEV.map(function (r) {
      return GC.model.blankDevice({
        name: r[0], ip: r[1], mac: r[2], role: r[3], seg: r[4], tier: r[5],
        inet: !!r[6], dhcp: r[7], port: r[8], notes: r[9], cap: !!r[10]
      });
    });

    P.caps = [
      { id: u.uid(), identity: 'GeoMain', model: 'RB951G-2HnD (радио роутера)', ip: '192.168.11.1', ch: 1, role: 'Контроллер + AP офиса', uplink: 'встроенное радио', cncPort: '' },
      { id: u.uid(), identity: 'GeoCAP-Office', model: 'hAP lite RB941-2nD', ip: '192.168.11.5', ch: 6, role: 'AP офисного крыла', uplink: 'ether2 роутера', cncPort: '' },
      { id: u.uid(), identity: 'GeoCAP-Shop', model: 'hAP lite RB941-2nD', ip: '192.168.11.6', ch: 11, role: 'AP цеха + шлюз станков', uplink: 'POE правого щита', cncPort: 'ether4' }
    ];

    P.vpn = VPN.map(function (r) {
      var isL2 = r[1] === 'l2tp';
      var k = isL2 ? { privateKey: '', publicKey: '' } : GC.crypto.wgKeys();
      return {
        id: u.uid(), name: r[0], type: r[1], ip: r[2], access: r[3],
        subnets: r[4].slice(), keepalive: isL2 ? 0 : 25, enabled: true, psk: '',
        notes: r[5], privateKey: k.privateKey, publicKey: k.publicKey,
        password: isL2 ? GC.crypto.passGen(20) : ''
      };
    });

    P.lists.OFFICE_TO_CNC = [
      { id: u.uid(), v: '192.168.11.233', n: 'SCADA опрашивает станки' },
      { id: u.uid(), v: '192.168.11.16', n: 'Инженерный ПК' }
    ];
    P.lists.CNC_LAN_TARGETS = [
      { id: u.uid(), v: '192.168.11.233', n: 'SCADA' },
      { id: u.uid(), v: '192.168.11.220', n: 'NAS — программы ЧПУ' }
    ];
    P.lists.CNC_TO_LAN = [{ id: u.uid(), v: '192.168.66.101', n: 'DMG-1 отдаёт данные' }];
    P.lists.VPN_ALLOWED_TARGETS = [
      { id: u.uid(), v: '192.168.11.3', n: '1С' },
      { id: u.uid(), v: '192.168.11.250', n: 'Redmine' }
    ];
    P.lists.VPN_LIMITED = [
      { id: u.uid(), v: '10.10.0.6', n: 'Ольга 1С' },
      { id: u.uid(), v: '10.10.20.12', n: 'mar' }
    ];
    P.lists.WhiteList = [
      { id: u.uid(), v: '19.99.28.46', n: 'дом, внешний адрес' },
      { id: u.uid(), v: '91.23.82.36', n: 'мать, внешний адрес' }
    ];

    P.migration = {
      on: true, mode: 'B',
      pairs: PAIRS.map(function (p) {
        return { id: u.uid(), old: p[0], nw: u.swapNet(p[0], P.settings.officeNet), n: p[1] };
      })
    };

    P.views = [
      { id: u.uid(), name: 'Станки', q: '', col: { seg: 'Цех' }, dup: '', sort: 'ip', dir: 1 },
      { id: u.uid(), name: 'Без интернета', q: '', col: { inet: 'нет' }, dup: '', sort: 'name', dir: 1 },
      { id: u.uid(), name: 'Wi-Fi клиенты', q: '', col: { cap: 'да' }, dup: '', sort: 'name', dir: 1 }
    ];

    var types = {};
    P.devices.forEach(function (x) { if (x.role) types[x.role] = 1; });
    GC.model.DEFAULT_TYPES.forEach(function (t) { types[t] = 1; });
    P.deviceTypes = Object.keys(types).sort(function (a, b) { return a.localeCompare(b, 'ru'); });

    GC.data.sync.call(null);
    P.wifi = P.devices.filter(function (x) { return x.cap; }).map(function (x) {
      return { id: x.id, mac: x.mac, owner: x.name, group: x.tier, ip: x.ip, ssid: 'office', notes: x.notes };
    });
    P.ui.tab = 'devices';
    return P;
  }

  function load() {
    var P = build();
    GC.store.snap();
    GC.P = P;
    GC.data.sync();
    GC.store.mark();
    GC.ui.render();
    GC.ui.toast('Демо-проект загружен: ' + P.devices.length + ' устройств', 'ok');
    GC.store.tick(880, .06);
  }

  function download() {
    var P = build();
    u.dlText('geoconf-demo.json', JSON.stringify(P, null, 2));
    GC.ui.toast('Демо-проект сохранён в файл', 'ok');
  }

  GC.demo = { build: build, load: load, download: download, available: true };
})();