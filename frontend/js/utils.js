/* ============================================================
 * utils.js — Fungsi utilitas umum (tanpa dependensi DOM)
 * Sesuai RULES.md: parseIndoNumber, formatRp, escapeHtml,
 * generateUUID, debounce, safeDivide + helper pendukung.
 * ============================================================ */
(function (global) {
  "use strict";

  /**
   * Aman membaca angka dari berbagai format Indonesia.
   * Mendukung: number JS, "Rp 68.000", "1.250,50", "1250.50".
   * Menolak NaN / Infinity -> kembalikan fallback.
   */
  function parseIndoNumber(val, fallback) {
    const fb = (fallback === undefined || fallback === null) ? 0 : fallback;
    if (val === null || val === undefined || val === "") return fb;
    if (typeof val === "number") return Number.isFinite(val) ? val : fb;
    if (typeof val !== "string") return fb;

    let s = String(val).trim();
    // Bersihkan simbol mata uang & karakter non-angka (pertahankan , . -)
    s = s.replace(/[Rr][Pp]\.?/g, "").replace(/\s/g, "").replace(/[^\d,.\-]/g, "");
    if (s === "" || s === "-" || s === "." || s === ",") return fb;

    const neg = s.charAt(0) === "-";
    s = s.replace(/-/g, "");

    const commaIdx = s.lastIndexOf(",");
    const dotIdx = s.lastIndexOf(".");

    let integerPart = "";
    let decimalPart = "";

    if (commaIdx === -1 && dotIdx === -1) {
      integerPart = s;
    } else if (commaIdx !== -1 && dotIdx !== -1) {
      // Keduanya ada: separator terakhir adalah desimal.
      if (commaIdx > dotIdx) {
        integerPart = s.slice(0, commaIdx).replace(/\./g, "");
        decimalPart = s.slice(commaIdx + 1);
      } else {
        integerPart = s.slice(0, dotIdx).replace(/,/g, "");
        decimalPart = s.slice(dotIdx + 1);
      }
    } else if (commaIdx !== -1) {
      const after = s.slice(commaIdx + 1);
      const before = s.slice(0, commaIdx);
      // "68,000" -> ribuan; "1,25" -> desimal
      if (after.length === 3 && !/[,.]/.test(before) && !/^\d{1,2}$/.test(after)) {
        integerPart = s.replace(/,/g, "");
      } else if (/^\d{1,2}$/.test(after)) {
        integerPart = before;
        decimalPart = after;
      } else {
        integerPart = s.replace(/,/g, "");
      }
    } else {
      // hanya titik
      const after = s.slice(dotIdx + 1);
      const before = s.slice(0, dotIdx);
      if (after.length === 3 && !/[,.]/.test(before) && !/^\d{1,2}$/.test(after)) {
        integerPart = s.replace(/\./g, "");
      } else if (/^\d{1,2}$/.test(after)) {
        integerPart = before;
        decimalPart = after;
      } else {
        integerPart = s.replace(/\./g, "");
      }
    }

    const n = Number((integerPart || "0") + (decimalPart ? "." + decimalPart : ""));
    const result = neg ? -n : n;
    return Number.isFinite(result) ? result : fb;
  }

  /** Format angka menjadi "Rp 1.234.567" (opsional desimal). */
  function formatRp(val, withDecimals) {
    const n = parseIndoNumber(val, 0);
    const opts = withDecimals
      ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : { maximumFractionDigits: 0 };
    return "Rp " + new Intl.NumberFormat("id-ID", opts).format(n);
  }

  /** Format angka polos bergaya Indonesia (tanpa Rp). */
  function formatNumber(val, digits) {
    const n = parseIndoNumber(val, 0);
    const opts = digits === undefined
      ? { maximumFractionDigits: 2 }
      : { minimumFractionDigits: digits, maximumFractionDigits: digits };
    return new Intl.NumberFormat("id-ID", opts).format(n);
  }

  /** Escape teks bebas untuk render HTML/SVG (anti-XSS). */
  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /** Escape untuk atribut teks (sama seperti HTML, aman untuk SVG). */
  function escapeAttr(str) {
    return escapeHtml(str);
  }

  /** Aman dari formula injection untuk ekspor CSV/Excel. */
  function escapeCellExport(str) {
    if (str === null || str === undefined) return "";
    const s = String(str);
    if (/^[=+\-@]/.test(s)) return "'" + s;
    return s;
  }

  /** UUID v4 (idempotency client_tx_id). */
  function generateUUID() {
    if (global.crypto && typeof global.crypto.randomUUID === "function") {
      return global.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  /** Debounce sederhana. */
  function debounce(fn, delay) {
    let t;
    return function () {
      const args = arguments;
      const ctx = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(ctx, args); }, delay || 300);
    };
  }

  /**
   * Pembagian aman: tolak penyebut <= 0 (anti pembagian nol/negatif).
   * Kembalikan fallback (default 0) bila tak valid.
   */
  function safeDivide(a, b, fallback) {
    const fb = fallback === undefined ? 0 : fallback;
    const num = parseIndoNumber(a, NaN);
    const den = parseIndoNumber(b, NaN);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return fb;
    return num / den;
  }

  /** Pembulatan untuk menghindari galat float. */
  function roundTo(n, digits) {
    const d = digits === undefined ? 3 : digits;
    const f = Math.pow(10, d);
    return Math.round((parseIndoNumber(n, 0) + Number.EPSILON) * f) / f;
  }

  /** Batasi nilai dalam rentang. */
  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, parseIndoNumber(n, min)));
  }

  /** Jumlahkan array angka dengan parse aman. */
  function sum(arr) {
    if (!Array.isArray(arr)) return 0;
    return arr.reduce(function (acc, v) { return acc + parseIndoNumber(v, 0); }, 0);
  }

  /** Bulatkan ke atas (untuk sak/batang/dus). */
  function ceilTo(n) {
    return Math.ceil(parseIndoNumber(n, 0));
  }

  /** Bulatkan ke atas ke kelipatan tertentu (mis. 1000 = pembulatan ribuan). */
  function roundUpTo(n, increment) {
    const inc = parseIndoNumber(increment, 0);
    const v = parseIndoNumber(n, 0);
    if (!(inc > 0)) return v;
    return Math.ceil(v / inc) * inc;
  }

  /** Bulatkan ke kelipatan terdekat. */
  function roundToIncrement(n, increment) {
    const inc = parseIndoNumber(increment, 0);
    const v = parseIndoNumber(n, 0);
    if (!(inc > 0)) return v;
    return Math.round(v / inc) * inc;
  }

  /** Konversi nilai boolean dari berbagai representasi (sheet/form). */
  function toBool(v) {
    if (v === true || v === 1 || v === "1" || v === "true" || v === "TRUE" || v === "True" || v === "Ya" || v === "ya") return true;
    return false;
  }

  /** True kecuali secara eksplisit false (default aktif). */
  function isActive(v) {
    if (v === undefined || v === null || v === "") return true;
    return toBool(v);
  }

  const AppUtils = {
    parseIndoNumber: parseIndoNumber,
    formatRp: formatRp,
    formatNumber: formatNumber,
    escapeHtml: escapeHtml,
    escapeAttr: escapeAttr,
    escapeCellExport: escapeCellExport,
    generateUUID: generateUUID,
    debounce: debounce,
    safeDivide: safeDivide,
    roundTo: roundTo,
    clamp: clamp,
    sum: sum,
    ceilTo: ceilTo,
    roundUpTo: roundUpTo,
    roundToIncrement: roundToIncrement,
    toBool: toBool,
    isActive: isActive
  };

  global.AppUtils = AppUtils;
  // Ekspos helper global sesuai kontrak (dipakai lintas modul).
  global.parseIndoNumber = parseIndoNumber;
  global.formatRp = formatRp;
  global.formatNumber = formatNumber;
  global.escapeHtml = escapeHtml;
  global.generateUUID = generateUUID;
  global.debounce = debounce;
  global.safeDivide = safeDivide;
})(window);
