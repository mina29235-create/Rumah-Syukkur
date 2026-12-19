/* ============================================================
 * region-pricing.js — Resolver harga 3 lapis per provinsi.
 * Prioritas (proyek Draft):
 *  1. Override_Harga_Provinsi (id_provinsi, kode_item) -> "Lokal Valid".
 *  2. DB_Harga × faktor_vs_jatim × koreksi kategori -> "Estimasi Indeks Provinsi".
 *  3. Fallback harga dasar Jawa Timur.
 * Proyek Freeze TIDAK memanggil regionPricing untuk mengubah angka
 * (selalu baca snapshot terkunci).
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const S = global.SeedData;

  const LABEL_LOKAL = "Lokal Valid";
  const LABEL_ESTIMASI = "Estimasi Indeks Provinsi";
  const LABEL_FREEZE = "Snapshot Terkunci";
  const LABEL_BASE = "Base Jatim";

  function koreksiKey(kategori) {
    const k = String(kategori || "").toLowerCase();
    if (k.indexOf("agregat") !== -1 || k.indexOf("pasir") !== -1) return "koreksi_alam";
    if (k.indexOf("dinding") !== -1) return "koreksi_alam";
    if (k.indexOf("tenaga") !== -1) return "koreksi_upah";
    return "koreksi_pabrikan";
  }

  function roundPrice(v) {
    const n = A.parseIndoNumber(v, 0);
    if (n < 1000) return Math.round(n / 10) * 10;
    return Math.round(n / 100) * 100;
  }

  function buildResolver(master, idProvinsi, statusProyek) {
    const dbHarga = (master && master.DB_Harga && master.DB_Harga.length) ? master.DB_Harga : S.DB_HARGA;
    const provinsi = (master && master.Master_Provinsi && master.Master_Provinsi.length) ? master.Master_Provinsi : S.MASTER_PROVINSI;
    const overrides = (master && master.Override_Harga_Provinsi) || [];
    const hargaIndex = {};
    dbHarga.forEach(function (h) { hargaIndex[String(h.kode_item)] = h; });
    const provIndex = {};
    provinsi.forEach(function (p) { provIndex[String(p.id_provinsi)] = p; });
    const prov = provIndex[String(idProvinsi)] || null;
    const overrideIndex = {};
    overrides.forEach(function (o) {
      if (String(o.id_provinsi) === String(idProvinsi)) overrideIndex[String(o.kode_item)] = o;
    });
    const frozen = String(statusProyek) === "Freeze";

    function resolve(kodeItem) {
      const item = hargaIndex[String(kodeItem)];
      if (!item) return { harga_satuan: 0, harga_per_satuan_pakai: 0, label: "" };
      const kap = A.parseIndoNumber(item.kapasitas_konversi, 1) || 1;

      if (frozen) {
        return {
          harga_satuan: A.parseIndoNumber(item.harga_satuan, 0),
          harga_per_satuan_pakai: A.parseIndoNumber(item.harga_per_satuan_pakai, 0),
          label: LABEL_FREEZE
        };
      }

      const ov = overrideIndex[String(kodeItem)];
      if (ov && A.parseIndoNumber(ov.harga_lokal_rp, 0) > 0) {
        const hs = A.parseIndoNumber(ov.harga_lokal_rp, 0);
        return { harga_satuan: hs, harga_per_satuan_pakai: hs / kap, label: LABEL_LOKAL, override: ov };
      }

      if (prov) {
        const faktor = A.parseIndoNumber(prov.faktor_vs_jatim, 1);
        const kk = koreksiKey(item.kategori);
        const koreksi = A.parseIndoNumber(prov[kk], 1);
        const hs = roundPrice(A.parseIndoNumber(item.harga_satuan, 0) * faktor * koreksi);
        return { harga_satuan: hs, harga_per_satuan_pakai: hs / kap, label: LABEL_ESTIMASI, provinsi: prov };
      }

      return {
        harga_satuan: A.parseIndoNumber(item.harga_satuan, 0),
        harga_per_satuan_pakai: A.parseIndoNumber(item.harga_per_satuan_pakai, 0),
        label: LABEL_BASE
      };
    }

    return { resolve: resolve, frozen: frozen, provinsi: prov, hargaIndex: hargaIndex };
  }

  const RegionPricing = {
    buildResolver: buildResolver,
    roundPrice: roundPrice,
    koreksiKey: koreksiKey,
    LABEL_LOKAL: LABEL_LOKAL,
    LABEL_ESTIMASI: LABEL_ESTIMASI,
    LABEL_FREEZE: LABEL_FREEZE,
    LABEL_BASE: LABEL_BASE
  };

  global.RegionPricing = RegionPricing;
})(window);
