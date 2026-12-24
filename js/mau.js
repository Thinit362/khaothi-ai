/* Đề mẫu cho trợ lý AI: mỗi môn (và mỗi ngôn ngữ đề) một đề mẫu để Gemini viết đúng văn phong, độ khó của tổ.
   Khi sinh đề, hệ thống tự dùng đề mẫu có tên môn và ngôn ngữ trùng với ma trận. */
(function () {
  'use strict';
  var KT = window.KT, esc = KT.esc, $ = KT.$;
  var TIEN_TO = 'Đề mẫu · ';
  var DS = [], CO_SAN = [], SUA = null;

  var KHUNG =
    'QUY CÁCH CỦA TỔ (viết bằng tiếng Việt hoặc tiếng Anh):\n' +
    '- Câu dẫn: ...\n- Phương án: ...\n- Số liệu, đơn vị, công thức: ...\n\n' +
    'CÁC CÂU MẪU (6 đến 10 câu của một đề thật, ghi mức độ và đáp án; không cần câu có hình vẽ):\n' +
    'Câu 1 (Thông hiểu): ...\nA. ...\nB. ...\nC. ...\nD. ...\nĐáp án: ...\n\n' +
    'Câu 2 (Vận dụng): ...\nA. ...\nB. ...\nC. ...\nD. ...\nĐáp án: ... Lời giải ngắn: ...\n';

  function tachTen(ten) {
    var t = String(ten || '').replace(/^\s*Đề mẫu\s*·\s*/, '');
    var en = /\(\s*tiếng anh\s*\)|tieng anh|english/i.test(t);
    return { mon: t.replace(/\s*\(\s*tiếng anh\s*\)\s*/i, '').trim(), ngon_ngu: en ? 'en' : 'vi' };
  }
  function tenNN(nn) { return nn === 'en' ? 'Tiếng Anh' : 'Tiếng Việt'; }

  KT.views = KT.views || {};
  KT.views.mau = function () {
    KT.ui.frame('de-mau', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải…</p></div>');
    Promise.all([KT.api('api_listPrompts', []), KT.api('api_mauCoSan', [])]).then(function (r) {
      DS = r[0].filter(function (p) { return p.loai === 'MAU'; });
      CO_SAN = r[1]; SUA = null; ve();
    }).catch(KT.ui.fail);
  };

  function ve() {
    var dong = DS.map(function (p) {
      var t = tachTen(p.ten);
      return '<tr><td>' + esc(t.mon) + '</td><td>' + tenNN(t.ngon_ngu) + '</td><td>' + esc(p.nguoi_tao) + '</td><td>' + String(p.noi_dung).length + ' ký tự</td>' +
        '<td class="hanh-dong">' + (p.sua_duoc ? '<button class="btn nho phu" data-m="sua" data-id="' + esc(p.prompt_id) + '">Sửa</button> <button class="btn nho do" data-m="xoa" data-id="' + esc(p.prompt_id) + '">Xóa</button>'
          : '<button class="btn nho phu" data-m="xem" data-id="' + esc(p.prompt_id) + '">Xem</button>') + '</td></tr>';
    }).concat(CO_SAN.map(function (m, i) {
      var daCo = DS.some(function (p) { var t = tachTen(p.ten); return KT.mauKey(t.mon, t.ngon_ngu) === KT.mauKey(m.mon, m.ngon_ngu); });
      return '<tr><td>' + esc(m.mon) + ' <span class="nhan">Có sẵn</span></td><td>' + tenNN(m.ngon_ngu) + '</td><td>Hệ thống</td><td>' + m.noi_dung.length + ' ký tự' + (daCo ? ' · <i>đang được thay bằng mẫu của tổ</i>' : '') + '</td>' +
        '<td class="hanh-dong"><button class="btn nho phu" data-m="chep" data-i="' + i + '">Chép để chỉnh</button></td></tr>';
    })).join('');
    $('#main').innerHTML =
      '<h1>Đề mẫu cho trợ lý AI</h1>' +
      '<p class="xam">Đề mẫu giúp trợ lý AI viết câu hỏi đúng văn phong, độ dài và độ khó của tổ chuyên môn. Mỗi môn, mỗi ngôn ngữ đề có một đề mẫu. ' +
      'Khi sinh đề, hệ thống tự dùng đề mẫu có <b>tên môn</b> và <b>ngôn ngữ</b> trùng với ma trận (ví dụ ma trận môn “Vật lí”, ngôn ngữ Tiếng Anh dùng đề mẫu “Vật lí · Tiếng Anh”). Mẫu của tổ được ưu tiên hơn mẫu có sẵn.</p>' +
      '<section class="phan"><h2>Đề mẫu hiện có</h2><div class="bang-boc"><table><thead><tr><th>Môn</th><th>Ngôn ngữ đề</th><th>Người tạo</th><th>Độ dài</th><th></th></tr></thead><tbody>' + dong + '</tbody></table></div></section>' +
      '<section class="phan" id="m-form"></section>';
    veForm();
    $('#main').onclick = bam;
  }

  function veForm(p) {
    p = p || {};
    var t = p.ten ? tachTen(p.ten) : { mon: p.mon || '', ngon_ngu: p.ngon_ngu || 'vi' };
    $('#m-form').innerHTML = '<h2>' + (p.prompt_id ? 'Sửa đề mẫu' : 'Thêm đề mẫu') + '</h2>' +
      '<div class="hang"><div class="truong"><label for="m-mon">Môn (ghi giống ô Môn ở ma trận)</label><input id="m-mon" type="text" maxlength="40" placeholder="Ví dụ: Hóa học" value="' + esc(t.mon) + '"></div>' +
      '<div class="truong"><label for="m-nn">Ngôn ngữ của đề</label><select id="m-nn"><option value="vi"' + (t.ngon_ngu === 'en' ? '' : ' selected') + '>Tiếng Việt</option><option value="en"' + (t.ngon_ngu === 'en' ? ' selected' : '') + '>Tiếng Anh</option></select></div></div>' +
      '<div class="truong"><label for="m-nd">Nội dung đề mẫu</label><textarea id="m-nd" rows="16" maxlength="8000" spellcheck="false" placeholder="Dán 6 đến 10 câu của một đề thật của tổ, ghi mức độ và đáp án.">' + esc(p.noi_dung || '') + '</textarea>' +
      '<p class="goi-y">Dán từ tệp Word: 6 đến 10 câu đại diện các mức độ, mỗi câu ghi mức độ (Nhận biết, Thông hiểu, Vận dụng) và đáp án; câu tính toán thêm lời giải ngắn. ' +
      'Không cần câu có hình vẽ. Có thể thêm vài dòng quy cách của tổ. Tối đa 8.000 ký tự. Viết bằng tiếng Việt hoặc tiếng Anh đều được.</p></div>' +
      '<div class="hanh-dong">' + (p.chiXem ? '' : '<button class="btn" data-m="luu"' + (p.prompt_id ? ' data-id="' + esc(p.prompt_id) + '"' : '') + '>Lưu đề mẫu</button>') +
      (p.noi_dung ? '' : '<button class="btn phu" data-m="khung">Chèn khung gợi ý</button>') +
      (p.prompt_id || p.chiXem ? '<button class="btn phu" data-m="moi">Thêm đề mẫu mới</button>' : '') + '</div>';
  }

  function bam(ev) {
    var b = ev.target.closest && ev.target.closest('[data-m]'); if (!b) return;
    var a = b.getAttribute('data-m'), id = b.getAttribute('data-id');
    var p = DS.filter(function (x) { return x.prompt_id === id; })[0];
    if (a === 'sua') { veForm(p); $('#m-form').scrollIntoView({ behavior: 'smooth' }); }
    else if (a === 'xem') { veForm({ ten: p.ten, noi_dung: p.noi_dung, chiXem: true }); $('#m-form').scrollIntoView({ behavior: 'smooth' }); }
    else if (a === 'chep') { var m = CO_SAN[+b.getAttribute('data-i')]; veForm({ mon: m.mon, ngon_ngu: m.ngon_ngu, noi_dung: m.noi_dung }); $('#m-form').scrollIntoView({ behavior: 'smooth' }); }
    else if (a === 'moi') veForm();
    else if (a === 'khung') { $('#m-nd').value = KHUNG; $('#m-nd').focus(); }
    else if (a === 'xoa') {
      if (!window.confirm('Xóa đề mẫu môn “' + tachTen(p.ten).mon + '”?')) return;
      KT.ui.busy(b, true, 'Đang xóa…');
      KT.api('api_deletePrompt', [id]).then(function () { KT.toast('Đã xóa đề mẫu.'); KT.views.mau(); }).catch(function (e) { KT.ui.busy(b, false); KT.ui.fail(e); });
    } else if (a === 'luu') {
      var mon = $('#m-mon').value.trim(), nn = $('#m-nn').value, nd = $('#m-nd').value.trim();
      if (mon.length < 2) { KT.toast('Hãy nhập tên môn.', 'err'); $('#m-mon').focus(); return; }
      if (nd.length < 200) { KT.toast('Đề mẫu quá ngắn. Hãy dán ít nhất vài câu mẫu có đáp án.', 'err'); $('#m-nd').focus(); return; }
      var trung = DS.filter(function (x) { var t = tachTen(x.ten); return x.prompt_id !== id && KT.mauKey(t.mon, t.ngon_ngu) === KT.mauKey(mon, nn); })[0];
      if (trung && !window.confirm('Đã có đề mẫu môn này. Lưu thêm thì hệ thống dùng mẫu lưu sau cùng. Tiếp tục?')) return;
      KT.ui.busy(b, true, 'Đang lưu…');
      KT.api('api_savePrompt', [{ prompt_id: id || undefined, ten: TIEN_TO + mon + (nn === 'en' ? ' (tiếng Anh)' : ''), loai: 'MAU', noi_dung: nd, dung_chung: true }])
        .then(function () { KT.toast('Đã lưu đề mẫu môn ' + mon + '.'); KT.views.mau(); })
        .catch(function (e) { KT.ui.busy(b, false); KT.ui.fail(e); });
    }
  }

  /* Cùng cách so khớp với máy chủ: bỏ dấu, "lý" = "lí", đề tiếng Anh thêm "tieng anh". */
  KT.mauKey = function (mon, nn) {
    var k = String(mon || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ').replace(/\bly\b/g, 'li').trim();
    if (nn === 'en' && !/tieng anh|english/.test(k)) k += ' tieng anh';
    return k.replace(/\benglish\b/g, 'tieng anh');
  };
})();
