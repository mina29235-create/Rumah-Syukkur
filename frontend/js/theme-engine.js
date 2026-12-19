/* ============================================================
 * theme-engine.js — White-label & pengaturan global (App_Settings).
 * - Baca App_Settings sejak load, cache localStorage berversi.
 * - Terapkan ke CSS :root, <title>, favicon, logo, signer, warna
 *   chart/3D, awalan nama file ekspor, watermark PDF.
 * - Panel pengaturan + Backup/Restore JSON + Reset default.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;

  const LS_SETTINGS = C.LS_PREFIX + "settings:v2";

  let settingsMap = {};
  let masterRows = null;

  function buildMap(rows) {
    const m = {};
    (rows || []).forEach(function (r) {
      if (r && r.kunci_setting !== undefined) m[r.kunci_setting] = String(r.nilai);
    });
    return m;
  }

  function defaultMap() {
    return buildMap(S.APP_SETTINGS);
  }

  function get(key, fb) {
    const v = settingsMap[key];
    return (v !== undefined && v !== "") ? v : (fb !== undefined ? fb : "");
  }
  function getNum(key, fb) { return A.parseIndoNumber(get(key, fb), fb); }

  function lsGet(key) { try { return global.localStorage.getItem(key); } catch (e) { return null; } }
  function lsSet(key, val) { try { global.localStorage.setItem(key, val); return true; } catch (e) { return false; } }

  function toast(msg, type) { if (global.App && global.App.toast) global.App.toast(msg, type); }

  /* ---------- Terapkan ke DOM ---------- */
  function applyCss(m) {
    const root = document.documentElement;
    if (!root || !root.style) return;
    root.style.setProperty("--color-primary", m.color_primary || "#0B1F4D");
    root.style.setProperty("--color-accent", m.color_accent || "#D4AF37");
    root.style.setProperty("--color-danger", m.color_danger || "#800000");
    root.style.setProperty("--bg-canvas", m.color_surface_bg || "#F7F6F2");
    root.style.setProperty("--bg-surface", m.color_card_bg || "#fcfbf8");
    root.style.setProperty("--border-crisp", m.color_border || "#D6D3CB");
    root.style.setProperty("--radius-md", (m.border_radius_px || "5") + "px");
    root.style.setProperty("--font-sans", '"' + (m.font_ui || "IBM Plex Sans") + '", "Segoe UI", system-ui, sans-serif');
    root.style.setProperty("--font-mono", '"' + (m.font_mono || "IBM Plex Mono") + '", "Consolas", "SFMono-Regular", monospace');
    if (m.table_density === "compact") document.body.classList.add("density-compact");
    else document.body.classList.remove("density-compact");
    if (m.theme_mode === "dark") document.body.classList.add("theme-dark");
    else document.body.classList.remove("theme-dark");
  }

  function applyHead(m) {
    if (m.app_name) document.title = m.app_name;
    setFavicon(m.favicon_url);
    const titleEl = document.getElementById("app-title");
    if (titleEl && m.app_name) titleEl.textContent = m.app_name;
    const subEl = document.getElementById("app-subtitle");
    if (subEl) subEl.textContent = m.app_subtitle || "";
    applyLogo(m);
  }

  function setFavicon(url) {
    let link = document.querySelector('link[rel="icon"]');
    if (url) {
      if (!link) { link = document.createElement("link"); link.rel = "icon"; document.head.appendChild(link); }
      link.href = url;
    } else {
      if (link) link.href = "./assets/icon.svg";
    }
  }

  function applyLogo(m) {
    const logo = document.getElementById("app-logo");
    if (!logo) return;
    const url = (m.theme_mode === "dark" ? m.logo_url_dark : m.logo_url_light) || m.logo_url_light;
    if (url) {
      logo.innerHTML = '<img src="' + A.escapeAttr(url) + '" alt="logo" style="height:30px;width:auto;object-fit:contain;" />';
    } else {
      const initial = (m.app_name || "RAB").slice(0, 3).toUpperCase();
      logo.textContent = initial;
    }
  }

  function signers() {
    return {
      prepared: get("signer_prepared_by", ""),
      checked: get("signer_checked_by", ""),
      approved: get("signer_approved_by", "")
    };
  }

  /* ---------- Init (dari master) ---------- */
  function init(rows) {
    masterRows = rows && rows.length ? rows : S.APP_SETTINGS;
    // coba cache lokal (berversi updated_at)
    let cached = null;
    try { cached = JSON.parse(lsGet(LS_SETTINGS) || "null"); } catch (e) { cached = null; }
    if (cached && cached.updated_at) {
      settingsMap = cached.map || buildMap(masterRows);
    } else {
      settingsMap = buildMap(masterRows);
    }
    apply(settingsMap);
    return settingsMap;
  }

  function apply(m) {
    settingsMap = m;
    // sinkronkan ke SETTINGS_INDEX agar calc-engine membaca nilai terbaru
    Object.keys(m).forEach(function (k) { S.SETTINGS_INDEX[k] = m[k]; });
    applyCss(m);
    applyHead(m);
  }

  function persist() {
    lsSet(LS_SETTINGS, JSON.stringify({ updated_at: new Date().toISOString(), map: settingsMap }));
  }

  /* ---------- Panel pengaturan ---------- */
  const GROUPS = [
    { cat: "Identitas", title: "Identitas & White-Label" },
    { cat: "Tema", title: "Tema & Tipografi" },
    { cat: "Tampilan", title: "Tampilan Kerja & Ekspor" },
    { cat: "Standar", title: "Standar Hitung & Wilayah" },
    { cat: "Keamanan", title: "Penyimpanan & Keamanan" }
  ];

  function openPanel() {
    const body = GROUPS.map(function (g) {
      const rows = masterRows.filter(function (r) { return r.kategori === g.cat; });
      if (!rows.length) return "";
      const fields = rows.map(function (r) {
        const val = settingsMap[r.kunci_setting] !== undefined ? settingsMap[r.kunci_setting] : "";
        return '<div class="field"><label>' + A.escapeHtml(r.kunci_setting) + '</label>' +
          '<input type="text" id="set-' + A.escapeAttr(r.kunci_setting) + '" value="' + A.escapeAttr(val) + '" data-set-key="' + A.escapeAttr(r.kunci_setting) + '" />' +
          '<div class="fs-small text-muted">' + A.escapeHtml(r.deskripsi || "") + '</div></div>';
      }).join("");
      return '<h3 class="mb-1">' + A.escapeHtml(g.title) + '</h3><div class="settings-grid">' + fields + '</div>';
    }).join("");

    const foot = [
      { label: "Batal", onClick: function () { global.App.closeModal(); } },
      { label: "Reset Default", onClick: function () { reset(); global.App.closeModal(); } },
      { label: "Backup JSON", onClick: function () { backup(); } },
      { label: "Simpan", class: "btn--primary", onClick: function () { collectAndSave(); global.App.closeModal(); } }
    ];

    global.App.openModal("Pengaturan Global (White-Label)", body, foot);

    // Restore: tombol upload
    const restoreHtml = '<div class="mt-1"><label class="fs-small">Restore dari JSON: <input type="file" id="set-restore-file" accept="application/json" style="display:inline-block;width:auto" /></label></div>';
    const mb = document.getElementById("modal-body");
    if (mb) mb.insertAdjacentHTML("beforeend", restoreHtml);
    const rf = document.getElementById("set-restore-file");
    if (rf) rf.addEventListener("change", function (e) { if (e.target.files && e.target.files[0]) restore(e.target.files[0]); });
  }

  function collectAndSave() {
    const inputs = document.querySelectorAll("[data-set-key]");
    const m = {};
    inputs.forEach(function (inp) { m[inp.dataset.setKey] = inp.value; });
    // pertahankan kunci yang tidak dirender
    Object.keys(settingsMap).forEach(function (k) { if (m[k] === undefined) m[k] = settingsMap[k]; });
    saveSettings(m);
  }

  function saveSettings(m) {
    apply(m);
    persist();
    // kirim ke backend (opsional)
    if (global.App && global.App.state && global.App.state.mode !== "local") {
      const rows = masterRows.map(function (r) {
        return { kunci_setting: r.kunci_setting, kategori: r.kategori, nilai: m[r.kunci_setting] !== undefined ? m[r.kunci_setting] : r.nilai, tipe_data: r.tipe_data, deskripsi: r.deskripsi };
      });
      global.StorageAdapter.saveAppSettings({ rows: rows }).then(function () { toast("Pengaturan tersimpan & disinkronkan", "success"); });
    } else {
      toast("Pengaturan tersimpan", "success");
    }
    // refresh UI lain
    if (global.App && global.App.recompute) global.App.recompute();
  }

  function backup() {
    const blob = new Blob([JSON.stringify(settingsMap, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "pengaturan-raab.json"; document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
  }

  function restore(file) {
    const r = new FileReader();
    r.onload = function () {
      try {
        const m = JSON.parse(r.result);
        if (m && typeof m === "object") { saveSettings(m); toast("Pengaturan dipulihkan", "success"); }
        else toast("File JSON tidak valid", "error");
      } catch (e) { toast("Gagal parse JSON", "error"); }
    };
    r.readAsText(file);
  }

  function reset() {
    const m = defaultMap();
    saveSettings(m);
    toast("Pengaturan dikembalikan ke default", "success");
  }

  const ThemeEngine = {
    init: init,
    get: get,
    getNum: getNum,
    settingsMap: function () { return settingsMap; },
    signers: signers,
    openPanel: openPanel,
    apply: apply,
    reset: reset
  };

  global.ThemeEngine = ThemeEngine;
})(window);
