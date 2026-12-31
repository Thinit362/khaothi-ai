/* Lõi dùng chung: gọi máy chủ, đăng nhập Google, thông báo, tiện ích. */
(function () {
  'use strict';
  var CFG = window.KT_CONFIG || {};
  var KT = (window.KT = { cfg: CFG });

  /* ---------- Tiện ích ---------- */
  KT.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  KT.$ = function (sel, root) { return (root || document).querySelector(sel); };
  KT.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  KT.store = {
    get: function (k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } },
    del: function (k) { try { window.sessionStorage.removeItem(k); } catch (e) { /* bỏ qua */ } },
    pget: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    pset: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } }
  };

  KT.toast = function (msg, kind) {
    var box = document.getElementById('toasts');
    if (!box) return;
    var t = document.createElement('div');
    t.className = 'toast ' + (kind || 'ok');
    t.setAttribute('role', kind === 'err' ? 'alert' : 'status');
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, kind === 'err' ? 9000 : 4000);
  };

  /* ---------- Đăng nhập Google ---------- */
  var token = '';
  var TOKEN_KEY = 'kt_idtoken';

  function parseJwt(t) {
    try {
      var p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      var json = decodeURIComponent(atob(p).split('').map(function (c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      return JSON.parse(json);
    } catch (e) { return null; }
  }
  KT.parseJwt = parseJwt;

  KT.auth = {
    setToken: function (t) { token = t || ''; if (token) KT.store.set(TOKEN_KEY, token); else KT.store.del(TOKEN_KEY); },
    restore: function () {
      var t = KT.store.get(TOKEN_KEY);
      if (t && !KT.auth.isExpired(t)) { token = t; return true; }
      KT.store.del(TOKEN_KEY);
      return false;
    },
    isExpired: function (t) {
      var p = parseJwt(t || token);
      return !p || !p.exp || p.exp * 1000 < Date.now() + 60000;
    },
    profile: function () { return token ? parseJwt(token) : null; },
    has: function () { return !!token && !KT.auth.isExpired(token); },
    clear: function () { token = ''; KT.store.del(TOKEN_KEY); }
  };

  /* ---------- Gọi máy chủ Apps Script ----------
     - POST dạng text/plain để trình duyệt không gửi yêu cầu kiểm tra OPTIONS (Apps Script không hỗ trợ).
     - redirect: 'follow' vì Apps Script trả kết quả qua một lần chuyển hướng.
     - Lỗi mạng hoặc hệ thống bận: tự thử lại; thao tác tốn phí (AI) đặt retries = 0. */
  function mkErr(kind, message) { var e = new Error(message); e.kind = kind; return e; }
  var BUSY_RE = /too many times|simultaneous|service invoked|rate limit|try again|quá tải|bận/i;

  KT.api = function (action, args, opts) {
    opts = opts || {};
    var maxRetries = opts.retries == null ? 3 : opts.retries;
    var attempt = 0;

    function once() {
      if (!token || KT.auth.isExpired(token)) {
        return Promise.reject(mkErr('AUTH', 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.'));
      }
      var ctl = (opts.timeoutMs && window.AbortController) ? new AbortController() : null, hen = null;
      if (ctl) hen = setTimeout(function () { ctl.abort(); }, opts.timeoutMs);
      return fetch(CFG.API_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: action, token: token, args: args || [] }),
        signal: ctl ? ctl.signal : undefined
      }).then(function (r) { clearTimeout(hen); return r.text(); }, function (e) {
        clearTimeout(hen);
        if (e && e.name === 'AbortError') throw mkErr('USER', 'Máy chủ trả lời quá lâu (hơn ' + Math.round(opts.timeoutMs / 1000) + ' giây).');
        throw mkErr('NET', 'Không kết nối được máy chủ. Hãy kiểm tra mạng.');
      }).then(function (txt) {
        var j;
        try { j = JSON.parse(txt); } catch (e) {
          // Apps Script dừng lệnh chạy quá 6 phút và trả về trang lỗi thay cho JSON.
          if (/maximum execution time|thời gian thực thi|exceeded|timed? ?out/i.test(txt)) throw mkErr('USER', 'Máy chủ chạy quá lâu nên bị Google dừng (giới hạn 6 phút).');
          throw mkErr('BUSY', 'Hệ thống đang đông, đang thử lại…');
        }
        if (!j.ok) {
          var m = String(j.error || 'Có lỗi xảy ra.');
          if (/^AUTH:/.test(m)) throw mkErr('AUTH', m.replace(/^AUTH:\s*/, ''));
          if (BUSY_RE.test(m)) throw mkErr('BUSY', 'Hệ thống đang đông, đang thử lại…');
          throw mkErr('USER', m);
        }
        return j.data;
      });
    }

    function run() {
      return once().catch(function (e) {
        if ((e.kind === 'BUSY' || e.kind === 'NET') && attempt < maxRetries) {
          attempt++;
          if (KT.onBusy) KT.onBusy(attempt, maxRetries);
          var wait = 1500 * Math.pow(2, attempt - 1);
          return new Promise(function (res) { setTimeout(res, wait); }).then(run);
        }
        if (e.kind === 'BUSY') e.message = 'Hệ thống đang đông. Hãy chờ ít phút rồi bấm lại.';
        throw e;
      });
    }
    return run();
  };

  /* Chờ thư viện đăng nhập của Google tải xong. */
  KT.whenGoogle = function (timeoutMs) {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now();
      (function poll() {
        if (window.google && window.google.accounts && window.google.accounts.id) return resolve(window.google.accounts.id);
        if (Date.now() - t0 > (timeoutMs || 12000)) return reject(new Error('Không tải được dịch vụ đăng nhập Google.'));
        setTimeout(poll, 150);
      })();
    });
  };
})();
