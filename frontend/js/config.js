/* ============================================================
 * config.js — Konfigurasi default, guardrail, endpoint GAS.
 * Tidak ada rahasia (ID/API key) di file ini — sesuai RULES.md.
 * ============================================================ */
(function (global) {
  "use strict";

  /**
   * URL Web App Google Apps Script (opsional).
   * Kosongkan untuk mode lokal (fallback localStorage).
   * Jika diisi, storage.js memakai fetch POST text/plain;charset=utf-8.
   */
  const GAS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbzsKwyFgAfdV3N2Bu9YuZIR0AN57AZmSXYeWCQzEZFMcTaoshZWgbgxB0VrQsVInuSMCw/exec";

  /** Token API opsional untuk validasi doPost (kosong = tanpa validasi). */
  const GAS_API_TOKEN = "";

  /** Nama sheet & cache. */
  const APP_NAME = "Kalkulator RAB & Kontrol Proyek";
  const CACHE_VERSION = "erabe-v1";
  const LS_PREFIX = "erabe:";

  /** Palet warna non-template (sesuai RULES.md). */
  const THEME = {
    bg: "#F7F6F2",
    border: "#D6D3CB",
    primary: "#0B1F4D",
    primarySoft: "#16295c",
    accent: "#D4AF37",
    accentSoft: "#e6cd72",
    danger: "#800000",
    success: "#1e6b3a",
    text: "#1c1c1c",
    muted: "#6b6a63",
    white: "#ffffff",
    surface: "#fcfbf8"
  };

  /** Ukuran bukaan standar (m2) per varian pintu & jendela. */
  const BUKAAN = {
    pintu: {
      "Kayu Solid Oven": { w: 0.90, h: 2.10 },
      "Engineering HPL": { w: 0.90, h: 2.10 },
      "Aluminium Kaca Sliding": { w: 1.60, h: 2.10 },
      "PVC/UPVC Ekonomis": { w: 0.70, h: 2.00 }
    },
    jendela: { w: 1.20, h: 1.20 }
  };

  /** Konfigurasi overhead / PPN (dapat ditimpa App_Settings). */
  const DEFAULTS = {
    ppnAktif: true,
    ppnPersen: 11,
    overheadPersen: 0,
    wasteKeramik: 0.05,
    coltM3: 4,
    dumpTruckM3: 7,
    panjangBatangBesi: 12
  };

  /** Daftar guardrail (peringatan input) beserta fungsi pemeriksa. */
  const GUARDRAILS = [
    {
      id: "panjang-min",
      label: "Panjang (P) terlalu kecil (< 3 m)",
      check: function (p) { return parseIndoNumber(p.panjang_P, 0) < 3; }
    },
    {
      id: "lebar-min",
      label: "Lebar (L) terlalu kecil (< 3 m)",
      check: function (p) { return parseIndoNumber(p.lebar_L, 0) < 3; }
    },
    {
      id: "bouwplank-min",
      label: "Jarak bouwplank < 0.5 m",
      check: function (p) { return parseIndoNumber(p.jarak_bp, 0) < 0.5; }
    },
    {
      id: "galian-min",
      label: "Kedalaman galian < 0.6 m",
      check: function (p) { return parseIndoNumber(p.kedalaman_galian, 0) < 0.6; }
    },
    {
      id: "dinding-max",
      label: "Tinggi dinding > 6 m (tidak wajar)",
      check: function (p) { return parseIndoNumber(p.tinggi_dinding, 0) > 6; }
    }
    // Guardrail luas bukaan & luas ruangan dicek dinamis di calc-engine
    // karena bergantung hasil hitung (bukan nilai input mentah).
  ];

  /** Daftar utilitas tetap (non-struktur luar) — anti hitung ganda. */
  const UTILITAS_TETAP = [
    "Listrik PLN & Panel",
    "Sumur Bor / Tandon & Pompa",
    "Septic Tank & Resapan",
    "Kanopi Carport Minimalis",
    "Pagar Depan Minimalis"
  ];

  /**
   * CDN (kunci versi stabil) + fallback lokal untuk lazy-load library eksternal.
   * Three.js r128 (UMD) kompatibel dengan OrbitControls examples/js.
   */
  const CDN = {
    three: "https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js",
    orbitControls: "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js",
    exceljs: "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js",
    chartjs: "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js",
    xlsx: "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js",
    jspdf: "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"
  };
  const VENDOR = {
    three: "./vendor/three.min.js",
    orbitControls: "./vendor/OrbitControls.js",
    exceljs: "./vendor/exceljs.min.js",
    chartjs: "./vendor/chart.umd.min.js",
    xlsx: "./vendor/xlsx.full.min.js",
    jspdf: "./vendor/jspdf.umd.min.js"
  };

  /** Konfigurasi progres lapangan, RAP & upload foto. */
  const FIELD = {
    defaultDurasiMinggu: 16,
    defaultRapFaktor: 90,
    defaultBatasWaspada: 80,
    volumeOverLimitPct: 105,
    // Upload foto
    maxImageBytes: 2 * 1024 * 1024, // <= 2 MB decode
    imageMaxPx: 1280,
    imageJpegQuality: 0.72,
    allowedImageMime: ["image/jpeg", "image/png", "image/webp"]
  };

  const AppConfig = {
    GAS_WEBAPP_URL: GAS_WEBAPP_URL,
    GAS_API_TOKEN: GAS_API_TOKEN,
    APP_NAME: APP_NAME,
    CACHE_VERSION: CACHE_VERSION,
    LS_PREFIX: LS_PREFIX,
    THEME: THEME,
    BUKAAN: BUKAAN,
    DEFAULTS: DEFAULTS,
    GUARDRAILS: GUARDRAILS,
    UTILITAS_TETAP: UTILITAS_TETAP,
    CDN: CDN,
    VENDOR: VENDOR,
    FIELD: FIELD
  };

  global.AppConfig = AppConfig;
})(window);
