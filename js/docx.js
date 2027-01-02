/* Tệp Word thật (.docx) cho đề và đáp án: chữ, bảng, hình (ảnh PNG/JPG nhúng) và CÔNG THỨC WORD sửa được.
   Công thức $…$ được MathJax đổi sang MathML rồi tệp này đổi tiếp sang công thức Office (OMML).
   Dùng JSZip (tải khi cần từ cdn.jsdelivr.net) để đóng gói.

   Nội dung đưa vào là danh sách "khối":
     { p: [đoạn], canh: 'giua'|'phai'|'deu', dam, co (cỡ chữ pt), truoc, sau (khoảng cách pt), tab: [vị trí tab, cm], ngatTrang }
     { bang: [[ô, …], …], vien: true|false, rong: [tỉ lệ cột], dau: true (dòng đầu đậm) }   ô: [đoạn] hoặc { p: [đoạn], gop_cot, gop_hang, canh }
     { ma: 'đoạn mã' }  (chữ đơn cách)
   "đoạn" là { t: 'chữ', b, i, u, sub, sup } | { m: 'latex', khoi: bool } | { anh: { b64, duoi, w, h } } | { tab: true } | { br: true } */
(function () {
  'use strict';
  var KT = window.KT = window.KT || {};
  var W_NS = 'xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" ' +
    'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:v="urn:schemas-microsoft-com:vml" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w10="urn:schemas-microsoft-com:office:word" ' +
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml" ' +
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

  function x(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }

  /* ---------- Tải thư viện ---------- */
  var zipP = null, mjP = null;
  function taiScript(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = ok; s.onerror = function () { no(new Error('Không tải được ' + src.split('/').slice(-3).join('/'))); };
      document.head.appendChild(s);
    });
  }
  function taiZip() {
    if (window.JSZip) return Promise.resolve(window.JSZip);
    if (!zipP) zipP = taiScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js').then(function () { return window.JSZip; }, function (e) { zipP = null; throw e; });
    return zipP;
  }
  /* MathJax (chỉ cần phần đọc TeX) để đổi LaTeX sang MathML. Không tải được thì công thức giữ dạng chữ. */
  function taiMathJax() {
    if (window.MathJax && window.MathJax.tex2mml) return Promise.resolve(window.MathJax);
    if (!mjP) mjP = new Promise(function (ok, no) {
      if (!window.MathJax || !window.MathJax.startup) {
        window.MathJax = { tex: {}, svg: { fontCache: 'none' }, startup: { typeset: false } };
      }
      taiScript('https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js').then(function () {
        var t0 = Date.now();
        (function cho() {
          if (window.MathJax && window.MathJax.tex2mml) return ok(window.MathJax);
          if (Date.now() - t0 > 20000) return no(new Error('MathJax chưa sẵn sàng.'));
          setTimeout(cho, 100);
        })();
      }, no);
    }).catch(function (e) { mjP = null; throw e; });
    return mjP;
  }

  /* ---------- MathML -> OMML ---------- */
  var DAU_MU = { '\u2192': 1, '\u20D7': 1, '\u00AF': 1, '\u203E': 1, '^': 1, '\u02C6': 1, '~': 1, '\u02DC': 1, '\u2190': 1, '\u2194': 1, '.': 1, '\u02D9': 1 };
  function ten(n) { return (n.localName || n.nodeName || '').replace(/^.*:/, ''); }
  function con(n) { var a = []; for (var c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) a.push(c); return a; }
  function chuCua(n) { return (n.textContent || '').replace(/\u2061|\u2062|\u2063/g, ''); }
  function run(t, thang) {
    if (!t) return '';
    return '<m:r>' + (thang ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : '') + '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">' + x(t) + '</m:t></m:r>';
  }
  function omml(n) {
    var k = ten(n), c = con(n), i;
    switch (k) {
      case 'math': case 'mrow': case 'mstyle': case 'mpadded': case 'mphantom': case 'menclose': case 'semantics': case 'TeXAtom':
        if (k === 'semantics') return c.length ? omml(c[0]) : '';
        if (k === 'mphantom') return '';
        return c.map(omml).join('');
      case 'annotation': case 'annotation-xml': case 'mspace': case 'none': case 'mprescripts': return '';
      case 'mi': { var t = chuCua(n), dung = n.getAttribute('mathvariant') === 'normal' || t.length > 1; return run(t, dung); }
      case 'mn': return run(chuCua(n), true);
      case 'mo': return run(chuCua(n), true);
      case 'mtext': case 'ms': return run(chuCua(n).replace(/\u00A0/g, ' '), true);
      case 'msup': return '<m:sSup><m:e>' + omml(c[0]) + '</m:e><m:sup>' + (c[1] ? omml(c[1]) : '') + '</m:sup></m:sSup>';
      case 'msub': return '<m:sSub><m:e>' + omml(c[0]) + '</m:e><m:sub>' + (c[1] ? omml(c[1]) : '') + '</m:sub></m:sSub>';
      case 'msubsup': return '<m:sSubSup><m:e>' + omml(c[0]) + '</m:e><m:sub>' + (c[1] ? omml(c[1]) : '') + '</m:sub><m:sup>' + (c[2] ? omml(c[2]) : '') + '</m:sup></m:sSubSup>';
      case 'mfrac': {
        var noBar = n.getAttribute('linethickness') === '0' || n.getAttribute('linethickness') === '0px';
        return '<m:f>' + (noBar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : '') + '<m:num>' + omml(c[0]) + '</m:num><m:den>' + (c[1] ? omml(c[1]) : '') + '</m:den></m:f>';
      }
      case 'msqrt': return '<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>' + c.map(omml).join('') + '</m:e></m:rad>';
      case 'mroot': return '<m:rad><m:deg>' + (c[1] ? omml(c[1]) : '') + '</m:deg><m:e>' + omml(c[0]) + '</m:e></m:rad>';
      case 'mover': case 'munder': case 'munderover': {
        var goc = c[0], a1 = c[1], a2 = c[2], kyTu = a1 && ten(a1) === 'mo' ? chuCua(a1) : '';
        var nary = goc && ten(goc) === 'mo' && /[\u2211\u220F\u222B\u222C\u222E\u22C3\u22C2]/.test(chuCua(goc));
        if (nary) {
          var sub = k === 'mover' ? '' : omml(a1), sup = k === 'munder' ? '' : omml(k === 'mover' ? a1 : a2);
          return '<m:nary><m:naryPr><m:chr m:val="' + x(chuCua(goc)) + '"/>' + (sub ? '' : '<m:subHide m:val="1"/>') + (sup ? '' : '<m:supHide m:val="1"/>') + '</m:naryPr><m:sub>' + sub + '</m:sub><m:sup>' + sup + '</m:sup><m:e/></m:nary>';
        }
        if (k === 'mover' && kyTu && DAU_MU[kyTu] && kyTu.length === 1 && n.getAttribute('accent') !== 'false') {
          return '<m:acc><m:accPr><m:chr m:val="' + x(kyTu === '\u2192' ? '\u20D7' : kyTu) + '"/></m:accPr><m:e>' + omml(goc) + '</m:e></m:acc>';
        }
        if (k === 'mover' && goc && ten(goc) === 'mo' && /[\u2192\u2190\u21CC\u21C4\u27F6]/.test(chuCua(goc))) {
          // mũi tên có điều kiện phía trên (phương trình hóa học): dùng groupChr
          return '<m:groupChr><m:groupChrPr><m:chr m:val="' + x(chuCua(goc)) + '"/><m:pos m:val="top"/><m:vertJc m:val="bot"/></m:groupChrPr><m:e>' + omml(a1) + '</m:e></m:groupChr>';
        }
        var trong = '<m:e>' + omml(goc) + '</m:e>';
        if (k === 'munder' || k === 'munderover') trong = '<m:limLow>' + trong + '<m:lim>' + omml(a1) + '</m:lim></m:limLow>';
        if (k === 'mover' || k === 'munderover') trong = '<m:limUpp>' + (k === 'munderover' ? '<m:e>' + trong + '</m:e>' : trong) + '<m:lim>' + omml(k === 'mover' ? a1 : a2) + '</m:lim></m:limUpp>';
        return trong;
      }
      case 'mfenced': {
        var mo = n.getAttribute('open'), dong = n.getAttribute('close');
        return '<m:d><m:dPr><m:begChr m:val="' + x(mo == null ? '(' : mo) + '"/><m:endChr m:val="' + x(dong == null ? ')' : dong) + '"/></m:dPr>' + c.map(function (z) { return '<m:e>' + omml(z) + '</m:e>'; }).join('') + '</m:d>';
      }
      case 'mtable': {
        return '<m:m>' + c.filter(function (r) { return /mtr|mlabeledtr/.test(ten(r)); }).map(function (r) {
          return '<m:mr>' + con(r).filter(function (d) { return ten(d) === 'mtd'; }).map(function (d) { return '<m:e>' + con(d).map(omml).join('') + '</m:e>'; }).join('') + '</m:mr>';
        }).join('') + '</m:m>';
      }
      case 'mtd': case 'mtr': return c.map(omml).join('');
      default:
        if (!c.length) { var tt = chuCua(n); return tt ? run(tt, true) : ''; }
        for (i = 0, k = ''; i < c.length; i++) k += omml(c[i]);
        return k;
    }
  }
  function mmlSangOmml(mml) {
    var doc = new DOMParser().parseFromString(mml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('MathML lỗi');
    return omml(doc.documentElement);
  }
  function congThuc(MJ, tex, khoi) {
    var mml = MJ.tex2mml(tex, { display: !!khoi });
    var o = mmlSangOmml(mml);
    return khoi ? '<m:oMathPara><m:oMath>' + o + '</m:oMath></m:oMathPara>' : '<m:oMath>' + o + '</m:oMath>';
  }

  /* ---------- Dựng document.xml ---------- */
  function dung(khoi, MJ) {
    var anh = [], soAnh = 0;
    function rPr(d, co) {
      var p = '';
      if (d.font === 'ma') p += '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>';
      if (d.b) p += '<w:b/>';
      if (d.i) p += '<w:i/>';
      if (d.u) p += '<w:u w:val="single"/>';
      if (d.mau) p += '<w:color w:val="' + d.mau + '"/>';
      if (d.co || co) p += '<w:sz w:val="' + Math.round((d.co || co) * 2) + '"/>';
      if (d.sub) p += '<w:vertAlign w:val="subscript"/>';
      if (d.sup) p += '<w:vertAlign w:val="superscript"/>';
      return p ? '<w:rPr>' + p + '</w:rPr>' : '';
    }
    function hinh(a) {
      soAnh++;
      var id = 'rIdImg' + soAnh, tenTep = 'hinh' + soAnh + '.' + (a.duoi || 'png');
      anh.push({ id: id, ten: tenTep, b64: a.b64 });
      var cx = Math.round(a.w * 9525), cy = Math.round(a.h * 9525);
      return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + soAnh + '" name="Hinh ' + soAnh + '"/>' +
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + soAnh + '" name="' + tenTep + '"/><pic:cNvPicPr/></pic:nvPicPr>' +
        '<pic:blipFill><a:blip r:embed="' + id + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
        '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
    }
    function doan(ds, co) {
      return (ds || []).map(function (d) {
        if (d.m != null) {
          if (MJ) { try { return congThuc(MJ, d.m, d.khoi); } catch (e) { /* rơi xuống dạng chữ */ } }
          return '<w:r>' + rPr({ i: true }, co) + '<w:t xml:space="preserve">' + x(d.m) + '</w:t></w:r>';
        }
        if (d.anh) return hinh(d.anh);
        if (d.tab) return '<w:r><w:tab/></w:r>';
        if (d.br) return '<w:r><w:br/></w:r>';
        return '<w:r>' + rPr(d, co) + '<w:t xml:space="preserve">' + x(d.t) + '</w:t></w:r>';
      }).join('');
    }
    function pPr(k) {
      var p = '';
      if (k.ngatTrang) p += '<w:pageBreakBefore/>';
      if (k.giuDong) p += '<w:keepNext/>';
      if (k.tab && k.tab.length) p += '<w:tabs>' + k.tab.map(function (cm) { return '<w:tab w:val="left" w:pos="' + Math.round(cm * 567) + '"/>'; }).join('') + '</w:tabs>';
      p += '<w:spacing w:before="' + Math.round((k.truoc == null ? 0 : k.truoc) * 20) + '" w:after="' + Math.round((k.sau == null ? 2 : k.sau) * 20) + '" w:line="276" w:lineRule="auto"/>';
      if (k.lui) p += '<w:ind w:left="' + Math.round(k.lui * 567) + '"/>';
      if (k.canh) p += '<w:jc w:val="' + ({ giua: 'center', phai: 'right', deu: 'both' }[k.canh] || 'left') + '"/>';
      return '<w:pPr>' + p + '</w:pPr>';
    }
    function para(k) { return '<w:p>' + pPr(k) + doan(k.p, k.co) + '</w:p>'; }
    function bang(k) {
      var n = Math.max.apply(null, k.bang.map(function (r) { return r.reduce(function (s, o) { return s + ((o && o.gop_cot) || 1); }, 0); }).concat([1]));
      var tong = 9638, rong = k.rong && k.rong.length === n ? k.rong : null, sum = rong ? rong.reduce(function (a, b) { return a + b; }, 0) : n;
      var cot = []; for (var i = 0; i < n; i++) cot.push(Math.round(tong * (rong ? rong[i] : 1) / sum));
      var vien = k.vien === false ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
        : '<w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="single" w:sz="4"/><w:insideV w:val="single" w:sz="4"/></w:tblBorders>';
      var gopDoc = {};   // ô bị gộp theo hàng: gopDoc[hàng][cột] = true
      var out = '<w:tbl><w:tblPr><w:tblW w:w="' + tong + '" w:type="dxa"/>' + (k.giua ? '<w:jc w:val="center"/>' : '') + vien + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
        cot.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';
      k.bang.forEach(function (r, ri) {
        out += '<w:tr>';
        var ci = 0, oi = 0;
        while (ci < n) {
          if (gopDoc[ri] && gopDoc[ri][ci]) { out += '<w:tc><w:tcPr><w:tcW w:w="' + cot[ci] + '" w:type="dxa"/><w:vMerge/></w:tcPr><w:p/></w:tc>'; ci++; continue; }
          var o = r[oi++]; if (o === undefined) { out += '<w:tc><w:tcPr><w:tcW w:w="' + cot[ci] + '" w:type="dxa"/></w:tcPr><w:p/></w:tc>'; ci++; continue; }
          var cell = Array.isArray(o) ? { p: o } : (o && o.p ? o : { p: [{ t: o && o.v != null ? o.v : (o == null ? '' : String(o)) }], gop_cot: o && o.gop_cot, gop_hang: o && o.gop_hang, canh: o && o.canh });
          var gc = Math.max(1, Math.min(n - ci, Math.round(cell.gop_cot || 1))), gh = Math.max(1, Math.round(cell.gop_hang || 1));
          var w = 0; for (var z = 0; z < gc; z++) w += cot[ci + z];
          for (var rr = 1; rr < gh; rr++) { gopDoc[ri + rr] = gopDoc[ri + rr] || {}; for (var zz = 0; zz < gc; zz++) gopDoc[ri + rr][ci + zz] = true; }
          var dam = k.dau && ri === 0;
          out += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (gc > 1 ? '<w:gridSpan w:val="' + gc + '"/>' : '') + (gh > 1 ? '<w:vMerge w:val="restart"/>' : '') + '<w:vAlign w:val="center"/></w:tcPr>' +
            '<w:p>' + pPr({ canh: cell.canh || (k.canh || 'giua'), sau: 0 }) + doan(dam ? cell.p.map(function (d) { return d.t != null ? Object.assign({ b: true }, d) : d; }) : cell.p, k.co) + '</w:p></w:tc>';
          ci += gc;
        }
        out += '</w:tr>';
      });
      return out + '</w:tbl>' + '<w:p>' + pPr({ sau: 2 }) + '</w:p>';
    }
    function ma(k) {
      return String(k.ma).split('\n').map(function (l) { return '<w:p>' + pPr({ sau: 0, lui: 0.6 }) + doan([{ t: l, font: 'ma' }], 11) + '</w:p>'; }).join('');
    }
    var body = khoi.map(function (k) { return k.bang ? bang(k) : k.ma != null ? ma(k) : para(k); }).join('');
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + W_NS + '><w:body>' + body +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>';
    return { doc: doc, anh: anh };
  }

  var STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>';

  /* Tạo tệp .docx. Trả về Promise<Blob>. */
  function tao(khoi, tieuDe) {
    var coCT = khoi.some(function (k) { return JSON.stringify(k).indexOf('"m":') !== -1; });
    return Promise.all([taiZip(), coCT ? taiMathJax().catch(function () { return null; }) : Promise.resolve(null)]).then(function (r) {
      var JSZip = r[0], MJ = r[1], d = dung(khoi, MJ), z = new JSZip();
      var coAnh = d.anh.length, duoi = {};
      d.anh.forEach(function (a) { duoi[a.ten.split('.').pop()] = 1; });
      z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        Object.keys(duoi).map(function (e) { return '<Default Extension="' + e + '" ContentType="image/' + (e === 'jpg' ? 'jpeg' : e) + '"/>'; }).join('') +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>');
      z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
      z.file('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + x(tieuDe || 'Đề kiểm tra') + '</dc:title><dc:creator>ai.khaothihaian.vn</dc:creator></cp:coreProperties>');
      z.file('word/styles.xml', STYLES);
      z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        d.anh.map(function (a) { return '<Relationship Id="' + a.id + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + a.ten + '"/>'; }).join('') + '</Relationships>');
      z.file('word/document.xml', d.doc);
      d.anh.forEach(function (a) { z.file('word/media/' + a.ten, a.b64, { base64: true }); });
      void coAnh;
      return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', compression: 'DEFLATE' })
        .then(function (blob) { blob.coCongThucWord = !!MJ; return blob; });
    });
  }

  /* Tách văn bản câu hỏi thành khối: đoạn thường (chữ + công thức $…$ + mã `…`) và khối mã ```. */
  function tachVanBan(s, dauDong) {
    var parts = String(s == null ? '' : s).split(/```[\w+-]*\n?([\s\S]*?)```/), out = [];
    parts.forEach(function (p, i) {
      if (i % 2) { out.push({ ma: p.replace(/\n$/, '') }); return; }
      p.replace(/^\n+|\n+$/g, '').split('\n').forEach(function (dong, j) {
        if (!dong && !(j === 0 && dauDong)) return;
        var ds = [];
        if (j === 0 && out.length === 0 && dauDong) ds = ds.concat(dauDong);
        ds = ds.concat(trongDong(dong));
        out.push({ p: ds, canh: 'deu' });
      });
    });
    if (!out.length && dauDong) out.push({ p: dauDong });
    return out;
  }
  function trongDong(dong) {
    var ds = [], re = /\$\$([^$]+)\$\$|\$([^$\n]+)\$|`([^`\n]+)`/g, m, last = 0;
    while ((m = re.exec(dong))) {
      if (m.index > last) ds.push({ t: dong.substring(last, m.index) });
      if (m[1] != null) ds.push({ m: m[1], khoi: true });
      else if (m[2] != null) ds.push({ m: m[2] });
      else ds.push({ t: m[3], font: 'ma' });
      last = re.lastIndex;
    }
    if (last < dong.length) ds.push({ t: dong.substring(last) });
    return ds;
  }

  KT.docx = { tao: tao, tachVanBan: tachVanBan, trongDong: trongDong, mmlSangOmml: mmlSangOmml, _dung: dung };
})();
