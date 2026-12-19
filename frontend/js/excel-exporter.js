/* ============================================================
 * excel-exporter.js — Ekspor Excel (.xlsx) berumus hidup.
 * - Lazy-load ExcelJS saat tombol ditekan.
 * - Sel turunan memakai { formula, result } tanpa awalan "=".
 * - Hanya fungsi klasik (SUM, SUMIF, ROUNDUP, INT, MOD, MAX, IF,
 *   IFERROR, INDEX/MATCH). Tanpa XLOOKUP/LET/LAMBDA.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;
  const CE = global.CalcEngine;
  const FT = global.FieldTracker;

  const NAVY = "FF0B1F4D";
  const GOLD = "FFD4AF37";
  const GOLD_SOFT = "FFF4EFDD";
  const YELLOW = "FFFFFFE0";
  const MUTED = "FF6B6A63";

  const SH_INPUT = "02_Input_&_Master";
  const SH_DETAIL = "04_RAB_Detail";
  const SH_BOM = "05_Rekap_BoM_AHSP";
  const SH_RING = "01_Ringkasan_RAB";
  const SH_ROOM = "03_Ruangan_&_Ornamen";

  // Baris DB_Harga di 02_Input_&_Master
  const DB_HDR_ROW = 26;
  const DB_FIRST = 27;
  const DB_LAST = 27 + S.DB_HARGA.length - 1; // 123
  const IN = "'" + SH_INPUT + "'!";

  let ExcelJS = null;
  let loadPromise = null;

  /* ================= Anti formula injection & sanitasi ================= */
  function escapeExcelText(s) {
    if (s === null || s === undefined) return "";
    const str = String(s);
    return /^[=+\-@]/.test(str) ? "'" + str : str;
  }
  function sanitizeSheetName(name) {
    return String(name).replace(/[:\\\/\?\*\[\]]/g, "_").slice(0, 31);
  }
  function sanitizeFilename(name) {
    return String(name || "Proyek").replace(/[\\\/:\*\?"<>|]/g, "_").replace(/\s+/g, "_").slice(0, 80);
  }

  /* ================= Lazy load ExcelJS ================= */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }
  async function ensureExcelJS() {
    if (ExcelJS) return ExcelJS;
    if (loadPromise) return loadPromise;
    loadPromise = (async function () {
      if (global.ExcelJS) { ExcelJS = global.ExcelJS; return ExcelJS; }
      try { await loadScript(C.CDN.exceljs); }
      catch (e) { await loadScript(C.VENDOR.exceljs); }
      if (!global.ExcelJS) { loadPromise = null; throw new Error("ExcelJS gagal dimuat"); }
      ExcelJS = global.ExcelJS;
      return ExcelJS;
    })();
    return loadPromise;
  }

  /* ================= Styling ================= */
  function thinBorder() {
    const s = { style: "thin", color: { argb: "FFD6D3CB" } };
    return { top: s, left: s, bottom: s, right: s };
  }
  function styleHeader(cell) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.font = { color: { argb: "FFFFFFFF" }, bold: true, size: 10 };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = thinBorder();
  }
  function styleTitle(cell) {
    cell.font = { bold: true, size: 14, color: { argb: NAVY } };
  }
  function styleInput(cell) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: YELLOW } };
    cell.border = thinBorder();
  }
  function styleTotal(cell) {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GOLD_SOFT } };
    cell.font = { bold: true };
    cell.border = {
      top: { style: "thin", color: { argb: GOLD } },
      bottom: { style: "double", color: { argb: GOLD } }
    };
  }
  function styleMuted(cell) {
    cell.font = { color: { argb: MUTED }, italic: true, size: 9 };
  }

  function setPageA4(ws) {
    ws.pageSetup = {
      paperSize: 9, orientation: "landscape",
      fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 }
    };
  }
  function freezeHeader(ws, colSplit) {
    ws.views = [{ state: "frozen", ySplit: 1, xSplit: colSplit || 0 }];
  }
  function rpFmt() { return '"Rp" #,##0'; }
  function numFmt2() { return '#,##0.00'; }
  function pctFmt() { return '0.0%'; }

  /* ================= Data helpers ================= */
  function hargaPakaiFormula(kode) {
    return 'IFERROR(INDEX(' + IN + '$G$' + DB_FIRST + ':$G$' + DB_LAST + ',MATCH("' + kode + '",' + IN + '$A$' + DB_FIRST + ':$A$' + DB_LAST + ',0)),0)';
  }

  function buildDetailRows(summary) {
    const rows = [];
    summary.bom.list.forEach(function (it) {
      Object.keys(it.tahap).forEach(function (t) {
        rows.push({ tahap: parseInt(t, 10), kode: it.kode_item, nama: it.nama_bahan, kategori: it.kategori, satuan: it.satuan_beli, qty: it.tahap[t], harga: it.harga_pakai });
      });
    });
    summary.ornamen.items.forEach(function (o) {
      rows.push({ tahap: 9, kode: "", nama: o.nama_item, kategori: "Ornamen", satuan: o.satuan, qty: A.parseIndoNumber(o.volume, 0), harga: A.parseIndoNumber(o.harga_satuan, 0) });
    });
    summary.utilitas.items.forEach(function (u) {
      rows.push({ tahap: "MEP", kode: "", nama: u.nama_item, kategori: "MEP", satuan: "ls", qty: 1, harga: A.parseIndoNumber(u.harga_satuan, 0) });
    });
    rows.sort(function (a, b) {
      if (a.tahap === b.tahap) return (a.kode < b.kode ? -1 : 1);
      if (a.tahap === "MEP") return 1;
      if (b.tahap === "MEP") return -1;
      return a.tahap - b.tahap;
    });
    return rows;
  }

  function tahapLabel(t) {
    if (t === "MEP") return "Utilitas & MEP";
    if (t === 9) return "Tahap 9 — Ornamen";
    return "Tahap " + t;
  }

  // Mapping varian -> kode DB_Harga untuk INDEX/MATCH di sheet 03
  const VARIAN_KODE = {
    "Kayu Solid Oven": "MAT-PJN-001", "Engineering HPL": "MAT-PJN-002",
    "Aluminium Kaca Sliding": "MAT-PJN-003", "PVC/UPVC Ekonomis": "MAT-PJN-004",
    "Granit 60x60": "MAT-LNT-001", "Keramik 50x50": "MAT-LNT-002",
    "Keramik Anti-Slip 40x40": "MAT-LNT-003", "Granit 80x80": "MAT-LNT-005",
    "Keramik 40x40": "MAT-LNT-006"
  };

  /* ================= Build sheets ================= */
  function buildRingkasan(wb, project, summary) {
    const ws = wb.addWorksheet(sanitizeSheetName(SH_RING));
    const name = escapeExcelText((project.daftar || {}).nama_proyek || "");
    const tanggal = new Date().toISOString().slice(0, 10);
    const ppn = A.parseIndoNumber(summary.ppnPersen, 11) / 100;
    const overhead = A.parseIndoNumber(summary.overheadPersen, 0) / 100;
    const roundRp = A.parseIndoNumber(summary.roundingRp, 0);

    ws.mergeCells("A1:E1");
    const t = ws.getCell("A1"); t.value = "01 — Ringkasan RAB"; styleTitle(t);

    ws.getCell("A2").value = "Nama Proyek"; ws.mergeCells("B2:C2");
    ws.getCell("B2").value = name;
    ws.getCell("D2").value = "PPN %"; ws.getCell("E2").value = summary.ppnPersen; styleInput(ws.getCell("E2"));

    ws.getCell("A3").value = "Tanggal"; ws.getCell("B3").value = tanggal;
    ws.getCell("D3").value = "Overhead %"; ws.getCell("E3").value = summary.overheadPersen; styleInput(ws.getCell("E3"));

    ws.getCell("D4").value = "Luas (m2)";
    ws.getCell("E4").value = { formula: IN + "$B$22", result: summary.geometry.luasBangunan };

    // Header rekap
    ws.getCell("A5").value = "Rekap Tahap 1-9"; ws.getCell("A5").font = { bold: true, color: { argb: NAVY } };
    ["Tahap", "Biaya", "Bobot %"].forEach(function (h, i) {
      const c = ws.getCell(6, i + 1); c.value = h; styleHeader(c);
    });

    // Tahap 1-8
    let r = 7;
    for (let t = 1; t <= 8; t++, r++) {
      ws.getCell(r, 1).value = "Tahap " + t;
      ws.getCell(r, 2).value = { formula: 'SUMIF(' + "'" + SH_DETAIL + "'" + '!$A:$A,' + t + ',' + "'" + SH_DETAIL + "'" + '!$H:$H)', result: summary.bom.tahapCost[t] || 0 };
      ws.getCell(r, 3).value = { formula: 'B' + r + '/$B$20', result: (summary.bom.tahapCost[t] || 0) / summary.grandTotal };
      ws.getCell(r, 2).numFmt = rpFmt(); ws.getCell(r, 3).numFmt = pctFmt();
    }
    // Tahap 9 & MEP
    ws.getCell(r, 1).value = "Tahap 9 — Ornamen";
    ws.getCell(r, 2).value = { formula: 'SUMIF(' + "'" + SH_DETAIL + "'" + '!$A:$A,9,' + "'" + SH_DETAIL + "'" + '!$H:$H)', result: summary.subtotalOrnamen };
    ws.getCell(r, 3).value = { formula: 'B' + r + '/$B$20', result: summary.subtotalOrnamen / summary.grandTotal };
    ws.getCell(r, 2).numFmt = rpFmt(); ws.getCell(r, 3).numFmt = pctFmt(); r++;

    ws.getCell(r, 1).value = "Utilitas & MEP";
    ws.getCell(r, 2).value = { formula: 'SUMIF(' + "'" + SH_DETAIL + "'" + '!$A:$A,"MEP",' + "'" + SH_DETAIL + "'" + '!$H:$H)', result: summary.subtotalUtilitas };
    ws.getCell(r, 3).value = { formula: 'B' + r + '/$B$20', result: summary.subtotalUtilitas / summary.grandTotal };
    ws.getCell(r, 2).numFmt = rpFmt(); ws.getCell(r, 3).numFmt = pctFmt(); r++;

    // Subtotal tahap 1-8 = B7..B14
    ws.getCell(r, 1).value = "Subtotal Tahap 1-8";
    ws.getCell(r, 2).value = { formula: 'SUM(B7:B14)', result: summary.subtotalTahap18 };
    ws.getCell(r, 2).numFmt = rpFmt(); r++;

    ws.getCell(r, 1).value = "Overhead";
    ws.getCell(r, 2).value = { formula: 'B' + (r - 1) + '*$E$3', result: summary.overheadRp };
    ws.getCell(r, 2).numFmt = rpFmt(); r++;

    ws.getCell(r, 1).value = "PPN";
    ws.getCell(r, 2).value = { formula: '(B17+B15+B16+B18)*$E$2', result: summary.ppnRp };
    ws.getCell(r, 2).numFmt = rpFmt(); r++;

    ws.getCell(r, 1).value = "Grand Total";
    const totalExpr = 'B17+B15+B16+B18+B19';
    ws.getCell(r, 2).value = {
      formula: roundRp > 0 ? ('ROUNDUP((' + totalExpr + ')/' + roundRp + ',0)*' + roundRp) : totalExpr,
      result: summary.grandTotal
    };
    ws.getCell(r, 2).numFmt = rpFmt();
    styleTotal(ws.getCell(r, 1)); styleTotal(ws.getCell(r, 2));

    // Perbandingan mode
    const p = r + 2;
    ws.getCell(p, 1).value = "Perbandingan Mode Anggaran"; ws.getCell(p, 1).font = { bold: true, color: { argb: NAVY } };
    ["Mode", "Total", "Biaya / m2"].forEach(function (h, i) {
      const c = ws.getCell(p + 1, i + 1); c.value = h; styleHeader(c);
    });
    ws.getCell(p + 2, 1).value = "Lengkap dengan Ornamen";
    ws.getCell(p + 2, 2).value = { formula: 'B20', result: summary.grandTotal };
    ws.getCell(p + 2, 3).value = { formula: 'B' + (p + 2) + '/$E$4', result: summary.hargaPerM2 };
    ws.getCell(p + 3, 1).value = "Tanpa Ornamen";
    ws.getCell(p + 3, 2).value = { formula: '(B17+B16+B18)*(1+$E$2)', result: (summary.subtotalTahap18 + summary.subtotalUtilitas + summary.overheadRp) * (1 + ppn) };
    ws.getCell(p + 3, 3).value = { formula: 'B' + (p + 3) + '/$E$4', result: ((summary.subtotalTahap18 + summary.subtotalUtilitas + summary.overheadRp) * (1 + ppn)) / summary.geometry.luasBangunan };
    ws.getCell(p + 2, 2).numFmt = rpFmt(); ws.getCell(p + 3, 2).numFmt = rpFmt();
    ws.getCell(p + 2, 3).numFmt = rpFmt(); ws.getCell(p + 3, 3).numFmt = rpFmt();

    ws.getCell(p + 5, 1).value = "Status Data";
    ws.getCell(p + 5, 2).value = "aktif — Pasar Jatim 2026"; styleMuted(ws.getCell(p + 5, 2));

    ws.columns = [{ width: 24 }, { width: 20 }, { width: 12 }, { width: 12 }, { width: 12 }];
    setPageA4(ws);
    return ws;
  }

  function buildInputMaster(wb, project, summary) {
    const ws = wb.addWorksheet(sanitizeSheetName(SH_INPUT));
    const g = project.grid || {};
    const geo = summary.geometry;

    ws.mergeCells("A1:G1");
    const t = ws.getCell("A1"); t.value = "02 — Input & Master Data"; styleTitle(t);

    ws.getCell("A3").value = "A. Geometri (input kuning)"; ws.getCell("A3").font = { bold: true, color: { argb: NAVY } };
    const geoInputs = [
      ["Panjang P (m)", "panjang_P", "m"], ["Lebar L (m)", "lebar_L", "m"], ["Jarak bp (m)", "jarak_bp", "m"],
      ["Grid X (As)", "grid_X", ""], ["Grid Y (As)", "grid_Y", ""], ["Jumlah Lantai", "jumlah_lantai", ""],
      ["Tinggi Dinding (m)", "tinggi_dinding", "m"], ["Kedalaman Galian (m)", "kedalaman_galian", "m"],
      ["Material Dinding", "material_dinding", ""], ["Model Atap", "model_atap", ""],
      ["Lapis Cat", "lapis_cat", ""], ["Sealer (1/0)", "sealer_aktif", ""], ["ID Provinsi", "id_provinsi", ""]
    ];
    geoInputs.forEach(function (d, i) {
      const r = 4 + i;
      ws.getCell(r, 1).value = d[0];
      let v = g[d[1]];
      if (d[1] === "sealer_aktif") v = A.toBool(v) ? 1 : 0;
      if (d[1] === "id_provinsi") v = project.daftar ? project.daftar.id_provinsi : v;
      ws.getCell(r, 2).value = v; styleInput(ws.getCell(r, 2));
      ws.getCell(r, 3).value = d[2];
    });

    ws.getCell("A18").value = "B. Turunan otomatis"; ws.getCell("A18").font = { bold: true, color: { argb: NAVY } };
    const derived = [
      ["Panjang As L1 (m')", '((B7+1)*B4)+((B8+1)*B5)', geo.panjangAsL1],
      ["Jumlah Kolom (titik)", '(B7+1)*(B8+1)', geo.jumlahKolom],
      ["Keliling Bouwplank (m')", '2*((B4+2*B6)+(B5+2*B6))', geo.kelilingBouwplank],
      ["Luas Bangunan (m2)", 'B4*B5*B9', geo.luasBangunan],
      ["Volume Beton K225 (m3)", '(0.15*0.2*B19)+(0.15*0.2*B20*B10*B9)+(0.15*0.2*B19*B9)+IF(B9=2,(B20*0.8*0.8*0.25)+(B4*B5*0.12),0)', geo.volBetonK225]
    ];
    derived.forEach(function (d, i) {
      const r = 19 + i;
      ws.getCell(r, 1).value = d[0];
      ws.getCell(r, 2).value = { formula: d[1], result: d[2] };
      ws.getCell(r, 2).numFmt = numFmt2();
    });

    ws.getCell("A25").value = "C. DB_Harga (edit kolom F — harga satuan)"; ws.getCell("A25").font = { bold: true, color: { argb: NAVY } };
    const hdr = ["kode_item", "kategori", "nama_bahan", "satuan_beli", "kapasitas_konversi", "harga_satuan", "harga_per_satuan_pakai"];
    hdr.forEach(function (h, i) { const c = ws.getCell(DB_HDR_ROW, i + 1); c.value = h; styleHeader(c); });

    S.DB_HARGA.forEach(function (it, i) {
      const r = DB_FIRST + i;
      ws.getCell(r, 1).value = it.kode_item;
      ws.getCell(r, 2).value = it.kategori;
      ws.getCell(r, 3).value = escapeExcelText(it.nama_bahan);
      ws.getCell(r, 4).value = it.satuan_beli;
      ws.getCell(r, 5).value = it.kapasitas_konversi;
      ws.getCell(r, 6).value = it.harga_satuan; styleInput(ws.getCell(r, 6));
      ws.getCell(r, 7).value = { formula: 'F' + r + '/E' + r, result: it.harga_per_satuan_pakai };
      ws.getCell(r, 6).numFmt = rpFmt();
      ws.getCell(r, 7).numFmt = rpFmt();
    });

    // Katalog_Varian
    const kvStart = DB_LAST + 3;
    ws.getCell(kvStart, 1).value = "D. Katalog_Varian"; ws.getCell(kvStart, 1).font = { bold: true, color: { argb: NAVY } };
    ["kode_varian", "kategori_varian", "nama_varian", "harga_tambahan"].forEach(function (h, i) {
      const c = ws.getCell(kvStart + 1, i + 1); c.value = h; styleHeader(c);
    });
    S.KATALOG_VARIAN.forEach(function (v, i) {
      const r = kvStart + 2 + i;
      ws.getCell(r, 1).value = v.kode_varian;
      ws.getCell(r, 2).value = v.kategori_varian;
      ws.getCell(r, 3).value = escapeExcelText(v.nama_varian);
      ws.getCell(r, 4).value = v.harga_tambahan;
      ws.getCell(r, 4).numFmt = rpFmt();
    });

    ws.columns = [{ width: 26 }, { width: 16 }, { width: 26 }, { width: 12 }, { width: 16 }, { width: 16 }, { width: 18 }];
    freezeHeader(ws, 1);
    setPageA4(ws);
    return ws;
  }

  function buildRuanganOrnamen(wb, project, summary) {
    const ws = wb.addWorksheet(sanitizeSheetName(SH_ROOM));
    ws.mergeCells("A1:H1");
    const t = ws.getCell("A1"); t.value = "03 — Ruangan & Ornamen"; styleTitle(t);

    // Ruangan
    ws.getCell("A3").value = "A. Daftar Ruangan"; ws.getCell("A3").font = { bold: true, color: { argb: NAVY } };
    const rh = ["Nama", "Lt", "P (m)", "L (m)", "Luas (m2)", "Varian Pintu", "Harga Pintu", "Varian Lantai", "Harga Lantai"];
    rh.forEach(function (h, i) { const c = ws.getCell(4, i + 1); c.value = h; styleHeader(c); });

    (project.ruangan || []).forEach(function (rr, i) {
      const r = 5 + i;
      ws.getCell(r, 1).value = escapeExcelText(rr.nama_ruang);
      ws.getCell(r, 2).value = rr.lantai;
      ws.getCell(r, 3).value = rr.panjang;
      ws.getCell(r, 4).value = rr.lebar;
      ws.getCell(r, 5).value = { formula: 'C' + r + '*D' + r, result: A.parseIndoNumber(rr.panjang, 0) * A.parseIndoNumber(rr.lebar, 0) };
      ws.getCell(r, 6).value = escapeExcelText(rr.varian_pintu);
      const pk = VARIAN_KODE[rr.varian_pintu];
      ws.getCell(r, 7).value = pk ? { formula: hargaPakaiFormula(pk), result: CE.hargaPakai(pk) } : 0;
      ws.getCell(r, 8).value = escapeExcelText(rr.varian_lantai);
      const lk = VARIAN_KODE[rr.varian_lantai];
      ws.getCell(r, 9).value = lk ? { formula: hargaPakaiFormula(lk), result: CE.hargaPakai(lk) } : 0;
      ws.getCell(r, 5).numFmt = numFmt2();
      ws.getCell(r, 7).numFmt = rpFmt(); ws.getCell(r, 9).numFmt = rpFmt();
    });

    // Ornamen + custom vendor
    const ornStart = 5 + (project.ruangan || []).length + 2;
    ws.getCell(ornStart, 1).value = "B. Ornamen & Custom Vendor"; ws.getCell(ornStart, 1).font = { bold: true, color: { argb: NAVY } };
    ["Nama", "Zona", "Satuan", "Volume", "Harga Satuan", "Aktif", "Biaya"].forEach(function (h, i) {
      const c = ws.getCell(ornStart + 1, i + 1); c.value = h; styleHeader(c);
    });
    (project.ornamen || []).forEach(function (o, i) {
      const r = ornStart + 2 + i;
      ws.getCell(r, 1).value = escapeExcelText(o.nama_item);
      ws.getCell(r, 2).value = escapeExcelText(o.zona);
      ws.getCell(r, 3).value = escapeExcelText(o.satuan);
      ws.getCell(r, 4).value = o.volume;
      ws.getCell(r, 5).value = o.harga_satuan;
      ws.getCell(r, 6).value = A.isActive(o.is_aktif) ? "Ya" : "Tidak";
      ws.getCell(r, 7).value = { formula: 'IF(F' + r + '="Ya",D' + r + '*E' + r + ',0)', result: A.isActive(o.is_aktif) ? A.parseIndoNumber(o.volume, 0) * A.parseIndoNumber(o.harga_satuan, 0) : 0 };
      ws.getCell(r, 5).numFmt = rpFmt(); ws.getCell(r, 7).numFmt = rpFmt();
    });

    // Utilitas
    const utilStart = ornStart + 2 + (project.ornamen || []).length + 2;
    ws.getCell(utilStart, 1).value = "C. Utilitas Luar"; ws.getCell(utilStart, 1).font = { bold: true, color: { argb: NAVY } };
    ["Nama", "Harga", "Aktif", "Biaya"].forEach(function (h, i) {
      const c = ws.getCell(utilStart + 1, i + 1); c.value = h; styleHeader(c);
    });
    (project.utilitas || []).forEach(function (u, i) {
      const r = utilStart + 2 + i;
      ws.getCell(r, 1).value = escapeExcelText(u.nama_item);
      ws.getCell(r, 2).value = u.harga_satuan;
      ws.getCell(r, 3).value = A.isActive(u.is_aktif) ? "Ya" : "Tidak";
      ws.getCell(r, 4).value = { formula: 'IF(C' + r + '="Ya",B' + r + ',0)', result: A.isActive(u.is_aktif) ? A.parseIndoNumber(u.harga_satuan, 0) : 0 };
      ws.getCell(r, 2).numFmt = rpFmt(); ws.getCell(r, 4).numFmt = rpFmt();
    });

    ws.columns = [{ width: 24 }, { width: 8 }, { width: 8 }, { width: 8 }, { width: 10 }, { width: 22 }, { width: 16 }, { width: 22 }, { width: 16 }];
    freezeHeader(ws, 1);
    setPageA4(ws);
    return ws;
  }

  function buildRabDetail(wb, project, summary) {
    const ws = wb.addWorksheet(sanitizeSheetName(SH_DETAIL));
    ws.mergeCells("A1:H1");
    const t = ws.getCell("A1"); t.value = "04 — RAB Detail (Tahap 1-9, tanpa hitung ganda)"; styleTitle(t);

    const hdr = ["Tahap", "Kode", "Nama", "Kategori", "Satuan", "Volume", "Harga Pakai", "Biaya"];
    hdr.forEach(function (h, i) { const c = ws.getCell(2, i + 1); c.value = h; styleHeader(c); });

    const rows = buildDetailRows(summary);
    rows.forEach(function (d, i) {
      const r = 3 + i;
      ws.getCell(r, 1).value = d.tahap;
      ws.getCell(r, 2).value = d.kode;
      ws.getCell(r, 3).value = escapeExcelText(d.nama);
      ws.getCell(r, 4).value = d.kategori;
      ws.getCell(r, 5).value = d.satuan;
      ws.getCell(r, 6).value = A.roundTo(d.qty, 4);
      if (d.kode) {
        ws.getCell(r, 7).value = { formula: hargaPakaiFormula(d.kode), result: d.harga };
      } else {
        ws.getCell(r, 7).value = d.harga; // ornamen/utilitas statis
      }
      ws.getCell(r, 8).value = { formula: 'F' + r + '*G' + r, result: A.roundTo(d.qty * d.harga, 2) };
      ws.getCell(r, 7).numFmt = rpFmt();
      ws.getCell(r, 8).numFmt = rpFmt();
    });

    // Total baris
    const totalRow = 3 + rows.length;
    ws.getCell(totalRow, 3).value = "Grand Total (1-9 + MEP)";
    ws.getCell(totalRow, 8).value = { formula: 'SUM(H3:H' + (totalRow - 1) + ')', result: summary.subtotalTahap18 + summary.subtotalOrnamen + summary.subtotalUtilitas };
    ws.getCell(totalRow, 8).numFmt = rpFmt();
    styleTotal(ws.getCell(totalRow, 3)); styleTotal(ws.getCell(totalRow, 8));

    ws.columns = [{ width: 8 }, { width: 12 }, { width: 26 }, { width: 12 }, { width: 10 }, { width: 12 }, { width: 16 }, { width: 18 }];
    freezeHeader(ws, 1);
    setPageA4(ws);
    return ws;
  }

  function buildBoM(wb, project, summary) {
    const ws = wb.addWorksheet(sanitizeSheetName(SH_BOM));
    ws.mergeCells("A1:M1");
    const t = ws.getCell("A1"); t.value = "05 — Rekap BoM AHSP (konversi satuan)"; styleTitle(t);

    const hdr = ["Kode", "Nama", "Kategori", "Volume Pakai", "Satuan", "Colt 4m3", "Dump 7m3", "Sak/Batang/Dus", "Pail 20L", "Galon 2.5L", "HOK", "Harga Pakai", "Biaya"];
    hdr.forEach(function (h, i) { const c = ws.getCell(2, i + 1); c.value = h; styleHeader(c); });

    const waste = (C.DEFAULTS.wasteKeramik !== undefined ? C.DEFAULTS.wasteKeramik : 0.05);
    const list = summary.bom.list.slice().sort(function (a, b) { return b.cost - a.cost; });

    list.forEach(function (it, i) {
      const r = 3 + i;
      const kat = it.kategori;
      const kap = A.parseIndoNumber(it.kapasitas_konversi, 1);
      const q = it.qty;
      ws.getCell(r, 1).value = it.kode_item;
      ws.getCell(r, 2).value = escapeExcelText(it.nama_bahan);
      ws.getCell(r, 3).value = kat;
      ws.getCell(r, 4).value = A.roundTo(q, 4);
      ws.getCell(r, 5).value = it.satuan_beli;

      // Formula konversi per kategori
      if (kat === "Agregat") {
        ws.getCell(r, 6).value = { formula: 'ROUNDUP(D' + r + '/4,0)', result: Math.ceil(q / 4) };
        ws.getCell(r, 7).value = { formula: 'ROUNDUP(D' + r + '/7,0)', result: Math.ceil(q / 7) };
      } else if (kat === "Semen" || kat === "Besi") {
        ws.getCell(r, 8).value = { formula: 'ROUNDUP(D' + r + '/' + kap + ',0)', result: Math.ceil(q / kap) };
      } else if (kat === "Lantai") {
        ws.getCell(r, 8).value = { formula: 'ROUNDUP(D' + r + '*(1+' + waste + ')/' + kap + ',0)', result: Math.ceil((q * (1 + waste)) / kap) };
      } else if (kat === "Cat") {
        ws.getCell(r, 9).value = { formula: 'INT(D' + r + '/20)', result: Math.floor(q / 20) };
        ws.getCell(r, 10).value = { formula: 'ROUNDUP(MOD(D' + r + ',20)/2.5,0)', result: Math.ceil((q % 20) / 2.5) };
      } else if (kat === "Tenaga") {
        ws.getCell(r, 11).value = { formula: 'D' + r, result: q };
      }

      ws.getCell(r, 12).value = { formula: hargaPakaiFormula(it.kode_item), result: it.harga_pakai };
      ws.getCell(r, 13).value = { formula: 'D' + r + '*L' + r, result: A.roundTo(q * it.harga_pakai, 2) };
      ws.getCell(r, 12).numFmt = rpFmt();
      ws.getCell(r, 13).numFmt = rpFmt();
      ws.getCell(r, 4).numFmt = numFmt2();
    });

    const totalRow = 3 + list.length;
    ws.getCell(totalRow, 2).value = "Total BoM AHSP";
    ws.getCell(totalRow, 13).value = { formula: 'SUM(M3:M' + (totalRow - 1) + ')', result: summary.subtotalTahap18 };
    ws.getCell(totalRow, 13).numFmt = rpFmt();
    styleTotal(ws.getCell(totalRow, 2)); styleTotal(ws.getCell(totalRow, 13));

    ws.columns = [{ width: 12 }, { width: 22 }, { width: 10 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 12 }, { width: 9 }, { width: 10 }, { width: 8 }, { width: 16 }, { width: 18 }];
    freezeHeader(ws, 2);
    setPageA4(ws);
    return ws;
  }

  /* ================= Export utama ================= */
  function buildProgresRealisasi(wb, project, summary, field) {
    const ws = wb.addWorksheet(sanitizeSheetName("06_Progres_&_Realisasi"));
    ws.mergeCells("A1:I1");
    const t = ws.getCell("A1"); t.value = "06 — Progres & Realisasi"; styleTitle(t);
    const mode = project.modeBanding || "Lengkap dengan Ornamen";
    const evm = FT.computeEVM(summary, mode, field.rapSetting, field.progressLogs, field.notas);
    const stLabel = function (s) { return s === "Overbudget" ? "Overbudget / Kritis" : s; };

    ws.getCell("A3").value = "A. Ringkasan EVM (RAB/RAP/AC)"; ws.getCell("A3").font = { bold: true, color: { argb: NAVY } };
    ["Tahap", "RAB", "Bobot %", "RAP", "Progres %", "EV", "AC", "Serapan %", "Status"].forEach(function (h, i) { const c = ws.getCell(4, i + 1); c.value = h; styleHeader(c); });
    FT.TAHAP_KEYS.forEach(function (tt, i) {
      const r = 5 + i;
      ws.getCell(r, 1).value = FT.tahapLabel(tt);
      ws.getCell(r, 2).value = Math.round(evm.rabTahap[tt]);
      ws.getCell(r, 3).value = evm.bobot[tt] / 100;
      ws.getCell(r, 4).value = Math.round(evm.rapTahap[tt]);
      ws.getCell(r, 5).value = evm.progres[tt] / 100;
      ws.getCell(r, 6).value = Math.round(evm.ev[tt]);
      ws.getCell(r, 7).value = Math.round(evm.ac[tt]);
      ws.getCell(r, 8).value = evm.serapan[tt] / 100;
      ws.getCell(r, 9).value = stLabel(evm.status[tt]);
      ws.getCell(r, 2).numFmt = rpFmt(); ws.getCell(r, 3).numFmt = pctFmt(); ws.getCell(r, 4).numFmt = rpFmt();
      ws.getCell(r, 5).numFmt = pctFmt(); ws.getCell(r, 6).numFmt = rpFmt(); ws.getCell(r, 7).numFmt = rpFmt(); ws.getCell(r, 8).numFmt = pctFmt();
    });
    const totalRow = 5 + FT.TAHAP_KEYS.length;
    ws.getCell(totalRow, 1).value = "Total";
    ws.getCell(totalRow, 2).value = Math.round(evm.totalRab);
    ws.getCell(totalRow, 3).value = evm.totalBobot / 100;
    ws.getCell(totalRow, 4).value = Math.round(evm.totalRap);
    ws.getCell(totalRow, 6).value = Math.round(evm.totals.ev);
    ws.getCell(totalRow, 7).value = Math.round(evm.totals.ac);
    ws.getCell(totalRow, 8).value = evm.totals.serapan / 100;
    ws.getCell(totalRow, 9).value = stLabel(evm.totals.status);
    ws.getCell(totalRow, 2).numFmt = rpFmt(); ws.getCell(totalRow, 3).numFmt = pctFmt(); ws.getCell(totalRow, 4).numFmt = rpFmt();
    ws.getCell(totalRow, 6).numFmt = rpFmt(); ws.getCell(totalRow, 7).numFmt = rpFmt(); ws.getCell(totalRow, 8).numFmt = pctFmt();
    styleTotal(ws.getCell(totalRow, 1)); styleTotal(ws.getCell(totalRow, 9));

    // Section B: nota
    const notaStart = totalRow + 2;
    ws.getCell(notaStart, 1).value = "B. Realisasi Nota"; ws.getCell(notaStart, 1).font = { bold: true, color: { argb: NAVY } };
    ["Minggu", "Tahap", "Item", "Vendor", "Volume", "Harga", "Total", "Bayar", "Status"].forEach(function (h, i) { const c = ws.getCell(notaStart + 1, i + 1); c.value = h; styleHeader(c); });
    (field.notas || []).forEach(function (n, i) {
      const r = notaStart + 2 + i;
      ws.getCell(r, 1).value = A.parseIndoNumber(n.minggu_ke, 0);
      ws.getCell(r, 2).value = FT.tahapLabel(A.parseIndoNumber(n.tahap, 0));
      ws.getCell(r, 3).value = escapeExcelText(n.nama_item || "");
      ws.getCell(r, 4).value = escapeExcelText(n.vendor_toko || "");
      ws.getCell(r, 5).value = A.parseIndoNumber(n.volume_riil, 0);
      ws.getCell(r, 6).value = A.parseIndoNumber(n.harga_satuan_riil, 0);
      ws.getCell(r, 7).value = A.parseIndoNumber(n.total_nota, 0);
      ws.getCell(r, 8).value = n.status_bayar || "";
      ws.getCell(r, 9).value = String(n.status_aktif) === "VOID" ? "VOID" : "aktif";
      ws.getCell(r, 6).numFmt = rpFmt(); ws.getCell(r, 7).numFmt = rpFmt();
    });

    // Section C: log progres
    const logStart = notaStart + 2 + (field.notas || []).length + 2;
    ws.getCell(logStart, 1).value = "C. Log Progres"; ws.getCell(logStart, 1).font = { bold: true, color: { argb: NAVY } };
    ["Minggu", "Tahap", "Lama %", "Baru %", "Pelapor", "Catatan"].forEach(function (h, i) { const c = ws.getCell(logStart + 1, i + 1); c.value = h; styleHeader(c); });
    (field.progressLogs || []).forEach(function (l, i) {
      const r = logStart + 2 + i;
      ws.getCell(r, 1).value = A.parseIndoNumber(l.minggu_ke, 0);
      ws.getCell(r, 2).value = FT.tahapLabel(A.parseIndoNumber(l.tahap, 0));
      ws.getCell(r, 3).value = A.parseIndoNumber(l.progres_lama, 0) / 100;
      ws.getCell(r, 4).value = A.parseIndoNumber(l.progres_baru, 0) / 100;
      ws.getCell(r, 5).value = escapeExcelText(l.pelapor || "");
      ws.getCell(r, 6).value = escapeExcelText(l.catatan || "");
      ws.getCell(r, 3).numFmt = pctFmt(); ws.getCell(r, 4).numFmt = pctFmt();
    });

    ws.columns = [{ width: 22 }, { width: 14 }, { width: 12 }, { width: 14 }, { width: 12 }, { width: 14 }, { width: 14 }, { width: 12 }, { width: 18 }];
    freezeHeader(ws, 1);
    setPageA4(ws);
    return ws;
  }

  async function exportExcel(project, summary, field) {
    await ensureExcelJS();
    const wb = new ExcelJS.Workbook();
    wb.creator = C.APP_NAME;
    wb.created = new Date();

    buildRingkasan(wb, project, summary);
    buildInputMaster(wb, project, summary);
    buildRuanganOrnamen(wb, project, summary);
    buildRabDetail(wb, project, summary);
    buildBoM(wb, project, summary);
    if (field) buildProgresRealisasi(wb, project, summary, field);

    const buffer = await wb.xlsx.writeBuffer();
    const status = (project.daftar && project.daftar.status_proyek) || "Draft";
    const d = new Date();
    const ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    const prefix = (global.ThemeEngine && global.ThemeEngine.get) ? global.ThemeEngine.get("export_file_prefix", "RAB") : "RAB";
    const fname = prefix + "_" + sanitizeFilename((project.daftar || {}).nama_proyek) + "_" + ymd + "_" + status + ".xlsx";
    downloadBlob(buffer, fname, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    return fname;
  }

  function downloadBlob(buffer, filename, mime) {
    const blob = new Blob([buffer], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 400);
  }

  const ExcelExporter = {
    export: exportExcel,
    escapeExcelText: escapeExcelText
  };

  global.ExcelExporter = ExcelExporter;
})(window);
