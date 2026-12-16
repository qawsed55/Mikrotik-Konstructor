/* =====================================================================
   Балуны групп: наведение на любой бейдж группы, списка или сегмента
   показывает суть — лимиты, приоритеты, доступы и ограничения.
   Работает по всей программе через делегирование.
   ===================================================================== */
(function () {
  'use strict';
  var u = GC.u;
  var el = null, arrow = null, timer = 0, current = null;

  var ALIAS = {
    'TRUSTED': 'tier:TRUSTED', 'PRIO': 'tier:PRIO', 'VOICE': 'tier:VOICE',
    'DEF': 'tier:DEF', 'DEFAULT': 'tier:DEF', 'LOW': 'tier:LOW', 'GUEST': 'tier:GUEST',
    'ОФИС': 'seg:office', 'ЦЕХ': 'seg:cnc', 'ГОСТИ': 'seg:guest',
    'ТРАНЗИТ': 'seg:transit', 'ДОМ': 'seg:home', 'МАТЬ': 'seg:mother',
    'ИНТЕРНЕТ': 'seg:wan', 'ВНЕШНИЙ': 'seg:wan', 'РОУТЕР': 'seg:router',
    'VPN': 'seg:vpnF', 'VPN FULL': 'seg:vpnF', 'VPN LIMITED': 'seg:vpnL',
    'WG': 'seg:vpnF', 'L2TP': 'seg:vpnF', 'TRANSIT': 'seg:transit',
    'ДА': 'inet:on', 'НЕТ': 'inet:off',
    'STATIC': 'dhcp:static', 'RESERVE': 'dhcp:reserve', 'DYNAMIC': 'dhcp:dynamic',
    'CAP': 'cap'
  };
  var COLS = {
    'ИМЯ': null, 'IP': null, 'MAC': null, 'ТИП': null,
    'CAP': 'cap', 'СЕГМЕНТ': null, 'DHCP': null, 'ИНТЕРНЕТ': null, 'ГРУППА': null
  };

  function meta(id) {
    if (!id || !GC.P) return null;
    var p = String(id).split(':'), k = p[0], v = p[1];
    if (k === 'tier') return GC.data.tierMeta(v);
    if (k === 'list') return GC.data.listMeta(v);
    if (k === 'seg') return GC.data.segMeta(v);
    if (k === 'dhcp') return GC.data.staticMeta('dhcp' + v.charAt(0).toUpperCase() + v.slice(1));
    if (k === 'inet') return GC.data.staticMeta(v === 'on' ? 'inetOn' : 'inetOff');
    return GC.data.staticMeta(id);
  }

  function norm(s) {
    return String(s || '').replace(/×\d+/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
  }

  function resolve(target) {
    if (!target || !target.closest) return null;
    var explicit = target.closest('[data-tip]');
    if (explicit) return { id: explicit.getAttribute('data-tip'), anchor: explicit };

    var bdg = target.closest('.bdg');
    if (bdg) {
      var t = norm(bdg.textContent);
      if (t === 'ДА' || t === 'НЕТ') {
        if (bdg.closest('[data-inet]') || bdg.closest('td.c-inet')) return { id: ALIAS[t], anchor: bdg };
        return null;
      }
      if (ALIAS[t]) return { id: ALIAS[t], anchor: bdg };
      if (GC.d.listNames().indexOf(String(bdg.textContent).trim()) >= 0) {
        return { id: 'list:' + String(bdg.textContent).trim(), anchor: bdg };
      }
      return null;
    }
    var lname = target.closest('.lcard-h b');
    if (lname) return { id: 'list:' + lname.textContent.trim(), anchor: lname };

    var qn = target.closest('.qname');
    if (qn) {
      var hit = GC.P.qos.find(function (x) { return qn.textContent.indexOf(x.n) >= 0 || qn.textContent.indexOf(x.k) >= 0; });
      if (hit) return { id: 'tier:' + hit.k, anchor: qn };
    }
    var hl = target.closest('.hlabel');
    if (hl) {
      var key = norm(hl.textContent);
      if (COLS[key]) return { id: COLS[key], anchor: hl };
      if (key === 'ГРУППА') return { id: 'tier:DEF', anchor: hl };
      return null;
    }
    var chip = target.closest('.secchip');
    if (chip && GC.d.listNames().indexOf(chip.textContent.trim()) >= 0) {
      return { id: 'list:' + chip.textContent.trim(), anchor: chip };
    }
    return null;
  }

  function html(m) {
    var rows = (m.rows || []).map(function (r) {
      return '<div class="gtip-row"><dt>' + u.esc(r[0]) + '</dt><dd>' + r[1] + '</dd></div>';
    }).join('');
    return '<div class="gtip-h"><b>' + u.esc(m.title) + '</b>' +
      (m.kind ? '<span class="gtip-kind">' + u.esc(m.kind) + '</span>' : '') + '</div>' +
      '<div class="gtip-scroll">' +
      (m.desc ? '<div class="gtip-d">' + u.esc(m.desc) + '</div>' : '') +
      (rows ? '<div class="gtip-rows">' + rows + '</div>' : '') +
      (m.note ? '<div class="gtip-note">' + u.esc(m.note) + '</div>' : '') + '</div>';
  }

  function place(anchor) {
    var r = anchor.getBoundingClientRect();
    var w = el.offsetWidth, h = el.offsetHeight;
    var left = u.clamp(r.left + r.width / 2 - w / 2, 8, Math.max(8, window.innerWidth - w - 8));
    var below = r.bottom + 10;
    var up = r.top - h - 10;
    var top, isBelow;
    if (below + h <= window.innerHeight - 8) { top = below; isBelow = true; }
    else if (up >= 8) { top = up; isBelow = false; }
    else { top = u.clamp(below, 8, Math.max(8, window.innerHeight - h - 8)); isBelow = true; }
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    var ax = u.clamp(r.left + r.width / 2 - 5, left + 10, left + w - 20);
    arrow.style.left = ax + 'px';
    arrow.style.top = (isBelow ? top - 5 : top + h - 5) + 'px';
    arrow.classList.toggle('below', !isBelow);
  }

  function show(id, anchor) {
    var m = meta(id);
    if (!m) return;
    if (!el) {
      el = document.createElement('div');
      el.className = 'gtip';
      el.setAttribute('role', 'tooltip');
      document.body.appendChild(el);
      arrow = document.createElement('div');
      arrow.className = 'gtip-arrow';
      document.body.appendChild(arrow);
    }
    el.style.setProperty('--tc', m.color || 'var(--cyan)');
    arrow.style.setProperty('--tc', m.color || 'var(--cyan)');
    el.innerHTML = html(m);
    el.classList.add('on');
    arrow.classList.add('on');
    place(anchor);
    current = anchor;
  }

  function hide() {
    clearTimeout(timer);
    timer = 0;
    current = null;
    if (el) el.classList.remove('on');
    if (arrow) arrow.classList.remove('on');
  }

  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'touch') return;
    var hit = resolve(e.target);
    if (!hit) return;
    if (current === hit.anchor) return;
    clearTimeout(timer);
    timer = setTimeout(function () { show(hit.id, hit.anchor); }, 110);
  });
  document.addEventListener('pointerout', function (e) {
    if (!current) return;
    var to = e.relatedTarget;
    if (to && current.contains && current.contains(to)) return;
    if (to && to.closest && (to.closest('.gtip') === el)) return;
    hide();
  });
  document.addEventListener('focusin', function (e) {
    var hit = resolve(e.target);
    if (hit) show(hit.id, hit.anchor);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch') { if (current && !e.target.closest('[data-tip],.bdg,.lcard-h b,.qname,.hlabel')) hide(); return; }
    var hit = resolve(e.target);
    if (!hit) { hide(); return; }
    if (e.target.closest('input,select,textarea,button')) return;
    if (current === hit.anchor) hide(); else show(hit.id, hit.anchor);
  }, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });

  GC.tips = { show: show, hide: hide, meta: meta };
})();