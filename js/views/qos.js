(function () {
  'use strict';
  var u = GC.u, d = GC.d;

  function rowsHtml(a) {
    return a.map(function (x) {
      var sat = x.demand > 0 ? Math.round(x.got / x.demand * 100) : 0;
      var badge = x.demand > 0
        ? '<span class="bdg ' + (x.got >= x.demand - 0.05 ? 'ok' : x.per < 1 ? 'bad' : 'warn') + '">' + sat + ' %</span>'
        : '<span class="bdg mut">—</span>';
      return '<tr>' +
        '<td><span class="row tight"><i class="qsw" style="background:' + x.t.c + '"></i>' + u.esc(x.t.n) + '</span></td>' +
        '<td class="mono">' + x.t.clients + '</td>' +
        '<td class="mono dim">' + x.demand.toFixed(0) + ' Мбит</td>' +
        '<td class="mono" style="color:' + x.t.c + '">' + x.got.toFixed(1) + ' Мбит</td>' +
        '<td class="mono"><b>' + x.per.toFixed(1) + ' Мбит</b></td>' +
        '<td>' + badge + '</td></tr>';
    }).join('');
  }

  function render() {
    var a = d.alloc(), R = d.rootDown();
    var gsum = GC.P.qos.reduce(function (s, t) { return s + t.g; }, 0);
    var over = gsum > R
      ? '<div class="vitem bad mb"><div class="vi">!</div><div class="vt">' +
        '<b>Сумма гарантий ' + gsum + ' Мбит превышает потолок ' + R + ' Мбит</b>' +
        '<span class="dim">Уменьшите гарантии или поднимите канал.</span></div></div>'
      : '';

    function slider(t, key, label, min, max, unit) {
      return '<div class="ctl" style="margin:0"><div class="ctl-l"><label>' + label + '</label>' +
        '<span class="ctl-v">' + t[key] + (unit || '') + '</span></div>' +
        '<input type="range" data-q="' + key + '" data-k="' + t.k + '" min="' + min +
        '" max="' + max + '" value="' + t[key] + '"></div>';
    }

    var tiers = GC.P.qos.map(function (t) {
      var per = (a.find(function (x) { return x.t.k === t.k; }) || { per: 0 }).per;
      return '<div class="qrow">' +
        '<div class="qname"><i class="qsw" style="background:' + t.c + '"></i><span>' + u.esc(t.n) +
        '<div class="fs11 mut mono">prio ' + t.prio + ' · ' + t.k + '</div></span></div>' +
        '<div class="qsl">' +
        slider(t, 'g', 'Гарантия', 0, 40, 'M') +
        slider(t, 'cap', 'На клиента', 1, 50, 'M') +
        slider(t, 'mx', 'Потолок уровня', 1, 50, 'M') +
        slider(t, 'prio', 'Приоритет', 1, 8, '') + '</div>' +
        '<div class="qval">' + per.toFixed(1) + ' Мбит<div class="fs11 mut">на клиента</div></div></div>';
    }).join('');

    var presets = GC.model.QOS_PRESETS.map(function (p, i) {
      return '<button class="btn sm g" data-preset="' + i + '">' + u.esc(p.name) + '</button>';
    }).join('');

    var steppers = GC.P.qos.map(function (t) {
      return '<div class="f"><label>' + u.esc(t.n) + '</label><div class="step">' +
        '<button data-cl="-1" data-k="' + t.k + '">−</button>' +
        '<span>' + t.clients + ' активных</span>' +
        '<button data-cl="1" data-k="' + t.k + '">+</button></div></div>';
    }).join('');

    return '<div class="sect-h"><h2>Очереди и симулятор <em>' + R + ' / ' + d.rootUp() + ' Мбит</em></h2>' +
      '<p>HTB отдаёт гарантии, затем делит остаток по приоритету. Внутри уровня PCQ даёт каждому клиенту свою подочередь — ' +
      'один «наглец» не забирает полосу у соседей. Меняйте пороги и число активных клиентов: расчёт обновляется сразу.</p></div>' + over +

      '<div class="card mb"><div class="card-h"><h3>Уровни</h3><span class="sub">приоритет 1 — высший</span>' +
      '<span class="pill mono">Σ гарантий ' + gsum + ' / ' + R + ' Мбит</span></div>' +
      '<div class="card-b">' + tiers + '</div></div>' +

      '<div class="card mb"><div class="card-h"><h3>Симулятор нагрузки</h3>' +
      '<span class="sub">сколько реально получит каждый</span></div>' +
      '<div class="card-b"><div class="row tight mb">' + presets + '</div>' +
      '<div class="grid g3 mb">' + steppers + '</div>' +
      '<div class="simbar" id="qBar">' + GC.simBarInner(a) + '</div>' +
      '<div class="tw mt"><table style="min-width:620px"><thead><tr>' +
      '<th>Уровень</th><th>Клиентов</th><th>Спрос</th><th>Выделено</th><th>На клиента</th><th>Насыщение</th>' +
      '</tr></thead><tbody id="qTbl">' + rowsHtml(a) + '</tbody></table></div>' +
      '<div class="note mt">Внутри офиса трафик 1С ↔ ПК коммутируется свитч-чипом и в очереди не участвует. ' +
      'Шейпер работает на WAN, VPN и офис ↔ цех.</div></div></div>' +

      '<div class="card"><div class="card-h"><h3>Дерево очередей</h3><span class="sub">уйдёт в конфиг</span>' +
      '<button class="btn sm g" id="qCopy">Скопировать</button></div>' +
      '<div class="card-b tight"><div class="codebox" style="max-height:320px"><pre id="qCode">' +
      u.hl(GC.gen.queuePreview()) + '</pre></div></div></div>';
  }

  function refresh() {
    var a = d.alloc();
    u.$$('.qrow').forEach(function (row, i) {
      var v = row.querySelector('.qval');
      if (v && a[i]) v.innerHTML = a[i].per.toFixed(1) + ' Мбит<div class="fs11 mut">на клиента</div>';
    });
    var bar = u.$('#qBar');
    if (bar) bar.innerHTML = GC.simBarInner(a);
    var tb = u.$('#qTbl');
    if (tb) tb.innerHTML = rowsHtml(a);
    var cd = u.$('#qCode');
    if (cd) cd.innerHTML = u.hl(GC.gen.queuePreview());
  }

  function bind() {
    u.$$('[data-q]').forEach(function (r) {
      r.oninput = function () {
        var t = d.tierOf(r.getAttribute('data-k'));
        var k = r.getAttribute('data-q');
        if (!r.dataset.snapped) { GC.store.snap(); r.dataset.snapped = '1'; }
        t[k] = parseInt(r.value, 10);
        GC.store.mark();
        var lb = r.parentElement.querySelector('.ctl-v');
        if (lb) lb.textContent = r.value + (k === 'prio' ? '' : 'M');
        refresh();
        GC.ui.railNotes();
      };
      r.onchange = function () { delete r.dataset.snapped; GC.ui.renderView(); };
    });
    u.$$('[data-cl]').forEach(function (b) {
      b.onclick = function () {
        var t = d.tierOf(b.getAttribute('data-k'));
        GC.store.mut(function () {
          t.clients = Math.max(0, t.clients + Number(b.getAttribute('data-cl')));
        }, t.n + ': ' + t.clients + ' клиентов');
      };
    });
    u.$$('[data-preset]').forEach(function (b) {
      b.onclick = function () {
        var p = GC.model.QOS_PRESETS[Number(b.getAttribute('data-preset'))];
        GC.store.mut(function () {
          GC.P.qos.forEach(function (t) { t.clients = p.n[t.k] || 0; });
        }, p.name);
        GC.store.tick(700);
      };
    });
    var c = u.$('#qCopy');
    if (c) c.onclick = function () { u.copy(GC.gen.queuePreview()); };
  }

  GC.views.qos = { render: render, bind: bind, refresh: refresh };
})();