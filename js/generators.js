(function () {
  'use strict';
  var u = GC.u, d = GC.d;
  var g = {};

  function cq(s) { return '"' + String(s == null ? '' : s).replace(/["\\]/g, "'") + '"'; }
  function cmt(s) { return String(s == null ? '' : s).replace(/["\r\n]/g, ' ').slice(0, 180); }
  function safeName(s) { return String(s).replace(/[^\wА-Яа-яЁё\-]/g, '_'); }

  function hdr(title, extra) {
    var m = GC.P.meta;
    var L = [
      '# ===========================================================',
      '# ' + title,
      '# Проект: ' + cmt(m.name),
      '# Объект: ' + cmt(m.site),
      '# Автор: ' + cmt(m.author) + '   Сформировано: ' + new Date().toLocaleString('ru-RU'),
      '# Генератор: GeoConf. Управление политиками — через списки.'
    ];
    (extra || []).forEach(function (x) { L.push('# ' + cmt(x)); });
    L.push('# ===========================================================', '');
    return L.join('\n');
  }

  g.main = function () {
    var S = GC.P.settings, L = [];
    L.push(hdr('GeoMain · RB951G-2HnD · основной роутер', [
      'ПРИМЕНЕНИЕ: WinBox по MAC (не по IP!), затем /import file=geo_main.rsc',
      'ПЕРЕД ИМПОРТОМ: /system backup save name=pre-migration и /export file=pre-migration',
      'WAN-адрес и дефолтный маршрут этим файлом НЕ меняются.',
      'Страховка: планировщик с /system backup load name=pre-migration через 20 минут',
      '', cmt(GC.P.meta.desc)
    ]));

    L.push('# ---------- НАСТРОЙКИ ----------');
    L.push(':local OfficeSSID ' + cq(S.officeSsid));
    L.push(':local OfficePass ' + cq(S.officePass));
    L.push(':local GuestSSID ' + cq(S.guestSsid));
    L.push(':local GuestPass ' + cq(S.guestPass));
    L.push(':local IpsecSecret ' + cq(S.ipsec));
    L.push(':local IspDNS1 ' + cq(S.dns1));
    L.push(':local IspDNS2 ' + cq(S.dns2));
    L.push(':local Pihole ' + cq(S.pihole));
    L.push(':local WanIf ' + cq(S.wanIf));
    L.push(':local RootDown ' + cq(d.rootDown() + 'M'));
    L.push(':local RootUp ' + cq(d.rootUp() + 'M'));
    L.push('');

    L.push('# ---------- 0. ДОСТУП ПО MAC (сначала) ----------');
    L.push('/interface list add name=MAC-ACCESS comment="MAC-WinBox rescue"');
    L.push('/interface list add name=INTERNAL comment="внутренние интерфейсы"');
    L.push(':foreach p in={"ether2";"ether3";"ether4";"ether5";"bridge"} do={ :do { /interface list member add interface=$p list=MAC-ACCESS } on-error={} }');
    L.push('/tool mac-server set allowed-interface-list=MAC-ACCESS');
    L.push('/tool mac-server mac-winbox set allowed-interface-list=MAC-ACCESS');
    L.push('');

    L.push('# ---------- 1. ОЧИСТКА НАСЛЕДИЯ ----------');
    [
      '/ip firewall filter remove [find]',
      '/ip firewall mangle remove [find]',
      '/ip firewall nat remove [find]',
      '/ip firewall raw remove [find]',
      '/ip firewall address-list remove [find]',
      '/queue simple remove [find]',
      '/queue tree remove [find]',
      '/ip dhcp-server lease remove [find]',
      '/ip dhcp-server network remove [find]',
      '/ip dhcp-server remove [find]',
      '/ip pool remove [find]',
      '/ip dhcp-client remove [find]',
      '/ip address remove [find where interface!="ether1"]',
      '/caps-man access-list remove [find]',
      '/caps-man provisioning remove [find]',
      '/caps-man configuration remove [find]',
      '/caps-man datapath remove [find]',
      '/caps-man security remove [find]',
      '/caps-man channel remove [find]',
      '/interface wireless access-list remove [find]',
      '/interface wireguard peers remove [find]',
      '/ppp secret remove [find]',
      '/ip dns static remove [find]'
    ].forEach(function (x) { L.push(x); });

    [

      ':do { /queue type remove [find where name~"^pcq-"] } on-error={}',
      ':do { /system scheduler remove [find where name="ban-danger"] } on-error={}',
      ':do { /queue type remove [find where name="OVPN"] } on-error={}',
      ':do { /interface wireguard remove [find where name="wg_managers"] } on-error={}',
      ':do { /interface wireless security-profiles remove [find where name="Temp"] } on-error={}',
      ':do { /ppp profile remove [find where name="for_virtDSM" or name="L2TP" or name="TestOVPN"] } on-error={}',
      ':do { /interface l2tp-server remove [find] } on-error={}',
      ':do { /interface pptp-server remove [find] } on-error={}',
      ':do { /interface pptp-server server set enabled=no } on-error={}',
      ':do { /interface ovpn-server server set enabled=no } on-error={}',
      ':do { /interface wifi cap set enabled=no } on-error={}',
      ':do { /routing ospf area remove [find] } on-error={}',
      ':do { /routing ospf instance remove [find] } on-error={}',
      ':do { /routing bgp template set default disabled=yes } on-error={}',
      ':do { /routing bfd configuration remove [find] } on-error={}',
      ':do { /routing table remove [find where name="wg_mark_vps" or name="VPN_Traffic"] } on-error={}',
      ':do { /system logging remove [find] } on-error={}',
      ':do { /system logging action set 3 remote=0.0.0.0 } on-error={}',
      ':do { /ip smb set enabled=no } on-error={}',
      ':do { /tool graphing interface remove [find] } on-error={}',
      ':do { /tool graphing queue remove [find] } on-error={}',
      ':do { /tool graphing resource remove [find] } on-error={}',
      ':do { /ip route remove [find where dst-address="' + S.homeNet + '"] } on-error={}',
      ':do { /ip route remove [find where dst-address="' + S.motherNet + '"] } on-error={}',
      ':do { /interface vlan remove [find where name="vlan66-CNC"] } on-error={}'
    ].forEach(function (x) { L.push(x); });
    L.push('');

    L.push('# ---------- 2. ИНТЕРФЕЙСЫ / BRIDGE ----------');
    L.push('/interface ethernet set [find default-name=ether2] name=ether2');
    L.push('/interface bridge set [find name=bridge] arp=enabled comment="[LAN] офисный bridge"');
    L.push('/interface bridge set [find name=guestWiFiBridge] arp=enabled comment="[GUEST] CAPsMAN-туннель"');
    L.push(':do { /interface bridge port remove [find where interface="ether1"] } on-error={}');
    L.push(':foreach p in={"ether2";"ether3";"ether4";"ether5"} do={ :if ([:len [/interface bridge port find where interface=$p]]=0) do={ /interface bridge port add bridge=bridge interface=$p } }');
    L.push('/interface bridge settings set use-ip-firewall=no');
    L.push('/interface vlan add name=vlan66-CNC interface=bridge vlan-id=' + S.cncVlan + ' comment="[CNC] шлюз станков поверх офисного L2"');
    L.push('/interface list member remove [find where list!="MAC-ACCESS"]');
    L.push('/interface list member');
    L.push('add interface=' + S.wanIf + ' list=WAN');
    L.push('add interface=bridge list=LAN');
    L.push('add interface=bridge list=INTERNAL');
    L.push('add interface=vlan66-CNC list=INTERNAL');
    L.push('add interface=guestWiFiBridge list=INTERNAL');
    L.push('add interface=bridge list=discover');
    L.push('add interface=wg_geo_income list=VPN');
    L.push('/ip neighbor discovery-settings set discover-interface-list=INTERNAL');
    L.push('/ip settings set tcp-syncookies=yes send-redirects=no');
    L.push('/ip firewall connection tracking set udp-timeout=30s');
    L.push(':do { /interface list add name=MAC-ACCESS comment="MAC-WinBox rescue" } on-error={}');
    L.push(':do { /interface list add name=INTERNAL comment="внутренние интерфейсы" } on-error={}');
    L.push('');

    L.push('# ---------- 3. АДРЕСАЦИЯ / DHCP ----------');
    L.push('/ip address');
    L.push('add address=' + S.officeGw + '/24 interface=bridge comment="[LAN] офис"');
    L.push('add address=' + S.cncGw + '/24 interface=vlan66-CNC comment="[CNC] станки"');
    L.push('add address=' + S.guestGw + '/24 interface=guestWiFiBridge comment="[GUEST] гости"');
    L.push('add address=' + S.wgGw + '/24 interface=wg_geo_income comment="[VPN] офис + сайт-ту-сайт"');
    L.push('add address=' + S.trGw + '/24 interface=wg_transit comment="[VPN] транзит"');
    if (GC.P.migration.on && GC.P.migration.mode === 'B') {
      L.push('add address=' + S.legacyGw + '/24 interface=bridge comment="MIGRATION legacy ' + S.legacyNet + '"');
    }
    L.push('', '/ip pool');
    L.push('add name=pool_office ranges=' + S.dhcpFrom + '-' + S.dhcpTo);
    L.push('add name=pool_cnc ranges=' + S.cncFrom + '-' + S.cncTo);
    L.push('add name=pool_guest ranges=' + S.guestFrom + '-' + S.guestTo);
    L.push('add name=pool_l2tp ranges=' + S.l2tpFrom + '-' + S.l2tpTo);
    L.push('', '/ip dhcp-server');
    L.push('add name=dhcp_office interface=bridge address-pool=pool_office add-arp=yes lease-time=' + S.lease + ' comment="[LAN]"');
    L.push('add name=dhcp_cnc interface=vlan66-CNC address-pool=pool_cnc add-arp=yes lease-time=8h comment="[CNC]"');
    L.push('add name=dhcp_guest interface=guestWiFiBridge address-pool=pool_guest lease-time=30m comment="[GUEST]"');
    L.push('', '/ip dhcp-server network');
    L.push('add address=' + S.officeNet + ' gateway=' + S.officeGw + ' dns-server=$Pihole comment="[LAN]"');
    L.push('add address=' + S.cncNet + ' gateway=' + S.cncGw + ' dns-server=' + S.cncGw + ' comment="[CNC]"');
    L.push('add address=' + S.guestNet + ' gateway=' + S.guestGw + ' dns-server=' + S.guestGw + ' comment="[GUEST]"');
    L.push('', '/ip dns set servers=$Pihole allow-remote-requests=yes cache-size=4096KiB');
    L.push('/ip dns static');
    L.push('add name=router.lan address=' + S.officeGw + ' type=A');
    GC.P.devices.filter(function (x) { return /1С|1C/i.test(x.name) && u.isIP(x.ip); })
      .forEach(function (x) { L.push('add name=1C address=' + x.ip + ' type=A'); });

    L.push('', '/ip dhcp-server lease');
    GC.P.devices.filter(function (x) { return x.dhcp === 'reserve' && u.isIP(x.ip) && u.isMac(x.mac); })
      .forEach(function (x) {
        var srv = d.segOf(x.ip) === 'cnc' ? 'dhcp_cnc' : 'dhcp_office';
        L.push('add server=' + srv + ' address=' + x.ip + ' mac-address=' + x.mac.toUpperCase() + ' comment=' + cq(cmt(x.name)));
      });
    GC.P.wifi.filter(function (w) {
      if (!u.isIP(w.ip) || !u.isMac(w.mac)) return false;
      return !GC.P.devices.some(function (x) { return String(x.mac).toUpperCase() === w.mac.toUpperCase(); });
    }).forEach(function (w) {
      L.push('add server=dhcp_office address=' + w.ip + ' mac-address=' + w.mac.toUpperCase() + ' comment=' + cq(cmt('Wi-Fi: ' + w.owner)));
    });

    L.push('', '# ---------- 4. СПИСКИ УПРАВЛЕНИЯ ----------', '/ip firewall address-list');
    d.listNames().forEach(function (n) {
      var e = d.effList(n);
      if (!e.length) return;
      L.push('# ' + n + ' — ' + cmt(d.listDef(n).d));
      e.forEach(function (x) {
        L.push('add list=' + n + ' address=' + x.v + ' comment=' + cq(cmt(x.n || '')));
      });
    });

    L.push('', '# ---------- 5. FIREWALL · INPUT ----------', '/ip firewall filter');
    [
      'add chain=input action=accept connection-state=established,related,untracked comment="[IN] established"',
      'add chain=input action=drop connection-state=invalid comment="[IN] invalid"',
      'add chain=input action=accept protocol=icmp limit=50/5s,2:packet comment="[IN] ICMP"',
      'add chain=input action=accept dst-address=127.0.0.1 comment="[IN] loopback CAPsMAN"',
      'add chain=input action=accept in-interface-list=INTERNAL protocol=udp dst-port=67 comment="[IN] DHCP"',
      'add chain=input action=accept src-address=' + S.guestNet + ' protocol=udp dst-port=53 comment="[IN] DNS гости"',
      'add chain=input action=accept src-address=' + S.guestNet + ' protocol=tcp dst-port=53 comment="[IN] DNS гости tcp"',
      'add chain=input action=accept src-address=' + S.cncNet + ' protocol=udp dst-port=53 comment="[IN] DNS станки"',
      'add chain=input action=accept src-address=' + S.cncNet + ' protocol=tcp dst-port=53 comment="[IN] DNS станки tcp"',
      'add chain=input action=accept src-address=' + S.cncNet + ' protocol=icmp comment="[IN] ping станки"',
      'add chain=input action=drop src-address=' + S.guestNet + ' comment="[IN] гостям больше ничего"',
      'add chain=input action=drop src-address=' + S.cncNet + ' comment="[IN] станкам больше ничего"',
      'add chain=input action=drop src-address=' + S.trNet + ' comment="[IN] транзит без доступа к роутеру"',
      'add chain=input action=accept src-address=' + S.officeNet + ' comment="[IN] офис полный доступ"',
      'add chain=input action=accept src-address=' + S.homeNet + ' comment="[IN] дом"',
      'add chain=input action=accept src-address=' + S.wgNet + ' comment="[IN] WG офис"',
      'add chain=input action=accept src-address=' + S.l2tpNet + ' protocol=tcp dst-port=8291,' + S.sshPort + ' comment="[IN] L2TP управление"',
      'add chain=input action=drop src-address=' + S.l2tpNet + ' comment="[IN] L2TP остальное запрещено"',
      'add chain=input action=accept in-interface-list=WAN protocol=udp dst-port=' + S.wgPort + ',' + S.trPort + ' comment="[IN] WireGuard"',
      'add chain=input action=accept in-interface-list=WAN protocol=udp dst-port=500,4500,1701 comment="[IN] L2TP/IPsec"',
      'add chain=input action=accept in-interface-list=WAN protocol=ipsec-esp comment="[IN] IPsec ESP"',
      'add chain=input action=drop in-interface-list=WAN comment="[IN] DROP WAN"',
      'add chain=input action=drop comment="[IN] DROP rest"'
    ].forEach(function (x) { L.push(x); });

    if (GC.P.migration.on && GC.P.migration.mode === 'B') {
      L.push(':local ip0 [/ip firewall filter find where comment="[IN] DROP rest"]');
      L.push('/ip firewall filter add chain=input action=accept src-address=' + S.legacyNet + ' protocol=udp dst-port=53 comment="MIGRATION legacy DNS" place-before=($ip0->0)');
      L.push('/ip firewall filter add chain=input action=accept src-address=' + S.legacyNet + ' protocol=tcp dst-port=53 comment="MIGRATION legacy DNS" place-before=($ip0->0)');
    }

    L.push('', '# ---------- 6. FIREWALL · FORWARD ----------');
    var FW = [
      'add chain=forward action=accept connection-state=established,related,untracked comment="[FW] established"',
      'add chain=forward action=drop connection-state=invalid comment="[FW] invalid"',
      'add chain=forward action=accept ipsec-policy=in,ipsec comment="[FW] ipsec in"',
      'add chain=forward action=accept ipsec-policy=out,ipsec comment="[FW] ipsec out"',
      'add chain=forward action=accept src-address=' + S.trNet + ' dst-address=' + S.trNet + ' comment="[FW] транзит внутри себя"',
      'add chain=forward action=drop src-address=' + S.trNet + ' comment="[FW] транзит наружу запрещён"',
      'add chain=forward action=drop src-address=' + S.guestNet + ' dst-address=' + S.officeNet + ' comment="[FW] гости в офис нельзя"',
      'add chain=forward action=drop src-address=' + S.guestNet + ' dst-address=' + S.cncNet + ' comment="[FW] гости в цех нельзя"',
      'add chain=forward action=drop src-address=' + S.guestNet + ' dst-address=192.168.0.0/16 comment="[FW] гости в приватные нельзя"',
      'add chain=forward action=drop src-address=' + S.guestNet + ' dst-address=10.0.0.0/8 comment="[FW] гости в приватные нельзя"',
      'add chain=forward action=accept src-address=' + S.guestNet + ' out-interface-list=WAN comment="[FW] гости в интернет"',
      'add chain=forward action=drop src-address=' + S.guestNet + ' comment="[FW] гости остальное запрещено"',
      'add chain=forward action=accept src-address-list=CNC_TO_LAN dst-address-list=CNC_LAN_TARGETS comment="[FW] станки к разрешённым серверам"',
      'add chain=forward action=accept src-address-list=CNC_TO_INET out-interface-list=WAN comment="[FW] станки в интернет по списку"',
      'add chain=forward action=drop src-address=' + S.cncNet + ' comment="[FW] станки остальное запрещено"',
      'add chain=forward action=accept src-address-list=OFFICE_TO_CNC dst-address=' + S.cncNet + ' comment="[FW] офис в цех по списку"',
      'add chain=forward action=drop dst-address=' + S.cncNet + ' comment="[FW] в цех больше никому"',
      'add chain=forward action=drop src-address=' + S.officeNet + ' dst-address=' + S.guestNet + ' comment="[FW] офис к гостям нельзя"',
      'add chain=forward action=accept src-address-list=VPN_LIMITED dst-address-list=VPN_ALLOWED_TARGETS comment="[FW] VPN limited к целям"',
      'add chain=forward action=drop src-address-list=VPN_LIMITED comment="[FW] VPN limited остальное запрещено"',
      'add chain=forward action=accept src-address=' + S.motherNet + ' dst-address=' + S.homeNet + ' comment="[FW] мать в дом"',
      'add chain=forward action=drop src-address=' + S.motherNet + ' comment="[FW] мать только в дом"',
      'add chain=forward action=accept src-address=' + S.homeNet + ' dst-address=' + S.officeNet + ' comment="[FW] дом в офис"'
    ];
    if (GC.P.policy.homeToMother) FW.push('add chain=forward action=accept src-address=' + S.homeNet + ' dst-address=' + S.motherNet + ' comment="[FW] дом к матери"');
    if (GC.P.policy.homeToCnc) FW.push('add chain=forward action=accept src-address=' + S.homeNet + ' dst-address=' + S.cncNet + ' comment="[FW] дом в цех"');
    FW.push('add chain=forward action=drop src-address=' + S.homeNet + ' comment="[FW] дом остальное запрещено"');
    FW.push('add chain=forward action=accept src-address=' + S.wgNet + ' dst-address=' + S.officeNet + ' comment="[FW] WG в офис"');
    FW.push('add chain=forward action=accept src-address=' + S.l2tpNet + ' dst-address=' + S.officeNet + ' comment="[FW] L2TP в офис"');
    if (GC.P.policy.vpnToWan) {
      FW.push('add chain=forward action=accept src-address=' + S.wgNet + ' out-interface-list=WAN comment="[FW] WG в интернет"');
      FW.push('add chain=forward action=accept src-address=' + S.l2tpNet + ' out-interface-list=WAN comment="[FW] L2TP в интернет"');
    }
    FW.push('add chain=forward action=drop src-address=' + S.wgNet + ' comment="[FW] WG остальное запрещено"');
    FW.push('add chain=forward action=drop src-address=' + S.l2tpNet + ' comment="[FW] L2TP остальное запрещено"');
    if (GC.P.policy.officeToHome) FW.push('add chain=forward action=accept src-address=' + S.officeNet + ' dst-address=' + S.homeNet + ' comment="[FW] офис к дому"');
    if (GC.P.policy.officeToMother) FW.push('add chain=forward action=accept src-address=' + S.officeNet + ' dst-address=' + S.motherNet + ' comment="[FW] офис к матери"');
    FW.push('add chain=forward action=drop src-address-list=No_Inets out-interface-list=WAN comment="[FW] No_Inets"');
    FW.push('add chain=forward action=accept src-address=' + S.officeNet + ' out-interface-list=WAN comment="[FW] офис в интернет"');
    if (GC.P.migration.on && GC.P.migration.mode === 'B') {
      FW.push('add chain=forward action=accept src-address=' + S.officeNet + ' dst-address=' + S.legacyNet + ' comment="MIGRATION new->legacy"');
      FW.push('add chain=forward action=accept src-address=' + S.legacyNet + ' dst-address=' + S.officeNet + ' comment="MIGRATION legacy->new"');
    }FW.push('add chain=forward action=accept in-interface-list=WAN connection-nat-state=dstnat comment="[FW] пробросы портов"');

    FW.push('add chain=forward action=drop in-interface-list=WAN connection-nat-state=!dstnat connection-state=new comment="[FW] из WAN не dstnat"');
    FW.push('add chain=forward action=drop comment="[FW] DROP rest"');
    FW.forEach(function (x) { L.push(x); });
    L.push('# Fasttrack не включаем: он обходит mangle и очереди.');

    L.push('', '# ---------- 7. NAT ----------', '/ip firewall nat');
    L.push('add chain=srcnat action=masquerade out-interface-list=WAN ipsec-policy=out,none comment="[NAT] интернет"');
    L.push('add chain=dstnat action=dst-nat dst-address=$Pihole protocol=udp dst-port=53 to-addresses=$IspDNS1 disabled=yes comment="DNS-FALLBACK"');
    L.push('add chain=dstnat action=dst-nat dst-address=$Pihole protocol=tcp dst-port=53 to-addresses=$IspDNS1 disabled=yes comment="DNS-FALLBACK"');
    L.push('# Пробросов портов снаружи нет. Доступ к NAS и Redmine — только через VPN.');
    if (GC.P.migration.on && GC.P.migration.mode === 'B') {
      var oldDns = u.swapNet(S.pihole, S.legacyNet);
      L.push('add chain=dstnat action=dst-nat dst-address=' + oldDns + ' protocol=udp dst-port=53 to-addresses=' + S.officeGw + ' comment="MIGRATION legacy DNS"');
      L.push('add chain=dstnat action=dst-nat dst-address=' + oldDns + ' protocol=tcp dst-port=53 to-addresses=' + S.officeGw + ' comment="MIGRATION legacy DNS"');
    }
    if (GC.P.migration.on && GC.P.migration.mode === 'A' && GC.P.migration.pairs.length) {
      L.push('', '/ip firewall address-list');
      GC.P.migration.pairs.forEach(function (p) {
        L.push('add list=MIG_OLD address=' + p.old + ' comment=' + cq('MIGRATION ' + cmt(p.n)));
        L.push('add list=MIG_NEW address=' + p.nw + ' comment=' + cq('MIGRATION ' + cmt(p.n)));
      });
      L.push('/ip firewall nat');
      L.push('add chain=dstnat action=netmap src-address=' + S.officeNet + ' dst-address-list=MIG_OLD to-addresses=' + S.officeNet + ' comment="MIGRATION old->new"');
      L.push('add chain=srcnat action=src-nat src-address=' + S.officeNet + ' dst-address-list=MIG_NEW out-interface=bridge to-addresses=' + S.officeGw + ' comment="MIGRATION hairpin"');
      L.push(':local dp [/ip firewall filter find where comment="[FW] DROP rest"]');
      L.push('/ip firewall filter add chain=forward action=accept src-address=' + S.officeNet + ' dst-address-list=MIG_NEW comment="MIGRATION hairpin forward" place-before=($dp->0)');
      L.push('/ip route add dst-address=' + S.legacyNet + ' type=blackhole comment="MIGRATION no leak"');
    }

    L.push('', '# ---------- 8. MANGLE + ОЧЕРЕДИ ----------', '/ip firewall mangle');
    function mk(sel, mark, dir) {
      L.push('add chain=forward action=mark-packet ' + sel + ' ' + dir + '=$WanIf new-packet-mark=' + mark + ' passthrough=no comment="[QOS] ' + mark + '"');
    }
    mk('src-address-list=SIP_PHONES', 'UP_VOICE', 'out-interface');
    mk('dst-address-list=SIP_PHONES', 'DN_VOICE', 'in-interface');
    mk('src-address-list=PRIO_HOSTS', 'UP_PRIO', 'out-interface');
    mk('dst-address-list=PRIO_HOSTS', 'DN_PRIO', 'in-interface');
    mk('src-address-list=TRUSTED', 'UP_TRUST', 'out-interface');
    mk('dst-address-list=TRUSTED', 'DN_TRUST', 'in-interface');
    mk('src-address-list=LOW', 'UP_LOW', 'out-interface');
    mk('dst-address-list=LOW', 'DN_LOW', 'in-interface');
    mk('src-address=' + S.cncNet, 'UP_LOW', 'out-interface');
    mk('dst-address=' + S.cncNet, 'DN_LOW', 'in-interface');
    mk('src-address=' + S.guestNet, 'UP_GUEST', 'out-interface');
    mk('dst-address=' + S.guestNet, 'DN_GUEST', 'in-interface');
    mk('src-address=' + S.officeNet, 'UP_DEF', 'out-interface');
    mk('dst-address=' + S.officeNet, 'DN_DEF', 'in-interface');

    L.push('', '/queue type');
    GC.P.qos.filter(function (t) { return t.k !== 'VOICE'; }).forEach(function (t) {
      var k = t.k.toLowerCase();
      L.push('add name=pcq-dn-' + k + ' kind=pcq pcq-classifier=dst-address pcq-rate=' + t.cap + 'M');
      L.push('add name=pcq-up-' + k + ' kind=pcq pcq-classifier=src-address pcq-rate=' + Math.max(1, Math.round(t.cap / 2)) + 'M');
    });
    L.push('', '/queue tree');
    L.push('add name=DOWN parent=global max-limit=$RootDown comment="[QOS] загрузка"');
    L.push('add name=UP parent=global max-limit=$RootUp comment="[QOS] отдача"');
    GC.P.qos.forEach(function (t) {
      var k = t.k.toLowerCase();
      var qd = t.k === 'VOICE' ? 'default' : 'pcq-dn-' + k;
      var qu = t.k === 'VOICE' ? 'default' : 'pcq-up-' + k;
      L.push('add name=DN_' + t.k + ' parent=DOWN packet-mark=DN_' + t.k + ' limit-at=' + t.g + 'M max-limit=' + t.mx + 'M priority=' + t.prio + ' queue=' + qd);
      L.push('add name=UP_' + t.k + ' parent=UP packet-mark=UP_' + t.k + ' limit-at=' + t.g + 'M max-limit=' + t.mx + 'M priority=' + t.prio + ' queue=' + qu);
    });

    L.push('', '# ---------- 9. CAPsMAN ----------', '/caps-man channel');
    var chans = [];
    GC.P.caps.forEach(function (c) { if (chans.indexOf(c.ch) < 0) chans.push(c.ch); });
    if (!chans.length) chans.push(1);
    chans.forEach(function (c) {
      L.push('add name=ch' + c + ' band=2ghz-g/n control-channel-width=20mhz frequency=' + (2407 + c * 5) + ' comment="канал ' + c + '"');
    });
    L.push('', '/caps-man security');
    L.push('add name=secOffice authentication-types=wpa2-psk encryption=aes-ccm group-encryption=aes-ccm group-key-update=1h passphrase=$OfficePass');
    L.push('add name=secGuest authentication-types=wpa2-psk encryption=aes-ccm group-encryption=aes-ccm group-key-update=1h passphrase=$GuestPass');
    L.push('', '/caps-man datapath');
    L.push('add name=dpOffice bridge=bridge local-forwarding=yes client-to-client-forwarding=yes comment="офис локально"');
    L.push('add name=dpGuest bridge=guestWiFiBridge local-forwarding=no client-to-client-forwarding=' + (GC.P.policy.guestIso ? 'no' : 'yes') + ' comment="гости туннелем"');
    L.push('', '/caps-man configuration');
    chans.forEach(function (c) {
      L.push('add name=cfgOff' + c + ' ssid=$OfficeSSID channel=ch' + c + ' security=secOffice datapath=dpOffice country=russia4 installation=indoor distance=indoors');
    });
    L.push('add name=cfgGuest ssid=$GuestSSID security=secGuest datapath=dpGuest');
    L.push('', '/caps-man provisioning');
    GC.P.caps.forEach(function (c) {
      L.push('add action=create-dynamic-enabled identity-regexp=' + cq(c.identity) + ' master-configuration=cfgOff' + c.ch + ' slave-configurations=cfgGuest name-format=identity');
    });
    L.push('/caps-man manager set enabled=yes');
    L.push('', '/caps-man access-list');
    GC.P.wifi.filter(function (w) { return u.isMac(w.mac); }).forEach(function (w) {
      L.push('add action=accept mac-address=' + w.mac.toUpperCase() + ' ssid-regexp=' + cq('^' + S.officeSsid + '$') + ' comment=' + cq(cmt(w.owner + ' · ' + w.group)));
    });
    L.push('add action=reject ssid-regexp=' + cq('^' + S.officeSsid + '$') + ' disabled=' + (GC.P.policy.wanAclReject ? 'no' : 'yes') + ' comment="[ACL] запрет прочим в офисном SSID"');

    L.push('', '# Локальный fallback радио роутера', '/interface wireless security-profiles');
    L.push('add name=fbOffice mode=dynamic-keys authentication-types=wpa2-psk unicast-ciphers=aes-ccm group-ciphers=aes-ccm wpa2-pre-shared-key=$OfficePass management-protection=allowed');
    L.push('/interface wireless set [find default-name=wlan1] mode=ap-bridge ssid=$OfficeSSID band=2ghz-g/n frequency=' + (2407 + d.capAt(0).ch * 5) + ' channel-width=20mhz security-profile=fbOffice disabled=no wps-mode=disabled station-roaming=enabled country=russia4 installation=indoor');
    L.push('/interface wireless cap set enabled=yes interfaces=wlan1 bridge=bridge discovery-interfaces=bridge caps-man-addresses=' + S.officeGw);

    L.push('', '# ---------- 10. VPN ----------');
    L.push('/interface wireguard set [find name=wg_geo_income] listen-port=' + S.wgPort + ' mtu=1420');
    L.push(':do { /interface wireguard add name=wg_transit listen-port=' + S.trPort + ' mtu=1420 } on-error={ /interface wireguard set [find name=wg_transit] listen-port=' + S.trPort + ' mtu=1420 }');
    L.push('/interface list member add interface=wg_transit list=VPN');
    L.push('# Публичный ключ этого роутера: ' + GC.P.routerKeys.publicKey);
    L.push('/interface wireguard peers');
    GC.P.vpn.filter(function (v) { return v.type !== 'l2tp' && v.publicKey; }).forEach(function (v) {
      var iface = v.type === 'transit' ? 'wg_transit' : 'wg_geo_income';
      var aa = [v.ip + '/32'].concat(v.subnets).join(',');
      var line = 'add interface=' + iface + ' name=' + cq(safeName(v.name)) +
        ' allowed-address=' + aa + ' public-key=' + cq(v.publicKey);
      if (v.keepalive) line += ' persistent-keepalive=' + v.keepalive + 's';
      if (!v.enabled) line += ' disabled=yes';
      line += ' comment=' + cq(cmt(v.name + ' · ' + v.access));
      L.push(line);
    });

    L.push('', '/ip route');
    var home = GC.P.vpn.find(function (v) { return /Дом/i.test(v.name); });
    var mom = GC.P.vpn.find(function (v) { return /Мать|Матери/i.test(v.name); });
    if (home) L.push('add dst-address=' + S.homeNet + ' gateway=' + home.ip + ' comment="[VPN] дом"');
    if (mom) L.push('add dst-address=' + S.motherNet + ' gateway=' + mom.ip + ' comment="[VPN] мать"');
    GC.P.vpn.filter(function (v) { return v.type === 'wg' && !/Дом|Мать/i.test(v.name); })
      .forEach(function (v) {
        v.subnets.forEach(function (s) {
          L.push('add dst-address=' + s + ' gateway=' + v.ip + ' comment=' + cq(cmt(v.name)));
        });
      });

    L.push('', '/ppp profile');
    L.push('add name=L2TP local-address=' + S.l2tpGw + ' remote-address=pool_l2tp dns-server=' + S.officeGw + ' use-ipv6=no use-encryption=yes change-tcp-mss=yes');
    L.push('/interface l2tp-server server set enabled=yes use-ipsec=yes ipsec-secret=$IpsecSecret authentication=mschap2 default-profile=L2TP max-mtu=1400 max-mru=1400 one-session-per-host=yes');
    L.push('/ip ipsec proposal set [find default=yes] auth-algorithms=sha1,sha256 enc-algorithms=aes-256-cbc,aes-128-cbc,3des pfs-group=modp1024');
    L.push('', '/ppp secret');
    GC.P.vpn.filter(function (v) { return v.type === 'l2tp'; }).forEach(function (v) {
      L.push('add name=' + cq(safeName(v.name)) + ' password=' + cq(v.password) +
        ' service=l2tp profile=L2TP remote-address=' + v.ip +
        (v.enabled ? '' : ' disabled=yes') + ' comment=' + cq(cmt(v.access)));
    });

    L.push('', '# ---------- 11. DNS-FAILOVER / СЕРВИСЫ ----------');
    L.push(':local cmdDown "/ip dns set servers=' + S.dns1 + ',' + S.dns2 + '; /ip firewall nat enable [find where chain=dstnat dst-address=' + S.pihole + ']"');
    L.push(':local cmdUp "/ip dns set servers=' + S.pihole + '; /ip firewall nat disable [find where chain=dstnat dst-address=' + S.pihole + ']"');
    var probe = S.dnsProbe === 'tcp-conn' ? 'type=tcp-conn port=53' : 'type=icmp';
    L.push('/tool netwatch add host=$Pihole ' + probe + ' interval=1m timeout=2s comment="DNS-FALLBACK probe" down-script=$cmdDown up-script=$cmdUp');
    L.push('/system clock set time-zone-name=' + S.tz);
    L.push('/system ntp client set enabled=yes mode=unicast servers=' + S.ntp);
    ['telnet', 'ftp', 'www', 'api', 'api-ssl'].forEach(function (s) {
      L.push('/ip service set ' + s + ' disabled=yes');
    });
    L.push('/ip service set ssh port=' + S.sshPort + ' disabled=no');
    L.push('/ip service set winbox port=8291 disabled=no');
    L.push('/ip firewall service-port set sip disabled=yes');
    L.push('/ip firewall service-port set ftp disabled=yes');
    L.push('/ip firewall service-port set pptp disabled=yes');
    ['interface', 'queue', 'resource'].forEach(function (x) {
      L.push('/tool graphing ' + x + ' add allow-address=' + S.officeNet);
    });
    L.push('/system scheduler add name=ban-danger interval=15m disabled=yes on-event="/system script run script1" comment="[SEC] включить после обкатки"');
    L.push('/system note set show-at-login=yes note=' + cq('GeoConf: ' + cmt(GC.P.meta.name) + '. Управление ТОЛЬКО списками. Правила не редактировать.'));
    L.push('# ===================== КОНЕЦ =====================');
    return L.join('\n');
  };

  g.cap = function (kind) {
    var S = GC.P.settings;
    var want = kind === 'shop' ? 'GeoCAP-Shop' : 'GeoCAP-Office';
    var c = GC.P.caps.find(function (x) { return x.identity === want; }) || d.capAt(kind === 'shop' ? 2 : 1);
    var L = [hdr((kind === 'shop' ? 'hAP lite · ЦЕХ' : 'hAP lite · офисное крыло') + ' · ' + c.identity, [
      'ether1 = аплинк; ' + (kind === 'shop' ? 'ether2-3 = офис; ether4 = СТАНКИ (отдельный свитч)' : 'все порты = офисная сеть'),
      'Локальный профиль — fallback: при недоступности контроллера Wi-Fi продолжает работать.'
    ])];
    L.push(':local OfficeSSID ' + cq(S.officeSsid));
    L.push(':local OfficePass ' + cq(S.officePass));
    L.push(':local MgmtIP ' + cq(c.ip + '/24'));
    L.push(':local GW ' + cq(S.officeGw));
    L.push(':local DNSsrv ' + cq(S.pihole));
    L.push(':local CapsMan ' + cq(S.officeGw));
    L.push(':local Chan ' + (2407 + c.ch * 5));
    L.push('');
    L.push('/tool mac-server set allowed-interface-list=all');
    L.push('/tool mac-server mac-winbox set allowed-interface-list=all');
    L.push('/system identity set name=' + cq(c.identity));
    L.push('/interface wireless cap set enabled=no');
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
    L.push('/interface bridge add name=bridge arp=enabled comment="офисная сеть"');
    var ports = kind === 'shop' ? ['ether1', 'ether2', 'ether3'] : ['ether1', 'ether2', 'ether3', 'ether4'];
    L.push(':foreach p in={' + ports.map(function (p) { return '"' + p + '"'; }).join(';') + '} do={ /interface bridge port add bridge=bridge interface=$p }');
    if (kind === 'shop') {
      L.push('/interface vlan add name=vlan' + S.cncVlan + ' interface=bridge vlan-id=' + S.cncVlan + ' comment="транспорт станков"');
      L.push('/interface bridge add name=br_cnc arp=enabled comment="изолированный сегмент станков"');
      L.push('/interface bridge port add bridge=br_cnc interface=' + (c.cncPort || 'ether4'));
      L.push('/interface bridge port add bridge=br_cnc interface=vlan' + S.cncVlan);
      L.push('# ВАЖНО: порт станков НЕ включать в офисный bridge. Свитч станков — отдельный физический.');
    }
    L.push('/ip address add address=$MgmtIP interface=bridge');
    L.push('/ip route add dst-address=0.0.0.0/0 gateway=$GW');
    L.push('/ip dns set servers=$DNSsrv allow-remote-requests=no');
    L.push('');
    L.push('/interface wireless security-profiles add name=fbOffice mode=dynamic-keys authentication-types=wpa2-psk unicast-ciphers=aes-ccm group-ciphers=aes-ccm wpa2-pre-shared-key=$OfficePass management-protection=allowed');
    L.push('/interface wireless set [find default-name=wlan1] mode=ap-bridge ssid=$OfficeSSID band=2ghz-g/n frequency=$Chan channel-width=20mhz security-profile=fbOffice disabled=no wps-mode=disabled station-roaming=enabled country=russia4 installation=indoor');
    L.push('/interface wireless cap set enabled=yes interfaces=wlan1 bridge=bridge discovery-interfaces=bridge caps-man-addresses=$CapsMan');
    ['telnet', 'ftp', 'www', 'api', 'api-ssl'].forEach(function (s) {
      L.push('/ip service set ' + s + ' disabled=yes');
    });
    L.push('# КОНЕЦ');
    return L.join('\n');
  };

  g.site = function (which) {
    var S = GC.P.settings;
    var v = GC.P.vpn.find(function (x) {
      return which === 'home' ? /Дом/i.test(x.name) : /Мать|Матери/i.test(x.name);
    });
    if (!v) return '# Пир не найден. Создайте VPN-клиент с именем «Дом» или «Мать».';
    var peerNet = which === 'home' ? S.homeNet : S.motherNet;
    var remote = which === 'home' ? [S.officeNet, S.motherNet] : [S.homeNet];
    var L = [hdr((which === 'home' ? 'Домашний MikroTik' : 'MikroTik у матери') + ' · WG-клиент к офису', [
      'Обе стороны за серым NAT — соединение инициирует этот роутер.',
      'Публичный IP офиса подставьте в OfficeEndpoint. Ключ офиса: ' + GC.P.routerKeys.publicKey,
      which === 'home' ? 'Дом видит офис и сеть матери. Цех закрыт политикой офиса.' : 'Мать видит только домашнюю сеть. Офис закрыт политикой офиса.'
    ])];
    L.push(':local OfficeEndpoint "ВАШ.БЕЛЫЙ.IP"');
    L.push(':local OfficePort ' + S.wgPort);
    L.push(':local OfficePub ' + cq(GC.P.routerKeys.publicKey));
    L.push(':local MyPriv ' + cq(v.privateKey || 'СГЕНЕРИРУЙТЕ_ПАРУ'));
    L.push(':local MyTunIP ' + cq(v.ip + '/24'));
    L.push('');
    L.push(':do { /interface wireguard add name=wg_office listen-port=53321 mtu=1420 private-key=$MyPriv } on-error={ /interface wireguard set [find name=wg_office] private-key=$MyPriv }');
    L.push('/ip address add address=$MyTunIP interface=wg_office comment="[VPN] туннель к офису"');
    L.push('/interface wireguard peers remove [find where interface=wg_office]');
    L.push('/interface wireguard peers add interface=wg_office name=office endpoint-address=$OfficeEndpoint endpoint-port=$OfficePort public-key=$OfficePub allowed-address=' + [S.wgNet].concat(remote).join(',') + ' persistent-keepalive=25s comment="офис-хаб"');
    L.push('/ip route');
    remote.forEach(function (n) {
      L.push('add dst-address=' + n + ' gateway=wg_office comment="[VPN] через офис"');
    });
    L.push('');
    L.push('# NAT между туннелями НЕ делаем — адреса должны быть настоящими.');
    L.push('# Локальная сеть этого роутера: ' + peerNet);
    L.push('# КОНЕЦ');
    return L.join('\n');
  };

  g.client = function (v) {
    var S = GC.P.settings;
    if (v.type === 'l2tp') {
      return [
        '# L2TP/IPsec клиент: ' + v.name,
        '# Тип: L2TP/IPsec с общим ключом (Windows / Android / iOS)',
        '# Сервер: ВАШ.БЕЛЫЙ.IP',
        '# IPsec pre-shared key: ' + S.ipsec,
        '# Логин: ' + v.name,
        '# Пароль: ' + v.password,
        '# Назначаемый адрес: ' + v.ip,
        '# Уровень доступа: ' + v.access,
        '# DNS: ' + S.officeGw,
        '# Маршруты: ' + S.officeNet,
        '# MTU/MRU 1400, шифрование MPPE обязательно'
      ].join('\n');
    }
    var allowed = v.type === 'transit'
      ? [v.ip + '/32', S.trNet]
      : [v.ip + '/32', S.officeNet].concat(v.access === 'FULL' ? [S.homeNet, S.motherNet] : []);
    var L = [
      '# WireGuard клиент: ' + v.name,
      '# Уровень: ' + v.access + (v.access === 'LIMITED'
        ? ' (цели: ' + d.effList('VPN_ALLOWED_TARGETS').map(function (e) { return e.v; }).join(', ') + ')' : ''),
      '[Interface]',
      'PrivateKey = ' + (v.privateKey || '# сгенерируйте пару в конфигураторе'),
      'Address = ' + v.ip + '/32',
      'DNS = ' + S.officeGw,
      'MTU = 1380',
      '',
      '[Peer]',
      'PublicKey = ' + GC.P.routerKeys.publicKey
    ];
    if (v.psk) L.push('PresharedKey = ' + v.psk);
    L.push('AllowedIPs = ' + allowed.join(', '));
    L.push('Endpoint = ВАШ.БЕЛЫЙ.IP:' + (v.type === 'transit' ? S.trPort : S.wgPort));
    L.push('PersistentKeepalive = 25', '', '# ' + cmt(v.notes));
    return L.join('\n');
  };

  g.migration = function () {
    var S = GC.P.settings, M = GC.P.migration;
    if (!M.on) return '# Миграция выключена в конфигураторе.';
    var L = [hdr('MIGRATION · временный мост старой подсети', [
      'Режим ' + M.mode + ': ' + (M.mode === 'B'
        ? 'принтеры остаются на старых адресах, NAT не нужен'
        : 'принтеры уже переведены, dst-nat + hairpin src-nat'),
      'Удаление после наведения порядка — по префиксу MIGRATION в комментариях.'
    ])];
    if (M.mode === 'B') {
      L.push('/ip address add address=' + S.legacyGw + '/24 interface=bridge comment="MIGRATION legacy ' + S.legacyNet + '"');
      L.push('/ip settings set send-redirects=no');
      L.push(':local dropPos [/ip firewall filter find where comment="[FW] DROP rest"]');
      L.push('/ip firewall filter add chain=forward action=accept src-address=' + S.officeNet + ' dst-address=' + S.legacyNet + ' comment="MIGRATION new->legacy" place-before=($dropPos->0)');
      L.push('/ip firewall filter add chain=forward action=accept src-address=' + S.legacyNet + ' dst-address=' + S.officeNet + ' comment="MIGRATION legacy->new" place-before=($dropPos->0)');
      var oldDns = u.swapNet(S.pihole, S.legacyNet);
      L.push('/ip firewall nat add chain=dstnat action=dst-nat dst-address=' + oldDns + ' protocol=udp dst-port=53 to-addresses=' + S.officeGw + ' comment="MIGRATION legacy DNS"');
      L.push('/ip firewall nat add chain=dstnat action=dst-nat dst-address=' + oldDns + ' protocol=tcp dst-port=53 to-addresses=' + S.officeGw + ' comment="MIGRATION legacy DNS"');
      L.push(':local inPos [/ip firewall filter find where comment="[IN] DROP rest"]');
      L.push('/ip firewall filter add chain=input action=accept src-address=' + S.legacyNet + ' protocol=udp dst-port=53 comment="MIGRATION legacy DNS" place-before=($inPos->0)');
      L.push('', '# Принтеры не трогаем: адрес и шлюз остаются старыми.');
    } else {
      L.push('/ip firewall address-list');
      M.pairs.forEach(function (p) {
        L.push('add list=MIG_OLD address=' + p.old + ' comment=' + cq('MIGRATION ' + cmt(p.n)));
        L.push('add list=MIG_NEW address=' + p.nw + ' comment=' + cq('MIGRATION ' + cmt(p.n)));
      });
      L.push('/ip settings set send-redirects=no', '/ip firewall nat');
      L.push('add chain=dstnat action=netmap src-address=' + S.officeNet + ' dst-address-list=MIG_OLD to-addresses=' + S.officeNet + ' comment="MIGRATION old->new"');
      L.push('add chain=srcnat action=src-nat src-address=' + S.officeNet + ' dst-address-list=MIG_NEW out-interface=bridge to-addresses=' + S.officeGw + ' comment="MIGRATION hairpin"');
      L.push(':local dropPos [/ip firewall filter find where comment="[FW] DROP rest"]');
      L.push('/ip firewall filter add chain=forward action=accept src-address=' + S.officeNet + ' dst-address-list=MIG_NEW comment="MIGRATION hairpin forward" place-before=($dropPos->0)');
      L.push('/ip route add dst-address=' + S.legacyNet + ' type=blackhole comment="MIGRATION no leak"');
      L.push('', '# БЕЗ парного src-nat ответ принтера уйдёт мимо роутера и клиент его отбросит.');
    }
    L.push('', '# ---------- УДАЛЕНИЕ ПОСЛЕ НАВЕДЕНИЯ ПОРЯДКА ----------');
    [
      '/ip firewall nat remove [find where comment~"MIGRATION"]',
      '/ip firewall filter remove [find where comment~"MIGRATION"]',
      '/ip firewall address-list remove [find where comment~"MIGRATION"]',
      '/ip route remove [find where comment~"MIGRATION"]',
      '/ip address remove [find where comment~"MIGRATION"]'
    ].forEach(function (x) { L.push('# ' + x); });
    return L.join('\n');
  };

  g.listsRSC = function () {
    var L = [hdr('Списки адресов · только address-list', [
      'Импортируется отдельно: обновляет списки, не трогая правила.'
    ])];
    d.listNames().forEach(function (n) {
      L.push(':do { /ip firewall address-list remove [find where list="' + n + '"] } on-error={}');
    });
    L.push('', '/ip firewall address-list');
    d.listNames().forEach(function (n) {
      var e = d.effList(n);
      if (!e.length) return;
      L.push('# ' + n + ' — ' + cmt(d.listDef(n).d));
      e.forEach(function (x) {
        L.push('add list=' + n + ' address=' + x.v + ' comment=' + cq(cmt(x.n || '')));
      });
    });
    return L.join('\n');
  };

  g.queuePreview = function () {
    var L = ['/queue type'];
    GC.P.qos.filter(function (t) { return t.k !== 'VOICE'; }).forEach(function (t) {
      var k = t.k.toLowerCase();
      L.push('add name=pcq-dn-' + k + ' kind=pcq pcq-classifier=dst-address pcq-rate=' + t.cap + 'M');
      L.push('add name=pcq-up-' + k + ' kind=pcq pcq-classifier=src-address pcq-rate=' + Math.max(1, Math.round(t.cap / 2)) + 'M');
    });
    L.push('', '/queue tree');
    L.push('add name=DOWN parent=global max-limit=' + d.rootDown() + 'M');
    L.push('add name=UP parent=global max-limit=' + d.rootUp() + 'M');
    GC.P.qos.forEach(function (t) {
      var k = t.k.toLowerCase();
      L.push('add name=DN_' + t.k + ' parent=DOWN packet-mark=DN_' + t.k + ' limit-at=' + t.g + 'M max-limit=' + t.mx + 'M priority=' + t.prio + ' queue=' + (t.k === 'VOICE' ? 'default' : 'pcq-dn-' + k));
      L.push('add name=UP_' + t.k + ' parent=UP packet-mark=UP_' + t.k + ' limit-at=' + t.g + 'M max-limit=' + t.mx + 'M priority=' + t.prio + ' queue=' + (t.k === 'VOICE' ? 'default' : 'pcq-up-' + k));
    });
    return L.join('\n');
  };

  g.aclPreview = function () {
    var S = GC.P.settings;
    var L = ['/caps-man access-list'];
    GC.P.wifi.filter(function (w) { return u.isMac(w.mac); }).forEach(function (w) {
      L.push('add action=accept mac-address=' + w.mac.toUpperCase() + ' ssid-regexp=' + cq('^' + S.officeSsid + '$') + ' comment=' + cq(cmt(w.owner + ' · ' + w.group)));
    });
    L.push('add action=reject ssid-regexp=' + cq('^' + S.officeSsid + '$') + ' disabled=' + (GC.P.policy.wanAclReject ? 'no' : 'yes') + ' comment="[ACL] запрет прочим в офисном SSID"');
    return L.join('\n');
  };

  g.devicesCSV = function () {
    var rows = [['Имя', 'IP', 'MAC', 'Роль', 'Сегмент', 'DHCP', 'Интернет', 'Группа', 'Порт', 'Примечание']];
    GC.P.devices.forEach(function (x) {
      rows.push([x.name, x.ip, x.mac, x.role, d.segName(x.seg), x.dhcp, x.inet ? 'да' : 'нет', x.tier, x.port, x.notes]);
    });
    return u.csv(rows);
  };
  g.wifiCSV = function () {
    var rows = [['MAC', 'Владелец', 'Группа', 'IP', 'SSID', 'Случайный MAC', 'Примечание']];
    GC.P.wifi.forEach(function (w) {
      rows.push([w.mac, w.owner, w.group, w.ip, w.ssid, u.isRandomMac(w.mac) ? 'ДА' : 'нет', w.notes]);
    });
    return u.csv(rows);
  };
  g.listsCSV = function () {
    var rows = [['Список', 'Значение', 'Подпись', 'Источник']];
    d.listNames().forEach(function (n) {
      d.effList(n).forEach(function (e) {
        rows.push([n, e.v, e.n, e.src === 'auto' ? 'авто' : 'вручную']);
      });
    });
    return u.csv(rows);
  };
  g.vpnCSV = function () {
    var rows = [['Имя', 'Тип', 'Адрес', 'Доступ', 'Подсети за пиром', 'Публичный ключ', 'Пароль', 'Keepalive', 'Включён', 'Примечание']];
    GC.P.vpn.forEach(function (v) {
      rows.push([v.name, v.type, v.ip, v.access, v.subnets.join(' '), v.publicKey, v.password || '', v.keepalive, v.enabled ? 'да' : 'нет', v.notes]);
    });
    return u.csv(rows);
  };

  g.mm = {
    topology: function () {
      var S = GC.P.settings;
      var c0 = d.capAt(0), c1 = d.capAt(1), c2 = d.capAt(2);
      var cnc = GC.P.devices.filter(function (x) { return x.seg === 'cnc'; }).length;
      var s1c = (GC.P.devices.find(function (x) { return /1С/.test(x.name); }) || { ip: '—' }).ip;
      return [
        'flowchart TB',
        '  ISP["Провайдер ' + S.wanDown + '/' + S.wanUp + ' Мбит<br/>белый IP"] --> E1',
        '  subgraph SRV["Серверная · RB951G-2HnD GeoMain"]',
        '    E1["ether1 · WAN"]',
        '    E2["ether2"]',
        '    E3["ether3"]',
        '    E4["ether4"]',
        '    E5["ether5 · резерв / обход Cisco"]',
        '    RAD["wlan1 · офис центр · канал ' + c0.ch + '"]',
        '  end',
        '  E2 --> HAP1["hAP lite офис<br/>' + c1.ip + ' · канал ' + c1.ch + '"]',
        '  E3 --> CIS["Cisco · 100M + 2x1G"]',
        '  E4 --> S1C["Сервер 1С<br/>' + s1c + '"]',
        '  CIS --> N1["Synology основная"]',
        '  CIS --> N2["Synology резерв"]',
        '  CIS --> ROOM["Комнаты · ПК · принтеры · SIP"]',
        '  CIS --> PSRV["POE-свитч серверной"]',
        '  PSRV --> NVR["Видеорегистраторы"]',
        '  PSRV --> MC1["Медиаконвертер"]',
        '  MC1 -->|"оптика 2 волокна"| LPOE["Левый щит · POE<br/>камеры"]',
        '  LPOE -->|"оптика 2 волокна"| RPOE["Правый щит · POE<br/>камеры"]',
        '  RPOE -->|"ether1 · офис untag + VLAN' + S.cncVlan + ' tag"| HAP2["hAP lite цех<br/>' + c2.ip + ' · канал ' + c2.ch + '"]',
        '  HAP2 -->|"ether2-3 · офис"| OFF2["Розетки цеха"]',
        '  HAP2 -->|"' + (c2.cncPort || 'ether4') + ' · станки"| SW2["Свободный свитч"]',
        '  SW2 --> CNC["Станки · ' + S.cncNet + '<br/>' + cnc + ' шт"]',
        '  RAD -.->|"гостевой SSID туннелем"| GB["guestBridge<br/>' + S.guestNet + '"]',
        '  HAP1 -.-> GB',
        '  HAP2 -.-> GB',
        '  classDef wan fill:#0E7490,stroke:#22D3EE,color:#DDEBF1',
        '  classDef cnc fill:#78350F,stroke:#F59E0B,color:#F5E9D8',
        '  classDef gst fill:#7F1D2E,stroke:#F43F5E,color:#FFE4E6',
        '  class ISP,E1 wan',
        '  class CNC,SW2,HAP2 cnc',
        '  class GB gst'
      ].join('\n');
    },
    access: function () {
      var S = GC.P.settings;
      return [
        'flowchart LR',
        '  OFF["ОФИС<br/>' + S.officeNet + '"]',
        '  CNC["ЦЕХ<br/>' + S.cncNet + '"]',
        '  GST["ГОСТИ<br/>' + S.guestNet + '"]',
        '  TR["ТРАНЗИТ<br/>' + S.trNet + '"]',
        '  NET["Интернет"]',
        '  OFF -->|"да, кроме No_Inets"| NET',
        '  GST -->|"да, шейпер гостей"| NET',
        '  CNC -.->|"нет, кроме CNC_TO_INET"| NET',
        '  OFF -->|"только OFFICE_TO_CNC"| CNC',
        '  CNC -.->|"CNC_TO_LAN к CNC_LAN_TARGETS"| OFF',
        '  GST -.->|"запрещено"| OFF',
        '  GST -.->|"запрещено"| CNC',
        '  TR -->|"только между собой"| TR',
        '  TR -.->|"запрещено"| OFF',
        '  TR -.->|"запрещено"| NET'
      ].join('\n');
    },
    vpn: function () {
      var S = GC.P.settings;
      var h = (GC.P.vpn.find(function (v) { return /Дом/i.test(v.name); }) || { ip: '10.10.0.2' }).ip;
      var m = (GC.P.vpn.find(function (v) { return /Мать/i.test(v.name); }) || { ip: '10.10.0.3' }).ip;
      return [
        'flowchart LR',
        '  H["Дом<br/>' + S.homeNet + '<br/>серый IP"] ---|"WG ' + h + '"| O["Офис-хаб<br/>белый IP<br/>' + S.wgGw + '"]',
        '  M["Мать<br/>' + S.motherNet + '<br/>серый IP"] ---|"WG ' + m + '"| O',
        '  O --- LAN["Офис LAN<br/>' + S.officeNet + '"]',
        '  H -. "Дом и Мать: транзит через хаб разрешён" .- M',
        '  M -. "Мать в Офис запрещено" .- LAN',
        '  RW["Мобильные<br/>' + S.wgNet + '"] --- O',
        '  T["Транзитные<br/>' + S.trNet + '"] --- O'
      ].join('\n');
    },
    qos: function () {
      var L = ['flowchart TB',
        '  ROOT["Корень ' + d.rootDown() + 'M / ' + d.rootUp() + 'M<br/>канал ' + GC.P.settings.wanDown + '/' + GC.P.settings.wanUp + ' · загрузка ' + GC.P.settings.queueLoad + '%"]'];
      GC.P.qos.forEach(function (t) {
        L.push('  ROOT --> ' + t.k + '["prio ' + t.prio + ' · ' + t.n + '<br/>гарантия ' + t.g + 'M · потолок ' + t.mx + 'M · ' + t.cap + 'M на клиента"]');
      });
      return L.join('\n');
    },
    dns: function () {
      var S = GC.P.settings;
      return [
        'flowchart LR',
        '  C["Клиенты офиса"] -->|"DNS ' + S.pihole + '"| P["Pi-hole"]',
        '  P --> U["DNS провайдера<br/>' + S.dns1 + '"]',
        '  W["Netwatch · раз в минуту<br/>' + (S.dnsProbe === 'tcp-conn' ? 'TCP к порту 53' : 'ICMP') + '"] --> P',
        '  W -->|"нет ответа"| F["dst-nat .253:53 на DNS провайдера<br/>DNS роутера = провайдер"]',
        '  W -->|"ответ есть"| B["dst-nat выключен<br/>DNS роутера = Pi-hole"]',
        '  G["Гости и станки"] -->|"DNS ' + S.guestGw + ' / ' + S.cncGw + '"| R["DNS роутера"]',
        '  R --> P',
        '  R -.->|"при аварии"| U'
      ].join('\n');
    },
    migration: function () {
      var S = GC.P.settings;
      var p0 = GC.P.migration.pairs[0] || { old: '192.168.0.49', nw: '192.168.11.49' };
      if (GC.P.migration.mode === 'B') {
        return [
          'flowchart LR',
          '  PC["ПК ' + u.swapNet('192.168.0.50', S.officeNet) + '<br/>порт принтера ' + p0.old + '"] -->|"вне подсети, через шлюз"| R["Роутер<br/>' + S.officeGw + ' + ' + S.legacyGw + '"]',
          '  R -->|"маршрутизация между подсетями<br/>NAT не нужен"| P["Принтер ' + p0.old + '<br/>шлюз ' + S.legacyGw + '"]',
          '  P -->|"ответ через свой шлюз"| R',
          '  R -->|"адрес источника настоящий"| PC'
        ].join('\n');
      }
      return [
        'sequenceDiagram',
        '  participant PC as ПК ' + u.swapNet('192.168.0.50', S.officeNet),
        '  participant R as Роутер ' + S.officeGw,
        '  participant P as Принтер ' + p0.nw,
        '  PC->>R: dst ' + p0.old,
        '  R->>P: dst-nat на новый адрес<br/>src-nat на ' + S.officeGw,
        '  P->>R: ответ на адрес роутера',
        '  R->>PC: обратная трансляция, src = старый адрес',
        '  Note over PC: печать работает, порт менять не пришлось'
      ].join('\n');
    }
  };

  g.DIAGS = {
    topology: { n: 'Физическая структура', f: g.mm.topology },
    access: { n: 'Матрица доступов', f: g.mm.access },
    vpn: { n: 'VPN-хаб и транзит', f: g.mm.vpn },
    qos: { n: 'Дерево очередей', f: g.mm.qos },
    dns: { n: 'DNS-failover', f: g.mm.dns },
    migration: { n: 'Миграция принтеров', f: g.mm.migration }
  };

  g.mermaidMD = function () {
    var s = '# ' + GC.P.meta.name + ' · схемы сети\n\n' + GC.P.meta.desc + '\n\n';
    Object.keys(g.DIAGS).forEach(function (k) {
      s += '## ' + g.DIAGS[k].n + '\n\n```mermaid\n' + g.DIAGS[k].f() + '\n```\n\n';
    });
    return s;
  };

  g.docs = function () {
    var S = GC.P.settings, m = GC.P.meta, V = d.validate();
    function tbl(h, rows) {
      return '| ' + h.join(' | ') + ' |\n|' + h.map(function () { return '---'; }).join('|') + '|\n' +
        rows.map(function (r) { return '| ' + r.join(' | ') + ' |'; }).join('\n') + '\n';
    }
    var s = '# ' + m.name + '\n\n**Объект:** ' + m.site + '  \n**Автор:** ' + m.author +
      '  \n**Обновлено:** ' + new Date(m.updated || Date.now()).toLocaleString('ru-RU') + '\n\n' + m.desc + '\n\n';

    s += '## 1. Как этим управлять\n\nВся политика собрана в **списки адресов**. Правила firewall и очереди ссылаются только на списки — сами правила редактировать не нужно. Допишите или удалите строку в списке и импортируйте `lists.rsc`.\n\n';
    s += tbl(['Задача', 'Куда дописать'], [
      ['Новый сотрудник по Wi-Fi', 'Раздел Wi-Fi: MAC + группа'],
      ['Разрешить нагрузить канал', '`TRUSTED`'],
      ['Ограничить наглеца', '`LOW`'],
      ['Закрыть устройству интернет', 'Флаг «Интернет» в карточке → `No_Inets`'],
      ['Дать ПК доступ к станкам', '`OFFICE_TO_CNC`'],
      ['Разрешить станку интернет', '`CNC_TO_INET`'],
      ['Разрешить станку отдавать данные', '`CNC_TO_LAN` + цель в `CNC_LAN_TARGETS`'],
      ['Ограничить VPN-клиента', '`VPN_LIMITED` + цели в `VPN_ALLOWED_TARGETS`']
    ]) + '\n';

    s += '## 2. Адресный план\n\n' + tbl(['Сегмент', 'Подсеть', 'Шлюз', 'DHCP', 'Изоляция'], [
      ['Офис', S.officeNet, S.officeGw, S.dhcpFrom + ' – ' + S.dhcpTo, 'базовый'],
      ['Цех / станки', S.cncNet, S.cncGw, S.cncFrom + ' – ' + S.cncTo, 'VLAN ' + S.cncVlan + ', полная кроме списков'],
      ['Гости', S.guestNet, S.guestGw, S.guestFrom + ' – ' + S.guestTo, 'от офиса и цеха'],
      ['WG офис + сайт-ту-сайт', S.wgNet, S.wgGw, '—', 'по уровню, UDP ' + S.wgPort],
      ['WG транзит', S.trNet, S.trGw, '—', 'только между собой, UDP ' + S.trPort],
      ['L2TP/IPsec', S.l2tpNet, S.l2tpGw, S.l2tpFrom + ' – ' + S.l2tpTo, 'по профилю'],
      ['Дом (за туннелем)', S.homeNet, '—', '—', 'видит офис; цех закрыт'],
      ['Мать (за туннелем)', S.motherNet, '—', '—', 'только домашняя сеть']
    ]) + '\n';
    s += '> Последние октеты устройств сохранены при переносе из старой подсети — меняется только третий октет.\n\n';

    s += '## 3. Физика\n\n';
    s += '- `ether1` — провайдер, ' + S.wanDown + '/' + S.wanUp + ' Мбит.\n';
    s += '- `ether2` — hAP lite офисного крыла.\n';
    s += '- `ether3` — Cisco (100M + два гигабитных порта, заняты Synology).\n';
    s += '- `ether4` — сервер 1С напрямую.\n';
    s += '- `ether5` — резерв; если Cisco режет теги VLAN, патч медиаконвертера переносится сюда **без изменения конфига**.\n\n';
    s += 'Оптика: серверная ↔ левый щит ↔ правый щит, по два волокна. POE-свитчи неуправляемые, камеры в офисной сети. Станки — на отдельном свитче за портом `' + (d.capAt(2).cncPort || 'ether4') + '` цеховой точки.\n\n';
    s += '### Как изолированы станки\n\nЦеховая точка стоит в офисной сети, станки выведены на отдельный порт. Точка поднимает VLAN ' + S.cncVlan + ' поверх офисного bridge и бриджует его с портом станков. Шлюз станков и **все** правила — на главном роутере. Точка управления одна.\n\n';

    s += '## 4. Матрица доступов\n\n' + tbl(['Откуда \\ Куда', 'Офис', 'Цех', 'Гости', 'Интернет', 'Управление'], [
      ['Офис', 'да', 'только `OFFICE_TO_CNC`', 'нет', 'да, кроме `No_Inets`', 'да'],
      ['Станки', '`CNC_TO_LAN` → `CNC_LAN_TARGETS`', 'да', 'нет', 'только `CNC_TO_INET`', 'нет'],
      ['Гости', 'нет', 'нет', 'нет', 'да, шейпер', 'DHCP + DNS'],
      ['VPN FULL', 'да', 'по списку', 'нет', GC.P.policy.vpnToWan ? 'да' : 'нет', 'да'],
      ['VPN LIMITED', 'только `VPN_ALLOWED_TARGETS`', 'нет', 'нет', 'нет', 'нет'],
      ['Транзит', 'нет', 'нет', 'нет', 'нет', 'нет'],
      ['Дом', 'да', GC.P.policy.homeToCnc ? 'да' : 'нет', 'нет', 'свой канал', 'да'],
      ['Мать', 'нет', 'нет', 'нет', 'свой канал', 'нет'],
      ['WAN', 'только WG / L2TP', 'нет', 'нет', '—', 'нет']
    ]) + '\n';

    s += '## 5. Шейпер\n\nКанал ' + S.wanDown + '/' + S.wanUp + ' Мбит, потолок очередей ' + d.rootDown() + '/' + d.rootUp() + ' Мбит (' + S.queueLoad + ' %).\n\n';
    s += tbl(['Уровень', 'Приоритет', 'Гарантия', 'Потолок', 'На клиента'],
      GC.P.qos.map(function (t) { return [t.n, String(t.prio), t.g + ' Мбит', t.mx + ' Мбит', t.cap + ' Мбит']; })) + '\n';
    s += 'Сумма гарантий: **' + GC.P.qos.reduce(function (a, t) { return a + t.g; }, 0) + ' Мбит** из ' + d.rootDown() + ' Мбит.\n\n';
    s += '> Трафик 1С ↔ ПК внутри офиса коммутируется свитч-чипом и в очереди не попадает — там нет узкого места. Приоритет работает на WAN, VPN и офис ↔ цех.\n\n';

    s += '## 6. Wi-Fi\n\n' + tbl(['Точка', 'Идентификатор', 'Адрес', 'Канал', 'Роль'],
      GC.P.caps.map(function (c) { return [c.model, c.identity, c.ip, c.ch + ' (' + (2407 + c.ch * 5) + ' МГц)', c.role]; })) + '\n';
    s += 'Офисный SSID `' + S.officeSsid + '` — доступ по MAC-списку, раздача локальная. Гостевой `' + S.guestSsid + '` — по паролю, туннелем до контроллера. На каждой точке прописан локальный профиль как fallback.\n\n';
    s += '**Важно:** на телефонах отключите «частный / случайный MAC» для офисной сети.\n\n';

    s += '## 7. VPN\n\nПубличный ключ офиса: `' + GC.P.routerKeys.publicKey + '`\n\n';
    s += tbl(['Клиент', 'Тип', 'Адрес', 'Доступ', 'Подсети за пиром'],
      GC.P.vpn.map(function (v) { return [v.name, v.type.toUpperCase(), v.ip, v.access, v.subnets.join(', ') || '—']; })) + '\n';

    s += '## 8. DNS\n\nКлиенты офиса получают ' + S.pihole + ' напрямую. Netwatch раз в минуту проверяет ' +
      (S.dnsProbe === 'tcp-conn' ? 'TCP-подключение к порту 53' : 'ICMP') +
      ': нет ответа — включается dst-nat на DNS провайдера. Гости и станки используют DNS роутера. Upstream Pi-hole — провайдер, **не роутер**.\n\n';

    s += '## 9. Миграция старой подсети\n\nРежим **' + GC.P.migration.mode + '**. ' +
      (GC.P.migration.mode === 'B'
        ? 'Старая подсеть ' + S.legacyNet + ' временно живёт вторым адресом на bridge. Принтеры не тронуты, NAT не нужен.'
        : 'Принтеры уже на новых адресах. Старый адрес транслируется dst-nat, парный src-nat заворачивает ответ обратно через роутер.') + '\n\n';
    if (GC.P.migration.pairs.length) {
      s += tbl(['Старый адрес', 'Новый адрес', 'Устройство'],
        GC.P.migration.pairs.map(function (p) { return [p.old, p.nw, p.n]; })) + '\n';
    }
    s += 'Удаление после наведения порядка:\n\n```routeros\n';
    s += '/ip firewall nat remove [find where comment~"MIGRATION"]\n';
    s += '/ip firewall filter remove [find where comment~"MIGRATION"]\n';
    s += '/ip firewall address-list remove [find where comment~"MIGRATION"]\n';
    s += '/ip route remove [find where comment~"MIGRATION"]\n';
    s += '/ip address remove [find where comment~"MIGRATION"]\n```\n\n';
    s += '### Что не заработает само\n\n';
    s += '- **WSD-порт** принтера — обнаружение broadcast не маршрутизируется. Переведите на Standard TCP/IP (RAW 9100).\n';
    s += '- **Сканирование в папку** — МФУ помнит старый IP компьютера.\n';
    s += '- Поиск принтеров по имени — подключайте по IP.\n\n';

    s += '## 10. Порядок применения\n\n' + m.notes + '\n\n';
    s += '1. За 1–2 дня уменьшить `lease-time` до 10 минут.\n';
    s += '2. `/system backup save` + `/export`, скачать на ноут.\n';
    s += '3. WinBox **по MAC**, `/import file=geo_main.rsc`.\n';
    s += '4. Проверить интернет, 1С, DHCP, печать, Wi-Fi.\n';
    s += '5. Точки доступа, статика, списки, VPN.\n';
    s += '6. Ноут в порт станков → адрес из ' + S.cncNet + ', интернета нет.\n\n';

    s += '## 11. Замечания конфигуратора (' + V.length + ')\n\n';
    s += V.length ? V.map(function (v) {
      var lv = v.lv === 'bad' ? 'Ошибка' : v.lv === 'warn' ? 'Внимание' : 'Инфо';
      return '- **' + lv + '** · ' + v.t + ' — ' + v.d;
    }).join('\n') + '\n' : 'Замечаний нет.\n';

    s += '\n## 12. Устройства (' + GC.P.devices.length + ')\n\n';
    s += tbl(['Имя', 'IP', 'MAC', 'Сегмент', 'DHCP', 'Интернет', 'Группа'],
      GC.P.devices.map(function (x) {
        return [x.name, x.ip, x.mac || '—', d.segName(x.seg), x.dhcp, x.inet ? 'да' : 'нет', x.tier];
      })) + '\n';
    return s;
  };

  g.files = function () {
    var f = [
      { n: 'geo_main.rsc', gen: g.main, t: 'Основной роутер' },
      { n: 'geo_cap_office.rsc', gen: function () { return g.cap('office'); }, t: 'hAP офисного крыла' },
      { n: 'geo_cap_shop.rsc', gen: function () { return g.cap('shop'); }, t: 'hAP цеха + VLAN' },
      { n: 'geo_home.rsc', gen: function () { return g.site('home'); }, t: 'Домашний MikroTik' },
      { n: 'geo_mother.rsc', gen: function () { return g.site('mother'); }, t: 'MikroTik у матери' },
      { n: 'lists.rsc', gen: g.listsRSC, t: 'Только списки адресов' },
      { n: 'migration.rsc', gen: g.migration, t: 'Мост старой подсети' },
      { n: 'devices.csv', gen: g.devicesCSV, t: 'Устройства (Excel)' },
      { n: 'wifi.csv', gen: g.wifiCSV, t: 'Wi-Fi клиенты' },
      { n: 'lists.csv', gen: g.listsCSV, t: 'Все списки' },
      { n: 'vpn.csv', gen: g.vpnCSV, t: 'VPN-клиенты и ключи' },
      { n: 'topology.md', gen: g.mermaidMD, t: 'Схемы Mermaid' },
      { n: 'README.md', gen: g.docs, t: 'Описание и инструкция' },
      { n: 'project.json', gen: function () { return JSON.stringify(GC.P, null, 2); }, t: 'Проект для доработки' }
    ];
    GC.P.vpn.forEach(function (v) {
      var nm = v.name.replace(/[^\wА-Яа-яЁё\-]/g, '_');
      if (v.type === 'l2tp') {
        f.push({ n: 'l2tp_' + nm + '.txt', gen: function () { return g.client(v); }, t: 'L2TP ' + v.name });
      } else {
        f.push({ n: 'client_' + nm + '.conf', gen: function () { return g.client(v); }, t: 'Клиент ' + v.name });
      }
    });
    return f;
  };

  g.cache = {};
  g.build = function () {
    g.cache = {};
    var list = g.files();
    list.forEach(function (f) {
      var text = '';
      try { text = f.gen(); } catch (e) { text = '# Ошибка генерации: ' + (e && e.message || e); }
      g.cache[f.n] = text;
    });
    return list;
  };

  GC.gen = g;
})();