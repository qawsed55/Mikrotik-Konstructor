/* =====================================================================
   Pi-hole · только файловый обмен.
   Конструктор читает состояние из вывода скрипта и отдаёт готовый набор:
   apply.sh, read.sh и файлы политики раскладываются и применяются сами.
   Никакой авторизации, прокси и обращений из браузера.

   Порядок загрузки: модуль идёт после js/ui.js. Если порядок нарушен,
   API всё равно публикуется, а оформление вкладок доустанавливается позже.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;

  function S() {
    if (!GC.P) return null;
    if (!GC.P.pihole || typeof GC.P.pihole !== 'object') GC.P.pihole = {};
    var s = GC.P.pihole;
    if (s.container == null) s.container = 'pihole6';
    if (s.nasPath == null) s.nasPath = '/volume1/docker/pihole6/policy';
    if (s.containerPath == null) s.containerPath = '/policy';
    if (s.includeLists == null) s.includeLists = false;
    if (!s.lists || typeof s.lists !== 'object') s.lists = {};
    ['adlists', 'allowExact', 'denyExact', 'allowRegex', 'denyRegex'].forEach(function (k) {
      if (typeof s.lists[k] !== 'string') s.lists[k] = '';
    });
    if (!Array.isArray(s.groups)) s.groups = [];
    if (!s.clients || typeof s.clients !== 'object') s.clients = {};
    if (!s.devMode || typeof s.devMode !== 'object') s.devMode = {};
    if (!s.db || typeof s.db !== 'object') s.db = {};
    if (s.lastRead == null) s.lastRead = 0;
    if (!s.filter || typeof s.filter !== 'object') s.filter = { q: '', seg: '', src: '', onlyAssigned: false, onlyChanged: false };
    if (s.sort == null) s.sort = 'name';
    if (s.dir == null) s.dir = 1;
    migrate(s);
    return s;
  }

  /* Перенос назначений из прежней модели (по id устройства) в новую (по идентификатору). */
  function migrate(s) {
    if (s.assign && typeof s.assign === 'object') {
      Object.keys(s.assign).forEach(function (devId) {
        var a = s.assign[devId];
        var d = GC.P.devices.find(function (x) { return x.id === devId; });
        if (!a || !d) return;
        var mode = a.ident === 'ip' ? 'ip' : 'mac';
        var ident = mode === 'ip' ? String(d.ip || '').trim() : macKey(d.mac);
        if (!ident) return;
        s.devMode[d.id] = mode;
        if (!s.clients[ident]) {
          s.clients[ident] = { name: d.name, groups: (a.groups || []).slice(), deviceId: d.id };
        }
      });
      delete s.assign;
    }
    if (Array.isArray(s.remote) && s.remote.length && !Object.keys(s.db).length) {
      s.remote.forEach(function (r) {
        if (!r || !r.client) return;
        if (!s.db[r.client]) s.db[r.client] = { comment: r.comment || '', groups: (r.groups || []).slice() };
        if (!s.clients[r.client]) {
          s.clients[r.client] = { name: r.deviceName || r.comment || r.client, groups: (r.groups || []).slice(), deviceId: r.deviceId || null };
        }
      });
    }
    ['url', 'proxy', 'proxyToken', 'password', 'totp', 'remember', 'hosts', 'mode', 'remote', 'target', 'lastSend']
      .forEach(function (k) { if (k in s) delete s[k]; });
  }

  /* ---------- идентификаторы ---------- */
  function macKey(v) {
    var h = String(v || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    return h.length === 12 ? h.match(/.{1,2}/g).join(':') : '';
  }
  function identKey(v) {
    var t = String(v || '').trim(), m = macKey(t);
    if (m && /^([0-9A-Fa-f]{2}[:\-.]?){5}[0-9A-Fa-f]{2}$/.test(t.replace(/\s/g, ''))) return 'mac:' + m;
    if (u.isIP(t)) return 'ip:' + t;
    if (/^[0-9a-fA-F]{12}$/.test(t)) return 'mac:' + macKey(t);
    return 'name:' + t.toLowerCase();
  }
  function isMacIdent(v) { return identKey(v).indexOf('mac:') === 0; }
  function piholeNet() {
    var ip = GC.P.settings.pihole, net = GC.P.settings.officeNet || '192.168.11.0/24';
    var bits = String(net).split('/')[1] || '24';
    return u.isIP(ip) ? ip.split('.').slice(0, 3).join('.') + '.0/' + bits : net;
  }
  function sameL2(d) { return u.isIP(d.ip) && u.inNet(d.ip, piholeNet()); }
  function deviceIdent(d, mode) { return mode === 'ip' ? String(d.ip || '').trim() : macKey(d.mac); }
  function devMode(d) {
    var s = S();
    return s.devMode[d.id] || (u.isMac(d.mac) && sameL2(d) ? 'mac' : 'ip');
  }
  function matchDevice(ident) {
    var k = identKey(ident), p = k.split(':'), kind = p[0], val = k.slice(kind.length + 1);
    if (kind === 'mac') return GC.P.devices.find(function (x) { return macKey(x.mac) === val; }) || null;
    if (kind === 'ip') return GC.P.devices.find(function (x) { return x.ip === val; }) || null;
    return GC.P.devices.find(function (x) { return String(x.name || '').toLowerCase() === val; }) || null;
  }

  /* ---------- группы ---------- */
  function groupNames() { return S().groups.map(function (g) { return g.name; }); }
  function hasGroup(n) { return S().groups.some(function (g) { return g.name === n; }); }
  function addGroup(name, enabled, desc, source) {
    var n = String(name || '').trim().replace(/[|\r\n]/g, ' ');
    if (!n || hasGroup(n)) return false;
    S().groups.push({
      name: n, enabled: enabled == null ? true : !!enabled,
      description: String(desc || '').replace(/[|\r\n]/g, ' '), source: source || 'local'
    });
    return true;
  }
  function addGroupsText(text) {
    var added = 0, skipped = 0;
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var t = l.trim();
      if (!t || t.charAt(0) === '#') return;
      var p = t.split('|').map(function (x) { return x.trim(); });
      if (addGroup(p[0], p[1] !== '0', p[2] || '', 'local')) added++; else skipped++;
    });
    return { added: added, skipped: skipped };
  }
  function renameGroup(from, to) {
    var s = S(), n = String(to || '').trim().replace(/[|\r\n]/g, ' ');
    if (!n || n === from) return false;
    var g = s.groups.find(function (x) { return x.name === from; });
    if (!g) return false;
    if (hasGroup(n)) s.groups = s.groups.filter(function (x) { return x.name !== from; });
    else g.name = n;
    [s.clients, s.db].forEach(function (map) {
      Object.keys(map).forEach(function (k) {
        var a = map[k].groups, i = a.indexOf(from);
        if (i >= 0) { if (a.indexOf(n) < 0) a[i] = n; else a.splice(i, 1); }
      });
    });
    return true;
  }
  function removeGroup(n) {
    var s = S();
    s.groups = s.groups.filter(function (g) { return g.name !== n; });
    Object.keys(s.clients).forEach(function (k) {
      s.clients[k].groups = s.clients[k].groups.filter(function (x) { return x !== n; });
    });
  }
  function groupUsage(n) {
    var s = S(), c = 0;
    Object.keys(s.clients).forEach(function (k) { if (s.clients[k].groups.indexOf(n) >= 0) c++; });
    return c;
  }

  /* ---------- назначения ---------- */
  function ensureClient(ident, name) {
    var s = S();
    if (!s.clients[ident]) {
      var d = matchDevice(ident);
      s.clients[ident] = { name: String(name || (d ? d.name : ident)), groups: [], deviceId: d ? d.id : null };
    }
    return s.clients[ident];
  }
  function toggleGroup(ident, g, name) {
    var c = ensureClient(ident, name), i = c.groups.indexOf(g);
    if (i >= 0) c.groups.splice(i, 1); else c.groups.push(g);
  }
  function applyGroups(idents, groups, mode, nameOf) {
    idents.forEach(function (id) {
      var c = ensureClient(id, nameOf ? nameOf(id) : id);
      if (mode === 'replace') c.groups = groups.slice();
      else if (mode === 'remove') c.groups = c.groups.filter(function (g) { return groups.indexOf(g) < 0; });
      else groups.forEach(function (g) { if (c.groups.indexOf(g) < 0) c.groups.push(g); });
    });
  }
  function dropClient(ident) { delete S().clients[ident]; }

  /* ---------- чтение вывода скрипта ---------- */
  function parseRead(text) {
    var s = S(), db = {}, gs = {}, bad = 0;
    String(text || '').split(/\r?\n/).forEach(function (l) {
      var t = l.trim();
      if (!t || t.charAt(0) === '#') return;
      var p = t.split('|').map(function (x) { return x.trim(); });
      if (p[0] === 'G' && p.length >= 2) { gs[p[1]] = { enabled: p[2] !== '0', description: p[3] || '' }; return; }
      if (p[0] === 'C' && p.length >= 2) {
        var a = p[1];
        if (!db[a]) db[a] = { comment: p[2] || '', groups: [] };
        if (p[2] && !db[a].comment) db[a].comment = p[2];
        if (p[3] && db[a].groups.indexOf(p[3]) < 0) db[a].groups.push(p[3]);
        return;
      }
      if (p.length >= 2 && (u.isIP(p[0]) || macKey(p[0]))) {
        var b = p[0];
        if (!db[b]) db[b] = { comment: p[1] || '', groups: [] };
        if (p[1] && !db[b].comment) db[b].comment = p[1];
        if (p[2] && db[b].groups.indexOf(p[2]) < 0) db[b].groups.push(p[2]);
        return;
      }
      bad++;
    });
    Object.keys(db).forEach(function (k) {
      db[k].groups.forEach(function (g) { if (!gs[g]) gs[g] = { enabled: true, description: 'из чтения' }; });
    });
    Object.keys(gs).forEach(function (n) {
      if (!hasGroup(n)) s.groups.push({ name: n, enabled: gs[n].enabled, description: gs[n].description, source: 'db' });
      else {
        var g = s.groups.find(function (x) { return x.name === n; });
        g.source = 'db'; g.enabled = gs[n].enabled;
        if (gs[n].description) g.description = gs[n].description;
      }
    });
    s.db = db;
    Object.keys(db).forEach(function (ident) {
      var d = matchDevice(ident);
      s.clients[ident] = {
        name: (d ? d.name : db[ident].comment || ident),
        groups: db[ident].groups.slice(),
        deviceId: d ? d.id : null
      };
      if (d) s.devMode[d.id] = isMacIdent(ident) ? 'mac' : 'ip';
    });
    s.lastRead = Date.now();
    var matched = Object.keys(db).filter(function (k) { return !!matchDevice(k); }).length;
    return { groups: Object.keys(gs).length, clients: Object.keys(db).length, matched: matched, bad: bad };
  }

  /* ---------- план ---------- */
  function plan() {
    var s = S(), ops = [], warn = [];
    var dup = (GC.data && GC.data.dupIndex) ? GC.data.dupIndex() : { ip: {}, mac: {} };
    Object.keys(s.clients).forEach(function (ident) {
      var rec = s.clients[ident];
      var want = rec.groups.slice().sort();
      var cur = s.db[ident];
      var d = matchDevice(ident);
      if (isMacIdent(ident)) {
        if (d && !sameL2(d)) warn.push({ lv: 'warn', t: 'MAC не виден Pi-hole', d: d.name + ' (' + d.ip + ') в другой подсети — переключите на IP' });
        if (u.isRandomMac(ident)) warn.push({ lv: 'warn', t: 'Случайный MAC', d: (d ? d.name : ident) + ': рандомизация сломает привязку' });
        if (dup.mac[macKey(ident)]) warn.push({ lv: 'warn', t: 'Дубликат MAC', d: ident + ' — у ' + dup.mac[macKey(ident)].length + ' устройств' });
      } else if (d && dup.ip[ident]) {
        warn.push({ lv: 'warn', t: 'Дубликат IP', d: ident + ' — у ' + dup.ip[ident].length + ' устройств' });
      }
      if (!cur) { if (want.length) ops.push({ kind: 'add', ident: ident, name: rec.name, groups: want }); }
      else {
        var have = cur.groups.slice().sort();
        if (have.join('|') !== want.join('|')) ops.push({ kind: want.length ? 'set' : 'del', ident: ident, name: rec.name, groups: want, from: have });
      }
    });
    var unknown = {};
    ops.forEach(function (o) { o.groups.forEach(function (g) { if (!hasGroup(g)) unknown[g] = 1; }); });
    Object.keys(unknown).forEach(function (g) {
      warn.push({ lv: 'warn', t: 'Группа будет создана', d: '«' + g + '» нет в списке прочитанных — набор её создаст' });
    });
    var orphan = Object.keys(s.db).filter(function (k) { return !matchDevice(k); });
    return { ops: ops, warn: warn, orphan: orphan };
  }

  /* ---------- строки таблицы ---------- */
  function rows() {
    var s = S(), f = s.filter, q = String(f.q || '').trim().toLowerCase(), out = [], seen = {};
    GC.P.devices.forEach(function (d) {
      var mode = devMode(d), ident = deviceIdent(d, mode);
      var rec = ident ? s.clients[ident] : null;
      var dbrec = ident ? s.db[ident] : null;
      out.push({
        key: ident || 'dev:' + d.id, kind: 'device', device: d, deviceId: d.id,
        ident: ident, mode: mode, name: d.name, seg: d.seg, role: d.role,
        groups: rec ? rec.groups.slice() : [], dbGroups: dbrec ? dbrec.groups.slice() : null,
        managed: !!rec
      });
      if (ident) seen[ident] = 1;
    });
    Object.keys(s.db).forEach(function (ident) {
      if (seen[ident]) return;
      var rec = s.clients[ident];
      out.push({
        key: ident, kind: 'db', device: null, deviceId: null, ident: ident,
        mode: isMacIdent(ident) ? 'mac' : 'ip',
        name: (rec && rec.name) || s.db[ident].comment || ident, seg: '', role: 'клиент базы',
        groups: rec ? rec.groups.slice() : s.db[ident].groups.slice(),
        dbGroups: s.db[ident].groups.slice(), managed: !!rec
      });
    });
    var changed = {};
    plan().ops.forEach(function (o) { changed[o.ident] = 1; });
    out = out.filter(function (r) {
      if (f.seg && r.seg !== f.seg) return false;
      if (f.src === 'device' && r.kind !== 'device') return false;
      if (f.src === 'db' && !r.dbGroups) return false;
      if (f.src === 'new' && r.dbGroups) return false;
      if (f.onlyAssigned && !r.managed) return false;
      if (f.onlyChanged && !changed[r.ident]) return false;
      if (q) {
        var hay = (r.name + ' ' + r.ident + ' ' + (r.role || '') + ' ' + r.groups.join(' ') + ' ' + (r.dbGroups || []).join(' ')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var dir = s.dir;
    out.sort(function (a, b) {
      var k = s.sort, va, vb;
      if (k === 'ident') { va = a.ident || 'zzz'; vb = b.ident || 'zzz'; }
      else if (k === 'groups') { va = a.groups.length; vb = b.groups.length; }
      else if (k === 'state') { va = (changed[a.ident] ? 2 : a.dbGroups ? 1 : 0); vb = (changed[b.ident] ? 2 : b.dbGroups ? 1 : 0); }
      else { va = String(a.name).toLowerCase(); vb = String(b.name).toLowerCase(); }
      return (va > vb ? 1 : va < vb ? -1 : 0) * dir;
    });
    return out;
  }

  /* ---------- команды ---------- */
  function cmdRead() {
    var s = S();
    return 'docker exec ' + s.container + " pihole-FTL sqlite3 -separator '|' /etc/pihole/gravity.db " +
      '"SELECT \'G\', name, enabled, IFNULL(description,\'\') FROM [group] ' +
      "UNION ALL SELECT 'C', c.ip, IFNULL(c.comment,''), IFNULL(g.name,'') " +
      'FROM client c LEFT JOIN client_by_group cg ON cg.client_id=c.id ' +
      'LEFT JOIN [group] g ON g.id=cg.group_id ORDER BY 1,2;"';
  }
  function cmdApply(noGravity) {
    var s = S();
    return 'docker exec ' + s.container + ' sh ' + s.containerPath + '/apply.sh' + (noGravity ? ' --no-gravity' : '');
  }
  function cmdRun() { return 'sh ' + S().nasPath.replace(/\/policy\/?$/, '') + '/pihole-policy.sh'; }
  function cmdStatus() {
    var s = S();
    return 'docker ps --filter name=' + s.container + ' --format "{{.Names}} {{.Status}}"; ' +
      'docker exec ' + s.container + ' pihole -v; ' +
      'docker exec ' + s.container + ' ls -la ' + s.containerPath;
  }

  /* ---------- тексты политики ---------- */
  function lines(txt) {
    return String(txt || '').split(/\r?\n/).map(function (x) { return x.trim(); })
      .filter(function (x) { return x && x.charAt(0) !== '#'; });
  }
  function groupsText() {
    var out = ['# GeoConf · группы: имя|включена|описание'];
    S().groups.forEach(function (g) {
      if (g.name === 'Default') return;
      out.push(g.name + '|' + (g.enabled ? 1 : 0) + '|' + String(g.description || '').replace(/[|\r\n]/g, ' '));
    });
    return out.join('\n') + '\n';
  }
  function clientsText() {
    var s = S(), keys = Object.keys(s.clients);
    keys.sort(function (a, b) { return String(s.clients[a].name).localeCompare(String(s.clients[b].name), 'ru'); });
    var out = ['# GeoConf · клиенты: идентификатор|комментарий|группы через запятую'];
    keys.forEach(function (k) {
      out.push(k + '|' + String(s.clients[k].name).replace(/[|\r\n]/g, ' ') + '|' + s.clients[k].groups.join(','));
    });
    return out.join('\n') + '\n';
  }
  function domainText(kind, title) {
    var arr = lines(S().lists[kind]);
    return '# GeoConf · ' + title + '\n' + (arr.length ? arr.join('\n') + '\n' : '');
  }
  function policyFiles() {
    var s = S();
    var f = [
      { n: 'groups.txt', t: groupsText(), d: 'группы фильтрации' },
      { n: 'clients.txt', t: clientsText(), d: 'клиенты и их группы' }
    ];
    if (s.includeLists) {
      f.push({ n: 'adlists.txt', t: domainText('adlists', 'URL блокировочных списков'), d: 'блокировочные списки' });
      f.push({ n: 'allow-exact.txt', t: domainText('allowExact', 'точные разрешения'), d: 'разрешения' });
      f.push({ n: 'deny-exact.txt', t: domainText('denyExact', 'точные запреты'), d: 'запреты' });
      f.push({ n: 'allow-regex.txt', t: domainText('allowRegex', 'regex-разрешения'), d: 'regex-разрешения' });
      f.push({ n: 'deny-regex.txt', t: domainText('denyRegex', 'regex-запреты'), d: 'regex-запреты' });
    }
    return f;
  }

  /* ---------- скрипты ---------- */
  function applyScript() {
    return `#!/bin/sh
# GeoConf · применение политики. Схема базы определяется на месте.
set -e
DB=/etc/pihole/gravity.db
SRC=/policy
GRAVITY=1
[ "$1" = "--no-gravity" ] && GRAVITY=0
[ -f "$DB" ] || { echo "Нет $DB"; exit 1; }

Q()    { pihole-FTL sqlite3 "$DB" "$1"; }
cols() { Q "PRAGMA table_info($1);" | cut -d'|' -f2; }
pick() {
  _l="$1"; shift
  for _c in "$@"; do
    if printf '%s\\n' "$_l" | grep -qx "$_c"; then printf '%s' "$_c"; return 0; fi
  done
  return 1
}

CL=$(cols client)
CC=$(pick "$CL" ip client address client_ip hwaddr mac) || CC=""
CM=$(pick "$CL" comment description) || CM=""
[ -n "$CC" ] || { echo "Не опознал колонку идентификатора клиента"; exit 1; }
echo "Идентификатор клиента: $CC"

STAMP=$(date +%Y%m%d-%H%M%S)
cp "$DB" "$DB.bak-$STAMP"
echo "Резервная копия базы: $DB.bak-$STAMP"

SQL=$(mktemp)
esc()  { printf '%s' "$1" | sed "s/'/''/g"; }
line() { printf '%s\\n' "$1" >> "$SQL"; }

line "BEGIN;"

if [ -f "$SRC/groups.txt" ]; then
  tr -d '\\r' < "$SRC/groups.txt" | while IFS='|' read -r n en de; do
    case "$n" in ''|'#'*) continue;; esac
    EN="$en"; [ -n "$EN" ] || EN=1
    line "INSERT INTO [group] (name,enabled,description) SELECT '$(esc "$n")',$EN,'$(esc "$de")' WHERE NOT EXISTS (SELECT 1 FROM [group] WHERE name='$(esc "$n")');"
    line "UPDATE [group] SET enabled=$EN WHERE name='$(esc "$n")';"
  done
fi

if [ -f "$SRC/adlists.txt" ]; then
  tr -d '\\r' < "$SRC/adlists.txt" | while IFS= read -r a; do
    case "$a" in ''|'#'*) continue;; esac
    line "INSERT OR IGNORE INTO adlist (address,enabled,comment) VALUES ('$(esc "$a")',1,'GeoConf');"
    line "INSERT OR IGNORE INTO adlist_by_group (adlist_id,group_id) SELECT a.id,g.id FROM adlist a,[group] g WHERE a.address='$(esc "$a")' AND g.name='Default';"
  done
fi

for pair in 0:allow-exact.txt 1:deny-exact.txt 2:allow-regex.txt 3:deny-regex.txt; do
  T=$(printf '%s' "$pair" | cut -d: -f1)
  F=$(printf '%s' "$pair" | cut -d: -f2)
  [ -f "$SRC/$F" ] || continue
  tr -d '\\r' < "$SRC/$F" | while IFS= read -r d; do
    case "$d" in ''|'#'*) continue;; esac
    line "INSERT OR IGNORE INTO domainlist (type,domain,enabled,comment) VALUES ($T,'$(esc "$d")',1,'GeoConf');"
    line "INSERT OR IGNORE INTO domainlist_by_group (domainlist_id,group_id) SELECT d.id,g.id FROM domainlist d,[group] g WHERE d.type=$T AND d.domain='$(esc "$d")' AND g.name='Default';"
  done
done

if [ -f "$SRC/clients.txt" ]; then
  tr -d '\\r' < "$SRC/clients.txt" | while IFS='|' read -r c cm gs; do
    case "$c" in ''|'#'*) continue;; esac
    line "INSERT INTO client ($CC) SELECT '$(esc "$c")' WHERE NOT EXISTS (SELECT 1 FROM client WHERE $CC='$(esc "$c")');"
    if [ -n "$CM" ]; then
      line "UPDATE client SET $CM='$(esc "$cm")' WHERE $CC='$(esc "$c")';"
    fi
    line "DELETE FROM client_by_group WHERE client_id=(SELECT id FROM client WHERE $CC='$(esc "$c")');"
    printf '%s' "$gs" | tr ',' '\\n' | while IFS= read -r g; do
      [ -z "$g" ] && continue
      line "INSERT OR IGNORE INTO client_by_group (client_id,group_id) SELECT c.id,gg.id FROM client c,[group] gg WHERE c.$CC='$(esc "$c")' AND gg.name='$(esc "$g")';"
    done
  done
fi

line "COMMIT;"
pihole-FTL sqlite3 "$DB" < "$SQL"
rm -f "$SQL"

echo "--- состав базы ---"
Q "SELECT 'группы: '||COUNT(*) FROM [group]; SELECT 'клиенты: '||COUNT(*) FROM client; SELECT 'связей клиент-группа: '||COUNT(*) FROM client_by_group;"

if [ "$GRAVITY" = "1" ]; then
  echo "--- пересборка gravity ---"
  pihole -g
fi
echo "Готово."
`;
  }

  function readScript() {
    return `#!/bin/sh
# GeoConf · чтение групп и клиентов. Формат строк: G|... и C|...
DB=/etc/pihole/gravity.db
[ -f "$DB" ] || { echo "# НЕТ БАЗЫ $DB"; exit 1; }
Q()    { pihole-FTL sqlite3 -separator '|' "$DB" "$1" 2>/dev/null; }
cols() { Q "PRAGMA table_info($1);" | cut -d'|' -f2; }
pick() {
  _l="$1"; shift
  for _c in "$@"; do
    if printf '%s\\n' "$_l" | grep -qx "$_c"; then printf '%s' "$_c"; return 0; fi
  done
  return 1
}
CL=$(cols client)
CC=$(pick "$CL" ip client address client_ip hwaddr mac) || CC=""
CM=$(pick "$CL" comment description) || CM=""
if [ -n "$CM" ]; then CEX="IFNULL(c.$CM,'')"; else CEX="''"; fi
printf '# схема client: %s\\n' "$(printf '%s' "$CL" | tr '\\n' ' ')"
Q "SELECT 'G', name, enabled, IFNULL(description,'') FROM [group] ORDER BY 2;"
if [ -n "$CC" ]; then
  Q "SELECT 'C', c.$CC, $CEX, IFNULL(g.name,'') FROM client c LEFT JOIN client_by_group cg ON cg.client_id=c.id LEFT JOIN [group] g ON g.id=cg.group_id ORDER BY 2,4;"
else
  echo "# не опознал колонку клиента"
fi
`;
  }

  function cmt(s) { return String(s == null ? '' : s).replace(/["\r\n]/g, ' ').slice(0, 160); }
  function sqlLit(s) { return "'" + String(s == null ? '' : s).replace(/'/g, "''") + "'"; }

  function bundleScript() {
    var s = S(), f = policyFiles(), p = plan();
    var L = [];
    L.push('#!/bin/sh');
    L.push('# GeoConf · набор политики Pi-hole');
    L.push('# Проект: ' + cmt(GC.P.meta.name) + '   ' + new Date().toLocaleString('ru-RU'));
    L.push('# Запуск на NAS под root:  sh pihole-policy.sh');
    L.push('# Сам раскладывает apply.sh, read.sh и файлы политики, затем применяет их.');
    L.push('# Изменений в плане: ' + p.ops.length + '. Базы доменов не трогаются' + (s.includeLists ? ' (кроме включённых)' : '') + '.');
    L.push('set -e');
    L.push('CONTAINER="' + s.container + '"');
    L.push('POLICY_DIR="' + s.nasPath + '"');
    L.push('IN_PATH="' + s.containerPath + '"');
    L.push('APPLY=1');
    L.push('GRAVITY_ARG=""');
    L.push('');
    L.push('command -v docker >/dev/null 2>&1 || { echo "docker не найден"; exit 1; }');
    L.push('docker inspect "$CONTAINER" >/dev/null 2>&1 || { echo "Контейнер $CONTAINER не найден"; exit 1; }');
    L.push('[ "$(docker inspect -f \'{{.State.Running}}\' "$CONTAINER")" = "true" ] || { echo "Контейнер не запущен"; exit 1; }');
    L.push('mkdir -p "$POLICY_DIR"');
    L.push('docker exec "$CONTAINER" test -d "$IN_PATH" || { echo "Папка $IN_PATH не видна внутри контейнера."; echo "Значит $POLICY_DIR не проброшена. Проверьте монтирование тома."; exit 1; }');
    L.push('STAMP=$(date +%Y%m%d-%H%M%S)');
    L.push('for f in apply.sh read.sh groups.txt clients.txt adlists.txt allow-exact.txt deny-exact.txt allow-regex.txt deny-regex.txt; do');
    L.push('  [ -f "$POLICY_DIR/$f" ] && cp "$POLICY_DIR/$f" "$POLICY_DIR/$f.bak-$STAMP"');
    L.push('done');
    L.push('echo "Резервные копии прежних файлов: *.bak-$STAMP"');
    L.push('');
    [{ n: 'apply.sh', t: applyScript(), d: 'применение' }, { n: 'read.sh', t: readScript(), d: 'чтение' }]
      .concat(f).forEach(function (x) {
        var tag = 'GEO_' + x.n.replace(/[^A-Za-z0-9]/g, '_').toUpperCase() + '_EOF';
        L.push('cat > "$POLICY_DIR/' + x.n + '" <<\'' + tag + '\'');
        x.t.replace(/\n$/, '').split('\n').forEach(function (ln) { L.push(ln); });
        L.push(tag);
        if (/\.sh$/.test(x.n)) L.push('chmod 755 "$POLICY_DIR/' + x.n + '"');
        L.push('echo "  записан ' + x.n + ' (' + x.d + ')"');
        L.push('');
      });
    L.push('if [ "$APPLY" = "1" ]; then');
    L.push('  echo "--- применяю внутри контейнера ---"');
    L.push('  docker exec "$CONTAINER" sh "$IN_PATH/apply.sh" $GRAVITY_ARG');
    L.push('else');
    L.push('  echo "Файлы разложены. Применить вручную:"');
    L.push('  echo "  docker exec $CONTAINER sh $IN_PATH/apply.sh"');
    L.push('fi');
    L.push('');
    L.push('echo "--- текущее состояние (вставьте в конструктор) ---"');
    L.push('docker exec "$CONTAINER" sh "$IN_PATH/read.sh"');
    return L.join('\n') + '\n';
  }

  function standaloneScript() {
    var s = S(), keys = Object.keys(s.clients), gset = {};
    s.groups.forEach(function (g) { if (g.name !== 'Default') gset[g.name] = g; });
    keys.forEach(function (k) { s.clients[k].groups.forEach(function (g) { if (!gset[g]) gset[g] = { name: g, enabled: true, description: 'GeoConf' }; }); });
    var sql = ['BEGIN;'];
    Object.keys(gset).forEach(function (g) {
      sql.push('INSERT INTO [group] (name,enabled,description) SELECT ' + sqlLit(g) + ',' + (gset[g].enabled ? 1 : 0) + ',' + sqlLit(gset[g].description || 'GeoConf') +
        ' WHERE NOT EXISTS (SELECT 1 FROM [group] WHERE name=' + sqlLit(g) + ');');
    });
    keys.forEach(function (k) {
      var r = s.clients[k];
      sql.push('INSERT INTO client (ip,comment) SELECT ' + sqlLit(k) + ',' + sqlLit(r.name) + ' WHERE NOT EXISTS (SELECT 1 FROM client WHERE ip=' + sqlLit(k) + ');');
      sql.push('UPDATE client SET comment=' + sqlLit(r.name) + ' WHERE ip=' + sqlLit(k) + ';');
      sql.push('DELETE FROM client_by_group WHERE client_id=(SELECT id FROM client WHERE ip=' + sqlLit(k) + ');');
      r.groups.forEach(function (g) {
        sql.push('INSERT OR IGNORE INTO client_by_group (client_id,group_id) SELECT c.id,gg.id FROM client c,[group] gg WHERE c.ip=' + sqlLit(k) + ' AND gg.name=' + sqlLit(g) + ';');
      });
    });
    sql.push('COMMIT;');
    return '#!/bin/sh\n' +
      '# GeoConf · автономное применение. Запускать на самом хосте Pi-hole.\n' +
      '# Проект: ' + cmt(GC.P.meta.name) + '\n' +
      'set -e\nDB=/etc/pihole/gravity.db\n' +
      '[ -f "$DB" ] || { echo "Нет $DB"; exit 1; }\n' +
      'cp "$DB" "$DB.bak-$(date +%Y%m%d-%H%M%S)"\n' +
      'SQL=$(mktemp)\ncat > "$SQL" <<\'SQL\'\n' + sql.join('\n') + '\nSQL\n' +
      'pihole-FTL sqlite3 "$DB" < "$SQL"\nrm -f "$SQL"\npihole -g\n';
  }

  function routerDNS() {
    var st = GC.P.settings, ph = st.pihole, net = st.officeNet;
    return `# GeoConf · чтобы группы Pi-hole нельзя было обойти чужим DNS
/ip firewall nat
add chain=dstnat action=dst-nat src-address=${net} src-address!=${ph} dst-address!=${ph} protocol=udp dst-port=53 to-addresses=${ph} comment="[DNS] UDP/53 через Pi-hole"
add chain=dstnat action=dst-nat src-address=${net} src-address!=${ph} dst-address!=${ph} protocol=tcp dst-port=53 to-addresses=${ph} comment="[DNS] TCP/53 через Pi-hole"
/ip firewall filter
add chain=forward action=drop src-address=${net} src-address!=${ph} dst-address!=${ph} protocol=udp dst-port=853 comment="[DNS] запрет DoT"
add chain=forward action=drop src-address=${net} src-address!=${ph} dst-address!=${ph} protocol=tcp dst-port=853 comment="[DNS] запрет DoT"
# DoH (443) закрывается блокировкой DoH-хостов в Pi-hole и политиками на станциях.
`;
  }

  function csvExport() {
    var out = [['Клиент', 'Идентификатор', 'Тип', 'Группы', 'Группы в базе', 'Состояние']];
    var p = plan(), by = {};
    p.ops.forEach(function (o) { by[o.ident] = o; });
    rows().forEach(function (r) {
      if (!r.managed) return;
      var op = by[r.ident];
      out.push([r.name, r.ident, r.mode === 'mac' ? 'MAC' : 'IP', r.groups.join(' '),
        (r.dbGroups || []).join(' '),
        op ? (op.kind === 'add' ? 'новый' : op.kind === 'del' ? 'снять группы' : 'изменить') : 'без изменений']);
    });
    return u.csv(out);
  }

  function files() {
    var out = [
      { n: 'pihole-policy.sh', t: 'Готовый набор: разложить и применить', g: bundleScript },
      { n: 'apply.sh', t: 'Скрипт применения для папки политики', g: applyScript },
      { n: 'read.sh', t: 'Скрипт чтения для папки политики', g: readScript },
      { n: 'pihole-standalone.sh', t: 'Автономный скрипт для хоста Pi-hole', g: standaloneScript }
    ];
    policyFiles().forEach(function (f) {
      out.push({ n: f.n, t: 'Файл политики · ' + f.d, g: function () { return f.t; } });
    });
    out.push({ n: 'router-dns.rsc', t: 'Правила роутера против обхода DNS', g: routerDNS });
    out.push({ n: 'pihole-assignments.csv', t: 'Назначения для Excel', g: csvExport });
    out.push({ n: 'pihole-state.json', t: 'Состояние вкладки', g: function () { return JSON.stringify(S(), null, 2); } });
    return out;
  }

  /* ---------- справка ---------- */
  function help() {
    var s = S();
    return [
      {
        n: 1, t: 'Прочитать, что уже есть в Pi-hole',
        d: 'Скопируйте команду, выполните её на NAS под root, весь вывод вставьте в окно «Прочитать». Придут группы и клиенты; MAC и IP сопоставятся с устройствами проекта.',
        cmd: cmdRead()
      },
      {
        n: 2, t: 'Завести группы',
        d: 'Кнопка «Группы» → поле «Добавить списком». Одна строка — одна группа. Можно сразу с описанием: имя|1|описание. Существующие группы не дублируются.',
        cmd: ''
      },
      {
        n: 3, t: 'Назначить группы клиентам',
        d: 'Отметьте нужные строки галочками → «Группы для выбранных» → отметьте любое количество групп → Добавить, Заменить или Снять эти. Можно и по одной строке: клик по названию группы в столбце «Назначить».',
        cmd: ''
      },
      {
        n: 4, t: 'Получить и запустить скрипт',
        d: '«Собрать скрипт» скачает pihole-policy.sh. Положите его на NAS (например в ' + s.nasPath.replace(/\/policy\/?$/, '') + ') и запустите. Скрипт сам создаст apply.sh и read.sh в папке политики, разложит groups.txt и clients.txt, сделает резервные копии и применит изменения внутри контейнера. Руками в контейнер ничего класть не нужно.',
        cmd: cmdRun()
      },
      {
        n: 5, t: 'Проверить результат',
        d: 'Скрипт в конце сам печатает текущее состояние — вставьте этот вывод в «Прочитать». План изменений должен стать пустым. Если что-то не так, поправьте назначения и соберите скрипт заново: он идемпотентен.',
        cmd: cmdRead()
      }
    ];
  }

  /* ---------- публикация API: до любых обёрток ---------- */
  GC.ph = {
    S: S, macKey: macKey, identKey: identKey, isMacIdent: isMacIdent,
    piholeNet: piholeNet, sameL2: sameL2, deviceIdent: deviceIdent, devMode: devMode, matchDevice: matchDevice,
    groupNames: groupNames, hasGroup: hasGroup, addGroup: addGroup, addGroupsText: addGroupsText,
    renameGroup: renameGroup, removeGroup: removeGroup, groupUsage: groupUsage,
    ensureClient: ensureClient, toggleGroup: toggleGroup, applyGroups: applyGroups, dropClient: dropClient,
    parseRead: parseRead, rows: rows, plan: plan,
    cmdRead: cmdRead, cmdApply: cmdApply, cmdRun: cmdRun, cmdStatus: cmdStatus,
    policyFiles: policyFiles, applyScript: applyScript, readScript: readScript,
    bundleScript: bundleScript, standaloneScript: standaloneScript, routerDNS: routerDNS,
    csvExport: csvExport, files: files, help: help
  };

  /* ---------- вкладка ---------- */
  try {
    var TAB = {
      k: 'pihole', n: 'Pi-hole', count: 'pihole',
      ic: '<circle cx="12" cy="12" r="9"/><path d="M8 10h8M8 14h5"/><circle cx="16.5" cy="14.5" r="1.4"/>'
    };
    if (GC.model && GC.model.TABS && !GC.model.TABS.some(function (t) { return t.k === 'pihole'; })) {
      var at = GC.model.TABS.findIndex(function (t) { return t.k === 'export'; });
      GC.model.TABS.splice(at < 0 ? GC.model.TABS.length : at, 0, TAB);
    }
  } catch (e) { console.error('pihole: вкладка не зарегистрирована', e); }

  /* ---------- балуны ---------- */
  try {
    if (GC.data && GC.data.staticMeta && !GC.data._phWrapped) {
      var origMeta = GC.data.staticMeta;
      GC.data.staticMeta = function (id) {
        var own = {
          'ph:ident': {
            title: 'Идентификатор клиента', kind: 'Pi-hole', color: 'var(--cyan)',
            desc: 'Чем Pi-hole узнаёт устройство. В базе это колонка client.ip, но лежит там и MAC. MAC виден только в одной подсети с Pi-hole, IP — всегда.',
            rows: [['MAC', 'ARP, только своя подсеть'], ['IP', 'нужна резервация DHCP'], ['Колонка базы', 'client.ip'], ['Формат', 'AA:BB:CC:DD:EE:FF']],
            note: 'Для цеха, гостей и VPN выбирайте IP.'
          },
          'ph:l2': {
            title: 'MAC не виден Pi-hole', kind: 'ограничение', color: 'var(--amber)',
            desc: 'ARP не проходит через маршрутизатор: устройство из другой подсети опознаётся только по IP.',
            rows: [['Подсеть Pi-hole', piholeNet()], ['Решение', 'переключить идентификатор на IP']],
            note: 'Это физика L2, а не ошибка настроек.'
          },
          'ph:files': {
            title: 'Обмен только файлами', kind: 'режим', color: 'var(--lime)',
            desc: 'Конструктор не ходит в Pi-hole по сети. Он читает вывод скрипта и отдаёт готовый скрипт, который сам раскладывает файлы и применяет их.',
            rows: [['Чтение', 'команда на NAS → вставить вывод'], ['Запись', 'pihole-policy.sh → запустить на NAS'], ['Повтор', 'идемпотентно, с резервными копиями']],
            note: 'Ни пароля, ни прокси, ни CORS.'
          },
          'ph:group': {
            title: 'Группа фильтрации', kind: 'Pi-hole', color: 'var(--lime)',
            desc: 'Группа связывает наборы блокировок с клиентами. Клиент без групп фильтруется группой Default.',
            rows: [['Default', 'применяется, если групп нет'], ['Снятие групп', 'клиент остаётся, фильтр по Default'], ['Создание', 'скрипт создаёт отсутствующие группы']],
            note: 'Конструктор назначает клиентов; списки блокировок правятся в самом Pi-hole.'
          },
          'ph:plan': {
            title: 'План изменений', kind: 'проверка', color: 'var(--cyan)',
            desc: 'Разница между прочитанным из базы и назначенным в конструкторе. В скрипт попадает только она.',
            rows: [['новый', 'клиента нет в базе'], ['изменить', 'набор групп отличается'], ['снять', 'назначено пусто']],
            note: 'Без чтения план строится по всем назначениям — это нормально для первого раза.'
          }
        };
        return own[id] || origMeta(id);
      };
      GC.data._phWrapped = true;
    }
  } catch (e) { console.error('pihole: балуны не подключены', e); }

  /* ---------- схема ---------- */
  try {
    if (GC.gen && GC.gen.DIAGS) {
      GC.gen.DIAGS.pihole = {
        n: 'Pi-hole: путь назначения',
        f: function () {
          var s = S() || {};
          return [
            'flowchart TB',
            '  DEV["Устройства проекта"] --> PICK["Отбор клиентов"]',
            '  GRP["Группы: списком или по одной"] --> ASSIGN',
            '  PICK --> ASSIGN["Назначение групп"]',
            '  ASSIGN --> PLAN["План изменений"]',
            '  PLAN --> BUNDLE["pihole-policy.sh"]',
            '  BUNDLE --> NAS["NAS: ' + (s.nasPath || '/policy') + '<br/>apply.sh · read.sh · groups.txt · clients.txt"]',
            '  NAS --> APPLY["docker exec ' + (s.container || 'pihole6') + '<br/>sh /policy/apply.sh"]',
            '  APPLY --> DB["gravity.db<br/>client.ip · group · client_by_group"]',
            '  DB --> GRAV["pihole -g"]',
            '  GRAV --> CLI["Клиент получает фильтр своей группы"]',
            '  DB --> READ["read.sh"]',
            '  READ -->|"вставить вывод"| MATCH["Сопоставление по MAC и IP"]',
            '  MATCH --> DEV',
            '  MATCH -.->|"нет устройства"| UNK["Строка только из базы"]',
            '  classDef ok fill:#14332A,stroke:#A3E635,color:#E6F5EA',
            '  classDef mid fill:#3A2A0C,stroke:#F59E0B,color:#F5E9D8',
            '  class DB,GRAV,CLI ok',
            '  class UNK mid'
          ].join('\n');
        }
      };
    }
  } catch (e) { console.error('pihole: схема не добавлена', e); }

  /* ---------- оформление вкладки: без правой панели, свой счётчик ---------- */
  function installChrome() {
    if (!GC.ui || !GC.ui.renderRail || !GC.ui.renderTabs || GC.ui._phChrome) return false;
    var prevRail = GC.ui.renderRail;
    GC.ui.renderRail = function () {
      var rail = u.$('#rail');
      if (GC.P && GC.P.ui.tab === 'pihole') {
        document.documentElement.classList.add('norail');
        if (rail) { rail.innerHTML = ''; rail.style.display = 'none'; }
        return;
      }
      prevRail();
    };
    var prevTabs = GC.ui.renderTabs;
    GC.ui.renderTabs = function () {
      prevTabs();
      if (!GC.P) return;
      var tab = u.$('#tabs .tab[data-tab="pihole"]');
      if (!tab) return;
      var c = tab.querySelector('.tcount');
      if (!c) { c = document.createElement('span'); c.className = 'tcount'; tab.appendChild(c); }
      var s = S();
      c.textContent = s ? Object.keys(s.clients).length : 0;
    };
    GC.ui._phChrome = true;
    return true;
  }
  if (!installChrome()) document.addEventListener('DOMContentLoaded', installChrome);
})();