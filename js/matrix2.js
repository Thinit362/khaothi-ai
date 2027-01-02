/* Lập ma trận và bản đặc tả bằng trợ lý AI. AI đề xuất đơn vị kiến thức và yêu cầu cần đạt;
   số câu, điểm, tỉ lệ do chương trình tính chính xác (solver.js), giáo viên chỉnh và duyệt. */
(function () {
  'use strict';
  var KT = window.KT, S = window.KTSolver, esc = KT.esc, $ = KT.$;
  var MUC = ['BIET', 'HIEU', 'VANDUNG'];
  /* Tên mức theo thang của cấu trúc đang chọn (kỳ thi HSG: Thông hiểu – Vận dụng – Vận dụng cao). */
  function tenMuc(m) { return S.tenMuc(W && W.cfg && W.cfg.thang)[m]; }
  function nganMuc() { return S.nganMuc(W && W.cfg && W.cfg.thang); }
  var LOAI = { GK: 'Giữa kì', CK: 'Cuối kì', KT: 'Kiểm tra khác' };
  var W = null, saved = [];

  function ui() { return KT.ui; }
  function num(s) { var v = Number(String(s == null ? '' : s).trim().replace(',', '.')); return isFinite(v) ? v : NaN; }
  function fmt(n) { return Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }
  function opt(map, sel) { return Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(map[k]) + '</option>'; }).join(''); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Cấu trúc đề có sẵn.
     - Khối 10, 11: CV 7991/BGDĐT-GDTrH (17/12/2024): trắc nghiệm khách quan 7 điểm (nhiều lựa chọn 3; đúng/sai 2; trả lời ngắn 2,
       môn không dùng trả lời ngắn thì chuyển sang đúng/sai) và tự luận 3 điểm.
     - Khối 12: theo dạng thức đề thi tốt nghiệp THPT của từng môn.
     Tổ chuyên môn chỉnh số câu, điểm, tỉ lệ ở "Chỉnh chi tiết cấu trúc đề" nếu kế hoạch của trường khác. */
  function cau(mcN, mcU, dsCau, tlnN, tlnU, tl, tiLeTn, muc, thang) {
    return { thang: thang || '', tong_diem: 10, ti_le_muc: muc || [40, 30, 30], ti_le_tn: tiLeTn, mc: { n: mcN, u: mcU }, ds: { cau: dsCau, y: 4, u: 0.25 }, tln: { n: tlnN, u: tlnU },
      tl: tl || { BIET: { n: 0, d: 0 }, HIEU: { n: 0, d: 0 }, VANDUNG: { n: 0, d: 0 } } };
  }
  var TL3 = { BIET: { n: 0, d: 0 }, HIEU: { n: 1, d: 1 }, VANDUNG: { n: 1, d: 2 } };
  var MAU = {
    cv_tln: { ten: 'Định kì khối 10, 11 (CV 7991): 12 trắc nghiệm, 2 đúng/sai, 4 trả lời ngắn, 2 tự luận', cfg: cau(12, 0.25, 2, 4, 0.5, TL3, 70) },
    cv_ds: { ten: 'Định kì khối 10, 11, môn không có trả lời ngắn (CV 7991): 12 trắc nghiệm, 4 đúng/sai, 2 tự luận', cfg: cau(12, 0.25, 4, 0, 0.5, TL3, 70) },
    tn_toan: { ten: 'Dạng thức tốt nghiệp THPT môn Toán: 12 trắc nghiệm, 4 đúng/sai, 6 trả lời ngắn', cfg: cau(12, 0.25, 4, 6, 0.5, null, 100) },
    tn_khtn: { ten: 'Dạng thức tốt nghiệp THPT môn Vật lí, Hóa học, Sinh học: 18 trắc nghiệm, 4 đúng/sai, 6 trả lời ngắn', cfg: cau(18, 0.25, 4, 6, 0.25, null, 100) },
    tn_khac: { ten: 'Dạng thức tốt nghiệp THPT môn Tin học, Lịch sử, Địa lí, GD KT và PL, Công nghệ: 24 trắc nghiệm, 4 đúng/sai', cfg: cau(24, 0.25, 4, 0, 0.5, null, 100) },
    tn_anh: { ten: 'Ngoại ngữ: 40 câu trắc nghiệm', cfg: cau(40, 0.25, 0, 0, 0.5, null, 100) },
    hsg_toan: { ten: 'HSG Toán bằng tiếng Anh (Sở GD&ĐT Hải Phòng): 12 trắc nghiệm 0,25 đ + 10 trả lời ngắn 0,7 đ; Thông hiểu – Vận dụng – Vận dụng cao 33,5 – 40,5 – 26% (90 phút)',
      cfg: cau(12, 0.25, 0, 10, 0.7, null, 100, [33.5, 40.5, 26], 'hsg'), hsg: true },
    hsg_ly_hoa: { ten: 'HSG Vật lí, Hóa học bằng tiếng Anh (Sở GD&ĐT Hải Phòng): 40 trắc nghiệm; Thông hiểu 37,5%, Vận dụng 62,5% (90 phút)',
      cfg: cau(40, 0.25, 0, 0, 0.5, null, 100, [37.5, 62.5, 0], 'hsg'), hsg: true },
    hsg_sinh: { ten: 'HSG Sinh học bằng tiếng Anh (Sở GD&ĐT Hải Phòng): 40 trắc nghiệm; Thông hiểu 50%, Vận dụng 50% (90 phút)',
      cfg: cau(40, 0.25, 0, 0, 0.5, null, 100, [50, 50, 0], 'hsg'), hsg: true },
    hsg_truong: { ten: 'Khảo sát HSG cấp trường: 40 trắc nghiệm; Thông hiểu – Vận dụng – Vận dụng cao 20 – 40 – 40% (90 phút)',
      cfg: cau(40, 0.25, 0, 0, 0.5, null, 100, [20, 40, 40], 'hsg'), hsg: true },
    hsg_en: { ten: 'HSG bằng tiếng Anh, bản cũ 3.4 (40 trắc nghiệm, Hiểu 37,5%, Vận dụng 62,5%)',
      cfg: cau(40, 0.25, 0, 0, 0.5, null, 100, [0, 37.5, 62.5]), hsg: true }
  };
  var TEN_MAU = {}; Object.keys(MAU).forEach(function (k) { TEN_MAU[k] = MAU[k].ten; });
  var MON_GOI_Y = ['Toán', 'Vật lí', 'Hóa học', 'Sinh học', 'Tin học', 'Lịch sử', 'Địa lí', 'Giáo dục kinh tế và pháp luật', 'Công nghệ', 'Tiếng Anh'];
  function boDau(x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\bly\b/g, 'li').trim(); }
  /* Cấu trúc gợi ý theo môn và khối. */
  function goiYMau(mon, khoi) {
    var m = boDau(mon);
    if (/tieng anh|ngoai ngu|english/.test(m)) return 'tn_anh';
    var coTln = /^toan|vat li|hoa hoc|sinh hoc/.test(m);
    if (khoi === '12') return /^toan/.test(m) ? 'tn_toan' : (coTln ? 'tn_khtn' : 'tn_khac');
    return coTln ? 'cv_tln' : 'cv_ds';
  }
  /* Đang dùng cấu trúc HSG của Sở mà đổi môn: chuyển sang cấu trúc HSG đúng môn. */
  function goiYHsg(mon) {
    var m = boDau(mon);
    if (/^toan|math/.test(m)) return 'hsg_toan';
    if (/sinh|biolog/.test(m)) return 'hsg_sinh';
    return 'hsg_ly_hoa';
  }
  /* Nhận ra cấu trúc có sẵn từ cấu hình đã lưu; không khớp thì là cấu trúc tự chỉnh. */
  function mauCho(khoi, cfg) {
    if (!cfg) return goiYMau('', khoi);
    var sig = function (c) { return [c.mc.n, c.mc.u, c.ds.cau, c.tln.n, c.tln.u, c.tl.BIET.d + c.tl.HIEU.d + c.tl.VANDUNG.d, c.ti_le_muc.join('/'), c.thang || ''].join('|'); };
    var s = sig(cfg), k = Object.keys(MAU).filter(function (x) { return sig(MAU[x].cfg) === s; })[0];
    return k || 'tu_chinh';
  }

  function moi() {
    var k = goiYMau('Tin học', '10');
    return { ma_tran_id: '', ten: '', khoi: '10', loai: 'GK', thoi_gian_phut: 45, ghi_chu: '', dung_chung: false,
      meta: { mon: 'Tin học', bo_sach: '', pham_vi: '', ngon_ngu: 'vi' }, mau: k, cfg: clone(MAU[k].cfg), don_vi: [], grid: null, buoc: 1, dirty: false };
  }
  function tuMaTran(m) {
    var v = m.v2, g = { rows: clone(v.rows), cau_ds: clone(v.cau_ds) };
    g.rows.forEach(function (r, i) { r.chu_de = v.don_vi[i].chu_de; r.noi_dung = v.don_vi[i].noi_dung; });
    return { ma_tran_id: m.ma_tran_id, ten: m.ten, khoi: m.khoi, loai: m.loai, thoi_gian_phut: m.thoi_gian_phut, ghi_chu: m.ghi_chu || '', dung_chung: !!m.dung_chung,
      meta: clone(v.meta || { mon: 'Tin học', bo_sach: '', pham_vi: '' }), mau: mauCho(m.khoi, v.cfg), cfg: clone(v.cfg), don_vi: clone(v.don_vi), grid: g, buoc: 3, dirty: false, sua_duoc: m.sua_duoc !== false };
  }

  KT.views = KT.views || {};
  KT.views.matrixAI = function (m, list) {
    saved = list || [];
    W = m ? tuMaTran(m) : moi();
    ve();
  };

  /* ---------- Giao diện ---------- */
  function ve() {
    var chiXem = W.sua_duoc === false;
    $('#main').innerHTML =
      '<p><a href="#/ma-tran">← Danh sách ma trận</a></p>' +
      '<h1>' + (W.ma_tran_id ? 'Ma trận và bản đặc tả' : 'Lập ma trận bằng trợ lý AI') + '</h1>' +
      '<p class="xam">Làm lần lượt ba bước. Trợ lý AI chỉ gợi ý nội dung kiến thức. Số câu, điểm và tỉ lệ phần trăm do chương trình tính nên luôn khớp tổng điểm. Thầy cô xem lại và chỉnh trước khi lưu.</p>' +
      (chiXem ? '<div class="chu-y">Đây là ma trận của thầy cô khác, bạn chỉ xem được.</div>' : '') +
      '<fieldset id="ai-form" ' + (chiXem ? 'disabled' : '') + ' style="border:0;padding:0;margin:0">' +
      '<section class="phan" id="b1"></section><section class="phan" id="b2"></section><section class="phan" id="b3"></section></fieldset>';
    v1(); v2(); v3();
    $('#main').oninput = $('#main').onchange = vao;
    $('#main').onclick = bam;
  }

  function v1() {
    var c = W.cfg, tl = c.tl, d = W.meta;
    $('#b1').innerHTML = '<h2>Bước 1. Thông tin đề và phạm vi kiến thức</h2>' +
      '<div class="hang">' +
      '<div class="truong"><label for="a-ten">Tên ma trận</label><input id="a-ten" type="text" maxlength="120" placeholder="Ví dụ: Tin học 10 – Giữa kì 1" value="' + esc(W.ten) + '"></div>' +
      '<div class="truong"><label for="a-khoi">Khối</label><select id="a-khoi">' + opt({ '10': 'Khối 10', '11': 'Khối 11', '12': 'Khối 12' }, W.khoi) + '</select></div>' +
      '<div class="truong"><label for="a-loai">Loại bài kiểm tra</label><select id="a-loai">' + opt(LOAI, W.loai) + '</select></div>' +
      '<div class="truong"><label for="a-tg">Thời gian (phút)</label><input id="a-tg" type="text" inputmode="numeric" value="' + esc(W.thoi_gian_phut) + '"></div></div>' +
      '<div class="hang"><div class="truong"><label for="a-mon">Môn</label><input id="a-mon" type="text" maxlength="40" list="ds-mon" value="' + esc(d.mon) + '"><datalist id="ds-mon">' + MON_GOI_Y.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist></div>' +
      '<div class="truong"><label for="a-bo">Bộ sách (không bắt buộc)</label><input id="a-bo" type="text" maxlength="60" placeholder="Ví dụ: Kết nối tri thức" value="' + esc(d.bo_sach) + '"></div>' +
      '<div class="truong"><label for="a-nn">Ngôn ngữ của đề</label><select id="a-nn">' + opt({ vi: 'Tiếng Việt', en: 'Tiếng Anh' }, d.ngon_ngu === 'en' ? 'en' : 'vi') + '</select></div></div>' +
      '<div class="truong"><label for="a-pv">Phạm vi kiến thức cần kiểm tra</label><textarea id="a-pv" rows="3" maxlength="3000" placeholder="Ví dụ: Chủ đề F, bài 1 đến bài 9 (Giới thiệu các hệ cơ sở dữ liệu)">' + esc(d.pham_vi) + '</textarea></div>' +
      '<div class="truong"><label for="a-mau">Cấu trúc đề</label><select id="a-mau">' + opt(W.mau === 'tu_chinh' ? Object.assign({ tu_chinh: 'Cấu trúc tự chỉnh (đang dùng)' }, TEN_MAU) : TEN_MAU, W.mau) + '</select><p class="goi-y">Hệ thống tự gợi ý cấu trúc theo môn và khối. Khối 10, 11 theo CV 7991 của Bộ GD&amp;ĐT; khối 12 theo dạng thức đề tốt nghiệp THPT của môn. Tổ có kế hoạch khác thì chỉnh ở mục dưới.</p></div>' +
      '<details><summary>Chỉnh chi tiết cấu trúc đề</summary><div style="margin-top:.8rem">' +
      '<div class="hang">' +
      '<div class="truong"><label for="a-thang">Thang mức độ</label><select id="a-thang">' + opt({ '': 'Nhận biết – Thông hiểu – Vận dụng', hsg: 'Thông hiểu – Vận dụng – Vận dụng cao (thi học sinh giỏi)' }, c.thang || '') + '</select></div>' +
      n('tong_diem', 'Tổng điểm', c.tong_diem) + n('ti_le_muc0', tenMuc('BIET') + ' (%)', c.ti_le_muc[0]) + n('ti_le_muc1', tenMuc('HIEU') + ' (%)', c.ti_le_muc[1]) + n('ti_le_muc2', tenMuc('VANDUNG') + ' (%)', c.ti_le_muc[2]) + '</div>' +
      '<div class="hang">' + n('mc_n', 'Số câu trắc nghiệm', c.mc.n) + n('mc_u', 'Điểm mỗi câu trắc nghiệm', c.mc.u) +
      n('ds_cau', 'Số câu đúng/sai', c.ds.cau) + n('ds_y', 'Số ý mỗi câu đúng/sai', c.ds.y) + n('ds_u', 'Điểm mỗi ý đúng/sai', c.ds.u) + '</div>' +
      ('<div class="hang">' + n('tln_n', 'Số câu trả lời ngắn', c.tln.n) + n('tln_u', 'Điểm mỗi câu trả lời ngắn', c.tln.u) + '</div>' +
        '<div class="hang">' + MUC.map(function (m, i) { return n('tl_n' + i, 'Số câu tự luận, ' + tenMuc(m).toLowerCase(), tl[m].n) + n('tl_d' + i, 'Điểm tự luận, ' + tenMuc(m).toLowerCase(), tl[m].d); }).join('') + '</div>') +
      '</div></details><div id="a-kt" aria-live="polite" style="margin-top:.8rem"></div>';
    ktCauTruc();
  }
  function n(id, nhan, v) { return '<div class="truong"><label for="c-' + id + '">' + esc(nhan) + '</label><input id="c-' + id + '" data-c="' + id + '" type="text" inputmode="decimal" value="' + esc(String(v).replace('.', ',')) + '"></div>'; }

  function docCfg() {
    var g = function (id) { var el = document.getElementById('c-' + id); return el ? num(el.value) : NaN; };
    var c = W.cfg;
    var set = function (o, k, id) { var v = g(id); if (!isNaN(v)) o[k] = v; };
    set(c, 'tong_diem', 'tong_diem'); [0, 1, 2].forEach(function (i) { var v = g('ti_le_muc' + i); if (!isNaN(v)) c.ti_le_muc[i] = v; });
    set(c.mc, 'n', 'mc_n'); set(c.mc, 'u', 'mc_u'); set(c.ds, 'cau', 'ds_cau'); set(c.ds, 'y', 'ds_y'); set(c.ds, 'u', 'ds_u');
    { set(c.tln, 'n', 'tln_n'); set(c.tln, 'u', 'tln_u'); MUC.forEach(function (m, i) { set(c.tl[m], 'n', 'tl_n' + i); set(c.tl[m], 'd', 'tl_d' + i); }); }
  }
  function ktCauTruc() {
    var c = W.cfg, el = $('#a-kt'); if (!el) return;
    var tn = c.mc.n * c.mc.u + c.ds.cau * c.ds.y * c.ds.u + c.tln.n * c.tln.u;
    var tl = MUC.reduce(function (a, m) { return a + c.tl[m].d; }, 0);
    var tong = Math.round((tn + tl) * 100) / 100, sum = c.ti_le_muc[0] + c.ti_le_muc[1] + c.ti_le_muc[2];
    var loi = [];
    if (Math.abs(tong - c.tong_diem) > 1e-9) loi.push('Điểm các phần cộng lại là ' + fmt(tong) + ', cần bằng tổng điểm ' + fmt(c.tong_diem) + '. Hãy chỉnh số câu hoặc điểm mỗi câu.');
    if (Math.abs(sum - 100) > 1e-9) loi.push('Ba tỉ lệ mức độ cộng lại là ' + fmt(sum) + '%, cần bằng 100%.');
    el.innerHTML = loi.length ? '<div class="chu-y">' + loi.map(esc).join('<br>') + '</div>'
      : '<span class="nhan la">Cấu trúc hợp lệ</span> Trắc nghiệm và đúng/sai ' + fmt(c.mc.n * c.mc.u + c.ds.cau * c.ds.y * c.ds.u) + ' điểm, tự luận ' + fmt(tl + c.tln.n * c.tln.u) + ' điểm, tổng ' + fmt(tong) + ' điểm.';
    return loi.length === 0;
  }

  function v2() {
    var b = $('#b2'), dv = W.don_vi;
    b.innerHTML = '<h2>Bước 2. Đơn vị kiến thức và yêu cầu cần đạt</h2>' +
      '<p class="xam">Bấm nút để trợ lý AI đề xuất, hoặc tự thêm từng dòng. Trọng số từ 1 đến 5 cho biết đơn vị đó nhiều câu hay ít câu. Yêu cầu cần đạt do AI gợi ý, thầy cô đối chiếu với chương trình môn học trước khi dùng.</p>' +
      '<p><button type="button" class="btn" data-a="goiy" id="bt-goiy">Nhờ trợ lý AI đề xuất đơn vị kiến thức</button> <button type="button" class="btn phu" data-a="them">Thêm một dòng</button></p>' +
      (dv.length ? dv.map(function (d, i) {
        return '<div class="phan" style="background:#fafbfe" data-i="' + i + '"><div class="hang">' +
          '<div class="truong"><label>Chủ đề/Chương</label><input type="text" data-d="chu_de" maxlength="120" value="' + esc(d.chu_de) + '"></div>' +
          '<div class="truong"><label>Nội dung/Đơn vị kiến thức</label><input type="text" data-d="noi_dung" maxlength="200" value="' + esc(d.noi_dung) + '"></div>' +
          '<div class="truong"><label>Trọng số (1 đến 5)</label><input type="text" inputmode="numeric" data-d="trong_so" value="' + esc(d.trong_so) + '"></div></div>' +
          MUC.map(function (m) { return '<div class="truong"><label>Yêu cầu cần đạt, ' + tenMuc(m).toLowerCase() + '</label><input type="text" data-y="' + m + '" maxlength="500" value="' + esc((d.yccd || {})[m] || '') + '"></div>'; }).join('') +
          '<button type="button" class="btn do nho" data-a="xoa" data-i="' + i + '">Xóa dòng này</button></div>';
      }).join('') : '<p class="xam">Chưa có đơn vị kiến thức nào.</p>') +
      (dv.length ? '<p><button type="button" class="btn" data-a="tinh" id="bt-tinh">Tính ma trận từ các đơn vị này</button></p>' : '');
  }

  function v3() {
    var b = $('#b3');
    if (!W.grid) { b.innerHTML = '<h2>Bước 3. Ma trận và bản đặc tả</h2><p class="xam">Hoàn thành bước 2 rồi bấm “Tính ma trận”. Bảng ma trận 20 cột và bảng đặc tả 16 cột sẽ hiện ở đây.</p>'; return; }
    var c = W.cfg, g = W.grid, t = S.tong(g, c), b20 = S.bang20(g, c), b16 = S.bang16(g, W.don_vi, c.thang), loi = S.kiem(g, c), NG = nganMuc();
    var baCot = '<th>' + NG[0] + '</th><th>' + NG[1] + '</th><th>' + NG[2] + '</th>';
    var dsNhom = ['MC', 'DS', 'TLN', 'TL'];
    var head1 = '<tr><th rowspan="2">STT</th><th rowspan="2">Chủ đề/Chương</th><th rowspan="2">Nội dung/ĐVKT</th><th colspan="3">MC</th><th colspan="3">ĐS</th><th colspan="3">TLN</th><th colspan="3">TL</th><th colspan="3">Tổng</th><th rowspan="2">Tỉ lệ %</th><th rowspan="2">Điểm</th></tr>' +
      '<tr>' + [0, 1, 2, 3, 4].map(function () { return baCot; }).join('') + '</tr>';
    var body = g.rows.map(function (r, i) {
      return '<tr><td>' + (i + 1) + '</td><td>' + esc(r.chu_de) + '</td><td>' + esc(r.noi_dung) + '</td>' +
        dsNhom.map(function (d) { return [0, 1, 2].map(function (l) { return d === 'DS' ? '<td class="so">' + r.o[d][l] + '</td>' : '<td><input class="so" type="text" inputmode="numeric" data-g="' + i + '|' + d + '|' + l + '" value="' + r.o[d][l] + '"></td>'; }).join(''); }).join('') +
        r.tongMuc.map(function (x) { return '<td class="so">' + x + '</td>'; }).join('') + '<td class="so">' + fmt(r.tiLe) + '</td><td class="so">' + fmt(r.diem) + '</td></tr>';
    }).join('');
    var cuoi = b20.dong[b20.dong.length - 1];
    var foot = '<tr class="tong"><td></td><td><b>Tổng cộng</b></td><td></td>' + cuoi.slice(3).map(function (x) { return '<td class="so"><b>' + fmt(x) + '</b></td>'; }).join('') + '</tr>';
    b.innerHTML = '<h2>Bước 3. Ma trận và bản đặc tả</h2>' +
      '<div id="a-loi" aria-live="polite">' + (loi.length ? '<div class="chu-y"><b>Cần chỉnh trước khi lưu:</b><br>' + loi.map(esc).join('<br>') + '</div>' : '<p><span class="nhan la">Khớp cấu trúc</span> Tổng ' + fmt(t.diem) + ' điểm, ' + MUC.map(function (m, l) { return tenMuc(m).toLowerCase() + ' ' + fmt(t.mucD[l]); }).join(', ') + ' điểm.</p>') + '</div>' +
      '<p class="xam">Thầy cô sửa trực tiếp số câu ở các cột MC, TLN và TL nếu cần. Cột ĐS (đúng/sai, tính theo ý) thay đổi ở bước 1 rồi tính lại.</p>' +
      '<h3>Ma trận đề kiểm tra</h3><div class="bang-boc"><table class="mt ma-tran20"><thead>' + head1 + '</thead><tbody>' + body + foot + '</tbody></table></div>' +
      '<h3 style="margin-top:1.4rem">Bản đặc tả đề kiểm tra</h3><div class="bang-boc"><table class="mt dac-ta16"><thead><tr>' +
      ['TT', 'Chủ đề/Chương', 'Nội dung/ĐVKT', 'Yêu cầu cần đạt'].map(function (x) { return '<th rowspan="2">' + x + '</th>'; }).join('') +
      '<th colspan="3">MC</th><th colspan="3">ĐS</th><th colspan="3">TLN</th><th colspan="3">TL</th></tr><tr>' + [0, 1, 2, 3].map(function () { return baCot; }).join('') + '</tr></thead><tbody>' +
      b16.dong.map(function (r) { return '<tr>' + r.map(function (x, k) { return '<td' + (k >= 4 ? ' class="so"' : '') + '>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="hanh-dong" style="margin-top:1rem">' + (W.sua_duoc === false ? '' : '<button type="button" class="btn" data-a="luu" id="bt-luu">Lưu ma trận</button>') +
      (W.ma_tran_id && !W.dirty && !loi.length ? '<a class="btn" href="#/de/moi/' + esc(W.ma_tran_id) + '">Sinh đề từ ma trận này</a>' : '') +
      '<button type="button" class="btn phu" data-a="copy">Sao chép bảng (Markdown)</button><button type="button" class="btn phu" data-a="word">Tải về cho Word</button><button type="button" class="btn phu" data-a="csv">Tải về CSV</button></div>';
  }

  /* ---------- Sự kiện ---------- */
  function vao(ev) {
    var el = ev.target; W.dirty = true;
    if (el.id === 'a-ten') W.ten = el.value;
    else if (el.id === 'a-tg') W.thoi_gian_phut = num(el.value);
    else if (el.id === 'a-loai') W.loai = el.value;
    else if (el.id === 'a-mon') { W.meta.mon = el.value; if (ev.type === 'change' && /^hsg_(toan|ly_hoa|sinh)$/.test(W.mau)) { W.mau = goiYHsg(W.meta.mon); W.cfg = clone(MAU[W.mau].cfg); W.grid = null; v1(); v3(); }
    else if (ev.type === 'change' && !(MAU[W.mau] && MAU[W.mau].hsg)) { W.mau = goiYMau(W.meta.mon, W.khoi); W.cfg = clone(MAU[W.mau].cfg); W.grid = null; v1(); v3(); } }
    else if (el.id === 'a-bo') W.meta.bo_sach = el.value;
    else if (el.id === 'a-nn') W.meta.ngon_ngu = el.value;
    else if (el.id === 'a-pv') W.meta.pham_vi = el.value;
    else if (el.id === 'a-khoi') { W.khoi = el.value; if (!(MAU[W.mau] && MAU[W.mau].hsg)) { W.mau = goiYMau(W.meta.mon, W.khoi); W.cfg = clone(MAU[W.mau].cfg); } W.grid = null; v1(); v3(); }
    else if (el.id === 'a-mau') {
      if (!MAU[el.value]) return;
      W.mau = el.value; W.cfg = clone(MAU[W.mau].cfg);
      if (MAU[W.mau].hsg) { W.meta.ngon_ngu = 'en'; W.thoi_gian_phut = 90; W.loai = 'KT'; if (W.khoi === '12') W.khoi = '11'; }
      W.grid = null; v1(); v3();
    }
    else if (el.id === 'a-thang') { W.cfg.thang = el.value; W.mau = mauCho(W.khoi, W.cfg); W.grid = null; v1(); v2(); v3(); }
    else if (el.hasAttribute('data-c')) { docCfg(); ktCauTruc(); if (ev.type === 'change') { W.grid = null; v3(); } }
    else if (el.hasAttribute('data-d')) { var i = +el.closest('[data-i]').getAttribute('data-i'), f = el.getAttribute('data-d'); W.don_vi[i][f] = f === 'trong_so' ? Math.min(5, Math.max(1, Math.round(num(el.value)) || 1)) : el.value; W.grid = null; if (ev.type === 'change') v3(); }
    else if (el.hasAttribute('data-y')) { var j = +el.closest('[data-i]').getAttribute('data-i'); W.don_vi[j].yccd = W.don_vi[j].yccd || {}; W.don_vi[j].yccd[el.getAttribute('data-y')] = el.value; if (W.grid) capNhatDacTa(); }
    else if (el.hasAttribute('data-g') && ev.type === 'change') {
      var p = el.getAttribute('data-g').split('|'), v = num(el.value);
      if (!(v >= 0 && v <= 60 && Math.floor(v) === v)) { el.classList.add('loi'); KT.toast('Số câu là số nguyên từ 0 đến 60.', 'err'); return; }
      W.grid.rows[+p[0]].o[p[1]][+p[2]] = v; v3();
    }
  }
  function capNhatDacTa() { /* yêu cầu cần đạt đổi: dựng lại bảng khi bấm Lưu hoặc tính lại, tránh giật khi gõ */ }

  function bam(ev) {
    var b = ev.target.closest && ev.target.closest('[data-a]'); if (!b) return;
    var a = b.getAttribute('data-a');
    if (a === 'them') { W.don_vi.push({ chu_de: (W.don_vi[W.don_vi.length - 1] || {}).chu_de || '', noi_dung: '', trong_so: 1, yccd: { BIET: '', HIEU: '', VANDUNG: '' } }); W.grid = null; v2(); v3(); }
    else if (a === 'xoa') { W.don_vi.splice(+b.getAttribute('data-i'), 1); W.grid = null; v2(); v3(); }
    else if (a === 'goiy') goiY(b);
    else if (a === 'tinh') tinh();
    else if (a === 'luu') luu(b);
    else if (a === 'copy') sao();
    else if (a === 'word') tai('word');
    else if (a === 'csv') tai('csv');
  }

  function goiY(btn) {
    W.meta.pham_vi = ($('#a-pv').value || '').trim();
    if (W.meta.pham_vi.length < 3) { KT.toast('Hãy nhập phạm vi kiến thức ở bước 1 trước.', 'err'); $('#a-pv').focus(); return; }
    if (W.don_vi.length && !window.confirm('Danh sách hiện có sẽ được thay bằng gợi ý mới. Tiếp tục?')) return;
    ui().busy(btn, true, 'Trợ lý đang soạn…');
    KT.api('api_aiScope', [{ thang: W.cfg.thang || '', khoi: W.khoi, mon: W.meta.mon, bo_sach: W.meta.bo_sach, pham_vi: W.meta.pham_vi, so_don_vi: Math.max(3, Math.min(12, Math.round(W.cfg.mc.n / 2) + 2)) }]).then(function (r) {
      ui().busy(btn, false); W.don_vi = r.don_vi; W.grid = null; v2(); v3();
      KT.toast('Đã có ' + r.don_vi.length + ' đơn vị kiến thức. Thầy cô xem lại rồi bấm “Tính ma trận”.');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  function tinh() {
    docCfg();
    if (!ktCauTruc()) { KT.toast('Cấu trúc đề ở bước 1 chưa hợp lệ.', 'err'); $('#b1').scrollIntoView(); return; }
    var bad = W.don_vi.some(function (d) { return !String(d.chu_de).trim() || !String(d.noi_dung).trim(); });
    if (bad) { KT.toast('Có đơn vị kiến thức chưa nhập chủ đề hoặc nội dung.', 'err'); return; }
    var r = S.chia({ tong_diem: W.cfg.tong_diem, ti_le_muc: W.cfg.ti_le_muc, ti_le_tn: W.cfg.ti_le_tn, mc: W.cfg.mc, ds: W.cfg.ds, tln: W.cfg.tln, tl: W.cfg.tl, don_vi: W.don_vi });
    if (!r.ok) { KT.toast(r.error, 'err'); $('#a-kt').innerHTML = '<div class="chu-y">' + esc(r.error) + '</div>'; $('#b1').scrollIntoView(); return; }
    W.grid = { rows: r.rows, cau_ds: r.cau_ds }; W.dirty = true; v3(); $('#b3').scrollIntoView({ behavior: 'smooth' });
  }

  function luu(btn) {
    if (String(W.ten).trim().length < 2) { KT.toast('Bạn chưa đặt tên cho ma trận.', 'err'); $('#a-ten').focus(); return; }
    if (!(W.thoi_gian_phut >= 5 && W.thoi_gian_phut <= 180)) { KT.toast('Thời gian làm bài từ 5 đến 180 phút.', 'err'); $('#a-tg').focus(); return; }
    var loi = S.kiem(W.grid, W.cfg); if (loi.length) { KT.toast('Ma trận chưa khớp cấu trúc, xem mục “Cần chỉnh trước khi lưu”.', 'err'); return; }
    ui().busy(btn, true, 'Đang lưu…');
    KT.api('api_saveMatrix', [{
      ma_tran_id: W.ma_tran_id || undefined, ten: W.ten, khoi: W.khoi, loai: W.loai, thoi_gian_phut: W.thoi_gian_phut, ghi_chu: W.ghi_chu, dung_chung: W.dung_chung,
      v2: { cfg: W.cfg, don_vi: W.don_vi, meta: W.meta, rows: W.grid.rows.map(function (r) { return { o: r.o }; }), cau_ds: W.grid.cau_ds }
    }]).then(function (res) {
      ui().busy(btn, false); W.dirty = false; var moiTao = !W.ma_tran_id; W.ma_tran_id = res.ma_tran_id;
      KT.toast('Đã lưu ma trận “' + res.ten + '”. Bấm “Sinh đề từ ma trận này” để làm đề.');
      v3();
      if (moiTao) { try { history.replaceState(null, '', '#/ma-tran/' + res.ma_tran_id); } catch (e) { /* bỏ qua */ } }
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  /* ---------- Xuất bảng ---------- */
  function bangXuat() { return { b20: S.bang20(W.grid, W.cfg), b16: S.bang16(W.grid, W.don_vi, W.cfg.thang) }; }
  function md(b) { var l = function (r) { return '| ' + r.map(function (x) { return String(x).replace(/\|/g, '/').replace(/\n/g, ' '); }).join(' | ') + ' |'; };
    return [l(b.cot), l(b.cot.map(function () { return '---'; }))].concat(b.dong.map(l)).join('\n'); }
  function sao() {
    var x = bangXuat(), t = '## Ma trận đề kiểm tra\n\n' + md(x.b20) + '\n\n## Bản đặc tả đề kiểm tra\n\n' + md(x.b16);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { KT.toast('Đã sao chép. Dán vào Word hoặc tài liệu khác.'); }, function () { KT.toast('Trình duyệt không cho sao chép tự động. Hãy dùng nút tải về.', 'err'); });
    else KT.toast('Trình duyệt không cho sao chép tự động. Hãy dùng nút tải về.', 'err');
  }
  function html(b, tieu) {
    return '<h3>' + esc(tieu) + '</h3><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse"><tr>' + b.cot.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr>' +
      b.dong.map(function (r) { return '<tr>' + r.map(function (x) { return '<td>' + esc(x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
  }
  function csv(b) { var q = function (x) { return '"' + String(x).replace(/"/g, '""') + '"'; }; return [b.cot].concat(b.dong).map(function (r) { return r.map(q).join(','); }).join('\r\n'); }
  function file(ten, mime, nd) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + nd], { type: mime + ';charset=utf-8' })); a.download = ten; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function tai(kieu) {
    var x = bangXuat(), ten = (String(W.ten).trim() || 'ma-tran').replace(/[^\wÀ-ỹ\- ]+/g, '').replace(/\s+/g, '_');
    if (kieu === 'word') file(ten + '.doc', 'application/msword', '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>@page{size:A3 landscape}body{font-family:"Times New Roman";font-size:11pt}</style></head><body><h2>' + esc(W.ten) + '</h2>' + html(x.b20, 'Ma trận đề kiểm tra') + html(x.b16, 'Bản đặc tả đề kiểm tra') + '</body></html>');
    else file(ten + '_ma-tran.csv', 'text/csv', csv(x.b20) + '\r\n\r\n' + csv(x.b16));
  }
})();
