/* Tính điểm từ tệp kết quả của Moodle.
   Moodle chấm phần trắc nghiệm; câu đúng/sai 4 ý được tính lại theo thang của Bộ GD&ĐT
   (đúng 1 ý 0,1 điểm; 2 ý 0,25; 3 ý 0,5; 4 ý 1 điểm). Tệp chỉ được đọc trên máy này, không gửi đi đâu. */
(function () {
  'use strict';
  var KT = window.KT || (window.KT = {}), esc = KT.esc, $ = KT.$;
  var THANG_BO = [0, 0.1, 0.25, 0.5, 1];

  /* ---------- Phần tính toán (không phụ thuộc giao diện, có kiểm thử) ---------- */
  var C = KT.cham = {};

  C.num = function (v) {
    if (v == null) return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    var s = String(v).trim();
    if (!s || s === '-' || s === '–') return null;
    s = s.replace(/\s/g, '');
    if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  };
  C.r2 = function (x) { return Math.round(x * 100 + 1e-9) / 100; };

  C.parseCSV = function (text) {
    text = String(text).replace(/^\ufeff/, '');
    var first = text.split(/\r?\n/)[0] || '';
    var dem = function (ch) { return first.split(ch).length - 1; };
    var del = [',', ';', '\t'].sort(function (a, b) { return dem(b) - dem(a); })[0];
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === del) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
  };

  /* Cột câu hỏi của báo cáo Điểm: "Q. 12 /0.25", "C. 12 /0,25", "Câu 12 /0,25"… */
  var RE_CAU = /^\s*(?:[A-Za-zÀ-ỹ]{1,4}\.?)\s*(\d+)\s*\/\s*([\d.,]+)\s*$/;
  C.phanTich = function (rows) {
    var hi = -1;
    for (var i = 0; i < Math.min(rows.length, 15); i++) {
      if (rows[i].filter(function (x) { return RE_CAU.test(String(x)); }).length >= 3) { hi = i; break; }
    }
    if (hi < 0) throw new Error('Không thấy cột điểm từng câu (dạng “Q. 1 /0.25” hoặc “C. 1 /0,25”). Hãy tải bảng Điểm của bài kiểm tra có hiện điểm từng câu.');
    var h = rows[hi].map(function (x) { return String(x).trim(); }), cau = [];
    h.forEach(function (t, k) { var m = RE_CAU.exec(t); if (m) cau.push({ col: k, so: Number(m[1]), max: C.num(m[2]) }); });
    var tim = function (re) { for (var k = 0; k < h.length; k++) if (re.test(h[k]) && !RE_CAU.test(h[k])) return k; return -1; };
    var cot = {
      ho: tim(/^(họ|surname|last ?name)$/i),
      ten: tim(/^(tên|first ?name)$/i),
      email: tim(/(email|thư điện tử)/i),
      ma: tim(/(id number|mã số|mã định danh|số báo danh|sbd|username|tên đăng nhập|tên người dùng)/i),
      diem: tim(/^(điểm|grade)\s*\/\s*[\d.,]+/i)
    };
    var hs = [];
    for (var r = hi + 1; r < rows.length; r++) {
      var row = rows[r], c0 = String(row[0] || '');
      if (/trung bình|average/i.test(row.join(' ')) && !(cot.email >= 0 && /@/.test(row[cot.email] || ''))) continue;
      var co = cau.some(function (q) { return String(row[q.col] == null ? '' : row[q.col]).trim() !== ''; });
      if (!co && !c0.trim()) continue;
      var ten = [cot.ho >= 0 ? row[cot.ho] : '', cot.ten >= 0 ? row[cot.ten] : ''].join(' ').trim() || c0;
      hs.push({ ho_ten: ten, email: cot.email >= 0 ? String(row[cot.email] || '') : '', ma: cot.ma >= 0 ? String(row[cot.ma] || '') : '',
                diem_moodle: cot.diem >= 0 ? C.num(row[cot.diem]) : null, o: cau.map(function (q) { return row[q.col]; }) });
    }
    return { cau: cau, hs: hs, cot: cot };
  };

  /* "1-24, 41-44" -> [1..24, 41..44] */
  C.khoang = function (s) {
    var out = [];
    String(s || '').split(/[,;\s]+/).forEach(function (p) {
      if (!p) return;
      var m = /^(\d+)(?:-(\d+))?$/.exec(p);
      if (!m) throw new Error('Viết khoảng câu dạng 1-24 hoặc 25-40, cách nhau bằng dấu phẩy.');
      var a = +m[1], b = m[2] ? +m[2] : a;
      if (b < a) throw new Error('Khoảng câu ' + p + ' bị ngược.');
      for (var k = a; k <= b; k++) out.push(k);
    });
    return out;
  };

  /* Chấm: tn = câu cộng theo Moodle; ds = các câu đúng/sai, mỗi câu gồm soY câu Moodle liên tiếp (mỗi ý một câu Đúng/Sai). */
  C.tinh = function (data, cfg) {
    var bySo = {};
    data.cau.forEach(function (q, k) { bySo[q.so] = k; });
    var tn = C.khoang(cfg.tn), ds = C.khoang(cfg.ds), soY = cfg.soY || 4, thang = cfg.thang || THANG_BO;
    var thieu = tn.concat(ds).filter(function (n) { return bySo[n] == null; });
    if (thieu.length) throw new Error('Tệp không có câu số ' + thieu.slice(0, 6).join(', ') + '. Hãy kiểm tra khoảng câu.');
    var trung = tn.filter(function (n) { return ds.indexOf(n) !== -1; });
    if (trung.length) throw new Error('Câu ' + trung.slice(0, 6).join(', ') + ' vừa ở phần trắc nghiệm vừa ở phần đúng/sai.');
    if (ds.length % soY) throw new Error('Phần đúng/sai có ' + ds.length + ' câu Moodle, không chia hết cho ' + soY + ' ý mỗi câu.');
    var nhom = [];
    for (var i = 0; i < ds.length; i += soY) nhom.push(ds.slice(i, i + soY));
    var canhBao = [];
    var ket = data.hs.map(function (h) {
      var gt = function (n) { return C.num(h.o[bySo[n]]); };
      var chuaCham = tn.concat(ds).filter(function (n) { return isNaN(gt(n)); });
      if (chuaCham.length) canhBao.push(h.ho_ten + ': câu ' + chuaCham.slice(0, 5).join(', ') + ' chưa có điểm (cần chấm tay hoặc ô lạ).');
      var dTN = tn.reduce(function (a, n) { var v = gt(n); return a + (v > 0 ? v : 0); }, 0);
      var yDung = nhom.map(function (g) {
        return g.reduce(function (a, n) { var v = gt(n), mx = data.cau[bySo[n]].max; return a + (v > 0 && mx > 0 && v >= mx - 1e-6 ? 1 : 0); }, 0);
      });
      var dDS = yDung.reduce(function (a, k) { return a + (thang[k] || 0); }, 0);
      return { ho_ten: h.ho_ten, email: h.email, ma: h.ma, diem_tn: C.r2(dTN), y_dung: yDung,
               diem_ds: C.r2(dDS), tong: C.r2(dTN + dDS), diem_moodle: h.diem_moodle };
    });
    return { hs: ket, soCauDS: nhom.length, canhBao: canhBao };
  };

  C.csv = function (kq) {
    var q = function (x) { x = x == null ? '' : String(x); return /[",;\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    var so = function (x) { return x == null ? '' : String(x).replace('.', ','); };
    var head = ['STT', 'Họ và tên', 'Mã số', 'Email', 'Điểm trắc nghiệm'];
    for (var j = 1; j <= kq.soCauDS; j++) head.push('ĐS câu ' + j + ' (số ý đúng)');
    head.push('Điểm đúng/sai', 'Tổng điểm', 'Điểm Moodle (đối chiếu)');
    var lines = [head.map(q).join(';')];
    kq.hs.forEach(function (h, i) {
      lines.push([i + 1, h.ho_ten, h.ma, h.email, so(h.diem_tn)].concat(h.y_dung).concat([so(h.diem_ds), so(h.tong), so(h.diem_moodle)]).map(q).join(';'));
    });
    return '\ufeff' + lines.join('\r\n');
  };

  /* ---------- Giao diện ---------- */
  var D = null, KQ = null;
  function fmt(n) { return n == null || isNaN(n) ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }

  var xlsxP = null;
  function napXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxP) xlsxP = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      s.onload = function () { ok(window.XLSX); }; s.onerror = function () { xlsxP = null; no(new Error('Không tải được bộ đọc Excel. Hãy tải bảng điểm từ Moodle dạng CSV.')); };
      document.head.appendChild(s);
    });
    return xlsxP;
  }
  function docTep(f) {
    if (/\.(xlsx|xls|ods)$/i.test(f.name)) {
      var docBuf = f.arrayBuffer ? f.arrayBuffer() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsArrayBuffer(f); });
      return Promise.all([napXlsx(), docBuf]).then(function (r) {
        var wb = r[0].read(new Uint8Array(r[1]), { type: 'array' });
        return r[0].utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
      });
    }
    var docText = f.text ? f.text() : new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsText(f); });
    return docText.then(C.parseCSV);
  }

  C.docTep = docTep; C.napXlsx = napXlsx;

  KT.views = KT.views || {};
  KT.views.cham = function () {
    KT.ui.frame('cham-diem',
      '<h1>Tính điểm từ kết quả Moodle</h1>' +
      '<p class="xam">Moodle chấm phần trắc nghiệm nhưng chưa chấm được câu đúng/sai theo thang của Bộ GD&amp;ĐT. Công cụ này đọc bảng điểm tải từ Moodle, giữ điểm trắc nghiệm, tính lại câu đúng/sai (đúng 1 ý: 0,1 điểm; 2 ý: 0,25; 3 ý: 0,5; 4 ý: 1 điểm) và cộng ra tổng điểm.</p>' +
      '<div class="chu-y la">Tệp chỉ được đọc trên máy tính này, không gửi lên máy chủ hay trợ lý AI.</div>' +
      '<section class="phan"><h2>Bước 1. Tải bảng điểm từ Moodle</h2><ol class="ds">' +
        '<li>Mở bài kiểm tra trên Moodle → <b>Kết quả</b> → <b>Điểm</b>.</li>' +
        '<li>Ở phần tùy chọn hiển thị, đặt <b>Điểm của từng câu hỏi</b> là <b>Có</b>, chọn “Tất cả các lượt làm bài đã nộp”.</li>' +
        '<li>Ở mục <b>Tải xuống dữ liệu bảng</b>, chọn <b>CSV</b> hoặc <b>Excel</b> rồi bấm Tải xuống.</li></ol>' +
        '<div class="truong"><label for="ch-tep">Chọn tệp bảng điểm (.csv, .xlsx)</label><input id="ch-tep" type="file" accept=".csv,.txt,.xlsx,.xls,.ods"></div>' +
        '<div id="ch-tt" aria-live="polite"></div></section>' +
      '<section class="phan" id="ch-b2" hidden><h2>Bước 2. Cho biết câu nào thuộc phần nào</h2>' +
        '<p class="xam">Số câu theo thứ tự trong bài kiểm tra Moodle. Với đề nhập bằng tệp GIFT của hệ thống, mỗi ý đúng/sai là một câu Moodle, 4 câu liền nhau thành một câu đúng/sai.</p>' +
        '<div class="hang"><div class="truong"><label for="ch-tn">Câu trắc nghiệm (Moodle cộng điểm)</label><input id="ch-tn" type="text" placeholder="1-24"></div>' +
        '<div class="truong"><label for="ch-ds">Câu đúng/sai (mỗi ý một câu)</label><input id="ch-ds" type="text" placeholder="25-40"></div>' +
        '<div class="truong"><label for="ch-y">Số ý mỗi câu đúng/sai</label><input id="ch-y" type="text" inputmode="numeric" value="4"></div></div>' +
        '<button class="btn" id="ch-tinh">Tính điểm</button></section>' +
      '<section class="phan" id="ch-b3" hidden><h2>Bước 3. Kết quả</h2><div id="ch-kq"></div></section>');
    D = null; KQ = null;
    $('#ch-tep').addEventListener('change', function (ev) {
      var f = ev.target.files && ev.target.files[0]; if (!f) return;
      $('#ch-tt').innerHTML = '<p class="xam">Đang đọc tệp…</p>';
      docTep(f).then(function (rows) {
        D = C.phanTich(rows);
        var n = D.cau.length, soDS = n >= 20 ? 16 : 0;
        $('#ch-tn').value = '1-' + (n - soDS);
        $('#ch-ds').value = soDS ? (n - soDS + 1) + '-' + n : '';
        $('#ch-tt').innerHTML = '<div class="chu-y la">Đã đọc <b>' + D.hs.length + '</b> lượt làm bài, <b>' + n + '</b> câu hỏi.' +
          (D.cot.diem < 0 ? ' Không thấy cột tổng điểm Moodle để đối chiếu.' : '') + ' Kiểm tra bước 2 rồi bấm Tính điểm.</div>';
        $('#ch-b2').hidden = false; $('#ch-b3').hidden = true;
      }).catch(function (e) { $('#ch-tt').innerHTML = '<div class="chu-y do" role="alert">' + esc(e.message) + '</div>'; });
    });
    $('#ch-tinh').addEventListener('click', function () {
      try {
        var soY = Math.round(C.num($('#ch-y').value));
        if (!(soY >= 1 && soY <= 6)) throw new Error('Số ý mỗi câu đúng/sai từ 1 đến 6.');
        KQ = C.tinh(D, { tn: $('#ch-tn').value, ds: $('#ch-ds').value, soY: soY, thang: soY === 4 ? THANG_BO : null });
        veKq();
      } catch (e) { KT.toast(e.message, 'err'); }
    });
  };

  function veKq() {
    var n = KQ.soCauDS, khac = KQ.hs.filter(function (h) { return h.diem_moodle != null && Math.abs(h.diem_moodle - h.tong) > 0.005; }).length;
    var head = '<tr><th>STT</th><th>Họ và tên</th><th>Mã số / Email</th><th>Trắc nghiệm</th>';
    for (var j = 1; j <= n; j++) head += '<th>ĐS ' + j + '</th>';
    head += '<th>Đúng/sai</th><th>Tổng điểm</th><th>Moodle</th></tr>';
    var body = KQ.hs.map(function (h, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(h.ho_ten) + '</td><td>' + esc(h.ma || h.email) + '</td><td class="td-diem">' + fmt(h.diem_tn) + '</td>' +
        h.y_dung.map(function (k) { return '<td class="td-diem" title="' + k + ' ý đúng">' + k + '/4</td>'; }).join('') +
        '<td class="td-diem">' + fmt(h.diem_ds) + '</td><td class="td-diem"><b>' + fmt(h.tong) + '</b></td><td class="td-diem xam">' + fmt(h.diem_moodle) + '</td></tr>';
    }).join('');
    $('#ch-kq').innerHTML =
      '<p>' + KQ.hs.length + ' học sinh · ' + n + ' câu đúng/sai được tính lại theo thang của Bộ' + (khac ? ' · ' + khac + ' học sinh có tổng điểm khác điểm Moodle (do cách tính câu đúng/sai).' : '.') + '</p>' +
      (KQ.canhBao.length ? '<div class="chu-y">' + KQ.canhBao.slice(0, 10).map(esc).join('<br>') + '</div>' : '') +
      '<div class="hanh-dong" style="margin-bottom:.8rem"><button class="btn" id="ch-csv">Tải bảng điểm (CSV mở bằng Excel)</button></div>' +
      '<div class="bang-boc"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
    $('#ch-b3').hidden = false;
    $('#ch-csv').addEventListener('click', function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([C.csv(KQ)], { type: 'text/csv;charset=utf-8' }));
      a.download = 'bang-diem-tinh-lai.csv'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });
    $('#ch-b3').scrollIntoView({ behavior: 'smooth' });
  }
})();
