/* ============================================================
 * svg-renderer.js — Blueprint 2D SVG (tanpa dependensi DOM).
 * - Denah Grid As, Potongan Pondasi, Denah Ruangan, Tampak Depan
 * - Semua teks di-escape (anti-XSS), viewBox aman nilai nol.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const T = global.AppConfig.THEME;

  const COL = {
    grid: "#8a9bbd",
    as: "#0B1F4D",
    asLabel: "#0B1F4D",
    building: "#0B1F4D",
    bouwplank: "#D4AF37",
    galian: "#b98f3a",
    pondasi: "#5b6b8c",
    wall: "#0B1F4D",
    opening: "#ffffff",
    floor: "#e9e5da",
    accent: "#D4AF37",
    danger: "#800000",
    dim: "#9aa3b8",
    text: "#1c1c1c",
    roomFill: "#f3efe4"
  };

  /** Sinkronkan warna garis aktif SVG dari tema (theme-engine). */
  function refreshCols() {
    if (global.ThemeEngine && global.ThemeEngine.get) {
      const p = global.ThemeEngine.get("color_primary", COL.as);
      const a = global.ThemeEngine.get("color_accent", COL.accent);
      const d = global.ThemeEngine.get("color_danger", COL.danger);
      COL.as = p; COL.asLabel = p; COL.building = p; COL.wall = p;
      COL.accent = a; COL.bouwplank = a;
      COL.danger = d;
    }
  }

  function esc(s) { return A.escapeHtml(s); }
  function num(v, d) { return A.formatNumber(v, d === undefined ? 2 : d); }

  /** ViewBox aman: minimal 10x10, tidak pernah nol/negatif. */
  function box(w, h, pad) {
    const p = pad === undefined ? 20 : pad;
    const W = Math.max(10, A.parseIndoNumber(w, 100) + p * 2);
    const H = Math.max(10, A.parseIndoNumber(h, 100) + p * 2);
    return { w: W, h: H, pad: p, vb: "0 0 " + A.roundTo(W, 2) + " " + A.roundTo(H, 2) };
  }

  function svgOpen(vb, w, h) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" width="' + A.roundTo(w, 2) + '" height="' + A.roundTo(h, 2) + '" role="img">';
  }

  /* ============================================================
   * 1) Denah Garis Petak Awal & Grid As
   * ============================================================ */
  function renderGridAs(project, geom, opts) {
    refreshCols();
    const g = project.grid || {};
    const P = A.parseIndoNumber(g.panjang_P, 7.5);
    const L = A.parseIndoNumber(g.lebar_L, 6);
    const bp = A.parseIndoNumber(g.jarak_bp, 1);
    const gridX = A.parseIndoNumber(g.grid_X, 2);
    const gridY = A.parseIndoNumber(g.grid_Y, 3);
    const scale = 46;
    const pad = 46;

    const W = P * scale;
    const H = L * scale;
    const bx = box(W, H, pad);

    const x0 = bx.pad;
    const y0 = bx.pad;
    const x1 = x0 + W;
    const y1 = y0 + H;

    // Bouwplank offset (skala meter ke px)
    const bpx = bp * scale;
    const bouwX0 = x0 - bpx, bouwY0 = y0 - bpx, bouwX1 = x1 + bpx, bouwY1 = y1 + bpx;

    let parts = [];
    parts.push('<style>text{font-family:IBM Plex Sans,sans-serif}</style>');
    parts.push('<rect x="0" y="0" width="' + bx.w + '" height="' + bx.h + '" fill="#fcfbf8"/>');

    // Bouwplank (focus)
    const focus = (opts && opts.focus) || "Semua";
    const showBouw = focus === "Semua" || focus === "Bouwplank";
    if (showBouw) {
      parts.push('<rect x="' + A.roundTo(bouwX0, 1) + '" y="' + A.roundTo(bouwY0, 1) + '" width="' + A.roundTo(bouwX1 - bouwX0, 1) + '" height="' + A.roundTo(bouwY1 - bouwY0, 1) + '" fill="none" stroke="' + COL.accent + '" stroke-width="2" stroke-dasharray="6,4"/>');
      parts.push('<text x="' + A.roundTo(x0, 1) + '" y="' + A.roundTo(bouwY0 - 10, 1) + '" font-size="11" fill="' + COL.accent + '">Bouwplank (bp = ' + esc(num(bp)) + ' m)</text>');
    }

    // Bangunan
    parts.push('<rect x="' + A.roundTo(x0, 1) + '" y="' + A.roundTo(y0, 1) + '" width="' + A.roundTo(W, 1) + '" height="' + A.roundTo(H, 1) + '" fill="' + COL.floor + '" stroke="' + COL.building + '" stroke-width="2"/>');

    // Grid As vertikal (A, B, C, ...)
    const nX = Math.max(1, gridX + 1);
    const nY = Math.max(1, gridY + 1);
    const asNames = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
    for (let i = 0; i < nX; i++) {
      const x = x0 + (W * i) / Math.max(1, nX - 1);
      parts.push('<line x1="' + A.roundTo(x, 1) + '" y1="' + A.roundTo(y0, 1) + '" x2="' + A.roundTo(x, 1) + '" y2="' + A.roundTo(y1, 1) + '" stroke="' + COL.as + '" stroke-width="1.4"/>');
      parts.push('<text x="' + A.roundTo(x, 1) + '" y="' + A.roundTo(y1 + 16, 1) + '" font-size="12" font-weight="700" text-anchor="middle" fill="' + COL.asLabel + '">' + esc(asNames[i] || String.fromCharCode(65 + i)) + '</text>');
    }
    // Grid As horizontal (1, 2, 3, ...)
    for (let j = 0; j < nY; j++) {
      const y = y0 + (H * j) / Math.max(1, nY - 1);
      parts.push('<line x1="' + A.roundTo(x0, 1) + '" y1="' + A.roundTo(y, 1) + '" x2="' + A.roundTo(x1, 1) + '" y2="' + A.roundTo(y, 1) + '" stroke="' + COL.as + '" stroke-width="1.4"/>');
      parts.push('<text x="' + A.roundTo(x0 - 14, 1) + '" y="' + A.roundTo(y + 4, 1) + '" font-size="12" font-weight="700" text-anchor="middle" fill="' + COL.asLabel + '">' + esc(String(j + 1)) + '</text>');
    }

    // Dimensi
    parts.push('<text x="' + A.roundTo(x0 + W / 2, 1) + '" y="' + A.roundTo(y0 - 12, 1) + '" font-size="11" text-anchor="middle" fill="' + COL.text + '">P = ' + esc(num(P)) + ' m</text>');
    parts.push('<text x="' + A.roundTo(x1 + 26, 1) + '" y="' + A.roundTo(y0 + H / 2, 1) + '" font-size="11" fill="' + COL.text + '" transform="rotate(90 ' + A.roundTo(x1 + 26, 1) + ' ' + A.roundTo(y0 + H / 2, 1) + ')">L = ' + esc(num(L)) + ' m</text>');

    // Keterangan kolom
    const kolom = (geom && geom.jumlahKolom) || ((gridX + 1) * (gridY + 1));
    parts.push('<text x="' + A.roundTo(x0, 1) + '" y="' + A.roundTo(bx.h - 8, 1) + '" font-size="11" fill="' + COL.muted + '">Kolom: ' + esc(num(kolom, 0)) + ' titik  |  As: ' + esc(nX) + 'x' + esc(nY) + '</text>');

    return svgOpen(bx.vb, bx.w, bx.h) + parts.join("") + "</svg>";
  }

  /* ============================================================
   * 2) Potongan Vertikal Pondasi
   * ============================================================ */
  function renderPotongan(project, geom, opts) {
    refreshCols();
    const g = project.grid || {};
    const kedalaman = A.parseIndoNumber(g.kedalaman_galian, 1);
    const tinggiDinding = A.parseIndoNumber(g.tinggi_dinding, 3.5);
    const jumlahLantai = A.parseIndoNumber(g.jumlah_lantai, 2);
    const focus = (opts && opts.focus) || "Semua";

    const sx = 60; // px per meter horizontal
    const sy = 34; // px per meter vertikal
    const pad = 46;
    const dimColor = "#8a5a00";

    const footW = 1.6;
    const W = 6 * sx;
    const depthH = kedalaman * sy;
    const wallH = tinggiDinding * jumlahLantai * sy * 0.5;
    const sloofH = 0.20 * sy;
    const footplatH = 0.25 * sy;
    const uruganH = 0.10 * sy;
    const aanstampingH = 0.15 * sy;
    const batuH = 0.30 * sy;

    // Garis tanah diposisikan agar dinding di atasnya terlihat penuh (viewBox atas rapat)
    const groundY = sloofH + wallH + 28;
    const H = groundY + depthH + 22;
    const bx = { w: W + pad * 2, h: H + 16, pad: pad, vb: "0 0 " + A.roundTo(W + pad * 2, 1) + " " + A.roundTo(H + 16, 1) };
    const cx = bx.pad + W / 2;
    const groundLineY = groundY;

    let parts = [];
    parts.push('<style>text{font-family:IBM Plex Sans,sans-serif}</style>');
    parts.push('<rect x="0" y="0" width="' + bx.w + '" height="' + bx.h + '" fill="#fcfbf8"/>');

    // Garis tanah
    parts.push('<line x1="' + A.roundTo(bx.pad - 10, 1) + '" y1="' + A.roundTo(groundLineY, 1) + '" x2="' + A.roundTo(bx.pad + W + 10, 1) + '" y2="' + A.roundTo(groundLineY, 1) + '" stroke="' + COL.text + '" stroke-width="2"/>');

    const halfFoot = (footW / 2) * sx;

    // Galian (trapezoid)
    const showGalian = focus === "Semua" || focus === "Galian";
    if (showGalian) {
      const topW = (footW / 2 + 0.6) * sx;
      parts.push('<polygon points="' + A.roundTo(cx - topW, 1) + ',' + A.roundTo(groundLineY, 1) + ' ' + A.roundTo(cx + topW, 1) + ',' + A.roundTo(groundLineY, 1) + ' ' + A.roundTo(cx + halfFoot, 1) + ',' + A.roundTo(groundLineY + depthH, 1) + ' ' + A.roundTo(cx - halfFoot, 1) + ',' + A.roundTo(groundLineY + depthH, 1) + '" fill="none" stroke="' + COL.galian + '" stroke-width="1.6" stroke-dasharray="4,3"/>');
      parts.push('<text x="' + A.roundTo(cx + topW + 8, 1) + '" y="' + A.roundTo(groundLineY + depthH / 2, 1) + '" font-size="11" fill="' + dimColor + '">Galian ' + esc(num(kedalaman)) + ' m</text>');
    }

    const footTopY = groundLineY + depthH;

    // Footplat (focus)
    const showFoot = focus === "Semua" || focus === "Footplat";
    if (showFoot) {
      const fw = (footW / 2) * sx;
      parts.push('<rect x="' + A.roundTo(cx - fw, 1) + '" y="' + A.roundTo(footTopY - footplatH, 1) + '" width="' + A.roundTo(fw * 2, 1) + '" height="' + A.roundTo(footplatH, 1) + '" fill="' + COL.accent + '" opacity="0.28" stroke="' + COL.accent + '" stroke-width="1.4"/>');
      parts.push('<text x="' + A.roundTo(cx, 1) + '" y="' + A.roundTo(footTopY - footplatH - 4, 1) + '" font-size="10" text-anchor="middle" fill="' + dimColor + '">Footplat 80x80</text>');
    }

    // Lapisan pondasi (urug pasir, aanstamping, batu kali)
    let y = footTopY;
    const labelX = cx - halfFoot - 8;
    const lineX = cx - halfFoot;

    parts.push('<rect x="' + A.roundTo(cx - halfFoot, 1) + '" y="' + A.roundTo(y, 1) + '" width="' + A.roundTo(halfFoot * 2, 1) + '" height="' + A.roundTo(uruganH, 1) + '" fill="#d9c98f"/>');
    const urugMid = y + uruganH / 2; y += uruganH;
    parts.push('<line x1="' + A.roundTo(labelX, 1) + '" y1="' + A.roundTo(urugMid, 1) + '" x2="' + A.roundTo(lineX, 1) + '" y2="' + A.roundTo(urugMid, 1) + '" stroke="#b8b2a4" stroke-width="1"/>');
    parts.push('<text x="' + A.roundTo(labelX - 4, 1) + '" y="' + A.roundTo(urugMid + 3, 1) + '" font-size="9" text-anchor="end" fill="' + dimColor + '">Urug pasir</text>');

    parts.push('<rect x="' + A.roundTo(cx - halfFoot, 1) + '" y="' + A.roundTo(y, 1) + '" width="' + A.roundTo(halfFoot * 2, 1) + '" height="' + A.roundTo(aanstampingH, 1) + '" fill="#b9a86a"/>');
    const aanMid = y + aanstampingH / 2; y += aanstampingH;
    parts.push('<line x1="' + A.roundTo(labelX, 1) + '" y1="' + A.roundTo(aanMid, 1) + '" x2="' + A.roundTo(lineX, 1) + '" y2="' + A.roundTo(aanMid, 1) + '" stroke="#b8b2a4" stroke-width="1"/>');
    parts.push('<text x="' + A.roundTo(labelX - 4, 1) + '" y="' + A.roundTo(aanMid + 3, 1) + '" font-size="9" text-anchor="end" fill="' + dimColor + '">Aanstamping</text>');

    parts.push('<rect x="' + A.roundTo(cx - halfFoot, 1) + '" y="' + A.roundTo(y, 1) + '" width="' + A.roundTo(halfFoot * 2, 1) + '" height="' + A.roundTo(batuH, 1) + '" fill="#6d7a94" stroke="#4a5570" stroke-width="1"/>');
    const batuMid = y + batuH / 2; y += batuH;
    parts.push('<line x1="' + A.roundTo(labelX, 1) + '" y1="' + A.roundTo(batuMid, 1) + '" x2="' + A.roundTo(lineX, 1) + '" y2="' + A.roundTo(batuMid, 1) + '" stroke="#b8b2a4" stroke-width="1"/>');
    parts.push('<text x="' + A.roundTo(labelX - 4, 1) + '" y="' + A.roundTo(batuMid + 3, 1) + '" font-size="9" text-anchor="end" fill="' + dimColor + '">Batu kali</text>');

    // Sloof
    const sloofW = 0.15 * sx;
    parts.push('<rect x="' + A.roundTo(cx - sloofW / 2, 1) + '" y="' + A.roundTo(groundLineY - sloofH, 1) + '" width="' + A.roundTo(sloofW, 1) + '" height="' + A.roundTo(sloofH, 1) + '" fill="#46536e" stroke="#2c3a54" stroke-width="1"/>');

    // Kolom & dinding
    const kolomW = 0.15 * sx;
    const wallTopY = groundLineY - sloofH - wallH;
    parts.push('<rect x="' + A.roundTo(cx - kolomW / 2, 1) + '" y="' + A.roundTo(wallTopY, 1) + '" width="' + A.roundTo(kolomW, 1) + '" height="' + A.roundTo(wallH + sloofH, 1) + '" fill="' + COL.wall + '"/>');
    parts.push('<text x="' + A.roundTo(cx + 14, 1) + '" y="' + A.roundTo(wallTopY + 12, 1) + '" font-size="11" fill="' + dimColor + '">Dinding ' + esc(num(tinggiDinding)) + ' m x ' + esc(num(jumlahLantai, 0)) + ' lt</text>');

    // Label tanah
    parts.push('<text x="' + A.roundTo(bx.pad + W + 10, 1) + '" y="' + A.roundTo(groundLineY + 4, 1) + '" font-size="11" fill="' + dimColor + '">± 0.00</text>');

    return svgOpen(bx.vb, bx.w, bx.h) + parts.join("") + "</svg>";
  }

  /* ============================================================
   * 3) Denah Ruangan (lantai aktif)
   * ============================================================ */
  function renderDenahRuangan(project, lantai) {
    refreshCols();
    const lantaiAktif = lantai || 1;
    const rooms = (project.ruangan || []).filter(function (r) {
      return parseInt(r.lantai, 10) === parseInt(lantaiAktif, 10);
    });

    if (!rooms.length) {
      const bx = box(400, 200, 20);
      return svgOpen(bx.vb, bx.w, bx.h) +
        '<rect x="0" y="0" width="' + bx.w + '" height="' + bx.h + '" fill="#fcfbf8"/>' +
        '<text x="' + A.roundTo(bx.w / 2, 1) + '" y="' + A.roundTo(bx.h / 2, 1) + '" font-size="14" text-anchor="middle" fill="#6b6a63">Tidak ada ruangan di lantai ' + esc(String(lantaiAktif)) + '</text></svg>';
    }

    const scale = 44;
    const pad = 40;
    const gap = 14;

    // Layout sederhana: grid packing ruangan
    const cols = Math.min(2, rooms.length);
    const rows = Math.ceil(rooms.length / cols);
    const cellW = 0, cellH = 0;
    let maxW = 0, maxH = 0;
    rooms.forEach(function (r) {
      maxW = Math.max(maxW, A.parseIndoNumber(r.panjang, 3));
      maxH = Math.max(maxH, A.parseIndoNumber(r.lebar, 3));
    });
    const W = cols * (maxW * scale) + (cols - 1) * gap;
    const H = rows * (maxH * scale) + (rows - 1) * gap;
    const bx = box(W, H, pad);

    let parts = [];
    parts.push('<style>text{font-family:IBM Plex Sans,sans-serif}</style>');
    parts.push('<rect x="0" y="0" width="' + bx.w + '" height="' + bx.h + '" fill="#fcfbf8"/>');
    parts.push('<text x="' + A.roundTo(bx.pad, 1) + '" y="' + A.roundTo(bx.pad - 8, 1) + '" font-size="12" font-weight="700" fill="#0B1F4D">Denah Lantai ' + esc(String(lantaiAktif)) + '</text>');

    rooms.forEach(function (r, idx) {
      const p = A.parseIndoNumber(r.panjang, 3);
      const l = A.parseIndoNumber(r.lebar, 3);
      const rw = p * scale;
      const rh = l * scale;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = bx.pad + col * (maxW * scale + gap);
      const y = bx.pad + row * (maxH * scale + gap) + 8;
      const isBasah = String(r.jenis_area).toLowerCase() === "basah";

      parts.push('<rect x="' + A.roundTo(x, 1) + '" y="' + A.roundTo(y, 1) + '" width="' + A.roundTo(rw, 1) + '" height="' + A.roundTo(rh, 1) + '" fill="' + (isBasah ? "#dfe7f2" : COL.roomFill) + '" stroke="' + COL.wall + '" stroke-width="2"/>');
      parts.push('<text x="' + A.roundTo(x + rw / 2, 1) + '" y="' + A.roundTo(y + rh / 2 - 4, 1) + '" font-size="11" font-weight="600" text-anchor="middle" fill="#0B1F4D">' + esc(r.nama_ruang) + '</text>');
      parts.push('<text x="' + A.roundTo(x + rw / 2, 1) + '" y="' + A.roundTo(y + rh / 2 + 10, 1) + '" font-size="10" text-anchor="middle" fill="#6b6a63">' + esc(num(p, 1)) + ' x ' + esc(num(l, 1)) + ' m</text>');

      // Bukaan pintu & jendela (garis di tepi)
      const jp = A.parseIndoNumber(r.jml_pintu, 0);
      const jj = A.parseIndoNumber(r.jml_jendela, 0);
      if (jp > 0) {
        parts.push('<rect x="' + A.roundTo(x + rw / 2 - 7, 1) + '" y="' + A.roundTo(y - 3, 1) + '" width="14" height="4" fill="' + COL.accent + '"/>');
      }
      if (jj > 0) {
        parts.push('<rect x="' + A.roundTo(x + rw - 3, 1) + '" y="' + A.roundTo(y + rh / 2 - 7, 1) + '" width="4" height="14" fill="' + COL.grid + '"/>');
      }
    });

    return svgOpen(bx.vb, bx.w, bx.h) + parts.join("") + "</svg>";
  }

  /* ============================================================
   * 4) Tampak Depan
   * ============================================================ */
  function renderTampakDepan(project, geom) {
    refreshCols();
    const g = project.grid || {};
    const P = A.parseIndoNumber(g.panjang_P, 7.5);
    const tinggiDinding = A.parseIndoNumber(g.tinggi_dinding, 3.5);
    const jumlahLantai = A.parseIndoNumber(g.jumlah_lantai, 2);
    const modelAtap = g.model_atap || "Limasan";
    const warna = g.warna_eksterior || "Putih";

    const sx = 56;
    const sy = 40;
    const pad = 50;

    const W = P * sx;
    const wallH = tinggiDinding * sy * jumlahLantai;
    const roofH = P * sx * 0.35; // kemiringan limasan
    const H = wallH + roofH;
    const bx = box(W, H, pad);

    const x0 = bx.pad, y0 = bx.pad + roofH;
    const x1 = x0 + W;
    const yGround = y0 + wallH;

    let parts = [];
    parts.push('<style>text{font-family:IBM Plex Sans,sans-serif}</style>');
    parts.push('<rect x="0" y="0" width="' + bx.w + '" height="' + bx.h + '" fill="#fcfbf8"/>');

    // Atap
    if (modelAtap === "Limasan" || modelAtap === "Pelana") {
      parts.push('<polygon points="' + A.roundTo(x0, 1) + ',' + A.roundTo(y0, 1) + ' ' + A.roundTo(x1, 1) + ',' + A.roundTo(y0, 1) + ' ' + A.roundTo(x0 + W / 2, 1) + ',' + A.roundTo(y0 - roofH, 1) + '" fill="#0B1F4D"/>');
      parts.push('<polygon points="' + A.roundTo(x0 + W / 2, 1) + ',' + A.roundTo(y0 - roofH, 1) + ' ' + A.roundTo(x1, 1) + ',' + A.roundTo(y0, 1) + ' ' + A.roundTo(x1, 1) + ',' + A.roundTo(y0 - roofH * 0.4, 1) + '" fill="#16295c"/>');
    } else {
      parts.push('<rect x="' + A.roundTo(x0, 1) + '" y="' + A.roundTo(y0 - roofH * 0.25, 1) + '" width="' + A.roundTo(W, 1) + '" height="' + A.roundTo(roofH * 0.25, 1) + '" fill="#0B1F4D"/>');
    }

    // Dinding
    parts.push('<rect x="' + A.roundTo(x0, 1) + '" y="' + A.roundTo(y0, 1) + '" width="' + A.roundTo(W, 1) + '" height="' + A.roundTo(wallH, 1) + '" fill="' + COL.floor + '" stroke="' + COL.wall + '" stroke-width="2"/>');

    // Garis lantai
    for (let i = 1; i < jumlahLantai; i++) {
      const yy = y0 + tinggiDinding * sy * i;
      parts.push('<line x1="' + A.roundTo(x0, 1) + '" y1="' + A.roundTo(yy, 1) + '" x2="' + A.roundTo(x1, 1) + '" y2="' + A.roundTo(yy, 1) + '" stroke="' + COL.dim + '" stroke-width="1.2" stroke-dasharray="3,3"/>');
    }

    // Bukaan (pintu bawah, jendela tiap lantai)
    const doorW = 0.9 * sx, doorH = 2.1 * sy;
    parts.push('<rect x="' + A.roundTo(x0 + W / 2 - doorW / 2, 1) + '" y="' + A.roundTo(yGround - doorH, 1) + '" width="' + A.roundTo(doorW, 1) + '" height="' + A.roundTo(doorH, 1) + '" fill="' + COL.opening + '" stroke="' + COL.wall + '" stroke-width="1.4"/>');
    for (let i = 0; i < jumlahLantai; i++) {
      const wy = y0 + tinggiDinding * sy * i + 1.1 * sy;
      const winW = 1.2 * sx, winH = 1.2 * sy;
      const wx = x0 + W / 2 - winW / 2;
      parts.push('<rect x="' + A.roundTo(wx, 1) + '" y="' + A.roundTo(wy, 1) + '" width="' + A.roundTo(winW, 1) + '" height="' + A.roundTo(winH, 1) + '" fill="' + COL.opening + '" stroke="' + COL.wall + '" stroke-width="1.4"/>');
    }

    // Ground line
    parts.push('<line x1="' + A.roundTo(x0 - 12, 1) + '" y1="' + A.roundTo(yGround, 1) + '" x2="' + A.roundTo(x1 + 12, 1) + '" y2="' + A.roundTo(yGround, 1) + '" stroke="' + COL.text + '" stroke-width="2"/>');

    // Label
    parts.push('<text x="' + A.roundTo(x0, 1) + '" y="' + A.roundTo(yGround + 18, 1) + '" font-size="11" fill="' + COL.text + '">Tampak Depan — ' + esc(modelAtap) + ' — ' + esc(warna) + '</text>');
    parts.push('<text x="' + A.roundTo(x0 + W / 2, 1) + '" y="' + A.roundTo(y0 - roofH - 8, 1) + '" font-size="11" text-anchor="middle" fill="' + COL.text + '">P = ' + esc(num(P)) + ' m</text>');

    return svgOpen(bx.vb, bx.w, bx.h) + parts.join("") + "</svg>";
  }

  const SvgRenderer = {
    renderGridAs: renderGridAs,
    renderPotongan: renderPotongan,
    renderDenahRuangan: renderDenahRuangan,
    renderTampakDepan: renderTampakDepan
  };

  global.SvgRenderer = SvgRenderer;
})(window);
