/* Hình minh họa cho đề Toán, Vật lí, Hóa học, KHTN.
   Trợ lý AI (hoặc thầy cô) viết MÔ TẢ HÌNH bằng JSON có số liệu cụ thể; tệp này vẽ mô tả đó thành SVG sắc nét,
   nên số liệu trên hình luôn khớp với đề. Dùng chung cho trang web, tệp Moodle XML (ảnh PNG) và tệp Word.

   Các loại hình (trường "loai"):
   - do_thi          đồ thị hàm số / đồ thị vật lí (v–t, x–t, F–t…), đường cho bằng công thức hoặc dãy điểm
   - nhieu_hinh      nhiều hình nhỏ cạnh nhau, có nhãn a), b), c)…
   - so_do           hình học phẳng, hình không gian (tọa độ 3 chiều), sơ đồ cơ học, quang học, mạch điện
   - bang_bien_thien bảng biến thiên của hàm số
   - bieu_do         biểu đồ cột
   - hoa_hoc         công thức cấu tạo từ chuỗi SMILES
   - bang            bảng số liệu (hiển thị bằng bảng HTML)
   - anh             ảnh thầy cô tải lên (hình thật, khó vẽ bằng nét) */
(function () {
  'use strict';
  var KT = window.KT = window.KT || {};
  var LOAI = ['do_thi', 'nhieu_hinh', 'so_do', 'bang_bien_thien', 'bieu_do', 'hoa_hoc', 'bang', 'anh'];
  var MAU = { den: '#111', xanh: '#1f5fbf', do: '#c62828', xanh_la: '#2e7d32', cam: '#e65100', tim: '#6a1b9a', xam: '#777' };
  var FONT = "'Times New Roman', Times, serif";
  var DEM = 0;   // mã riêng cho vùng cắt của mỗi đồ thị trên cùng một trang

  function mau(m) { return MAU[m] || (/^#[0-9a-f]{3,6}$/i.test(String(m || '')) ? m : MAU.den); }
  function so(v, d) { var n = Number(v); return isFinite(n) ? n : d; }
  function xesc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function r2(n) { return Math.round(n * 100) / 100; }
  function fmtSo(v) {
    if (typeof v === 'string') return v;
    var t = String(r2(v));
    return t.replace('-', '−');
  }

  /* ---------- Công thức hàm số an toàn (không dùng eval) ---------- */
  var HAM = { sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log,
    log: function (x) { return Math.log(x) / Math.LN10; }, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    floor: Math.floor, sign: Math.sign, cbrt: Math.cbrt };
  function bienDich(bt, bien) {
    var s = String(bt || '').replace(/\s+/g, '').replace(/π/g, 'pi').replace(/×|·/g, '*').replace(/−/g, '-').replace(/,/g, '.'), i = 0;
    if (!s) throw new Error('công thức trống');
    function xem() { return s.charAt(i); }
    function nhan(c) { if (s.charAt(i) === c) { i++; return true; } return false; }
    function op(f, g, k) {
      if (k === '+') return function (x) { return f(x) + g(x); };
      if (k === '-') return function (x) { return f(x) - g(x); };
      if (k === '*') return function (x) { return f(x) * g(x); };
      return function (x) { return f(x) / g(x); };
    }
    function tong() {
      var a = tich();
      for (;;) {
        if (nhan('+')) a = op(a, tich(), '+');
        else if (nhan('-')) a = op(a, tich(), '-');
        else return a;
      }
    }
    function tich() {
      var a = luyThua();
      for (;;) {
        if (nhan('*')) a = op(a, luyThua(), '*');
        else if (nhan('/')) a = op(a, luyThua(), '/');
        else if (/[a-z0-9(.]/i.test(xem())) a = op(a, luyThua(), '*');   // 2x, 3sin(x)
        else return a;
      }
    }
    function luyThua() {
      var a = motNgoi();
      if (nhan('^')) { var b = luyThua(); return function (x) { return Math.pow(a(x), b(x)); }; }
      return a;
    }
    function motNgoi() {
      if (nhan('-')) { var a = motNgoi(); return function (x) { return -a(x); }; }
      if (nhan('+')) return motNgoi();
      return coBan();
    }
    function coBan() {
      if (nhan('(')) { var a = tong(); if (!nhan(')')) throw new Error('thiếu dấu )'); return a; }
      var m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(s.substring(i));
      if (m) { i += m[0].length; var v = parseFloat(m[0]); return function () { return v; }; }
      m = /^[a-z_]+/i.exec(s.substring(i));
      if (m) {
        var ten = m[0].toLowerCase(); i += m[0].length;
        if (ten === 'pi') return function () { return Math.PI; };
        if (ten === 'e' && xem() !== '(') return function () { return Math.E; };
        if (ten === bien) return function (x) { return x; };
        if (HAM[ten]) {
          if (!nhan('(')) throw new Error('thiếu ( sau ' + ten);
          var t = tong(); if (!nhan(')')) throw new Error('thiếu dấu )');
          var f = HAM[ten]; return function (x) { return f(t(x)); };
        }
        throw new Error('không hiểu "' + ten + '"');
      }
      throw new Error('công thức sai ở vị trí ' + (i + 1));
    }
    var f = tong();
    if (i < s.length) throw new Error('công thức sai ở vị trí ' + (i + 1));
    return f;
  }

  /* ---------- Chữ có chỉ số dưới/trên: t_1, R_{12}, m^2 ---------- */
  function chu(x, y, s, o) {
    o = o || {};
    var t = String(s == null ? '' : s), parts = [], m, re = /([_^])(\{([^}]*)\}|(.))/g, last = 0;
    while ((m = re.exec(t))) {
      if (m.index > last) parts.push({ t: t.substring(last, m.index) });
      parts.push({ t: m[3] != null ? m[3] : m[4], k: m[1] });
      last = re.lastIndex;
    }
    if (last < t.length) parts.push({ t: t.substring(last) });
    var fs = o.co || 13, tra = 0, inner = parts.map(function (p) {
      var dy = p.k === '_' ? fs * 0.3 : p.k === '^' ? -fs * 0.4 : 0, d = dy - tra, tag;
      tag = '<tspan' + (d ? ' dy="' + r2(d) + '"' : '') + (p.k ? ' font-size="' + r2(fs * 0.72) + '"' : '') + '>' + xesc(p.t) + '</tspan>';
      tra = dy;
      return tag;
    }).join('');
    return '<text xml:space="preserve" x="' + r2(x) + '" y="' + r2(y) + '" font-family="' + FONT + '" font-size="' + fs + '"' +
      (o.neo ? ' text-anchor="' + o.neo + '"' : '') + (o.dam ? ' font-weight="bold"' : '') + (o.nghieng ? ' font-style="italic"' : '') +
      ' fill="' + (o.mau || '#111') + '"' + (o.giua ? ' dominant-baseline="middle"' : '') + '>' + inner + '</text>';
  }
  function duong(p, o) {
    o = o || {};
    return '<polyline fill="none" points="' + p.map(function (q) { return r2(q[0]) + ',' + r2(q[1]); }).join(' ') + '" stroke="' + (o.mau || '#111') +
      '" stroke-width="' + (o.day || 1.4) + '"' + (o.dut ? ' stroke-dasharray="' + (o.dut === true ? '5,4' : o.dut) + '"' : '') + ' stroke-linejoin="round"/>';
  }
  function muiTen(x1, y1, x2, y2, o) {
    o = o || {};
    var a = Math.atan2(y2 - y1, x2 - x1), L = o.dai || 9, w = o.rong || 3.6, c = o.mau || '#111';
    var p1 = [x2 - L * Math.cos(a) + w * Math.sin(a), y2 - L * Math.sin(a) - w * Math.cos(a)];
    var p2 = [x2 - L * Math.cos(a) - w * Math.sin(a), y2 - L * Math.sin(a) + w * Math.cos(a)];
    return '<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2 - L * 0.7 * Math.cos(a)) + '" y2="' + r2(y2 - L * 0.7 * Math.sin(a)) + '" stroke="' + c + '" stroke-width="' + (o.day || 1.4) + '"' +
      (o.dut ? ' stroke-dasharray="5,4"' : '') + '/><polygon points="' + r2(x2) + ',' + r2(y2) + ' ' + r2(p1[0]) + ',' + r2(p1[1]) + ' ' + r2(p2[0]) + ',' + r2(p2[1]) + '" fill="' + c + '"/>';
  }
  function boc(w, h, body) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(w) + '" height="' + Math.round(h) + '" viewBox="0 0 ' + Math.round(w) + ' ' + Math.round(h) + '">' +
      '<rect width="100%" height="100%" fill="#fff"/>' + body + '</svg>';
  }
  function vachTu(tr) {
    if (Array.isArray(tr.vach)) return tr.vach.map(Number).filter(isFinite);
    var b = so(tr.buoc, 0), out = [];
    if (!(b > 0)) {
      var span = tr.max - tr.min, p = Math.pow(10, Math.floor(Math.log(span / 5) / Math.LN10)), k = span / 5 / p;
      b = (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
    }
    for (var v = Math.ceil(tr.min / b - 1e-9) * b; v <= tr.max + 1e-9 && out.length < 60; v += b) out.push(r2(v));
    return out;
  }

  /* ---------- Đồ thị ---------- */
  function doThi(h, canhBao) {
    var W = so(h.rong, 340), H = so(h.cao, 220);
    var ax = h.x || {}, ay = h.y || {};
    var X = { min: so(ax.min, 0), max: so(ax.max, 10) }, Y = { min: so(ay.min, 0), max: so(ay.max, 10) };
    if (!(X.max > X.min)) X = { min: 0, max: 10 };
    if (!(Y.max > Y.min)) Y = { min: 0, max: 10 };
    var ml = 40, mr = 34, mt = h.tieu_de ? 30 : 20, mb = 30;
    var pw = W - ml - mr, ph = H - mt - mb;
    function sx(v) { return ml + (v - X.min) / (X.max - X.min) * pw; }
    function sy(v) { return mt + ph - (v - Y.min) / (Y.max - Y.min) * ph; }
    var x0 = sx(Math.min(Math.max(0, X.min), X.max)), y0 = sy(Math.min(Math.max(0, Y.min), Y.max));
    var b = '', vx = vachTu({ min: X.min, max: X.max, vach: ax.vach, buoc: ax.buoc }), vy = vachTu({ min: Y.min, max: Y.max, vach: ay.vach, buoc: ay.buoc });
    if (h.tieu_de) b += chu(W / 2, 17, h.tieu_de, { neo: 'middle', dam: true, co: 14 });
    if (h.luoi) {
      vx.forEach(function (v) { if (v !== 0 || X.min > 0) b += duong([[sx(v), mt], [sx(v), mt + ph]], { mau: '#9aa5b1', day: 0.7, dut: '3,3' }); });
      vy.forEach(function (v) { if (v !== 0 || Y.min > 0) b += duong([[ml, sy(v)], [ml + pw, sy(v)]], { mau: '#9aa5b1', day: 0.7, dut: '3,3' }); });
    }
    var vid = 'kt-vung-' + (++DEM);
    b += '<defs><clipPath id="' + vid + '"><rect x="' + ml + '" y="' + (mt - 2) + '" width="' + pw + '" height="' + (ph + 4) + '"/></clipPath></defs>';
    // Trục
    b += muiTen(ml - 4, y0, ml + pw + 22, y0) + muiTen(x0, mt + ph + 4, x0, mt - 14);
    b += chu(ml + pw + 24, y0 + 17, ax.nhan || 'x', { neo: 'end', nghieng: !ax.nhan || ax.nhan.length <= 2 });
    b += chu(x0 + 6, mt - 6, ay.nhan || 'y', { nghieng: !ay.nhan || ay.nhan.length <= 2 });
    var hienO = h.goc !== false && X.min <= 0 && Y.min <= 0;
    if (hienO) b += chu(x0 - 5, y0 + 14, h.goc || 'O', { neo: 'end', nghieng: true });
    if (!ax.an_so) vx.forEach(function (v) {
      if (Math.abs(v) < 1e-12 && hienO) return;
      b += duong([[sx(v), y0 - 3], [sx(v), y0 + 3]], { day: 1 }) + chu(sx(v), y0 + 15, ax.nhan_vach && ax.nhan_vach[vx.indexOf(v)] || fmtSo(v), { neo: 'middle', co: 11.5 });
    });
    if (!ay.an_so) vy.forEach(function (v) {
      if (Math.abs(v) < 1e-12 && hienO) return;
      b += duong([[x0 - 3, sy(v)], [x0 + 3, sy(v)]], { day: 1 }) + chu(x0 - 6, sy(v) + 4, ay.nhan_vach && ay.nhan_vach[vy.indexOf(v)] || fmtSo(v), { neo: 'end', co: 11.5 });
    });
    // Đường
    var g = '';
    (h.duong || []).forEach(function (d, k) {
      var pts = [];
      try {
        if (Array.isArray(d.diem)) {
          pts = d.diem.filter(function (p) { return Array.isArray(p) && isFinite(p[0]) && isFinite(p[1]); }).map(function (p) { return [sx(+p[0]), sy(+p[1])]; });
          if (pts.length < 2) throw new Error('cần ít nhất 2 điểm');
          g += duong(pts, { mau: mau(d.mau), dut: d.net === 'dut', day: 1.8 });
        } else {
          var f = bienDich(d.ham, d.bien || (/\bt\b/.test(String(d.ham)) ? 't' : 'x'));
          var a = so(d.tu, X.min), c = so(d.den, X.max), n = 400, seg = [];
          var lim = (Y.max - Y.min) * 4;
          for (var i = 0; i <= n; i++) {
            var xv = a + (c - a) * i / n, yv = f(xv);
            if (!isFinite(yv) || yv > Y.max + lim || yv < Y.min - lim) { if (seg.length > 1) g += duong(seg, { mau: mau(d.mau), dut: d.net === 'dut', day: 1.8 }); seg = []; continue; }
            seg.push([sx(xv), sy(yv)]);
          }
          if (seg.length > 1) g += duong(seg, { mau: mau(d.mau), dut: d.net === 'dut', day: 1.8 });
          pts = seg;
        }
        if (d.nhan) {
          var trong = pts.filter(function (q) { return q[0] >= ml && q[0] <= ml + pw && q[1] >= mt && q[1] <= mt + ph; });
          var at = Array.isArray(d.nhan_tai) ? [sx(+d.nhan_tai[0]), sy(+d.nhan_tai[1])] : (trong.length ? trong[trong.length - 1] : [ml + pw, mt]);
          b += chu(at[0] + 5, at[1] - 4, d.nhan, { mau: mau(d.mau), nghieng: true });
        }
      } catch (e) { canhBao.push('Đường ' + (k + 1) + ': ' + e.message); }
    });
    b += '<g clip-path="url(#' + vid + ')">' + g + '</g>';
    (h.diem || []).forEach(function (p) {
      if (!isFinite(p.x) || !isFinite(p.y)) return;
      var px = sx(+p.x), py = sy(+p.y);
      if (p.chieu) b += duong([[px, py], [px, y0]], { dut: '3,3', day: 0.9 }) + duong([[px, py], [x0, py]], { dut: '3,3', day: 0.9 });
      if (p.cham !== false) b += '<circle cx="' + r2(px) + '" cy="' + r2(py) + '" r="3.4" fill="#111"/>';
      if (p.nhan) {
        var vt = p.vi_tri || 'tren', dx = vt === 'trai' ? -7 : vt === 'phai' ? 7 : 0, dy = vt === 'duoi' ? 15 : vt === 'tren' ? -7 : 4;
        b += chu(px + dx, py + dy, p.nhan, { neo: vt === 'trai' ? 'end' : vt === 'phai' ? 'start' : 'middle', dam: true });
      }
    });
    (h.chu || []).forEach(function (c) { if (isFinite(c.x) && isFinite(c.y)) b += chu(sx(+c.x), sy(+c.y), c.noi_dung, { neo: 'middle', co: 12, mau: mau(c.mau) }); });
    return { w: W, h: H, svg: boc(W, H, b) };
  }

  /* ---------- Nhiều hình nhỏ ---------- */
  function nhieuHinh(h, canhBao) {
    var ds = (h.hinh || []).slice(0, 8), cot = Math.max(1, Math.min(so(h.cot, ds.length), 4));
    var con = ds.map(function (x, i) {
      var s = Object.assign({ rong: 190, cao: 140 }, x);
      var r = veDong(s, canhBao);
      return { r: r, nhan: (h.nhan && h.nhan[i]) || 'abcdefgh'.charAt(i) + ')' };
    });
    var cw = Math.max.apply(null, con.map(function (c) { return c.r.w; }).concat([10])), chh = Math.max.apply(null, con.map(function (c) { return c.r.h; }).concat([10])) + 20;
    var hang = Math.ceil(con.length / cot), W = cw * cot, H = chh * hang, b = '';
    con.forEach(function (c, i) {
      var x = (i % cot) * cw, y = Math.floor(i / cot) * chh;
      var inner = c.r.svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      b += '<svg x="' + x + '" y="' + y + '" width="' + c.r.w + '" height="' + c.r.h + '" viewBox="0 0 ' + c.r.w + ' ' + c.r.h + '">' + inner + '</svg>';
      b += chu(x + cw / 2, y + chh - 6, c.nhan, { neo: 'middle' });
    });
    return { w: W, h: H, svg: boc(W, H, b) };
  }

  /* ---------- Sơ đồ, hình học (2D và 3D) ---------- */
  var CH = 0.3536;   // hình chiếu song song: trục sâu vẽ lệch 45°, rút ngắn một nửa
  function chieu(p) { return p.length >= 3 ? [p[0] + CH * p[1], p[2] + CH * p[1]] : [p[0], p[1]]; }
  function soDo(h, canhBao) {
    var diem = {}, ve = Array.isArray(h.ve) ? h.ve : [];
    Object.keys(h.diem || {}).forEach(function (k) {
      var p = h.diem[k];
      if (Array.isArray(p) && p.length >= 2 && p.every(function (v) { return isFinite(v); })) diem[k] = chieu(p.map(Number));
      else canhBao.push('Điểm ' + k + ' thiếu tọa độ.');
    });
    function lay(p) {
      if (typeof p === 'string') { if (diem[p]) return diem[p]; throw new Error('chưa có điểm ' + p); }
      if (Array.isArray(p) && p.length >= 2) return chieu(p.map(Number));
      throw new Error('điểm không hợp lệ');
    }
    // Khung bao để chọn tỉ lệ
    var all = Object.keys(diem).map(function (k) { return diem[k]; });
    ve.forEach(function (e) {
      try {
        ['doan', 'mui_ten', 'lo_xo', 'mat_dat', 'kich_thuoc', 'da_giac', 'goc', 'duong_thang'].forEach(function (k) { if (Array.isArray(e[k])) e[k].forEach(function (p) { if (typeof p !== 'string' || diem[p]) all.push(lay(p)); }); });
        if (e.duong_tron) { var c = lay(e.duong_tron.tam), r = so(e.duong_tron.r, 1); all.push([c[0] - r, c[1] - r], [c[0] + r, c[1] + r]); }
        if (e.cung) { var c2 = lay(e.cung.tam), r2_ = so(e.cung.r, 1); all.push([c2[0] - r2_, c2[1] - r2_], [c2[0] + r2_, c2[1] + r2_]); }
        if (e.vat) { var v = lay(e.vat.tam), rw = so(e.vat.rong, 1) / 2, rh = so(e.vat.cao, 1) / 2; all.push([v[0] - rw, v[1] - rh], [v[0] + rw, v[1] + rh]); }
        if (e.qua_cau) { var q = lay(e.qua_cau.tam), rq = so(e.qua_cau.r, 0.3); all.push([q[0] - rq, q[1] - rq], [q[0] + rq, q[1] + rq]); }
        if (e.linh_kien) { all.push(lay(e.linh_kien.tu), lay(e.linh_kien.den)); }
        if (e.chu && e.chu.tai) all.push(lay(e.chu.tai));
      } catch (er) { /* báo khi vẽ */ }
    });
    if (!all.length) all = [[0, 0], [1, 1]];
    var minx = Math.min.apply(null, all.map(function (p) { return p[0]; })), maxx = Math.max.apply(null, all.map(function (p) { return p[0]; }));
    var miny = Math.min.apply(null, all.map(function (p) { return p[1]; })), maxy = Math.max.apply(null, all.map(function (p) { return p[1]; }));
    var spanx = Math.max(maxx - minx, 1e-6), spany = Math.max(maxy - miny, 1e-6);
    var maxW = so(h.rong, 300), maxH = so(h.cao, 240), pad = 26;
    var k = Math.min((maxW - 2 * pad) / spanx, (maxH - 2 * pad) / spany);
    if (!isFinite(k) || k <= 0) k = 40;
    var W = spanx * k + 2 * pad, H = spany * k + 2 * pad;
    function P(p) { var q = lay(p); return [pad + (q[0] - minx) * k, H - pad - (q[1] - miny) * k]; }
    var tam = [W / 2, H / 2], b = '';
    var dinhDaGiac = {};
    ve.forEach(function (e, i) {
      try {
        if (e.da_giac) {
          var pts = e.da_giac.map(P);
          e.da_giac.forEach(function (n) { if (typeof n === 'string') dinhDaGiac[n] = 1; });
          b += '<polygon points="' + pts.map(function (q) { return r2(q[0]) + ',' + r2(q[1]); }).join(' ') + '" fill="' + (e.to ? (e.to === true || e.to === 'nhat' ? '#e3ecf8' : mau(e.to)) : 'none') +
            '" fill-opacity="' + (e.to ? 0.8 : 0) + '" stroke="' + mau(e.mau) + '" stroke-width="1.4"' + (e.net === 'dut' ? ' stroke-dasharray="5,4"' : '') + '/>';
        } else if (e.doan) {
          b += duong(e.doan.map(P), { mau: mau(e.mau), dut: e.net === 'dut', day: e.day || 1.4 });
          if (e.nhan) { var a = P(e.doan[0]), c = P(e.doan[e.doan.length - 1]); b += nhanGiua(a, c, e.nhan, e.mau); }
        } else if (e.duong_thang) {
          var p1 = P(e.duong_thang[0]), p2 = P(e.duong_thang[1]), dx = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.hypot(dx, dy) || 1, ex = so(e.keo_dai, 0.25);
          b += duong([[p1[0] - dx * ex, p1[1] - dy * ex], [p2[0] + dx * ex, p2[1] + dy * ex]], { mau: mau(e.mau), dut: e.net === 'dut' });
          if (e.nhan) b += chu(p2[0] + dx * ex + 4, p2[1] + dy * ex, e.nhan, { nghieng: true });
          void L;
        } else if (e.mui_ten) {
          var m1 = P(e.mui_ten[0]), m2 = P(e.mui_ten[1]);
          b += muiTen(m1[0], m1[1], m2[0], m2[1], { mau: mau(e.mau), day: e.day || 1.6, dut: e.net === 'dut' });
          if (e.nhan) b += nhanGiua(m1, m2, e.nhan, e.mau, true);
        } else if (e.duong_tron) {
          var ct = P(e.duong_tron.tam);
          b += '<circle cx="' + r2(ct[0]) + '" cy="' + r2(ct[1]) + '" r="' + r2(so(e.duong_tron.r, 1) * k) + '" fill="none" stroke="' + mau(e.mau) + '" stroke-width="1.4"' + (e.net === 'dut' ? ' stroke-dasharray="5,4"' : '') + '/>';
        } else if (e.cung) {
          var cc = P(e.cung.tam), rr = so(e.cung.r, 1) * k, g1 = so(e.cung.tu_goc, 0) * Math.PI / 180, g2 = so(e.cung.den_goc, 180) * Math.PI / 180, arc = [];
          for (var t = 0; t <= 60; t++) { var g = g1 + (g2 - g1) * t / 60; arc.push([cc[0] + rr * Math.cos(g), cc[1] - rr * Math.sin(g)]); }
          b += duong(arc, { mau: mau(e.mau), dut: e.net === 'dut' });
        } else if (e.lo_xo) {
          b += loXo(P(e.lo_xo[0]), P(e.lo_xo[1]), so(e.vong, 8), mau(e.mau));
        } else if (e.mat_dat) {
          b += matDat(P(e.mat_dat[0]), P(e.mat_dat[1]), e.phia || 'duoi');
        } else if (e.vat) {
          var vc = P(e.vat.tam), vw = so(e.vat.rong, 1) * k, vh = so(e.vat.cao, 1) * k;
          b += '<rect x="' + r2(vc[0] - vw / 2) + '" y="' + r2(vc[1] - vh / 2) + '" width="' + r2(vw) + '" height="' + r2(vh) + '" rx="3" fill="' + (e.vat.to === false ? '#fff' : '#e6ebf2') + '" stroke="#111" stroke-width="1.4"/>';
          if (e.vat.nhan) b += chu(vc[0], e.vat.nhan_ngoai ? vc[1] - vh / 2 - 6 : vc[1] + 5, e.vat.nhan, { neo: 'middle', nghieng: true, dam: true });
        } else if (e.qua_cau) {
          var qc = P(e.qua_cau.tam), qr = Math.max(so(e.qua_cau.r, 0.3) * k, 3);
          b += '<circle cx="' + r2(qc[0]) + '" cy="' + r2(qc[1]) + '" r="' + r2(qr) + '" fill="' + (e.qua_cau.to === false ? '#fff' : '#cfd6df') + '" stroke="#111" stroke-width="1.3"/>';
          if (e.qua_cau.nhan) b += chu(qc[0] + (e.qua_cau.nhan_trai ? -qr - 5 : qr + 5), qc[1] - qr * 0.4, e.qua_cau.nhan, { neo: e.qua_cau.nhan_trai ? 'end' : 'start', nghieng: true, dam: true });
        } else if (e.goc) {
          b += kyHieuGoc(P(e.goc[0]), P(e.goc[1]), P(e.goc[2]), e.nhan, e.vuong);
        } else if (e.kich_thuoc) {
          b += kichThuoc(P(e.kich_thuoc[0]), P(e.kich_thuoc[1]), e.nhan, so(e.lech, 0) * k);
        } else if (e.linh_kien) {
          b += linhKien(P(e.linh_kien.tu), P(e.linh_kien.den), e.linh_kien);
        } else if (e.chu) {
          var cp = P(e.chu.tai);
          b += chu(cp[0], cp[1], e.chu.noi_dung, { neo: e.chu.neo === 'trai' ? 'start' : e.chu.neo === 'phai' ? 'end' : 'middle', nghieng: !!e.chu.nghieng, co: so(e.chu.co, 13) });
        } else {
          canhBao.push('Nét vẽ ' + (i + 1) + ' không rõ loại.');
        }
      } catch (er) { canhBao.push('Nét vẽ ' + (i + 1) + ': ' + er.message); }
    });
    // Nhãn điểm: đặt ra xa tâm hình
    var an = h.an_diem || [], hienCham = h.cham !== false;
    Object.keys(diem).forEach(function (n) {
      if (an.indexOf(n) !== -1 || /^_/.test(n)) return;
      var p = P(n), vx = p[0] - tam[0], vy = p[1] - tam[1], L = Math.hypot(vx, vy) || 1;
      var vt = h.vi_tri_nhan && h.vi_tri_nhan[n], ux = vx / L, uy = vy / L;
      if (vt) { ux = vt === 'trai' ? -1 : vt === 'phai' ? 1 : 0; uy = vt === 'tren' ? -1 : vt === 'duoi' ? 1 : 0; }
      if (hienCham && !dinhDaGiac[n]) b += '<circle cx="' + r2(p[0]) + '" cy="' + r2(p[1]) + '" r="2.2" fill="#111"/>';
      b += chu(p[0] + ux * 11, p[1] + uy * 11 + 4.5, n, { neo: 'middle', nghieng: true });
    });
    return { w: W, h: H, svg: boc(W, H, b) };
  }
  function nhanGiua(a, c, s, m, vecto) {
    var mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1;
    var nx = -dy / L, ny = dx / L;
    if (ny > 0) { nx = -nx; ny = -ny; }
    var x = mx + nx * 12, y = my + ny * 12 + 4, out = chu(x, y, s, { neo: 'middle', nghieng: true, mau: mau(m) });
    if (vecto) out += '<line x1="' + r2(x - 5) + '" y1="' + r2(y - 14) + '" x2="' + r2(x + 6) + '" y2="' + r2(y - 14) + '" stroke="' + mau(m) + '" stroke-width="1"/><polygon points="' + r2(x + 8) + ',' + r2(y - 14) + ' ' + r2(x + 4) + ',' + r2(y - 16) + ' ' + r2(x + 4) + ',' + r2(y - 12) + '" fill="' + mau(m) + '"/>';
    return out;
  }
  function loXo(a, c, n, m) {
    var dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, amp = 6, lead = Math.min(10, L * 0.1);
    var pts = [a, [a[0] + ux * lead, a[1] + uy * lead]], body = L - 2 * lead, steps = Math.max(2, Math.round(n)) * 2;
    for (var i = 1; i < steps; i++) {
      var t = lead + body * i / steps, s = i % 2 ? 1 : -1;
      pts.push([a[0] + ux * t + nx * amp * s, a[1] + uy * t + ny * amp * s]);
    }
    pts.push([c[0] - ux * lead, c[1] - uy * lead], c);
    return duong(pts, { mau: m, day: 1.3 });
  }
  function matDat(a, c, phia) {
    var dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    if ((phia === 'duoi' && ny < 0) || (phia === 'tren' && ny > 0) || (phia === 'trai' && nx > 0) || (phia === 'phai' && nx < 0)) { nx = -nx; ny = -ny; }
    var out = duong([a, c], { day: 1.6 });
    for (var t = 4; t < L; t += 8) {
      var x = a[0] + ux * t, y = a[1] + uy * t;
      out += duong([[x, y], [x + nx * 7 - ux * 6, y + ny * 7 - uy * 6]], { day: 0.8 });
    }
    return out;
  }
  function kyHieuGoc(A, B, C, nhan, vuong) {
    var a1 = Math.atan2(A[1] - B[1], A[0] - B[0]), a2 = Math.atan2(C[1] - B[1], C[0] - B[0]), out = '';
    var d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    if (vuong) {
      var s = 9, p1 = [B[0] + s * Math.cos(a1), B[1] + s * Math.sin(a1)], p3 = [B[0] + s * Math.cos(a2), B[1] + s * Math.sin(a2)];
      out += duong([p1, [p1[0] + p3[0] - B[0], p1[1] + p3[1] - B[1]], p3], { day: 1 });
    } else {
      var arc = [], r = 16;
      for (var i = 0; i <= 24; i++) { var g = a1 + d * i / 24; arc.push([B[0] + r * Math.cos(g), B[1] + r * Math.sin(g)]); }
      out += duong(arc, { day: 1 });
    }
    if (nhan) { var gm = a1 + d / 2; out += chu(B[0] + 28 * Math.cos(gm), B[1] + 28 * Math.sin(gm) + 4, nhan, { neo: 'middle', nghieng: true }); }
    return out;
  }
  function kichThuoc(a, c, nhan, lech) {
    var dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    var a2 = [a[0] + nx * lech, a[1] + ny * lech], c2 = [c[0] + nx * lech, c[1] + ny * lech], out = '';
    if (lech) out += duong([a, a2], { day: 0.8 }) + duong([c, c2], { day: 0.8 });
    out += muiTen(a2[0], a2[1], c2[0], c2[1], { dai: 7, rong: 3, day: 1 }) + muiTen(c2[0], c2[1], a2[0], a2[1], { dai: 7, rong: 3, day: 1 });
    if (nhan) out += nhanGiua(a2, c2, nhan);
    return out;
  }
  function linhKien(a, c, lk) {
    var dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy) || 1, goc = Math.atan2(dy, dx) * 180 / Math.PI, s = Math.min(30, L * 0.6), h = s / 2;
    var mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2, ux = dx / L, uy = dy / L, out = '';
    out += duong([a, [mx - ux * h, my - uy * h]], { day: 1.3 }) + duong([[mx + ux * h, my + uy * h], c], { day: 1.3 });
    var g = '', loai = String(lk.loai || '');
    if (loai === 'dien_tro' || loai === 'bien_tro') {
      g = '<rect x="' + (-h) + '" y="-5" width="' + s + '" height="10" fill="#fff" stroke="#111" stroke-width="1.3"/>';
      if (loai === 'bien_tro') g += muiTen(-h + 2, 10, h - 2, -10, { dai: 6, rong: 2.6, day: 1 });
    } else if (loai === 'nguon') {
      g = '<line x1="-3" y1="-11" x2="-3" y2="11" stroke="#111" stroke-width="1.4"/><line x1="3" y1="-6" x2="3" y2="6" stroke="#111" stroke-width="3"/>' +
        '<line x1="' + (-h) + '" y1="0" x2="-3" y2="0" stroke="#111" stroke-width="1.3"/><line x1="3" y1="0" x2="' + h + '" y2="0" stroke="#111" stroke-width="1.3"/>';
    } else if (loai === 'tu_dien') {
      g = '<line x1="-3" y1="-10" x2="-3" y2="10" stroke="#111" stroke-width="1.6"/><line x1="3" y1="-10" x2="3" y2="10" stroke="#111" stroke-width="1.6"/>' +
        '<line x1="' + (-h) + '" y1="0" x2="-3" y2="0" stroke="#111" stroke-width="1.3"/><line x1="3" y1="0" x2="' + h + '" y2="0" stroke="#111" stroke-width="1.3"/>';
    } else if (loai === 'den') {
      g = '<circle r="9" fill="#fff" stroke="#111" stroke-width="1.3"/><line x1="-6.4" y1="-6.4" x2="6.4" y2="6.4" stroke="#111"/><line x1="-6.4" y1="6.4" x2="6.4" y2="-6.4" stroke="#111"/>' +
        '<line x1="' + (-h) + '" y1="0" x2="-9" y2="0" stroke="#111" stroke-width="1.3"/><line x1="9" y1="0" x2="' + h + '" y2="0" stroke="#111" stroke-width="1.3"/>';
    } else if (loai === 'ampe_ke' || loai === 'von_ke' || loai === 'dien_ke') {
      var k = loai === 'ampe_ke' ? 'A' : loai === 'von_ke' ? 'V' : 'G';
      g = '<circle r="10" fill="#fff" stroke="#111" stroke-width="1.3"/>' + '<text x="0" y="4.5" text-anchor="middle" font-family="' + FONT + '" font-size="13" font-weight="bold" transform="rotate(' + r2(-goc) + ')">' + k + '</text>' +
        '<line x1="' + (-h) + '" y1="0" x2="-10" y2="0" stroke="#111" stroke-width="1.3"/><line x1="10" y1="0" x2="' + h + '" y2="0" stroke="#111" stroke-width="1.3"/>';
    } else if (loai === 'khoa') {
      g = '<line x1="' + (-h) + '" y1="0" x2="-8" y2="0" stroke="#111" stroke-width="1.3"/><circle cx="-8" cy="0" r="1.8" fill="#111"/><circle cx="8" cy="0" r="1.8" fill="#111"/>' +
        (lk.dong ? '<line x1="-8" y1="0" x2="8" y2="0" stroke="#111" stroke-width="1.5"/>' : '<line x1="-8" y1="0" x2="7" y2="-8" stroke="#111" stroke-width="1.5"/>') +
        '<line x1="8" y1="0" x2="' + h + '" y2="0" stroke="#111" stroke-width="1.3"/>';
    } else if (loai === 'cuon_cam') {
      var p = 'M' + (-h) + ',0';
      for (var i = 0; i < 4; i++) p += ' a' + (s / 8) + ',' + (s / 8) + ' 0 0 1 ' + (s / 4) + ',0';
      g = '<path d="' + p + '" fill="none" stroke="#111" stroke-width="1.4"/>';
    } else if (loai === 'day') {
      g = '<line x1="' + (-h) + '" y1="0" x2="' + h + '" y2="0" stroke="#111" stroke-width="1.3"/>';
    } else {
      throw new Error('linh kiện "' + loai + '" chưa hỗ trợ');
    }
    out += '<g transform="translate(' + r2(mx) + ',' + r2(my) + ') rotate(' + r2(goc) + ')">' + g + '</g>';
    if (lk.nhan) { var nx = -uy, ny = ux; if (ny > 0) { nx = -nx; ny = -ny; } out += chu(mx + nx * 18, my + ny * 18 + 4, lk.nhan, { neo: 'middle', nghieng: true }); }
    return out;
  }

  /* ---------- Bảng biến thiên ---------- */
  function bangBienThien(h, canhBao) {
    var xs = (h.x || []).map(String), n = xs.length;
    if (n < 2) throw new Error('bảng biến thiên cần ít nhất 2 giá trị x');
    var dh = (h.dao_ham || []).map(String), hm = h.ham || [];
    var c0 = 60, W = so(h.rong, Math.max(340, c0 + 80 * (n - 1) + 40)), r1 = 30, r2_ = dh.length ? 30 : 0, r3 = 84, H = r1 + r2_ + r3 + 2;
    var step = (W - c0 - 40) / (n - 1);
    function X(i) { return c0 + 20 + i * step; }
    var b = '<rect x="1" y="1" width="' + (W - 2) + '" height="' + (H - 2) + '" fill="none" stroke="#111" stroke-width="1.3"/>' +
      duong([[c0, 1], [c0, H - 1]], { day: 1.2 }) + duong([[1, r1], [W - 1, r1]], { day: 1.2 }) + (r2_ ? duong([[1, r1 + r2_], [W - 1, r1 + r2_]], { day: 1.2 }) : '');
    b += chu(c0 / 2, r1 / 2 + 5, h.bien || 'x', { neo: 'middle', nghieng: true });
    if (r2_) b += chu(c0 / 2, r1 + r2_ / 2 + 5, h.ten_dao_ham || "f'(x)", { neo: 'middle', nghieng: true });
    b += chu(c0 / 2, r1 + r2_ + r3 / 2 + 5, h.ten_ham || 'f(x)', { neo: 'middle', nghieng: true });
    xs.forEach(function (v, i) { b += chu(X(i), r1 / 2 + 5, v, { neo: 'middle' }); });
    // Dòng đạo hàm: phần tử chẵn ở các mốc x (0, ||, rỗng), phần tử lẻ ở khoảng giữa (+, −)
    if (r2_) {
      if (dh.length !== 2 * n - 1) canhBao.push('Dòng đạo hàm nên có ' + (2 * n - 1) + ' phần tử (mốc và khoảng xen kẽ).');
      dh.forEach(function (v, j) {
        var x = j % 2 ? (X((j - 1) / 2) + X((j + 1) / 2)) / 2 : X(j / 2);
        if (v === '||') b += duong([[x - 2, r1], [x - 2, H - 1]], { day: 1 }) + duong([[x + 2, r1], [x + 2, H - 1]], { day: 1 });
        else if (v) b += chu(x, r1 + r2_ / 2 + 5, v.replace('-', '−'), { neo: 'middle', co: 14 });
      });
    }
    var top = r1 + r2_ + 16, bot = H - 12, pos = [];
    hm.forEach(function (o, i) {
      if (i >= n) return;
      o = o && typeof o === 'object' ? o : { gt: String(o) };
      var y = o.vt === 'tren' ? top : o.vt === 'duoi' ? bot : (top + bot) / 2;
      var x = X(i), moc = dh[2 * i] === '||';
      if (moc) {
        if (o.trai != null) b += chu(x - 6, (o.vt_trai === 'tren' ? top : bot), o.trai, { neo: 'end' });
        if (o.phai != null) b += chu(x + 6, (o.vt_phai === 'tren' ? top : bot), o.phai, { neo: 'start' });
        pos.push({ x: x, y: null, yt: o.vt_trai === 'tren' ? top : bot, yp: o.vt_phai === 'tren' ? top : bot });
      } else {
        if (o.gt != null && o.gt !== '') b += chu(x, y, o.gt, { neo: 'middle' });
        pos.push({ x: x, y: y });
      }
    });
    for (var i = 0; i + 1 < pos.length; i++) {
      var a = pos[i], c = pos[i + 1];
      var y1 = a.y == null ? a.yp : a.y, y2 = c.y == null ? c.yt : c.y;
      if (y1 === y2) continue;
      var x1 = a.x + (a.y == null ? 14 : 14), x2 = c.x - 14;
      var yy1 = y1 + (y1 < y2 ? 6 : -14), yy2 = y2 + (y2 < y1 ? 6 : -14);
      b += muiTen(x1, yy1, x2, yy2, { day: 1.2 });
    }
    return { w: W, h: H, svg: boc(W, H, b) };
  }

  /* ---------- Biểu đồ cột ---------- */
  function bieuDo(h) {
    var nhom = (h.nhom || []).map(String), day = (h.day || []).filter(function (d) { return Array.isArray(d.gia_tri); });
    if (!nhom.length || !day.length) throw new Error('biểu đồ cần "nhom" và "day"');
    var maxV = so((h.y || {}).max, Math.max.apply(null, day.map(function (d) { return Math.max.apply(null, d.gia_tri.map(Number)); })) * 1.15);
    var W = so(h.rong, Math.max(320, nhom.length * day.length * 26 + nhom.length * 24 + 80)), H = so(h.cao, 230);
    var ml = 46, mr = 16, mt = h.tieu_de ? 42 : 18, mb = day.length > 1 ? 48 : 32, pw = W - ml - mr, ph = H - mt - mb;
    var b = '', vy = vachTu({ min: 0, max: maxV, buoc: (h.y || {}).buoc });
    if (h.tieu_de) b += chu(W / 2, 17, h.tieu_de, { neo: 'middle', dam: true, co: 14 });
    function sy(v) { return mt + ph - v / maxV * ph; }
    vy.forEach(function (v) { b += duong([[ml, sy(v)], [ml + pw, sy(v)]], { mau: '#ccd3dc', day: 0.7 }) + chu(ml - 5, sy(v) + 4, fmtSo(v), { neo: 'end', co: 11 }); });
    b += duong([[ml, mt - 6], [ml, mt + ph], [ml + pw, mt + ph]], { day: 1.2 });
    if ((h.y || {}).nhan) b += chu(ml + 4, mt - 8, h.y.nhan, { co: 11.5 });
    var nhomW = pw / nhom.length, cotW = Math.min(34, (nhomW - 14) / day.length), TO = ['#5b7db1', '#d08c3c', '#6aa56a', '#a0679e'];
    nhom.forEach(function (ten, i) {
      var x0 = ml + i * nhomW + (nhomW - cotW * day.length) / 2;
      day.forEach(function (d, j) {
        var v = so(d.gia_tri[i], 0), x = x0 + j * cotW, y = sy(v);
        b += '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(cotW - 2) + '" height="' + r2(mt + ph - y) + '" fill="' + (d.mau ? mau(d.mau) : TO[j % 4]) + '"/>';
        if (h.hien_so !== false) b += chu(x + cotW / 2 - 1, y - 4, fmtSo(v), { neo: 'middle', co: 10.5 });
      });
      b += chu(ml + i * nhomW + nhomW / 2, mt + ph + 15, ten, { neo: 'middle', co: 11.5 });
    });
    if (day.length > 1) {
      var lx = ml;
      day.forEach(function (d, j) {
        b += '<rect x="' + lx + '" y="' + (H - 16) + '" width="10" height="10" fill="' + (d.mau ? mau(d.mau) : TO[j % 4]) + '"/>' + chu(lx + 14, H - 7, d.ten || ('Dãy ' + (j + 1)), { co: 11.5 });
        lx += 24 + String(d.ten || 'Dãy 1').length * 6.5;
      });
    }
    return { w: W, h: H, svg: boc(W, H, b) };
  }

  /* ---------- Bảng số liệu (HTML) ---------- */
  function bangHtml(h) {
    var cot = (h.tieu_de_cot || []).map(String), hang = (h.hang || []).filter(Array.isArray);
    var td = 'border:1px solid #444;padding:3px 8px;text-align:center';
    return '<table style="border-collapse:collapse;margin:4px 0" border="1" cellspacing="0" cellpadding="3">' +
      (cot.length ? '<tr>' + cot.map(function (c) { return '<th style="' + td + '">' + xesc(c) + '</th>'; }).join('') + '</tr>' : '') +
      hang.map(function (r) { return '<tr>' + r.map(function (c) { return '<td style="' + td + '">' + xesc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
  }

  /* ---------- Công thức cấu tạo (SMILES) ---------- */
  var sdP = null;
  function taiSmiles() {
    if (window.SmilesDrawer) return Promise.resolve(window.SmilesDrawer);
    if (!sdP) sdP = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/smiles-drawer@2.4.2/dist/smiles-drawer.min.js';
      s.onload = function () { ok(window.SmilesDrawer); }; s.onerror = function () { sdP = null; no(new Error('Không tải được thư viện vẽ công thức hóa học.')); };
      document.head.appendChild(s);
    });
    return sdP;
  }
  function hoaHoc(h) {
    var W = so(h.rong, 260), H = so(h.cao, 180);
    return taiSmiles().then(function (SD) {
      return new Promise(function (ok, no) {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', W); svg.setAttribute('height', H);
        SD.parse(String(h.smiles || ''), function (tree) {
          try {
            new SD.SvgDrawer({ width: W, height: H, bondThickness: 1.1, fontSizeLarge: 11, fontSizeSmall: 7, padding: 14 }).draw(tree, svg, 'light', false);
            svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
            var inner = svg.outerHTML, b = '';
            if (h.ten) b = chu(W / 2, H + 16, h.ten, { neo: 'middle', co: 12.5 });
            var outer = boc(W, H + (h.ten ? 24 : 0), '<g>' + inner.replace(/^<svg/, '<svg x="0" y="0"') + '</g>' + b);
            ok({ w: W, h: H + (h.ten ? 24 : 0), svg: outer });
          } catch (e) { no(e); }
        }, function (e) { no(new Error('Chuỗi SMILES không hợp lệ: ' + (e && e.message || e))); });
      });
    });
  }

  /* ---------- Điểm vào ---------- */
  function docSpec(h) {
    if (!h) return null;
    if (typeof h === 'string') { try { h = JSON.parse(h); } catch (e) { throw new Error('Mô tả hình không phải JSON hợp lệ.'); } }
    if (typeof h !== 'object' || LOAI.indexOf(h.loai) === -1) throw new Error('Loại hình không hợp lệ. Dùng một trong: ' + LOAI.join(', ') + '.');
    return h;
  }
  function veDong(h, canhBao) {
    if (h.loai === 'do_thi') return doThi(h, canhBao);
    if (h.loai === 'so_do') return soDo(h, canhBao);
    if (h.loai === 'bang_bien_thien') return bangBienThien(h, canhBao);
    if (h.loai === 'bieu_do') return bieuDo(h, canhBao);
    if (h.loai === 'nhieu_hinh') return nhieuHinh(h, canhBao);
    throw new Error('Loại hình "' + h.loai + '" không vẽ được ở đây.');
  }
  /* Vẽ thành SVG. Trả về Promise<{w, h, svg, canh_bao}> hoặc {html} với bảng số liệu, {anh_id} với ảnh tải lên. */
  function ve(spec) {
    return Promise.resolve().then(function () {
      var h = docSpec(spec), cb = [];
      if (!h) return null;
      if (h.loai === 'bang') return { html: bangHtml(h), canh_bao: cb };
      if (h.loai === 'anh') return { anh_id: String(h.anh_id || ''), mo_ta: h.mo_ta || '', rong: so(h.rong, 0), canh_bao: cb };
      if (h.loai === 'hoa_hoc') return hoaHoc(h).then(function (r) { r.canh_bao = cb; return r; });
      var r = veDong(h, cb); r.canh_bao = cb; return r;
    });
  }
  /* SVG -> PNG (dataURL), tỉ lệ 2 cho nét rõ khi in. */
  function png(svg, w, h, tiLe) {
    tiLe = tiLe || 2;
    return new Promise(function (ok, no) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = Math.round(w * tiLe); c.height = Math.round(h * tiLe);
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          ok(c.toDataURL('image/png'));
        } catch (e) { no(e); }
      };
      img.onerror = function () { no(new Error('Không chuyển được hình sang ảnh PNG.')); };
      setTimeout(function () { no(new Error('Chuyển hình sang ảnh PNG quá lâu.')); }, 15000);
      img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    });
  }

  KT.hinh = { LOAI: LOAI, ve: ve, png: png, docSpec: docSpec, bienDich: bienDich, bangHtml: bangHtml };
})();
