(function () {
  'use strict';
  var u = GC.u, d = GC.d;
  var raf = null, parts = [];

  function nodes() {
    var S = GC.P.settings;
    var c1 = d.capAt(1), c2 = d.capAt(2);
    function ip(name) {
      var f = GC.P.devices.find(function (x) { return x.name.indexOf(name) >= 0; });
      return f ? f.ip : '—';
    }
    return [
      { id: 'isp', x: 600, y: 34, w: 190, h: 44, t: 'Провайдер', s: S.wanDown + '/' + S.wanUp + ' Мбит · белый IP', c: 'var(--dom)', kind: 'cloud' },
      { id: 'rtr', x: 600, y: 146, w: 230, h: 66, t: 'GeoMain · RB951G', s: S.officeGw + ' · CAPsMAN', c: 'var(--cyan)', kind: 'router' },
      { id: 'hap1', x: 158, y: 296, w: 176, h: 52, t: 'hAP lite · крыло', s: c1.ip + ' · канал ' + c1.ch, c: 'var(--lime)', kind: 'ap' },
      { id: 'cis', x: 420, y: 296, w: 150, h: 52, t: 'Cisco · ядро LAN', s: '100M + 2x1G', c: 'var(--cyan)', kind: 'sw' },
      { id: 's1c', x: 700, y: 296, w: 150, h: 52, t: 'Сервер 1С', s: ip('1С'), c: 'var(--cyan)', kind: 'srv' },
      { id: 'e5', x: 928, y: 296, w: 160, h: 52, t: 'ether5 · резерв', s: 'обход Cisco при тегах', c: 'var(--txt3)', kind: 'port' },
      { id: 'nas1', x: 246, y: 414, w: 132, h: 46, t: 'Synology', s: ip('Synology основная'), c: 'var(--cyan)', kind: 'nas' },
      { id: 'nas2', x: 390, y: 414, w: 132, h: 46, t: 'Synology резерв', s: ip('Synology резерв'), c: 'var(--cyan)', kind: 'nas' },
      { id: 'rooms', x: 534, y: 414, w: 132, h: 46, t: 'Комнаты', s: GC.P.devices.filter(function (x) { return x.seg === 'office' && /ПК|Ноут/.test(x.name); }).length + ' рабочих мест', c: 'var(--blue)', kind: 'pc' },
      { id: 'vm', x: 678, y: 414, w: 132, h: 46, t: 'Хосты VM', s: 'Redmine · SCADA · Pi-hole', c: 'var(--violet)', kind: 'srv' },
      { id: 'poe', x: 420, y: 520, w: 170, h: 46, t: 'POE серверной', s: 'неуправляемый', c: 'var(--cyan)', kind: 'sw' },
      { id: 'nvr', x: 238, y: 616, w: 140, h: 46, t: 'Видеорегистраторы', s: GC.P.devices.filter(function (x) { return /Видеорег/.test(x.name); }).length + ' шт · No_Inets', c: 'var(--red)', kind: 'nas' },
      { id: 'mc', x: 560, y: 616, w: 150, h: 46, t: 'Медиаконвертер', s: 'оптика 2 волокна', c: 'var(--amber)', kind: 'port' },
      { id: 'left', x: 772, y: 676, w: 160, h: 48, t: 'Левый щит · POE', s: 'камеры + транзит', c: 'var(--amber)', kind: 'sw' },
      { id: 'right', x: 986, y: 676, w: 160, h: 48, t: 'Правый щит · POE', s: 'камеры + аплинк точки', c: 'var(--amber)', kind: 'sw' },
      { id: 'hap2', x: 986, y: 530, w: 174, h: 52, t: 'hAP lite · цех', s: c2.ip + ' · канал ' + c2.ch, c: 'var(--lime)', kind: 'ap' },
      { id: 'csw', x: 1160, y: 616, w: 140, h: 46, t: 'Свитч станков', s: (c2.cncPort || 'ether4') + ' точки', c: 'var(--amber)', kind: 'sw' },
      { id: 'cnc', x: 1160, y: 722, w: 150, h: 52, t: 'Станки · ЧПУ', s: S.cncNet + ' · ' + GC.P.devices.filter(function (x) { return x.seg === 'cnc'; }).length + ' шт', c: 'var(--amber)', kind: 'cnc' }
    ];
  }

  function links() {
    var S = GC.P.settings;
    return [
      { a: 'isp', b: 'rtr', c: 'var(--dom)', w: 3, lab: 'ether1 · WAN', flow: 1 },
      { a: 'rtr', b: 'hap1', c: 'var(--lime)', w: 2, lab: 'ether2', flow: 1 },
      { a: 'rtr', b: 'cis', c: 'var(--cyan)', w: 2.4, lab: 'ether3', flow: 1 },
      { a: 'rtr', b: 's1c', c: 'var(--cyan)', w: 2.4, lab: 'ether4 · 1G', flow: 1 },
      { a: 'rtr', b: 'e5', c: 'var(--txt4)', w: 1.6, lab: 'ether5', dash: '5 5', flow: 0 },
      { a: 'cis', b: 'nas1', c: 'var(--cyan)', w: 2, lab: '1G', flow: 1 },
      { a: 'cis', b: 'nas2', c: 'var(--cyan)', w: 2, lab: '1G', flow: 1 },
      { a: 'cis', b: 'rooms', c: 'var(--blue)', w: 1.8, lab: '100M', flow: 1 },
      { a: 'cis', b: 'vm', c: 'var(--violet)', w: 1.8, flow: 1 },
      { a: 'cis', b: 'poe', c: 'var(--cyan)', w: 1.8, flow: 1 },
      { a: 'poe', b: 'nvr', c: 'var(--red)', w: 1.6, flow: 1 },
      { a: 'poe', b: 'mc', c: 'var(--amber)', w: 2, flow: 1 },
      { a: 'mc', b: 'left', c: 'var(--amber)', w: 3, lab: 'оптика', fiber: 1, flow: 1 },
      { a: 'left', b: 'right', c: 'var(--amber)', w: 3, lab: 'оптика', fiber: 1, flow: 1 },
      { a: 'right', b: 'hap2', c: 'var(--lime)', w: 2.2, lab: 'ether1 · untag+tag', flow: 1 },
      { a: 'right', b: 'csw', c: 'var(--amber)', w: 2, flow: 1 },
      { a: 'hap2', b: 'csw', c: 'var(--amber)', w: 2.4, lab: (d.capAt(2).cncPort || 'ether4') + ' · станки', flow: 1 },
      { a: 'csw', b: 'cnc', c: 'var(--amber)', w: 2.4, flow: 1 },
      { a: 'hap2', b: 'rtr', c: 'var(--mag)', w: 1.8, lab: 'VLAN ' + S.cncVlan + ' поверх офисного L2', dash: '7 5', curve: -150, flow: 1 },
      { a: 'hap1', b: 'rtr', c: 'var(--red)', w: 1.4, lab: 'гостевой туннель', dash: '3 5', curve: 70, guest: 1, flow: 1 },
      { a: 'hap2', b: 'rtr', c: 'var(--red)', w: 1.4, dash: '3 5', curve: -230, guest: 1, flow: 1 }
    ];
  }

  function path(l, N) {
    var a = N.find(function (n) { return n.id === l.a; });
    var b = N.find(function (n) { return n.id === l.b; });
    if (!a || !b) return 'M0 0';
    var x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
    if (l.curve) {
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + l.curve;
      return 'M' + x1 + ' ' + y1 + ' Q' + mx + ' ' + my + ' ' + x2 + ' ' + y2;
    }
    var dx = x2 - x1, dy = y2 - y1;
    if (Math.abs(dy) > Math.abs(dx) * 0.6) {
      var mid = (y1 + y2) / 2;
      return 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + mid + ' ' + x2 + ' ' + mid + ' ' + x2 + ' ' + y2;
    }
    var mx2 = (x1 + x2) / 2;
    return 'M' + x1 + ' ' + y1 + ' C' + mx2 + ' ' + y1 + ' ' + mx2 + ' ' + y2 + ' ' + x2 + ' ' + y2;
  }

  function svg() {
    var U = GC.P.ui, glow = U.glow / 100;
    var N = nodes(), LK = links();
    var s = '<svg viewBox="0 0 1300 800" role="img" aria-label="Схема сети">';
    s += '<defs>';
    s += '<filter id="gl" x="-60%" y="-60%" width="220%" height="220%">';
    s += '<feGaussianBlur stdDeviation="' + (2.6 * glow).toFixed(2) + '" result="b"/>';
    s += '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    s += '<linearGradient id="rg" x1="0" y1="0" x2="1" y2="1">';
    s += '<stop offset="0" stop-color="var(--dom)"/><stop offset="1" stop-color="var(--cyan)"/></linearGradient>';
    s += '<pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">';
    s += '<path d="M40 0H0V40" fill="none" stroke="var(--line)" stroke-width=".6" opacity=".5"/></pattern>';
    s += '<pattern id="pCnc" width="8" height="8" patternUnits="userSpaceOnUse">';
    s += '<path d="M0 8L8 0" stroke="var(--amber)" stroke-width="1.4" opacity=".5"/></pattern>';
    s += '</defs>';

    if (U.grid) s += '<rect width="1300" height="800" fill="url(#grid)"/>';

    s += '<g opacity="' + (U.ghost ? 0.25 : 0.55) + '">';
    s += '<rect x="330" y="14" width="620" height="330" rx="20" fill="none" stroke="var(--line2)" stroke-dasharray="4 6"/>';
    s += '<text x="346" y="36" class="tsub" fill="var(--txt3)">СЕРВЕРНАЯ</text>';
    s += '<rect x="700" y="580" width="580" height="200" rx="20" fill="none" stroke="var(--amber)" stroke-dasharray="4 6" opacity=".5"/>';
    s += '<text x="716" y="602" class="tsub" fill="var(--amber)">ЦЕХ · ЩИТЫ</text>';
    s += '<rect x="1090" y="586" width="180" height="188" rx="16" fill="url(#pCnc)" opacity=".35"/>';
    s += '</g>';

    s += '<g id="links" filter="url(#gl)">';
    LK.forEach(function (l, i) {
      if (l.guest && !U.iso) return;
      s += '<path id="lp' + i + '" class="tlink" d="' + path(l, N) + '" stroke="' + l.c +
        '" stroke-width="' + l.w + '" ' + (l.dash ? 'stroke-dasharray="' + l.dash + '" ' : '') +
        'opacity="' + (U.ghost ? 0.3 : 0.72) + '" data-link="' + i + '"/>';
      if (l.fiber) {
        s += '<path d="' + path(l, N) + '" class="tlink" stroke="var(--warm)" stroke-width=".8" opacity=".35" stroke-dasharray="1 7"/>';
      }
    });
    s += '</g><g id="parts"></g>';

    if (U.labels) {
      s += '<g>';
      LK.forEach(function (l) {
        if (!l.lab) return;
        if (l.guest && !U.iso) return;
        var a = N.find(function (n) { return n.id === l.a; });
        var b = N.find(function (n) { return n.id === l.b; });
        var mx = (a.x + b.x) / 2;
        var my = (a.y + b.y) / 2 + (l.curve ? l.curve * 0.55 : 0);
        s += '<text x="' + mx + '" y="' + (my - 6) + '" class="tport" text-anchor="middle" opacity=".85">' + u.esc(l.lab) + '</text>';
      });
      s += '</g>';
    }

    [0, 1, 2].forEach(function (i) {
      if (!GC.P.caps[i]) return;
      var c = GC.P.caps[i];
      var hostId = i === 0 ? 'rtr' : i === 1 ? 'hap1' : 'hap2';
      var host = N.find(function (n) { return n.id === hostId; });
      var cx = host.x, cy = host.y - (i === 0 ? 38 : 30);
      var arcs = '';
      for (var k = 1; k <= 3; k++) {
        arcs += '<path d="M' + (cx - k * 13) + ' ' + (cy - k * 4) + ' A' + (k * 16) + ' ' + (k * 16) +
          ' 0 0 1 ' + (cx + k * 13) + ' ' + (cy - k * 4) + '" fill="none" stroke="var(--lime)" stroke-width="1.6" opacity="' + (0.5 - k * 0.1) + '"/>';
      }
      s += '<g class="tnode" data-node="' + hostId + '">' + arcs +
        '<text x="' + cx + '" y="' + (cy - 22) + '" class="tport" text-anchor="middle" fill="var(--lime)">ch ' + c.ch + '</text></g>';
    });

    N.forEach(function (n) {
      var x = n.x - n.w / 2, y = n.y - n.h / 2;
      var fill = U.ghost ? 'none' : 'var(--surface2)';
      s += '<g class="tnode" data-node="' + n.id + '" tabindex="0">';
      if (n.kind === 'cloud') {
        s += '<rect class="nbox" x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h +
          '" rx="22" fill="' + fill + '" stroke="' + n.c + '" stroke-width="1.6"/>';
      } else if (n.kind === 'router') {
        s += '<rect class="nbox" x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h +
          '" rx="14" fill="' + (U.ghost ? 'none' : 'url(#rg)') + '" stroke="' + n.c + '" stroke-width="2"/>';
        for (var k = 0; k < 5; k++) {
          s += '<rect x="' + (x + 16 + k * 40) + '" y="' + (y + n.h - 13) + '" width="26" height="7" rx="2" fill="var(--bg)" opacity=".8"/>';
          s += '<text x="' + (x + 29 + k * 40) + '" y="' + (y + n.h - 16) + '" class="tport" text-anchor="middle" fill="var(--bg)">e' + (k + 1) + '</text>';
        }
      } else {
        s += '<rect class="nbox" x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h +
          '" rx="11" fill="' + fill + '" stroke="' + n.c + '" stroke-width="1.5"/>';
        s += '<rect x="' + x + '" y="' + y + '" width="3.5" height="' + n.h + '" rx="2" fill="' + n.c + '"/>';
      }
      var tc = (n.kind === 'router' && !U.ghost) ? 'var(--bg)' : 'var(--txt)';
      s += '<text x="' + n.x + '" y="' + (n.y - (n.kind === 'router' ? 4 : 2)) + '" class="tlabel" text-anchor="middle" fill="' + tc + '">' + u.esc(n.t) + '</text>';
      if (U.labels) {
        var extra = (n.kind === 'router' && !U.ghost) ? 'fill="var(--bg)" opacity=".8"' : '';
        s += '<text x="' + n.x + '" y="' + (n.y + 13) + '" class="tsub" text-anchor="middle" ' + extra + '>' + u.esc(n.s) + '</text>';
      }
      s += '</g>';
    });

    s += '</svg>';
    return s;
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    parts = [];
  }

  function start() {
    stop();
    var wrap = u.$('#topoSvg');
    if (!wrap) return;
    var svgEl = wrap.querySelector('svg');
    if (!svgEl) return;
    var host = svgEl.querySelector('#parts');
    if (!host) return;
    var U = GC.P.ui;
    if (!U.anim || U.particles === 0) return;

    links().forEach(function (l, i) {
      if (!l.flow) return;
      if (l.guest && !U.iso) return;
      var p = svgEl.querySelector('#lp' + i);
      if (!p || typeof p.getTotalLength !== 'function') return;
      var len = 0;
      try { len = p.getTotalLength(); } catch (e) { return; }
      if (!len) return;
      for (var k = 0; k < U.particles; k++) {
        var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('r', l.fiber ? 2.4 : 1.9);
        c.setAttribute('fill', l.c);
        c.setAttribute('opacity', '.95');
        host.appendChild(c);
        parts.push({ el: c, path: p, len: len, off: k / U.particles, sp: l.fiber ? 0.16 : 0.24 });
      }
    });
    if (!parts.length) return;

    var t0 = performance.now();
    function loop(t) {
      var dt = (t - t0) / 1000;
      var speed = GC.P.ui.flowSpeed;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var frac = ((dt * p.sp * speed) + p.off) % 1;
        var pt;
        try { pt = p.path.getPointAtLength(frac * p.len); } catch (e) { continue; }
        p.el.setAttribute('cx', pt.x);
        p.el.setAttribute('cy', pt.y);
        p.el.setAttribute('opacity', (0.35 + 0.6 * Math.sin(frac * Math.PI)).toFixed(2));
      }
      raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
  }

  function bind() {
    var wrap = u.$('#topoSvg');
    if (!wrap) return;
    var tip = u.$('#ttip');
    var N = nodes(), LK = links();
    var extra = {
      rtr: 'CAPsMAN-контроллер и шлюз всех сегментов.',
      cis: 'Оба гигабитных порта заняты Synology — аплинк к роутеру 100M.',
      hap2: 'Офисный SSID локально, станки на ' + (d.capAt(2).cncPort || 'ether4') + ' через VLAN ' + GC.P.settings.cncVlan + '.',
      cnc: 'Изолированы. Интернет — только CNC_TO_INET, в офис — только CNC_TO_LAN.',
      csw: 'Отдельный физический свитч. Не смешивать с POE-свитчом камер.'
    };

    u.$$('.tnode', wrap).forEach(function (el) {
      var id = el.getAttribute('data-node');
      el.addEventListener('mouseenter', function () {
        var n = N.find(function (x) { return x.id === id; });
        if (!n || !tip) return;
        tip.innerHTML = '<b>' + u.esc(n.t) + '</b><div class="mono">' + u.esc(n.s) + '</div>' +
          (extra[id] ? '<div class="note" style="margin-top:5px">' + u.esc(extra[id]) + '</div>' : '');
        tip.classList.add('on');
        u.$$('.tnode', wrap).forEach(function (o) { if (o !== el) o.classList.add('dim'); });
        u.$$('path[data-link]', wrap).forEach(function (p) {
          var l = LK[+p.getAttribute('data-link')];
          p.style.opacity = (l && (l.a === id || l.b === id)) ? '1' : '.12';
        });
      });
      el.addEventListener('mousemove', function (e) {
        if (!tip) return;
        var r = wrap.getBoundingClientRect();
        tip.style.left = u.clamp(e.clientX - r.left + 14, 8, Math.max(8, r.width - 260)) + 'px';
        tip.style.top = u.clamp(e.clientY - r.top + 14, 8, Math.max(8, r.height - 110)) + 'px';
      });
      el.addEventListener('mouseleave', function () {
        if (tip) tip.classList.remove('on');
        u.$$('.tnode', wrap).forEach(function (o) { o.classList.remove('dim'); });
        u.$$('path[data-link]', wrap).forEach(function (p) { p.style.opacity = ''; });
      });
      el.addEventListener('click', function () {
        if (id === 'cnc' || id === 'csw') { GC.P.ui.tab = 'devices'; GC.tState.seg = 'cnc'; }
        else if (id === 'rtr') { GC.P.ui.tab = 'network'; }
        else if (id === 'hap1' || id === 'hap2') { GC.P.ui.tab = 'wifi'; }
        else { GC.P.ui.tab = 'devices'; GC.tState.seg = 'office'; }
        GC.store.mark();
        GC.ui.render();
      });
    });
    start();
  }

  GC.topo = { svg: svg, bind: bind, start: start, stop: stop };
})();