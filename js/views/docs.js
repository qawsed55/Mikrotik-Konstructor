(function () {
  'use strict';
  var u = GC.u;

  function render() {
    var md = GC.gen.docs();
    return '<div class="sect-h"><h2>Описание сети <em>живой документ</em></h2>' +
      '<p>Собирается из текущих настроек: адресный план, матрица доступов, физика, шейпер, порядок работ и все замечания. ' +
      'Отдайте этот файл тому, кто будет править сеть после вас.</p></div>' +

      '<div class="row mb"><button class="btn p" id="docDl">Скачать README.md</button>' +
      '<button class="btn g" id="docCopy">Скопировать Markdown</button>' +
      '<button class="btn g" id="docPrint">Печать / PDF</button><span class="sp"></span>' +
      '<span class="note">Ниже — предпросмотр того, что уйдёт в файл.</span></div>' +

      '<div class="card mb"><div class="card-h"><h3>Свои заметки к документу</h3>' +
      '<span class="sub">попадут в раздел «Порядок применения»</span></div>' +
      '<div class="card-b"><div class="fgrid">' +
      '<div class="f wide"><label>Описание сети</label><textarea rows="3" data-meta2="desc">' +
      u.esc(GC.P.meta.desc) + '</textarea></div>' +
      '<div class="f wide"><label>Порядок работ / заметки</label><textarea rows="4" data-meta2="notes">' +
      u.esc(GC.P.meta.notes) + '</textarea></div>' +
      '</div></div></div>' +

      '<div class="card"><div class="card-b"><div class="docs">' + u.md2html(md) + '</div></div></div>';
  }

  function bind() {
    u.$$('[data-meta2]').forEach(function (el) {
      el.onchange = function () {
        GC.store.snap();
        GC.P.meta[el.getAttribute('data-meta2')] = el.value;
        GC.store.mark();
        GC.ui.renderView();
      };
    });
    u.$('#docDl').onclick = function () {
      u.dlText('README.md', GC.gen.docs());
      GC.ui.toast('README.md сохранён', 'ok');
      GC.store.tick(880);
    };
    u.$('#docCopy').onclick = function () { u.copy(GC.gen.docs()); };
    u.$('#docPrint').onclick = function () {
      var w = window.open('', '_blank');
      if (!w) { GC.ui.toast('Разрешите всплывающие окна для печати', 'warn'); return; }
      var css = [
        'body{font:13px/1.65 -apple-system,Segoe UI,Roboto,sans-serif;max-width:900px;margin:32px auto;padding:0 20px;color:#16232b}',
        'h1{font-size:25px;margin:22px 0 10px}',
        'h2{font-size:19px;margin:24px 0 8px;color:#0E7490;border-bottom:1px solid #d5e3e8;padding-bottom:5px}',
        'h3{font-size:15px;margin:16px 0 6px}',
        'table{border-collapse:collapse;width:100%;font-size:12px;margin:10px 0}',
        'th,td{border:1px solid #c9dbe2;padding:6px 8px;text-align:left}',
        'th{background:#eef6f8}',
        'code{background:#eef6f8;padding:1px 5px;border-radius:4px;font-family:Consolas,monospace;font-size:12px}',
        'pre{background:#f4f9fa;border:1px solid #d5e3e8;padding:11px;border-radius:7px;overflow-x:auto}',
        'pre code{background:none}',
        'blockquote{border-left:3px solid #F59E0B;background:#fff9ec;margin:10px 0;padding:8px 14px}',
        'ul{margin:8px 0 8px 22px}'
      ].join('');
      w.document.write('<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>' +
        u.esc(GC.P.meta.name) + '</title><style>' + css + '</style></head><body>' +
        u.md2html(GC.gen.docs()) + '</body></html>');
      w.document.close();
      setTimeout(function () { try { w.print(); } catch (e) {} }, 450);
    };
  }

  GC.views.docs = { render: render, bind: bind };
})();