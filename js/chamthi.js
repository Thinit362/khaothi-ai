/* Chấm thi khép kín: Ban giám hiệu tạo đợt và phân công; người làm phách đánh phách trên trình duyệt (bảng phách mã hóa,
   chỉ lưu trên USB); máy chủ chỉ nhận bài theo số phách; giáo viên chấm tự luận (Gemini gợi ý), người duyệt duyệt;
   Ban giám hiệu khớp phách trên trình duyệt và xuất tệp điểm theo mẫu CSDL ngành. */
(function () {
  'use strict';
  var KT = window.KT, esc = KT.esc, $ = KT.$;
  var VAI_TEN = { LAMPHACH: 'Làm phách', CHAM: 'Chấm tự luận', DUYET: 'Duyệt điểm' };
  var TT_DOT = { CHUAN_BI: ['Chuẩn bị', ''], DANG_CHAM: ['Đang chấm', 'vang'], KHOA: ['Đã khóa', 'la'] };
  var TT_BAI = { CHO_CHAM: ['Chờ chấm', ''], AI_GOI_Y: ['Có gợi ý AI', 'vang'], DA_CHAM: ['Đã chấm', 'la'], DA_DUYET: ['Đã duyệt', 'la'] };
  var GUI_MOI_LAN = 40, AI_MOI_LAN = 4;
  var D = null;        // đợt đang mở
  var LP = null;       // dữ liệu làm phách trong phiên: { hs: [...], tep: [...] }
  var KP = null;       // dữ liệu khớp phách: { bai, phach }

  function ui() { return KT.ui; }
  function fmt(n) { return n == null || n === '' || isNaN(n) ? '' : Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }
  function so(v) { var n = Number(String(v == null ? '' : v).trim().replace(',', '.')); return String(v == null ? '' : v).trim() === '' ? NaN : n; }
  function opt(map, sel) { return Object.keys(map).map(function (k) { return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(map[k]) + '</option>'; }).join(''); }
  function taiTep(ten, mime, nd) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(nd instanceof Blob ? nd : new Blob([nd], { type: mime }));
    a.download = ten; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function tenTep(s) { return String(s).replace(/[^\wÀ-ỹ\- ]+/g, '').replace(/\s+/g, '_'); }

  /* =====================================================================
     PHẦN TÍNH TOÁN (không phụ thuộc giao diện, có kiểm thử)
     ===================================================================== */
  var T = KT.chamThi = {};

  /* Đọc bảng "Câu trả lời" (Responses) của bài thi Moodle: mỗi học sinh một dòng; cột Câu hỏi n / Câu trả lời n / Đáp án đúng n. */
  var RE_Q = /^(question|câu hỏi)\s*(\d+)$/i, RE_R = /^(response|câu trả lời|trả lời|phản hồi)\s*(\d+)$/i, RE_RA = /^(right answer|đáp án đúng|câu trả lời đúng|đáp án)\s*(\d+)$/i;
  T.docMoodle = function (rows, tenTepMoodle) {
    var hi = -1;
    for (var i = 0; i < Math.min(rows.length, 12); i++) {
      if (rows[i].filter(function (x) { return RE_R.test(String(x).trim()); }).length >= 1) { hi = i; break; }
    }
    if (hi < 0) throw new Error((tenTepMoodle || 'Tệp') + ': không thấy cột "Response 1" (Câu trả lời 1). Hãy tải báo cáo Câu trả lời (Responses) của bài thi, đánh dấu hiện Câu hỏi, Câu trả lời và Đáp án đúng.');
    var h = rows[hi].map(function (x) { return String(x).trim(); });
    var tim = function (re) { for (var k = 0; k < h.length; k++) if (re.test(h[k])) return k; return -1; };
    var cot = { id: tim(/^(id number|mã số|số id|idnumber|mã định danh)$/i), user: tim(/^(username|tên đăng nhập|tên người dùng)$/i), email: tim(/^(email address|địa chỉ email|email|thư điện tử)$/i),
      ho: tim(/^(surname|last name|họ|họ và tên đệm|họ đệm)$/i), ten: tim(/^(first name|tên)$/i), hoTen: tim(/^(full name|họ và tên)$/i), tt: tim(/^(state|trạng thái)$/i) };
    var cau = {};
    h.forEach(function (t, k) {
      var m;
      if ((m = RE_Q.exec(t))) (cau[m[2]] = cau[m[2]] || {}).q = k;
      else if ((m = RE_RA.exec(t))) (cau[m[2]] = cau[m[2]] || {}).ra = k;
      else if ((m = RE_R.exec(t))) (cau[m[2]] = cau[m[2]] || {}).r = k;
    });
    var nos = Object.keys(cau).filter(function (n) { return cau[n].r != null; }).sort(function (a, b) { return a - b; });
    if (!nos.some(function (n) { return cau[n].q != null; })) throw new Error((tenTepMoodle || 'Tệp') + ': thiếu cột "Question n" (Câu hỏi). Khi tải báo cáo Câu trả lời, hãy đánh dấu hiện Câu hỏi.');
    if (cot.id < 0 && cot.user < 0 && cot.email < 0) throw new Error((tenTepMoodle || 'Tệp') + ': không thấy cột Mã số (ID number) hay Tên đăng nhập để biết mã định danh của học sinh.');
    var hs = [], canh = [];
    for (var r = hi + 1; r < rows.length; r++) {
      var row = rows[r], v = function (k) { return k < 0 ? '' : String(row[k] == null ? '' : row[k]).trim(); };
      var ma = v(cot.id) || v(cot.user) || v(cot.email).replace(/@.*/, '');
      if (!ma) continue;                                  // dòng trung bình, dòng trống
      if (cot.tt >= 0 && /progress|đang làm|chưa nộp|never|abandon|bỏ dở/i.test(v(cot.tt))) { canh.push(ma + ': bài chưa nộp, bỏ qua.'); continue; }
      var ten = v(cot.hoTen) || (v(cot.ho) + ' ' + v(cot.ten)).trim();
      var cells = nos.map(function (n) { var c = cau[n]; return { q: c.q != null ? v(c.q) : '', r: v(c.r), ra: c.ra != null ? v(c.ra) : '' }; });
      hs.push({ ma: ma, ho_ten: ten, tep: tenTepMoodle || '', cells: cells });
    }
    return { hs: hs, so_cau: nos.length, canh_bao: canh };
  };

  /* Sinh số phách 6 chữ số, không trùng nhau và không trùng phách đã có. */
  T.taoPhach = function (n, daCo, rnd) {
    rnd = rnd || function () { var a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a); return a[0] / 4294967296; };
    var dung = {}, out = [];
    (daCo || []).forEach(function (p) { dung[String(p)] = true; });
    while (out.length < n) {
      var p = String(100000 + Math.floor(rnd() * 900000));
      if (!dung[p]) { dung[p] = true; out.push(p); }
    }
    return out;
  };

  /* Mã hóa bảng phách bằng mật khẩu (PBKDF2 + AES-GCM, chạy trên trình duyệt). */
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function khoa(pw, salt) {
    var c = window.crypto.subtle, enc = new TextEncoder();
    return c.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']).then(function (k) {
      return c.deriveKey({ name: 'PBKDF2', salt: salt, iterations: 150000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  T.maHoa = function (obj, pw, meta) {
    var salt = window.crypto.getRandomValues(new Uint8Array(16)), iv = window.crypto.getRandomValues(new Uint8Array(12));
    return khoa(pw, salt).then(function (k) {
      return window.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (ct) {
      return JSON.stringify(Object.assign({ loai: 'bang-phach', v: 1, salt: b64(salt), iv: b64(iv), du_lieu: b64(ct) }, meta || {}));
    });
  };
  T.giaiMa = function (text, pw) {
    var o;
    try { o = JSON.parse(text); } catch (e) { return Promise.reject(new Error('Tệp phách không đúng định dạng.')); }
    if (o.loai !== 'bang-phach') return Promise.reject(new Error('Đây không phải tệp phách của hệ thống.'));
    return khoa(pw, unb64(o.salt)).then(function (k) {
      return window.crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, k, unb64(o.du_lieu));
    }).then(function (pt) { var d = JSON.parse(new TextDecoder().decode(pt)); d.meta = o; return d; },
      function () { throw new Error('Sai mật khẩu tệp phách, hoặc tệp đã bị sửa.'); });
  };

  /* Khớp phách: bảng điểm theo phách + bảng phách -> điểm theo mã định danh. */
  T.khop = function (bai, phach) {
    var theoPhach = {};
    bai.forEach(function (b) { theoPhach[b.phach] = b; });
    var ds = [], thieu = [];
    phach.forEach(function (x) {
      var b = theoPhach[x.phach];
      if (!b) { thieu.push(x); return; }
      ds.push({ ma: x.ma, ho_ten: x.ho_ten, phach: x.phach, ma_de: b.ma_de, mc: b.mc, ds: b.ds, tln: b.tln, tl: b.tl, tong: b.tong, diem: b.diem_lam_tron, du: b.du });
    });
    return { ds: ds, thieu: thieu };
  };

  /* Điền điểm vào tệp mẫu CSDL ngành (mảng 2 chiều): tìm dòng tiêu đề có "Mã định danh" và cột của kỳ (ĐĐGgk/ĐĐGck). */
  T.dienMau = function (aoa, diemTheoMa, cotTen) {
    var hi = -1, cMa = -1, cDiem = -1, cTen = -1;
    var chuan = function (s) { return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, '').toLowerCase(); };
    for (var i = 0; i < Math.min(aoa.length, 15) && hi < 0; i++) {
      for (var j = 0; j < (aoa[i] || []).length; j++) if (/mãđịnhdanh/.test(chuan(aoa[i][j]))) { hi = i; cMa = j; break; }
    }
    if (hi < 0) throw new Error('Tệp mẫu không có cột "Mã định danh".');
    for (var r = hi; r < Math.min(aoa.length, hi + 4); r++) {
      (aoa[r] || []).forEach(function (x, j) { if (chuan(x) === chuan(cotTen)) cDiem = j; if (/^họvàtên$/.test(chuan(x))) cTen = j; });
    }
    if (cDiem < 0) throw new Error('Tệp mẫu không có cột "' + cotTen + '".');
    var dien = 0, vang = [], ten = '';
    for (var k = hi + 1; k < aoa.length; k++) {
      var ma = String((aoa[k] || [])[cMa] == null ? '' : aoa[k][cMa]).trim();
      if (!/^\d{6,}$/.test(ma)) continue;
      ten = cTen >= 0 ? aoa[k][cTen] : '';
      if (diemTheoMa[ma] != null) { aoa[k][cDiem] = diemTheoMa[ma]; dien++; }
      else vang.push(ma + (ten ? ' – ' + ten : ''));
    }
    return { aoa: aoa, dien: dien, vang: vang, hang_tieu_de: hi, cot_diem: cDiem, cot_ma: cMa };
  };

  /* =====================================================================
     GIAO DIỆN
     ===================================================================== */
  KT.views = KT.views || {};
  KT.views.chamThi = function (h) {
    var p = h.replace(/^cham-thi\/?/, '');
    ui().frame('cham-thi', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải…</p></div>');
    if (!p) return danhSach();
    if (p === 'moi') return taoDot();
    moDot(p.split('/')[0]);
  };

  function danhSach() {
    KT.api('api_chamListDot', []).then(function (l) {
      var ad = KT.perms && KT.perms.indexOf('chamthi_admin') !== -1;
      $('#main').innerHTML = '<h1>Chấm thi</h1>' +
        '<p class="xam">Quy trình khép kín: Ban giám hiệu phân công; người làm phách thay họ tên, mã định danh bằng số phách ngay trên máy của mình; máy chủ chỉ nhận bài theo số phách; giáo viên chấm tự luận, người duyệt duyệt điểm; Ban giám hiệu khớp phách và xuất điểm theo mẫu CSDL ngành.</p>' +
        (ad ? '<p><a class="btn" href="#/cham-thi/moi">Tạo đợt chấm mới</a></p>' : '') +
        '<section class="phan"><h2>Các đợt chấm</h2>' + (l.length ? '<div class="bang-boc"><table><thead><tr><th>Đợt chấm</th><th>Môn, khối</th><th>Hạn chấm</th><th>Trạng thái</th><th>Việc của tôi</th></tr></thead><tbody>' +
          l.map(function (d) {
            var tt = TT_DOT[d.trang_thai] || [d.trang_thai, ''];
            var viec = Object.keys(d.vai).map(function (v) { return VAI_TEN[v] + (v === 'CHAM' && d.vai.CHAM.length ? ' (' + d.vai.CHAM.join(', ') + ')' : ''); });
            if (d.admin) viec.unshift('Ban giám hiệu');
            return '<tr><td><a href="#/cham-thi/' + esc(d.dot_id) + '">' + esc(d.ten) + '</a></td><td>' + esc(d.mon) + ' ' + esc(d.khoi) + '</td>' +
              '<td>' + esc(d.han_cham ? d.han_cham.replace('T', ' ') : '—') + (d.qua_han ? ' <span class="nhan do">Quá hạn</span>' : '') + '</td>' +
              '<td><span class="nhan ' + tt[1] + '">' + esc(tt[0]) + '</span></td><td>' + esc(viec.join('; ')) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<div class="rong-trong">' + (ad ? 'Chưa có đợt chấm nào.' : 'Bạn chưa được phân công trong đợt chấm nào.') + '</div>') + '</section>';
    }).catch(ui().fail);
  }

  function taoDot() {
    KT.api('api_chamBoDe', []).then(function (bo) {
      $('#main').innerHTML = '<p><a href="#/cham-thi">← Chấm thi</a></p><h1>Tạo đợt chấm</h1>' +
        (bo.length ? '<section class="phan"><form id="ft" novalidate>' +
          '<div class="truong"><label for="t-bo">Bộ đề (đã chốt)</label><select id="t-bo">' + bo.map(function (b) {
            return '<option value="' + esc(b.bo_de_id) + '">' + esc(b.ten_de + ' · ' + b.mon + ' ' + b.khoi + ' · mã ' + b.ma.join(', ')) + '</option>'; }).join('') + '</select></div>' +
          '<div class="hang"><div class="truong"><label for="t-ten">Tên đợt chấm</label><input id="t-ten" type="text" maxlength="120" placeholder="Ví dụ: Cuối học kỳ I – Tin học 12"></div>' +
          '<div class="truong"><label for="t-ky">Kỳ kiểm tra</label><select id="t-ky">' + opt({ GK: 'Giữa kỳ (cột ĐĐGgk)', CK: 'Cuối kỳ (cột ĐĐGck)' }, 'CK') + '</select></div>' +
          '<div class="truong"><label for="t-han">Hạn chấm</label><input id="t-han" type="datetime-local"></div></div>' +
          '<button class="btn" type="submit">Tạo đợt chấm</button></form></section>'
          : '<div class="rong-trong">Chưa có bộ đề nào được chốt. Tổ trưởng chốt đủ các mã đề của bộ thì mới tạo được đợt chấm.</div>');
      var f = $('#ft');
      if (f) f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var b = $('button[type=submit]', f); ui().busy(b, true, 'Đang tạo…');
        KT.api('api_chamCreateDot', [{ bo_de_id: $('#t-bo').value, ten: $('#t-ten').value, ky: $('#t-ky').value, han_cham: $('#t-han').value }])
          .then(function (d) { location.hash = '#/cham-thi/' + d.dot_id; }).catch(function (e) { ui().busy(b, false); ui().fail(e); });
      });
    }).catch(ui().fail);
  }

  function moDot(id, giuTab) {
    KT.api('api_chamGetDot', [id]).then(function (d) {
      var cu = D && D.dot_id === id ? D.tab : '', co = function (t) { return tabs(d).some(function (x) { return x[0] === t; }); };
      D = d; D.tab = co(giuTab) ? giuTab : (co(cu) ? cu : tabMacDinh(d));
      ve();
    }).catch(function (e) { ui().fail(e); location.hash = '#/cham-thi'; });
  }
  function tabs(d) {
    var t = [];
    if (d.admin) t.push(['phan-cong', 'Phân công']);
    if (d.vai.LAMPHACH) t.push(['lam-phach', 'Làm phách']);
    if (d.vai.CHAM) t.push(['cham', 'Chấm tự luận']);
    if (d.vai.DUYET || d.admin) t.push(['duyet', 'Duyệt điểm']);
    if (d.admin) t.push(['khop', 'Khớp phách, xuất điểm']);
    return t;
  }
  function tabMacDinh(d) { var t = tabs(d); return t.length ? t[0][0] : ''; }

  function ve() {
    var d = D, tt = TT_DOT[d.trang_thai] || [d.trang_thai, ''];
    var tienTl = d.cau_tl.map(function (c) { var t = c.tien_do; return esc(c.cau) + ' (' + fmt(c.diem_toi_da) + 'đ): đã chấm ' + t.da_cham + '/' + t.tong + ', đã duyệt ' + t.da_duyet; }).join(' · ');
    $('#main').innerHTML = '<p><a href="#/cham-thi">← Chấm thi</a></p><h1>' + esc(d.ten) + '</h1>' +
      '<p class="xam">' + esc(d.mon) + ' ' + esc(d.khoi) + ' · Mã đề ' + esc(d.ma_de.join(', ')) + ' · Điểm vào cột ' + esc(d.cot_csdl) +
        ' · Hạn chấm ' + esc(d.han_cham ? d.han_cham.replace('T', ' ') : 'chưa đặt') + (d.qua_han ? ' <span class="nhan do">Quá hạn</span>' : '') +
        ' · <span class="nhan ' + tt[1] + '">' + esc(tt[0]) + '</span></p>' +
      '<section class="phan"><p><b>' + d.so_bai + '</b> bài đã nhận theo số phách' + (d.so_bai ? ' (' + Object.keys(d.theo_ma).map(function (m) { return 'mã ' + esc(m) + ': ' + d.theo_ma[m]; }).join(', ') + ')' : '') + '.</p>' +
        (d.cau_tl.length ? '<p class="xam">Tự luận: ' + tienTl + '</p>' : '<p class="xam">Bộ đề không có câu tự luận.</p>') + '</section>' +
      '<div class="tab-ma" role="tablist">' + tabs(d).map(function (t) {
        return '<a role="tab" class="ma' + (t[0] === d.tab ? ' dang' : '') + '" href="javascript:void 0" data-tab="' + t[0] + '"' + (t[0] === d.tab ? ' aria-selected="true"' : '') + '><b>' + esc(t[1]) + '</b></a>'; }).join('') + '</div>' +
      '<section class="phan" id="ct-noi"></section>';
    $('#main').onclick = bam;
    $('#main').onchange = doi;
    ({ 'phan-cong': vePhanCong, 'lam-phach': veLamPhach, cham: veCham, duyet: veDuyet, khop: veKhop }[d.tab] || function () {})();
  }

  /* ---------- Phân công (Ban giám hiệu) ---------- */
  var USERS = null;
  function vePhanCong() {
    var el = $('#ct-noi');
    (USERS ? Promise.resolve(USERS) : KT.api('api_chamNguoiDung', [])).then(function (u) {
      USERS = u;
      D.pc = D.pc || (D.phan_cong || []).map(function (x) { return { email: x.email, vai: x.vai, cau: x.cau.slice() }; });
      var nguoi = {}; u.forEach(function (x) { nguoi[x.email] = x.ho_ten + ' (' + x.email + ')'; });
      var khoa = D.trang_thai === 'KHOA';
      el.innerHTML = '<h2>Phân công</h2><p class="xam">Chỉ người có tên ở đây mới mở được đợt chấm, và chỉ làm được việc được giao. Người chấm tự luận được giao câu nào thì chỉ thấy bài của câu đó, theo số phách.</p>' +
        '<div class="bang-boc"><table><thead><tr><th>Người</th><th>Việc</th><th>Câu tự luận (khi chấm)</th><th></th></tr></thead><tbody>' +
        D.pc.map(function (x, i) {
          return '<tr data-i="' + i + '"><td><select data-pc="email" aria-label="Người được phân công">' + opt(Object.assign({ '': '— chọn người —' }, nguoi), x.email) + '</select></td>' +
            '<td><select data-pc="vai" aria-label="Việc">' + opt(VAI_TEN, x.vai) + '</select></td>' +
            '<td>' + (x.vai === 'CHAM' ? D.cau_tl.map(function (c) { return '<label class="chon"><input type="checkbox" data-pc="cau" value="' + esc(c.cau) + '"' + (x.cau.indexOf(c.cau) !== -1 ? ' checked' : '') + '>' + esc(c.cau) + '</label>'; }).join(' ') : '') + '</td>' +
            '<td><button class="btn nho do" data-a="pc-bo" data-i="' + i + '">Bỏ</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        (khoa ? '' : '<div class="hanh-dong"><button class="btn phu" data-a="pc-them">Thêm người</button><button class="btn" data-a="pc-luu">Lưu phân công</button></div>') +
        '<h2 style="margin-top:1.2rem">Hạn chấm và trạng thái</h2><div class="hang"><div class="truong"><label for="pc-han">Hạn chấm</label><input id="pc-han" type="datetime-local" value="' + esc(D.han_cham) + '"></div></div>' +
        '<div class="hanh-dong"><button class="btn phu" data-a="han">Lưu hạn chấm</button>' +
        (khoa ? '<button class="btn phu" data-a="mo-khoa">Mở khóa đợt</button>' : '') +
        '<button class="btn do nho" data-a="xoa-dot">Xóa đợt chấm</button></div>';
    }).catch(ui().fail);
  }

  /* ---------- Làm phách ---------- */
  function veLamPhach() {
    var el = $('#ct-noi');
    el.innerHTML = '<h2>Làm phách</h2>' +
      '<div class="chu-y la">Tệp Moodle chỉ được đọc trên máy tính này. Máy chủ chỉ nhận bài làm theo số phách; họ tên và mã định danh nằm trong <b>tệp phách mã hóa</b> do bạn tải về và cất vào USB niêm phong.</div>' +
      '<ol class="ds"><li>Trên Moodle, mỗi bài thi (mỗi mã đề): <b>Kết quả → Câu trả lời</b>; đánh dấu hiện <b>Câu hỏi</b>, <b>Câu trả lời</b>, <b>Đáp án đúng</b>; tải về dạng Excel hoặc CSV. Nên để ngôn ngữ Moodle là English khi tải để tên cột chuẩn.</li>' +
      '<li>Chọn tất cả các tệp (các mã đề) ở dưới.</li><li>Đặt mật khẩu tệp phách (ghi ra giấy, niêm phong giao Ban giám hiệu), tải tệp phách về USB.</li><li>Bấm gửi bài theo số phách.</li></ol>' +
      '<div class="truong"><label for="lp-tep">Tệp kết quả Moodle (.xlsx, .csv), chọn được nhiều tệp</label><input id="lp-tep" type="file" multiple accept=".csv,.txt,.xlsx,.xls,.ods"></div>' +
      '<div id="lp-ket"></div>';
    if (LP && LP.dot === D.dot_id) veLpKet();
  }
  function veLpKet() {
    var el = $('#lp-ket'); if (!el) return;
    var hs = LP.hs;
    el.innerHTML = '<p><b>' + hs.length + '</b> bài đọc được từ ' + LP.tep.length + ' tệp.' + (LP.canh.length ? ' <span class="xam">' + esc(LP.canh.slice(0, 5).join('; ')) + '</span>' : '') + '</p>' +
      (LP.trung.length ? '<div class="chu-y">Mã định danh bị trùng (chỉ giữ bài đầu tiên): ' + esc(LP.trung.slice(0, 10).join(', ')) + '</div>' : '') +
      (LP.daGui ? '' :
        '<div class="hang"><div class="truong"><label for="lp-mk">Mật khẩu tệp phách (ít nhất 8 ký tự)</label><input id="lp-mk" type="password" autocomplete="new-password"></div>' +
        '<div class="truong"><label for="lp-mk2">Nhập lại mật khẩu</label><input id="lp-mk2" type="password" autocomplete="new-password"></div></div>' +
        '<div class="hanh-dong"><button class="btn" data-a="lp-phach"' + (LP.tepPhach ? ' disabled' : '') + '>1. Đánh phách và tải tệp phách</button>' +
        '<button class="btn" data-a="lp-gui"' + (LP.tepPhach ? '' : ' disabled') + '>2. Gửi ' + hs.length + ' bài theo số phách</button></div>') +
      '<div id="lp-tien" aria-live="polite"></div>' + (LP.ketQua ? lpKetQua() : '');
  }
  function lpKetQua() {
    var k = LP.ketQua, loi = k.filter(function (x) { return x.loi; }), ok = k.filter(function (x) { return !x.loi; });
    var theoMa = {}; ok.forEach(function (x) { theoMa[x.ma_de] = (theoMa[x.ma_de] || 0) + 1; });
    var thieuCau = ok.filter(function (x) { return x.khop < x.so_cau; });
    return '<div class="chu-y la">Máy chủ đã nhận <b>' + ok.length + '</b> bài (' + Object.keys(theoMa).map(function (m) { return 'mã ' + esc(m) + ': ' + theoMa[m]; }).join(', ') + ').</div>' +
      (thieuCau.length ? '<div class="chu-y">' + thieuCau.length + ' bài có câu không nhận ra trong tệp (ví dụ phách ' + esc(thieuCau[0].phach) + ': ' + thieuCau[0].khop + '/' + thieuCau[0].so_cau + ' câu). Kiểm tra tệp đã có cột Câu hỏi của mọi câu.</div>' : '') +
      (loi.length ? '<div class="chu-y">' + loi.length + ' bài chưa nhận: ' + loi.slice(0, 8).map(function (x) { return esc(x.phach + ': ' + x.loi); }).join('<br>') + '</div>' : '');
  }
  function lpDocTep(files) {
    var tep = Array.prototype.slice.call(files || []);
    if (!tep.length) return;
    $('#lp-ket').innerHTML = '<p class="xam" role="status"><span class="quay-nho"></span> Đang đọc tệp…</p>';
    Promise.all(tep.map(function (f) { return KT.cham.docTep(f).then(function (rows) { return T.docMoodle(rows, f.name); }); })).then(function (rs) {
      var seen = {}, hs = [], trung = [], canh = [];
      rs.forEach(function (r) { canh = canh.concat(r.canh_bao); r.hs.forEach(function (x) { if (seen[x.ma]) trung.push(x.ma); else { seen[x.ma] = true; hs.push(x); } }); });
      if (!hs.length) throw new Error('Không đọc được bài nào. Kiểm tra lại tệp tải từ Moodle.');
      LP = { dot: D.dot_id, tep: tep.map(function (f) { return f.name; }), hs: hs, trung: trung, canh: canh };
      veLpKet();
    }).catch(function (e) { $('#lp-ket').innerHTML = '<div class="chu-y">' + esc(e.message) + '</div>'; });
  }
  function lpPhach(btn) {
    var mk = $('#lp-mk').value, mk2 = $('#lp-mk2').value;
    if (mk.length < 8) { KT.toast('Mật khẩu tệp phách cần ít nhất 8 ký tự.', 'err'); return; }
    if (mk !== mk2) { KT.toast('Hai lần nhập mật khẩu không giống nhau.', 'err'); return; }
    if (!window.crypto || !window.crypto.subtle) { KT.toast('Trình duyệt này không hỗ trợ mã hóa. Hãy dùng Chrome hoặc Edge bản mới.', 'err'); return; }
    var ph = T.taoPhach(LP.hs.length, D.phach_da_co || []);
    LP.hs.forEach(function (x, i) { x.phach = ph[i]; });
    var bang = LP.hs.map(function (x) { return { phach: x.phach, ma: x.ma, ho_ten: x.ho_ten, tep: x.tep }; });
    ui().busy(btn, true, 'Đang mã hóa…');
    T.maHoa({ dot_id: D.dot_id, phach: bang }, mk, { dot_id: D.dot_id, ten: D.ten, so_bai: bang.length, tao_luc: new Date().toISOString(), nguoi_lam: (KT.me && KT.me.email) || '' }).then(function (txt) {
      taiTep('PHACH_' + tenTep(D.ten) + '_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.phach', 'application/json', txt);
      LP.tepPhach = true; ui().busy(btn, false); veLpKet();
      KT.toast('Đã tải tệp phách. Chép tệp vào USB, niêm phong cùng mật khẩu, rồi bấm Gửi bài.');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function lpGui(btn) {
    if (!window.confirm('Bạn đã chép tệp phách vào USB chưa? Không có tệp phách và mật khẩu thì Ban giám hiệu không khớp được điểm.')) return;
    var hs = LP.hs.slice(), ket = [], i = 0;
    ui().busy(btn, true, 'Đang gửi…');
    function tiep() {
      if (i >= hs.length) {
        LP.ketQua = ket; LP.daGui = true; LP.hs.forEach(function (x) { x.cells = null; });
        KT.toast('Đã gửi xong. Họ tên và mã định danh không rời khỏi máy này.');
        return moDot(D.dot_id, 'lam-phach');
      }
      var lo = hs.slice(i, i + GUI_MOI_LAN);
      $('#lp-tien').innerHTML = '<p class="xam" role="status"><span class="quay-nho"></span> Đã gửi ' + i + '/' + hs.length + ' bài…</p>';
      KT.api('api_chamNopBai', [D.dot_id, lo.map(function (x) { return { phach: x.phach, cells: x.cells }; })]).then(function (r) {
        ket = ket.concat(r.ket_qua); i += lo.length; tiep();
      }).catch(function (e) { ui().busy(btn, false); LP.ketQua = ket; ui().fail(e); veLpKet(); });
    }
    tiep();
  }

  /* ---------- Chấm tự luận ---------- */
  function cauCuaToi() {
    var c = D.vai.CHAM || [];
    return c.length ? c : D.cau_tl.map(function (x) { return x.cau; });
  }
  function veCham() {
    var el = $('#ct-noi'), ds = cauCuaToi();
    if (!ds.length) { el.innerHTML = '<p class="xam">Bộ đề không có câu tự luận.</p>'; return; }
    D.cauCham = D.cauCham && ds.indexOf(D.cauCham) !== -1 ? D.cauCham : ds[0];
    el.innerHTML = '<h2>Chấm tự luận</h2><div class="hang"><div class="truong"><label for="ch-cau">Câu</label><select id="ch-cau">' + opt(ds.reduce(function (o, c) { o[c] = c; return o; }, {}), D.cauCham) + '</select></div></div><div id="ch-ds"><p class="xam">Đang tải bài…</p></div>';
    taiCham();
  }
  function taiCham() {
    KT.api('api_chamListTL', [D.dot_id, D.cauCham]).then(function (r) { D.tl = r; veDsCham(); }).catch(ui().fail);
  }
  function veDsCham() {
    var r = D.tl, el = $('#ch-ds'); if (!el) return;
    var sua = r.duoc_cham, chua = r.bai.filter(function (b) { return b.bai_lam && b.trang_thai !== 'DA_DUYET' && !b.goi_y_ai; }).length;
    var daCham = r.bai.filter(function (b) { return b.trang_thai === 'DA_CHAM' || b.trang_thai === 'DA_DUYET'; }).length;
    el.innerHTML =
      Object.keys(r.de).map(function (k) { var c = r.de[k]; return '<details class="giai"' + (Object.keys(r.de).length === 1 ? ' open' : '') + '><summary>Mã ' + esc(c.ma_de) + ': đề bài và hướng dẫn chấm (' + fmt(c.diem_toi_da) + ' điểm)</summary><p>' + esc(c.de_bai).replace(/\n/g, '<br>') + '</p><p><b>Hướng dẫn chấm:</b><br>' + esc(c.huong_dan).replace(/\n/g, '<br>') + '</p></details>'; }).join('') +
      '<p>Đã chấm <b>' + daCham + '/' + r.bai.length + '</b> bài.' + (sua ? '' : ' <span class="nhan do">' + (D.qua_han ? 'Đã quá hạn chấm' : 'Chỉ xem') + '</span>') + '</p>' +
      (sua ? '<div class="hanh-dong">' + (chua ? '<button class="btn phu" data-a="ai">Nhờ Gemini gợi ý ' + chua + ' bài chưa có gợi ý</button>' : '') +
        '<button class="btn phu" data-a="lay-goi-y">Điền điểm gợi ý vào các ô trống</button><button class="btn" data-a="luu-diem">Lưu điểm</button></div>' +
        '<p class="goi-y">Gemini chỉ nhận đề bài, hướng dẫn chấm và bài làm theo số phách. Điểm gợi ý để tham khảo; giáo viên quyết định điểm.</p>' : '') +
      '<div id="ch-tien" aria-live="polite"></div>' +
      r.bai.map(function (b, i) {
        var tt = TT_BAI[b.trang_thai] || [b.trang_thai, ''], g = b.goi_y_ai, khoa = !sua || b.trang_thai === 'DA_DUYET' || b.nguoi_cham === 'he-thong';
        return '<div class="cau bai-tl" data-i="' + i + '"><p><b>Phách ' + esc(b.phach) + '</b> · mã ' + esc(b.ma_de) + ' · tối đa ' + fmt(b.diem_toi_da) + ' điểm <span class="nhan ' + tt[1] + '">' + esc(tt[0]) + '</span></p>' +
          '<div class="bai-lam">' + (b.bai_lam ? esc(b.bai_lam) : '<i class="xam">Không làm bài.</i>') + '</div>' +
          (g ? '<div class="goi-y-ai"><b>Gemini gợi ý: ' + fmt(g.diem) + ' điểm.</b> ' + esc(g.nhan_xet || '') +
            (g.cac_y && g.cac_y.length ? '<br><span class="xam">' + g.cac_y.map(function (y) { return esc(y.y + ': ' + fmt(y.diem) + (y.toi_da != null ? '/' + fmt(y.toi_da) : '')); }).join(' · ') + '</span>' : '') + '</div>' : '') +
          '<div class="hang"><div class="truong"><label for="d-' + i + '">Điểm</label><input id="d-' + i + '" data-d="' + i + '" type="text" inputmode="decimal" value="' + (b.diem == null ? '' : fmt(b.diem)) + '"' + (khoa ? ' disabled' : '') + '></div>' +
          '<div class="truong" style="grid-column:span 3"><label for="n-' + i + '">Nhận xét</label><input id="n-' + i + '" data-n="' + i + '" type="text" maxlength="600" value="' + esc(b.nhan_xet || '') + '"' + (khoa ? ' disabled' : '') + '></div></div></div>';
      }).join('');
  }
  function chamAI(btn) {
    var ds = D.tl.bai.filter(function (b) { return b.bai_lam && b.trang_thai !== 'DA_DUYET' && !b.goi_y_ai; }).map(function (b) { return b.phach; });
    var lo = []; for (var i = 0; i < ds.length; i += AI_MOI_LAN) lo.push(ds.slice(i, i + AI_MOI_LAN));
    var k = 0, xong = 0;
    ui().busy(btn, true, 'Gemini đang chấm…');
    function tiep() {
      if (k >= lo.length) { KT.toast('Gemini đã gợi ý ' + xong + ' bài. Thầy cô xem lại, sửa điểm rồi bấm Lưu điểm.'); return taiCham(); }
      var el = $('#ch-tien'); if (el) el.innerHTML = '<p class="xam" role="status"><span class="quay-nho"></span> Lượt ' + (k + 1) + '/' + lo.length + '…</p>';
      KT.api('api_chamAI', [D.dot_id, D.cauCham, lo[k++]], { retries: 0 }).then(function (r) { xong += r.da_goi_y; tiep(); })
        .catch(function (e) { ui().busy(btn, false); ui().fail(e); taiCham(); });
    }
    tiep();
  }
  function layGoiY() {
    var n = 0;
    D.tl.bai.forEach(function (b, i) { var el = $('#d-' + i); if (el && !el.disabled && el.value.trim() === '' && b.goi_y_ai) { el.value = fmt(b.goi_y_ai.diem); var nx = $('#n-' + i); if (nx && !nx.value) nx.value = b.goi_y_ai.nhan_xet || ''; n++; } });
    KT.toast(n ? 'Đã điền ' + n + ' điểm gợi ý. Thầy cô kiểm tra rồi bấm Lưu điểm.' : 'Không có ô trống nào có gợi ý.');
  }
  function luuDiem(btn) {
    var items = [], loi = [];
    D.tl.bai.forEach(function (b, i) {
      var el = $('#d-' + i); if (!el || el.disabled || el.value.trim() === '') return;
      var v = so(el.value), nx = $('#n-' + i).value;
      if (!(v >= 0 && v <= b.diem_toi_da) || Math.abs(v * 4 - Math.round(v * 4)) > 1e-9) { loi.push(b.phach); el.classList.add('loi'); return; }
      if (b.diem === v && (b.nhan_xet || '') === nx && b.trang_thai === 'DA_CHAM') return;
      items.push({ phach: b.phach, diem: v, nhan_xet: nx });
    });
    if (loi.length) { KT.toast('Điểm phải là bội số của 0,25 và không quá điểm tối đa (phách ' + loi.slice(0, 5).join(', ') + ').', 'err'); return; }
    if (!items.length) { KT.toast('Không có điểm mới để lưu.'); return; }
    ui().busy(btn, true, 'Đang lưu…');
    KT.api('api_chamLuu', [D.dot_id, D.cauCham, items]).then(function (r) {
      KT.toast('Đã lưu ' + r.da_luu + ' bài.' + (r.loi.length ? ' ' + r.loi.join('; ') : ''), r.loi.length ? 'err' : 'ok'); taiCham();
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  /* ---------- Duyệt điểm ---------- */
  function veDuyet() {
    var el = $('#ct-noi'), ds = D.cau_tl.map(function (x) { return x.cau; });
    if (!ds.length) { el.innerHTML = '<p class="xam">Bộ đề không có câu tự luận; điểm trắc nghiệm, đúng/sai, trả lời ngắn đã được chấm tự động.</p>'; return; }
    D.cauDuyet = D.cauDuyet && ds.indexOf(D.cauDuyet) !== -1 ? D.cauDuyet : ds[0];
    el.innerHTML = '<h2>Duyệt điểm tự luận</h2><div class="hang"><div class="truong"><label for="dy-cau">Câu</label><select id="dy-cau">' + opt(ds.reduce(function (o, c) { o[c] = c; return o; }, {}), D.cauDuyet) + '</select></div></div><div id="dy-ds"><p class="xam">Đang tải…</p></div>';
    KT.api('api_chamListTL', [D.dot_id, D.cauDuyet]).then(function (r) {
      D.dy = r;
      var sua = r.duoc_duyet;
      $('#dy-ds').innerHTML = (sua ? '<div class="hanh-dong"><label class="chon"><input type="checkbox" data-a="chon-het">Chọn tất cả bài đã chấm</label><button class="btn" data-a="dy-ok">Duyệt các bài đã chọn</button><button class="btn phu" data-a="dy-tra">Trả lại để chấm lại</button></div>' : '') +
        '<div class="bang-boc"><table><thead><tr><th></th><th>Phách</th><th>Mã đề</th><th>Bài làm</th><th>Gợi ý AI</th><th>Điểm</th><th>Nhận xét</th><th>Người chấm</th><th>Trạng thái</th></tr></thead><tbody>' +
        r.bai.map(function (b) {
          var tt = TT_BAI[b.trang_thai] || [b.trang_thai, ''];
          return '<tr><td>' + (sua && (b.trang_thai === 'DA_CHAM' || b.trang_thai === 'DA_DUYET') ? '<input type="checkbox" data-dy="' + esc(b.phach) + '" aria-label="Chọn phách ' + esc(b.phach) + '">' : '') + '</td>' +
            '<td>' + esc(b.phach) + '</td><td>' + esc(b.ma_de) + '</td><td><details><summary>Xem</summary><div class="bai-lam">' + esc(b.bai_lam || '(trống)') + '</div></details></td>' +
            '<td class="so">' + (b.diem_ai == null ? '' : fmt(b.diem_ai)) + '</td><td class="so"><b>' + (b.diem == null ? '' : fmt(b.diem)) + '</b></td><td>' + esc(b.nhan_xet || '') + '</td>' +
            '<td>' + esc(b.nguoi_cham === 'he-thong' ? 'Tự động (bỏ trống)' : b.nguoi_cham) + '</td><td><span class="nhan ' + tt[1] + '">' + esc(tt[0]) + '</span></td></tr>';
        }).join('') + '</tbody></table></div>';
    }).catch(ui().fail);
  }
  function duyet(action, btn) {
    var ds = Array.prototype.slice.call(document.querySelectorAll('[data-dy]:checked')).map(function (x) { return x.getAttribute('data-dy'); });
    if (!ds.length) { KT.toast('Chưa chọn bài nào.', 'err'); return; }
    ui().busy(btn, true, 'Đang lưu…');
    KT.api('api_chamDuyet', [D.dot_id, D.cauDuyet, ds, action]).then(function (r) {
      KT.toast((action === 'DUYET' ? 'Đã duyệt ' : 'Đã trả lại ') + r.da_xu_ly + ' bài.' + (r.bo_qua ? ' ' + r.bo_qua + ' bài chưa chấm nên chưa duyệt.' : ''));
      moDot(D.dot_id, 'duyet');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  /* ---------- Khớp phách, xuất điểm (Ban giám hiệu) ---------- */
  function veKhop() {
    var el = $('#ct-noi');
    if (!KP || KP.dot !== D.dot_id) KP = { dot: D.dot_id };
    el.innerHTML = '<h2>Khớp phách và xuất điểm</h2>' +
      '<div class="chu-y la">Bảng điểm trên máy chủ chỉ có số phách. Tệp phách được giải mã ngay trên máy này; họ tên, mã định danh không gửi lên máy chủ.</div>' +
      '<ol class="ds"><li>Bấm “Lấy bảng điểm theo phách”.</li><li>Mở niêm phong, chọn tệp phách và nhập mật khẩu.</li><li>Chọn các tệp mẫu điểm tải từ CSDL ngành (mỗi lớp một tệp), tải về các tệp đã điền cột ' + esc(D.cot_csdl) + '.</li></ol>' +
      '<div class="hanh-dong"><button class="btn" data-a="kp-lay">1. Lấy bảng điểm theo phách</button></div><div id="kp-1"></div>' +
      '<div class="hang"><div class="truong"><label for="kp-tep">2. Tệp phách (.phach)</label><input id="kp-tep" type="file" accept=".phach,.json"></div>' +
      '<div class="truong"><label for="kp-mk">Mật khẩu tệp phách</label><input id="kp-mk" type="password" autocomplete="off"></div></div>' +
      '<div class="hanh-dong"><button class="btn" data-a="kp-mo">Mở tệp phách và khớp</button></div><div id="kp-2"></div>' +
      '<div class="truong"><label for="kp-mau">3. Tệp mẫu điểm của CSDL ngành (.xlsx), chọn được nhiều tệp</label><input id="kp-mau" type="file" multiple accept=".xlsx,.xls"></div><div id="kp-3"></div>';
    if (KP.bai) veKp1();
    if (KP.ds) veKp2();
  }
  function veKp1() {
    var b = KP.bai, du = b.filter(function (x) { return x.du; }).length;
    $('#kp-1').innerHTML = '<p><b>' + b.length + '</b> bài; <b>' + du + '</b> bài đã đủ điểm (mọi câu tự luận đã duyệt).' +
      (du < b.length ? ' <span class="nhan vang">' + (b.length - du) + ' bài còn câu chưa duyệt</span>' : ' <span class="nhan la">Đủ điểm</span>') + '</p>';
  }
  function veKp2() {
    var k = KP, chuaDu = k.ds.filter(function (x) { return !x.du; }).length;
    $('#kp-2').innerHTML = '<p>Khớp được <b>' + k.ds.length + '</b> học sinh.' + (k.thieu.length ? ' <span class="nhan do">' + k.thieu.length + ' học sinh trong tệp phách không có bài trên máy chủ</span>' : '') +
      (chuaDu ? ' <span class="nhan vang">' + chuaDu + ' bài chưa đủ điểm tự luận</span>' : '') + '</p>' +
      '<div class="hanh-dong"><button class="btn phu" data-a="kp-tonghop">Tải bảng tổng hợp (Excel)</button>' + (D.trang_thai !== 'KHOA' ? '<button class="btn phu" data-a="kp-khoa">Khóa đợt chấm</button>' : '') + '</div>' +
      '<div class="bang-boc"><table><thead><tr><th>Mã định danh</th><th>Họ và tên</th><th>Phách</th><th>Mã đề</th><th>TN</th><th>Đ/S</th><th>TLN</th><th>TL</th><th>Tổng</th><th>Điểm</th></tr></thead><tbody>' +
      k.ds.slice(0, 50).map(function (x) { return '<tr><td>' + esc(x.ma) + '</td><td>' + esc(x.ho_ten) + '</td><td>' + esc(x.phach) + '</td><td>' + esc(x.ma_de) + '</td><td class="so">' + fmt(x.mc) + '</td><td class="so">' + fmt(x.ds) + '</td><td class="so">' + fmt(x.tln) + '</td><td class="so">' + fmt(x.tl) + '</td><td class="so">' + fmt(x.tong) + '</td><td class="so"><b>' + fmt(x.diem) + '</b>' + (x.du ? '' : ' *') + '</td></tr>'; }).join('') +
      '</tbody></table></div>' + (k.ds.length > 50 ? '<p class="xam">Hiện 50 dòng đầu; tệp tổng hợp có đủ.</p>' : '') + (chuaDu ? '<p class="xam">* Bài còn câu tự luận chưa duyệt.</p>' : '');
  }
  function kpLay(btn) {
    ui().busy(btn, true, 'Đang lấy…');
    KT.api('api_chamTongHop', [D.dot_id]).then(function (r) { ui().busy(btn, false); KP.bai = r.bai; KP.ds = null; veKp1(); }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function kpMo(btn) {
    var f = $('#kp-tep').files[0], mk = $('#kp-mk').value;
    if (!KP.bai) { KT.toast('Hãy bấm “Lấy bảng điểm theo phách” trước.', 'err'); return; }
    if (!f || !mk) { KT.toast('Chọn tệp phách và nhập mật khẩu.', 'err'); return; }
    ui().busy(btn, true, 'Đang giải mã…');
    (f.text ? f.text() : new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsText(f); })).then(function (t) { return T.giaiMa(t, mk); }).then(function (d) {
      ui().busy(btn, false);
      if (d.dot_id !== D.dot_id) throw new Error('Tệp phách này thuộc đợt chấm khác.');
      var k = T.khop(KP.bai, d.phach); KP.ds = k.ds; KP.thieu = k.thieu; $('#kp-mk').value = ''; veKp2();
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function kpMau(files) {
    var tep = Array.prototype.slice.call(files || []), el = $('#kp-3');
    if (!tep.length) return;
    if (!KP.ds) { el.innerHTML = '<div class="chu-y">Hãy khớp phách (bước 2) trước khi chọn tệp mẫu.</div>'; return; }
    var theoMa = {};
    KP.ds.forEach(function (x) { if (x.du) theoMa[x.ma] = x.diem; });
    KT.cham.napXlsx().then(function (X) {
      return Promise.all(tep.map(function (f) {
        return (f.arrayBuffer ? f.arrayBuffer() : new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsArrayBuffer(f); })).then(function (buf) {
          var wb = X.read(new Uint8Array(buf), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
          var goc = X.utils.decode_range(ws['!ref'] || 'A1');
          var aoa = X.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '', blankrows: true });
          var kq = T.dienMau(aoa, theoMa, D.cot_csdl);
          for (var r = kq.hang_tieu_de + 1; r < kq.aoa.length; r++) {
            var v = kq.aoa[r][kq.cot_diem];
            if (typeof v === 'number') ws[X.utils.encode_cell({ r: r + goc.s.r, c: kq.cot_diem + goc.s.c })] = { t: 'n', v: v };
          }
          var out = X.write(wb, { type: 'array', bookType: 'xlsx' });
          taiTep(f.name.replace(/\.(xlsx|xls)$/i, '') + '_da_dien_' + D.cot_csdl + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', new Blob([out]));
          return { ten: f.name, dien: kq.dien, vang: kq.vang };
        });
      }));
    }).then(function (rs) {
      el.innerHTML = rs.map(function (r) {
        return '<p><b>' + esc(r.ten) + '</b>: đã điền ' + r.dien + ' học sinh.' + (r.vang.length ? ' <span class="xam">Chưa có điểm: ' + esc(r.vang.slice(0, 8).join('; ')) + (r.vang.length > 8 ? '…' : '') + '</span>' : '') + '</p>';
      }).join('') + '<p class="goi-y">Mở từng tệp kiểm tra lại trước khi nạp lên CSDL ngành. Học sinh vắng thi hoặc bài chưa duyệt đủ thì ô điểm để trống.</p>';
    }).catch(function (e) { el.innerHTML = '<div class="chu-y">' + esc(e.message) + '</div>'; });
  }
  function kpTongHop() {
    KT.cham.napXlsx().then(function (X) {
      var aoa = [['STT', 'Mã định danh', 'Họ và tên', 'Số phách', 'Mã đề', 'Trắc nghiệm', 'Đúng/sai', 'Trả lời ngắn', 'Tự luận', 'Tổng', 'Điểm (' + D.cot_csdl + ')', 'Đủ điểm']]
        .concat(KP.ds.map(function (x, i) { return [i + 1, x.ma, x.ho_ten, x.phach, x.ma_de, x.mc, x.ds, x.tln, x.tl, x.tong, x.diem, x.du ? 'Đủ' : 'Chưa đủ']; }));
      var wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa), 'Tong hop');
      taiTep('TONG_HOP_' + tenTep(D.ten) + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', new Blob([X.write(wb, { type: 'array', bookType: 'xlsx' })]));
    }).catch(ui().fail);
  }

  /* ---------- Sự kiện ---------- */
  function bam(ev) {
    var b = ev.target.closest && ev.target.closest('[data-a],[data-tab]'); if (!b) return;
    if (b.hasAttribute('data-tab')) { ev.preventDefault(); D.tab = b.getAttribute('data-tab'); return ve(); }
    var a = b.getAttribute('data-a');
    if (a === 'chon-het') return;
    if (a === 'pc-them') { D.pc.push({ email: '', vai: 'CHAM', cau: [] }); return vePhanCong(); }
    if (a === 'pc-bo') { D.pc.splice(+b.getAttribute('data-i'), 1); return vePhanCong(); }
    if (a === 'pc-luu') {
      var ds = D.pc.filter(function (x) { return x.email; });
      ui().busy(b, true, 'Đang lưu…');
      return KT.api('api_chamAssign', [D.dot_id, ds]).then(function () { KT.toast('Đã lưu phân công.'); D.pc = null; moDot(D.dot_id, 'phan-cong'); })
        .catch(function (e) { ui().busy(b, false); ui().fail(e); });
    }
    if (a === 'han' || a === 'mo-khoa' || a === 'kp-khoa') {
      var p = { dot_id: D.dot_id };
      if (a === 'han') p.han_cham = $('#pc-han').value;
      if (a === 'mo-khoa') p.trang_thai = 'DANG_CHAM';
      if (a === 'kp-khoa') { if (!window.confirm('Khóa đợt chấm? Sau khi khóa không ai sửa được điểm.')) return; p.trang_thai = 'KHOA'; }
      ui().busy(b, true, 'Đang lưu…');
      return KT.api('api_chamUpdateDot', [p]).then(function () { KT.toast('Đã lưu.'); moDot(D.dot_id, D.tab); }).catch(function (e) { ui().busy(b, false); ui().fail(e); });
    }
    if (a === 'xoa-dot') {
      if (!window.confirm('Xóa đợt chấm “' + D.ten + '” cùng toàn bộ bài làm theo phách và điểm đã chấm? Việc này không hoàn tác được.')) return;
      ui().busy(b, true, 'Đang xóa…');
      return KT.api('api_chamDeleteDot', [D.dot_id]).then(function () { KT.toast('Đã xóa đợt chấm.'); location.hash = '#/cham-thi'; }).catch(function (e) { ui().busy(b, false); ui().fail(e); });
    }
    if (a === 'lp-phach') return lpPhach(b);
    if (a === 'lp-gui') return lpGui(b);
    if (a === 'ai') return chamAI(b);
    if (a === 'lay-goi-y') return layGoiY();
    if (a === 'luu-diem') return luuDiem(b);
    if (a === 'dy-ok') return duyet('DUYET', b);
    if (a === 'dy-tra') return duyet('TRA_LAI', b);
    if (a === 'kp-lay') return kpLay(b);
    if (a === 'kp-mo') return kpMo(b);
    if (a === 'kp-tonghop') return kpTongHop();
  }
  function doi(ev) {
    var el = ev.target;
    if (el.id === 'lp-tep') return lpDocTep(el.files);
    if (el.id === 'kp-mau') return kpMau(el.files);
    if (el.id === 'ch-cau') { D.cauCham = el.value; return taiCham(); }
    if (el.id === 'dy-cau') { D.cauDuyet = el.value; return veDuyet(); }
    if (el.getAttribute('data-a') === 'chon-het') { Array.prototype.forEach.call(document.querySelectorAll('[data-dy]'), function (x) { x.checked = el.checked; }); return; }
    var pc = el.getAttribute('data-pc');
    if (pc) {
      var i = +el.closest('[data-i]').getAttribute('data-i'), x = D.pc[i];
      if (pc === 'email') x.email = el.value;
      else if (pc === 'vai') { x.vai = el.value; if (x.vai !== 'CHAM') x.cau = []; vePhanCong(); }
      else if (pc === 'cau') { x.cau = Array.prototype.slice.call(el.closest('tr').querySelectorAll('[data-pc=cau]:checked')).map(function (c) { return c.value; }); }
    }
  }
})();
