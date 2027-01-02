/* Giai đoạn E3–E6: sinh đề từ ma trận (mỗi vị trí câu của bản đặc tả một câu), xem như đề in,
   sửa, duyệt, xuất tệp GIFT cho Moodle và tệp Word (đề, đáp án). */
(function () {
  'use strict';
  var KT = window.KT, S = window.KTSolver, esc = KT.esc, $ = KT.$;
  /* Tên mức theo thang của ma trận (kỳ thi HSG: Thông hiểu – Vận dụng – Vận dụng cao). */
  function thang() { return (E && E.ma_tran && E.ma_tran.cfg && E.ma_tran.cfg.thang) || ''; }
  function tenMuc(m, th) { return window.KTSolver.tenMuc(th === undefined ? thang() : th)[m]; }
  function nganMuc(m) { return window.KTSolver.kyHieuMuc(thang())[['BIET', 'HIEU', 'VANDUNG'].indexOf(m)]; }
  var TT_CAU = { AI_CHO_DUYET: ['Chờ duyệt', 'vang'], DA_DUYET: ['Đã duyệt', 'la'], NHAP: ['Nháp', ''] };
  var PHAN = [
    { dang: 'MC', so: 'I', ten: 'CÂU HỎI TRẮC NGHIỆM', huong: function (n) { return 'Thí sinh trả lời từ câu 1 đến câu ' + n + '. Mỗi câu hỏi thí sinh chỉ chọn một phương án đúng nhất.'; } },
    { dang: 'DS', so: 'II', ten: 'CÂU HỎI TRẮC NGHIỆM ĐÚNG/SAI', huong: function (n) { return 'Thí sinh trả lời từ câu 1 đến câu ' + n + '. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn Đúng hoặc Sai.'; } },
    { dang: 'TLN', so: 'III', ten: 'CÂU HỎI TRẢ LỜI NGẮN', huong: function (n) { return 'Thí sinh trả lời từ câu 1 đến câu ' + n + '.'; } },
    { dang: 'TL', so: 'IV', ten: 'TỰ LUẬN', huong: function () { return ''; } }
  ];
  var LO_MC = 3, LO_DS = 1;          // số vị trí mỗi lần gọi trợ lý AI (nhỏ để Gemini trả lời kịp trong giới hạn của Apps Script)
  var E = null;                      // đề đang mở: { de, ma_tran, cau: {thu_tu: {...}}, slots, hienDapAn, dangSinh }

  function ui() { return KT.ui; }
  function fmt(n) { return Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 }); }
  function vaiTro() { return (KT.me && KT.me.vai_tro) || ''; }
  function laDuyet() { return vaiTro() === 'ADMIN' || vaiTro() === 'TOTRUONG'; }
  /* Đề tiếng Anh (ngôn ngữ đặt ở ma trận). */
  function en() { return !!(E && E.ma_tran && E.ma_tran.meta && E.ma_tran.meta.ngon_ngu === 'en'); }
  function nhanCau(so) { return en() ? 'Question ' + so + ':' : 'Câu ' + so + '.'; }
  function boDau(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'); }
  var MON_EN = { 'vat li': 'PHYSICS', 'vat ly': 'PHYSICS', 'hoa hoc': 'CHEMISTRY', 'sinh hoc': 'BIOLOGY', 'toan': 'MATHEMATICS',
    'khoa hoc tu nhien': 'NATURAL SCIENCE', 'tin hoc': 'INFORMATICS', 'dia li': 'GEOGRAPHY', 'dia ly': 'GEOGRAPHY', 'lich su': 'HISTORY' };
  function monEn(mon) {
    var k = boDau(mon).toLowerCase().replace(/\(.*?\)|tieng anh|english/g, '').replace(/\s+/g, ' ').trim();
    return MON_EN[k] || boDau(mon).toUpperCase();
  }
  function laHsg() { var c = E.ma_tran.cfg; return c.thang === 'hsg' || (c.mc.n === 40 && c.ds.cau === 0); }
  function chiTracNghiem() { return PHAN.every(function (ph) { return ph.dang === 'MC' || !soPhan(ph.dang); }); }

  /* ---------- Hiển thị văn bản câu hỏi: khối mã ```, mã `…`, xuống dòng, công thức $…$ ---------- */
  function rich(s) {
    var parts = KT.hinh.doiCe(s).split(/```[\w+-]*\n?([\s\S]*?)```/);
    return parts.map(function (p, i) {
      if (i % 2) return '<pre class="ma">' + esc(p.replace(/\n$/, '')) + '</pre>';
      return esc(p).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/^\n+|\n+$/g, '').replace(/\n/g, '<br>');
    }).join('');
  }
  function plain(s) { return String(s == null ? '' : s).replace(/```[\w+-]*\n?/g, '').replace(/```/g, ''); }
  function coCongThuc(txt) { return /\$[^$\n]+\$/.test(txt); }

  /* KaTeX chỉ tải khi đề có công thức (môn Toán, Lí, Hóa…). */
  var katexP = null;
  function veCongThuc(root) {
    if (!root || !coCongThuc(root.textContent)) return;
    if (!katexP) {
      katexP = new Promise(function (ok, no) {
        var base = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/';
        var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = base + 'katex.min.css'; document.head.appendChild(css);
        var a = document.createElement('script'); a.src = base + 'katex.min.js';
        a.onload = function () { var b = document.createElement('script'); b.src = base + 'contrib/auto-render.min.js'; b.onload = ok; b.onerror = no; document.head.appendChild(b); };
        a.onerror = no; document.head.appendChild(a);
      });
    }
    katexP.then(function () {
      window.renderMathInElement(root, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }], throwOnError: false });
    }, function () { /* không tải được thì để nguyên công thức dạng chữ */ });
  }

  /* ---------- Hình minh họa (vẽ từ mô tả JSON bằng KT.hinh) ---------- */
  var ANH = {};                                   // ảnh tải lên: anh_id -> dataURL (nhớ trong phiên)
  function coHinhMon() { return /toan|vat l|hoa|sinh|khtn|khoa hoc tu nhien|math|physic|chemi|biolog|science/.test(boDau(E.de.mon).toLowerCase()); }
  function khungHinh(key) { return '<div class="hinh-mh" data-hinh="' + esc(key) + '"><span class="xam">Đang vẽ hình…</span></div>'; }
  function hinhCua(key) { return key === '_tam' ? E.hinhTam : (E.cau[key] && E.cau[key].q.hinh); }
  function napAnh(ids) {
    var thieu = ids.filter(function (id) { return id && !ANH[id]; });
    if (!thieu.length) return Promise.resolve();
    return KT.api('api_layAnh', [thieu]).then(function (r) { Object.keys(r || {}).forEach(function (k) { ANH[k] = r[k]; }); });
  }
  function veHinh(root) {
    if (!root || !KT.hinh) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-hinh]'), function (el) {
      var key = el.getAttribute('data-hinh'), h = hinhCua(key);
      if (!h) { el.innerHTML = key === '_tam' ? '<span class="xam">Câu này chưa có hình.</span>' : ''; return; }
      KT.hinh.ve(h).then(function (r) {
        var cb = key === '_tam' && r.canh_bao && r.canh_bao.length ? '<p class="chu-y">' + r.canh_bao.map(esc).join('<br>') + '</p>' : '';
        if (r.svg) el.innerHTML = r.svg + cb;
        else if (r.html) el.innerHTML = r.html + cb;
        else if (r.anh_id !== undefined) {
          return napAnh([r.anh_id]).then(function () {
            el.innerHTML = ANH[r.anh_id] ? '<img src="' + ANH[r.anh_id] + '" alt="' + esc(r.mo_ta || 'Hình minh họa') + '" style="max-width:' + (r.rong || 360) + 'px;width:100%">' : '<span class="loi">Không tải được ảnh minh họa.</span>';
          });
        }
      }).catch(function (e) { el.innerHTML = '<span class="loi">Hình chưa vẽ được: ' + esc(e.message) + '</span>'; });
    });
  }
  /* Thu nhỏ ảnh trước khi gửi lên (JPEG nền trắng). */
  function docAnh(file, maxW, gioiHan) {
    return new Promise(function (ok, no) {
      if (!file || !/^image\//.test(file.type)) return no(new Error('Hãy chọn tệp ảnh PNG hoặc JPG.'));
      var fr = new FileReader();
      fr.onerror = function () { no(new Error('Không đọc được ảnh.')); };
      fr.onload = function () {
        var img = new Image();
        img.onerror = function () { no(new Error('Không mở được ảnh.')); };
        img.onload = function () {
          var k = Math.min(1, maxW / img.naturalWidth), c = document.createElement('canvas');
          c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          var q = 0.9, d = c.toDataURL('image/jpeg', q);
          while (d.length > gioiHan && q > 0.4) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
          if (d.length > gioiHan) return no(new Error('Ảnh quá lớn. Hãy cắt gọn phần hình rồi thử lại.'));
          ok(d);
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function capNhatHinhTam() {
    var tx = $('#h-json');
    if (tx) tx.value = E.hinhTam ? JSON.stringify(E.hinhTam, null, 1) : '';
    veHinh($('.cau.sua') || document);
  }
  /* Gọi trợ lý AI vẽ, sửa hoặc số hóa hình cho câu đang sửa. */
  function aiHinh(cheDo, btn, them) {
    var o = giaTriSua(E.sua, true);
    var p = Object.assign({ che_do: cheDo, mon: E.de.mon, ngon_ngu: en() ? 'en' : 'vi', noi_dung: o.noi_dung, lua_chon: o.lua_chon || [], dap_an: o.dap_an, hinh_cu: E.hinhTam || null }, them || {});
    ui().busy(btn, true, cheDo === 'so_hoa' ? 'AI đang đọc ảnh…' : 'AI đang vẽ…');
    return KT.api('api_aiHinh', [p], { retries: 0, timeoutMs: 330000 }).then(function (r) {
      ui().busy(btn, false);
      if (!r.hinh) { KT.toast('Trợ lý AI chưa vẽ được hình' + (r.ghi_chu ? ': ' + r.ghi_chu : '.'), 'err'); return; }
      E.hinhTam = r.hinh; capNhatHinhTam();
      KT.toast((r.ghi_chu || 'Đã vẽ hình.') + ' Thầy cô kiểm tra số liệu rồi bấm Lưu.');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function khungSuaHinh() {
    return '<fieldset class="khung-hinh"><legend>Hình minh họa</legend>' + khungHinh('_tam') +
      '<div class="hanh-dong">' +
        '<button type="button" class="btn nho phu" data-e="h-ve">AI vẽ hình cho câu này</button>' +
        '<label class="btn nho phu">Vẽ lại từ ảnh chụp<input type="file" accept="image/png,image/jpeg,image/webp" data-e="h-sohoa" class="an-tep"></label>' +
        '<label class="btn nho phu">Tải ảnh lên<input type="file" accept="image/png,image/jpeg" data-e="h-up" class="an-tep"></label>' +
        '<button type="button" class="btn nho phu" data-e="h-xoa">Bỏ hình</button>' +
      '</div>' +
      '<div class="truong"><label for="h-yc">Sửa hình bằng lời</label><div class="hang-nhap"><input id="h-yc" type="text" maxlength="600" placeholder="Ví dụ: đổi vận tốc ban đầu thành 15 m/s; thêm điểm M tại t = 4 s; vẽ thêm đường cao SH">' +
        '<button type="button" class="btn nho" data-e="h-sua">Sửa hình</button></div></div>' +
      '<details class="nang-cao"><summary>Mô tả hình (dành cho thầy cô thành thạo)</summary><textarea id="h-json" rows="7" spellcheck="false">' + esc(E.hinhTam ? JSON.stringify(E.hinhTam, null, 1) : '') + '</textarea>' +
        '<button type="button" class="btn nho phu" data-e="h-ap">Áp dụng mô tả</button></details>' +
      '<p class="goi-y">Hình vẽ từ số liệu nên luôn sắc nét khi in và khi đưa lên Moodle. "Vẽ lại từ ảnh chụp": chụp hoặc cắt hình trong đề cũ, AI vẽ lại thành hình mới để sửa số liệu. ' +
        '"Tải ảnh lên": dùng cho hình thật khó vẽ bằng nét (cơ thể người, thiết bị). Thầy cô luôn đọc lại để chắc chắn số liệu trên hình khớp với đề.</p></fieldset>';
  }
  function suKienHinh(a, b) {
    if (a === 'h-ve') return aiHinh('ve', b);
    if (a === 'h-sua') {
      var yc = ($('#h-yc').value || '').trim();
      if (!yc) { KT.toast('Hãy ghi điều cần sửa trên hình.', 'err'); $('#h-yc').focus(); return; }
      return aiHinh(E.hinhTam ? 'sua' : 've', b, { yeu_cau: yc });
    }
    if (a === 'h-xoa') { E.hinhTam = null; capNhatHinhTam(); KT.toast('Đã bỏ hình. Bấm Lưu để ghi lại.'); return; }
    if (a === 'h-ap') {
      try {
        var t = $('#h-json').value.trim();
        E.hinhTam = t ? KT.hinh.docSpec(t) : null; capNhatHinhTam(); KT.toast('Đã áp dụng mô tả hình.');
      } catch (e) { KT.toast(e.message, 'err'); }
    }
  }
  function chonTepHinh(input) {
    var k = input.getAttribute('data-e'), f = input.files && input.files[0], nhan = input.parentNode;
    input.value = '';
    if (!f) return;
    if (k === 'h-sohoa') {
      return docAnh(f, 1400, 1800000).then(function (d) { return aiHinh('so_hoa', nhan, { anh: d }); }).catch(function (e) { ui().fail(e); });
    }
    ui().busy(nhan, true, 'Đang tải ảnh…');
    docAnh(f, 900, 650000).then(function (d) {
      return KT.api('api_luuAnh', [{ du_lieu: d }]).then(function (r) {
        ANH[r.anh_id] = d; E.hinhTam = { loai: 'anh', anh_id: r.anh_id, mo_ta: f.name.replace(/\.[a-z]+$/i, '') };
        ui().busy(nhan, false); capNhatHinhTam(); KT.toast('Đã tải ảnh lên. Bấm Lưu để gắn ảnh vào câu.');
      });
    }).catch(function (e) { ui().busy(nhan, false); ui().fail(e); });
  }

  /* ---------- Hình ngay tại câu: AI vẽ, AI vẽ lại theo gợi ý, thầy cô tải ảnh, bỏ hình (trước khi duyệt) ---------- */
  function thanhHinh(id, q) {
    return '<div class="hinh-nhanh" data-tt="' + esc(id) + '"><span class="nhan-nho">Hình minh họa:</span>' +
      '<input type="text" class="nh-yc" id="nh-yc-' + esc(id) + '" maxlength="300" aria-label="Gợi ý cho trợ lý AI khi vẽ hình câu này" placeholder="Gợi ý cho AI (không bắt buộc), ví dụ: thêm đường gióng tại t = 4 s">' +
      '<button class="btn nho phu" data-e="nh-ve" data-tt="' + esc(id) + '">' + (q.hinh ? 'AI vẽ lại' : 'AI vẽ hình') + '</button>' +
      '<label class="btn nho phu">Tải ảnh của thầy cô<input type="file" accept="image/png,image/jpeg" class="an-tep" data-e="nh-up" data-tt="' + esc(id) + '"></label>' +
      (q.hinh ? '<button class="btn nho phu" data-e="nh-xoa" data-tt="' + esc(id) + '">Bỏ hình</button>' : '') + '</div>';
  }
  function banSaoCau(q) {
    return { cau_id: q.cau_id, mon: q.mon, khoi: q.khoi, chu_de: q.chu_de, muc_do: q.muc_do, dang: q.dang, dung_chung: q.dung_chung,
      noi_dung: q.noi_dung, giai_thich: q.giai_thich, lua_chon: q.lua_chon, dap_an: q.dap_an, trang_thai: 'AI_CHO_DUYET' };
  }
  function luuHinhCau(tt, hinh, thongBao) {
    var o = banSaoCau(E.cau[tt].q); o.hinh = hinh;
    return KT.api('api_saveQuestion', [o]).then(function (q) { E.cau[tt].q = q; veLai(); KT.toast(thongBao); });
  }
  function nhanhHinh(a, tt, btn) {
    var q = E.cau[tt] && E.cau[tt].q;
    if (!q) return;
    if (a === 'nh-xoa') {
      ui().busy(btn, true, 'Đang lưu…');
      return luuHinhCau(tt, null, 'Đã bỏ hình của câu.').catch(function (e) { ui().busy(btn, false); ui().fail(e); });
    }
    if (a === 'nh-ve') {
      var o = document.getElementById('nh-yc-' + tt), yc = o ? o.value.trim() : '';
      ui().busy(btn, true, 'AI đang vẽ…');
      return KT.api('api_aiHinh', [{ che_do: q.hinh && yc ? 'sua' : 've', mon: E.de.mon, ngon_ngu: en() ? 'en' : 'vi', noi_dung: q.noi_dung, lua_chon: q.lua_chon || [],
        dap_an: q.dap_an, hinh_cu: q.hinh || null, yeu_cau: yc }], { retries: 0, timeoutMs: 330000 }).then(function (r) {
        if (!r.hinh) {
          ui().busy(btn, false);
          KT.toast('Trợ lý AI chưa vẽ được hình' + (r.ghi_chu ? ': ' + r.ghi_chu : '.') + ' Thầy cô có thể bấm "Tải ảnh của thầy cô".', 'err');
          return;
        }
        return luuHinhCau(tt, r.hinh, (r.ghi_chu ? r.ghi_chu + ' ' : '') + 'Thầy cô kiểm tra hình trước khi duyệt. Chưa đúng ý thì ghi gợi ý rồi bấm "AI vẽ lại", hoặc tải ảnh của thầy cô.');
      }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
    }
  }
  function nhanhTep(input) {
    var tt = input.getAttribute('data-tt'), f = input.files && input.files[0], nhan = input.parentNode;
    input.value = '';
    if (!f || !E.cau[tt]) return;
    ui().busy(nhan, true, 'Đang tải ảnh…');
    docAnh(f, 900, 650000).then(function (d) {
      return KT.api('api_luuAnh', [{ du_lieu: d }]).then(function (r) {
        ANH[r.anh_id] = d;
        return luuHinhCau(tt, { loai: 'anh', anh_id: r.anh_id, mo_ta: f.name.replace(/\.[a-z]+$/i, '') }, 'Đã gắn ảnh của thầy cô vào câu. Ảnh sẽ đi kèm câu khi xuất Moodle XML và Word.');
      });
    }).catch(function (e) { ui().busy(nhan, false); ui().fail(e); });
  }

  /* ---------- Hướng dẫn đưa tệp lên ngân hàng câu hỏi Moodle (khaothihaian.vn), có hình minh họa từng bước ---------- */
  function moodleGoc() { return String((KT.cfg && KT.cfg.MOODLE_URL) || 'https://khaothihaian.vn').replace(/\/+$/, ''); }
  function khoaMoodle() { return 'kt_moodle_khoa_' + (E.de.bo_de_id || E.de.de_id); }
  function soKhoa(t) {
    t = String(t || '').trim();
    var m = /[?&](?:id|courseid)=(\d+)/.exec(t) || /^(\d+)$/.exec(t);
    return m ? m[1] : '';
  }
  /* Khung màn hình Moodle giản lược: thanh xanh, nội dung, vòng vàng đánh dấu chỗ cần bấm. */
  function manHinh(noiDung, vong) {
    var v = vong ? '<rect x="' + vong[0] + '" y="' + vong[1] + '" width="' + vong[2] + '" height="' + vong[3] + '" rx="7" fill="none" stroke="#f5b400" stroke-width="4"/>' +
      '<circle cx="' + (vong[0] + vong[2]) + '" cy="' + vong[1] + '" r="11" fill="#f5b400"/><text x="' + (vong[0] + vong[2]) + '" y="' + (vong[1] + 4.5) + '" text-anchor="middle" font-size="13" font-weight="bold" fill="#0b2e59">!</text>' : '';
    return '<svg viewBox="0 0 360 190" role="img" aria-hidden="true" class="hd-hinh" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="1" y="1" width="358" height="188" rx="10" fill="#fff" stroke="#c9d3e1"/><rect x="1" y="1" width="358" height="30" rx="10" fill="#0b4a8b"/><rect x="1" y="22" width="358" height="9" fill="#0b4a8b"/>' +
      '<rect x="1" y="31" width="358" height="3" fill="#f5b400"/><circle cx="18" cy="16" r="8" fill="#fff"/><text x="32" y="20" font-size="11" fill="#fff">khaothihaian.vn</text>' +
      noiDung + v + '</svg>';
  }
  function chuSvg(x, y, t, o) { o = o || {}; return '<text x="' + x + '" y="' + y + '" font-size="' + (o.co || 11) + '"' + (o.dam ? ' font-weight="bold"' : '') + ' fill="' + (o.mau || '#1b2a3a') + '"' + (o.neo ? ' text-anchor="' + o.neo + '"' : '') + '>' + esc(t) + '</text>'; }
  function nutSvg(x, y, w, t, chinh) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="22" rx="5" fill="' + (chinh ? '#0b4a8b' : '#eef2f7') + '" stroke="#9fb0c6"/>' + chuSvg(x + w / 2, y + 15, t, { neo: 'middle', mau: chinh ? '#fff' : '#1b2a3a' }); }
  function buocHuongDan(dinhDang) {
    var tenDD = dinhDang === 'gift' ? 'GIFT' : 'Moodle XML', duoi = dinhDang === 'gift' ? '.gift.txt' : '.moodle.xml';
    var tabs = ['Khóa học', 'Cài đặt', 'Người tham gia', 'Điểm', 'Thêm ▾'], x = 14, tab = '';
    var xThem = 0, wThem = 0;
    tabs.forEach(function (t) { var w = t.length * 6.4 + 14; if (t === 'Thêm ▾') { xThem = x; wThem = w; } tab += chuSvg(x + w / 2, 66, t, { neo: 'middle', mau: t === 'Thêm ▾' ? '#0b4a8b' : '#3b4b5e', dam: t === 'Thêm ▾' }); x += w + 4; });
    var dd = ['Aiken', 'Điền khuyết (Cloze)', 'GIFT', 'Moodle XML'];
    return [
      { tieu: 'Mở kỳ thi trên khaothihaian.vn', loi: 'Đăng nhập bằng tài khoản giáo viên, vào đúng kỳ thi (khóa học) sẽ dùng đề này. Nếu đã dán đường dẫn kỳ thi ở ô phía trên, bấm nút "Mở trang Nhập câu hỏi" là tới thẳng bước 4.',
        svg: manHinh(chuSvg(14, 52, 'Kỳ thi: CK1-2627 · Tin học 12', { dam: true, co: 13 }) + tab + '<line x1="10" y1="74" x2="350" y2="74" stroke="#d6deea"/>' + chuSvg(14, 100, 'Phần 1. Thông báo', { mau: '#5b6b80' }) + chuSvg(14, 122, 'Phần 2. Bài kiểm tra', { mau: '#5b6b80' }), [xThem - 6, 52, wThem + 12, 22]) },
      { tieu: 'Bấm Thêm → Ngân hàng câu hỏi', loi: 'Trên thanh menu của kỳ thi, bấm "Thêm" rồi chọn "Ngân hàng câu hỏi" (Question bank).',
        svg: manHinh(chuSvg(14, 52, 'Kỳ thi: CK1-2627 · Tin học 12', { dam: true, co: 13 }) + tab + '<line x1="10" y1="74" x2="350" y2="74" stroke="#d6deea"/>' +
          '<rect x="226" y="78" width="124" height="70" rx="6" fill="#fff" stroke="#9fb0c6"/>' + chuSvg(236, 96, 'Bộ lọc') + '<rect x="228" y="104" width="120" height="22" fill="#e3ecf8"/>' + chuSvg(236, 119, 'Ngân hàng câu hỏi', { dam: true, mau: '#0b4a8b' }) + chuSvg(236, 141, 'Tái sử dụng khóa học'), [222, 100, 130, 30]) },
      { tieu: 'Chọn "Nhập" ở ô chọn phía trên bên trái', loi: 'Ô chọn phía trên bên trái đang ghi "Câu hỏi". Bấm vào đó và chọn "Nhập".',
        svg: manHinh(chuSvg(14, 52, 'Ngân hàng câu hỏi', { dam: true, co: 13 }) + '<rect x="14" y="62" width="120" height="24" rx="5" fill="#fff" stroke="#9fb0c6"/>' + chuSvg(22, 78, 'Câu hỏi ▾') +
          '<rect x="14" y="88" width="120" height="84" rx="5" fill="#fff" stroke="#9fb0c6"/>' + chuSvg(22, 105, 'Câu hỏi') + chuSvg(22, 124, 'Danh mục') + '<rect x="16" y="130" width="116" height="20" fill="#e3ecf8"/>' + chuSvg(22, 144, 'Nhập', { dam: true, mau: '#0b4a8b' }) + chuSvg(22, 164, 'Xuất'), [10, 126, 128, 28]) },
      { tieu: 'Chọn định dạng "' + tenDD + '"', loi: 'Ở mục "Định dạng tệp", chọn đúng ' + tenDD + '. ' + (dinhDang === 'gift' ? 'Tệp GIFT chỉ có chữ; đề có hình thì dùng tệp Moodle XML.' : 'Tệp Moodle XML chứa luôn hình ảnh bên trong, không cần tải ảnh riêng.'),
        svg: manHinh(chuSvg(14, 52, 'Nhập câu hỏi từ tệp · Định dạng tệp', { dam: true, co: 13 }) + dd.map(function (t, i) {
          var y = 74 + i * 24, chon = t === tenDD;
          return '<circle cx="24" cy="' + (y - 4) + '" r="6" fill="#fff" stroke="#5b6b80"/>' + (chon ? '<circle cx="24" cy="' + (y - 4) + '" r="3.4" fill="#0b4a8b"/>' : '') + chuSvg(38, y, t, { dam: chon });
        }).join(''), [12, 64 + dd.indexOf(tenDD) * 24, 150, 22]) },
      { tieu: 'Để nguyên dấu tích "Lấy danh mục từ tệp"', loi: 'Mở mục "Chung": để nguyên dấu tích "Lấy danh mục từ tệp". Nhờ vậy câu hỏi tự vào đúng danh mục Mã đề → Phần, có sẵn tên câu ghi mức độ, chủ đề.',
        svg: manHinh(chuSvg(14, 52, 'Chung', { dam: true, co: 13 }) + '<rect x="18" y="66" width="14" height="14" rx="3" fill="#0b4a8b"/><path d="M21 73 l3 3 l6 -7" stroke="#fff" stroke-width="2" fill="none"/>' + chuSvg(40, 78, 'Lấy danh mục từ tệp', { dam: true }) +
          '<rect x="18" y="92" width="14" height="14" rx="3" fill="#0b4a8b"/><path d="M21 99 l3 3 l6 -7" stroke="#fff" stroke-width="2" fill="none"/>' + chuSvg(40, 104, 'Lấy ngữ cảnh từ tệp') + chuSvg(18, 132, 'Để nguyên hai dấu tích: Moodle tự tạo danh mục', { mau: '#5b6b80' }) + chuSvg(18, 148, 'Mã đề 101, 102… và các phần của đề.', { mau: '#5b6b80' }), [12, 60, 190, 26]) },
      { tieu: 'Kéo tệp vào ô rồi bấm "Nhập"', loi: 'Kéo tệp vừa tải ở ai.khaothihaian.vn (thường nằm trong thư mục Tải xuống) vào ô "Nhập câu hỏi từ tệp", rồi bấm nút "Nhập".',
        svg: manHinh(chuSvg(14, 52, 'Nhập câu hỏi từ tệp', { dam: true, co: 13 }) + '<rect x="14" y="62" width="332" height="70" rx="6" fill="#f6f9fd" stroke="#9fb0c6" stroke-dasharray="6 4"/>' +
          '<rect x="30" y="76" width="30" height="38" rx="3" fill="#fff" stroke="#5b6b80"/><path d="M50 76 v10 h10" fill="none" stroke="#5b6b80"/>' + chuSvg(70, 92, 'Tin_hoc_12_..._bo_4_ma' + duoi, { dam: true }) + chuSvg(70, 110, 'Kéo tệp vào đây', { mau: '#5b6b80' }) + nutSvg(14, 144, 70, 'Nhập', true), [10, 140, 78, 30]) },
      { tieu: 'Kiểm tra danh sách rồi bấm "Tiếp tục"', loi: 'Moodle hiện danh sách câu vừa nhập. Bấm "Tiếp tục". Câu hỏi nằm trong ngân hàng theo danh mục Mã đề 101, 102… → Phần. Khi tạo bài thi, dùng bộ lọc "Thẻ" để chọn câu theo mức độ hoặc chủ đề.',
        svg: manHinh(chuSvg(14, 52, 'Đang nhập 26 câu hỏi từ tệp.', { dam: true, co: 13 }) + chuSvg(14, 74, '1. C01 · Thông hiểu · Động học') + chuSvg(14, 92, '2. C02 · Vận dụng · Dao động') + chuSvg(14, 110, '3. C03 · Vận dụng cao · Sóng') + chuSvg(14, 128, '…', { mau: '#5b6b80' }) + nutSvg(14, 146, 90, 'Tiếp tục', true), [10, 142, 98, 30]) }
    ];
  }
  function moHuongDan(dinhDang) {
    var cu = document.getElementById('hd-moodle'); if (cu) cu.remove();
    var id = ''; try { id = KT.store.pget(khoaMoodle()) || ''; } catch (e) { id = ''; }
    var goc = moodleGoc(), buoc = buocHuongDan(dinhDang);
    var d = document.createElement('div');
    d.id = 'hd-moodle'; d.className = 'hd-nen'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'hd-tieu');
    d.innerHTML = '<div class="hd-hop"><div class="hd-dau"><h2 id="hd-tieu">Đưa đề lên ngân hàng câu hỏi trên khaothihaian.vn</h2><button class="btn phu nho" data-hd="dong" aria-label="Đóng hướng dẫn">Đóng</button></div>' +
      '<p class="xam">Làm một lần cho mỗi bộ đề, khoảng 2 phút. Tài khoản cần là <b>giáo viên có quyền chỉnh sửa</b> trong kỳ thi đó.</p>' +
      '<div class="hd-lien"><label for="hd-khoa"><b>Đường dẫn kỳ thi trên khaothihaian.vn</b> (không bắt buộc)</label>' +
      '<div class="hang-nhap"><input id="hd-khoa" type="text" inputmode="url" placeholder="Ví dụ: ' + esc(goc) + '/course/view.php?id=12" value="' + esc(id ? goc + '/course/view.php?id=' + id : '') + '">' +
      '<a class="btn" id="hd-mo" target="_blank" rel="noopener" href="' + esc(id ? goc + '/question/bank/importquestions/import.php?courseid=' + id : goc + '/my/courses.php') + '">' + (id ? 'Mở trang Nhập câu hỏi' : 'Mở khaothihaian.vn') + '</a></div>' +
      '<p class="goi-y">Mở kỳ thi trên khaothihaian.vn, sao chép địa chỉ trên thanh địa chỉ trình duyệt rồi dán vào ô này. Lần sau nút sẽ mở thẳng trang Nhập câu hỏi của kỳ thi.</p></div>' +
      '<ol class="hd-buoc">' + buoc.map(function (b, i) {
        return '<li><div class="hd-so">' + (i + 1) + '</div><div class="hd-noi"><h3>' + esc(b.tieu) + '</h3><p>' + esc(b.loi) + '</p></div>' + b.svg + '</li>';
      }).join('') + '</ol>' +
      '<details class="hd-loi"><summary><b>Nếu gặp trục trặc</b></summary><ul>' +
      '<li><b>Không thấy mục "Nhập"</b>: tài khoản chưa có quyền giáo viên chỉnh sửa trong kỳ thi này. Nhờ quản trị hoặc tổ trưởng ghi danh với vai trò Giáo viên.</li>' +
      '<li><b>Công thức hiện thành chữ như \\(x^2\\)</b>: nhờ quản trị bật bộ lọc MathJax (Quản trị khu vực → Plugin → Bộ lọc).</li>' +
      '<li><b>Nhập GIFT mà câu thiếu hình</b>: GIFT chỉ có chữ. Xóa các câu đó và nhập lại bằng tệp Moodle XML.</li>' +
      '<li><b>Báo lỗi tệp quá lớn</b>: nhờ quản trị tăng "Kích thước tệp tải lên tối đa", hoặc xuất từng mã đề thay vì cả bộ.</li>' +
      '<li><b>Nhập trùng hai lần</b>: vào danh mục Mã đề, chọn các câu bị trùng và bấm Xóa.</li></ul></details>' +
      '<div class="hanh-dong"><button class="btn" data-hd="dong">Đã hiểu</button></div></div>';
    document.body.appendChild(d);
    var truoc = document.activeElement;
    function dong() { d.remove(); document.removeEventListener('keydown', phim); if (truoc && truoc.focus) truoc.focus(); }
    function phim(ev) { if (ev.key === 'Escape') dong(); }
    document.addEventListener('keydown', phim);
    d.addEventListener('click', function (ev) { if (ev.target === d || (ev.target.closest && ev.target.closest('[data-hd="dong"]'))) dong(); });
    d.querySelector('#hd-khoa').addEventListener('input', function () {
      var so = soKhoa(this.value), a = d.querySelector('#hd-mo');
      try { KT.store.pset(khoaMoodle(), so); } catch (e) { /* bỏ qua */ }
      a.href = so ? goc + '/question/bank/importquestions/import.php?courseid=' + so : goc + '/my/courses.php';
      a.textContent = so ? 'Mở trang Nhập câu hỏi' : 'Mở khaothihaian.vn';
    });
    var nut = d.querySelector('[data-hd="dong"]'); if (nut) nut.focus();
  }

  /* ---------- Vị trí câu từ ma trận ---------- */
  function dungSlots(mt) {
    var d = S.danhSo({ rows: mt.rows, cau_ds: mt.cau_ds || [] });
    return d.slots.map(function (s) {
      var dv = mt.don_vi[s.row] || {};
      return { id: s.id, dang: s.dang, so: s.so, row: s.row, muc: s.muc, y: s.y ? s.y.map(function (z) { return z.muc; }) : null,
               chu_de: dv.chu_de, noi_dung: dv.noi_dung };
    });
  }
  function soPhan(dang) { return E.slots.filter(function (s) { return s.dang === dang; }).length; }
  function diemPhan(dang) {
    var c = E.ma_tran.cfg;
    if (dang === 'MC') return c.mc.n * c.mc.u;
    if (dang === 'DS') return c.ds.cau * c.ds.y * c.ds.u;
    if (dang === 'TLN') return c.tln.n * c.tln.u;
    return ['BIET', 'HIEU', 'VANDUNG'].reduce(function (a, m) { return a + ((c.tl[m] || {}).d || 0); }, 0);
  }

  /* ---------- Điểm vào ---------- */
  KT.views = KT.views || {};
  KT.views.exam = function (h) {
    var p = h.replace(/^de\/?/, '').split('/');
    ui().frame('de', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải…</p></div>');
    if (!p[0]) return danhSach();
    if (p[0] === 'moi') return taoMoi(p[1] || '');
    moDe(p[0]);
  };

  /* ---------- Danh sách đề và ma trận ---------- */
  function danhSach() {
    Promise.all([KT.api('api_listExams', []), KT.api('api_listMatrices', [])]).then(function (r) {
      var de = r[0], mt = r[1].filter(function (m) { return m.v2; });
      $('#main').innerHTML =
        '<h1>Đề kiểm tra</h1>' +
        '<p class="xam">Mỗi đề sinh từ một ma trận có bản đặc tả. Trợ lý AI viết từng câu đúng vị trí, đơn vị kiến thức, mức độ và yêu cầu cần đạt; thầy cô sửa, duyệt rồi xuất tệp cho Moodle.</p>' +
        '<section class="phan"><h2>Sinh bộ đề mới từ ma trận</h2>' +
        (mt.length ? '<div class="bang-boc"><table><thead><tr><th>Ma trận</th><th>Khối</th><th>Số câu</th><th></th></tr></thead><tbody>' +
          mt.map(function (m) {
            return '<tr><td>' + esc(m.ten) + '</td><td>' + esc(m.khoi) + '</td><td>' + m.tong_cau + '</td>' +
              '<td><a class="btn nho" href="#/de/moi/' + esc(m.ma_tran_id) + '">Sinh bộ đề</a></td></tr>';
          }).join('') + '</tbody></table></div>'
          : '<div class="rong-trong">Chưa có ma trận nào có bản đặc tả. <a href="#/ma-tran/ai">Lập ma trận bằng trợ lý AI</a> trước.</div>') +
        '</section>' +
        '<section class="phan"><h2>Bộ đề đã tạo</h2>' + bangBo(de) +
        '</section>';
    }).catch(ui().fail);
  }

  /* Gom các mã đề cùng bộ vào một dòng. */
  function bangBo(de) {
    if (!de.length) return '<div class="rong-trong">Chưa có đề nào.</div>';
    var nhom = {}, thuTu = [];
    de.forEach(function (d) { var k = d.bo_de_id || d.de_id; if (!nhom[k]) { nhom[k] = []; thuTu.push(k); } nhom[k].push(d); });
    return '<div class="bang-boc"><table><thead><tr><th>Tên đề</th><th>Môn, khối</th><th>Các mã đề</th><th>Trạng thái</th></tr></thead><tbody>' +
      thuTu.map(function (k) {
        var ds = nhom[k].sort(function (a, b) { return Number(a.ma_de) - Number(b.ma_de); }), d = ds[0];
        var chot = ds.filter(function (x) { return x.trang_thai === 'DA_DUYET'; }).length;
        return '<tr><td><a href="#/de/' + esc(d.de_id) + '">' + esc(d.ten_de) + '</a></td><td>' + esc(d.mon) + ' ' + esc(d.khoi) + '</td>' +
          '<td>' + ds.map(function (x) { return '<a class="btn nho phu" href="#/de/' + esc(x.de_id) + '" title="' + x.so_cau + ' câu">' + esc(x.ma_de) + '</a>'; }).join(' ') + '</td>' +
          '<td>' + (chot === ds.length ? '<span class="nhan la">Đã chốt</span>' : '<span class="nhan">Đang soạn</span>' + (chot ? ' ' + chot + '/' + ds.length + ' mã đã chốt' : '')) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function taoMoi(mtId) {
    KT.api('api_listMatrices', []).then(function (l) {
      var m = l.filter(function (x) { return x.ma_tran_id === mtId; })[0];
      if (!m || !m.v2) { KT.toast('Không tìm thấy ma trận có bản đặc tả.', 'err'); location.hash = '#/de'; return; }
      $('#main').innerHTML =
        '<p><a href="#/de">← Đề kiểm tra</a></p><h1>Sinh bộ đề từ ma trận</h1>' +
        '<section class="phan"><p><b>' + esc(m.ten) + '</b> · Khối ' + esc(m.khoi) + ' · ' + m.tong_cau + ' câu · ' + fmt(m.tong_diem) + ' điểm</p>' +
        '<form id="fde" novalidate><div class="hang">' +
        '<div class="truong"><label for="d-ten">Tên đề</label><input id="d-ten" type="text" maxlength="120" value="' + esc('Đề ' + m.ten) + '"></div>' +
        '<div class="truong"><label for="d-so">Số mã đề</label><select id="d-so">' + [1, 2, 3, 4, 5, 6].map(function (k) { return '<option' + (k === 4 ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></div>' +
        '<div class="truong"><label for="d-ma">Mã đề đầu tiên</label><input id="d-ma" type="text" inputmode="numeric" maxlength="6" value="101"></div></div>' +
        '<p class="xam">Các mã đề cùng ma trận, cùng số câu ở mỗi mức độ nhận thức; câu ở cùng vị trí được trợ lý AI viết khác nhau và bảng đáp án các mã khác nhau. ' +
        'Sau khi tạo, bấm “Sinh câu còn thiếu cho cả bộ”. Mỗi mã đề thường mất 3 đến 6 phút.</p>' +
        '<button class="btn" type="submit">Tạo bộ đề</button></form></section>';
      $('#fde').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var btn = $('button[type=submit]', ev.target); ui().busy(btn, true, 'Đang tạo…');
        KT.api('api_createExamSet', [{ ma_tran_id: mtId, ten_de: $('#d-ten').value, so_ma: Number($('#d-so').value), ma_dau: $('#d-ma').value }]).then(function (ds) {
          location.hash = '#/de/' + ds[0].de_id;
        }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
      });
    }).catch(ui().fail);
  }

  /* ---------- Mở một đề ---------- */
  function moDe(id, sau) {
    KT.api('api_getExam', [id]).then(function (r) {
      E = { de: r.de, bo: r.bo || [r.de], ma_tran: r.ma_tran, cau: {}, slots: dungSlots(r.ma_tran), hienDapAn: true, dangSinh: false, sua: null, ghiChu: E && E.ghiChu };
      r.cau.forEach(function (c) { if (c.q) E.cau[c.thu_tu] = c; });
      ve();
      if (sau) sau();
    }).catch(function (e) { ui().fail(e); if (e.kind !== 'AUTH') location.hash = '#/de'; });
  }

  function thongKe() {
    var co = 0, duyet = 0;
    E.slots.forEach(function (s) { var c = E.cau[s.id]; if (c) { co++; if (c.q.trang_thai === 'DA_DUYET') duyet++; } });
    return { tong: E.slots.length, co: co, duyet: duyet, thieu: E.slots.length - co };
  }

  function ve() {
    var d = E.de, t = thongKe(), sua = d.sua_duoc && d.trang_thai !== 'DA_DUYET';
    $('#main').innerHTML =
      '<p><a href="#/de">← Đề kiểm tra</a></p>' +
      '<h1>' + esc(d.ten_de) + '</h1>' +
      '<p class="xam">' + esc(d.mon) + ' ' + esc(d.khoi) + ' · <b>Mã đề ' + esc(d.ma_de) + '</b>' + ' · Ma trận: <a href="#/ma-tran/' + esc(E.ma_tran.ma_tran_id) + '">' + esc(E.ma_tran.ten) + '</a> · ' +
        (d.trang_thai === 'DA_DUYET' ? '<span class="nhan la">Đã chốt</span>' : '<span class="nhan">Đang soạn</span>') + '</p>' +
      (E.bo.length > 1 ? theBo() : '') +
      '<section class="phan">' +
        '<p><span class="tien"><span style="width:' + Math.round(t.co / (t.tong || 1) * 100) + '%"></span></span>' +
        'Đã có <b>' + t.co + '/' + t.tong + '</b> câu · đã duyệt <b>' + t.duyet + '</b>' + (t.thieu ? ' · còn thiếu ' + t.thieu : '') + '</p>' +
        (sua ? '<div class="truong"><label for="e-gc">Yêu cầu thêm cho trợ lý AI (không bắt buộc)</label><textarea id="e-gc" rows="2" maxlength="1000" placeholder="Ví dụ: tình huống gắn với trường học; đoạn mã ngắn, dễ đọc">' + esc(E.ghiChu || '') + '</textarea></div>' : '') +
        '<div class="hanh-dong">' +
          (sua && t.thieu ? '<button class="btn" data-e="sinh">Sinh các câu còn thiếu (' + t.thieu + ')</button>' : '') +
          (sua && t.co > t.duyet ? '<button class="btn phu" data-e="duyet-het">Duyệt tất cả câu</button>' : '') +
          '<button class="btn phu" data-e="gift"' + (t.co ? '' : ' disabled') + '>Xuất tệp GIFT cho Moodle</button>' +
          (coHinhMon() || demHinh(cauTheoThuTu()) ? '<button class="btn phu" data-e="xml"' + (t.co ? '' : ' disabled') + '>Xuất Moodle XML (kèm hình)</button>' : '') +
          '<button class="btn phu" data-e="hd-xml">Hướng dẫn đưa lên Moodle</button>' +
          '<button class="btn phu" data-e="word"' + (t.co ? '' : ' disabled') + '>Tải đề (Word .docx)</button>' +
          '<button class="btn phu" data-e="dapan"' + (t.co ? '' : ' disabled') + '>Tải đáp án (Word .docx)</button>' +
          '<label class="chon"><input type="checkbox" data-e="hien"' + (E.hienDapAn ? ' checked' : '') + '>Hiện đáp án</label>' +
          (E.bo.length > 1 ? '' : oThe()) +
        '</div>' +
        '<div id="e-tien" aria-live="polite"></div>' +
        '<div class="hanh-dong" style="margin-top:.6rem">' +
          (laDuyet() && d.trang_thai !== 'DA_DUYET' && t.co === t.tong && t.duyet === t.tong ? '<button class="btn" data-e="chot">Chốt đề</button>' : '') +
          (laDuyet() && d.trang_thai === 'DA_DUYET' ? '<button class="btn phu" data-e="mo">Mở lại để sửa</button>' : '') +
          (sua ? '<button class="btn do nho" data-e="xoa-de">Xóa đề</button>' : '') +
        '</div>' +
      '</section>' +
      '<article class="giay-de' + (E.hienDapAn ? ' hien-da' : '') + '" id="giay">' + giayDe(sua) + '</article>';
    $('#main').onclick = bam;
    $('#main').onchange = function (ev) {
      var k = ev.target.getAttribute('data-e');
      if (k === 'hien') { E.hienDapAn = ev.target.checked; $('#giay').classList.toggle('hien-da', E.hienDapAn); }
      if (k === 'h-sohoa' || k === 'h-up') chonTepHinh(ev.target);
      if (k === 'nh-up') nhanhTep(ev.target);
      if (k === 'the') {
        KT.store.pset('kt_gift_the', ev.target.checked ? '1' : '0');
        KT.toast(ev.target.checked ? 'Tệp GIFT sẽ kèm mức độ và chủ đề (thẻ lọc trong Moodle).' : 'Tệp GIFT sẽ chỉ có tên câu đơn giản, không kèm mức độ, chủ đề.');
      }
    };
    veCongThuc($('#giay'));
    veHinh($('#giay'));
  }

  /* Thanh chọn mã đề trong bộ và các việc làm cho cả bộ. */
  function theBo() {
    var tong = E.slots.length, coNay = thongKe().co;
    var thieu = E.bo.reduce(function (a, x) { return a + (x.trang_thai === 'DA_DUYET' ? 0 : Math.max(0, tong - (x.de_id === E.de.de_id ? coNay : x.so_cau))); }, 0);
    var sua = E.bo.some(function (x) { return x.sua_duoc && x.trang_thai !== 'DA_DUYET'; });
    return '<section class="phan bo-de"><h2>Bộ ' + E.bo.length + ' mã đề</h2><div class="tab-ma" role="tablist">' +
      E.bo.map(function (x) {
        var nay = x.de_id === E.de.de_id, co = nay ? coNay : x.so_cau;
        return '<a role="tab" class="ma' + (nay ? ' dang' : '') + '" href="#/de/' + esc(x.de_id) + '"' + (nay ? ' aria-selected="true"' : '') + '>' +
          '<b>' + esc(x.ma_de) + '</b><small>' + (x.trang_thai === 'DA_DUYET' ? 'đã chốt' : co + '/' + tong + ' câu') + '</small></a>';
      }).join('') + '</div><div class="hanh-dong">' +
      (sua && thieu ? '<button class="btn" data-e="sinh-bo">Sinh câu còn thiếu cho cả bộ (' + thieu + ')</button>' : '') +
      '<button class="btn phu" data-e="gift-bo">Xuất GIFT cả bộ</button>' +
      (coHinhMon() || demHinh(cauTheoThuTu()) ? '<button class="btn phu" data-e="xml-bo">Xuất Moodle XML cả bộ (kèm hình)</button>' : '') +
      '<button class="btn phu" data-e="dapan-bo">Tải đáp án cả bộ (Word .docx)</button>' + oThe() + '</div></section>';
  }

  /* ---------- Trang đề như bản in ---------- */
  function dauDe() {
    var d = E.de, mt = E.ma_tran, nh = (KT.site && KT.site.nam_hoc) || '';
    if (en()) {
      var truong = boDau(String(KT.cfg.TEN_TRUONG || '').replace(/^\s*(trường\s+)?THPT\s*/i, '')).toUpperCase();
      var loaiEn = laHsg() ? 'MATHEMATICS AND SCIENCE COMPETITION<br>IN ENGLISH' : (mt.loai === 'GK' ? 'MID-TERM TEST' : (mt.loai === 'CK' ? 'END-OF-TERM TEST' : 'TEST'));
      return '<table class="dau-de"><tr><td><b>HAI PHONG DEPARTMENT OF<br>EDUCATION AND TRAINING</b><br><b>' + esc(truong ? truong + ' HIGH SCHOOL' : 'HIGH SCHOOL') + '</b><br>--------------------</td>' +
        '<td><b>' + loaiEn + (nh ? ', SCHOOL YEAR: ' + esc(nh.replace('-', ' – ')) : '') + '</b><br><b>SUBJECT: ' + esc(monEn(d.mon)) + (laHsg() ? '' : ' ' + esc(d.khoi)) + '</b><br>' +
        '<b>TEST CODE: ' + esc(d.ma_de) + '</b><br>Time allowance: ' + esc(mt.thoi_gian_phut) + ' minutes</td></tr></table>' +
        '<p class="ho-ten"><i>Full name: ............................................ Class: .............. Candidate number: ..............</i></p>';
    }
    var loai = mt.loai === 'GK' ? 'GIỮA' : 'CUỐI';
    return '<table class="dau-de"><tr><td><b>SỞ GD&amp;ĐT HẢI PHÒNG</b><br><b>' + esc(((KT.cfg.TEN_TRUONG || 'TRƯỜNG THPT')).toUpperCase().replace(/^THPT/, 'TRƯỜNG THPT')) + '</b><br>--------------------</td>' +
      '<td><b>ĐỀ KIỂM TRA ' + loai + ' HỌC KỲ</b><br><b>' + (nh ? 'NĂM HỌC ' + esc(nh) + ' | ' : '') + 'MÔN: ' + esc(String(d.mon).toUpperCase()) + ' ' + esc(d.khoi) + '</b><br>' +
      'Thời gian làm bài: ' + esc(mt.thoi_gian_phut) + ' phút | <b>MÃ ĐỀ: ' + esc(d.ma_de) + '</b></td></tr></table>' +
      '<p class="ho-ten"><i>Họ và tên thí sinh: ............................................ Lớp: .............. SBD: ..............</i></p>';
  }

  function giayDe(sua) {
    var h = dauDe();
    PHAN.forEach(function (ph) {
      var n = soPhan(ph.dang);
      if (!n) return;
      h += tieuDePhan(ph, n, false);
      E.slots.filter(function (s) { return s.dang === ph.dang; }).forEach(function (s) { h += theCau(s, sua); });
    });
    return h + '<p class="het"><b>' + (en() ? '--------------THE END--------------' : '----HẾT----') + '</b></p>';
  }
  var PHAN_EN = { MC: ['MULTIPLE-CHOICE QUESTIONS', 'Answer questions 1 to {n}. Choose only one correct option for each question.'],
    DS: ['TRUE/FALSE QUESTIONS', 'Answer questions 1 to {n}. For each statement a), b), c), d), choose True or False.'],
    TLN: ['SHORT-ANSWER QUESTIONS', 'Answer questions 1 to {n}.'], TL: ['ESSAY QUESTIONS', ''] };
  function tieuDePhan(ph, n, word) {
    if (en() && chiTracNghiem()) return '';
    var ten = en() ? 'PART ' + ph.so + '. ' + PHAN_EN[ph.dang][0] + ' (' + fmt(diemPhan(ph.dang)) + ' points)' : 'PHẦN ' + ph.so + '. ' + ph.ten + ' (' + fmt(diemPhan(ph.dang)) + ' điểm)';
    var huong = en() ? PHAN_EN[ph.dang][1].replace('{n}', n) : ph.huong(n);
    return word ? '<p style="margin:10pt 0 2pt"><b>' + esc(ten) + '</b></p>' + (huong ? '<p><i>' + esc(huong) + '</i></p>' : '')
      : '<h3 class="phan-de">' + esc(ten) + '</h3>' + (huong ? '<p class="huong"><i>' + esc(huong) + '</i></p>' : '');
  }

  function nhanMuc(s) {
    return s.dang === 'DS' ? s.y.map(function (m, i) { return 'abcdef'.charAt(i) + ':' + nganMuc(m); }).join(' ') : tenMuc(s.muc);
  }

  function theCau(s, sua) {
    var c = E.cau[s.id], meta;
    var vi = '<span class="vi-tri">' + esc(s.dang === 'DS' ? 'Câu ĐS ' + s.so : 'C' + s.so) + ' · ' + esc(s.noi_dung) + ' · ' + esc(nhanMuc(s)) + '</span>';
    if (!c) {
      return '<div class="cau trong" data-tt="' + esc(s.id) + '"><p><b>' + nhanCau(s.so) + '</b> <span class="xam">Chưa có câu hỏi.</span></p>' +
        '<div class="cau-meta">' + vi + (sua ? ' <button class="btn nho phu" data-e="sinh1" data-tt="' + esc(s.id) + '">Sinh câu này</button>' : '') + '</div></div>';
    }
    if (E.sua === s.id) return formSua(s, c);
    var q = c.q, st = TT_CAU[q.trang_thai] || [q.trang_thai, ''];
    meta = '<div class="cau-meta">' + vi + ' <span class="nhan ' + st[1] + '">' + esc(st[0]) + '</span>' +
      (sua ? ' <button class="btn nho phu" data-e="sua" data-tt="' + esc(s.id) + '">Sửa</button>' +
        ' <button class="btn nho phu" data-e="sinh1" data-tt="' + esc(s.id) + '">Sinh lại</button>' +
        (q.trang_thai !== 'DA_DUYET' ? ' <button class="btn nho" data-e="duyet1" data-tt="' + esc(s.id) + '">Duyệt</button>' : '') : '') +
      (q.giai_thich ? '<details class="giai"><summary>Giải thích</summary>' + rich(q.giai_thich) + '</details>' : '') + '</div>';
    var body = '<div class="cau-dau"><b>' + nhanCau(s.so) + '</b> ' + rich(q.noi_dung) + '</div>' + (q.hinh ? khungHinh(s.id) : '') +
      (sua && q.trang_thai !== 'DA_DUYET' && (coHinhMon() || q.hinh) ? thanhHinh(s.id, q) : '');
    if (q.dang === 'TN4') {
      var dai = Math.max.apply(null, q.lua_chon.map(function (x) { return plain(x).length; }));
      var cot = dai <= 24 ? 4 : (dai <= 52 ? 2 : 1);
      body += '<div class="pa pa' + cot + '">' + q.lua_chon.map(function (x, i) {
        var L = 'ABCD'.charAt(i);
        return '<div class="' + (L === q.dap_an ? 'dung' : '') + '"><b>' + L + '.</b> ' + rich(x) + '</div>';
      }).join('') + '</div>';
    } else if (q.dang === 'DUNGSAI') {
      body += '<div class="y-ds">' + q.lua_chon.map(function (x, i) {
        var dung = q.dap_an.charAt(i) === 'D';
        return '<div><b>' + 'abcd'.charAt(i) + ')</b> ' + rich(x) + ' <span class="da-ds ' + (dung ? 'd' : 's') + '">' + (dung ? (en() ? 'True' : 'Đúng') : (en() ? 'False' : 'Sai')) + '</span></div>';
      }).join('') + '</div>';
    } else {
      body += '<div class="da-khac"><b>Đáp án:</b> ' + rich(q.dap_an) + '</div>';
    }
    return '<div class="cau" data-tt="' + esc(s.id) + '">' + body + meta + '</div>';
  }

  function formSua(s, c) {
    var q = c.q, h = '<div class="cau sua" data-tt="' + esc(s.id) + '"><p><b>Sửa câu ' + s.so + '</b> <span class="xam">' + esc(s.noi_dung) + ' · ' + esc(nhanMuc(s)) + '</span></p>' +
      '<div class="truong"><label for="s-nd">Nội dung câu hỏi</label><textarea id="s-nd" rows="5">' + esc(q.noi_dung) + '</textarea>' +
      '<p class="goi-y">Đoạn mã đặt giữa hai dòng ``` . Công thức viết giữa hai dấu $, ví dụ $x^2$, $\\frac{a}{b}$, $\\sqrt{2}$.</p></div>' +
      (coHinhMon() || E.hinhTam ? khungSuaHinh() : '');
    if (q.dang === 'TN4') {
      h += q.lua_chon.map(function (x, i) { var L = 'ABCD'.charAt(i); return '<div class="truong"><label for="s-pa' + i + '">Phương án ' + L + '</label><input id="s-pa' + i + '" type="text" value="' + esc(x) + '"></div>'; }).join('') +
        '<div class="truong"><label for="s-da">Đáp án đúng</label><select id="s-da">' + 'ABCD'.split('').map(function (L) { return '<option' + (L === q.dap_an ? ' selected' : '') + '>' + L + '</option>'; }).join('') + '</select></div>';
    } else if (q.dang === 'DUNGSAI') {
      h += q.lua_chon.map(function (x, i) {
        var L = 'abcd'.charAt(i), dung = q.dap_an.charAt(i) === 'D';
        return '<div class="hang"><div class="truong" style="grid-column:span 3"><label for="s-pa' + i + '">Ý ' + L + ')</label><input id="s-pa' + i + '" type="text" value="' + esc(x) + '"></div>' +
          '<div class="truong"><label for="s-y' + i + '">Ý ' + L + ') là</label><select id="s-y' + i + '"><option value="D"' + (dung ? ' selected' : '') + '>Đúng</option><option value="S"' + (dung ? '' : ' selected') + '>Sai</option></select></div></div>';
      }).join('');
    } else {
      h += '<div class="truong"><label for="s-dak">Đáp án</label><textarea id="s-dak" rows="3">' + esc(q.dap_an) + '</textarea></div>';
    }
    h += '<div class="truong"><label for="s-gt">Giải thích (không bắt buộc)</label><textarea id="s-gt" rows="2">' + esc(q.giai_thich) + '</textarea></div>' +
      '<div class="hanh-dong"><button class="btn" data-e="luu" data-tt="' + esc(s.id) + '">Lưu</button>' +
      '<button class="btn phu" data-e="luu-duyet" data-tt="' + esc(s.id) + '">Lưu và duyệt</button>' +
      '<button class="btn phu" data-e="huy">Hủy</button></div></div>';
    return h;
  }

  /* ---------- Sự kiện ---------- */
  function bam(ev) {
    var b = ev.target.closest && ev.target.closest('[data-e]'); if (!b || b.tagName === 'INPUT') return;
    var a = b.getAttribute('data-e'), tt = b.getAttribute('data-tt');
    if (E.dangSinh && ['sinh', 'sinh1', 'sinh-bo', 'duyet-het', 'xoa-de', 'gift-bo', 'dapan-bo', 'xml-bo'].indexOf(a) !== -1) { KT.toast('Trợ lý AI đang viết, hãy chờ xong lượt này.', 'err'); return; }
    if (a === 'sinh') return sinh(E.slots.filter(function (s) { return !E.cau[s.id]; }), b);
    if (a === 'sinh1') {
      if (E.cau[tt] && !window.confirm('Câu hiện tại sẽ được thay bằng câu mới. Tiếp tục?')) return;
      return sinh(E.slots.filter(function (s) { return s.id === tt; }), b);
    }
    if (a === 'sua') { E.sua = tt; E.hinhTam = E.cau[tt].q.hinh || null; return veLai(); }
    if (a === 'huy') { E.sua = null; E.hinhTam = null; return veLai(); }
    if (/^h-/.test(a)) return suKienHinh(a, b);
    if (/^nh-/.test(a)) return nhanhHinh(a, tt, b);
    if (a === 'hd-xml') return moHuongDan('xml');
    if (a === 'hd-gift') return moHuongDan('gift');
    if (a === 'luu' || a === 'luu-duyet') return luu(tt, a === 'luu-duyet', b);
    if (a === 'duyet1') return duyet([E.cau[tt].cau_id], b);
    if (a === 'duyet-het') return duyet(Object.keys(E.cau).map(function (k) { return E.cau[k]; }).filter(function (c) { return c.q.trang_thai !== 'DA_DUYET'; }).map(function (c) { return c.cau_id; }), b);
    if (a === 'gift') return xuatGift();
    if (a === 'sinh-bo') return sinhBo(b);
    if (a === 'gift-bo') return xuatBo('gift', b);
    if (a === 'dapan-bo') return xuatBo('dapan', b);
    if (a === 'word') return xuatWord(false, b);
    if (a === 'dapan') return xuatWord(true, b);
    if (a === 'xml') return xuatXml(b);
    if (a === 'xml-bo') return xuatBo('xml', b);
    if (a === 'chot' || a === 'mo') return trangThai(a === 'chot' ? 'DA_DUYET' : 'NHAP', b);
    if (a === 'xoa-de') return xoaDe(b);
  }
  function veLai() { var y = window.scrollY; ve(); window.scrollTo(0, y); }

  function sinh(ds, btn, xong) {
    if (!ds.length) { if (xong) xong(0, [], false); return; }
    var gc = $('#e-gc') ? $('#e-gc').value.trim() : '';
    E.ghiChu = gc;
    var lo = [], mc = ds.filter(function (s) { return s.dang !== 'DS'; }), dsy = ds.filter(function (s) { return s.dang === 'DS'; });
    for (var i = 0; i < mc.length; i += LO_MC) lo.push(mc.slice(i, i + LO_MC));
    for (var j = 0; j < dsy.length; j += LO_DS) lo.push(dsy.slice(j, j + LO_DS));
    E.dangSinh = true; ui().busy(btn, true, 'Trợ lý đang viết…');
    var loi = [], tao = 0, k = 0, dung = false, hongLienTiep = 0;
    var t0 = 0, dongHo = null;
    function tien(msg) {
      t0 = Date.now(); clearInterval(dongHo);
      var ve1 = function () { var el = $('#e-tien'); if (el) el.innerHTML = '<p class="xam" role="status"><span class="quay-nho"></span> ' + esc(msg) + ' (' + Math.round((Date.now() - t0) / 1000) + ' giây)</p>'; };
      ve1(); dongHo = setInterval(ve1, 1000);
    }
    // Hai lượt liền không viết được câu nào: dừng để thầy cô xem lỗi, không quay mãi.
    function dungNeuHong() {
      if (hongLienTiep < 2 || dung) return;
      k = lo.length; dung = true;
      loi.push('Đã dừng sau 2 lượt liền không viết được câu. Quản trị chạy hàm kiemTraSinhCau trong Apps Script và xem trang tính Logs (dòng AI_SINH_DE_LOI) để biết nguyên nhân.');
    }
    function tiep() {
      if (k >= lo.length) {
        clearInterval(dongHo); E.dangSinh = false;
        if (xong) return xong(tao, loi, dung);
        veLai();
        KT.toast('Đã viết ' + tao + '/' + ds.length + ' câu. Thầy cô đọc kỹ, sửa nếu cần rồi bấm Duyệt.');
        if (loi.length) { var el = $('#e-tien'); if (el) el.innerHTML = '<div class="chu-y">Một số vị trí chưa có câu, bấm “Sinh câu này” để thử lại:<br>' + loi.slice(0, 8).map(esc).join('<br>') + '</div>'; }
        return;
      }
      var b = lo[k++];
      tien((E.bo.length > 1 ? 'Mã ' + E.de.ma_de + ' · ' : '') + 'Lượt ' + k + '/' + lo.length + ': đang viết ' + b.map(function (s) { return s.dang === 'DS' ? 'câu đúng/sai ' + s.so : 'câu ' + s.so; }).join(', ') + '…');
      KT.api('api_genExamSlots', [{ de_id: E.de.de_id, ghi_chu: gc, slots: b.map(function (s) { return { dang: s.dang, so: s.so, row: s.row, muc: s.muc, y: s.y }; }) }], { retries: 0, timeoutMs: 330000 })
        .then(function (r) {
          tao += r.tao; loi = loi.concat(r.bo_qua || []);
          hongLienTiep = r.tao ? 0 : hongLienTiep + 1;
          dungNeuHong();
          r.cau.forEach(function (c) { E.cau[c.thu_tu] = c; });
          var y = window.scrollY; ve(); window.scrollTo(0, y);
          ['[data-e=sinh]', '[data-e=sinh-bo]'].forEach(function (q) { var nb = $(q); if (nb) ui().busy(nb, true, 'Trợ lý đang viết…'); });
          tiep();
        })
        .catch(function (e) {
          if (e.kind === 'AUTH') { clearInterval(dongHo); E.dangSinh = false; return ui().fail(e); }
          if (/quá lâu|bị Google dừng/.test(e.message) && b.length > 1) {
            KT.toast('Lượt ' + k + ' quá lâu, đang chia nhỏ để viết lại…', 'err');
            var nua = Math.ceil(b.length / 2);
            lo.splice(k, 0, b.slice(0, nua), b.slice(nua));
            return tiep();
          }
          loi.push(b.map(function (s) { return s.id; }).join(', ') + ': ' + e.message);
          KT.toast('Lượt ' + k + ' chưa có câu: ' + e.message, 'err');
          hongLienTiep++;
          if (/giới hạn|nhiều yêu cầu|429|chưa phản hồi|hết lượt/i.test(e.message)) { k = lo.length; dung = true; }
          dungNeuHong();
          tiep();
        });
    }
    tiep();
  }

  /* Sinh lần lượt các mã đề trong bộ, mỗi mã các vị trí còn thiếu. */
  function sinhBo(btn) {
    var hang = E.bo.filter(function (x) { return x.sua_duoc && x.trang_thai !== 'DA_DUYET'; }).map(function (x) { return x.de_id; });
    var tong = 0, loiAll = [];
    function moTiep() {
      if (!hang.length) {
        veLai(); KT.toast('Đã viết ' + tong + ' câu cho cả bộ. Thầy cô đọc kỹ, sửa nếu cần rồi bấm Duyệt.');
        if (loiAll.length) { var el = $('#e-tien'); if (el) el.innerHTML = '<div class="chu-y">Một số vị trí chưa có câu:<br>' + loiAll.slice(0, 10).map(esc).join('<br>') + '</div>'; }
        return;
      }
      var id = hang.shift();
      var chay = function () {
        var thieu = E.slots.filter(function (s) { return !E.cau[s.id]; });
        var nb = $('[data-e=sinh-bo]') || btn;
        sinh(thieu, nb, function (tao, loi, dung) {
          tong += tao || 0; loiAll = loiAll.concat((loi || []).map(function (x) { return 'Mã ' + E.de.ma_de + ': ' + x; }));
          if (dung) hang = [];
          moTiep();
        });
      };
      if (id === E.de.de_id) chay(); else { history.replaceState(null, '', '#/de/' + id); moDe(id, chay); }
    }
    moTiep();
  }

  /* Xuất cho cả bộ: một tệp GIFT (mỗi mã một danh mục) hoặc một tệp Word đáp án các mã. */
  function xuatBo(loai, btn) {
    ui().busy(btn, true, 'Đang tải các mã đề…');
    var giu = E;
    Promise.all(E.bo.map(function (x) { return KT.api('api_getExam', [x.de_id]); })).then(function (rs) {
      var thieu = [], chua = [], phan = [], goi = [], soHinh = 0, khoiBo = [];
      rs.forEach(function (r) {
        E = { de: r.de, bo: giu.bo, ma_tran: r.ma_tran, cau: {}, slots: dungSlots(r.ma_tran) };
        r.cau.forEach(function (c) { if (c.q) E.cau[c.thu_tu] = c; });
        var t = thongKe(), ds = cauTheoThuTu();
        if (t.co < t.tong) thieu.push(r.de.ma_de);
        if (t.duyet < t.co) chua.push(r.de.ma_de);
        soHinh += demHinh(ds);
        goi.push({ ds: ds, de: r.de, en: en(), thang: thang() });
        phan.push(loai === 'gift' ? giftCua() : '');
        if (loai === 'dapan') khoiBo = khoiBo.concat(khoiDapAn(khoiBo.length > 0));
      });
      E = giu;
      if (thieu.length && !window.confirm('Mã ' + thieu.join(', ') + ' còn thiếu câu. Vẫn xuất các câu đang có?')) return ui().busy(btn, false);
      if (chua.length && !window.confirm('Mã ' + chua.join(', ') + ' còn câu chưa duyệt. Vẫn xuất?')) return ui().busy(btn, false);
      var d = E.de, ten = (d.mon + '_' + d.khoi + '_' + d.ten_de + '_bo_' + E.bo.length + '_ma').replace(/[^\wÀ-ỹ\- ]+/g, '').replace(/\s+/g, '_');
      if (loai === 'gift') {
        ui().busy(btn, false);
        if (soHinh && window.confirm('Bộ đề có ' + soHinh + ' câu kèm hình minh họa. Tệp GIFT không chứa được hình.\n\nBấm OK để tải Moodle XML cả bộ kèm hình (khuyên dùng).\nBấm Hủy để vẫn tải GIFT.')) return xuatBo('xml', $('[data-e=xml-bo]') || btn);
        taiTep(ten + '.gift.txt', 'text/plain', phan.join('\n\n'));
        KT.toast('Đã tải tệp GIFT cả bộ: mỗi mã đề là một danh mục riêng trong ngân hàng câu hỏi Moodle.');
        moHuongDan('gift');
        return;
      }
      if (loai === 'xml') {
        ui().busy(btn, true, 'Đang vẽ hình và đóng gói…');
        var xs = [];
        return goi.reduce(function (p, g) { return p.then(function () { return xmlCua(g.ds, g.de, g.en, g.thang).then(function (x) { xs.push(x); }); }); }, Promise.resolve()).then(function () {
          ui().busy(btn, false);
          taiTep(ten + '.moodle.xml', 'application/xml', boc(xs, d.ten_de + ', bộ ' + E.bo.length + ' mã đề'));
          KT.toast('Đã tải Moodle XML cả bộ kèm hình: mỗi mã đề một danh mục.');
          moHuongDan('xml');
        });
      }
      ui().busy(btn, true, 'Đang dựng tệp Word…');
      return KT.docx.tao(khoiBo, d.ten_de + ' – đáp án cả bộ').then(function (blob) {
        ui().busy(btn, false);
        taiBlob(ten + '_dap-an.docx', blob);
        KT.toast('Đã tải đáp án cả bộ (.docx), mỗi mã đề một trang.');
      });
    }).catch(function (e) { E = giu; ui().busy(btn, false); ui().fail(e); });
  }

  function giaTriSua(s, boHinh) {
    var q = E.cau[s].q, o = { cau_id: q.cau_id, mon: q.mon, khoi: q.khoi, chu_de: q.chu_de, muc_do: q.muc_do, dang: q.dang, dung_chung: q.dung_chung,
      noi_dung: $('#s-nd').value, giai_thich: $('#s-gt').value };
    if (q.dang === 'TN4') { o.lua_chon = [0, 1, 2, 3].map(function (i) { return $('#s-pa' + i).value; }); o.dap_an = $('#s-da').value; }
    else if (q.dang === 'DUNGSAI') { o.lua_chon = [0, 1, 2, 3].map(function (i) { return $('#s-pa' + i).value; }); o.dap_an = [0, 1, 2, 3].map(function (i) { return $('#s-y' + i).value; }).join(''); }
    else o.dap_an = $('#s-dak').value;
    if (!boHinh) o.hinh = E.hinhTam || null;
    return o;
  }
  function luu(tt, duyetLuon, btn) {
    var o = giaTriSua(tt); o.trang_thai = duyetLuon ? 'DA_DUYET' : 'AI_CHO_DUYET';
    ui().busy(btn, true, 'Đang lưu…');
    KT.api('api_saveQuestion', [o]).then(function (q) {
      E.cau[tt].q = q; E.sua = null; E.hinhTam = null; veLai(); KT.toast(duyetLuon ? 'Đã lưu và duyệt câu.' : 'Đã lưu câu.');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function duyet(ids, btn) {
    if (!ids.length) return;
    ui().busy(btn, true, 'Đang duyệt…');
    var lo = [];
    for (var i = 0; i < ids.length; i += 100) lo.push(ids.slice(i, i + 100));
    Promise.all(lo.map(function (x) { return KT.api('api_bulkQuestions', [x, 'CONFIRM']); })).then(function (rs) {
      var ok = 0, lyDo = [];
      rs.forEach(function (r) { ok += r.ok; lyDo = lyDo.concat(r.ly_do || []); });
      Object.keys(E.cau).forEach(function (k) { if (ids.indexOf(E.cau[k].cau_id) !== -1 && !lyDo.length) E.cau[k].q.trang_thai = 'DA_DUYET'; });
      if (lyDo.length) return moDe(E.de.de_id);
      veLai(); KT.toast('Đã duyệt ' + ok + ' câu.');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function trangThai(st, btn) {
    ui().busy(btn, true, 'Đang lưu…');
    KT.api('api_setExamStatus', [E.de.de_id, st]).then(function (d) {
      E.de.trang_thai = d.trang_thai; veLai(); KT.toast(st === 'DA_DUYET' ? 'Đã chốt đề.' : 'Đã mở lại đề để sửa.');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }
  function xoaDe(btn) {
    if (!window.confirm('Xóa đề “' + E.de.ten_de + '”? Các câu chưa duyệt của đề cũng bị xóa; câu đã duyệt vẫn giữ trong ngân hàng.')) return;
    ui().busy(btn, true, 'Đang xóa…');
    KT.api('api_deleteExam', [E.de.de_id]).then(function () { KT.toast('Đã xóa đề.'); location.hash = '#/de'; })
      .catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  /* ---------- Danh sách câu theo thứ tự đề ---------- */
  /* Xuất GIFT kèm mức độ, chủ đề (tên câu và thẻ để lọc trong ngân hàng Moodle). Mặc định bật, nhớ theo máy. */
  function coThe() { return KT.store.pget('kt_gift_the') !== '0'; }
  function oThe() {
    return '<label class="chon" title="Bật: tên câu và thẻ trong Moodle ghi mức độ, chủ đề để lọc khi chọn câu. Học sinh không nhìn thấy các thông tin này.">' +
      '<input type="checkbox" data-e="the"' + (coThe() ? ' checked' : '') + '>Kèm mức độ, chủ đề khi xuất GIFT và Moodle XML</label>';
  }
  function cauTheoThuTu() {
    return E.slots.map(function (s) { return { s: s, c: E.cau[s.id] }; }).filter(function (x) { return x.c; });
  }
  function tenTep(duoi) {
    return (E.de.mon + '_' + E.de.khoi + '_' + E.de.ten_de + '_MD' + E.de.ma_de).replace(/[^\wÀ-ỹ\- ]+/g, '').replace(/\s+/g, '_') + duoi;
  }
  function taiTep(ten, mime, nd) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([nd], { type: mime + ';charset=utf-8' }));
    a.download = ten; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- Tệp GIFT ---------- */
  var GIFT = KT.gift = {
    /* Thoát ký tự cho GIFT: dấu \ trước, rồi các ký tự đặc biệt ~ = # { } : */
    esc: function (s) { return String(s).replace(/\\/g, '\\\\').replace(/([~=#{}:])/g, '\\$1'); },
    /* Văn bản câu hỏi -> HTML an toàn: khối mã thành <pre>, công thức $…$ thành \(…\) cho bộ lọc MathJax của Moodle. */
    html: function (s) {
      var parts = KT.hinh.doiCe(s).split(/```[\w+-]*\n?([\s\S]*?)```/);
      return parts.map(function (p, i) {
        if (i % 2) return '<pre>' + esc(p.replace(/\n$/, '')) + '</pre>';
        var t = esc(p).replace(/\$\$([^$]+)\$\$/g, '\\[$1\\]').replace(/\$([^$\n]+)\$/g, '\\($1\\)').replace(/`([^`\n]+)`/g, '<code>$1</code>');
        t = t.replace(/^\n+|\n+$/g, '');
        return t ? '<p>' + t.replace(/\n/g, '<br>') + '</p>' : '';
      }).join('');
    },
    /* Một dòng GIFT không được để trống ở giữa câu (dòng trống ngăn cách các câu). */
    gon: function (s) { return String(s).replace(/\n\s*\n/g, '\n'); },
    tao: function (ds, opt) {
      var g = GIFT, out = ['// ' + opt.tieuDe + '. Tạo bởi ai.khaothihaian.vn.', ''];
      var goc = '$course$/top/' + opt.danhMuc, N = nhanXuat(opt);
      function dongThe(muc, cd) { var t = N.the(muc, cd); return t ? '// ' + t.map(function (x) { return '[tag:' + x + ']'; }).join(' ') : null; }
      var dangTruoc = '';
      ds.forEach(function (x) {
        var s = x.s, q = x.c.q, ten = N.ten(s, s.muc);
        if (s.dang !== 'DS' && dangTruoc !== s.dang) { out.push('$CATEGORY: ' + goc + '/' + N.phan[s.dang], ''); }
        dangTruoc = s.dang;
        var than = g.gon(g.esc(g.html(q.noi_dung) + hinhGift(q.hinh, opt.en)));
        if (q.dang === 'TN4') {
          out.push(dongThe(s.muc, s.chu_de), '::' + g.esc(ten) + '::[html]' + than + '{', q.lua_chon.map(function (o, i) {
            return ('ABCD'.charAt(i) === q.dap_an ? '=' : '~') + g.gon(g.esc(g.html(o).replace(/^<p>|<\/p>$/g, '')));
          }).join('\n'), '}', '');
        } else if (q.dang === 'DUNGSAI') {
          out.push('$CATEGORY: ' + goc + '/' + N.phan.DS + '/' + N.nhanQ + s.so, '');
          q.lua_chon.forEach(function (o, i) {
            var L = 'abcd'.charAt(i), mucY = (s.y && s.y[i]) || s.muc || 'HIEU';
            out.push(dongThe(mucY, s.chu_de), '::' + g.esc(N.ten(s, mucY, L)) + '::[html]' + than + g.gon(g.esc('<p><b>' + L + ')</b> ' + g.html(o).replace(/^<p>|<\/p>$/g, '') + '</p>')) +
              '{' + (q.dap_an.charAt(i) === 'D' ? 'T' : 'F') + '}', '');
          });
        } else if (q.dang === 'TLN') {
          out.push(dongThe(s.muc, s.chu_de), '::' + g.esc(ten) + '::[html]' + than + '{', String(q.dap_an).split('|').map(function (a) { return '=' + g.esc(a.trim()); }).join('\n'), '}', '');
        } else {
          out.push(dongThe(s.muc, s.chu_de), '::' + g.esc(ten) + '::[html]' + than + '{}', '');
        }
      });
      return out.filter(function (l) { return l !== null; }).join('\n');
    }
  };

  /* Tên câu và thẻ Moodle dùng chung cho GIFT và Moodle XML. */
  function nhanXuat(opt) {
    var phan = { MC: 'Phần I - Trắc nghiệm', DS: 'Phần II - Đúng sai', TLN: 'Phần III - Trả lời ngắn', TL: 'Phần IV - Tự luận' };
    var nhanQ = opt.en ? 'Question ' : 'Câu ';
    // Tên mức luôn bằng tiếng Việt (để thầy cô lọc trong ngân hàng Moodle), theo thang của ma trận.
    var MUC = window.KTSolver.tenMuc(opt.thang || '');
    var KY = { MC: 'C', DS: 'ĐS', TLN: 'TLN', TL: 'TL' }, kemThe = opt.coThe !== false;
    // Thẻ (tag) Moodle: tối đa 50 ký tự, không chứa [ ] , hay xuống dòng.
    function sach(t) { return String(t || '').replace(/[\[\],\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 50).trim(); }
    return {
      phan: phan, nhanQ: nhanQ,
      the: function (muc, cd) { return kemThe ? [MUC[muc], sach(cd)].filter(Boolean).map(sach) : null; },
      ten: function (s, muc, y) {
        if (!kemThe) return phan[s.dang] + ' - ' + nhanQ + (s.so < 10 ? '0' : '') + s.so + (y || '');
        var cd = sach(s.chu_de);
        return KY[s.dang] + (s.so < 10 ? '0' : '') + s.so + (y || '') + ' · ' + MUC[muc] + (cd ? ' · ' + cd : '');
      }
    };
  }
  /* GIFT không chứa được ảnh: bảng số liệu đưa vào dạng bảng HTML, hình khác để lại lời nhắc dùng Moodle XML. */
  function hinhGift(h, laEn) {
    if (!h) return '';
    if (h.loai === 'bang') return KT.hinh.bangHtml(h);
    return '<p><i>' + (laEn ? '[This question has a figure: import the Moodle XML file to include it.]' : '[Câu có hình minh họa: hãy nhập tệp Moodle XML để có hình.]') + '</i></p>';
  }
  function demHinh(ds) { return ds.filter(function (x) { return x.c.q.hinh && x.c.q.hinh.loai !== 'bang'; }).length; }

  function giftCua() {
    var d = E.de;
    return GIFT.tao(cauTheoThuTu(), { en: en(), thang: thang(), tieuDe: d.ten_de + ', mã đề ' + d.ma_de, danhMuc: danhMucCua(d), coThe: coThe() });
  }
  function danhMucCua(d) { return (d.mon + ' ' + d.khoi).replace(/[:/\\]/g, ' ') + '/' + d.ten_de.replace(/[:/\\]/g, ' ') + '/Mã đề ' + d.ma_de; }
  function xuatGift() {
    var t = thongKe(), n = demHinh(cauTheoThuTu());
    if (t.co < t.tong && !window.confirm('Đề còn thiếu ' + (t.tong - t.co) + ' câu. Vẫn xuất các câu đang có?')) return;
    if (t.duyet < t.co && !window.confirm('Có ' + (t.co - t.duyet) + ' câu chưa duyệt. Vẫn xuất?')) return;
    if (n && window.confirm('Đề có ' + n + ' câu kèm hình minh họa. Tệp GIFT không chứa được hình.\n\nBấm OK để tải tệp Moodle XML kèm hình (khuyên dùng).\nBấm Hủy để vẫn tải GIFT (các câu có hình sẽ thiếu hình).')) return xuatXml($('[data-e=xml]'));
    taiTep(tenTep('.gift.txt'), 'text/plain', giftCua());
    KT.toast('Đã tải tệp GIFT' + (coThe() ? ' (kèm mức độ, chủ đề)' : '') + '.');
    moHuongDan('gift');
  }

  /* ---------- Moodle XML: chứa được ảnh (hình minh họa đi kèm từng câu dưới dạng tệp PNG) ---------- */
  function cdata(s) { return '<![CDATA[' + String(s == null ? '' : s).replace(/\]\]>/g, ']]]]><![CDATA[>') + ']]>'; }
  function xesc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  /* Vẽ mọi hình của danh sách câu thành ảnh. Trả về { cau_id: {html} | {b64, duoi, w, h} }. */
  function anhChoHinh(ds) {
    var can = ds.filter(function (x) { return x.c.q.hinh; });
    var ids = can.filter(function (x) { return x.c.q.hinh.loai === 'anh'; }).map(function (x) { return x.c.q.hinh.anh_id; });
    return napAnh(ids).then(function () {
      var out = {};
      return can.reduce(function (p, x) {
        return p.then(function () {
          var h = x.c.q.hinh;
          return KT.hinh.ve(h).then(function (r) {
            if (r.html) { out[x.c.cau_id] = { html: r.html }; return; }
            if (r.svg) return KT.hinh.png(r.svg, r.w, r.h, 2).then(function (d) { out[x.c.cau_id] = { b64: d.split(',')[1], duoi: 'png', w: Math.round(r.w), h: Math.round(r.h) }; });
            var d = ANH[r.anh_id];
            if (!d) throw new Error('Chưa tải được ảnh minh họa của câu ' + x.s.so + '.');
            return kichThuocAnh(d).then(function (k) {
              var w = Math.min(k.w, r.rong || 360), m = /^data:image\/(\w+);base64,(.*)$/.exec(d);
              out[x.c.cau_id] = { b64: m[2], duoi: m[1] === 'jpeg' ? 'jpg' : m[1], w: w, h: Math.round(k.h * w / (k.w || 1)) };
            });
          });
        });
      }, Promise.resolve()).then(function () { return out; });
    });
  }
  function kichThuocAnh(d) {
    return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok({ w: i.naturalWidth || 360, h: i.naturalHeight || 240 }); }; i.onerror = function () { ok({ w: 360, h: 240 }); }; i.src = d; });
  }
  function xmlCau(ds, opt, anh) {
    var N = nhanXuat(opt), goc = '$course$/top/' + opt.danhMuc, out = [], dangTruoc = '', g = GIFT;
    function danhMuc(ten) { out.push('  <question type="category"><category><text>' + xesc(goc + '/' + ten) + '</text></category><info format="html"><text></text></info></question>'); }
    function tags(muc, cd) { var t = N.the(muc, cd); return t ? '    <tags>' + t.map(function (x) { return '<tag><text>' + xesc(x) + '</text></tag>'; }).join('') + '</tags>\n' : ''; }
    function thanCau(x, them, ten) {
      var q = x.c.q, a = anh[x.c.cau_id], html = g.html(q.noi_dung), tep = '';
      if (a && a.html) html += a.html;
      else if (a) {
        var f = ten + '.' + a.duoi;
        html += '<p><img src="@@PLUGINFILE@@/' + encodeURIComponent(f) + '" alt="" width="' + a.w + '" height="' + a.h + '" style="max-width:100%;height:auto"></p>';
        tep = '<file name="' + xesc(f) + '" path="/" encoding="base64">' + a.b64 + '</file>';
      }
      return '    <questiontext format="html"><text>' + cdata(html + (them || '')) + '</text>' + tep + '</questiontext>\n';
    }
    function dau(loai, ten) {
      return '  <question type="' + loai + '">\n    <name><text>' + xesc(ten) + '</text></name>\n';
    }
    var chung = '    <generalfeedback format="html"><text></text></generalfeedback>\n    <defaultgrade>1</defaultgrade>\n    <penalty>0</penalty>\n    <hidden>0</hidden>\n';
    ds.forEach(function (x) {
      var s = x.s, q = x.c.q, ten = N.ten(s, s.muc), tep = 'hinh_' + String(opt.maDe || '') + '_' + s.id;
      if (s.dang !== 'DS' && dangTruoc !== s.dang) danhMuc(N.phan[s.dang]);
      dangTruoc = s.dang;
      if (q.dang === 'TN4') {
        out.push(dau('multichoice', ten) + thanCau(x, '', tep) + chung +
          '    <single>true</single>\n    <shuffleanswers>true</shuffleanswers>\n    <answernumbering>ABCD</answernumbering>\n' +
          q.lua_chon.map(function (o, i) {
            return '    <answer fraction="' + ('ABCD'.charAt(i) === q.dap_an ? 100 : 0) + '" format="html"><text>' + cdata(g.html(o).replace(/^<p>|<\/p>$/g, '')) + '</text><feedback format="html"><text></text></feedback></answer>\n';
          }).join('') + tags(s.muc, s.chu_de) + '  </question>');
      } else if (q.dang === 'DUNGSAI') {
        danhMuc(N.phan.DS + '/' + N.nhanQ + s.so);
        q.lua_chon.forEach(function (o, i) {
          var L = 'abcd'.charAt(i), mucY = (s.y && s.y[i]) || s.muc || 'HIEU', dung = q.dap_an.charAt(i) === 'D';
          out.push(dau('truefalse', N.ten(s, mucY, L)) + thanCau(x, '<p><b>' + L + ')</b> ' + g.html(o).replace(/^<p>|<\/p>$/g, '') + '</p>', tep + L) + chung +
            '    <answer fraction="' + (dung ? 100 : 0) + '" format="moodle_auto_format"><text>true</text><feedback format="html"><text></text></feedback></answer>\n' +
            '    <answer fraction="' + (dung ? 0 : 100) + '" format="moodle_auto_format"><text>false</text><feedback format="html"><text></text></feedback></answer>\n' +
            tags(mucY, s.chu_de) + '  </question>');
        });
      } else if (q.dang === 'TLN') {
        out.push(dau('shortanswer', ten) + thanCau(x, '', tep) + chung + '    <usecase>0</usecase>\n' +
          String(q.dap_an).split('|').map(function (a) { return '    <answer fraction="100" format="moodle_auto_format"><text>' + xesc(a.trim()) + '</text><feedback format="html"><text></text></feedback></answer>\n'; }).join('') +
          tags(s.muc, s.chu_de) + '  </question>');
      } else {
        out.push(dau('essay', ten) + thanCau(x, '', tep) + chung +
          '    <responseformat>editor</responseformat>\n    <responserequired>1</responserequired>\n    <responsefieldlines>15</responsefieldlines>\n    <attachments>0</attachments>\n' +
          '    <graderinfo format="html"><text>' + cdata(g.html(q.dap_an)) + '</text></graderinfo>\n    <responsetemplate format="html"><text></text></responsetemplate>\n' +
          tags(s.muc, s.chu_de) + '  </question>');
      }
    });
    return out.join('\n');
  }
  function boc(xmls, tieuDe) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' + xesc(tieuDe).replace(/--/g, '-') + '. Tạo bởi ai.khaothihaian.vn. -->\n<quiz>\n' + xmls.join('\n') + '\n</quiz>\n';
  }
  function xmlCua(ds, de, laEn, th) {
    return anhChoHinh(ds).then(function (anh) { return xmlCau(ds, { en: laEn, thang: th, danhMuc: danhMucCua(de), coThe: coThe(), maDe: de.ma_de }, anh); });
  }
  function xuatXml(btn) {
    var t = thongKe(), ds = cauTheoThuTu(), d = E.de;
    if (t.co < t.tong && !window.confirm('Đề còn thiếu ' + (t.tong - t.co) + ' câu. Vẫn xuất các câu đang có?')) return;
    if (t.duyet < t.co && !window.confirm('Có ' + (t.co - t.duyet) + ' câu chưa duyệt. Vẫn xuất?')) return;
    ui().busy(btn, true, 'Đang vẽ hình và đóng gói…');
    xmlCua(ds, d, en(), thang()).then(function (x) {
      ui().busy(btn, false);
      taiTep(tenTep('.moodle.xml'), 'application/xml', boc([x], d.ten_de + ', mã đề ' + d.ma_de));
      KT.toast('Đã tải tệp Moodle XML kèm hình.');
      moHuongDan('xml');
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

  /* ---------- Tệp Word (đề và đáp án) ---------- */
  /* ---------- Tệp Word .docx (công thức Word sửa được, hình nhúng) ---------- */
  function vb(s) { return KT.hinh.doiCe(s == null ? '' : String(s)); }
  function bangTuHinh(h) {
    var hang = [];
    if (Array.isArray(h.tieu_de_cot) && h.tieu_de_cot.length) hang.push(h.tieu_de_cot);
    (h.hang || []).forEach(function (r) { if (Array.isArray(r)) hang.push(r); });
    return { bang: hang.map(function (r) { return r.map(function (c) { return c && typeof c === 'object' ? { p: [{ t: String(c.v == null ? '' : c.v) }], gop_cot: c.gop_cot, gop_hang: c.gop_hang } : String(c == null ? '' : c); }); }), dau: !!(h.tieu_de_cot && h.tieu_de_cot.length), co: 11 };
  }
  function khoiDauDe() {
    var d = E.de, mt = E.ma_tran, nh = (KT.site && KT.site.nam_hoc) || '', k = [];
    var dong = function (t, dam) { return [{ t: t, b: dam !== false }]; };
    var trai, phai, ten;
    if (en()) {
      var truong = boDau(String(KT.cfg.TEN_TRUONG || '').replace(/^\s*(trường\s+)?THPT\s*/i, '')).toUpperCase();
      trai = [dong('HAI PHONG DEPARTMENT OF'), [{ br: true }], dong('EDUCATION AND TRAINING'), [{ br: true }], dong(truong ? truong + ' HIGH SCHOOL' : 'HIGH SCHOOL')];
      phai = [dong(laHsg() ? 'MATHEMATICS AND SCIENCE COMPETITION IN ENGLISH' : (mt.loai === 'GK' ? 'MID-TERM TEST' : (mt.loai === 'CK' ? 'END-OF-TERM TEST' : 'TEST'))),
        [{ br: true }], dong((nh ? 'SCHOOL YEAR: ' + nh.replace('-', ' – ') : '')), [{ br: true }], dong('SUBJECT: ' + monEn(d.mon) + (laHsg() ? '' : ' ' + d.khoi)),
        [{ br: true }], dong('TEST CODE: ' + d.ma_de), [{ br: true }], dong('Time allowance: ' + mt.thoi_gian_phut + ' minutes', false)];
      ten = 'Full name: ............................................ Class: .............. Candidate number: ..............';
    } else {
      trai = [dong('SỞ GD&ĐT HẢI PHÒNG'), [{ br: true }], dong(String(KT.cfg.TEN_TRUONG || 'TRƯỜNG THPT').toUpperCase().replace(/^THPT/, 'TRƯỜNG THPT'))];
      phai = [dong(laHsg() ? 'ĐỀ THI CHỌN HỌC SINH GIỎI' : 'ĐỀ KIỂM TRA ' + (mt.loai === 'GK' ? 'GIỮA' : 'CUỐI') + ' HỌC KỲ'), [{ br: true }],
        dong((nh ? 'NĂM HỌC ' + nh + ' | ' : '') + 'MÔN: ' + String(d.mon).toUpperCase() + ' ' + d.khoi), [{ br: true }],
        dong('Thời gian làm bài: ' + mt.thoi_gian_phut + ' phút | ', false).concat(dong('MÃ ĐỀ: ' + d.ma_de))];
      ten = 'Họ và tên thí sinh: ............................................ Lớp: .............. SBD: ..............';
    }
    var noi = function (ds) { return ds.reduce(function (a, b) { return a.concat(b); }, []); };
    k.push({ bang: [[{ p: noi(trai) }, { p: noi(phai) }]], vien: false, rong: [4, 6], co: 12 });
    k.push({ p: [{ t: ten, i: true }], truoc: 2, sau: 6 });
    return k;
  }
  function khoiCau(x, anh) {
    var s = x.s, q = x.c.q, k = KT.docx.tachVanBan(vb(q.noi_dung), [{ t: nhanCau(s.so) + ' ', b: true }]);
    k[0].truoc = 4; k[0].giuDong = true;
    var a = anh && anh[x.c.cau_id];
    if (a && a.html && q.hinh) k.push(bangTuHinh(q.hinh));
    else if (a && a.b64) { var w = Math.min(a.w, 380), h = Math.round(a.h * w / (a.w || 1)); k.push({ p: [{ anh: { b64: a.b64, duoi: a.duoi, w: w, h: h } }], canh: 'giua', sau: 2 }); }
    var pa = function (t, i, L) { return [{ t: L + ' ', b: true }].concat(KT.docx.trongDong(vb(plain(t)).replace(/\n/g, ' '))); };
    if (q.dang === 'TN4') {
      var dai = Math.max.apply(null, q.lua_chon.map(function (o) { return plain(o).length; }));
      var cot = dai <= 24 ? 4 : (dai <= 52 ? 2 : 1);
      for (var i = 0; i < 4; i += cot) {
        var ds = [];
        for (var j = i; j < i + cot; j++) { if (j > i) ds.push({ tab: true }); ds = ds.concat(pa(q.lua_chon[j], j, 'ABCD'.charAt(j) + '.')); }
        k.push({ p: ds, lui: 0.6, tab: cot === 4 ? [4.6, 8.6, 12.6] : cot === 2 ? [8.6] : [], sau: 1 });
      }
    } else if (q.dang === 'DUNGSAI') {
      q.lua_chon.forEach(function (t, i) { k.push({ p: pa(t, i, 'abcd'.charAt(i) + ')'), lui: 0.6, sau: 1 }); });
    }
    return k;
  }
  function khoiDe(anh) {
    var ds = cauTheoThuTu(), k = khoiDauDe();
    PHAN.forEach(function (ph) {
      var x = ds.filter(function (y) { return y.s.dang === ph.dang; });
      if (!x.length) return;
      if (!(en() && chiTracNghiem())) {
        var ten = en() ? 'PART ' + ph.so + '. ' + PHAN_EN[ph.dang][0] + ' (' + fmt(diemPhan(ph.dang)) + ' points)' : 'PHẦN ' + ph.so + '. ' + ph.ten + ' (' + fmt(diemPhan(ph.dang)) + ' điểm)';
        var huong = en() ? PHAN_EN[ph.dang][1].replace('{n}', soPhan(ph.dang)) : ph.huong(soPhan(ph.dang));
        k.push({ p: [{ t: ten, b: true }], truoc: 8, giuDong: true });
        if (huong) k.push({ p: [{ t: huong, i: true }], giuDong: true });
      }
      x.forEach(function (y) { k = k.concat(khoiCau(y, anh)); });
    });
    k.push({ p: [{ t: en() ? '--------------THE END--------------' : '----HẾT----', b: true }], canh: 'giua', truoc: 10 });
    return k;
  }
  function khoiDapAn(ngat) {
    var ds = cauTheoThuTu(), d = E.de, k = [];
    var L = en() ? { tieu: 'ANSWER KEY', mon: 'SUBJECT ' + monEn(d.mon), ma: 'TEST CODE', cau: 'Question', da: 'Answer', moi: 'Each correct answer scores ', diem: ' points.', d: 'True', s: 'False', gt: 'EXPLANATIONS (for review)' }
      : { tieu: 'ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM', mon: 'MÔN ' + String(d.mon).toUpperCase() + ' ' + d.khoi, ma: 'MÃ ĐỀ', cau: 'Câu', da: 'Đáp án', moi: 'Mỗi câu trả lời đúng được ', diem: ' điểm.', d: 'Đúng', s: 'Sai', gt: 'GIẢI THÍCH ĐÁP ÁN (dùng khi chữa bài)' };
    k.push({ p: [{ t: L.tieu, b: true }], canh: 'giua', ngatTrang: !!ngat });
    k.push({ p: [{ t: d.ten_de + ' | ' + L.mon + ' | ' + L.ma + ' ' + d.ma_de, b: true }], canh: 'giua', sau: 6 });
    var mc = ds.filter(function (y) { return y.s.dang === 'MC'; });
    if (mc.length) {
      k.push({ p: [{ t: (en() ? '' : 'PHẦN I. ') + L.moi + fmt(E.ma_tran.cfg.mc.u) + L.diem }] });
      var rows = [];
      for (var i = 0; i < mc.length; i += 10) {
        var r = mc.slice(i, i + 10);
        while (r.length < 10) r.push(null);
        rows.push([L.cau].concat(r.map(function (y) { return y ? String(y.s.so) : ''; })));
        rows.push([{ p: [{ t: L.da, b: true }] }].concat(r.map(function (y) { return y ? { p: [{ t: y.c.q.dap_an, b: true }] } : ''; })));
      }
      k.push({ bang: rows, rong: [2].concat([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]), co: 11 });
    }
    var dsy = ds.filter(function (y) { return y.s.dang === 'DS'; });
    if (dsy.length) {
      k.push({ p: [{ t: en() ? 'TRUE/FALSE: 1 correct statement 0.1 point; 2: 0.25; 3: 0.5; 4: 1 point.' : 'PHẦN II. Điểm tối đa mỗi câu là 1 điểm: chọn đúng 1 ý được 0,1 điểm; 2 ý được 0,25 điểm; 3 ý được 0,5 điểm; cả 4 ý được 1 điểm.' }], truoc: 6 });
      k.push({ bang: [[L.cau, 'a)', 'b)', 'c)', 'd)']].concat(dsy.map(function (y) { return [String(y.s.so)].concat(y.c.q.dap_an.split('').map(function (c) { return c === 'D' ? L.d : L.s; })); })), dau: true, co: 11 });
    }
    var khac = ds.filter(function (y) { return y.s.dang === 'TLN' || y.s.dang === 'TL'; });
    if (khac.length) {
      k.push({ p: [{ t: en() ? 'SHORT-ANSWER AND ESSAY QUESTIONS' : 'PHẦN TRẢ LỜI NGẮN, TỰ LUẬN', b: true }], truoc: 6 });
      khac.forEach(function (y) { k = k.concat(KT.docx.tachVanBan(vb(y.s.dang === 'TLN' ? String(y.c.q.dap_an).split('|')[0] : y.c.q.dap_an), [{ t: (en() ? 'Question ' : 'Câu ') + y.s.so + ': ', b: true }])); });
    }
    var gt = ds.filter(function (y) { return y.c.q.giai_thich; });
    if (gt.length) {
      k.push({ p: [{ t: L.gt, b: true }], truoc: 8 });
      gt.forEach(function (y) { k = k.concat(KT.docx.tachVanBan(vb(y.c.q.giai_thich), [{ t: (y.s.dang === 'DS' ? (en() ? 'True/False ' : 'Câu ĐS ') : (en() ? 'Question ' : 'Câu ')) + y.s.so + ': ', b: true }])); });
    }
    return k;
  }
  function taiBlob(ten, blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = ten; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  function xuatWord(dapAn, btn) {
    var ds = cauTheoThuTu(), d = E.de;
    ui().busy(btn, true, 'Đang dựng tệp Word…');
    (dapAn ? Promise.resolve({}) : anhChoHinh(ds)).then(function (anh) {
      return KT.docx.tao(dapAn ? khoiDapAn() : khoiDe(anh), d.ten_de + ' – mã ' + d.ma_de);
    }).then(function (blob) {
      ui().busy(btn, false);
      taiBlob(tenTep(dapAn ? '_dap-an.docx' : '.docx'), blob);
      KT.toast('Đã tải tệp Word (.docx)' + (blob.coCongThucWord ? ', công thức là công thức Word sửa được.' : '. Chưa tải được bộ đổi công thức nên công thức để ở dạng chữ.'));
    }).catch(function (e) { ui().busy(btn, false); ui().fail(e); });
  }

})();
