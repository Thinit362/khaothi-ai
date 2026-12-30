/* Giai đoạn E1: đăng nhập, xin quyền, duyệt người dùng, cài đặt trợ lý AI, trang chủ. */
(function () {
  'use strict';
  var KT = window.KT, esc = KT.esc, $ = KT.$, CFG = KT.cfg;
  var app = document.getElementById('app');
  var S = { boot: null, overview: null, pending: [], users: [] };

  var VAI_TRO = { ADMIN: 'Quản trị', BGH: 'Ban giám hiệu', TOTRUONG: 'Tổ trưởng (kiểm duyệt)', GIAOVIEN: 'Giáo viên' };
  var TRANG_THAI = { ACTIVE: ['Đang dùng', 'la'], PENDING: ['Chờ duyệt', 'vang'], LOCKED: ['Đã khóa', 'do'], REJECTED: ['Đã từ chối', 'do'] };

  /* ---------- Tiện ích hiển thị ---------- */
  function render(html) { app.innerHTML = html; window.scrollTo(0, 0); var h = app.querySelector('h1'); if (h) { h.setAttribute('tabindex', '-1'); } }
  function loading(msg) { render('<div class="tai" role="status"><div class="quay"></div><p>' + esc(msg || 'Đang tải…') + '</p></div>'); }
  function busyBtn(btn, on, text) {
    if (!btn) return;
    if (on) { btn.dataset.old = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="quay"></span> ' + esc(text || 'Đang xử lý…'); }
    else { btn.disabled = false; if (btn.dataset.old != null) btn.innerHTML = btn.dataset.old; }
  }
  function fail(e) {
    if (e && e.kind === 'AUTH') { signOut('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'); return; }
    KT.toast((e && e.message) || 'Có lỗi xảy ra. Hãy thử lại.', 'err');
  }
  KT.onBusy = function (n, max) { KT.toast('Hệ thống đang đông, đang thử lại (' + n + '/' + max + ')…', 'ok'); };

  /* ---------- Đăng nhập ---------- */
  function showLogin(msg) {
    render(
      '<main class="dn" id="main">' +
        '<section class="dn-trai">' +
          '<span class="ten-truong">' + esc(CFG.TEN_TRUONG || '') + '</span>' +
          '<h1>Soạn đề kiểm tra cùng trợ lý AI</h1>' +
          '<p>Lập ma trận, soạn câu hỏi, nhờ trợ lý AI gợi ý và để tổ chuyên môn duyệt. Câu hỏi đã duyệt được chuyển thành tệp để đưa vào hệ thống thi Moodle.</p>' +
          '<p class="xam">Học sinh làm bài tại <a href="' + esc(CFG.MOODLE_URL || '#') + '">' + esc((CFG.MOODLE_URL || '').replace('https://', '')) + '</a>.</p>' +
        '</section>' +
        '<section class="dn-phai"><div class="the">' +
          '<h2>Đăng nhập</h2>' +
          '<p>Dùng tài khoản Google của bạn. Giáo viên nên dùng email dạng <strong>tên@haiphong.edu.vn</strong>.</p>' +
          (msg ? '<div class="chu-y" role="alert">' + esc(msg) + '</div>' : '') +
          '<div id="gbtn" class="dn-nut"></div>' +
          '<p class="chan">Chưa có quyền? Sau khi đăng nhập bạn sẽ thấy nút gửi yêu cầu cho quản trị duyệt.</p>' +
        '</div></section>' +
      '</main>');
    KT.whenGoogle().then(function (gid) {
      gid.initialize({ client_id: CFG.CLIENT_ID, callback: onCredential, auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_prompt: true });
      gid.renderButton($('#gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular', locale: 'vi', width: 300 });
    }).catch(function (e) {
      var b = $('#gbtn'); if (b) b.innerHTML = '<div class="chu-y do" role="alert">' + esc(e.message) + ' Hãy tải lại trang hoặc kiểm tra mạng.</div>';
    });
  }

  function onCredential(resp) {
    if (!resp || !resp.credential) { KT.toast('Không đăng nhập được. Hãy thử lại.', 'err'); return; }
    KT.auth.setToken(resp.credential);
    loadBoot();
  }

  function signOut(msg) {
    KT.auth.clear();
    S.boot = null;
    KT.whenGoogle(3000).then(function (g) { g.disableAutoSelect(); }, function () {});
    showLogin(msg);
  }

  function loadBoot() {
    loading('Đang kiểm tra tài khoản…');
    KT.api('api_bootstrap', []).then(function (b) {
      S.boot = b;
      KT.me = b.user || null; KT.site = b.site || {}; KT.perms = b.perms || [];
      if (b.state === 'READY') return enter();
      if (b.state === 'UNKNOWN') return showRegister();
      if (b.state === 'PENDING') return showStatus('Yêu cầu của bạn đang chờ duyệt',
        'Quản trị sẽ xem và duyệt yêu cầu. Khi được duyệt, bạn đăng nhập lại là dùng được. Nếu cần gấp, hãy nhắn cho quản trị hệ thống.', 'vang');
      if (b.state === 'LOCKED') return showStatus('Tài khoản đang bị khóa',
        'Hãy liên hệ quản trị hệ thống để được mở khóa.', 'do');
      showStatus('Chưa xác định được tài khoản', 'Hãy đăng xuất rồi đăng nhập lại.', 'do');
    }).catch(function (e) {
      if (e.kind === 'AUTH') return signOut(e.message);
      showStatus('Chưa kết nối được hệ thống', (e.message || '') + ' Bạn bấm "Thử lại" hoặc tải lại trang.', 'do', true);
    });
  }

  function who() {
    var p = KT.auth.profile() || {};
    return { email: p.email || (S.boot && S.boot.email) || '', name: p.name || '', pic: p.picture || '' };
  }

  function showStatus(title, text, tone, retry) {
    var w = who();
    render(
      '<main class="dn" id="main"><section class="dn-trai"><span class="ten-truong">' + esc(CFG.TEN_TRUONG || '') + '</span>' +
      '<h1>Soạn đề kiểm tra cùng trợ lý AI</h1></section>' +
      '<section class="dn-phai"><div class="the"><h2>' + esc(title) + '</h2>' +
      '<div class="chu-y ' + (tone === 'do' ? 'do' : '') + '">' + esc(text) + '</div>' +
      '<p class="xam">Đang đăng nhập: ' + esc(w.email) + '</p>' +
      '<div class="hanh-dong">' + (retry ? '<button class="btn" data-act="retry">Thử lại</button>' : '') +
      '<button class="btn phu" data-act="out">Đăng nhập tài khoản khác</button></div></div></section></main>');
  }

  /* ---------- Xin quyền ---------- */
  function showRegister() {
    var b = S.boot, w = who();
    if (!b.canRegisterTeacher) {
      return showStatus('Tài khoản này chưa được cấp quyền',
        'Chỉ tài khoản @' + b.teacherDomain + ' mới tự gửi yêu cầu được. Bạn hãy đăng nhập bằng email @' + b.teacherDomain +
        ', hoặc nhờ quản trị thêm email này (' + b.email + ') vào danh sách.', 'vang');
    }
    render(
      '<main class="dn" id="main"><section class="dn-trai"><span class="ten-truong">' + esc(CFG.TEN_TRUONG || '') + '</span>' +
      '<h1>Gửi yêu cầu sử dụng</h1><p>Điền hai ô dưới đây. Quản trị sẽ duyệt, thường trong ngày.</p></section>' +
      '<section class="dn-phai"><div class="the"><form id="fdk" novalidate>' +
        '<div class="truong"><label for="ht">Họ và tên</label><input id="ht" type="text" autocomplete="name" maxlength="80" value="' + esc(w.name) + '" required></div>' +
        '<div class="truong"><label for="gc">Đơn vị, chức vụ</label><input id="gc" type="text" maxlength="120" placeholder="Ví dụ: Giáo viên Tin học, THPT Hải An" required>' +
        '<p class="goi-y">Ví dụ: Tổ trưởng Tổ Toán – Tin, THPT Hải An.</p></div>' +
        '<p class="xam">Tài khoản: ' + esc(b.email) + '</p>' +
        '<div class="hanh-dong"><button class="btn" type="submit">Gửi yêu cầu</button><button type="button" class="btn phu" data-act="out">Đăng nhập tài khoản khác</button></div>' +
      '</form></div></section></main>');
    $('#fdk').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var ht = $('#ht').value.trim(), gc = $('#gc').value.trim();
      if (ht.length < 2) { KT.toast('Bạn chưa nhập họ và tên.', 'err'); $('#ht').focus(); return; }
      if (gc.length < 2) { KT.toast('Bạn chưa ghi đơn vị, chức vụ.', 'err'); $('#gc').focus(); return; }
      var btn = $('button[type=submit]', ev.target); busyBtn(btn, true, 'Đang gửi…');
      KT.api('api_registerTeacher', [{ ho_ten: ht, ghi_chu: gc }]).then(function () {
        S.boot = { state: 'PENDING', email: b.email };
        showStatus('Đã gửi yêu cầu', 'Quản trị sẽ xem và duyệt. Khi được duyệt, bạn đăng nhập lại là dùng được.', 'la');
      }).catch(function (e) { busyBtn(btn, false); fail(e); });
    });
  }

  /* ---------- Khung chính sau đăng nhập ---------- */
  function isStaff() { var r = S.boot && S.boot.user && S.boot.user.vai_tro; return r === 'ADMIN' || r === 'BGH' || r === 'TOTRUONG' || r === 'GIAOVIEN'; }
  function isBgh() { return S.boot && S.boot.user && S.boot.user.vai_tro === 'BGH'; }
  function isAdmin() { return S.boot && S.boot.user && S.boot.user.vai_tro === 'ADMIN'; }

  function enter() {
    if (!isStaff()) {
      var r = S.boot.user.vai_tro;
      return showStatus(r === 'HOCSINH' ? 'Trang này dành cho giáo viên' : 'Tài khoản này chưa dùng được trang này',
        r === 'HOCSINH' ? 'Học sinh làm bài kiểm tra tại ' + (CFG.MOODLE_URL || '') + '.' : 'Vai trò hệ thống đọc được là “' + r + '”. Trang này dùng cho Giáo viên, Tổ trưởng hoặc Quản trị. Hãy liên hệ quản trị để được cấp quyền phù hợp.', 'vang');
    }
    route();
  }

  function frame(active, inner) {
    var u = S.boot.user, w = who();
    var nav = isBgh() ? '' : '<h2>Quy trình soạn đề</h2><ol>' +
      '<li><a href="#/trang-chu"' + (active === 'trang-chu' ? ' aria-current="page"' : '') + '><span class="so" aria-hidden="true">•</span>Trang chủ</a></li>' +
      '<li><a href="#/ma-tran"' + (active === 'ma-tran' ? ' aria-current="page"' : '') + '><span class="so" aria-hidden="true">1</span>Lập ma trận</a></li>' +
      '<li><a href="#/de"' + (active === 'de' ? ' aria-current="page"' : '') + '><span class="so" aria-hidden="true">2</span>Sinh đề, duyệt, xuất GIFT</a></li>' +
      '<li><a href="#/cham-diem"' + (active === 'cham-diem' ? ' aria-current="page"' : '') + '><span class="so" aria-hidden="true">3</span>Tính điểm từ Moodle</a></li>' +
      '<li><a href="#/de-mau"' + (active === 'de-mau' ? ' aria-current="page"' : '') + '><span class="so" aria-hidden="true">✎</span>Đề mẫu cho trợ lý AI</a></li></ol>';
    nav += '<h2>Kỳ thi</h2><ul><li><a href="#/cham-thi"' + (active === 'cham-thi' ? ' aria-current="page"' : '') + '>Chấm thi (làm phách, chấm, khớp phách)</a></li></ul>';
    if (isAdmin()) {
      nav += '<h2>Quản trị</h2><ul>' +
        '<li><a href="#/nguoi-dung"' + (active === 'nguoi-dung' ? ' aria-current="page"' : '') + '>Người dùng' + (S.overview && S.overview.gv_cho_duyet ? ' <span class="nhan do">' + S.overview.gv_cho_duyet + '</span>' : '') + '</a></li>' +
        '<li><a href="#/cai-dat"' + (active === 'cai-dat' ? ' aria-current="page"' : '') + '>Cài đặt trợ lý AI</a></li></ul>';
    }
    render(
      '<div class="khung"><header class="dau"><span class="ten">Soạn đề · ' + esc(CFG.TEN_TRUONG || '') + '</span><span class="cach"></span>' +
        '<button class="btn phu nho" data-act="size" aria-pressed="' + (document.documentElement.classList.contains('chu-lon') ? 'true' : 'false') + '">Chữ lớn</button>' +
        '<div class="nguoi">' + (w.pic ? '<img src="' + esc(w.pic) + '" alt="" referrerpolicy="no-referrer">' : '') +
        '<span>' + esc(u.ho_ten || w.name || u.email) + '<span class="vt">' + esc(VAI_TRO[u.vai_tro] || u.vai_tro) + '</span></span></div>' +
        '<button class="btn phu nho" data-act="out">Đăng xuất</button></header>' +
      '<div class="than"><nav class="menu" aria-label="Menu chính">' + nav + '</nav>' +
      '<main class="noi-dung" id="main">' + inner + '</main></div></div>');
  }

  function route() {
    var h = (location.hash || '#/trang-chu').replace(/^#\/?/, '');
    if (/^ma-tran/.test(h) && KT.views && KT.views.matrix) return KT.views.matrix(h);
    if (/^de(\/|$)/.test(h) && KT.views && KT.views.exam) return KT.views.exam(h);
    if (/^cham-thi/.test(h) && KT.views && KT.views.chamThi) return KT.views.chamThi(h);
    if (isBgh()) { location.hash = '#/cham-thi'; return; }
    if (h === 'cham-diem' && KT.views && KT.views.cham) return KT.views.cham();
    if (h === 'de-mau' && KT.views && KT.views.mau) return KT.views.mau();
    if (h === 'nguoi-dung' && isAdmin()) return viewUsers();
    if (h === 'cai-dat' && isAdmin()) return viewSettings();
    viewHome();
  }
  window.addEventListener('hashchange', function () { if (S.boot && S.boot.state === 'READY' && isStaff()) route(); });

  /* ---------- Trang chủ ---------- */
  function viewHome() {
    var u = S.boot.user;
    frame('trang-chu', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải…</p></div>');
    KT.api('api_overview', []).then(function (ov) {
      S.overview = ov;
      var ai = ov.ai_san_sang
        ? '<span class="nhan la">Trợ lý AI đã sẵn sàng</span>'
        : '<span class="nhan vang">Trợ lý AI chưa được cài khóa</span>';
      var note = '';
      if (isAdmin() && ov.gv_cho_duyet) note += '<div class="chu-y">Có <strong>' + ov.gv_cho_duyet + '</strong> giáo viên đang chờ duyệt. <a href="#/nguoi-dung">Xem và duyệt</a></div>';
      if (isAdmin() && !ov.ai_san_sang) note += '<div class="chu-y">Trợ lý AI chưa dùng được vì chưa có khóa Gemini. <a href="#/cai-dat">Cài đặt trợ lý AI</a></div>';
      var steps = [
        ['Lập ma trận', 'Chọn môn, khối: hệ thống gợi ý cấu trúc đề theo hướng dẫn của Bộ. Nhập phạm vi kiến thức, trợ lý AI đề xuất nội dung và yêu cầu cần đạt; chương trình tính số câu, điểm.'],
        ['Sinh bộ 4 mã đề', 'Trợ lý AI viết từng câu đúng vị trí của bản đặc tả, theo văn phong đề mẫu của trường; các mã đề cùng vị trí được viết khác nhau.'],
        ['Sửa, duyệt và xuất cho Moodle', 'Thầy cô sửa, duyệt từng câu; tổ trưởng chốt đề. Tải tệp GIFT để nhập vào Moodle, tải đề và đáp án dạng Word.'],
        ['Tính điểm', 'Sau khi thi, tải bảng điểm Moodle lên để tính lại câu đúng/sai theo thang của Bộ và ra tổng điểm.']
      ];
      var links = ['#/ma-tran', '#/de', '#/de', '#/cham-diem'];
      $('#main').innerHTML =
        '<h1>Xin chào, ' + esc(u.ho_ten || who().name || 'thầy cô') + '</h1>' +
        '<p>' + ai + '</p>' + note +
        '<section class="phan"><h2>Bốn bước từ ma trận đến điểm số</h2>' +
        '<ol class="buoc">' + steps.map(function (s, i) {
          return '<li><span class="so">' + (i + 1) + '</span><div><h3>' + esc(s[0]) + '</h3><p>' + esc(s[1]) + '</p></div>' + '<a class="btn nho" href="' + links[i] + '">Mở</a>' + '</li>';
        }).join('') + '</ol></section>' +
        '<section class="phan"><h2>Hiện có</h2><p>' + (ov.ma_tran || 0) + ' ma trận · ' + (ov.bo_de || 0) + ' bộ đề (' + (ov.de || 0) + ' mã đề).</p></section>';
    }).catch(fail);
  }

  /* ---------- Người dùng (quản trị) ---------- */
  function viewUsers() {
    frame('nguoi-dung', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải danh sách…</p></div>');
    Promise.all([KT.api('api_listPending', []), KT.api('api_listUsers', [])]).then(function (r) {
      S.pending = r[0]; S.users = r[1].filter(function (x) { return x.trang_thai !== 'PENDING'; });
      paintUsers();
    }).catch(fail);
  }

  function roleOptions(sel) {
    return ['GIAOVIEN', 'TOTRUONG', 'BGH'].map(function (k) {
      return '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(VAI_TRO[k]) + '</option>';
    }).join('');
  }

  function paintUsers() {
    var pend = S.pending.length
      ? '<div class="bang-boc"><table><thead><tr><th>Họ tên</th><th>Email</th><th>Đơn vị, chức vụ</th><th>Vai trò</th><th></th></tr></thead><tbody>' +
        S.pending.map(function (p) {
          return '<tr data-email="' + esc(p.email) + '"><td>' + esc(p.ho_ten) + '</td><td>' + esc(p.email) + '</td><td>' + esc(p.ghi_chu) + '</td>' +
            '<td><select aria-label="Vai trò của ' + esc(p.ho_ten) + '">' + roleOptions('GIAOVIEN') + '</select></td>' +
            '<td><div class="hanh-dong"><button class="btn nho" data-act="approve">Duyệt</button><button class="btn nho do" data-act="reject">Từ chối</button></div></td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="rong-trong">Không có yêu cầu nào đang chờ.</div>';
    var list = S.users.length
      ? '<div class="bang-boc"><table><thead><tr><th>Họ tên</th><th>Email</th><th>Vai trò</th><th>Trạng thái</th><th></th></tr></thead><tbody>' +
        S.users.map(function (p) {
          var st = TRANG_THAI[p.trang_thai] || [p.trang_thai, ''];
          var btn = '';
          if (p.vai_tro !== 'ADMIN') {
            if (p.trang_thai === 'ACTIVE') btn = '<button class="btn nho do" data-act="lock" data-email="' + esc(p.email) + '">Khóa</button>';
            else if (p.trang_thai === 'LOCKED') btn = '<button class="btn nho phu" data-act="unlock" data-email="' + esc(p.email) + '">Mở khóa</button>';
          }
          return '<tr><td>' + esc(p.ho_ten) + '</td><td>' + esc(p.email) + '</td><td>' + esc(VAI_TRO[p.vai_tro] || p.vai_tro) + '</td>' +
            '<td><span class="nhan ' + st[1] + '">' + esc(st[0]) + '</span></td><td>' + btn + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="rong-trong">Chưa có người dùng nào.</div>';
    $('#main').innerHTML =
      '<h1>Người dùng</h1>' +
      '<section class="phan"><h2>Chờ duyệt (' + S.pending.length + ')</h2>' + pend + '</section>' +
      '<section class="phan"><h2>Thêm giáo viên</h2><p class="xam">Dùng cho email không thuộc @haiphong.edu.vn (ví dụ Gmail) hoặc khi thầy cô nhờ thêm trực tiếp.</p>' +
        '<form id="fadd" class="hang" novalidate>' +
          '<div class="truong"><label for="ae">Email</label><input id="ae" type="email" autocomplete="off" required></div>' +
          '<div class="truong"><label for="an">Họ và tên</label><input id="an" type="text" maxlength="80" required></div>' +
          '<div class="truong"><label for="ar">Vai trò</label><select id="ar">' + roleOptions('GIAOVIEN') + '</select></div>' +
          '<div class="truong" style="align-self:end"><button class="btn" type="submit">Thêm</button></div>' +
        '</form></section>' +
      '<section class="phan"><h2>Danh sách người dùng</h2>' + list + '</section>';
    $('#fadd').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var e = $('#ae').value.trim(), n = $('#an').value.trim(), r = $('#ar').value;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { KT.toast('Email chưa đúng dạng.', 'err'); $('#ae').focus(); return; }
      if (n.length < 2) { KT.toast('Bạn chưa nhập họ và tên.', 'err'); $('#an').focus(); return; }
      var btn = $('button[type=submit]', ev.target); busyBtn(btn, true, 'Đang thêm…');
      KT.api('api_addUser', [{ email: e, ho_ten: n, vai_tro: r }]).then(function () { KT.toast('Đã thêm ' + n + '.'); viewUsers(); })
        .catch(function (er) { busyBtn(btn, false); fail(er); });
    });
  }

  function decide(row, approve, btn) {
    var email = row.getAttribute('data-email');
    var role = $('select', row).value;
    busyBtn(btn, true, approve ? 'Đang duyệt…' : 'Đang xử lý…');
    KT.api('api_decideTeacher', [email, approve ? 'APPROVE' : 'REJECT', role]).then(function () {
      KT.toast(approve ? 'Đã duyệt ' + email + '.' : 'Đã từ chối ' + email + '.'); viewUsers();
    }).catch(function (e) { busyBtn(btn, false); fail(e); });
  }

  function setStatus(email, status, btn) {
    busyBtn(btn, true, 'Đang lưu…');
    KT.api('api_setUserStatus', [email, status]).then(function () {
      KT.toast(status === 'LOCKED' ? 'Đã khóa ' + email + '.' : 'Đã mở khóa ' + email + '.'); viewUsers();
    }).catch(function (e) { busyBtn(btn, false); fail(e); });
  }

  /* ---------- Cài đặt trợ lý AI (quản trị) ---------- */
  function viewSettings() {
    frame('cai-dat', '<div class="tai" role="status"><div class="quay"></div><p>Đang tải cài đặt…</p></div>');
    KT.api('api_getSettings', []).then(paintSettings).catch(fail);
  }

  function paintSettings(s) {
    $('#main').innerHTML =
      '<h1>Cài đặt trợ lý AI</h1>' +
      '<section class="phan"><h2>Khóa Gemini</h2>' +
        '<p>' + (s.gemini_key_set ? '<span class="nhan la">Đã lưu khóa</span>' : '<span class="nhan vang">Chưa có khóa</span>') + '</p>' +
        '<p class="xam">Khóa tạo miễn phí ở Google AI Studio. Khóa chỉ được lưu trong máy chủ Apps Script, không hiện lại ở đâu, và không gửi cho ai qua tin nhắn.</p>' +
        '<form id="fkey" novalidate><div class="truong"><label for="gk">Dán khóa vào đây</label>' +
        '<input id="gk" type="password" autocomplete="off" spellcheck="false" placeholder="Khóa bắt đầu bằng AIza…"></div>' +
        '<div class="hanh-dong"><button class="btn" type="submit">Lưu khóa</button>' +
        '<button class="btn phu" type="button" data-act="testai">Thử kết nối trợ lý AI</button></div></form>' +
        '<div id="kq-ai" style="margin-top:1rem"></div></section>' +
      '<section class="phan"><h2>Thông tin chung</h2><form id="fset" novalidate>' +
        '<div class="hang">' +
        '<div class="truong"><label for="tt">Tên trường</label><input id="tt" type="text" maxlength="120" value="' + esc(s.ten_truong) + '"></div>' +
        '<div class="truong"><label for="nh">Năm học</label><input id="nh" type="text" maxlength="9" placeholder="2026-2027" value="' + esc(s.nam_hoc) + '"></div>' +
        '<div class="truong"><label for="gm">Mô hình Gemini</label><input id="gm" type="text" maxlength="60" value="' + esc(s.gemini_model) + '">' +
        '<p class="goi-y">Nếu Google đổi tên mô hình, hệ thống tự chọn bản flash mới nhất khi bản này không còn.</p></div></div>' +
        '<button class="btn" type="submit">Lưu thông tin</button></form>' +
        '<p class="chan">Miền email giáo viên: @' + esc(s.teacher_domain) + ' · Phiên bản máy chủ ' + esc(s.version) + '</p></section>';
    $('#fkey').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var k = $('#gk').value.trim();
      if (!k) { KT.toast('Bạn chưa dán khóa.', 'err'); $('#gk').focus(); return; }
      var btn = $('button[type=submit]', ev.target); busyBtn(btn, true, 'Đang lưu…');
      KT.api('api_setGeminiKey', [k], { retries: 0 }).then(function () {
        $('#gk').value = ''; KT.toast('Đã lưu khóa. Bấm "Thử kết nối" để kiểm tra.'); viewSettings();
      }).catch(function (e) { busyBtn(btn, false); fail(e); });
    });
    $('#fset').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var btn = $('button[type=submit]', ev.target); busyBtn(btn, true, 'Đang lưu…');
      KT.api('api_setSettings', [{ ten_truong: $('#tt').value, nam_hoc: $('#nh').value.trim(), gemini_model: $('#gm').value.trim() }])
        .then(function (r) { busyBtn(btn, false); KT.toast('Đã lưu thông tin.'); paintSettings(r); })
        .catch(function (e) { busyBtn(btn, false); fail(e); });
    });
  }

  function testAI(btn) {
    var box = $('#kq-ai'); busyBtn(btn, true, 'Đang thử…'); box.innerHTML = '';
    KT.api('api_testGemini', [], { retries: 0 }).then(function (r) {
      busyBtn(btn, false);
      box.innerHTML = r.ok
        ? '<div class="chu-y la" role="status"><strong>Kết nối được.</strong> Mô hình đang dùng: ' + esc(r.model) + '. Trợ lý trả lời: “' + esc(r.reply) + '”.</div>'
        : '<div class="chu-y do" role="alert"><strong>Chưa kết nối được.</strong> ' + esc(r.error || 'Không rõ nguyên nhân.') +
          '<br>Hãy kiểm tra: khóa dán đủ chưa, khóa còn hiệu lực trong Google AI Studio, và thử lại sau ít phút nếu vượt hạn mức.</div>';
    }).catch(function (e) { busyBtn(btn, false); fail(e); });
  }

  KT.ui = { frame: frame, fail: fail, busy: busyBtn };

  /* ---------- Sự kiện chung ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'out') return signOut();
    if (act === 'retry') return loadBoot();
    if (act === 'size') {
      var on = document.documentElement.classList.toggle('chu-lon');
      t.setAttribute('aria-pressed', on ? 'true' : 'false');
      KT.store.pset('kt_chu_lon', on ? '1' : '0');
      return;
    }
    if (act === 'approve' || act === 'reject') return decide(t.closest('tr'), act === 'approve', t);
    if (act === 'lock') return setStatus(t.getAttribute('data-email'), 'LOCKED', t);
    if (act === 'unlock') return setStatus(t.getAttribute('data-email'), 'ACTIVE', t);
    if (act === 'testai') return testAI(t);
  });

  /* ---------- Khởi động ---------- */
  if (KT.store.pget('kt_chu_lon') === '1') document.documentElement.classList.add('chu-lon');
  if (!/^https?:\/\//.test(CFG.API_URL || '') || !CFG.CLIENT_ID) {
    render('<div class="tai"><p>Chưa cấu hình. Mở tệp config.js và điền CLIENT_ID, API_URL.</p></div>');
  } else if (KT.auth.restore()) {
    loadBoot();
  } else {
    showLogin();
  }
})();
