/* ============================================================
 * chart-renderer.js — Kurva S & Bar Chart RAB/RAP/AC (Chart.js v4).
 * - Lazy-load Chart.js v4 (CDN -> fallback vendor/).
 * - destroy() instance sebelum rebuild.
 * - captureChartDataUrl() untuk PDF.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;

  const COL = {
    navy: "#0B1F4D",
    goldDark: "#B08A1E",
    maroon: "#800000",
    green: "#1e6b3a",
    grid: "#D6D3CB",
    text: "#1c1c1c"
  };

  function refreshCols() {
    if (global.ThemeEngine && global.ThemeEngine.get) {
      COL.navy = global.ThemeEngine.get("color_primary", COL.navy);
      COL.goldDark = global.ThemeEngine.get("color_accent", COL.goldDark);
      COL.maroon = global.ThemeEngine.get("color_danger", COL.maroon);
      COL.grid = global.ThemeEngine.get("color_border", COL.grid);
    }
  }

  let ChartLib = null;
  let loadPromise = null;
  const instances = {};

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }

  async function ensureChart() {
    if (ChartLib) return ChartLib;
    if (loadPromise) return loadPromise;
    loadPromise = (async function () {
      if (global.Chart) { ChartLib = global.Chart; return ChartLib; }
      try { await loadScript(C.CDN.chartjs); }
      catch (e) { await loadScript(C.VENDOR.chartjs); }
      if (!global.Chart) { loadPromise = null; throw new Error("Chart.js gagal dimuat"); }
      ChartLib = global.Chart;
      return ChartLib;
    })();
    return loadPromise;
  }

  function baseOptions() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 0 },
      devicePixelRatio: Math.min(global.devicePixelRatio || 1, 2),
      plugins: {
        legend: { labels: { color: COL.text, font: { family: "IBM Plex Sans" } } },
        tooltip: { mode: "index", intersect: false }
      }
    };
  }

  function destroy(key) {
    if (instances[key]) { try { instances[key].destroy(); } catch (e) { /* abaikan */ } delete instances[key]; }
  }
  function destroyAll() {
    Object.keys(instances).forEach(function (k) { destroy(k); });
  }

  function getCtx(canvas) {
    if (typeof canvas === "string") canvas = document.getElementById(canvas);
    if (!canvas) return null;
    // hapus canvas lama (hindari canvas ganda)
    const old = canvas.querySelector("canvas");
    if (old) old.remove();
    const c = document.createElement("canvas");
    canvas.appendChild(c);
    return c.getContext("2d");
  }

  /* Kurva S: 3 garis */
  async function renderSCurve(canvas, key, labels, rencana, realisasi, serapan, showSerapan) {
    await ensureChart();
    refreshCols();
    destroy(key);
    const ctx = getCtx(canvas);
    if (!ctx) return null;
    const datasets = [
      {
        label: "Rencana Fisik %",
        data: rencana,
        borderColor: COL.navy,
        backgroundColor: "transparent",
        borderDash: [6, 4],
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.35,
        yAxisID: "y"
      },
      {
        label: "Realisasi Fisik %",
        data: realisasi,
        borderColor: COL.goldDark,
        backgroundColor: COL.goldDark,
        borderWidth: 2.5,
        pointRadius: 2,
        tension: 0.25,
        yAxisID: "y"
      }
    ];
    if (showSerapan) {
      datasets.push({
        label: "Serapan Biaya %",
        data: serapan,
        borderColor: COL.maroon,
        backgroundColor: "transparent",
        borderWidth: 2,
        pointRadius: 0,
        tension: 0.25,
        yAxisID: "y1"
      });
    }
    const inst = new ChartLib(ctx, {
      type: "line",
      data: { labels: labels, datasets: datasets },
      options: Object.assign(baseOptions(), {
        scales: {
          x: { title: { display: true, text: "Minggu ke-", color: COL.text }, grid: { color: COL.grid } },
          y: { min: 0, max: 100, title: { display: true, text: "Fisik %", color: COL.text }, grid: { color: COL.grid }, ticks: { callback: function (v) { return v + "%"; } } },
          y1: { min: 0, max: 100, position: "right", display: showSerapan, grid: { drawOnChartArea: false }, ticks: { callback: function (v) { return v + "%"; } } }
        }
      })
    });
    instances[key] = inst;
    return inst;
  }

  /* Bar chart RAB/RAP/AC per tahap */
  async function renderBarChart(canvas, key, labels, rab, rap, ac) {
    await ensureChart();
    refreshCols();
    destroy(key);
    const ctx = getCtx(canvas);
    if (!ctx) return null;
    const inst = new ChartLib(ctx, {
      type: "bar",
      data: {
        labels: labels,
        datasets: [
          { label: "RAB", data: rab, backgroundColor: "rgba(11,31,77,0.85)" },
          { label: "RAP", data: rap, backgroundColor: "rgba(212,175,55,0.85)" },
          { label: "AC (Realisasi)", data: ac, backgroundColor: "rgba(128,0,0,0.8)" }
        ]
      },
      options: Object.assign(baseOptions(), {
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 45 } },
          y: { beginAtZero: true, grid: { color: COL.grid }, ticks: { callback: function (v) { return A.formatNumber(v, 0); } } }
        }
      })
    });
    instances[key] = inst;
    return inst;
  }

  function captureChartDataUrl(key) {
    const inst = instances[key];
    if (!inst) return null;
    try { return inst.toBase64Image(); } catch (e) { return null; }
  }

  const ChartRenderer = {
    renderSCurve: renderSCurve,
    renderBarChart: renderBarChart,
    captureChartDataUrl: captureChartDataUrl,
    destroy: destroy,
    destroyAll: destroyAll,
    isLoaded: function () { return !!ChartLib; }
  };

  global.ChartRenderer = ChartRenderer;
})(window);
