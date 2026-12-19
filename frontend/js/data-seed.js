/* ============================================================
 * data-seed.js — Data lokal lengkap selaras 8 tab aktif.
 * Dipakai sebagai fallback localStorage & master default saat
 * belum terhubung ke Google Sheets.
 *
 * Konvensi satuan pakai (lihat RULES.md):
 *  - kapasitas_konversi = jumlah "satuan pakai" per "satuan beli"
 *  - harga_per_satuan_pakai = harga_satuan / kapasitas_konversi
 *  - Koefisien AHSP dinyatakan dalam SATUAN PAKAI.
 *    Contoh: Semen -> kg (sak=ROUNDUP/40), Besi -> kg (batang=ROUNDUP/berat),
 *            Agregat -> m3, Keramik -> m2 (dus=ROUNDUP/kap), Cat -> L.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;

  function hargaPerSatuan(harga, kap) {
    const h = A.parseIndoNumber(harga, 0);
    const k = A.parseIndoNumber(kap, 0);
    return k > 0 ? h / k : h;
  }

  /* ------------------------------------------------------------
   * DB_Harga — 97 item
   * tuple: [kode, kategori, nama, merk, tipe, spesifikasi,
   *         satuan_beli, kapasitas_konversi, harga_satuan,
   *         wilayah, status, sumber]
   * ------------------------------------------------------------ */
  const H_TUPLE = [
    // Agregat (12) — satuan m3
    ["MAT-AGR-001", "Agregat", "Pasir Urug", "Lokal", "Standard", "Pasir urug gunung", "m3", 1, 195000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-002", "Agregat", "Pasir Pasang", "Lokal", "Standard", "Pasir pasang ayak halus", "m3", 1, 210000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-003", "Agregat", "Pasir Beton", "Lokal", "Standard", "Pasir beton cor", "m3", 1, 265000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-004", "Agregat", "Tanah Urug", "Lokal", "Standard", "Tanah urug padas", "m3", 1, 120000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-005", "Agregat", "Batu Kali", "Lokal", "Bulat", "Batu kali bulat 15-20 cm", "m3", 1, 230000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-006", "Agregat", "Batu Split 1-2", "Lokal", "1-2", "Batu pecah 1-2 cm", "m3", 1, 285000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-007", "Agregat", "Batu Split 2-3", "Lokal", "2-3", "Batu pecah 2-3 cm", "m3", 1, 280000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-008", "Agregat", "Batu Split 3-5", "Lokal", "3-5", "Batu pecah 3-5 cm", "m3", 1, 275000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-009", "Agregat", "Sirtu", "Lokal", "Standard", "Sirtu urug", "m3", 1, 175000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-010", "Agregat", "Abu Batu", "Lokal", "Standard", "Abu batu halus", "m3", 1, 185000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-011", "Agregat", "Kerikil Kasar", "Lokal", "Standard", "Kerikil untuk cor", "m3", 1, 270000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-AGR-012", "Agregat", "Pasir Urug Merah", "Lokal", "Merah", "Pasir urug merah", "m3", 1, 190000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],

    // Semen & Perekat (10) — satuan kg
    ["MAT-SMN-001", "Semen", "Semen PC 40 kg", "Semen Gresik", "Tipe I", "Portland Cement 40 kg/zak", "sak", 40, 62000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-SMN-002", "Semen", "Semen PC 50 kg", "Semen Tiga Roda", "Tipe I", "Portland Cement 50 kg/zak", "sak", 50, 78000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-SMN-003", "Semen", "Mortar Thinbed 40 kg", "Mortar Utama", "Thinbed", "Perekat hebel 40 kg/zak", "sak", 40, 58000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-SMN-004", "Semen", "Mortar Plester 40 kg", "Mortar Utama", "Plester", "Plester dinding 40 kg/zak", "sak", 40, 52500, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-SMN-005", "Semen", "Mortar Acian 40 kg", "Mortar Utama", "Acian", "Acian halus 40 kg/zak", "sak", 40, 48000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-SMN-006", "Semen", "Nat Keramik", "AM", "Standard", "Pengisi nat keramik 1 kg", "kg", 1, 12500, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-SMN-007", "Semen", "Lem Keramik", "AM", "Standard", "Perekat keramik 25 kg/zak", "sak", 25, 72000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-SMN-008", "Semen", "Beton Instan K225", "Beton Instan", "K225", "Beton dry-mix K225 50 kg", "sak", 50, 89000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-SMN-009", "Semen", "Waterproofing", "Sika", "Standard", "Waterproofing 25 kg", "sak", 25, 165000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-SMN-010", "Semen", "Additive Beton", "Sika", "Standard", "Admixture beton 1 L", "liter", 1, 35000, "Jawa Timur", "aktif", "Distributor"],

    // Besi & Baja (10) — satuan kg (batang = ROUNDUP kg/berat_per_batang)
    ["MAT-BSI-001", "Besi", "Besi Polos Ø6", "Master Steel", "Polos", "Besi beton polos 6 mm x 12 m", "batang", 2.664, 38500, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-002", "Besi", "Besi Polos Ø8", "Master Steel", "Polos", "Besi beton polos 8 mm x 12 m", "batang", 4.74, 68000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-003", "Besi", "Besi Polos Ø10", "Master Steel", "Polos", "Besi beton polos 10 mm x 12 m", "batang", 7.404, 105000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-004", "Besi", "Besi Polos Ø12", "Master Steel", "Polos", "Besi beton polos 12 mm x 12 m", "batang", 10.656, 152000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-005", "Besi", "Besi Ulir D10", "Hanil", "Ulir", "Besi beton ulir D10 x 12 m", "batang", 7.404, 118000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-006", "Besi", "Besi Ulir D12/D13", "Hanil", "Ulir", "Besi beton ulir D13 x 12 m", "batang", 12.48, 178000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-007", "Besi", "Besi Ulir D16", "Hanil", "Ulir", "Besi beton ulir D16 x 12 m", "batang", 18.96, 268000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-008", "Besi", "Kawat Bendrat", "Lokal", "Standard", "Kawat ikat bendrat", "kg", 1, 18500, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-BSI-009", "Besi", "Wiremesh M6", "Lokal", "M6", "Wiremesh M6 2.1x5.4 m", "lembar", 11.34, 480000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-BSI-010", "Besi", "Wiremesh M8", "Lokal", "M8", "Wiremesh M8 2.1x5.4 m", "lembar", 11.34, 710000, "Jawa Timur", "aktif", "Pabrikan"],

    // Kayu (9) — kaso/papan satuan m3, multiplek lembar (m2)
    ["MAT-KYU-001", "Kayu", "Kayu Kaso 5/7", "Lokal", "Kaso", "Kaso meranti 5x7 cm", "m3", 1, 2710000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-002", "Kayu", "Papan 2/20", "Lokal", "Papan", "Papan meranti 2x20 cm", "m3", 1, 3437500, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-003", "Kayu", "Multiplek 9 mm", "Lokal", "9 mm", "Triplek 9 mm 122x244 cm", "lembar", 2.9768, 148000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-004", "Kayu", "Reng 2/3", "Lokal", "Reng", "Reng meranti 2x3 cm", "m3", 1, 3000000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-005", "Kayu", "Balok 6/12", "Lokal", "Balok", "Balok meranti 6x12 cm", "m3", 1, 2152780, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-006", "Kayu", "Usuk 4/6", "Lokal", "Usuk", "Usuk meranti 4x6 cm", "m3", 1, 2916670, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-007", "Kayu", "Paku Campur", "Lokal", "Standard", "Paku campur", "kg", 1, 18500, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-008", "Kayu", "Multiplek 12 mm", "Lokal", "12 mm", "Triplek 12 mm 122x244 cm", "lembar", 2.9768, 198000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-KYU-009", "Kayu", "Triplek 4 mm", "Lokal", "4 mm", "Triplek 4 mm 122x244 cm", "lembar", 2.9768, 68000, "Jawa Timur", "aktif", "Pasar Jatim 2026"],

    // Dinding (5)
    ["MAT-DND-001", "Dinding", "Hebel 10 cm", "Bricon", "AAC 10", "Bata ringan AAC 10x20x60 cm", "m2", 1, 118000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-DND-002", "Dinding", "Hebel 7.5 cm", "Bricon", "AAC 7.5", "Bata ringan AAC 7.5x20x60 cm", "m2", 1, 95000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-DND-003", "Dinding", "Bata Merah", "Lokal", "Standard", "Bata merah bakar 11x6x23 cm", "pcs", 1, 900, "Jawa Timur", "aktif", "Pasar Jatim 2026"],
    ["MAT-DND-004", "Dinding", "Bata Ringan AAC 12.5", "Bricon", "AAC 12.5", "Bata ringan 12.5 cm", "m2", 1, 145000, "Jawa Timur", "aktif", "Pabrikan"],
    ["MAT-DND-005", "Dinding", "Bata Ringan AAC 15", "Bricon", "AAC 15", "Bata ringan 15 cm", "m2", 1, 168000, "Jawa Timur", "aktif", "Pabrikan"],

    // Lantai & Keramik (8) — satuan m2 (dus = ROUNDUP m2/kap)
    ["MAT-LNT-001", "Lantai", "Granit 60x60", "Indogress", "Polished", "Granit polished 60x60 cm", "dus", 1.44, 165000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-002", "Lantai", "Keramik 50x50", "Milan", "Standard", "Keramik 50x50 cm", "dus", 1.5, 98000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-003", "Lantai", "Keramik Anti-Slip 40x40", "Milan", "Anti-Slip", "Keramik kasar 40x40 cm", "dus", 1.6, 105000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-004", "Lantai", "Keramik Dinding 30x60", "Milan", "Dinding", "Keramik dinding 30x60 cm", "dus", 1.44, 88000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-005", "Lantai", "Granit 80x80", "Indogress", "Polished", "Granit polished 80x80 cm", "dus", 1.92, 285000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-006", "Lantai", "Keramik 40x40", "Milan", "Standard", "Keramik polos 40x40 cm", "dus", 1.6, 82000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-007", "Lantai", "Plint Keramik 10x60", "Milan", "Standard", "Plint keramik 10x60 cm", "pcs", 1, 18000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-LNT-008", "Lantai", "Semen Screed", "Lokal", "Standard", "Semen untuk screed 40 kg", "sak", 40, 58000, "Jawa Timur", "aktif", "Pabrikan"],

    // Cat & Finishing (10) — satuan L (pail/galon)
    ["MAT-CAT-001", "Cat", "Cat Sealer Alkali", "Nippon", "Sealer", "Sealer alkali 20 L pail", "pail", 20, 485000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-002", "Cat", "Cat Dasar Interior", "Nippon", "Dasar", "Cat dasar interior 20 L", "pail", 20, 520000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-003", "Cat", "Cat Interior Ekonomis", "Nippon", "Ekonomis", "Cat tembok ekonomis 20 L", "pail", 20, 560000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-004", "Cat", "Cat Interior Standar", "Nippon", "Standar", "Cat tembok standar 20 L", "pail", 20, 720000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-005", "Cat", "Cat Interior Premium", "Dulux", "Premium", "Cat tembok premium 20 L", "pail", 20, 1150000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-006", "Cat", "Cat Eksterior", "Nippon", "Weatherbond", "Cat eksterior 20 L", "pail", 20, 890000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-007", "Cat", "Plamir Dinding", "Nippon", "Standard", "Plamir 5 kg", "galon", 5, 85000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-008", "Cat", "Cat Genteng", "Nippon", "Roof", "Cat genteng 2.5 L", "galon", 2.5, 165000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-009", "Cat", "Cat Besi & Kayu", "Nippon", "Bee Brand", "Cat kayu/besi 1 L", "liter", 1, 65000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-CAT-010", "Cat", "Thinner", "Lokal", "Standard", "Thinner pengencer 1 L", "liter", 1, 28000, "Jawa Timur", "aktif", "Distributor"],

    // Atap (5)
    ["MAT-ATP-001", "Atap", "Genteng Keramik", "M Class", "Flat", "Genteng keramik flat", "pcs", 1, 7800, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-ATP-002", "Atap", "Genteng Beton", "Monier", "Standard", "Genteng beton", "pcs", 1, 6500, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-ATP-003", "Atap", "Rangka Baja Ringan", "Taso", "C75", "Baja ringan C75 0.75 mm", "batang", 6, 95000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-ATP-004", "Atap", "Nok Genteng", "M Class", "Standard", "Nok genteng keramik", "pcs", 1, 15500, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-ATP-005", "Atap", "Insulasi Atap", "Lokal", "Alu-Foil", "Aluminium foil insulasi", "m2", 1, 18000, "Jawa Timur", "aktif", "Distributor"],

    // Plafon (5)
    ["MAT-PLF-001", "Plafon", "Gypsum Board 9 mm", "Jayaboard", "9 mm", "Gypsum 9 mm 122x244 cm", "lembar", 2.9768, 68000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PLF-002", "Plafon", "Rangka Hollow", "Lokal", "4x4", "Hollow galvanis 4x4 cm", "batang", 4, 32000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PLF-003", "Plafon", "PVC Panel", "Shunda", "Standard", "Panel PVC plafon", "lembar", 1.2, 78000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PLF-004", "Plafon", "Lis Plafon", "Jayaboard", "Standard", "Lis profil plafon", "batang", 4, 22000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PLF-005", "Plafon", "Baut Gypsum", "Lokal", "Standard", "Sekrup gypsum", "kg", 1, 28000, "Jawa Timur", "aktif", "Distributor"],

    // Pintu & Jendela (8)
    ["MAT-PJN-001", "Pintu", "Kayu Solid Oven", "Lokal", "Solid Oven", "Pintu kayu solid oven", "unit", 1, 1850000, "Jawa Timur", "aktif", "Workshop"],
    ["MAT-PJN-002", "Pintu", "Engineering HPL", "Lokal", "HPL", "Pintu engineering HPL", "unit", 1, 1250000, "Jawa Timur", "aktif", "Workshop"],
    ["MAT-PJN-003", "Pintu", "Aluminium Kaca Sliding", "Alexindo", "Sliding", "Pintu aluminium kaca sliding", "unit", 1, 2350000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PJN-004", "Pintu", "PVC/UPVC Ekonomis", "Lokal", "Ekonomis", "Pintu PVC kamar mandi", "unit", 1, 480000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PJN-005", "Pintu", "Kusen Aluminium", "Alexindo", "Standard", "Kusen aluminium 4 m", "unit", 1, 450000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PJN-006", "Jendela", "Jendela Aluminium", "Alexindo", "Standard", "Jendela aluminium kaca", "unit", 1, 680000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PJN-007", "Pintu", "Handle & Kunci", "Lokal", "Standard", "Handle pintu + kunci", "set", 1, 185000, "Jawa Timur", "aktif", "Distributor"],
    ["MAT-PJN-008", "Jendela", "Kaca Polos 5 mm", "Lokal", "5 mm", "Kaca polos 5 mm", "m2", 1, 165000, "Jawa Timur", "aktif", "Distributor"],

    // MEP & Utilitas (5)
    ["MAT-MEP-001", "MEP", "Listrik PLN & Panel", "Lokal", "Standard", "Instalasi listrik + panel", "ls", 1, 8500000, "Jawa Timur", "aktif", "Kontraktor"],
    ["MAT-MEP-002", "MEP", "Sumur Bor / Tandon & Pompa", "Lokal", "Standard", "Sumur bor + tandon + pompa", "ls", 1, 12500000, "Jawa Timur", "aktif", "Kontraktor"],
    ["MAT-MEP-003", "MEP", "Septic Tank & Resapan", "Lokal", "Standard", "Septic tank + resapan", "ls", 1, 6500000, "Jawa Timur", "aktif", "Kontraktor"],
    ["MAT-MEP-004", "MEP", "Kanopi Carport Minimalis", "Lokal", "Minimalis", "Kanopi carport", "m2", 1, 450000, "Jawa Timur", "aktif", "Kontraktor"],
    ["MAT-MEP-005", "MEP", "Pagar Depan Minimalis", "Lokal", "Minimalis", "Pagar depan", "m2", 1, 550000, "Jawa Timur", "aktif", "Kontraktor"],

    // Tenaga Kerja (10)
    ["TNG-001", "Tenaga", "Pekerja", "Lokal", "Harian", "Tenaga pekerja umum", "HOK", 1, 110000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-002", "Tenaga", "Tukang Kayu", "Lokal", "Harian", "Tukang kayu", "HOK", 1, 150000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-003", "Tenaga", "Tukang Batu", "Lokal", "Harian", "Tukang batu", "HOK", 1, 150000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-004", "Tenaga", "Tukang Besi", "Lokal", "Harian", "Tukang besi", "HOK", 1, 150000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-005", "Tenaga", "Tukang Cat", "Lokal", "Harian", "Tukang cat", "HOK", 1, 140000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-006", "Tenaga", "Kepala Tukang", "Lokal", "Harian", "Kepala tukang", "HOK", 1, 165000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-007", "Tenaga", "Mandor", "Lokal", "Harian", "Mandor proyek", "HOK", 1, 180000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-008", "Tenaga", "Tukang Listrik", "Lokal", "Harian", "Tukang listrik", "HOK", 1, 155000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-009", "Tenaga", "Tukang Plumbing", "Lokal", "Harian", "Tukang plumbing", "HOK", 1, 150000, "Jawa Timur", "aktif", "Upah Jatim"],
    ["TNG-010", "Tenaga", "Operator Alat", "Lokal", "Harian", "Operator alat berat", "HOK", 1, 200000, "Jawa Timur", "aktif", "Upah Jatim"]
  ];

  function buildHarga(t) {
    const kap = A.parseIndoNumber(t[7], 1);
    const harga = A.parseIndoNumber(t[8], 0);
    return {
      kode_item: t[0],
      kategori: t[1],
      nama_bahan: t[2],
      merk_default: t[3],
      tipe_seri: t[4],
      spesifikasi: t[5],
      satuan_beli: t[6],
      kapasitas_konversi: kap,
      harga_satuan: harga,
      harga_per_satuan_pakai: hargaPerSatuan(harga, kap),
      rentang_min_rp: Math.round(harga * 0.85),
      rentang_max_rp: Math.round(harga * 1.15),
      wilayah: t[9],
      status_data: t[10],
      sumber_catatan: t[11]
    };
  }

  const DB_HARGA = H_TUPLE.map(buildHarga);

  function hargaIndex() {
    const m = {};
    DB_HARGA.forEach(function (h) { m[h.kode_item] = h; });
    return m;
  }
  const HARGA_INDEX = hargaIndex();

  /* ------------------------------------------------------------
   * Katalog_Merek — 72 SKU
   * tuple: [kode_induk, kategori, nama, merk, tipe, harga, kelas, catatan]
   * harga_default_aktif = 1 bila merk ini default, selisih vs DB_Harga.
   * ------------------------------------------------------------ */
  const M_TUPLE = [
    ["MAT-SMN-001", "Semen", "Semen PC 40 kg", "Semen Gresik", "Tipe I", 62000, "Ekonomis", "Paling umum di Jatim"],
    ["MAT-SMN-001", "Semen", "Semen PC 40 kg", "Semen Tiga Roda", "Tipe I", 63500, "Ekonomis", "Stok stabil"],
    ["MAT-SMN-001", "Semen", "Semen PC 40 kg", "Semen Holcim", "Tipe I", 65000, "Ekonomis", "Kualitas konsisten"],
    ["MAT-SMN-002", "Semen", "Semen PC 50 kg", "Semen Tiga Roda", "Tipe I", 78000, "Ekonomis", "Hemat untuk cor"],
    ["MAT-SMN-002", "Semen", "Semen PC 50 kg", "Semen Gresik", "Tipe I", 79000, "Ekonomis", "Distribusi luas"],
    ["MAT-SMN-002", "Semen", "Semen PC 50 kg", "Semen Holcim", "Tipe I", 80500, "Ekonomis", "Alternatif"],
    ["MAT-SMN-003", "Semen", "Mortar Thinbed 40 kg", "Mortar Utama", "Thinbed", 58000, "Ekonomis", "Perekat hebel"],
    ["MAT-SMN-003", "Semen", "Mortar Thinbed 40 kg", "Nobel Mortar", "Thinbed", 56000, "Ekonomis", "Lebih murah"],
    ["MAT-SMN-003", "Semen", "Mortar Thinbed 40 kg", "Sika", "Thinbed", 64000, "Premium", "Daya rekat tinggi"],
    ["MAT-BSI-003", "Besi", "Besi Polos Ø10", "Master Steel", "Polos", 105000, "Ekonomis", "SNI"],
    ["MAT-BSI-003", "Besi", "Besi Polos Ø10", "KS", "Polos", 103000, "Ekonomis", "SNI"],
    ["MAT-BSI-003", "Besi", "Besi Polos Ø10", "Interworld", "Polos", 101000, "Ekonomis", "Impor"],
    ["MAT-BSI-006", "Besi", "Besi Ulir D12/D13", "Hanil", "Ulir", 178000, "Ekonomis", "SNI"],
    ["MAT-BSI-006", "Besi", "Besi Ulir D12/D13", "KS", "Ulir", 175000, "Ekonomis", "SNI"],
    ["MAT-BSI-006", "Besi", "Besi Ulir D12/D13", "Interworld", "Ulir", 172000, "Ekonomis", "Impor"],
    ["MAT-BSI-001", "Besi", "Besi Polos Ø6", "Master Steel", "Polos", 38500, "Ekonomis", "Sengkang"],
    ["MAT-BSI-001", "Besi", "Besi Polos Ø6", "KS", "Polos", 37800, "Ekonomis", "SNI"],
    ["MAT-BSI-001", "Besi", "Besi Polos Ø6", "Interworld", "Polos", 37000, "Ekonomis", "Impor"],
    ["MAT-DND-001", "Dinding", "Hebel 10 cm", "Bricon", "AAC 10", 118000, "Ekonomis", "Per m2"],
    ["MAT-DND-001", "Dinding", "Hebel 10 cm", "Blesscon", "AAC 10", 115000, "Ekonomis", "Per m2"],
    ["MAT-DND-001", "Dinding", "Hebel 10 cm", "Focon", "AAC 10", 112000, "Ekonomis", "Per m2"],
    ["MAT-DND-003", "Dinding", "Bata Merah", "Lokal A", "Standard", 900, "Ekonomis", "Per pcs"],
    ["MAT-DND-003", "Dinding", "Bata Merah", "Lokal B", "Standard", 950, "Ekonomis", "Per pcs"],
    ["MAT-DND-003", "Dinding", "Bata Merah", "Lokal C", "Standard", 850, "Ekonomis", "Per pcs"],
    ["MAT-LNT-001", "Lantai", "Granit 60x60", "Indogress", "Polished", 165000, "Standar", "Per dus 1.44 m2"],
    ["MAT-LNT-001", "Lantai", "Granit 60x60", "Niro", "Polished", 172000, "Standar", "Per dus"],
    ["MAT-LNT-001", "Lantai", "Granit 60x60", "Platinum", "Polished", 158000, "Ekonomis", "Per dus"],
    ["MAT-LNT-002", "Lantai", "Keramik 50x50", "Milan", "Standard", 98000, "Ekonomis", "Per dus 1.5 m2"],
    ["MAT-LNT-002", "Lantai", "Keramik 50x50", "Roman", "Standard", 105000, "Standar", "Per dus"],
    ["MAT-LNT-002", "Lantai", "Keramik 50x50", "KIA", "Standard", 95000, "Ekonomis", "Per dus"],
    ["MAT-LNT-003", "Lantai", "Keramik Anti-Slip 40x40", "Milan", "Anti-Slip", 105000, "Ekonomis", "Per dus 1.6 m2"],
    ["MAT-LNT-003", "Lantai", "Keramik Anti-Slip 40x40", "Roman", "Anti-Slip", 112000, "Standar", "Per dus"],
    ["MAT-LNT-003", "Lantai", "Keramik Anti-Slip 40x40", "KIA", "Anti-Slip", 100000, "Ekonomis", "Per dus"],
    ["MAT-CAT-004", "Cat", "Cat Interior Standar", "Nippon", "Standar", 720000, "Standar", "Pail 20 L"],
    ["MAT-CAT-004", "Cat", "Cat Interior Standar", "Dulux", "Standar", 745000, "Standar", "Pail 20 L"],
    ["MAT-CAT-004", "Cat", "Cat Interior Standar", "Jotun", "Standar", 710000, "Standar", "Pail 20 L"],
    ["MAT-CAT-005", "Cat", "Cat Interior Premium", "Dulux", "Premium", 1150000, "Premium", "Pail 20 L"],
    ["MAT-CAT-005", "Cat", "Cat Interior Premium", "Jotun", "Premium", 1120000, "Premium", "Pail 20 L"],
    ["MAT-CAT-005", "Cat", "Cat Interior Premium", "Nippon", "Premium", 1180000, "Premium", "Pail 20 L"],
    ["MAT-CAT-006", "Cat", "Cat Eksterior", "Nippon", "Weatherbond", 890000, "Standar", "Pail 20 L"],
    ["MAT-CAT-006", "Cat", "Cat Eksterior", "Dulux", "Weathershield", 920000, "Premium", "Pail 20 L"],
    ["MAT-CAT-006", "Cat", "Cat Eksterior", "Jotun", "Eksterior", 860000, "Standar", "Pail 20 L"],
    ["MAT-ATP-001", "Atap", "Genteng Keramik", "M Class", "Flat", 7800, "Standar", "Per pcs"],
    ["MAT-ATP-001", "Atap", "Genteng Keramik", "Kanmuri", "Flat", 8200, "Premium", "Per pcs"],
    ["MAT-ATP-001", "Atap", "Genteng Keramik", "KIA", "Flat", 7400, "Ekonomis", "Per pcs"],
    ["MAT-ATP-002", "Atap", "Genteng Beton", "Monier", "Standard", 6500, "Standar", "Per pcs"],
    ["MAT-ATP-002", "Atap", "Genteng Beton", "Cisangkan", "Standard", 6200, "Ekonomis", "Per pcs"],
    ["MAT-ATP-002", "Atap", "Genteng Beton", "KIA", "Standard", 6400, "Ekonomis", "Per pcs"],
    ["MAT-ATP-003", "Atap", "Rangka Baja Ringan", "Taso", "C75", 95000, "Standar", "Per batang 6 m"],
    ["MAT-ATP-003", "Atap", "Rangka Baja Ringan", "BMT", "C75", 92000, "Ekonomis", "Per batang"],
    ["MAT-ATP-003", "Atap", "Rangka Baja Ringan", "Ketengah", "C75", 98000, "Standar", "Per batang"],
    ["MAT-PLF-001", "Plafon", "Gypsum Board 9 mm", "Jayaboard", "9 mm", 68000, "Standar", "Per lembar"],
    ["MAT-PLF-001", "Plafon", "Gypsum Board 9 mm", "Elephant", "9 mm", 64000, "Ekonomis", "Per lembar"],
    ["MAT-PLF-001", "Plafon", "Gypsum Board 9 mm", "Aplus", "9 mm", 66000, "Ekonomis", "Per lembar"],
    ["MAT-PLF-003", "Plafon", "PVC Panel", "Shunda", "Standard", 78000, "Standar", "Per lembar"],
    ["MAT-PLF-003", "Plafon", "PVC Panel", "Vita", "Standard", 72000, "Ekonomis", "Per lembar"],
    ["MAT-PLF-003", "Plafon", "PVC Panel", "Aplus", "Standard", 74000, "Ekonomis", "Per lembar"],
    ["MAT-AGR-003", "Agregat", "Pasir Beton", "Lokal A", "Standard", 265000, "Ekonomis", "Per m3"],
    ["MAT-AGR-003", "Agregat", "Pasir Beton", "Lokal B", "Standard", 258000, "Ekonomis", "Per m3"],
    ["MAT-AGR-003", "Agregat", "Pasir Beton", "Lokal C", "Standard", 272000, "Ekonomis", "Per m3"],
    ["MAT-AGR-006", "Agregat", "Batu Split 1-2", "Lokal A", "1-2", 285000, "Ekonomis", "Per m3"],
    ["MAT-AGR-006", "Agregat", "Batu Split 1-2", "Lokal B", "1-2", 278000, "Ekonomis", "Per m3"],
    ["MAT-AGR-006", "Agregat", "Batu Split 1-2", "Lokal C", "1-2", 292000, "Ekonomis", "Per m3"],
    ["MAT-PJN-001", "Pintu", "Kayu Solid Oven", "Lokal A", "Solid Oven", 1850000, "Standar", "Per unit"],
    ["MAT-PJN-001", "Pintu", "Kayu Solid Oven", "Lokal B", "Solid Oven", 1780000, "Ekonomis", "Per unit"],
    ["MAT-PJN-001", "Pintu", "Kayu Solid Oven", "Lokal C", "Solid Oven", 1920000, "Premium", "Per unit"],
    ["MAT-PJN-002", "Pintu", "Engineering HPL", "Taco", "HPL", 1250000, "Standar", "Per unit"],
    ["MAT-PJN-002", "Pintu", "Engineering HPL", "Lokal A", "HPL", 1190000, "Ekonomis", "Per unit"],
    ["MAT-PJN-002", "Pintu", "Engineering HPL", "Panels", "HPL", 1320000, "Premium", "Per unit"],
    ["MAT-PJN-003", "Pintu", "Aluminium Kaca Sliding", "Alexindo", "Sliding", 2350000, "Standar", "Per unit"],
    ["MAT-PJN-003", "Pintu", "Aluminium Kaca Sliding", "YKK", "Sliding", 2580000, "Premium", "Per unit"],
    ["MAT-PJN-003", "Pintu", "Aluminium Kaca Sliding", "Lokal A", "Sliding", 2250000, "Ekonomis", "Per unit"]
  ];

  function buildMerek(t) {
    const def = HARGA_INDEX[t[0]];
    const defHarga = def ? def.harga_satuan : 0;
    const harga = A.parseIndoNumber(t[5], 0);
    const selisih = defHarga > 0 ? ((harga - defHarga) / defHarga) * 100 : 0;
    return {
      kode_item_induk: t[0],
      kategori: t[1],
      nama_bahan: t[2],
      merk: t[3],
      tipe_seri: t[4],
      harga_satuan_rp: harga,
      kelas: t[6],
      catatan_pasar_jatim: t[7],
      harga_default_aktif: 0,
      selisih_vs_default_persen: A.roundTo(selisih, 2)
    };
  }
  const KATALOG_MEREK = M_TUPLE.map(buildMerek);
  // Tandai merk default aktif = tuple pertama tiap kode induk
  const seenInduk = {};
  KATALOG_MEREK.forEach(function (m) {
    if (!seenInduk[m.kode_item_induk]) { m.harga_default_aktif = 1; seenInduk[m.kode_item_induk] = true; }
  });

  /* ------------------------------------------------------------
   * DB_AHSP — 41 kode_ahsp (flatten menjadi baris per bahan).
   * driver = kunci geometri yang dihitung calc-engine.
   * bahan = [kode_item, koefisien, faktor_waste]
   * ------------------------------------------------------------ */
  const AHSP_DEF = [
    // Tahap 1 — Persiapan
    { kode: "A.2.2.1.9", tahap: 1, nama: "Pembersihan Lahan & Pengukuran", satuan: "m2", driver: "luasFootprint", bahan: [["TNG-001", 0.05, 1], ["TNG-007", 0.005, 1]] },
    { kode: "A.2.2.1.4", tahap: 1, nama: "Pemasangan Bouwplank", satuan: "m'", driver: "kelilingBouwplank", bahan: [["MAT-KYU-002", 0.007, 1.1], ["MAT-KYU-001", 0.006, 1.1], ["MAT-KYU-007", 0.01, 1.1], ["TNG-001", 0.1, 1], ["TNG-003", 0.1, 1], ["TNG-006", 0.005, 1], ["TNG-007", 0.005, 1]] },

    // Tahap 2 — Galian & Pondasi
    { kode: "A.2.3.1.1", tahap: 2, nama: "Galian Tanah Pondasi", satuan: "m3", driver: "volGalian", bahan: [["TNG-001", 0.75, 1], ["TNG-007", 0.075, 1]] },
    { kode: "A.2.3.1.11", tahap: 2, nama: "Urugan Pasir Bawah Pondasi", satuan: "m3", driver: "volUruganPasir", bahan: [["MAT-AGR-001", 1.2, 1.1], ["TNG-001", 0.3, 1], ["TNG-007", 0.03, 1]] },
    { kode: "A.2.3.1.13", tahap: 2, nama: "Aanstamping Batu Kosong", satuan: "m3", driver: "volAanstamping", bahan: [["MAT-AGR-005", 1.2, 1.1], ["MAT-AGR-002", 0.4, 1.1], ["TNG-001", 0.78, 1], ["TNG-003", 0.39, 1], ["TNG-006", 0.039, 1], ["TNG-007", 0.078, 1]] },
    { kode: "A.2.3.1.8", tahap: 2, nama: "Pasangan Batu Kali 1:4", satuan: "m3", driver: "volBatuKali", bahan: [["MAT-AGR-005", 1.2, 1.05], ["MAT-SMN-001", 163, 1.05], ["MAT-AGR-002", 0.52, 1.05], ["TNG-001", 1.5, 1], ["TNG-003", 0.75, 1], ["TNG-006", 0.075, 1], ["TNG-007", 0.075, 1]] },
    { kode: "A.2.3.1.9", tahap: 2, nama: "Urugan Tanah Kembali", satuan: "m3", driver: "volUruganKembali", bahan: [["TNG-001", 0.3, 1], ["TNG-007", 0.03, 1]] },

    // Tahap 3 — Struktur Beton
    { kode: "A.2.3.2.5", tahap: 3, nama: "Beton K225 Footplat", satuan: "m3", driver: "volBetonFootplat", bahan: [["MAT-SMN-001", 337, 1.05], ["MAT-AGR-003", 0.54, 1.05], ["MAT-AGR-006", 0.6, 1.05], ["MAT-AGR-007", 0.2, 1.05], ["TNG-001", 1.65, 1], ["TNG-003", 0.275, 1], ["TNG-006", 0.028, 1], ["TNG-007", 0.083, 1]] },
    { kode: "A.2.3.2.6", tahap: 3, nama: "Beton K225 Kolom", satuan: "m3", driver: "volBetonKolom", bahan: [["MAT-SMN-001", 337, 1.05], ["MAT-AGR-003", 0.54, 1.05], ["MAT-AGR-006", 0.6, 1.05], ["MAT-AGR-007", 0.2, 1.05], ["TNG-001", 1.65, 1], ["TNG-003", 0.275, 1], ["TNG-006", 0.028, 1], ["TNG-007", 0.083, 1]] },
    { kode: "A.2.3.2.7", tahap: 3, nama: "Beton K225 Sloof", satuan: "m3", driver: "volBetonSloof", bahan: [["MAT-SMN-001", 337, 1.05], ["MAT-AGR-003", 0.54, 1.05], ["MAT-AGR-006", 0.6, 1.05], ["MAT-AGR-007", 0.2, 1.05], ["TNG-001", 1.65, 1], ["TNG-003", 0.275, 1], ["TNG-006", 0.028, 1], ["TNG-007", 0.083, 1]] },
    { kode: "A.2.3.2.8", tahap: 3, nama: "Beton K225 Balok", satuan: "m3", driver: "volBetonBalok", bahan: [["MAT-SMN-001", 337, 1.05], ["MAT-AGR-003", 0.54, 1.05], ["MAT-AGR-006", 0.6, 1.05], ["MAT-AGR-007", 0.2, 1.05], ["TNG-001", 1.65, 1], ["TNG-003", 0.275, 1], ["TNG-006", 0.028, 1], ["TNG-007", 0.083, 1]] },
    { kode: "A.2.3.2.9", tahap: 3, nama: "Beton K225 Plat Lantai", satuan: "m3", driver: "volBetonPlat", bahan: [["MAT-SMN-001", 337, 1.05], ["MAT-AGR-003", 0.54, 1.05], ["MAT-AGR-006", 0.6, 1.05], ["MAT-AGR-007", 0.2, 1.05], ["TNG-001", 1.65, 1], ["TNG-003", 0.275, 1], ["TNG-006", 0.028, 1], ["TNG-007", 0.083, 1]] },
    { kode: "A.2.3.2.11", tahap: 3, nama: "Pembesian Struktur", satuan: "kg", driver: "totalBesiKg", bahan: [["MAT-BSI-006", 0.55, 1.05], ["MAT-BSI-003", 0.3, 1.05], ["MAT-BSI-001", 0.15, 1.05], ["MAT-BSI-008", 0.015, 1.05], ["TNG-004", 0.007, 1], ["TNG-001", 0.007, 1], ["TNG-006", 0.0007, 1], ["TNG-007", 0.0007, 1]] },
    { kode: "A.2.3.2.12", tahap: 3, nama: "Bekisting Kolom-Balok-Plat", satuan: "m2", driver: "luasBekisting", bahan: [["MAT-KYU-003", 0.35, 1.1], ["MAT-KYU-001", 0.025, 1.1], ["MAT-KYU-002", 0.015, 1.1], ["MAT-KYU-007", 0.3, 1.1], ["TNG-002", 0.25, 1], ["TNG-001", 0.25, 1], ["TNG-006", 0.025, 1], ["TNG-007", 0.025, 1]] },
    { kode: "A.2.3.2.13", tahap: 3, nama: "Rabat Beton 1:3:5", satuan: "m3", driver: "volRabat", bahan: [["MAT-SMN-001", 250, 1.05], ["MAT-AGR-003", 0.55, 1.05], ["MAT-AGR-008", 0.85, 1.05], ["TNG-001", 1.2, 1], ["TNG-003", 0.2, 1], ["TNG-007", 0.06, 1]] },

    // Tahap 4 — Dinding
    { kode: "A.2.4.1.1", tahap: 4, nama: "Pasangan Hebel 10 cm", satuan: "m2", driver: "luasDindingBersih", bahan: [["MAT-DND-001", 1, 1.05], ["MAT-SMN-003", 4.5, 1.05], ["TNG-003", 0.18, 1], ["TNG-001", 0.09, 1], ["TNG-006", 0.009, 1], ["TNG-007", 0.009, 1]] },
    { kode: "A.2.4.1.2", tahap: 4, nama: "Pasangan Bata Merah 1:4", satuan: "m2", driver: "luasDindingBersih", bahan: [["MAT-DND-003", 60, 1.05], ["MAT-SMN-001", 10.5, 1.05], ["MAT-AGR-002", 0.05, 1.05], ["TNG-003", 0.2, 1], ["TNG-001", 0.1, 1], ["TNG-006", 0.01, 1], ["TNG-007", 0.01, 1]] },
    { kode: "A.2.4.1.5", tahap: 4, nama: "Plesteran Dinding 1:4", satuan: "m2", driver: "luasPlester", bahan: [["MAT-SMN-001", 6.5, 1.05], ["MAT-AGR-002", 0.025, 1.05], ["TNG-003", 0.15, 1], ["TNG-001", 0.08, 1], ["TNG-006", 0.008, 1], ["TNG-007", 0.008, 1]] },
    { kode: "A.2.4.1.6", tahap: 4, nama: "Acian Dinding", satuan: "m2", driver: "luasAcian", bahan: [["MAT-SMN-005", 3.5, 1.05], ["TNG-003", 0.07, 1], ["TNG-001", 0.04, 1], ["TNG-006", 0.004, 1]] },
    { kode: "A.2.4.1.7", tahap: 4, nama: "Kolom Praktis & Balok Latei", satuan: "m'", driver: "panjangPraktis", bahan: [["MAT-SMN-001", 8, 1.05], ["MAT-AGR-003", 0.015, 1.05], ["MAT-AGR-006", 0.02, 1.05], ["MAT-BSI-003", 2, 1.05], ["MAT-BSI-001", 0.8, 1.05], ["TNG-003", 0.25, 1], ["TNG-001", 0.15, 1], ["TNG-004", 0.05, 1]] },
    { kode: "A.2.4.1.8", tahap: 4, nama: "Waterproofing Area Basah", satuan: "m2", driver: "luasWaterproofing", bahan: [["MAT-SMN-009", 1.2, 1.05], ["TNG-003", 0.1, 1], ["TNG-001", 0.05, 1]] },

    // Tahap 5 — Lantai
    { kode: "A.2.5.1.1", tahap: 5, nama: "Screed Lantai", satuan: "m2", driver: "luasLantai", bahan: [["MAT-LNT-008", 0.12, 1.05], ["MAT-AGR-001", 0.02, 1.05], ["TNG-003", 0.05, 1], ["TNG-001", 0.03, 1]] },
    { kode: "A.2.5.1.2", tahap: 5, nama: "Pasangan Granit 60x60", satuan: "m2", driver: "luasLantaiGranit", bahan: [["MAT-LNT-001", 1, 1.05], ["MAT-SMN-007", 5, 1.05], ["MAT-SMN-006", 0.35, 1.05], ["TNG-003", 0.18, 1], ["TNG-001", 0.09, 1], ["TNG-006", 0.009, 1]] },
    { kode: "A.2.5.1.3", tahap: 5, nama: "Pasangan Keramik 50x50", satuan: "m2", driver: "luasLantaiKeramik50", bahan: [["MAT-LNT-002", 1, 1.05], ["MAT-SMN-007", 5, 1.05], ["MAT-SMN-006", 0.35, 1.05], ["TNG-003", 0.16, 1], ["TNG-001", 0.08, 1], ["TNG-006", 0.008, 1]] },
    { kode: "A.2.5.1.4", tahap: 5, nama: "Pasangan Keramik Anti-Slip 40x40", satuan: "m2", driver: "luasLantaiAntiSlip", bahan: [["MAT-LNT-003", 1, 1.05], ["MAT-SMN-007", 5, 1.05], ["MAT-SMN-006", 0.35, 1.05], ["TNG-003", 0.16, 1], ["TNG-001", 0.08, 1], ["TNG-006", 0.008, 1]] },
    { kode: "A.2.5.1.5", tahap: 5, nama: "Plint Keramik", satuan: "m'", driver: "kelilingRuangan", bahan: [["MAT-LNT-007", 1, 1.05], ["MAT-SMN-006", 0.1, 1.05], ["TNG-003", 0.05, 1], ["TNG-001", 0.03, 1]] },

    // Tahap 6 — Plafon
    { kode: "A.2.6.1.1", tahap: 6, nama: "Rangka Plafon Hollow", satuan: "m2", driver: "luasPlafon", bahan: [["MAT-PLF-002", 1.2, 1.05], ["MAT-PLF-005", 0.02, 1.05], ["TNG-002", 0.06, 1], ["TNG-001", 0.03, 1], ["TNG-006", 0.003, 1]] },
    { kode: "A.2.6.1.2", tahap: 6, nama: "Plafon Gypsum 9 mm", satuan: "m2", driver: "luasPlafonGypsum", bahan: [["MAT-PLF-001", 0.36, 1.05], ["MAT-SMN-005", 0.5, 1.05], ["TNG-002", 0.1, 1], ["TNG-001", 0.05, 1], ["TNG-006", 0.005, 1]] },
    { kode: "A.2.6.1.3", tahap: 6, nama: "Plafon PVC Anti-Lembap", satuan: "m2", driver: "luasPlafonPvc", bahan: [["MAT-PLF-003", 0.9, 1.05], ["MAT-PLF-005", 0.02, 1.05], ["TNG-002", 0.08, 1], ["TNG-001", 0.04, 1], ["TNG-006", 0.004, 1]] },
    { kode: "A.2.6.1.4", tahap: 6, nama: "Lis Plafon", satuan: "m'", driver: "kelilingPlafon", bahan: [["MAT-PLF-004", 1, 1.05], ["TNG-002", 0.04, 1], ["TNG-001", 0.02, 1]] },

    // Tahap 7 — Pintu & Jendela
    { kode: "A.2.7.1.1", tahap: 7, nama: "Pasang Pintu Kayu Solid Oven", satuan: "unit", driver: "jmlPintuKayu", bahan: [["MAT-PJN-001", 1, 1], ["MAT-PJN-007", 1, 1], ["TNG-002", 0.35, 1], ["TNG-001", 0.15, 1], ["TNG-006", 0.035, 1]] },
    { kode: "A.2.7.1.2", tahap: 7, nama: "Pasang Pintu Engineering HPL", satuan: "unit", driver: "jmlPintuHpl", bahan: [["MAT-PJN-002", 1, 1], ["MAT-PJN-007", 1, 1], ["TNG-002", 0.3, 1], ["TNG-001", 0.12, 1], ["TNG-006", 0.03, 1]] },
    { kode: "A.2.7.1.3", tahap: 7, nama: "Pasang Pintu Aluminium Sliding", satuan: "unit", driver: "jmlPintuAluminium", bahan: [["MAT-PJN-003", 1, 1], ["MAT-PJN-007", 1, 1], ["TNG-002", 0.4, 1], ["TNG-001", 0.2, 1], ["TNG-006", 0.04, 1]] },
    { kode: "A.2.7.1.4", tahap: 7, nama: "Pasang Pintu PVC/UPVC", satuan: "unit", driver: "jmlPintuPvc", bahan: [["MAT-PJN-004", 1, 1], ["MAT-PJN-007", 1, 1], ["TNG-002", 0.25, 1], ["TNG-001", 0.1, 1], ["TNG-006", 0.025, 1]] },
    { kode: "A.2.7.1.5", tahap: 7, nama: "Pasang Jendela Aluminium", satuan: "unit", driver: "jmlJendela", bahan: [["MAT-PJN-006", 1, 1], ["MAT-PJN-008", 1.44, 1], ["TNG-002", 0.3, 1], ["TNG-001", 0.15, 1], ["TNG-006", 0.03, 1]] },

    // Tahap 8 — Cat & Finishing
    { kode: "A.2.8.1.1", tahap: 8, nama: "Cat Sealer Dinding", satuan: "m2", driver: "luasCatSealer", bahan: [["MAT-CAT-001", 0.1, 1.05], ["TNG-005", 0.03, 1], ["TNG-001", 0.02, 1]] },
    { kode: "A.2.8.1.2", tahap: 8, nama: "Cat Dasar Interior", satuan: "m2", driver: "luasCatDasar", bahan: [["MAT-CAT-002", 0.1, 1.05], ["TNG-005", 0.03, 1], ["TNG-001", 0.02, 1]] },
    { kode: "A.2.8.1.3", tahap: 8, nama: "Cat Akhir Interior", satuan: "m2", driver: "luasCatInterior", bahan: [["MAT-CAT-004", 0.1, 1.05], ["TNG-005", 0.03, 1], ["TNG-001", 0.02, 1]] },
    { kode: "A.2.8.1.4", tahap: 8, nama: "Cat Akhir Eksterior", satuan: "m2", driver: "luasCatEksterior", bahan: [["MAT-CAT-006", 0.1, 1.05], ["TNG-005", 0.03, 1], ["TNG-001", 0.02, 1]] },
    { kode: "A.2.8.1.5", tahap: 8, nama: "Cat Kayu & Besi", satuan: "m2", driver: "luasCatKayu", bahan: [["MAT-CAT-009", 0.12, 1.05], ["TNG-005", 0.04, 1], ["TNG-001", 0.02, 1]] },
    { kode: "A.2.8.1.6", tahap: 8, nama: "Pembersihan Akhir", satuan: "m2", driver: "luasBangunan", bahan: [["TNG-001", 0.05, 1], ["TNG-007", 0.005, 1]] }
  ];

  function flattenAhsp() {
    const rows = [];
    AHSP_DEF.forEach(function (d) {
      d.bahan.forEach(function (b) {
        const item = HARGA_INDEX[b[0]];
        const koef = A.parseIndoNumber(b[1], 0);
        const waste = A.parseIndoNumber(b[2], 1);
        const harga = item ? item.harga_per_satuan_pakai : 0;
        rows.push({
          kode_ahsp: d.kode,
          tahap: d.tahap,
          nama_pekerjaan_awam: d.nama,
          satuan_pekerjaan: d.satuan,
          kode_item_bahan: b[0],
          koefisien: koef,
          faktor_waste: waste,
          nama_bahan: item ? item.nama_bahan : b[0],
          merk_default: item ? item.merk_default : "",
          harga_per_satuan_pakai: harga,
          biaya_per_satuan_pekerjaan: A.roundTo(koef * harga * waste, 2),
          catatan: "Driver: " + d.driver
        });
      });
    });
    return rows;
  }
  const DB_AHSP = flattenAhsp();

  /* ------------------------------------------------------------
   * Master_Provinsi — 38 provinsi (acuan Jawa Timur IKK 99.28)
   * tuple: [id, provinsi, pulau, ikk]
   * ------------------------------------------------------------ */
  const P_TUPLE = [
    [11, "Aceh", "Sumatera", 105.32],
    [12, "Sumatera Utara", "Sumatera", 101.50],
    [13, "Sumatera Barat", "Sumatera", 107.87],
    [14, "Riau", "Sumatera", 103.22],
    [15, "Jambi", "Sumatera", 106.79],
    [16, "Sumatera Selatan", "Sumatera", 104.34],
    [17, "Bengkulu", "Sumatera", 103.50],
    [18, "Lampung", "Sumatera", 101.08],
    [19, "Kep. Bangka Belitung", "Sumatera", 108.34],
    [21, "Kepulauan Riau", "Sumatera", 102.20],
    [31, "DKI Jakarta", "Jawa", 107.88],
    [32, "Jawa Barat", "Jawa", 102.52],
    [33, "Jawa Tengah", "Jawa", 96.34],
    [34, "DI Yogyakarta", "Jawa", 100.15],
    [35, "Jawa Timur", "Jawa", 99.28],
    [36, "Banten", "Jawa", 103.87],
    [51, "Bali", "Bali & Nusa", 106.11],
    [52, "Nusa Tenggara Barat", "Bali & Nusa", 101.89],
    [53, "Nusa Tenggara Timur", "Bali & Nusa", 94.80],
    [61, "Kalimantan Barat", "Kalimantan", 110.55],
    [62, "Kalimantan Tengah", "Kalimantan", 112.29],
    [63, "Kalimantan Selatan", "Kalimantan", 108.78],
    [64, "Kalimantan Timur", "Kalimantan", 105.11],
    [65, "Kalimantan Utara", "Kalimantan", 109.87],
    [71, "Sulawesi Utara", "Sulawesi", 106.43],
    [72, "Sulawesi Tengah", "Sulawesi", 110.02],
    [73, "Sulawesi Selatan", "Sulawesi", 104.87],
    [74, "Sulawesi Tenggara", "Sulawesi", 103.26],
    [75, "Gorontalo", "Sulawesi", 102.61],
    [76, "Sulawesi Barat", "Sulawesi", 104.52],
    [81, "Maluku", "Maluku & Papua", 109.67],
    [82, "Maluku Utara", "Maluku & Papua", 111.24],
    [91, "Papua Barat", "Maluku & Papua", 116.19],
    [92, "Papua Barat Daya", "Maluku & Papua", 114.80],
    [93, "Papua Selatan", "Maluku & Papua", 113.10],
    [94, "Papua", "Maluku & Papua", 113.42],
    [95, "Papua Pegunungan", "Maluku & Papua", 112.90],
    [96, "Papua Tengah", "Maluku & Papua", 115.40]
  ];

  const IKK_JATIM = 99.28;
  function buildProvinsi(t) {
    const ikk = A.parseIndoNumber(t[3], IKK_JATIM);
    const faktor = ikk / IKK_JATIM;
    return {
      id_provinsi: String(t[0]),
      provinsi: t[1],
      pulau: t[2],
      ikk_bps_2026: ikk,
      faktor_vs_jatim: A.roundTo(faktor, 4),
      koreksi_pabrikan: 1.0,
      koreksi_alam: 1.0,
      koreksi_upah: 1.0,
      est_semen_40kg_rp: Math.round(62000 * faktor),
      est_pasir_beton_rp: Math.round(265000 * faktor),
      tahun_ref: 2026,
      sumber_data: "BPS IKK 2026 (proyeksi)"
    };
  }
  const MASTER_PROVINSI = P_TUPLE.map(buildProvinsi);
  const PROVINSI_INDEX = {};
  MASTER_PROVINSI.forEach(function (p) { PROVINSI_INDEX[p.id_provinsi] = p; });

  /* ------------------------------------------------------------
   * App_Settings — 42 parameter
   * tuple: [kunci, kategori, nilai, tipe_data, deskripsi]
   * ------------------------------------------------------------ */
  const S_TUPLE = [
    // Identitas & White-Label (11)
    ["app_name", "Identitas", "Kalkulator RAB & Kontrol Proyek", "text", "Nama aplikasi"],
    ["app_subtitle", "Identitas", "Web App Internal Konstruksi", "text", "Subjudul aplikasi"],
    ["org_name", "Identitas", "PT Konstruksi Nusantara", "text", "Nama organisasi"],
    ["org_address", "Identitas", "Surabaya, Jawa Timur", "text", "Alamat organisasi"],
    ["org_contact", "Identitas", "kontak@example.com", "text", "Kontak organisasi"],
    ["logo_url_light", "Identitas", "", "text", "Logo (URL/data-URI < 30 KB)"],
    ["logo_url_dark", "Identitas", "", "text", "Logo mode gelap"],
    ["favicon_url", "Identitas", "", "text", "Favicon URL"],
    ["signer_prepared_by", "Identitas", "", "text", "Penandatangan: Dibuat oleh"],
    ["signer_checked_by", "Identitas", "", "text", "Penandatangan: Diperiksa oleh"],
    ["signer_approved_by", "Identitas", "", "text", "Penandatangan: Disetujui oleh"],
    // Tema & Tipografi (11)
    ["color_primary", "Tema", "#0B1F4D", "text", "Warna primer"],
    ["color_accent", "Tema", "#D4AF37", "text", "Warna aksen"],
    ["color_danger", "Tema", "#800000", "text", "Warna bahaya"],
    ["color_surface_bg", "Tema", "#F7F6F2", "text", "Latar permukaan"],
    ["color_card_bg", "Tema", "#fcfbf8", "text", "Latar kartu"],
    ["color_border", "Tema", "#D6D3CB", "text", "Warna border"],
    ["font_ui", "Tema", "IBM Plex Sans", "text", "Font UI"],
    ["font_mono", "Tema", "IBM Plex Mono", "text", "Font monospace"],
    ["theme_mode", "Tema", "light", "text", "Mode tema (light/dark)"],
    ["table_density", "Tema", "comfortable", "text", "Kepadatan tabel"],
    ["border_radius_px", "Tema", "5", "number", "Radius sudut (px)"],
    // Tampilan Kerja & Ekspor (5)
    ["default_view_mode", "Tampilan", "rab", "text", "Mode tampilan default"],
    ["show_blueprint_grid", "Tampilan", "true", "boolean", "Tampilkan grid blueprint"],
    ["default_paper_size", "Tampilan", "A4", "text", "Ukuran kertas default"],
    ["draft_watermark_text", "Tampilan", "DRAFT", "text", "Teks watermark draft"],
    ["export_file_prefix", "Tampilan", "RAB", "text", "Awalan nama file ekspor"],
    // Standar Hitung & Wilayah (10)
    ["region_mode", "Standar", "indeks", "text", "Mode wilayah (indeks/manual)"],
    ["default_province", "Standar", "35", "text", "Provinsi default"],
    ["ppn_enabled", "Standar", "true", "boolean", "Aktifkan PPN"],
    ["ppn_rate_percent", "Standar", "11", "number", "Tarif PPN (%)"],
    ["overhead_percent", "Standar", "0", "number", "Overhead/Jasa (%)"],
    ["rounding_rp", "Standar", "0", "number", "Pembulatan grand total (0 = tanpa pembulatan)"],
    ["contingency_percent", "Standar", "5", "number", "Biaya tak terduga (%)"],
    ["rap_factor_percent", "Standar", "90", "number", "Faktor RAP (%)"],
    ["warn_threshold_percent", "Standar", "80", "number", "Ambang waspada (%)"],
    ["overbudget_threshold_percent", "Standar", "100", "number", "Ambang overbudget (%)"],
    ["bom_over_threshold_percent", "Standar", "105", "number", "Ambang volume BoM (%)"],
    // Penyimpanan & Keamanan (5)
    ["drive_folder_name", "Keamanan", "RAB_Internal_Snapshots", "text", "Nama folder Drive"],
    ["photo_max_px", "Keamanan", "1280", "number", "Maks piksel foto"],
    ["photo_jpeg_quality", "Keamanan", "0.72", "number", "Kualitas JPEG"],
    ["sync_schedule", "Keamanan", "daily", "text", "Jadwal sinkronisasi"],
    ["settings_pin_hash", "Keamanan", "", "text", "Hash PIN pengaturan (SHA-256)"]
  ];

  function buildSetting(t) {
    return {
      kunci_setting: t[0],
      kategori: t[1],
      nilai: String(t[2]),
      tipe_data: t[3],
      deskripsi: t[4],
      updated_at: ""
    };
  }
  const APP_SETTINGS = S_TUPLE.map(buildSetting);
  const SETTINGS_INDEX = {};
  APP_SETTINGS.forEach(function (s) { SETTINGS_INDEX[s.kunci_setting] = s.nilai; });

  /* ------------------------------------------------------------
   * Katalog_Varian — opsi dropdown
   * ------------------------------------------------------------ */
  const KATALOG_VARIAN = [
    ["V-PNT-1", "pintu", "Kayu Solid Oven", "Pintu kayu solid oven", 1850000],
    ["V-PNT-2", "pintu", "Engineering HPL", "Pintu engineering HPL", 1250000],
    ["V-PNT-3", "pintu", "Aluminium Kaca Sliding", "Pintu aluminium kaca sliding", 2350000],
    ["V-PNT-4", "pintu", "PVC/UPVC Ekonomis", "Pintu PVC kamar mandi", 480000],
    ["V-LNT-1", "lantai", "Granit 60x60", "Granit polished 60x60", 114583],
    ["V-LNT-2", "lantai", "Keramik 50x50", "Keramik 50x50", 65333],
    ["V-LNT-3", "lantai", "Keramik Anti-Slip 40x40", "Keramik kasar 40x40", 65625],
    ["V-LNT-4", "lantai", "Granit 80x80", "Granit polished 80x80", 148438],
    ["V-LNT-5", "lantai", "Keramik 40x40", "Keramik polos 40x40", 51250],
    ["V-PLF-1", "plafon", "Gypsum Flat", "Plafon gypsum rata", 0],
    ["V-PLF-2", "plafon", "Gypsum Drop", "Plafon gypsum drop ceiling", 15000],
    ["V-PLF-3", "plafon", "PVC Anti-Lembap", "Plafon PVC anti-lembap", 0],
    ["V-PLF-4", "plafon", "PVC Panel", "Panel PVC plafon", 0],
    ["V-CAT-1", "cat_interior", "Ekonomis", "Cat interior ekonomis", 0],
    ["V-CAT-2", "cat_interior", "Standar", "Cat interior standar", 0],
    ["V-CAT-3", "cat_interior", "Premium", "Cat interior premium", 0],
    ["V-CAT-4", "cat_eksterior", "Ekonomis", "Cat eksterior ekonomis", 0],
    ["V-CAT-5", "cat_eksterior", "Standar", "Cat eksterior standar", 0],
    ["V-CAT-6", "cat_eksterior", "Premium", "Cat eksterior premium", 0],
    ["V-WRN-1", "warna", "Putih Hangat", "Putih hangat", 0],
    ["V-WRN-2", "warna", "Krem", "Krem", 0],
    ["V-WRN-3", "warna", "Hijau Sage", "Hijau sage", 0],
    ["V-WRN-4", "warna", "Abu Muda", "Abu muda", 0],
    ["V-WRN-5", "warna", "Biru Muda", "Biru muda", 0],
    ["V-WRN-6", "warna", "Putih", "Putih", 0],
    ["V-WRN-7", "warna", "Abu Tua", "Abu tua", 0],
    ["V-WRN-8", "warna", "Coklat Muda", "Coklat muda", 0],
    ["V-ATP-1", "atap", "Limasan", "Atap limasan", 0],
    ["V-ATP-2", "atap", "Pelana", "Atap pelana", 0],
    ["V-ATP-3", "atap", "Datar", "Atap datar / dak", 0]
  ].map(function (t) {
    return {
      kode_varian: t[0],
      kategori_varian: t[1],
      nama_varian: t[2],
      deskripsi: t[3],
      harga_tambahan: A.parseIndoNumber(t[4], 0),
      is_aktif: true
    };
  });

  /* ------------------------------------------------------------
   * Katalog_Ornamen — referensi ornamen (Tahap 9)
   * ------------------------------------------------------------ */
  const KATALOG_ORNAMEN = [
    ["ORN-001", "Lisplang GRC", "Eksterior", "m'", 95000, "Lisplang tepi atap"],
    ["ORN-002", "Roster Beton", "Eksterior", "pcs", 45000, "Ventilasi dekoratif"],
    ["ORN-003", "Batu Alam Dinding", "Eksterior", "m2", 180000, "Aksen fasad"],
    ["ORN-004", "Pergola Kayu", "Eksterior", "m2", 550000, "Peneduh teras"],
    ["ORN-005", "Wallpaper Dinding", "Interior", "m2", 85000, "Aksen dinding dalam"],
    ["ORN-006", "Plafon Drop Akrilik", "Interior", "m2", 265000, "Drop ceiling dekoratif"],
    ["ORN-007", "Backdrop TV Gypsum", "Interior", "unit", 1850000, "Backdrop ruang TV"],
    ["ORN-008", "Kitchen Set Minimalis", "Interior", "m'", 1250000, "Kabinet dapur"],
    ["ORN-009", "Railing Tangga Besi", "Interior", "m'", 850000, "Railing tangga"],
    ["ORN-010", "Kaca Tempered", "Interior", "m2", 550000, "Partisi kaca"],
    ["ORN-011", "Taman Minimalis", "Eksterior", "m2", 320000, "Lanskap taman"],
    ["ORN-012", "Dak Beton + Waterproofing", "Struktur", "m2", 480000, "Dak tambahan"]
  ].map(function (t) {
    return {
      id_ornamen_ref: t[0],
      nama_item: t[1],
      zona: t[2],
      satuan: t[3],
      harga_satuan: A.parseIndoNumber(t[4], 0),
      catatan: t[5]
    };
  });

  /* ------------------------------------------------------------
   * Proyek default — rumah 2 lantai 7.5 x 6.0 m
   * ------------------------------------------------------------ */
  const DEFAULT_ID_PROYEK = "PRJ-DEMO-001";

  function _room(id, lantai, nama, tipe, panjang, lebar, jenis, pintu, jmlPintu, jmlJendela, lantaiVar, plafon, kelasCat, warna) {
    return {
      id_ruangan: id,
      id_proyek: DEFAULT_ID_PROYEK,
      lantai: lantai,
      nama_ruang: nama,
      tipe_ruang: tipe,
      panjang: panjang,
      lebar: lebar,
      jenis_area: jenis,
      varian_pintu: pintu,
      jml_pintu: jmlPintu,
      jml_jendela: jmlJendela,
      varian_lantai: lantaiVar,
      varian_plafon: plafon,
      kelas_cat_interior: kelasCat,
      warna_cat_interior: warna
    };
  }

  const RUANGAN_DEFAULT = [
    _room("R-001", 1, "Ruang Tamu & Keluarga", "kering", 4, 4.5, "kering", "Kayu Solid Oven", 1, 2, "Granit 60x60", "Gypsum Drop", "Standar", "Putih Hangat"),
    _room("R-002", 1, "Kamar Tidur 1", "kering", 3, 3, "kering", "Engineering HPL", 1, 1, "Granit 60x60", "Gypsum Flat", "Standar", "Krem"),
    _room("R-003", 1, "Dapur & Makan", "kering", 3.5, 3, "kering", "Aluminium Kaca Sliding", 1, 1, "Keramik 50x50", "Gypsum Flat", "Standar", "Putih Hangat"),
    _room("R-004", 1, "Kamar Mandi 1", "basah", 2, 1.5, "basah", "PVC/UPVC Ekonomis", 1, 0, "Keramik Anti-Slip 40x40", "PVC Anti-Lembap", "Ekonomis", "Abu Muda"),
    _room("R-005", 2, "Kamar Tidur Utama", "kering", 4, 3.5, "kering", "Engineering HPL", 1, 2, "Granit 60x60", "Gypsum Drop", "Premium", "Putih Hangat"),
    _room("R-006", 2, "Kamar Tidur 2", "kering", 3, 3, "kering", "Engineering HPL", 1, 1, "Granit 60x60", "Gypsum Flat", "Standar", "Hijau Sage"),
    _room("R-007", 2, "Kamar Mandi 2", "basah", 2, 1.5, "basah", "PVC/UPVC Ekonomis", 1, 0, "Keramik Anti-Slip 40x40", "PVC Anti-Lembap", "Ekonomis", "Abu Muda")
  ];

  function _ornamen(id, ref, nama, zona, satuan, vol, harga, aktif) {
    return {
      id_item: id,
      id_proyek: DEFAULT_ID_PROYEK,
      id_ornamen_ref: ref,
      nama_item: nama,
      zona: zona,
      satuan: satuan,
      volume: vol,
      harga_satuan: harga,
      is_aktif: aktif,
      is_custom_vendor: false
    };
  }

  const ORNAMEN_DEFAULT = [
    _ornamen("O-001", "ORN-009", "Railing Tangga Besi", "Interior", "m'", 3, 850000, true),
    _ornamen("O-002", "ORN-001", "Lisplang GRC", "Eksterior", "m'", 12, 95000, true)
  ];

  function _util(id, nama, harga) {
    return { id_item: id, id_proyek: DEFAULT_ID_PROYEK, nama_item: nama, harga_satuan: harga, is_aktif: true };
  }
  const UTILITAS_DEFAULT = [
    _util("U-001", "Listrik PLN & Panel", 8500000),
    _util("U-002", "Sumur Bor / Tandon & Pompa", 12500000),
    _util("U-003", "Septic Tank & Resapan", 6500000),
    _util("U-004", "Kanopi Carport Minimalis", 450000),
    _util("U-005", "Pagar Depan Minimalis", 550000)
  ];

  function buildDefaultProject() {
    return {
      daftar: {
        id_proyek: DEFAULT_ID_PROYEK,
        nama_proyek: "Rumah 2 Lantai 7.5 x 6.0 m",
        id_provinsi: "35",
        provinsi: "Jawa Timur",
        status_proyek: "Draft",
        snapshot_aktif_id: "",
        updated_at: ""
      },
      grid: {
        id_proyek: DEFAULT_ID_PROYEK,
        panjang_P: 7.5,
        lebar_L: 6.0,
        jarak_bp: 1.0,
        grid_X: 2,
        grid_Y: 3,
        jumlah_lantai: 2,
        tinggi_dinding: 3.5,
        kedalaman_galian: 1.0,
        material_dinding: "hebel",
        model_atap: "Limasan",
        warna_eksterior: "Putih",
        kelas_cat_eksterior: "Standar",
        lapis_cat: 2,
        sealer_aktif: true,
        updated_at: ""
      },
      ruangan: RUANGAN_DEFAULT.map(function (r) { return Object.assign({}, r); }),
      ornamen: ORNAMEN_DEFAULT.map(function (o) { return Object.assign({}, o); }),
      utilitas: UTILITAS_DEFAULT.map(function (u) { return Object.assign({}, u); }),
      modeBanding: "Lengkap dengan Ornamen"
    };
  }

  /* ------------------------------------------------------------
   * Seed simulasi progres lapangan (minggu 1-4) — bertanda jelas.
   * Dipakai hanya saat pengguna menekan "Muat Simulasi".
   * ------------------------------------------------------------ */
  function buildFieldSeed(summary, idProyek) {
    const idp = idProyek || DEFAULT_ID_PROYEK;
    const tahapCost = {};
    for (let t = 1; t <= 8; t++) tahapCost[t] = A.parseIndoNumber(summary.bom.tahapCost[t], 0);
    tahapCost[9] = A.parseIndoNumber(summary.subtotalOrnamen, 0);
    const total = Object.keys(tahapCost).reduce(function (s, t) { return s + tahapCost[t]; }, 0);
    const bobot = {};
    Object.keys(tahapCost).forEach(function (t) { bobot[t] = total > 0 ? A.roundTo((tahapCost[t] / total) * 100, 2) : 0; });

    const now = new Date().toISOString();
    const tglMulai = new Date();
    tglMulai.setDate(tglMulai.getDate() - 28);
    const tglMulaiISO = tglMulai.toISOString();

    function log(minggu, tahap, lama, baru, pelapor, catatan) {
      return {
        client_tx_id: "SEED-PROG-" + tahap + "-" + minggu,
        id_log: "SEED-LOG-" + tahap + "-" + minggu,
        id_proyek: idp,
        id_snapshot: "",
        tanggal: tglMulaiISO,
        minggu_ke: minggu,
        tahap: tahap,
        nama_pekerjaan: (tahap === 9 ? "Ornamen" : "Tahap " + tahap),
        bobot_persen: bobot[tahap] || 0,
        progres_lama: lama,
        progres_baru: baru,
        pelapor: pelapor,
        catatan: catatan + " (SIMULASI)",
        drive_file_id: "",
        drive_url: "",
        status_sync: "lokal",
        created_at: now,
        is_simulasi: true
      };
    }
    const progressLogs = [
      log(1, 1, 0, 40, "Mandor", "Pembersihan & bouwplank selesai"),
      log(2, 1, 40, 100, "Mandor", "Persiapan tuntas"),
      log(2, 2, 0, 25, "Mandor", "Mulai galian pondasi"),
      log(3, 2, 25, 60, "Mandor", "Galian & pasangan batu kali"),
      log(4, 2, 60, 80, "Mandor", "Pondasi hampir selesai")
    ];

    function nota(minggu, tahap, kode, nama, vol, satuan, harga, total, bayar) {
      return {
        client_tx_id: "SEED-NOTA-" + kode + "-" + minggu,
        id_nota: "SEED-NOTA-" + kode + "-" + minggu,
        id_proyek: idp,
        tanggal: tglMulaiISO,
        minggu_ke: minggu,
        tahap: tahap,
        kategori_biaya: "Material",
        kode_item_bom: kode,
        nama_item: nama,
        vendor_toko: "Toko Bangunan Simulasi",
        volume_riil: vol,
        satuan: satuan,
        harga_satuan_riil: harga,
        total_nota: total,
        metode_bayar: "Tunai",
        status_bayar: bayar,
        pelapor: "Logistik",
        catatan: "Nota simulasi minggu " + minggu,
        drive_file_id: "",
        drive_url: "",
        status_aktif: "aktif",
        status_sync: "lokal",
        created_at: now,
        is_simulasi: true
      };
    }
    const notas = [
      nota(1, 1, "MAT-KYU-002", "Papan 2/20 (bouwplank)", 0.5, "m3", 3437500, 1718750, "Lunas"),
      nota(2, 2, "MAT-AGR-005", "Batu Kali", 5, "m3", 230000, 1150000, "Lunas"),
      nota(3, 2, "MAT-SMN-001", "Semen PC 40 kg", 120, "sak", 62000, 7440000, "Lunas"),
      nota(4, 2, "MAT-AGR-001", "Pasir Urug", 4, "m3", 195000, 780000, "DP")
    ];

    return {
      schedule: { id_proyek: idp, tgl_mulai: tglMulaiISO, durasi_minggu: 16 },
      rapSetting: { faktor_global: 90, batas_waspada: 80, tahap: {} },
      progressLogs: progressLogs,
      notas: notas,
      isSimulasi: true
    };
  }

  const SeedData = {
    DB_HARGA: DB_HARGA,
    HARGA_INDEX: HARGA_INDEX,
    KATALOG_MEREK: KATALOG_MEREK,
    DB_AHSP: DB_AHSP,
    AHSP_DEF: AHSP_DEF,
    MASTER_PROVINSI: MASTER_PROVINSI,
    PROVINSI_INDEX: PROVINSI_INDEX,
    IKK_JATIM: IKK_JATIM,
    APP_SETTINGS: APP_SETTINGS,
    SETTINGS_INDEX: SETTINGS_INDEX,
    KATALOG_VARIAN: KATALOG_VARIAN,
    KATALOG_ORNAMEN: KATALOG_ORNAMEN,
    DEFAULT_ID_PROYEK: DEFAULT_ID_PROYEK,
    RUANGAN_DEFAULT: RUANGAN_DEFAULT,
    ORNAMEN_DEFAULT: ORNAMEN_DEFAULT,
    UTILITAS_DEFAULT: UTILITAS_DEFAULT,
    buildDefaultProject: buildDefaultProject,
    buildFieldSeed: buildFieldSeed
  };

  global.SeedData = SeedData;
})(window);
