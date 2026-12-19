/* ============================================================
 * field-tracker.js — Logika murni progres lapangan (tanpa DOM).
 * - Bobot tahap (selalu 100.0%)
 * - Kurva S sigmoid ternormalisasi tepat 100%
 * - EV/AC, serapan, deviasi, kontrol volume BoM, traffic light
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const S = global.SeedData;

  const TAHAP_KEYS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const DEFAULT_DURASI = 16;
  const DEFAULT_RAP_FAKTOR = 90;
  const DEFAULT_BATAS_WASPADA = 80;
  const VOLUME_OVER_LIMIT = 105; // %

  function tahapLabel(t) {
    if (t === 9) return "Tahap 9 — Ornamen";
    return "Tahap " + t;
  }

  /** status_aktif bernilai "aktif"/"VOID" — aktif kecuali VOID. */
  function isNotVoid(v) {
    if (v === undefined || v === null || v === "") return true;
    return String(v).toUpperCase() !== "VOID";
  }

  /* ---------- RAB per tahap (tanpa PPN/overhead/utilitas) ---------- */
  function computeRabTahap(summary, mode) {
    const withOrnamen = mode !== "Tanpa Ornamen";
    const rab = {};
    for (let t = 1; t <= 8; t++) rab[t] = A.parseIndoNumber(summary.bom.tahapCost[t], 0);
    rab[9] = withOrnamen ? A.parseIndoNumber(summary.subtotalOrnamen, 0) : 0;
    return rab;
  }

  /* ---------- Bobot (selalu tepat 100.0%) ---------- */
  function computeBobot(summary, mode) {
    const rab = computeRabTahap(summary, mode);
    const total = TAHAP_KEYS.reduce(function (s, t) { return s + rab[t]; }, 0);
    const bobot = {};
    if (total <= 0) {
      // Tanpa NaN: bobot merata
      const eq = A.roundTo(100 / TAHAP_KEYS.length, 2);
      TAHAP_KEYS.forEach(function (t) { bobot[t] = eq; });
    } else {
      TAHAP_KEYS.forEach(function (t) { bobot[t] = A.roundTo((rab[t] / total) * 100, 2); });
    }
    // Koreksi selisih pembulatan pada tahap terbesar agar total = 100.00
    let sumBobot = TAHAP_KEYS.reduce(function (s, t) { return s + bobot[t]; }, 0);
    const residu = A.roundTo(100 - sumBobot, 2);
    if (Math.abs(residu) > 1e-9) {
      const largest = TAHAP_KEYS.reduce(function (a, b) { return rab[b] > rab[a] ? b : a; }, TAHAP_KEYS[0]);
      bobot[largest] = A.roundTo(bobot[largest] + residu, 2);
    }
    const totalBobot = A.roundTo(TAHAP_KEYS.reduce(function (s, t) { return s + bobot[t]; }, 0), 2);
    return { rab: rab, total: total, bobot: bobot, totalBobot: totalBobot };
  }

  /* ---------- Kurva S sigmoid ternormalisasi tepat 100% ---------- */
  function sCurve(nWeeks) {
    const n = Math.max(1, parseInt(nWeeks, 10) || DEFAULT_DURASI);
    const mu = n / 2;
    const sigma = Math.max(0.5, n / 4);
    const raw = [];
    let sum = 0;
    for (let i = 1; i <= n; i++) {
      const w = Math.exp(-0.5 * Math.pow((i - mu) / sigma, 2));
      raw.push(w);
      sum += w;
    }
    const weights = raw.map(function (w) { return A.roundTo((w / sum) * 100, 4); });
    let wSum = weights.reduce(function (s, w) { return s + w; }, 0);
    const wResidu = A.roundTo(100 - wSum, 4);
    if (Math.abs(wResidu) > 1e-9) weights[n - 1] = A.roundTo(weights[n - 1] + wResidu, 4);
    const cumulative = [];
    let acc = 0;
    weights.forEach(function (w) { acc += w; cumulative.push(A.roundTo(acc, 4)); });
    return { weights: weights, cumulative: cumulative };
  }

  /* ---------- Jadwal per tahap (distribusi minggu) ---------- */
  function computeSchedule(summary, mode, durasi) {
    const nWeeks = Math.max(1, parseInt(durasi, 10) || DEFAULT_DURASI);
    const bb = computeBobot(summary, mode);
    const tahap = {};
    let cursor = 0;
    TAHAP_KEYS.forEach(function (t) {
      const weeks = Math.max(1, Math.round((bb.bobot[t] / 100) * nWeeks));
      const mulai = Math.min(nWeeks, cursor + 1);
      const selesai = Math.min(nWeeks, cursor + weeks);
      tahap[t] = { minggu_mulai: mulai, minggu_selesai: selesai, bobot: bb.bobot[t] };
      cursor = selesai;
    });
    // pastikan tahap terakhir berakhir di minggu terakhir
    tahap[9].minggu_selesai = nWeeks;
    return { nWeeks: nWeeks, tahap: tahap };
  }

  /* ---------- Progres terbaru per tahap ---------- */
  function latestProgress(progressLogs) {
    const sorted = (progressLogs || []).slice().sort(function (a, b) {
      return (A.parseIndoNumber(a.minggu_ke, 0) - A.parseIndoNumber(b.minggu_ke, 0)) || (String(a.created_at || "") < String(b.created_at || "") ? -1 : 1);
    });
    const progres = {};
    TAHAP_KEYS.forEach(function (t) { progres[t] = 0; });
    sorted.forEach(function (l) {
      const t = A.parseIndoNumber(l.tahap, 0);
      if (TAHAP_KEYS.indexOf(t) !== -1) progres[t] = A.parseIndoNumber(l.progres_baru, 0);
    });
    return progres;
  }

  /* ---------- RAP (target per tahap) ---------- */
  function normalizeRapSetting(rapSetting) {
    const rs = rapSetting || {};
    const faktorGlobal = A.parseIndoNumber(rs.faktor_global, DEFAULT_RAP_FAKTOR);
    const batasGlobal = A.parseIndoNumber(rs.batas_waspada, DEFAULT_BATAS_WASPADA);
    const tahap = {};
    TAHAP_KEYS.forEach(function (t) {
      const o = (rs.tahap && rs.tahap[t]) || {};
      tahap[t] = {
        faktor: A.parseIndoNumber(o.faktor_rap_persen, faktorGlobal),
        batas: A.parseIndoNumber(o.batas_waspada_persen, batasGlobal)
      };
    });
    return { faktorGlobal: faktorGlobal, batasGlobal: batasGlobal, tahap: tahap };
  }

  function computeRap(rabTahap, rapSetting) {
    const rs = normalizeRapSetting(rapSetting);
    const rap = {};
    TAHAP_KEYS.forEach(function (t) { rap[t] = rabTahap[t] * (rs.tahap[t].faktor / 100); });
    const totalRap = TAHAP_KEYS.reduce(function (s, t) { return s + rap[t]; }, 0);
    return { rap: rap, totalRap: totalRap, setting: rs };
  }

  /* ---------- Kontrol volume BoM (nota vs rencana) ---------- */
  function computeVolumeControl(notas, bomList) {
    // volume rencana per kode_item dari BoM
    const rencana = {};
    (bomList || []).forEach(function (it) { rencana[it.kode_item] = A.parseIndoNumber(it.qty, 0); });
    const riil = {};
    (notas || []).forEach(function (n) {
      if (!isNotVoid(n.status_aktif)) return; // VOID dilewati
      const k = n.kode_item_bom;
      if (!k) return;
      riil[k] = (riil[k] || 0) + A.parseIndoNumber(n.volume_riil, 0);
    });
    const over = [];
    Object.keys(riil).forEach(function (k) {
      if (rencana[k] !== undefined && rencana[k] > 0) {
        const pct = (riil[k] / rencana[k]) * 100;
        if (pct > VOLUME_OVER_LIMIT) over.push({ kode: k, rencana: rencana[k], riil: riil[k], overPct: A.roundTo(pct, 1) });
      }
    });
    return { rencana: rencana, riil: riil, over: over };
  }

  /* ---------- EVM + traffic light ---------- */
  function computeEVM(summary, mode, rapSetting, progressLogs, notas, opts) {
    const o = opts || {};
    const bb = computeBobot(summary, mode);
    const rp = computeRap(bb.rab, rapSetting);
    const progres = latestProgress(progressLogs);
    const onlyLunas = !!o.onlyLunas;

    const ev = {}, ac = {}, serapan = {}, sisa = {}, evMinusAc = {}, status = {};
    TAHAP_KEYS.forEach(function (t) {
      ev[t] = rp.rap[t] * (progres[t] / 100);
      const tahapNotas = (notas || []).filter(function (n) {
        if (!isNotVoid(n.status_aktif)) return false;
        if (A.parseIndoNumber(n.tahap, 0) !== t) return false;
        if (onlyLunas && String(n.status_bayar) === "Hutang Toko") return false;
        return true;
      });
      ac[t] = tahapNotas.reduce(function (s, n) { return s + A.parseIndoNumber(n.total_nota, 0); }, 0);
      serapan[t] = rp.rap[t] > 0 ? (ac[t] / rp.rap[t]) * 100 : 0;
      sisa[t] = rp.rap[t] - ac[t];
      evMinusAc[t] = ev[t] - ac[t];
    });

    const vol = computeVolumeControl(notas, summary.bom.list);
    const overByTahap = {};
    // kode over -> tahap (dari nota)
    (notas || []).forEach(function (n) {
      if (!isNotVoid(n.status_aktif)) return;
      if (n.kode_item_bom && vol.over.some(function (x) { return x.kode === n.kode_item_bom; })) {
        const t = A.parseIndoNumber(n.tahap, 0);
        if (TAHAP_KEYS.indexOf(t) !== -1) overByTahap[t] = true;
      }
    });

    TAHAP_KEYS.forEach(function (t) {
      if (serapan[t] > 100 || overByTahap[t]) status[t] = "Overbudget";
      else if (serapan[t] >= rp.setting.tahap[t].batas || ac[t] > ev[t]) status[t] = "Waspada";
      else status[t] = "Aman";
    });

    const totalEv = TAHAP_KEYS.reduce(function (s, t) { return s + ev[t]; }, 0);
    const totalAc = TAHAP_KEYS.reduce(function (s, t) { return s + ac[t]; }, 0);
    const totalSerapan = rp.totalRap > 0 ? (totalAc / rp.totalRap) * 100 : 0;
    const totalStatus = totalSerapan > 100 ? "Overbudget" : (totalSerapan >= rp.setting.batasGlobal || totalAc > totalEv ? "Waspada" : "Aman");

    return {
      rabTahap: bb.rab, totalRab: bb.total, bobot: bb.bobot, totalBobot: bb.totalBobot,
      rapTahap: rp.rap, totalRap: rp.totalRap, setting: rp.setting,
      progres: progres,
      ev: ev, ac: ac, serapan: serapan, sisa: sisa, evMinusAc: evMinusAc, status: status,
      volume: vol,
      totals: { ev: totalEv, ac: totalAc, serapan: totalSerapan, status: totalStatus, sisa: rp.totalRap - totalAc }
    };
  }

  /* ---------- Rekonstruksi kurva mingguan ---------- */
  function realizedOverWeeks(progressLogs, bobot, nWeeks) {
    const n = Math.max(1, parseInt(nWeeks, 10) || DEFAULT_DURASI);
    const res = [];
    for (let w = 1; w <= n; w++) {
      let sum = 0;
      TAHAP_KEYS.forEach(function (t) {
        const logs = (progressLogs || []).filter(function (l) {
          return A.parseIndoNumber(l.tahap, 0) === t && A.parseIndoNumber(l.minggu_ke, 0) <= w;
        }).sort(function (a, b) { return A.parseIndoNumber(a.minggu_ke, 0) - A.parseIndoNumber(b.minggu_ke, 0); });
        const prog = logs.length ? A.parseIndoNumber(logs[logs.length - 1].progres_baru, 0) : 0;
        sum += ((bobot[t] || 0) / 100) * prog;
      });
      res.push(A.roundTo(sum, 2));
    }
    return res;
  }

  function acOverWeeks(notas, totalRap, nWeeks, onlyLunas) {
    const n = Math.max(1, parseInt(nWeeks, 10) || DEFAULT_DURASI);
    const res = [];
    for (let w = 1; w <= n; w++) {
      const ac = (notas || []).filter(function (x) {
        if (!isNotVoid(x.status_aktif)) return false;
        if (onlyLunas && String(x.status_bayar) === "Hutang Toko") return false;
        return A.parseIndoNumber(x.minggu_ke, 0) <= w;
      }).reduce(function (s, x) { return s + A.parseIndoNumber(x.total_nota, 0); }, 0);
      res.push(totalRap > 0 ? A.roundTo((ac / totalRap) * 100, 2) : 0);
    }
    return res;
  }

  function deviationBadge(dev) {
    if (dev >= 0) return { cls: "dev-ok", label: "Tepat/Jadi" };
    if (dev >= -5) return { cls: "dev-warn", label: "Terlambat" };
    return { cls: "dev-bad", label: "Sangat Terlambat" };
  }

  const FieldTracker = {
    TAHAP_KEYS: TAHAP_KEYS,
    tahapLabel: tahapLabel,
    computeRabTahap: computeRabTahap,
    computeBobot: computeBobot,
    sCurve: sCurve,
    computeSchedule: computeSchedule,
    latestProgress: latestProgress,
    computeRap: computeRap,
    computeVolumeControl: computeVolumeControl,
    computeEVM: computeEVM,
    realizedOverWeeks: realizedOverWeeks,
    acOverWeeks: acOverWeeks,
    deviationBadge: deviationBadge
  };

  global.FieldTracker = FieldTracker;
})(window);
