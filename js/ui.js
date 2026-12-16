(function () {
  'use strict';
  var u = GC.u, d = GC.d;
  var ui = {};
  GC.views = GC.views || {};

  /* ---------- тосты ---------- */
  ui.toast = function (msg, kind, action) {
    var host = u.$('#toasts');
    if (!host) return;
    var t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.innerHTML = '<i class="ic"></i><span>' + u.esc(msg) + '</span>';
    var killed = false;
    function kill() {
      if (killed) return;
      killed = true;
      t.classList.add('out');
      setTimeout(function () { t.remove(); }, 260);
    }
    if (action) {
      var b = document.createElement('button');
      b.className = 'btn sm';
      b.textContent = action.label;
      b.onclick = function (e) { e.stopPropagation(); action.fn(); kill(); };
      t.appendChild(b);
    }
    host.appendChild(t);
    var timer = setTimeout(kill, action ? 8000 : 3400);
    t.addEventListener('click', function (e) {
      if (e.target.tagName !== 'BUTTON') { clearTimeout(timer); kill(); }
    });
  };

  /* ---------- панели ---------- */
  ui.openDrawer = function (html) {
    u.$('#drawer').innerHTML = html;
    u.$('#drawer').classList.add('on');
    u.$('#scrim').classList.add('on');
  };
  ui.closeDrawer = function () {
    u.$('#drawer').classList.remove('on');
    u.$('#scrim').classList.remove('on');
  };
  ui.openModal = function (html) {
    u.$('#modalIn').innerHTML = html;
    u.$('#modal').classList.add('on');
  };
  ui.closeModal = function () { u.$('#modal').classList.remove('on'); };

  /* ---------- вкладки ---------- */
  function tabCount(kind) {
    if (kind === 'devices') return GC.P.devices.length;
    if (kind === 'wifi') return GC.P.wifi.length;
    if (kind === 'lists') return d.listNames().length;
    if (kind === 'vpn') return GC.P.vpn.length;
    if (kind === 'diagrams') return Object.keys(GC.gen.DIAGS).length;
    return 0;
  }
  ui.renderTabs = function () {
    u.$('#tabs').innerHTML = GC.model.TABS.map(function (t) {
      var on = GC.P.ui.tab === t.k;
      return '<button class="tab ' + (on ? 'on' : '') + '" data-tab="' + t.k + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">' +
        t.ic + '</svg><span>' + t.n + '</span>' +
        (t.count ? '<span class="tcount">' + tabCount(t.count) + '</span>' : '') + '</button>';
    }).join('');
    u.$$('#tabs .tab').forEach(function (b) {
      b.onclick = function () {
        var next = b.getAttribute('data-tab');
        if (next === GC.P.ui.tab) return;
        var cur = GC.views[GC.P.ui.tab];
        if (cur && typeof cur.leave === 'function') cur.leave();
        GC.P.ui.tab = next;
        ui.closeDrawer();
        GC.store.mark();
        ui.render();
        GC.store.tick(700, 0.04);
      };
    });
  };

  /* ---------- визуальные настройки ---------- */
  ui.applyUI = function () {
    if (GC.mm && GC.mm.ensure) GC.mm.ensure(GC.P);
    var U = GC.P.ui;
    var root = document.documentElement;
    root.dataset.pal = U.pal;
    root.style.setProperty('--dens', U.density);
    root.style.setProperty('--glow', U.glow / 100);
    root.style.setProperty('--blur', U.bgBlur + 'px');
    GC.sound = !!U.sound;
    var bs = u.$('#bSound');
    if (bs) {
      bs.style.color = GC.sound ? 'var(--cyan)' : '';
      bs.title = GC.sound ? 'Звук включён — нажмите, чтобы выключить' : 'Звук выключен — нажмите, чтобы включить';
    }
    var w = u.$('#sndWave');
    if (w) w.style.opacity = GC.sound ? '1' : '.2';
  };

  /* ---------- карточки панели ---------- */
  function slider(id, label, val, min, max, step, unit) {
    return '<div class="ctl"><div class="ctl-l"><label for="' + id + '">' + label + '</label>' +
      '<span class="ctl-v" id="' + id + 'V">' + val + (unit || '') + '</span></div>' +
      '<input type="range" id="' + id + '" min="' + min + '" max="' + max +
      '" step="' + (step || 1) + '" value="' + val + '"></div>';
  }
  function toggle(id, label, on) {
    return '<div class="sw ' + (on ? 'on' : '') + '" data-sw="' + id + '"><span>' + label + '</span><i></i></div>';
  }

  function cardChannel() {
    var S = GC.P.settings;
    return '<div class="rcard"><h4>Канал и очередь</h4>' +
      slider('rWd', 'Канал ↓', S.wanDown, 10, 200, 5, ' Мбит') +
      slider('rWu', 'Канал ↑', S.wanUp, 10, 200, 5, ' Мбит') +
      slider('rQl', 'Загрузка очереди', S.queueLoad, 80, 100, 1, ' %') +
      '<div class="note" id="railNote1"></div></div>';
  }
  function cardShaper() {
    return '<div class="rcard"><h4>Шейпер</h4>' +
      slider('rDef', 'Обычные, на клиента', d.tierOf('DEF').cap, 1, 50, 1, ' Мбит') +
      slider('rTru', 'Доверенные, на клиента', d.tierOf('TRUSTED').cap, 5, 50, 1, ' Мбит') +
      '<div class="ctl"><div class="ctl-l"><label>Гости ↓</label>' +
      '<span class="ctl-v">' + d.tierOf('GUEST').cap + ' Мбит</span></div>' +
      '<div class="step"><button data-guest="-1">−</button><span>' +
      d.tierOf('GUEST').cap + ' Мбит</span><button data-guest="1">+</button></div></div>' +
      '<div class="note" id="railNote2"></div></div>';
  }
  function cardVisual() {
    var U = GC.P.ui;
    return '<div class="rcard"><h4>Визуализация</h4>' +
      slider('rSp', 'Скорость потоков', U.flowSpeed, 0, 3, 0.1, '×') +
      slider('rPa', 'Частиц на линк', U.particles, 0, 8, 1, '') +
      slider('rGl', 'Свечение', U.glow, 0, 100, 5, '%') +
      slider('rBl', 'Размытие фона', U.bgBlur, 0, 30, 1, 'px') +
      toggle('labels', 'Подписи адресов', U.labels) +
      toggle('iso', 'Изоляция и туннели', U.iso) +
      toggle('anim', 'Анимация потоков', U.anim) +
      toggle('grid', 'Сетка и направляющие', U.grid) +
      toggle('ghost', 'Призрачный режим', U.ghost) + '</div>';
  }
  function cardPalette() {
    var U = GC.P.ui;
    return '<div class="rcard"><h4>Вид и палитра</h4>' +
      '<div class="ctl"><div class="ctl-l"><label>Плотность таблиц</label></div>' +
      '<select id="rDens">' +
      '<option value="0.7" ' + (U.density == 0.7 ? 'selected' : '') + '>компактно</option>' +
      '<option value="1" ' + (U.density == 1 ? 'selected' : '') + '>обычно</option>' +
      '<option value="1.45" ' + (U.density == 1.45 ? 'selected' : '') + '>просторно</option>' +
      '</select></div>' +
      '<div class="ctl"><div class="ctl-l"><label>Палитра</label></div>' +
      '<select id="rPal">' +
      '<option value="petrol" ' + (U.pal === 'petrol' ? 'selected' : '') + '>Petrol · серверная</option>' +
      '<option value="workshop" ' + (U.pal === 'workshop' ? 'selected' : '') + '>Workshop · цех</option>' +
      '<option value="deep" ' + (U.pal === 'deep' ? 'selected' : '') + '>Deep · ночь</option>' +
      '</select></div></div>';
  }
  function cardActions() {
    return '<div class="rcard"><h4>Действия</h4>' +
      '<div class="row tight">' +
      '<button class="btn sm g" id="rReset" style="flex:1">Сброс вида</button>' +
      '<button class="btn sm g" id="rRand" style="flex:1">Демо-разброс</button></div>' +
      '<div class="row tight mt"><button class="btn sm p" id="rExp" style="flex:1">Экспорт проекта</button></div>' +
      '<div class="note mt">Всё применяется сразу. Данные автосохраняются в браузере.</div></div>';
  }

  ui.slider = slider;
  ui.toggle = toggle;

  ui.renderRail = function () {
    var host = u.$('#rail');
    var isDg = GC.P.ui.tab === 'diagrams' && GC.views.diagrams && GC.views.diagrams.railHTML;
    var html = '<div class="rail-h"><b>' + (isDg ? 'Параметры схемы' : 'Живые параметры') + '</b><span class="ln"></span></div>';
    if (isDg) {
      html += GC.views.diagrams.railHTML() + cardPalette() + cardActions();
    } else {
      html += cardChannel() + cardShaper() + cardVisual() + cardPalette() + cardActions();
    }
    host.innerHTML = html;
    ui.railNotes();
    bindRailCommon();
    if (isDg) GC.views.diagrams.bindRail();
  };

  function bindRailCommon() {
    function bindRange(id, fn, unit) {
      var el = u.$('#' + id);
      if (!el) return;
      el.oninput = function () {
        var v = parseFloat(el.value);
        fn(v);
        var lb = u.$('#' + id + 'V');
        if (lb) lb.textContent = v + (unit || '');
        GC.store.mark();
        ui.liveRefresh(id);
      };
    }
    bindRange('rWd', function (v) { GC.P.settings.wanDown = v; }, ' Мбит');
    bindRange('rWu', function (v) { GC.P.settings.wanUp = v; }, ' Мбит');
    bindRange('rQl', function (v) { GC.P.settings.queueLoad = v; }, ' %');
    bindRange('rDef', function (v) { d.tierOf('DEF').cap = v; }, ' Мбит');
    bindRange('rTru', function (v) { d.tierOf('TRUSTED').cap = v; }, ' Мбит');
    bindRange('rSp', function (v) { GC.P.ui.flowSpeed = v; }, '×');
    bindRange('rPa', function (v) { GC.P.ui.particles = v; }, '');
    bindRange('rGl', function (v) {
      GC.P.ui.glow = v;
      document.documentElement.style.setProperty('--glow', v / 100);
    }, '%');
    bindRange('rBl', function (v) {
      GC.P.ui.bgBlur = v;
      document.documentElement.style.setProperty('--blur', v + 'px');
    }, 'px');

    u.$$('[data-sw]').forEach(function (el) {
      el.onclick = function () {
        var k = el.getAttribute('data-sw');
        GC.P.ui[k] = !GC.P.ui[k];
        GC.store.mark();
        ui.render();
        GC.store.tick(GC.P.ui[k] ? 760 : 420);
      };
    });
    u.$$('[data-guest]').forEach(function (b) {
      b.onclick = function () {
        GC.store.mut(function () {
          var t = d.tierOf('GUEST');
          t.cap = u.clamp(t.cap + Number(b.getAttribute('data-guest')), 1, 20);
        }, 'Лимит гостей: ' + d.tierOf('GUEST').cap + ' Мбит');
      };
    });

    var dens = u.$('#rDens');
    if (dens) dens.onchange = function (e) {
      GC.P.ui.density = parseFloat(e.target.value);
      document.documentElement.style.setProperty('--dens', GC.P.ui.density);
      GC.store.mark();
    };
    var pal = u.$('#rPal');
    if (pal) pal.onchange = function (e) {
      GC.P.ui.pal = e.target.value;
      document.documentElement.dataset.pal = GC.P.ui.pal;
      GC.store.mark(); ui.render(); GC.store.tick(620);
    };
    var reset = u.$('#rReset');
    if (reset) reset.onclick = function () {
      GC.store.mut(function () {
        var def = GC.model.seed().ui;
        ['density', 'pal', 'flowSpeed', 'particles', 'glow', 'bgBlur',
          'labels', 'iso', 'anim', 'grid', 'ghost'].forEach(function (k) { GC.P.ui[k] = def[k]; });
        ui.applyUI();
      }, 'Вид сброшен');
    };
    var rand = u.$('#rRand');
    if (rand) rand.onclick = function () {
      GC.store.mut(function () {
        GC.P.qos.forEach(function (t) { t.clients = Math.round(Math.random() * 18); });
        GC.P.ui.flowSpeed = Number((0.4 + Math.random() * 2.2).toFixed(1));
        GC.P.ui.particles = 1 + Math.floor(Math.random() * 6);
        GC.P.ui.glow = 20 + Math.floor(Math.random() * 70);
      }, 'Демо-разброс применён');
    };
    var exp = u.$('#rExp');
    if (exp) exp.onclick = function () { GC.P.ui.tab = 'export'; GC.store.mark(); ui.render(); };
  }

  ui.railNotes = function () {
    var gsum = GC.P.qos.reduce(function (a, t) { return a + t.g; }, 0);
    var n1 = u.$('#railNote1'), n2 = u.$('#railNote2');
    if (n1) {
      n1.innerHTML = 'Потолок: <b class="mono" style="color:var(--cyan)">' +
        d.rootDown() + ' / ' + d.rootUp() + ' Мбит</b>. Ниже 100 % — иначе буферизует провайдер.';
    }
    if (n2) {
      n2.innerHTML = 'Σ гарантий ' + gsum + ' Мбит из ' + d.rootDown() + ' Мбит ' +
        (gsum > d.rootDown()
          ? '<b style="color:var(--red)">— перебор</b>'
          : '<span style="color:var(--lime)">— ок</span>');
    }
  };

  ui.liveRefresh = function (src) {
    if (['rWd', 'rWu', 'rQl', 'rDef', 'rTru'].indexOf(src) >= 0) ui.railNotes();
    if (src === 'rSp' || src === 'rPa') GC.topo.start();
    var v = GC.views[GC.P.ui.tab];
    if (v && typeof v.refresh === 'function') v.refresh(src);
    else if (GC.P.ui.tab === 'export') ui.renderView();
  };

  /* ---------- вставка списком ---------- */
  ui.pasteModal = function (kind) {
    var titles = { devices: 'Устройства', wifi: 'Wi-Fi клиенты', lists: 'Записи списка' };
    var samples = {
      devices: '192.168.11.201 ; AA:BB:CC:DD:EE:FF ; ПК Иванов ; office ; DEF ; да\n192.168.66.104 ; ; Станок 4 ; cnc ; LOW ; нет',
      wifi: 'AA:BB:CC:DD:EE:FF ; TRUSTED ; Ноутбук Петрова ; 192.168.11.57\n11:22:33:44:55:66 ; DEF ; Телефон Сидорова',
      lists: '192.168.11.60 ; инженерный ПК\n192.168.11.61 ; технолог'
    };
    var hints = {
      devices: 'IP ; MAC ; имя ; сегмент (office|cnc|guest) ; группа (PRIO|VOICE|TRUSTED|DEF|LOW) ; интернет (да|нет). Пустые поля можно опускать.',
      wifi: 'MAC ; группа (TRUSTED|DEF|LOW) ; владелец ; IP. Одна строка — один клиент.',
      lists: 'Значение ; подпись. Подпись необязательна. Строки с # игнорируются.'
    };
    var listSel = kind === 'lists'
      ? '<div class="f mb"><label>В какой список</label><select id="psList">' +
        d.listNames().map(function (n) { return '<option>' + n + '</option>'; }).join('') + '</select></div>'
      : '';

    ui.openModal(
      '<div class="card-h"><h3>Вставить: ' + titles[kind] + '</h3>' +
      '<span class="sub">одна строка — одна запись</span>' +
      '<button class="btn g ic" data-close-modal>✕</button></div>' +
      '<div class="card-b">' + listSel +
      '<div class="f"><label>Текст</label><textarea id="psText" rows="10" placeholder="' +
      u.esc(samples[kind]) + '"></textarea><span class="hint">' + u.esc(hints[kind]) + '</span></div>' +
      '<div class="row mt"><button class="btn g sm" id="psDemo">Подставить пример</button>' +
      '<span class="sp"></span><button class="btn p" id="psOk">Разобрать и добавить</button></div>' +
      '<div id="psReport" class="mt"></div></div>');

    u.$('#psDemo').onclick = function () { u.$('#psText').value = samples[kind]; };
    u.$('#psOk').onclick = function () {
      var lines = u.$('#psText').value.split(/\r?\n/)
        .map(function (s) { return s.trim(); })
        .filter(function (s) { return s && s.charAt(0) !== '#'; });
      var ok = [], bad = [];

      if (kind === 'devices') {
        lines.forEach(function (l, i) {
          var p = l.split(/[;\t]/).map(function (s) { return s.trim(); });
          if (!u.isIP(p[0])) { bad.push((i + 1) + ': нет IP'); return; }
          ok.push({
            id: u.uid(), ip: p[0], mac: (p[1] || '').toUpperCase(),
            name: p[2] || ('Устройство ' + p[0]),
            seg: ['office', 'cnc', 'guest'].indexOf(p[3]) >= 0 ? p[3] : (d.segOf(p[0]) === 'cnc' ? 'cnc' : 'office'),
            tier: ['PRIO', 'VOICE', 'TRUSTED', 'DEF', 'LOW'].indexOf(p[4]) >= 0 ? p[4] : 'DEF',
            inet: (p[5] || 'да').toLowerCase() !== 'нет',
            role: '', dhcp: p[1] ? 'reserve' : 'static', port: '', notes: ''
          });
        });
        if (ok.length) GC.store.mut(function () { GC.P.devices = GC.P.devices.concat(ok); }, 'Добавлено устройств: ' + ok.length);
      } else if (kind === 'wifi') {
        lines.forEach(function (l, i) {
          var p = l.split(/[;\t]/).map(function (s) { return s.trim(); });
          if (!u.isMac(p[0])) { bad.push((i + 1) + ': нет MAC'); return; }
          ok.push({
            id: u.uid(), mac: p[0].toUpperCase(),
            group: ['TRUSTED', 'DEF', 'LOW'].indexOf(p[1]) >= 0 ? p[1] : 'DEF',
            owner: p[2] || 'Клиент', ip: u.isIP(p[3]) ? p[3] : '', ssid: 'office', notes: ''
          });
        });
        if (ok.length) GC.store.mut(function () { GC.P.wifi = GC.P.wifi.concat(ok); }, 'Добавлено клиентов: ' + ok.length);
      } else {
        var name = u.$('#psList').value;
        lines.forEach(function (l, i) {
          var p = l.split(/[;\t]/).map(function (s) { return s.trim(); });
          if (!u.isIP(p[0]) && !u.isCIDR(p[0]) && !u.isRange(p[0])) { bad.push((i + 1) + ': ' + p[0]); return; }
          ok.push({ id: u.uid(), v: p[0], n: p[1] || '' });
        });
        if (ok.length) {
          GC.store.mut(function () {
            GC.P.lists[name] = (GC.P.lists[name] || []).concat(ok);
          }, 'Добавлено в ' + name + ': ' + ok.length);
        }
      }

      u.$('#psReport').innerHTML = '<div class="vlist">' +
        (ok.length ? '<div class="vitem info"><div class="vi">✓</div><div class="vt"><b>Добавлено: ' + ok.length + '</b></div></div>' : '') +
        (bad.length ? '<div class="vitem warn"><div class="vi">?</div><div class="vt"><b>Пропущено: ' + bad.length +
          '</b><span class="dim">' + u.esc(bad.slice(0, 8).join('; ')) + '</span></div></div>' : '') + '</div>';
      if (ok.length) GC.store.tick(880);
    };
  };

  /* ---------- общий рендер ---------- */
  ui.renderView = function () {
    GC.topo.stop();
    var v = GC.views[GC.P.ui.tab] || GC.views.overview;
    var html = '';
    try {
      html = v.render();
    } catch (e) {
      html = '<div class="card"><div class="card-b"><div class="vitem bad"><div class="vi">!</div>' +
        '<div class="vt"><b>Ошибка отрисовки раздела</b><span class="dim">' +
        u.esc(e && e.message || e) + '</span></div></div></div></div>';
      console.error(e);
    }
    u.$('#view').innerHTML = html;
    try { v.bind(); } catch (e) { console.error(e); }
  };

  ui.render = function () {
    ui.applyUI();
    ui.renderTabs();
    ui.renderRail();
    ui.renderView();
    u.$('#pname').value = GC.P.meta.name;
  };

  GC.ui = ui;
})();