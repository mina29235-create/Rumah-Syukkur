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
    const cached = global.StorageAdapter.loadSettingsLocal();
    if (cached && typeof cached === "object" && Object.keys(cached).length) {
      settingsMap = Object.assign(buildMap(masterRows), cached);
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
    return global.StorageAdapter.saveSettingsLocal(settingsMap);
  }

  /* ---------- Panel pengaturan (5 tab) ---------- */
  const THEME_PRESETS = [
    { name: "Navy Heritage", primary: "#0B1F4D", accent: "#D4AF37", mode: "light" },
    { name: "Blueprint Teknik", primary: "#1E3A5F", accent: "#3E7CB1", mode: "light" },
    { name: "Slate Industri", primary: "#334155", accent: "#64748B", mode: "light" },
    { name: "Emerald Proyek", primary: "#065F46", accent: "#0D9488", mode: "light" },
    { name: "Bata Terakota", primary: "#7C2D12", accent: "#C2410C", mode: "light" },
    { name: "Graphite Minimal", primary: "#1F2937", accent: "#6B7280", mode: "light" },
    { name: "Royal Indigo", primary: "#312E81", accent: "#6366F1", mode: "light" },
    { name: "Steel Teal", primary: "#134E4A", accent: "#0D9488", mode: "light" },
    { name: "Crimson Baja", primary: "#7F1D1D", accent: "#B91C1C", mode: "light" },
    { name: "Warm Espresso", primary: "#3E2723", accent: "#8D6E63", mode: "light" },
    { name: "Nordic Light", primary: "#475569", accent: "#94A3B8", mode: "light" },
    { name: "Obsidian Dark", primary: "#111111", accent: "#A3A3A3", mode: "dark" }
  ];

  let draft = {};

  function fld(key, label, desc) {
    const val = draft[key] !== undefined ? draft[key] : "";
    return '<div class="field"><label>' + A.escapeHtml(label) + '</label>' +
      '<input type="text" data-set-key="' + A.escapeAttr(key) + '" value="' + A.escapeAttr(val) + '" />' +
      (desc ? '<div class="fs-small text-muted">' + A.escapeHtml(desc) + '</div>' : '') + '</div>';
  }

  function renderTampilan() {
    const presets = THEME_PRESETS.map(function (p) {
      const active = (draft.color_primary === p.primary && draft.color_accent === p.accent);
      return '<button type="button" class="theme-preset' + (active ? " active" : "") + '" data-preset="' + A.escapeAttr(p.name) + '">' +
        '<span class="theme-preset__swatch"><span style="background:' + p.primary + '"></span><span style="background:' + p.accent + '"></span></span>' +
        '<span class="theme-preset__name">' + A.escapeHtml(p.name) + '</span></button>';
    }).join("");
    return '<div class="mb-1"><strong>Preset Tema</strong></div>' +
      '<div class="theme-presets mb-2">' + presets + '</div>' +
      '<div class="color-inputs mb-2">' +
        '<div class="field"><label>Warna Utama</label><input type="color" id="cp-primary" value="' + A.escapeAttr(draft.color_primary || "#0B1F4D") + '" /><input type="text" data-set-key="color_primary" id="cp-primary-text" value="' + A.escapeAttr(draft.color_primary || "") + '" /></div>' +
        '<div class="field"><label>Warna Aksen</label><input type="color" id="cp-accent" value="' + A.escapeAttr(draft.color_accent || "#D4AF37") + '" /><input type="text" data-set-key="color_accent" id="cp-accent-text" value="' + A.escapeAttr(draft.color_accent || "") + '" /></div>' +
      '</div>' +
      '<div class="switch-row"><label>Kepadatan Tabel Kompak</label><input type="checkbox" id="sw-density"' + (draft.table_density === "compact" ? " checked" : "") + ' /></div>' +
      '<div class="switch-row"><label>Auto-Simpan Lokal</label><input type="checkbox" id="sw-autosave" checked /></div>';
  }

  function renderIdentitas() {
    return '<div class="field"><label>Logo (PNG/JPG/WEBP, maks 300 KB)</label>' +
      '<div id="logo-preview" class="mb-1">' + (draft.logo_url_light ? '<img src="' + A.escapeAttr(draft.logo_url_light) + '" alt="logo" style="max-height:40px;border:1px solid var(--border);border-radius:4px" />' : '<span class="fs-small text-muted">Belum ada logo</span>') + '</div>' +
      '<input type="file" id="logo-input" accept="image/png,image/jpeg,image/webp" />' +
      '<button type="button" class="btn btn--sm mt-1" id="btn-logo-reset">Reset Logo</button></div>' +
      '<div class="settings-grid">' +
        fld("app_name", "Nama Aplikasi") +
        fld("app_subtitle", "Subjudul") +
        fld("org_name", "Nama Perusahaan") +
        fld("org_address", "Alamat / Kontak") +
        fld("org_contact", "Kontak (email/telepon)") +
        fld("signer_prepared_by", "Dibuat oleh (Nama/Jabatan)") +
        fld("signer_checked_by", "Diperiksa oleh") +
        fld("signer_approved_by", "Disetujui oleh") +
      '</div>';
  }

  function renderRab() {
    const provOpts = S.MASTER_PROVINSI.map(function (p) {
      return '<option value="' + p.id_provinsi + '"' + (String(draft.default_province) === String(p.id_provinsi) ? " selected" : "") + '>' + A.escapeHtml(p.provinsi) + ' (IKK ' + p.ikk_bps_2026 + ')</option>';
    }).join("");
    const roundOpts = ["0", "100", "1000", "5000", "10000"].map(function (v) {
      const label = v === "0" ? "Tanpa pembulatan" : ("Ke atas kelipatan Rp " + A.formatNumber(v, 0));
      return '<option value="' + v + '"' + (String(draft.rounding_rp || "0") === v ? " selected" : "") + '>' + A.escapeHtml(label) + '</option>';
    }).join("");
    return '<div class="field"><label>Default IKK / Provinsi</label><select data-set-key="default_province">' + provOpts + '</select></div>' +
      '<div class="settings-grid">' +
        fld("overhead_percent", "Overhead / Jasa (%)") +
        fld("ppn_rate_percent", "Tarif PPN (%)") +
      '</div>' +
      '<div class="field"><label>Aturan Pembulatan</label><select data-set-key="rounding_rp">' + roundOpts + '</select></div>' +
      '<div class="switch-row"><label>Aktifkan PPN</label><input type="checkbox" id="sw-ppn"' + (draft.ppn_enabled === "true" ? " checked" : "") + ' /></div>' +
      '<p class="fs-small text-muted">Pengaturan ini kini <strong>aktif terhubung</strong> ke kalkulator RAB: Overhead/Jasa, PPN, dan pembulatan diterapkan ke header KPI, RAB &amp; Struktur, PDF, dan Excel. Snapshot Draft/Laporan lama tetap memakai nilai tersimpan.</p>';
  }

  function renderIntegrasi() {
    const url = (global.AppConfig && global.AppConfig.GAS_WEBAPP_URL) || "";
    return '<div class="field"><label>URL Web App (Google Apps Script)</label>' +
      '<input type="text" value="' + A.escapeAttr(url) + '" readonly /></div>' +
      '<p class="fs-small text-muted">Token API tidak ditampilkan. Uji koneksi memanggil GET ?action=ping (timeout 10 detik).</p>' +
      '<button type="button" class="btn" id="btn-test-conn">Uji Koneksi</button>' +
      '<div class="fs-small mt-1" id="test-conn-result"></div>';
  }

  function renderBackup() {
    return '<p class="fs-small text-muted">Cadangkan atau pulihkan pengaturan White-Label sebagai JSON. Restore divalidasi sebelum diterapkan agar data rusak tidak merusak aplikasi.</p>' +
      '<button type="button" class="btn" id="btn-restore-here">Restore dari JSON…</button>';
  }

  function showSettingsTab(id) {
    const panel = document.getElementById("settings-panel");
    if (!panel) return;
    if (id === "tampilan") panel.innerHTML = renderTampilan();
    else if (id === "identitas") panel.innerHTML = renderIdentitas();
    else if (id === "rab") panel.innerHTML = renderRab();
    else if (id === "integrasi") panel.innerHTML = renderIntegrasi();
    else panel.innerHTML = renderBackup();
    wirePanel(id);
  }

  function liveApplyPreview() {
    const root = document.documentElement;
    if (root && root.style) {
      root.style.setProperty("--color-primary", draft.color_primary || "#0B1F4D");
      root.style.setProperty("--color-accent", draft.color_accent || "#D4AF37");
    }
  }

  function wirePanel(id) {
    const panel = document.getElementById("settings-panel");
    if (!panel) return;
    panel.querySelectorAll("[data-set-key]").forEach(function (inp) {
      inp.addEventListener("input", function () {
        draft[inp.dataset.setKey] = inp.value;
        if (inp.dataset.setKey === "color_primary" || inp.dataset.setKey === "color_accent") liveApplyPreview();
      });
      inp.addEventListener("change", function () { draft[inp.dataset.setKey] = inp.value; });
    });
    if (id === "tampilan") {
      panel.querySelectorAll(".theme-preset").forEach(function (b) {
        b.addEventListener("click", function () {
          const p = THEME_PRESETS.find(function (x) { return x.name === b.dataset.preset; });
          if (!p) return;
          draft.color_primary = p.primary; draft.color_accent = p.accent; draft.theme_mode = p.mode;
          liveApplyPreview();
          showSettingsTab("tampilan");
        });
      });
      const cp = document.getElementById("cp-primary");
      const cpt = document.getElementById("cp-primary-text");
      if (cp && cpt) cp.addEventListener("input", function () { cpt.value = cp.value; draft.color_primary = cp.value; liveApplyPreview(); });
      const ca = document.getElementById("cp-accent");
      const cat = document.getElementById("cp-accent-text");
      if (ca && cat) ca.addEventListener("input", function () { cat.value = ca.value; draft.color_accent = ca.value; liveApplyPreview(); });
      const swd = document.getElementById("sw-density");
      if (swd) swd.addEventListener("change", function () { draft.table_density = swd.checked ? "compact" : "comfortable"; });
    }
    if (id === "identitas") {
      const li = document.getElementById("logo-input");
      if (li) li.addEventListener("change", function () { handleLogoUpload(li); });
      const lr = document.getElementById("btn-logo-reset");
      if (lr) lr.addEventListener("click", function () { draft.logo_url_light = ""; draft.logo_url_dark = ""; showSettingsTab("identitas"); });
    }
    if (id === "rab") {
      const swp = document.getElementById("sw-ppn");
      if (swp) swp.addEventListener("change", function () { draft.ppn_enabled = swp.checked ? "true" : "false"; });
    }
    if (id === "integrasi") {
      const bt = document.getElementById("btn-test-conn");
      if (bt) bt.addEventListener("click", testConnection);
    }
    if (id === "backup") {
      const br = document.getElementById("btn-restore-here");
      if (br) br.addEventListener("click", function () { const rf = document.getElementById("set-restore-file"); if (rf) rf.click(); });
    }
  }

  function handleLogoUpload(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (allowed.indexOf(file.type) === -1) { toast("Logo harus PNG/JPG/WEBP (SVG ditolak)", "error"); return; }
    if (file.size > 300 * 1024) { toast("Logo maksimal 300 KB", "error"); return; }
    const reader = new FileReader();
    reader.onload = function (e) {
      const dataUrl = e.target.result;
      try {
        const probe = global.StorageAdapter.saveSettingsLocal(Object.assign({}, settingsMap, { logo_url_light: dataUrl }));
        if (probe && !probe.ok) { toast("Kuota localStorage penuh: " + probe.message, "error"); return; }
        draft.logo_url_light = dataUrl;
        const pv = document.getElementById("logo-preview");
        if (pv) pv.innerHTML = '<img src="' + A.escapeAttr(dataUrl) + '" alt="logo" style="max-height:40px;border:1px solid var(--border);border-radius:4px" />';
        applyLogo(Object.assign({}, settingsMap, { logo_url_light: dataUrl }));
        toast("Logo dimuat", "success");
      } catch (err) { toast("Gagal memuat logo: " + (err && err.message ? err.message : err), "error"); }
    };
    reader.onerror = function () { toast("Gagal membaca file logo", "error"); };
    reader.readAsDataURL(file);
  }

  async function testConnection() {
    const url = (global.AppConfig && global.AppConfig.GAS_WEBAPP_URL) || "";
    if (!url) { toast("GAS_WEBAPP_URL belum diisi", "error"); return; }
    const btn = document.getElementById("btn-test-conn");
    const res = document.getElementById("test-conn-result");
    if (btn) { btn.disabled = true; btn.textContent = "Menguji…"; }
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, 10000);
    try {
      const resp = await fetch(url + "?action=ping", { method: "GET", signal: controller.signal });
      const text = await resp.text();
      let ok = false, code = "";
      try { const j = JSON.parse(text); ok = j.ok === true; code = j.code || ""; } catch (e) { ok = false; }
      if (res) res.textContent = "";
      if (ok) toast("Koneksi berhasil (PONG)", "success");
      else if (code) toast("Respons: " + code, "error");
      else toast("Respons bukan JSON — server mungkin belum siap", "error");
    } catch (e) {
      if (e && e.name === "AbortError") toast("Koneksi timeout (10 detik)", "error");
      else toast("Gagal terhubung: " + (e && e.message ? e.message : e), "error");
    } finally {
      clearTimeout(timer);
      if (btn) { btn.disabled = false; btn.textContent = "Uji Koneksi"; }
    }
  }

  function openPanel() {
    draft = Object.assign({}, settingsMap);
    const tabs = [
      { id: "tampilan", label: "Tampilan & Tema" },
      { id: "identitas", label: "Identitas & Logo" },
      { id: "rab", label: "Default RAB & Pajak" },
      { id: "integrasi", label: "Integrasi & API" },
      { id: "backup", label: "Backup & Restore" }
    ];
    const body = '<div class="settings-layout">' +
      '<div class="settings-tabs">' + tabs.map(function (t, i) { return '<button type="button" class="settings-tab' + (i === 0 ? " active" : "") + '" data-set-tab="' + t.id + '">' + A.escapeHtml(t.label) + '</button>'; }).join("") + '</div>' +
      '<div class="settings-panel" id="settings-panel"></div>' +
      '<input type="file" id="set-restore-file" accept="application/json" class="hidden" />' +
      '</div>';

    global.App.openModal("Pengaturan Global", body, [
      { label: "Backup JSON", onClick: function () { backup(); } },
      { label: "Restore JSON", onClick: function () { const rf = document.getElementById("set-restore-file"); if (rf) rf.click(); } },
      { label: "Reset Default", onClick: function () { draft = defaultMap(); showSettingsTab("tampilan"); } },
      { label: "Batal", onClick: function () { apply(settingsMap); global.App.closeModal(); } },
      { label: "Simpan Pengaturan", class: "btn--primary", onClick: function () { if (saveSettings(draft)) global.App.closeModal(); } }
    ]);

    document.querySelectorAll(".settings-tab").forEach(function (b) {
      b.addEventListener("click", function () {
        document.querySelectorAll(".settings-tab").forEach(function (x) { x.classList.toggle("active", x === b); });
        showSettingsTab(b.dataset.setTab);
      });
    });
    const rf = document.getElementById("set-restore-file");
    if (rf) rf.addEventListener("change", function (e) { if (e.target.files && e.target.files[0]) restore(e.target.files[0]); });
    showSettingsTab("tampilan");
  }

  function saveSettings(m) {
    const v = global.StorageAdapter.validateSettingsMap(m);
    if (!v.ok) { toast(v.message, "error"); return false; }
    apply(m);
    persist();
    if (global.App && global.App.state && global.App.state.mode !== "local") {
      const rows = masterRows.map(function (r) {
        return { kunci_setting: r.kunci_setting, kategori: r.kategori, nilai: m[r.kunci_setting] !== undefined ? m[r.kunci_setting] : r.nilai, tipe_data: r.tipe_data, deskripsi: r.deskripsi };
      });
      global.StorageAdapter.saveAppSettings({ rows: rows }).then(function () { toast("Pengaturan tersimpan & disinkronkan", "success"); });
    } else {
      toast("Pengaturan tersimpan", "success");
    }
    if (global.App && global.App.recompute) global.App.recompute();
    return true;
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
      let m;
      try { m = JSON.parse(r.result); }
      catch (e) { toast("Gagal parse JSON (file rusak)", "error"); return; }
      const v = global.StorageAdapter.validateSettingsMap(m);
      if (!v.ok) { toast("Skema JSON tidak valid: " + v.message, "error"); return; }
      draft = Object.assign({}, m);
      saveSettings(m);
      toast("Pengaturan dipulihkan", "success");
    };
    r.onerror = function () { toast("Gagal membaca file JSON", "error"); };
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
