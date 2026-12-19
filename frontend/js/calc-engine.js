/* ============================================================
 * calc-engine.js — Mesin hitung deterministik (tanpa DOM).
 * Semua fungsi murni: input project -> output geometry + BoM.
 * Sesuai RULES.md: anti pembagian nol, parse aman, guardrail.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;

  /* ---------- Pembantu harga & konversi ---------- */
  function hargaIndex() { return S.HARGA_INDEX; }

  let priceResolver = null;
  function setPriceResolver(fn) { priceResolver = fn; }
  function clearPriceResolver() { priceResolver = null; }

  function hargaPakai(kode) {
    if (priceResolver) {
      const r = priceResolver(kode);
      if (r && r.harga_per_satuan_pakai !== undefined) return A.parseIndoNumber(r.harga_per_satuan_pakai, 0);
    }
    const it = S.HARGA_INDEX[kode];
    return it ? A.parseIndoNumber(it.harga_per_satuan_pakai, 0) : 0;
  }

  function getPriceInfo(kode) {
    if (priceResolver) {
      const r = priceResolver(kode);
      if (r) return r;
    }
    const it = S.HARGA_INDEX[kode];
    return it ? { harga_satuan: it.harga_satuan, harga_per_satuan_pakai: it.harga_per_satuan_pakai, label: "Base Jatim" } : null;
  }

  function namaItem(kode) {
    const it = S.HARGA_INDEX[kode];
    return it ? it.nama_bahan : kode;
  }

  /* ---------- Bukaan pintu/jendela ---------- */
  function luasPintu(varian) {
    const cfg = C.BUKAAN.pintu[varian] || { w: 0.9, h: 2.1 };
    return cfg.w * cfg.h;
  }
  function luasJendela() {
    return C.BUKAAN.jendela.w * C.BUKAAN.jendela.h;
  }

  /** Ruangan aktif: hanya lantai <= jumlahLantai (anti hitung ganda). */
  function ruanganAktif(project) {
    const jml = parseInt(project.grid.jumlah_lantai, 10) || 2;
    const rooms = Array.isArray(project.ruangan) ? project.ruangan : [];
    return rooms.filter(function (r) {
      return (parseInt(r.lantai, 10) || 1) <= jml;
    });
  }

  function computeOpenings(project) {
    const rooms = ruanganAktif(project);
    let total = 0;
    const perRoom = [];
    rooms.forEach(function (r) {
      const jp = A.parseIndoNumber(r.jml_pintu, 0);
      const jj = A.parseIndoNumber(r.jml_jendela, 0);
      const lp = luasPintu(r.varian_pintu) * jp;
      const lj = luasJendela() * jj;
      total += lp + lj;
      perRoom.push({ id: r.id_ruangan, nama: r.nama_ruang, luas: lp + lj });
    });
    return { totalLuasBukaan: total, perRoom: perRoom };
  }

  /* ---------- Geometri deterministik ---------- */
  function computeGeometry(project) {
    const g = project.grid || {};
    const P = A.parseIndoNumber(g.panjang_P, 7.5);
    const L = A.parseIndoNumber(g.lebar_L, 6.0);
    const bp = A.parseIndoNumber(g.jarak_bp, 1.0);
    const gridX = A.parseIndoNumber(g.grid_X, 2);
    const gridY = A.parseIndoNumber(g.grid_Y, 3);
    const jumlahLantai = A.parseIndoNumber(g.jumlah_lantai, 2);
    const tinggiDinding = A.parseIndoNumber(g.tinggi_dinding, 3.5);
    const kedalamanGalian = A.parseIndoNumber(g.kedalaman_galian, 1.0);

    const panjangAsL1 = ((gridX + 1) * P) + ((gridY + 1) * L);
    const jumlahKolom = (gridX + 1) * (gridY + 1);
    const kelilingBouwplank = 2 * ((P + 2 * bp) + (L + 2 * bp));
    const luasBangunan = P * L * jumlahLantai;
    const luasFootprint = P * L;

    const volGalian = panjangAsL1 * 0.90 * kedalamanGalian;
    const volUruganPasir = panjangAsL1 * 0.90 * 0.10;
    const volAanstamping = panjangAsL1 * 0.85 * 0.15;
    const volBatuKali = panjangAsL1 * 0.44;
    const volRabat = P * L * 0.05;
    const volUruganKembali = Math.max(0, volGalian - (volUruganPasir + volAanstamping + volBatuKali));

    const betonSloofLt1 = 0.15 * 0.20 * panjangAsL1;
    const betonKolom = 0.15 * 0.20 * jumlahKolom * tinggiDinding * jumlahLantai;
    const betonBalok = 0.15 * 0.20 * panjangAsL1 * jumlahLantai;
    let betonFootplat = 0;
    let betonPlat = 0;
    if (jumlahLantai === 2) {
      betonFootplat = jumlahKolom * 0.80 * 0.80 * 0.25;
      betonPlat = P * L * 0.12;
    }
    const volBetonK225 = betonSloofLt1 + betonKolom + betonBalok + betonFootplat + betonPlat;

    // Dinding
    const openings = computeOpenings(project);
    const luasDindingKotor = panjangAsL1 * tinggiDinding * jumlahLantai;
    const luasDindingBersih = Math.max(0, luasDindingKotor - openings.totalLuasBukaan);
    const luasPlester = luasDindingBersih * 2;
    const luasAcian = luasPlester;
    const panjangPraktis = panjangAsL1 * jumlahLantai;

    // Ruangan & lantai
    const rooms = ruanganAktif(project);
    let luasLantai = 0, kelilingRuangan = 0;
    let luasLantaiGranit = 0, luasLantaiKeramik50 = 0, luasLantaiAntiSlip = 0;
    let luasPlafon = 0, luasPlafonGypsum = 0, luasPlafonPvc = 0;
    let luasWaterproofing = 0;
    let jmlPintuKayu = 0, jmlPintuHpl = 0, jmlPintuAluminium = 0, jmlPintuPvc = 0, jmlJendela = 0, jmlPintuTotal = 0;

    rooms.forEach(function (r) {
      const p = A.parseIndoNumber(r.panjang, 0);
      const l = A.parseIndoNumber(r.lebar, 0);
      const area = p * l;
      const keliling = 2 * (p + l);
      luasLantai += area;
      kelilingRuangan += keliling;
      luasPlafon += area;

      const lantaiVar = String(r.varian_lantai || "");
      if (lantaiVar.indexOf("Granit") !== -1) luasLantaiGranit += area;
      else if (lantaiVar.indexOf("Anti-Slip") !== -1) luasLantaiAntiSlip += area;
      else luasLantaiKeramik50 += area;

      const plafonVar = String(r.varian_plafon || "");
      if (plafonVar.indexOf("PVC") !== -1) luasPlafonPvc += area;
      else luasPlafonGypsum += area;

      if (String(r.jenis_area).toLowerCase() === "basah") {
        luasWaterproofing += keliling * tinggiDinding + area;
      }

      const jp = A.parseIndoNumber(r.jml_pintu, 0);
      const jj = A.parseIndoNumber(r.jml_jendela, 0);
      jmlJendela += jj;
      jmlPintuTotal += jp;
      switch (r.varian_pintu) {
        case "Kayu Solid Oven": jmlPintuKayu += jp; break;
        case "Engineering HPL": jmlPintuHpl += jp; break;
        case "Aluminium Kaca Sliding": jmlPintuAluminium += jp; break;
        case "PVC/UPVC Ekonomis": jmlPintuPvc += jp; break;
        default: jmlPintuHpl += jp;
      }
    });

    // Beton & besi & bekisting
    const totalBesiKg = (150 * betonFootplat) + (180 * betonKolom) + (150 * betonSloofLt1) + (180 * betonBalok) + (110 * betonPlat);
    const bekKolom = jumlahKolom * (0.15 + 0.20) * 2 * tinggiDinding * jumlahLantai;
    const bekSloof = (0.20 * 2 + 0.15) * panjangAsL1;
    const bekBalok = (0.20 * 2 + 0.15) * panjangAsL1 * jumlahLantai;
    const bekFootplat = jumlahKolom * 0.80 * 4 * 0.25;
    const bekPlat = luasFootprint;
    const luasBekisting = bekKolom + bekSloof + bekBalok + bekFootplat + bekPlat;

    // Cat
    const lapisCat = A.parseIndoNumber(g.lapis_cat, 2);
    const sealerAktif = g.sealer_aktif === undefined || g.sealer_aktif === null ? true : A.toBool(g.sealer_aktif);
    const luasCatSealer = sealerAktif ? luasPlester : 0;
    const luasCatDasar = luasPlester;
    const luasCatInterior = (luasPlester + luasPlafon) * lapisCat;
    const luasCatEksterior = luasDindingKotor * lapisCat;
    const luasCatKayu = (jmlPintuTotal + jmlJendela) * 4;

    return {
      P: P, L: L, bp: bp, gridX: gridX, gridY: gridY,
      jumlahLantai: jumlahLantai, tinggiDinding: tinggiDinding, kedalamanGalian: kedalamanGalian,
      panjangAsL1: A.roundTo(panjangAsL1, 3),
      jumlahKolom: jumlahKolom,
      kelilingBouwplank: A.roundTo(kelilingBouwplank, 3),
      luasBangunan: A.roundTo(luasBangunan, 3),
      luasFootprint: A.roundTo(luasFootprint, 3),
      volGalian: A.roundTo(volGalian, 3),
      volUruganPasir: A.roundTo(volUruganPasir, 3),
      volAanstamping: A.roundTo(volAanstamping, 3),
      volBatuKali: A.roundTo(volBatuKali, 3),
      volRabat: A.roundTo(volRabat, 3),
      volUruganKembali: A.roundTo(volUruganKembali, 3),
      volBetonSloof: A.roundTo(betonSloofLt1, 3),
      volBetonKolom: A.roundTo(betonKolom, 3),
      volBetonBalok: A.roundTo(betonBalok, 3),
      volBetonFootplat: A.roundTo(betonFootplat, 3),
      volBetonPlat: A.roundTo(betonPlat, 3),
      volBetonK225: A.roundTo(volBetonK225, 3),
      totalBesiKg: A.roundTo(totalBesiKg, 2),
      luasBekisting: A.roundTo(luasBekisting, 2),
      luasDindingKotor: A.roundTo(luasDindingKotor, 3),
      totalLuasBukaan: A.roundTo(openings.totalLuasBukaan, 3),
      luasDindingBersih: A.roundTo(luasDindingBersih, 3),
      luasPlester: A.roundTo(luasPlester, 3),
      luasAcian: A.roundTo(luasAcian, 3),
      panjangPraktis: A.roundTo(panjangPraktis, 3),
      luasWaterproofing: A.roundTo(luasWaterproofing, 3),
      luasLantai: A.roundTo(luasLantai, 3),
      luasLantaiGranit: A.roundTo(luasLantaiGranit, 3),
      luasLantaiKeramik50: A.roundTo(luasLantaiKeramik50, 3),
      luasLantaiAntiSlip: A.roundTo(luasLantaiAntiSlip, 3),
      kelilingRuangan: A.roundTo(kelilingRuangan, 3),
      luasPlafon: A.roundTo(luasPlafon, 3),
      luasPlafonGypsum: A.roundTo(luasPlafonGypsum, 3),
      luasPlafonPvc: A.roundTo(luasPlafonPvc, 3),
      kelilingPlafon: A.roundTo(kelilingRuangan, 3),
      jmlPintuKayu: jmlPintuKayu, jmlPintuHpl: jmlPintuHpl,
      jmlPintuAluminium: jmlPintuAluminium, jmlPintuPvc: jmlPintuPvc,
      jmlJendela: jmlJendela, jmlPintuTotal: jmlPintuTotal,
      luasCatSealer: A.roundTo(luasCatSealer, 3),
      luasCatDasar: A.roundTo(luasCatDasar, 3),
      luasCatInterior: A.roundTo(luasCatInterior, 3),
      luasCatEksterior: A.roundTo(luasCatEksterior, 3),
      luasCatKayu: A.roundTo(luasCatKayu, 3)
    };
  }

  /* ---------- BoM dari AHSP ---------- */
  function computeBoM(project, geom) {
    const geo = geom || computeGeometry(project);
    const accumulator = {}; // kode -> {qty, tahap set, cost}
    const tahapCost = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0 };

    function add(kode, qty, tahap) {
      if (!(kode in accumulator)) accumulator[kode] = { qty: 0, cost: 0, tahap: {} };
      accumulator[kode].qty += qty;
      accumulator[kode].tahap[tahap] = (accumulator[kode].tahap[tahap] || 0) + qty;
    }

    S.AHSP_DEF.forEach(function (d) {
      const vol = A.parseIndoNumber(geo[d.driver], 0);
      if (vol <= 0) return;
      let costLine = 0;
      d.bahan.forEach(function (b) {
        const koef = A.parseIndoNumber(b[1], 0);
        const waste = A.parseIndoNumber(b[2], 1);
        const qty = vol * koef * waste;
        const harga = hargaPakai(b[0]);
        add(b[0], qty, d.tahap);
        costLine += qty * harga;
      });
      tahapCost[d.tahap] += costLine;
    });

    // Hitung biaya per item
    const list = Object.keys(accumulator).map(function (kode) {
      const acc = accumulator[kode];
      const harga = hargaPakai(kode);
      return {
        kode_item: kode,
        nama_bahan: namaItem(kode),
        kategori: (S.HARGA_INDEX[kode] || {}).kategori || "Lainnya",
        satuan_beli: (S.HARGA_INDEX[kode] || {}).satuan_beli || "",
        kapasitas_konversi: (S.HARGA_INDEX[kode] || {}).kapasitas_konversi || 1,
        qty: acc.qty,
        harga_pakai: harga,
        cost: acc.qty * harga,
        tahap: acc.tahap
      };
    });

    const subtotalTahap18 = list.reduce(function (s, it) { return s + it.cost; }, 0);

    return {
      list: list,
      byKode: accumulator,
      tahapCost: tahapCost,
      subtotalTahap18: subtotalTahap18
    };
  }

  /* ---------- Ornamen & Utilitas (Tahap 9 + MEP) ---------- */
  function computeOrnamen(project) {
    const items = (project.ornamen || [])
      .filter(function (o) { return A.isActive(o.is_aktif); })
      .map(function (o) {
        const vol = A.parseIndoNumber(o.volume, 0);
        const harga = A.parseIndoNumber(o.harga_satuan, 0);
        return Object.assign({}, o, { volume: vol, cost: vol * harga });
      });
    const subtotal = items.reduce(function (s, it) { return s + it.cost; }, 0);
    return { items: items, subtotal: subtotal };
  }

  function computeUtilitas(project) {
    const items = (project.utilitas || [])
      .filter(function (u) { return A.isActive(u.is_aktif); })
      .map(function (u) {
        const harga = A.parseIndoNumber(u.harga_satuan, 0);
        return Object.assign({}, u, { cost: harga });
      });
    const subtotal = items.reduce(function (s, it) { return s + it.cost; }, 0);
    return { items: items, subtotal: subtotal };
  }

  /* ---------- Ringkasan lengkap ---------- */
  function getSetting(project, key, fb) {
    // Preferensi App_Settings (seed) lalu fallback config
    const v = S.SETTINGS_INDEX[key];
    return v === undefined ? fb : v;
  }

  function computeSummary(project) {
    const geom = computeGeometry(project);
    const bom = computeBoM(project, geom);
    const ornamen = computeOrnamen(project);
    const utilitas = computeUtilitas(project);

    const ppnAktif = getSetting(project, "ppn_enabled", "true") === "true";
    const ppnPersen = A.parseIndoNumber(getSetting(project, "ppn_rate_percent", "11"), 11);
    const overheadPersen = A.parseIndoNumber(getSetting(project, "overhead_percent", "0"), 0);
    const roundingRp = A.parseIndoNumber(getSetting(project, "rounding_rp", "0"), 0);

    const modeBanding = project.modeBanding || "Lengkap dengan Ornamen";
    const withOrnamen = modeBanding === "Lengkap dengan Ornamen";

    const subtotalTahap18 = bom.subtotalTahap18;
    const subtotalOrnamen = withOrnamen ? ornamen.subtotal : 0;
    const subtotalUtilitas = utilitas.subtotal;

    const dasar = subtotalTahap18 + subtotalOrnamen + subtotalUtilitas;
    const overheadRp = dasar * (overheadPersen / 100);
    const ppnRp = ppnAktif ? (dasar + overheadRp) * (ppnPersen / 100) : 0;
    // Pembulatan deterministik ke kelipatan tertentu (0 = tanpa pembulatan)
    const grandTotal = A.roundUpTo(dasar + overheadRp + ppnRp, roundingRp);

    const guardrails = runGuardrails(project, geom);

    return {
      geometry: geom,
      bom: bom,
      ornamen: ornamen,
      utilitas: utilitas,
      subtotalTahap18: subtotalTahap18,
      subtotalOrnamen: subtotalOrnamen,
      subtotalUtilitas: subtotalUtilitas,
      overheadPersen: overheadPersen,
      overheadRp: overheadRp,
      ppnAktif: ppnAktif,
      ppnPersen: ppnPersen,
      ppnRp: ppnRp,
      roundingRp: roundingRp,
      grandTotal: grandTotal,
      guardrails: guardrails,
      modeBanding: modeBanding,
      hargaPerM2: safeDivide(grandTotal, geom.luasBangunan, 0)
    };
  }

  /* ---------- Guardrail ---------- */
  function runGuardrails(project, geom) {
    const warnings = [];
    const g = project.grid || {};
    const geo = geom || computeGeometry(project);
    C.GUARDRAILS.forEach(function (gr) {
      if (gr.check(g)) warnings.push(gr.label);
    });
    if (geo.totalLuasBukaan >= geo.luasDindingKotor) {
      warnings.push("Total luas bukaan >= luas dinding kotor (dinding bersih menjadi 0)");
    }
    const totalLuasRuangan = geo.luasLantai;
    if (totalLuasRuangan > geo.luasBangunan * 1.05) {
      warnings.push("Total luas ruangan melebihi 105% luas bangunan");
    }
    return warnings;
  }

  /* ---------- Konversi tampilan satuan ---------- */
  function displayInfo(kode, qty) {
    const it = S.HARGA_INDEX[kode];
    const q = A.parseIndoNumber(qty, 0);
    if (!it) return { text: A.formatNumber(q, 2), count: q, unit: "" };
    const kat = it.kategori;
    const kap = A.parseIndoNumber(it.kapasitas_konversi, 1);
    const sat = it.satuan_beli;

    if (kat === "Semen") {
      if (sat === "sak") {
        const sak = Math.ceil(q / (kap > 0 ? kap : 1));
        return { text: sak + " sak", count: sak, unit: "sak", qtyPakai: q };
      }
      return { text: A.formatNumber(q, 1) + " " + sat, count: q, unit: sat, qtyPakai: q };
    }
    if (kat === "Besi") {
      if (sat === "batang") {
        const batang = Math.ceil(q / (kap > 0 ? kap : 1));
        return { text: batang + " batang", count: batang, unit: "batang", qtyPakai: q };
      }
      if (sat === "lembar") {
        const lembar = Math.ceil(q / (kap > 0 ? kap : 1));
        return { text: lembar + " lembar", count: lembar, unit: "lembar", qtyPakai: q };
      }
      return { text: A.formatNumber(q, 1) + " kg", count: q, unit: "kg", qtyPakai: q };
    }
    if (kat === "Agregat") {
      const colt = C.DEFAULTS.coltM3;
      const truck = C.DEFAULTS.dumpTruckM3;
      const c = q / colt;
      const t = q / truck;
      return { text: A.formatNumber(q, 2) + " m3 (~" + A.formatNumber(c, 1) + " colt / " + A.formatNumber(t, 1) + " truck)", count: q, unit: "m3", colt: c, truck: t, qtyPakai: q };
    }
    if (kat === "Lantai") {
      if (sat === "dus") {
        const waste = (C.DEFAULTS.wasteKeramik !== undefined ? C.DEFAULTS.wasteKeramik : 0.05);
        const dus = Math.ceil((q * (1 + waste)) / (kap > 0 ? kap : 1));
        return { text: dus + " dus", count: dus, unit: "dus", qtyPakai: q };
      }
      return { text: A.formatNumber(q, 0) + " " + sat, count: q, unit: sat, qtyPakai: q };
    }
    if (kat === "Cat") {
      const pail = C.DEFAULTS.kapasitas_pail_cat_l || 20;
      const galon = C.DEFAULTS.kapasitas_galon_cat_l || 2.5;
      const nPail = Math.floor(q / pail);
      const sisa = q - nPail * pail;
      const nGalon = Math.ceil(sisa / galon);
      let text = "";
      if (nPail > 0 && nGalon > 0) text = nPail + " pail + " + nGalon + " galon";
      else if (nPail > 0) text = nPail + " pail";
      else text = nGalon + " galon";
      return { text: text, pail: nPail, galon: nGalon, unit: "L", qtyPakai: q };
    }
    if (kat === "Kayu") {
      if (sat === "lembar") {
        const lembar = Math.ceil(q / (kap > 0 ? kap : 1));
        return { text: lembar + " lembar", count: lembar, unit: "lembar", qtyPakai: q };
      }
      return { text: A.formatNumber(q, 2) + " m3", count: q, unit: "m3", qtyPakai: q };
    }
    if (kat === "Dinding") {
      if (sat === "pcs") return { text: A.formatNumber(q, 0) + " pcs", count: q, unit: "pcs", qtyPakai: q };
      return { text: A.formatNumber(q, 2) + " m2", count: q, unit: "m2", qtyPakai: q };
    }
    if (kat === "Tenaga") {
      return { text: A.formatNumber(q, 2) + " HOK", count: q, unit: "HOK", qtyPakai: q };
    }
    return { text: A.formatNumber(q, 1) + " " + sat, count: q, unit: sat, qtyPakai: q };
  }

  const CalcEngine = {
    computeOpenings: computeOpenings,
    computeGeometry: computeGeometry,
    computeBoM: computeBoM,
    computeOrnamen: computeOrnamen,
    computeUtilitas: computeUtilitas,
    computeSummary: computeSummary,
    runGuardrails: runGuardrails,
    displayInfo: displayInfo,
    hargaPakai: hargaPakai,
    setPriceResolver: setPriceResolver,
    clearPriceResolver: clearPriceResolver,
    getPriceInfo: getPriceInfo,
    namaItem: namaItem,
    luasPintu: luasPintu,
    luasJendela: luasJendela,
    ruanganAktif: ruanganAktif
  };

  global.CalcEngine = CalcEngine;
})(window);
