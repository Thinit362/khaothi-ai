/* Danh sách ma trận. Ma trận mới lập bằng trợ lý AI (matrix2.js): ba bước, có bản đặc tả để sinh đề. */
(function () {
  'use strict';
  var KT = window.KT, esc = KT.esc, $ = KT.$;
  var LOAI = { GK: 'Giữa kì', CK: 'Cuối kì', KT: 'Kiểm tra khác' };
  var cache = [];

  function ui() { return KT.ui; }
  function fmt(n) { return Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }

  KT.views = KT.views || {};
  KT.views.matrix = function (h) {
    var id = h.replace(/^ma-tran\/?/, '');
    ui().frame('ma-tran', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải…</p></div>');
    KT.api('api_listMatrices', []).then(function (l) {
      cache = l;
      if (!id) return paintList();
      if (id === 'ai' || id === 'moi') return KT.views.matrixAI(null, l);
      var f = l.filter(function (x) { return x.ma_tran_id === id; })[0];
      if (!f) { KT.toast('Không tìm thấy ma trận này.', 'err'); location.hash = '#/ma-tran'; return; }
      if (f.v2) return KT.views.matrixAI(f, l);
      KT.toast('Đây là ma trận kiểu cũ, không có bản đặc tả nên không sinh đề được. Hãy lập lại bằng trợ lý AI.', 'err');
      location.hash = '#/ma-tran';
    }).catch(ui().fail);
  };

  function paintList() {
    var body = cache.length
      ? '<div class="bang-boc"><table><thead><tr><th>Tên ma trận</th><th>Môn</th><th>Khối</th><th>Loại</th><th>Số câu</th><th>Điểm</th><th>Người tạo</th><th></th></tr></thead><tbody>' +
        cache.map(function (m) {
          var cu = !m.v2;
          return '<tr><td>' + (cu ? esc(m.ten) + ' <span class="nhan">Kiểu cũ</span>' : '<a href="#/ma-tran/' + esc(m.ma_tran_id) + '">' + esc(m.ten) + '</a>') +
            (m.dung_chung ? ' <span class="nhan">Dùng chung</span>' : '') + '</td>' +
            '<td>' + esc(m.mon || '') + '</td><td>' + esc(m.khoi) + '</td><td>' + esc(LOAI[m.loai] || m.loai) + '</td><td>' + m.tong_cau + '</td><td>' + fmt(m.tong_diem) + '</td><td>' + esc(m.nguoi_tao) + '</td>' +
            '<td><div class="hanh-dong">' + (cu ? '' : '<a class="btn nho phu" href="#/ma-tran/' + esc(m.ma_tran_id) + '">' + (m.sua_duoc ? 'Mở và sửa' : 'Xem') + '</a>' +
              '<a class="btn nho" href="#/de/moi/' + esc(m.ma_tran_id) + '">Sinh bộ đề</a>') +
            (m.sua_duoc ? '<button class="btn nho do" data-mt="xoa" data-id="' + esc(m.ma_tran_id) + '">Xóa</button>' : '') + '</div></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="rong-trong"><p>Chưa có ma trận nào. Bấm “Lập ma trận mới”: chọn môn và khối, hệ thống gợi ý cấu trúc đề theo hướng dẫn của Bộ, trợ lý AI đề xuất nội dung kiến thức.</p></div>';
    $('#main').innerHTML = '<h1>Lập ma trận</h1>' +
      '<p>Ma trận và bản đặc tả cho biết đề có bao nhiêu câu ở mỗi nội dung, mức độ và dạng câu hỏi. Trợ lý AI viết đề đúng theo từng vị trí của bản đặc tả.</p>' +
      '<p><a class="btn" href="#/ma-tran/ai">Lập ma trận mới</a></p>' +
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
})();
