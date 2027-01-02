/* Bộ tính ma trận và bảng đặc tả: phép tính do mã chạy, không giao cho AI.
   AI chỉ đề xuất nội dung (chủ đề, đơn vị kiến thức, yêu cầu cần đạt, trọng số). */
(function (root) {
  'use strict';
  var MUC = ['BIET', 'HIEU', 'VANDUNG'];
  var MUC_TEN = { BIET: 'Nhận biết', HIEU: 'Thông hiểu', VANDUNG: 'Vận dụng' };
  var DANG = ['MC', 'DS', 'TLN', 'TL'];
  /* Thang mức độ: mặc định Nhận biết – Thông hiểu – Vận dụng; kỳ thi học sinh giỏi (cfg.thang = 'hsg')
     dùng Thông hiểu – Vận dụng – Vận dụng cao. Mã nội bộ vẫn là BIET, HIEU, VANDUNG. */
  var TEN_HSG = { BIET: 'Thông hiểu', HIEU: 'Vận dụng', VANDUNG: 'Vận dụng cao' };
  function tenMuc(thang) { return thang === 'hsg' ? TEN_HSG : MUC_TEN; }
  function nganMuc(thang) { return thang === 'hsg' ? ['Thông hiểu', 'Vận dụng', 'Vận dụng cao'] : ['Biết', 'Hiểu', 'Vận dụng']; }
  function kyHieuMuc(thang) { return thang === 'hsg' ? ['TH', 'VD', 'VDC'] : ['NB', 'TH', 'VD']; }
  function doiCot(cot, thang) {
    if (thang !== 'hsg') return cot;
    var n = nganMuc(''), m = nganMuc('hsg');
    return cot.map(function (c) { for (var i = 2; i >= 0; i--) { var k = c.lastIndexOf(n[i]); if (k > 0 && k + n[i].length === c.length) return c.substring(0, k) + m[i]; } return c; });
  }
  var DANG_TEN = { MC: 'MC', DS: 'ĐS', TLN: 'TLN', TL: 'TL' };
  /* Điểm được quy đổi sang số nguyên "đơn vị": mặc định 0,25 điểm (Q = 4). Đề có điểm lẻ khác
     (ví dụ trả lời ngắn 0,7 điểm của đề HSG Toán) dùng đơn vị 0,05 (Q = 20) hoặc 0,01 (Q = 100). */
  var Q = 4;
  function laNguyen(x) { return Math.abs(x - Math.round(x)) < 1e-6; }
  function datQ(cfg) {
    var vals = [cfg.tong_diem, cfg.mc.u, cfg.ds.u, cfg.tln.u].concat(MUC.map(function (m) { return cfg.tl[m] ? cfg.tl[m].d : 0; }))
      .concat(cfg.ti_le_muc.map(function (p) { return cfg.tong_diem * p / 100; }));
    var ds = [4, 20, 100];
    for (var i = 0; i < ds.length; i++) if (vals.every(function (v) { return laNguyen((Number(v) || 0) * ds[i]); })) { Q = ds[i]; return Q; }
    Q = 100; return Q;
  }

  function r2(x) { return Math.round(x * 100) / 100; }
  function toUnits(p) { return Math.round(p * Q); }

  /* Đơn vị điểm của một "ô" (một câu hoặc một ý) ở mỗi dạng, tính bằng đơn vị 0,25. */
  function unitPts(cfg) {
    datQ(cfg);
    return {
      MC: toUnits(cfg.mc.u), DS: toUnits(cfg.ds.u), TLN: toUnits(cfg.tln.u),
      TL: MUC.map(function (m) { var t = cfg.tl[m]; return t && t.n ? toUnits(t.d) / t.n : 0; })
    };
  }

  /* Các cách chia n đơn vị cho 3 mức (BIET, HIEU, VANDUNG). */
  function comps(n) {
    var out = [];
    for (var a = 0; a <= n; a++) for (var b = 0; a + b <= n; b++) out.push([a, b, n - a - b]);
    return out;
  }

  /* Tìm số đơn vị mỗi dạng ở mỗi mức sao cho điểm theo mức đúng tỉ lệ yêu cầu. */
  function chiaMuc(cfg) {
    var u = unitPts(cfg);
    var tong = toUnits(cfg.tong_diem);
    var tieu = cfg.ti_le_muc.map(function (p) { return tong * p / 100; });
    if (tieu.some(function (t) { return Math.abs(t - Math.round(t)) > 1e-9; })) {
      return { error: 'Tỉ lệ mức độ ' + cfg.ti_le_muc.join('-') + '% không ra điểm khớp với điểm mỗi câu. Hãy chỉnh tỉ lệ.' };
    }
    tieu = tieu.map(Math.round);
    var tlU = [0, 0, 0];
    MUC.forEach(function (m, i) { tlU[i] = cfg.tl[m] ? toUnits(cfg.tl[m].d) : 0; });
    var con = tieu.map(function (t, i) { return t - tlU[i]; });
    if (con.some(function (c) { return c < 0; })) return { error: 'Điểm tự luận ở một mức vượt quá điểm của mức đó theo tỉ lệ. Hãy chỉnh điểm tự luận hoặc tỉ lệ mức độ.' };

    var nMC = cfg.mc.n, nDS = cfg.ds.cau * cfg.ds.y, nTLN = cfg.tln.n;
    var sumCon = con[0] + con[1] + con[2];
    var tuyChinh = cfg.tuy_chinh || {};
    var cMC = tuyChinh.MC ? [tuyChinh.MC] : comps(nMC);
    var cDS = tuyChinh.DS ? [tuyChinh.DS] : comps(nDS);
    var cTLN = tuyChinh.TLN ? [tuyChinh.TLN] : comps(nTLN);
    var tot = nMC * u.MC + nDS * u.DS + nTLN * u.TLN;
    if (tot !== sumCon) {
      return { error: 'Điểm trắc nghiệm và đúng/sai (' + r2(tot / Q) + ' điểm) cộng với tự luận không bằng tổng điểm ' + cfg.tong_diem + '. Hãy chỉnh số câu hoặc điểm mỗi câu.' };
    }
    var best = null, bestScore = Infinity;
    var ideal = function (n, un, l) { return sumCon ? n * un * con[l] / sumCon : 0; }; // số đơn vị lý tưởng theo tỉ lệ
    cMC.forEach(function (a) {
      cDS.forEach(function (b) {
        // kiểm tra điểm từng mức trước khi xét TLN để cắt nhanh
        cTLN.forEach(function (c) {
          for (var l = 0; l < 3; l++) { if (a[l] * u.MC + b[l] * u.DS + c[l] * u.TLN !== con[l]) return; }
          var sc = 0;
          for (var k = 0; k < 3; k++) {
            sc += Math.pow(a[k] - ideal(nMC, u.MC, k) / (u.MC || 1) , 2) + Math.pow(b[k] - ideal(nDS, u.DS, k) / (u.DS || 1), 2) + Math.pow(c[k] - ideal(nTLN, u.TLN, k) / (u.TLN || 1), 2);
          }
          if (sc < bestScore) { bestScore = sc; best = { MC: a, DS: b, TLN: c }; }
        });
      });
    });
    if (!best) {
      return { error: 'Không có cách chia số câu/ý theo mức độ cho đúng tỉ lệ ' + cfg.ti_le_muc.join('-') + '%. Hãy đổi số câu, điểm mỗi câu hoặc tỉ lệ, hoặc nhập tay số câu theo từng mức.' };
    }
    best.TL = MUC.map(function (m) { return cfg.tl[m] ? cfg.tl[m].n : 0; });
    return { ok: true, N: best };
  }

  /* Chia đều theo trọng số bằng phương pháp phần dư lớn nhất, tổng luôn đúng bằng n. */
  function chiaTheoTrongSo(n, w, xoay) {
    var s = w.reduce(function (a, b) { return a + b; }, 0) || 1;
    var q = w.map(function (x) { return n * x / s; });
    var fl = q.map(Math.floor);
    var left = n - fl.reduce(function (a, b) { return a + b; }, 0);
    var order = q.map(function (x, i) { return { i: i, f: x - Math.floor(x), t: (i + xoay) % w.length }; })
      .sort(function (a, b) { return b.f - a.f || a.t - b.t; });
    for (var k = 0; k < left; k++) fl[order[k].i]++;
    return fl;
  }

  /* Nếu còn đơn vị kiến thức chưa có câu nào, chuyển một ô cùng dạng, cùng mức từ dòng nhiều câu nhất sang.
     Điểm theo dạng và theo mức không đổi vì các ô cùng loại có cùng điểm. */
  function soCauRow(r) { return ['MC', 'TLN', 'TL'].reduce(function (a, d) { return a + r.o[d][0] + r.o[d][1] + r.o[d][2]; }, 0); }
  function phuDongTrong(rows) {
    var trong = rows.map(function (r, i) { return i; }).filter(function (i) { return soCauRow(rows[i]) + rows[i].o.DS[0] + rows[i].o.DS[1] + rows[i].o.DS[2] === 0; });
    trong.forEach(function (e) {
      var order = rows.map(function (r, i) { return i; }).sort(function (x, y) { return soCauRow(rows[y]) - soCauRow(rows[x]); });
      for (var k = 0; k < order.length; k++) {
        var j = order[k]; if (j === e || soCauRow(rows[j]) < 2) continue;
        var moved = false;
        ['MC', 'TLN', 'TL'].forEach(function (d) {
          if (moved) return;
          for (var l = 0; l < 3; l++) if (rows[j].o[d][l] > 0) { rows[j].o[d][l]--; rows[e].o[d][l]++; moved = true; return; }
        });
        if (moved) break;
      }
    });
  }

  /* Dựng lưới ma trận: mỗi dòng là một đơn vị kiến thức, 4 dạng x 3 mức. */
  function chia(cfg) {
    var dv = cfg.don_vi || [];
    if (!dv.length) return { error: 'Chưa có đơn vị kiến thức nào. Hãy thêm ít nhất một dòng.' };
    var w = dv.map(function (d) { return Math.max(1, Number(d.trong_so) || 1); });
    var m = chiaMuc(cfg);
    if (!m.ok) return m;
    var rows = dv.map(function (d) { return { chu_de: d.chu_de, noi_dung: d.noi_dung, o: { MC: [0, 0, 0], DS: [0, 0, 0], TLN: [0, 0, 0], TL: [0, 0, 0] } }; });
    var x = 0;
    ['MC', 'TLN', 'TL'].forEach(function (d) {
      for (var l = 0; l < 3; l++) {
        var part = chiaTheoTrongSo(m.N[d][l], w, x++);
        part.forEach(function (c, i) { rows[i].o[d][l] += c; });
      }
    });
    // Đúng/sai: mỗi câu thuộc một đơn vị kiến thức; các ý được chia mức xen kẽ giữa các câu.
    var cauRow = chiaTheoTrongSo(cfg.ds.cau, w, x++);
    var mucY = [];
    for (var l2 = 0; l2 < 3; l2++) for (var k = 0; k < m.N.DS[l2]; k++) mucY.push(l2);
    var cauDS = [], rowIdx = [];
    cauRow.forEach(function (c, i) { for (var t = 0; t < c; t++) rowIdx.push(i); });
    for (var j = 0; j < cfg.ds.cau; j++) cauDS.push({ row: rowIdx[j], y: [] });
    for (var p = 0; p < mucY.length; p++) cauDS[p % cfg.ds.cau].y.push(mucY[p]);
    cauDS.forEach(function (c) { c.y.sort(function (a, b) { return a - b; }); c.y.forEach(function (lv) { rows[c.row].o.DS[lv]++; }); });
    phuDongTrong(rows);
    return { ok: true, rows: rows, cau_ds: cauDS, N: m.N };
  }

  /* Tổng hợp từ các ô: điểm từng dòng, tổng theo mức, tổng theo dạng. */
  function tong(grid, cfg) {
    var u = unitPts(cfg), tongDiem = toUnits(cfg.tong_diem);
    var t = { muc: [0, 0, 0], mucDiem: [0, 0, 0], dang: { MC: 0, DS: 0, TLN: 0, TL: 0 }, dangDiem: { MC: 0, DS: 0, TLN: 0, TL: 0 }, diem: 0, cau: 0 };
    grid.rows.forEach(function (r) {
      var dU = 0;
      r.tongMuc = [0, 0, 0];
      DANG.forEach(function (d) {
        for (var l = 0; l < 3; l++) {
          var c = Number(r.o[d][l]) || 0;
          var p = d === 'TL' ? c * u.TL[l] : c * u[d];
          r.tongMuc[l] += c; t.muc[l] += c; t.mucDiem[l] += p; t.dang[d] += c; t.dangDiem[d] += p; dU += p;
        }
      });
      r.diemU = dU; r.diem = r2(dU / Q); r.tiLe = tongDiem ? r2(dU / tongDiem * 100) : 0; t.diem += dU;
    });
    t.mucD = t.mucDiem.map(function (x) { return r2(x / Q); });
    t.diemU = t.diem; t.diem = r2(t.diem / Q); t.tiLe = tongDiem ? r2(t.diemU / tongDiem * 100) : 0;
    return t;
  }

  /* Kiểm tra độc lập: trả về danh sách lỗi, rỗng nghĩa là đạt hết. */
  function kiem(grid, cfg) {
    var e = [], t = tong(grid, cfg), u = unitPts(cfg), tongU = toUnits(cfg.tong_diem);
    var cau = { MC: cfg.mc.n, DS: cfg.ds.cau * cfg.ds.y, TLN: cfg.tln.n };
    ['MC', 'DS', 'TLN'].forEach(function (d) {
      if (t.dang[d] !== cau[d]) e.push((d === 'DS' ? 'Đúng/sai' : d === 'MC' ? 'Trắc nghiệm' : 'Trả lời ngắn') + ': ma trận có ' + t.dang[d] + (d === 'DS' ? ' ý' : ' câu') + ', cấu trúc đề cần ' + cau[d] + '.');
    });
    var tlCan = MUC.reduce(function (a, m) { return a + (cfg.tl[m] ? cfg.tl[m].n : 0); }, 0);
    if (t.dang.TL !== tlCan) e.push('Tự luận: ma trận có ' + t.dang.TL + ' câu, cấu trúc đề cần ' + tlCan + '.');
    if (t.diemU !== tongU) e.push('Tổng điểm là ' + t.diem + ', cần ' + cfg.tong_diem + '.');
    MUC.forEach(function (m, l) {
      var can = tongU * cfg.ti_le_muc[l] / 100;
      if (Math.abs(t.mucDiem[l] - can) > 1e-9) e.push(tenMuc(cfg.thang)[m] + ': ' + r2(t.mucDiem[l] / Q) + ' điểm (' + r2(t.mucDiem[l] / tongU * 100) + '%), cần ' + cfg.ti_le_muc[l] + '%.');
    });
    var tnDiem = (t.dangDiem.MC + t.dangDiem.DS + t.dangDiem.TLN);
    if (cfg.ti_le_tn != null && Math.abs(tnDiem - tongU * cfg.ti_le_tn / 100) > 1e-9) e.push('Tỉ lệ trắc nghiệm: ' + r2(tnDiem / tongU * 100) + '%, cần ' + cfg.ti_le_tn + '%.');
    grid.rows.forEach(function (r, i) { if (r.diemU === 0) e.push('Dòng ' + (i + 1) + ' (' + (r.noi_dung || r.chu_de) + ') chưa có câu hỏi nào.'); });
    return e;
  }

  /* Bảng ma trận 20 cột: tên cột và thứ tự đúng như mẫu. */
  var COT20 = ['STT', 'Chủ đề/Chương', 'Nội dung/ĐVKT',
    'MC-Biết', 'MC-Hiểu', 'MC-Vận dụng', 'ĐS-Biết', 'ĐS-Hiểu', 'ĐS-Vận dụng', 'TLN-Biết', 'TLN-Hiểu', 'TLN-Vận dụng', 'TL-Biết', 'TL-Hiểu', 'TL-Vận dụng',
    'Tổng - Biết', 'Tổng - Hiểu', 'Tổng - Vận dụng', 'Tỉ lệ %', 'Điểm'];
  function bang20(grid, cfg) {
    var t = tong(grid, cfg), out = [];
    grid.rows.forEach(function (r, i) {
      var line = [i + 1, r.chu_de, r.noi_dung];
      DANG.forEach(function (d) { r.o[d].forEach(function (c) { line.push(c); }); });
      r.tongMuc.forEach(function (c) { line.push(c); });
      line.push(r.tiLe, r.diem); out.push(line);
    });
    var cuoi = ['', 'Tổng cộng', ''];
    DANG.forEach(function (d) { for (var l = 0; l < 3; l++) cuoi.push(grid.rows.reduce(function (a, r) { return a + (Number(r.o[d][l]) || 0); }, 0)); });
    t.muc.forEach(function (c) { cuoi.push(c); });
    cuoi.push(t.tiLe, t.diem); out.push(cuoi);
    return { cot: doiCot(COT20, cfg.thang), dong: out };
  }

  /* Đánh số câu theo đúng thứ tự dòng rồi mức, dùng cho bảng đặc tả và cho bước sinh đề. */
  function danhSo(grid) {
    var ma = {}; // ma[dòng][dạng][mức] = [mã câu]
    grid.rows.forEach(function (r, i) { ma[i] = { MC: [[], [], []], DS: [[], [], []], TLN: [[], [], []], TL: [[], [], []] }; });
    var dem = { MC: 0, TLN: 0, TL: 0 }, slots = [];
    // MC, TLN, TL: duyệt theo mức rồi theo dòng để các câu cùng mức đứng gần nhau
    ['MC', 'TLN', 'TL'].forEach(function (d) {
      for (var l = 0; l < 3; l++) {
        grid.rows.forEach(function (r, i) {
          for (var k = 0; k < r.o[d][l]; k++) {
            dem[d]++; var ten = 'C' + dem[d]; ma[i][d][l].push(ten);
            slots.push({ id: d + '-' + dem[d], dang: d, so: dem[d], row: i, muc: MUC[l] });
          }
        });
      }
    });
    // Đúng/sai: theo từng câu, các ý a, b, c, d
    (grid.cau_ds || []).forEach(function (c, j) {
      var y = [];
      c.y.forEach(function (lv, k) {
        var nhan = 'C' + (j + 1) + String.fromCharCode(97 + k); ma[c.row].DS[lv].push(nhan); y.push({ nhan: String.fromCharCode(97 + k), muc: MUC[lv] });
      });
      slots.push({ id: 'DS-' + (j + 1), dang: 'DS', so: j + 1, row: c.row, y: y });
    });
    return { ma: ma, slots: slots };
  }

  var COT16 = ['TT', 'Chủ đề/Chương', 'Nội dung/ĐVKT', 'Yêu cầu cần đạt',
    'MC-Biết', 'MC-Hiểu', 'MC-Vận dụng', 'ĐS-Biết', 'ĐS-Hiểu', 'ĐS-Vận dụng', 'TLN-Biết', 'TLN-Hiểu', 'TLN-Vận dụng', 'TL-Biết', 'TL-Hiểu', 'TL-Vận dụng'];
  function bang16(grid, don_vi, thang) {
    var d = danhSo(grid), out = [];
    grid.rows.forEach(function (r, i) {
      var yc = (don_vi[i] && don_vi[i].yccd) || {};
      for (var l = 0; l < 3; l++) {
        var co = DANG.some(function (g) { return r.o[g][l] > 0; });
        if (!co) continue;
        var tag = '[' + kyHieuMuc(thang)[l] + ']';
        var line = [i + 1, r.chu_de, r.noi_dung, tag + ' ' + (yc[MUC[l]] || '')];
        DANG.forEach(function (g) { for (var k = 0; k < 3; k++) line.push(k === l ? d.ma[i][g][k].join(', ') : ''); });
        out.push(line);
      }
    });
    return { cot: doiCot(COT16, thang), dong: out, slots: d.slots };
  }

  var api = { MUC: MUC, MUC_TEN: MUC_TEN, DANG: DANG, COT20: COT20, COT16: COT16, chia: chia, tong: tong, kiem: kiem,
              bang20: bang20, bang16: bang16, danhSo: danhSo, unitPts: unitPts, toUnits: toUnits,
              tenMuc: tenMuc, nganMuc: nganMuc, kyHieuMuc: kyHieuMuc };
  root.KTSolver = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
