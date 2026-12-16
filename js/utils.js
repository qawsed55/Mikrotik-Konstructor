window.GC = window.GC || {};
(function () {
  'use strict';
  var u = {};

  u.$ = function (s, r) { return (r || document).querySelector(s); };
  u.$$ = function (s, r) {
    return Array.prototype.slice.call((r || document).querySelectorAll(s));
  };

  var ESCMAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  u.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ESCMAP[c]; });
  };

  u.uid = function () {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().slice(0, 8);
    return Math.random().toString(36).slice(2, 10);
  };
  u.clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  u.clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  u.debounce = function (fn, ms) {
    var t;
    return function () {
      var args = arguments;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(null, args); }, ms);
    };
  };

  u.ipn = function (ip) {
    var parts = String(ip || '').split('/')[0].split('.');
    var n = 0;
    for (var i = 0; i < 4; i++) n = n * 256 + (parseInt(parts[i], 10) || 0);
    return n >>> 0;
  };
  u.inNet = function (ip, net) {
    var p = String(net || '').split('/');
    var bits = p[1] == null ? 32 : parseInt(p[1], 10);
    if (!(bits > 0)) return true;
    var shift = 32 - u.clamp(bits, 0, 32);
    var mask = shift >= 32 ? 0 : (0xFFFFFFFF << shift) >>> 0;
    return (u.ipn(ip) & mask) === (u.ipn(p[0]) & mask);
  };
  u.isIP = function (s) {
    s = String(s || '');
    if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(s)) return false;
    return s.split('.').every(function (o) { return +o >= 0 && +o <= 255; });
  };
  u.isCIDR = function (s) {
    s = String(s || '');
    if (!/^(\d{1,3}\.){3}\d{1,3}\/\d{1,2}$/.test(s)) return false;
    return u.isIP(s.split('/')[0]) && +s.split('/')[1] <= 32;
  };
  u.isRange = function (s) {
    return /^(\d{1,3}\.){3}\d{1,3}-(\d{1,3}\.){3}\d{1,3}$/.test(String(s || ''));
  };
  u.isMac = function (s) {
    return /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(String(s || ''));
  };
  u.isRandomMac = function (m) {
    return u.isMac(m) && '26AEae'.indexOf(String(m)[1]) >= 0;
  };
  u.randMac = function () {
    var h = '0123456789ABCDEF', a = [];
    for (var i = 0; i < 6; i++) {
      a.push(h[Math.floor(Math.random() * 16)] + h[Math.floor(Math.random() * 16)]);
    }
    a[0] = a[0][0] + '2';
    return a.join(':');
  };
  u.lastOct = function (ip) { return String(ip || '0.0.0.0').split('.')[3]; };
  u.swapNet = function (ip, net) {
    return String(net).split('.').slice(0, 3).join('.') + '.' + u.lastOct(ip);
  };

  u.dl = function (name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  };
  u.dlText = function (name, text) {
    if (/\.csv$/i.test(name)) return u.dl(name, '\ufeff' + text, 'text/csv;charset=utf-8');
    if (/\.json$/i.test(name)) return u.dl(name, text, 'application/json');
    if (/\.md$/i.test(name)) return u.dl(name, text, 'text/markdown;charset=utf-8');
    return u.dl(name, text);
  };
  u.copy = function (text) {
    var done = function (ok) {
      if (GC.ui) GC.ui.toast(ok ? 'Скопировано в буфер' : 'Не удалось скопировать', ok ? 'ok' : 'bad');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); done(ok);
    }
  };

  u.csv = function (rows) {
    return rows.map(function (r) {
      return r.map(function (c) {
        var s = String(c == null ? '' : c);
        return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(';');
    }).join('\r\n');
  };

  var HLRE = /("(?:[^"\\]|\\.)*")|(\$\w+|:[a-zA-Z-]+)|(\/[a-z0-9-]+(?: [a-z0-9-]+)*)|\b(add|set|remove|enable|disable|find|where|foreach|do|on-error|if|else|return)\b|\b(\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?)\b|\b([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})\b/g;
  u.hl = function (code) {
    return String(code).split('\n').map(function (line, i) {
      var num = '<span class="ln">' + (i + 1) + '</span>';
      if (/^\s*#/.test(line)) return num + '<span class="c-com">' + u.esc(line) + '</span>';
      var out = '', last = 0, m;
      HLRE.lastIndex = 0;
      while ((m = HLRE.exec(line)) !== null) {
        out += u.esc(line.slice(last, m.index));
        var cls = m[1] ? 'c-str' : m[2] ? 'c-var' : m[3] ? 'c-menu' : m[4] ? 'c-kw' : m[5] ? 'c-ip' : 'c-mac';
        out += '<span class="' + cls + '">' + u.esc(m[0]) + '</span>';
        last = m.index + m[0].length;
        if (HLRE.lastIndex === m.index) HLRE.lastIndex++;
      }
      out += u.esc(line.slice(last));
      return num + out;
    }).join('\n');
  };

  u.md2html = function (md) {
    var lines = String(md).split('\n');
    var out = [], inCode = false, inList = false, inTable = false, tbl = [];
    function inline(s) {
      return u.esc(s)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    }
    function flushT() {
      if (!inTable) return;
      var head = tbl[0] || [], body = tbl.slice(2);
      out.push('<table><thead><tr>' + head.map(function (x) { return '<th>' + inline(x) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + body.map(function (r) {
          return '<tr>' + r.map(function (x) { return '<td>' + inline(x) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table>');
      tbl = []; inTable = false;
    }
    function flushL() { if (inList) { out.push('</ul>'); inList = false; } }
    lines.forEach(function (l) {
      if (/^```/.test(l)) {
        if (inCode) { out.push('</code></pre>'); inCode = false; }
        else { flushL(); flushT(); out.push('<pre><code>'); inCode = true; }
        return;
      }
      if (inCode) { out.push(u.esc(l)); return; }
      if (/^\|/.test(l)) {
        flushL(); inTable = true;
        tbl.push(l.split('|').slice(1, -1).map(function (s) { return s.trim(); }));
        return;
      }
      flushT();
      if (/^###\s/.test(l)) { flushL(); out.push('<h3>' + inline(l.slice(4)) + '</h3>'); return; }
      if (/^##\s/.test(l)) { flushL(); out.push('<h2>' + inline(l.slice(3)) + '</h2>'); return; }
      if (/^#\s/.test(l)) { flushL(); out.push('<h1>' + inline(l.slice(2)) + '</h1>'); return; }
      if (/^>\s?/.test(l)) { flushL(); out.push('<blockquote>' + inline(l.replace(/^>\s?/, '')) + '</blockquote>'); return; }
      if (/^[-*]\s/.test(l)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push('<li>' + inline(l.slice(2)) + '</li>'); return;
      }
      if (/^\d+\.\s/.test(l)) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push('<li>' + inline(l.replace(/^\d+\.\s/, '')) + '</li>'); return;
      }
      if (!l.trim()) { flushL(); return; }
      flushL(); out.push('<p>' + inline(l) + '</p>');
    });
    flushL(); flushT();
    if (inCode) out.push('</code></pre>');
    return out.join('\n');
  };

  GC.u = u;
})();