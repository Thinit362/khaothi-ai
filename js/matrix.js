/* Giai đoạn E2: lập ma trận đề kiểm tra, có kiểm tra cơ cấu điểm và thống kê độ phủ. */
(function () {
  'use strict';
  var KT = window.KT, esc = KT.esc, $ = KT.$;

  var DANG = { TN4: 'Trắc nghiệm A–D', DUNGSAI: 'Đúng/sai 4 ý', TLN: 'Trả lời ngắn', TULUAN: 'Tự luận' };
  var MUC = { BIET: 'Nhận biết', HIEU: 'Thông hiểu', VANDUNG: 'Vận dụng' };
  var LOAI = { GK: 'Giữa kì', CK: 'Cuối kì', KT: 'Kiểm tra khác' };
  var NHOM = { TN4: 'TN', TLN: 'TN', DUNGSAI: 'DS', TULUAN: 'TL' };
  var NHOM_TEN = { TN: 'Trắc nghiệm', DS: 'Đúng/sai', TL: 'Tự luận' };
  var MUC_TIEU = { '10': { TN: 30, DS: 40, TL: 30 }, '11': { TN: 30, DS: 40, TL: 30 }, '12': { TN: 60, DS: 40, TL: 0 } };

  var M = null;        // ma trận đang soạn
  var cache = [];      // danh sách ma trận đã tải

  function ui() { return KT.ui; }
  function fmt(n) { return Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }
  function num(s) { var v = Number(String(s == null ? '' : s).trim().replace(',', '.')); return isFinite(v) ? v : NaN; }
  function options(map, sel) {
    return Object.keys(map).map(function (k) { return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(map[k]) + '</option>'; }).join('');
  }
  function dangFor(khoi) {
    if (khoi !== '12') return DANG;
    return { TN4: DANG.TN4, DUNGSAI: DANG.DUNGSAI };
  }

  /* Cấu trúc gợi ý (thầy cô chỉnh theo kế hoạch của tổ): K10, 11 gồm 3 phần 30/40/30; K12 gồm 2 phần 60/40. */
  function goiY(khoi) {
    var r = function (muc, dang, n, d) { return { chu_de: '', muc_do: muc, dang: dang, so_cau: n, diem_moi_cau: d }; };
    if (khoi === '12') {
      return [r('BIET', 'TN4', 8, 0.25), r('HIEU', 'TN4', 8, 0.25), r('VANDUNG', 'TN4', 8, 0.25),
              r('BIET', 'DUNGSAI', 1, 1), r('HIEU', 'DUNGSAI', 1, 1), r('VANDUNG', 'DUNGSAI', 2, 1)];
    }
    return [r('BIET', 'TN4', 4, 0.25), r('HIEU', 'TN4', 4, 0.25), r('VANDUNG', 'TN4', 4, 0.25),
            r('BIET', 'DUNGSAI', 1, 1), r('HIEU', 'DUNGSAI', 1, 1), r('VANDUNG', 'DUNGSAI', 2, 1),
            r('HIEU', 'TULUAN', 1, 1), r('VANDUNG', 'TULUAN', 1, 2)];
  }

  function moi() {
    return { ma_tran_id: '', ten: '', khoi: '10', loai: 'GK', thoi_gian_phut: 45, ghi_chu: '', dung_chung: false, rows: goiY('10'), dirty: false };
  }

  /* ---------- Điểm vào ---------- */
  KT.views = KT.views || {};
  KT.views.matrix = function (h) {
    var id = h.replace(/^ma-tran\/?/, '');
    ui().frame('ma-tran', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải…</p></div>');
    KT.api('api_listMatrices', []).then(function (l) {
      cache = l;
      if (!id) return paintList();
      if (id === 'ai') return KT.views.matrixAI(null, l);
      if (id === 'moi') { M = moi(); return paintEditor(); }
      var f = l.filter(function (x) { return x.ma_tran_id === id; })[0];
      if (!f) { KT.toast('Không tìm thấy ma trận này.', 'err'); location.hash = '#/ma-tran'; return; }
      if (f.v2) return KT.views.matrixAI(f, l);
      M = JSON.parse(JSON.stringify(f)); M.dirty = false; paintEditor();
    }).catch(ui().fail);
  };

  /* ---------- Danh sách ---------- */
  function paintList() {
    var body = cache.length
      ? '<div class="bang-boc"><table><thead><tr><th>Tên ma trận</th><th>Khối</th><th>Loại</th><th>Số câu</th><th>Điểm</th><th>Người tạo</th><th></th></tr></thead><tbody>' +
        cache.map(function (m) {
          return '<tr><td><a href="#/ma-tran/' + esc(m.ma_tran_id) + '">' + esc(m.ten) + '</a>' + (m.dung_chung ? ' <span class="nhan">Dùng chung</span>' : '') + '</td>' +
            '<td>' + esc(m.khoi) + '</td><td>' + esc(LOAI[m.loai] || m.loai) + '</td><td>' + m.tong_cau + '</td><td>' + fmt(m.tong_diem) + '</td><td>' + esc(m.nguoi_tao) + '</td>' +
            '<td><div class="hanh-dong"><a class="btn nho phu" href="#/ma-tran/' + esc(m.ma_tran_id) + '">' + (m.sua_duoc ? 'Mở và sửa' : 'Xem') + '</a>' +
            (m.sua_duoc ? '<button class="btn nho do" data-mt="xoa" data-id="' + esc(m.ma_tran_id) + '">Xóa</button>' : '') + '</div></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="rong-trong"><p>Chưa có ma trận nào. Bấm “Tạo ma trận mới” để bắt đầu, hệ thống có sẵn cấu trúc gợi ý để thầy cô chỉ cần điền chủ đề.</p></div>';
    $('#main').innerHTML = '<h1>Lập ma trận</h1>' +
      '<p>Ma trận cho biết đề có bao nhiêu câu ở mỗi chủ đề, mức độ và dạng câu hỏi. Các bước sau (soạn câu hỏi, duyệt, xuất cho Moodle) dựa trên ma trận này.</p>' +
      '<p><a class="btn" href="#/ma-tran/ai">Lập ma trận bằng trợ lý AI</a> <a class="btn phu" href="#/ma-tran/moi">Tự nhập từng dòng</a></p>' +
      '<section class="phan"><h2>Ma trận của thầy cô</h2>' + body + '</section>';
    $('#main').onclick = function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-mt=xoa]');
      if (!b) return;
      if (!window.confirm('Xóa ma trận này? Việc này không hoàn tác được.')) return;
      ui().busy(b, true, 'Đang xóa…');
      KT.api('api_deleteMatrix', [b.getAttribute('data-id')]).then(function () { KT.toast('Đã xóa ma trận.'); KT.views.matrix('ma-tran'); })
        .catch(function (e) { ui().busy(b, false); ui().fail(e); });
    };
  }

  /* ---------- Trình soạn ---------- */
  function rowHtml(r, i) {
    var dang = dangFor(M.khoi);
    return '<tr data-i="' + i + '"><td><input type="text" data-f="chu_de" maxlength="120" aria-label="Chủ đề dòng ' + (i + 1) + '" placeholder="Ví dụ: Mạng máy tính" value="' + esc(r.chu_de) + '"></td>' +
      '<td><select data-f="muc_do" aria-label="Mức độ dòng ' + (i + 1) + '">' + options(MUC, r.muc_do) + '</select></td>' +
      '<td><select data-f="dang" aria-label="Dạng câu hỏi dòng ' + (i + 1) + '">' + options(dang, r.dang) + '</select></td>' +
      '<td><input type="text" inputmode="numeric" data-f="so_cau" class="so" aria-label="Số câu dòng ' + (i + 1) + '" value="' + esc(r.so_cau) + '"></td>' +
      '<td><input type="text" inputmode="decimal" data-f="diem_moi_cau" class="so" aria-label="Điểm mỗi câu dòng ' + (i + 1) + '" value="' + esc(String(r.diem_moi_cau).replace('.', ',')) + '"></td>' +
      '<td class="td-diem" data-role="diem"></td>' +
      '<td><button class="btn nho do" type="button" data-mt="bo" aria-label="Xóa dòng ' + (i + 1) + '" ' + (M.rows.length <= 1 ? 'disabled' : '') + '>Xóa</button></td></tr>';
  }

  function paintEditor() {
    var ro = M.ma_tran_id && cache.filter(function (x) { return x.ma_tran_id === M.ma_tran_id; })[0];
    var chiXem = !!(ro && !ro.sua_duoc);
    $('#main').innerHTML =
      '<p><a href="#/ma-tran">← Danh sách ma trận</a></p>' +
      '<h1>' + (M.ma_tran_id ? 'Sửa ma trận' : 'Ma trận mới') + '</h1>' +
      (chiXem ? '<div class="chu-y">Đây là ma trận của thầy cô khác, bạn chỉ xem được. Muốn dùng, hãy tạo ma trận mới.</div>' : '') +
      '<form id="fm" novalidate><fieldset class="phan" ' + (chiXem ? 'disabled' : '') + '><h2>Thông tin chung</h2>' +
        '<div class="hang">' +
        '<div class="truong"><label for="m-ten">Tên ma trận</label><input id="m-ten" type="text" maxlength="120" placeholder="Ví dụ: Tin học 10 – Giữa kì 1" value="' + esc(M.ten) + '"></div>' +
        '<div class="truong"><label for="m-khoi">Khối</label><select id="m-khoi">' + options({ '10': 'Khối 10', '11': 'Khối 11', '12': 'Khối 12' }, M.khoi) + '</select></div>' +
        '<div class="truong"><label for="m-loai">Loại bài kiểm tra</label><select id="m-loai">' + options(LOAI, M.loai) + '</select></div>' +
        '<div class="truong"><label for="m-tg">Thời gian (phút)</label><input id="m-tg" type="text" inputmode="numeric" value="' + esc(M.thoi_gian_phut) + '"></div></div>' +
        '<div class="truong"><label for="m-gc">Ghi chú (không bắt buộc)</label><input id="m-gc" type="text" maxlength="300" value="' + esc(M.ghi_chu) + '"></div>' +
        '<div class="truong"><label><input type="checkbox" id="m-chung" ' + (M.dung_chung ? 'checked' : '') + '> Cho giáo viên khác trong trường xem ma trận này</label></div>' +
      '</fieldset>' +
      '<fieldset class="phan" ' + (chiXem ? 'disabled' : '') + '><h2>Các dòng của ma trận</h2>' +
        '<p class="xam">Mỗi dòng là một nhóm câu hỏi cùng chủ đề, mức độ và dạng. Cấu trúc bên dưới là gợi ý (Khối 10, 11: trắc nghiệm 30%, đúng/sai 40%, tự luận 30%; Khối 12: trắc nghiệm 60%, đúng/sai 40%). Thầy cô điền chủ đề và chỉnh số câu theo kế hoạch của tổ.</p>' +
        '<p><button type="button" class="btn phu nho" data-mt="goiy">Dùng lại cấu trúc gợi ý cho khối này</button></p>' +
        '<div class="bang-boc"><table class="mt"><thead><tr><th>Chủ đề</th><th>Mức độ</th><th>Dạng câu hỏi</th><th>Số câu</th><th>Điểm mỗi câu</th><th>Tổng điểm</th><th></th></tr></thead><tbody id="dong">' +
        M.rows.map(rowHtml).join('') + '</tbody></table></div>' +
        '<p><button type="button" class="btn phu nho" data-mt="them">Thêm một dòng</button></p></fieldset>' +
      '<section class="phan" id="tong" aria-live="polite"></section>' +
      '<div class="hanh-dong">' + (chiXem ? '' : '<button class="btn" type="submit" id="luu">Lưu ma trận</button>') +
        (M.ma_tran_id ? '<button class="btn phu" type="button" data-mt="phu">Xem độ phủ câu hỏi</button>' : '') + '</div>' +
      '<div id="phu" style="margin-top:1.2rem"></div></form>';
    wire(); tinh();
  }

  function wire() {
    var main = $('#main');
    $('#fm').addEventListener('submit', function (ev) { ev.preventDefault(); luu(); });
    main.oninput = main.onchange = function (ev) {
      var t = ev.target, f = t.getAttribute && t.getAttribute('data-f');
      M.dirty = true;
      if (f) {
        var i = Number(t.closest('tr').getAttribute('data-i'));
        var r = M.rows[i];
        if (f === 'chu_de') r.chu_de = t.value; else if (f === 'muc_do') r.muc_do = t.value; else if (f === 'dang') r.dang = t.value;
        else if (f === 'so_cau') r.so_cau = num(t.value); else if (f === 'diem_moi_cau') r.diem_moi_cau = num(t.value);
        t.classList.remove('loi'); tinh(); return;
      }
      if (t.id === 'm-ten') M.ten = t.value;
      else if (t.id === 'm-loai') M.loai = t.value;
      else if (t.id === 'm-tg') M.thoi_gian_phut = num(t.value);
      else if (t.id === 'm-gc') M.ghi_chu = t.value;
      else if (t.id === 'm-chung') M.dung_chung = t.checked;
      else if (t.id === 'm-khoi' && ev.type === 'change') {
        M.khoi = t.value;
        if (M.khoi === '12') {
          var co = M.rows.some(function (r) { return r.dang === 'TLN' || r.dang === 'TULUAN'; });
          if (co) { M.rows = M.rows.filter(function (r) { return r.dang !== 'TLN' && r.dang !== 'TULUAN'; }); KT.toast('Khối 12 chỉ có câu trắc nghiệm và đúng/sai, nên các dòng tự luận đã được bỏ.'); }
          if (!M.rows.length) M.rows = goiY('12');
        }
        veDong(); tinh();
      }
    };
    main.onclick = function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-mt]');
      if (!b) return;
      var a = b.getAttribute('data-mt');
      if (a === 'them') { M.rows.push({ chu_de: '', muc_do: 'BIET', dang: 'TN4', so_cau: 1, diem_moi_cau: 0.25 }); M.dirty = true; veDong(); tinh(); var ins = main.querySelectorAll('[data-f=chu_de]'); ins[ins.length - 1].focus(); }
      else if (a === 'bo') { var i = Number(b.closest('tr').getAttribute('data-i')); if (M.rows.length > 1) { M.rows.splice(i, 1); M.dirty = true; veDong(); tinh(); } }
      else if (a === 'goiy') {
        if (M.dirty && !window.confirm('Thay các dòng hiện tại bằng cấu trúc gợi ý? Các chủ đề đã nhập sẽ mất.')) return;
        M.rows = goiY(M.khoi); veDong(); tinh();
      }
      else if (a === 'phu') phu(b);
    };
  }

  function veDong() { $('#dong').innerHTML = M.rows.map(rowHtml).join(''); }

  /* Tính tổng, so với cơ cấu điểm mục tiêu của khối. Không chặn việc lưu, chỉ nhắc. */
  function tinh() {
    var tc = 0, td = 0, nhom = { TN: 0, DS: 0, TL: 0 };
    $('#dong').querySelectorAll('tr').forEach(function (tr, i) {
      var r = M.rows[i], c = Number(r.so_cau) || 0, d = Number(r.diem_moi_cau) || 0, t = Math.round(c * d * 100) / 100;
      var cell = tr.querySelector('[data-role=diem]'); if (cell) cell.textContent = fmt(t);
      tc += c; td += t; nhom[NHOM[r.dang]] += t;
    });
    td = Math.round(td * 100) / 100;
    var mt = MUC_TIEU[M.khoi], ls = [];
    Object.keys(nhom).forEach(function (g) {
      if (mt[g] === 0 && nhom[g] === 0) return;
      var dich = mt[g] / 10, ok = Math.abs(nhom[g] - dich) < 0.01;
      ls.push('<li>' + esc(NHOM_TEN[g]) + ': <strong>' + fmt(nhom[g]) + ' điểm</strong> (' + fmt(td ? nhom[g] / td * 100 : 0) + '%) ' +
        (ok ? '<span class="nhan la">đúng mục tiêu ' + mt[g] + '%</span>' : '<span class="nhan vang">mục tiêu ' + mt[g] + '% = ' + fmt(dich) + ' điểm</span>') + '</li>');
    });
    var okTong = Math.abs(td - 10) < 0.01;
    $('#tong').innerHTML = '<h2>Kiểm tra nhanh</h2>' +
      '<p>Tổng: <strong>' + tc + ' câu</strong>, <strong>' + fmt(td) + ' điểm</strong> ' +
      (okTong ? '<span class="nhan la">đủ 10 điểm</span>' : '<span class="nhan do">cần đủ 10 điểm</span>') + '</p>' +
      '<ul class="ds">' + ls.join('') + '</ul>' +
      '<p class="goi-y">Nhắc nhở này không chặn việc lưu. Thầy cô vẫn có thể lưu ma trận khi cơ cấu khác gợi ý, nếu tổ đã thống nhất như vậy.</p>';
  }

  function luu() {
    var btn = $('#luu'); if (!btn) return;
    var bad = null;
    $('#dong').querySelectorAll('tr').forEach(function (tr, i) {
      var r = M.rows[i];
      tr.querySelectorAll('[data-f]').forEach(function (el) { el.classList.remove('loi'); });
      var cd = tr.querySelector('[data-f=chu_de]'), sc = tr.querySelector('[data-f=so_cau]'), dm = tr.querySelector('[data-f=diem_moi_cau]');
      if (!String(r.chu_de).trim()) { cd.classList.add('loi'); bad = bad || cd; }
      if (!(r.so_cau >= 1 && r.so_cau <= 60 && Math.floor(r.so_cau) === r.so_cau)) { sc.classList.add('loi'); bad = bad || sc; }
      if (!(r.diem_moi_cau >= 0.05 && r.diem_moi_cau <= 10)) { dm.classList.add('loi'); bad = bad || dm; }
    });
    if (String(M.ten).trim().length < 2) { KT.toast('Bạn chưa đặt tên cho ma trận.', 'err'); $('#m-ten').focus(); return; }
    if (!(M.thoi_gian_phut >= 5 && M.thoi_gian_phut <= 180)) { KT.toast('Thời gian làm bài từ 5 đến 180 phút.', 'err'); $('#m-tg').focus(); return; }
    if (bad) { KT.toast('Có ô chưa điền đúng (viền đỏ): chủ đề không được trống, số câu từ 1 đến 60, điểm mỗi câu từ 0,05 đến 10.', 'err'); bad.focus(); return; }
    ui().busy(btn, true, 'Đang lưu…');
    KT.api('api_saveMatrix', [{
      ma_tran_id: M.ma_tran_id || undefined, ten: M.ten, khoi: M.khoi, loai: M.loai, thoi_gian_phut: M.thoi_gian_phut, ghi_chu: M.ghi_chu, dung_chung: M.dung_chung,
      rows: M.rows.map(function (r) { return { chu_de: String(r.chu_de).trim(), muc_do: r.muc_do, dang: r.dang, so_cau: r.so_cau, diem_moi_cau: r.diem_moi_cau }; })
    }]).then(function (res) {
      ui().busy(btn, false); M.dirty = false;
      var moiTao = !M.ma_tran_id; M.ma_tran_id = res.ma_tran_id;
      KT.toast('Đã lưu ma trận “' + res.ten + '”.');
      if (moiTao) { try { history.replaceState(null, '', '#/ma-tran/' + res.ma_tran_id); } catch (e) { /* bỏ qua */ } paintEditor(); }
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  /* ---------- Độ phủ ---------- */
  function phu(btn) {
    ui().busy(btn, true, 'Đang tính…');
    KT.api('api_matrixCoverage', [M.ma_tran_id]).then(function (c) {
      ui().busy(btn, false);
      var du = 0, tong = 0;
      var ls = c.rows.map(function (r) {
        var ti = r.can ? Math.min(100, Math.round(r.co / r.can * 100)) : 0;
        du += Math.min(r.co, r.can); tong += r.can;
        return '<tr><td>' + esc(r.chu_de) + '</td><td>' + esc(MUC[r.muc_do] || r.muc_do) + '</td><td>' + esc(DANG[r.dang] || r.dang) + '</td><td>' + r.can + '</td>' +
          '<td>' + r.co + '</td><td>' + r.cho_duyet + '</td>' +
          '<td><div class="tien" role="img" aria-label="Đã duyệt ' + ti + '%"><span style="width:' + ti + '%"></span></div> ' + ti + '%</td></tr>';
      }).join('');
      $('#phu').innerHTML = '<section class="phan"><h2>Độ phủ câu hỏi</h2>' +
        '<p>Đã có <strong>' + du + '/' + tong + '</strong> câu đã duyệt cho ma trận này (' + (tong ? Math.round(du / tong * 100) : 0) + '%).</p>' +
        '<div class="bang-boc"><table><thead><tr><th>Chủ đề</th><th>Mức độ</th><th>Dạng</th><th>Cần</th><th>Đã duyệt</th><th>Chờ duyệt</th><th>Tiến độ</th></tr></thead><tbody>' + ls + '</tbody></table></div>' +
        '<p class="goi-y">Khi soạn câu hỏi (bước 2), nhớ ghi đúng khối, chủ đề, mức độ và dạng để câu được tính vào dòng tương ứng.</p></section>';
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
})();
