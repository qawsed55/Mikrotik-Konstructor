/* =====================================================================
   Модель проекта. Стартовое состояние ЧИСТОЕ: записей нет.
   Демо-данные вынесены в js/demo.js и подключаются по желанию.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  var BASE_LISTS = [
    { n: 'TRUSTED', acc: 'var(--lime)', d: 'Кому разрешено нагрузить канал. Высокий потолок, приоритет 3. Офисные Wi-Fi устройства вместо кабеля, рабочие станции руководства.' },
    { n: 'PRIO_HOSTS', acc: 'var(--cyan)', d: 'Серверы повышенного приоритета: 1С, NAS, SCADA, Redmine. Гарантия полосы и приоритет 2 при споре за канал.' },
    { n: 'SIP_PHONES', acc: 'var(--mag)', d: 'IP-телефоны. Разметка по адресу, а не по портам: облачная АТС может использовать любой диапазон RTP. Приоритет 1.' },
    { n: 'LOW', acc: 'var(--amber)', d: 'Ненадёжные и низкоприоритетные. Жёсткий потолок, приоритет 6.' },
    { n: 'No_Inets', acc: 'var(--red)', d: 'Кому запрещён выход в интернет: принтеры, видеорегистраторы, станки, SCADA. Правило стоит до общего разрешения.' },
    { n: 'OFFICE_TO_CNC', acc: 'var(--cyan)', d: 'Кому из офиса разрешён доступ в сегмент станков. Инженерные ПК и сервер SCADA.' },
    { n: 'CNC_TO_LAN', acc: 'var(--amber)', d: 'Каким станкам разрешено обращаться в офис. Цель ограничена списком CNC_LAN_TARGETS.' },
    { n: 'CNC_LAN_TARGETS', acc: 'var(--lime)', d: 'Куда именно в офисе могут ходить станки: SCADA, NAS. Всё остальное запрещено.' },
    { n: 'CNC_TO_INET', acc: 'var(--mag)', d: 'Станки с разрешённым интернетом: обновления, лицензии. По умолчанию пусто.' },
    { n: 'VPN_LIMITED', acc: 'var(--violet)', d: 'VPN-клиенты с ограниченным доступом. Могут ходить только в VPN_ALLOWED_TARGETS.' },
    { n: 'VPN_ALLOWED_TARGETS', acc: 'var(--blue)', d: 'Разрешённые цели для ограниченных VPN-клиентов: 1С, Redmine, NAS.' },
    { n: 'WhiteList', acc: 'var(--lime)', d: 'Свои внешние адреса. Никогда не блокируются и не попадают под эскалацию защиты.' }
  ];

  var TIERS = [
    { k: 'VOICE', n: 'Голос SIP', prio: 1, g: 3, mx: 10, cap: 1, c: 'var(--mag)', pat: 'dots', clients: 2 },
    { k: 'PRIO', n: '1С / NAS / SCADA', prio: 2, g: 8, mx: 45, cap: 30, c: 'var(--cyan)', pat: 'diag', clients: 1 },
    { k: 'TRUSTED', n: 'Доверенные', prio: 3, g: 10, mx: 47, cap: 45, c: 'var(--lime)', pat: 'grid', clients: 2 },
    { k: 'DEF', n: 'Обычные (телефоны)', prio: 5, g: 15, mx: 40, cap: 12, c: 'var(--blue)', pat: 'vert', clients: 12 },
    { k: 'LOW', n: 'Ненадёжные', prio: 6, g: 3, mx: 15, cap: 3, c: 'var(--amber)', pat: 'cross', clients: 2 },
    { k: 'GUEST', n: 'Гости', prio: 7, g: 2, mx: 8, cap: 3, c: 'var(--red)', pat: 'horz', clients: 4 }
  ];

  var QOS_PRESETS = [
    { name: 'Один качает', n: { VOICE: 0, PRIO: 0, TRUSTED: 1, DEF: 0, LOW: 0, GUEST: 0 } },
    { name: 'Все в работе', n: { VOICE: 2, PRIO: 2, TRUSTED: 3, DEF: 14, LOW: 2, GUEST: 3 } },
    { name: 'Гости залипли', n: { VOICE: 1, PRIO: 1, TRUSTED: 1, DEF: 6, LOW: 1, GUEST: 18 } },
    { name: 'Голос + 1С', n: { VOICE: 5, PRIO: 3, TRUSTED: 1, DEF: 4, LOW: 0, GUEST: 2 } },
    { name: 'Пусто', n: { VOICE: 0, PRIO: 0, TRUSTED: 0, DEF: 0, LOW: 0, GUEST: 0 } }
  ];

  var SEGS = [
    { k: 'office', n: 'Офис', c: 'var(--cyan)' },
    { k: 'cnc', n: 'Цех', c: 'var(--amber)' },
    { k: 'guest', n: 'Гости', c: 'var(--red)' },
    { k: 'vpnF', n: 'VPN FULL', c: 'var(--lime)' },
    { k: 'vpnL', n: 'VPN LIMITED', c: 'var(--violet)' },
    { k: 'transit', n: 'Транзит', c: 'var(--mag)' },
    { k: 'home', n: 'Дом', c: 'var(--blue)' },
    { k: 'mother', n: 'Мать', c: 'var(--blue)' },
    { k: 'wan', n: 'Интернет', c: 'var(--txt2)' },
    { k: 'router', n: 'Роутер', c: 'var(--txt)' }
  ];

  var PAT = {
    dots: { img: 'radial-gradient(circle at 3px 3px, rgba(0,0,0,.34) 1.3px, transparent 1.5px)', size: '6px 6px' },
    diag: { img: 'repeating-linear-gradient(45deg, rgba(0,0,0,.28) 0 2px, transparent 2px 6px)', size: 'auto' },
    grid: { img: 'repeating-linear-gradient(0deg, rgba(0,0,0,.22) 0 1px, transparent 1px 6px), repeating-linear-gradient(90deg, rgba(0,0,0,.22) 0 1px, transparent 1px 6px)', size: 'auto' },
    vert: { img: 'repeating-linear-gradient(90deg, rgba(0,0,0,.28) 0 2px, transparent 2px 6px)', size: 'auto' },
    cross: { img: 'repeating-linear-gradient(45deg, rgba(0,0,0,.24) 0 1.5px, transparent 1.5px 7px), repeating-linear-gradient(-45deg, rgba(0,0,0,.24) 0 1.5px, transparent 1.5px 7px)', size: 'auto' },
    horz: { img: 'repeating-linear-gradient(0deg, rgba(0,0,0,.28) 0 2px, transparent 2px 6px)', size: 'auto' }
  };

  var TABS = [
    { k: 'overview', n: 'Обзор', ic: '<path d="M3 12h4l3-8 4 16 3-8h4"/>' },
    { k: 'network', n: 'Сеть', ic: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18"/>' },
    { k: 'devices', n: 'Устройства', ic: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8"/>', count: 'devices' },
    { k: 'wifi', n: 'Wi-Fi', ic: '<path d="M5 12a10 10 0 0 1 14 0M8 15a6 6 0 0 1 8 0"/><circle cx="12" cy="19" r="1.4"/>', count: 'wifi' },
    { k: 'lists', n: 'Списки', ic: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', count: 'lists' },
    { k: 'vpn', n: 'VPN', ic: '<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>', count: 'vpn' },
    { k: 'qos', n: 'Очереди', ic: '<path d="M4 18V9M10 18V5M16 18v-7M22 18h-20"/>' },
    { k: 'access', n: 'Доступы', ic: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>' },
    { k: 'export', n: 'Экспорт', ic: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>' },
    { k: 'docs', n: 'Описание', ic: '<path d="M5 3h9l5 5v13H5z"/><path d="M9 12h7M9 16h7"/>' }
  ];

  var DEFAULT_TYPES = [
    'Сервер', 'Сервер приложений', 'NAS', 'Принтер', 'МФУ', 'IP-телефон',
    'Рабочая станция', 'Ноутбук', 'Телефон', 'Планшет', 'Wi-Fi клиент',
    'Точка доступа', 'CAP / точка доступа', 'Свитч', 'Камера', 'NVR',
    'ЧПУ', 'ИБП', 'Виртуальная машина', 'Hyper-V', 'Фильтрация DNS'
  ];

  function settings() {
    return {
      wanDown: 50, wanUp: 50, queueLoad: 94, wanIf: 'ether1',
      officeNet: '192.168.11.0/24', officeGw: '192.168.11.1',
      dhcpFrom: '192.168.11.20', dhcpTo: '192.168.11.99', lease: '1h',
      cncNet: '192.168.66.0/24', cncGw: '192.168.66.1', cncVlan: 66,
      cncFrom: '192.168.66.100', cncTo: '192.168.66.150',
      guestNet: '192.168.77.0/24', guestGw: '192.168.77.1',
      guestFrom: '192.168.77.10', guestTo: '192.168.77.100',
      wgNet: '10.10.0.0/24', wgGw: '10.10.0.1', wgPort: 53321,
      trNet: '10.10.99.0/24', trGw: '10.10.99.1', trPort: 53322,
      l2tpNet: '10.10.20.0/24', l2tpGw: '10.10.20.1',
      l2tpFrom: '10.10.20.11', l2tpTo: '10.10.20.20',
      homeNet: '192.168.22.0/24', motherNet: '192.168.55.0/24',
      pihole: '192.168.11.253', dns1: '95.80.127.254', dns2: '213.170.64.33',
      dnsProbe: 'tcp-conn',
      officeSsid: 'ge', officePass: GC.crypto.passGen(16),
      guestSsid: 'GeoGuest', guestPass: GC.crypto.passGen(14),
      ipsec: GC.crypto.passGen(26),
      legacyNet: '192.168.0.0/24', legacyGw: '192.168.0.1',
      sshPort: 2222, tz: 'Europe/Moscow', ntp: 'time.cloudflare.com,ru.pool.ntp.org'
    };
  }

  /* Чистый проект: только конфигурация, никаких записей. */
  function seed() {
    var lists = {};
    BASE_LISTS.forEach(function (l) { lists[l.n] = []; });
    return {
      meta: {
        name: 'Новый проект', site: '', author: '', desc: '', notes: '',
        ver: 2, updated: Date.now()
      },
      settings: settings(),
      devices: [],
      wifi: [],
      vpn: [],
      views: [],
      caps: [],
      lists: lists,
      listDefs: u.clone(BASE_LISTS),
      deviceTypes: DEFAULT_TYPES.slice(),
      deviceOrder: null,
      qos: u.clone(TIERS),
      policy: {
        officeToHome: true, officeToMother: false, homeToCnc: false,
        homeToMother: true, vpnToWan: false, guestIso: true, wanAclReject: false
      },
      migration: { on: false, mode: 'B', pairs: [] },
      routerKeys: GC.crypto.wgKeys(),
      ui: {
        tab: 'overview', pal: 'petrol', diag: 'topology', mmTheme: 'base',
        labels: true, iso: true, anim: true, grid: true, ghost: false,
        flowSpeed: 1, particles: 3, glow: 55, bgBlur: 16,
        exportFile: 'geo_main.rsc', sound: false, dev: {}
      }
    };
  }

  function blankDevice(o) {
    o = o || {};
    return {
      id: o.id || u.uid(),
      name: o.name || 'Устройство',
      ip: o.ip || '',
      mac: String(o.mac || '').toUpperCase(),
      role: o.role || '',
      seg: o.seg || 'office',
      tier: o.tier || 'DEF',
      inet: o.inet == null ? true : !!o.inet,
      dhcp: o.dhcp || 'reserve',
      port: o.port || '',
      notes: o.notes || '',
      cap: !!o.cap
    };
  }

  /* Перенос прежней таблицы Wi-Fi в устройства с флагом CAP. Идемпотентно. */
  function migrateWifi(out) {
    var legacy = Array.isArray(out._legacyWifi) ? out._legacyWifi : [];
    if (!legacy.length) return;
    legacy.forEach(function (w) {
      var mac = String(w.mac || '').toUpperCase();
      var ip = String(w.ip || '');
      var hit = null;
      if (u.isMac(mac)) hit = out.devices.find(function (x) { return String(x.mac).toUpperCase() === mac; });
      if (!hit && u.isIP(ip)) hit = out.devices.find(function (x) { return x.ip === ip; });
      var tier = ['TRUSTED', 'LOW', 'PRIO', 'VOICE'].indexOf(w.group) >= 0 ? w.group : 'DEF';
      if (hit) {
        hit.cap = true;
        if (!hit.mac && u.isMac(mac)) hit.mac = mac;
        if (!hit.ip && u.isIP(ip)) hit.ip = ip;
        if (!hit.role) hit.role = 'Wi-Fi клиент';
        if (tier !== 'DEF') hit.tier = tier;
        if (!hit.notes && w.notes) hit.notes = w.notes;
      } else {
        out.devices.push(blankDevice({
          name: w.owner || 'Wi-Fi клиент', ip: ip, mac: mac, role: 'Wi-Fi клиент',
          seg: 'office', tier: tier, inet: true,
          dhcp: u.isIP(ip) ? 'reserve' : 'dynamic', notes: w.notes || '', cap: true
        }));
      }
    });
    delete out._legacyWifi;
  }

  function normalize(o) {
    var base = seed();
    o = o || {};
    var out = Object.assign(base, o);
    out.meta = Object.assign(base.meta, o.meta || {});
    out.settings = Object.assign(base.settings, o.settings || {});
    out.policy = Object.assign(base.policy, o.policy || {});
    out.ui = Object.assign(base.ui, o.ui || {});
    if (!out.ui.dev || typeof out.ui.dev !== 'object') out.ui.dev = {};
    out.migration = Object.assign(base.migration, o.migration || {});
    if (!Array.isArray(out.migration.pairs)) out.migration.pairs = [];
    out.devices = (Array.isArray(o.devices) ? o.devices : []).map(blankDevice);
    out._legacyWifi = Array.isArray(o.wifi) ? o.wifi : [];
    out.wifi = [];
    out.vpn = Array.isArray(o.vpn) ? o.vpn : [];
    out.views = Array.isArray(o.views) ? o.views : [];
    out.caps = Array.isArray(o.caps) ? o.caps : [];
    out.qos = (Array.isArray(o.qos) && o.qos.length) ? o.qos : u.clone(TIERS);
    out.listDefs = (Array.isArray(o.listDefs) && o.listDefs.length) ? o.listDefs : u.clone(BASE_LISTS);
    BASE_LISTS.forEach(function (l) {
      if (!out.listDefs.some(function (x) { return x.n === l.n; })) out.listDefs.push(u.clone(l));
    });
    out.lists = (o.lists && typeof o.lists === 'object') ? o.lists : {};
    Object.keys(out.lists).forEach(function (n) {
      if (!Array.isArray(out.lists[n])) out.lists[n] = [];
      if (!out.listDefs.some(function (x) { return x.n === n; })) {
        out.listDefs.push({ n: n, acc: 'var(--violet)', d: 'Пользовательский список.' });
      }
    });
    out.listDefs.forEach(function (l) { if (!Array.isArray(out.lists[l.n])) out.lists[l.n] = []; });
    out.deviceTypes = (Array.isArray(o.deviceTypes) && o.deviceTypes.length) ? o.deviceTypes : DEFAULT_TYPES.slice();
    out.deviceOrder = Array.isArray(o.deviceOrder) ? o.deviceOrder : null;
    if (!out.routerKeys || !out.routerKeys.publicKey) out.routerKeys = GC.crypto.wgKeys();
    migrateWifi(out);
    return out;
  }

  GC.model = {
    BASE_LISTS: BASE_LISTS, TIERS: TIERS, QOS_PRESETS: QOS_PRESETS,
    SEGS: SEGS, PAT: PAT, TABS: TABS, DEFAULT_TYPES: DEFAULT_TYPES,
    seed: seed, normalize: normalize, blankDevice: blankDevice, settings: settings
  };
})();