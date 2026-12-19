/* ============================================================
 * app.js — State manager, router 5 tab, modal/toast kustom,
 * autosave Draft. Semua render teks bebas di-escape (anti-XSS).
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;
  const CE = global.CalcEngine;
  const SV = global.SvgRenderer;
  const ST = global.StorageAdapter;
  const TV = global.ThreeViewer;
  const XL = global.ExcelExporter;
  const PP = global.PdfPrinter;
  const FT = global.FieldTracker;
  const CR = global.ChartRenderer;
  const IU = global.ImageUploader;
  const TE = global.ThemeEngine;
  const RP = global.RegionPricing;
  const XI = global.ExcelImporter;

  const LS_FREEZE_HISTORY = C.LS_PREFIX + "freeze-history";

  const state = {
    master: null,
    project: null,
    summary: null,
    ui: {
      activeTab: "tab-petak",
      activeSubtab: "ringkasan",
      focusLayer: "Semua",
      activeLantai: 1,
      bdSubtab: "ahsp",
      arsipSubtab: "draft",
      praMode: "split"
    },
    mode: "local",
    freezeHistory: [],
    field: { schedule: null, rapSetting: null, progressLogs: [], notas: [] },
    fieldLoaded: false,
    archive: { items: [], loaded: false },
    isDirty: false,
    draftVersion: 0,
    archiving: false
  };

  function el(id) { return document.getElementById(id); }
  function esc(s) { return A.escapeHtml(s); }
  function num(v, d) { return A.formatNumber(v, d === undefined ? 2 : d); }
  function rp(v) { return A.formatRp(v); }

  /* ================= Toast & Modal ================= */
  function toast(msg, type) {
    const wrap = el("toast-wrap");
    if (!wrap) return;
    const t = document.createElement("div");
    t.className = "toast" + (type ? " " + type : "");
    t.textContent = msg;
    wrap.appendChild(t);
    setTimeout(function () {
      t.style.opacity = "0";
      t.style.transition = "opacity 0.3s ease";
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
    }, 3200);
  }

  function openModal(title, bodyHtml, buttons) {
    el("modal-title").textContent = title;
    el("modal-body").innerHTML = bodyHtml;
    const foot = el("modal-foot");
    foot.innerHTML = "";
    (buttons || []).forEach(function (b) {
      const btn = document.createElement("button");
      btn.className = "btn" + (b.class ? " " + b.class : "");
      btn.textContent = b.label;
      btn.addEventListener("click", b.onClick);
      foot.appendChild(btn);
    });
    el("modal-backdrop").classList.add("open");
  }
  function closeModal() {
    el("modal-backdrop").classList.remove("open");
  }

  /* ================= Util data ================= */
  function variantOptions(kategori, selected) {
    const list = (state.master && state.master.Katalog_Varian) || S.KATALOG_VARIAN;
    return list.filter(function (v) { return v.kategori_varian === kategori; })
      .map(function (v) {
        const sel = v.nama_varian === selected ? " selected" : "";
        return '<option value="' + esc(v.nama_varian) + '"' + sel + '>' + esc(v.nama_varian) + '</option>';
      }).join("");
  }

  function provinsiOptions(selected) {
    const list = (state.master && state.master.Master_Provinsi) || S.MASTER_PROVINSI;
    return list.map(function (p) {
      const sel = String(p.id_provinsi) === String(selected) ? " selected" : "";
      return '<option value="' + esc(p.id_provinsi) + '"' + sel + '>' + esc(p.provinsi) + ' (IKK ' + num(p.ikk_bps_2026) + ')</option>';
    }).join("");
  }

  /* ================= Inisialisasi ================= */
  function normalizeProject(p) {
    const def = S.buildDefaultProject();
    if (!p || typeof p !== "object") return def;
    p.daftar = Object.assign({}, def.daftar, p.daftar || {});
    p.grid = Object.assign({}, def.grid, p.grid || {});
    p.ruangan = Array.isArray(p.ruangan) ? p.ruangan : [];
    p.ornamen = (Array.isArray(p.ornamen) ? p.ornamen : []).map(function (o) {
      o.is_aktif = A.isActive(o.is_aktif);
      o.is_custom_vendor = A.toBool(o.is_custom_vendor);
      return o;
    });
    if (!Array.isArray(p.utilitas) || !p.utilitas.length) {
      p.utilitas = S.UTILITAS_DEFAULT.map(function (u) { return Object.assign({}, u); });
    } else {
      p.utilitas = p.utilitas.map(function (u) { u.is_aktif = A.isActive(u.is_aktif); return u; });
    }
    if (!p.modeBanding) p.modeBanding = "Lengkap dengan Ornamen";
    return p;
  }

  async function init() {
    state.mode = ST.mode();
    updateConnStatus("Memuat…");
    const res = await ST.getInitialData(S.DEFAULT_ID_PROYEK);
    if (res && res.ok) {
      state.master = res.data.master || null;
      state.project = normalizeProject(res.data.project || S.buildDefaultProject());
      toast("Data dimuat", "success");
    } else {
      state.master = null;
      state.project = S.buildDefaultProject();
      toast((res && res.message) || "Gagal memuat data; memakai seed lokal", "error");
    }
    state.freezeHistory = loadFreezeHistory();
    TE.init(state.master ? state.master.App_Settings : null);
    applyRegionPricing();
    setupProviders();
    setupEvents();
    syncProjectToForm();
    recompute();
    updateConnStatus();
  }

  function updateConnStatus(extra) {
    const dot = el("conn-status-dot");
    const txt = el("conn-status-text");
    const map = { gas: "Google Apps Script", fetch: "Web App (fetch)", local: "Mode Lokal" };
    const label = map[state.mode] || "Mode Lokal";
    if (dot) {
      dot.className = "status-dot" + (state.mode === "local" ? " local" : "");
    }
    if (txt) {
      const pname = state.project && state.project.daftar ? state.project.daftar.nama_proyek : "";
      txt.textContent = extra || (label + (pname ? " · " + pname : ""));
    }
  }

  /* ================= Setup ================= */
  function setupProviders() {
    el("in-id-provinsi").innerHTML = provinsiOptions((state.project.daftar || {}).id_provinsi);
  }

  function setupEvents() {
    // Router tab
    el("tabbar-inner").addEventListener("click", function (e) {
      const btn = e.target.closest(".tab-btn");
      if (btn) showTab(btn.dataset.tab);
    });

    // Focus layer
    el("focus-btns").addEventListener("click", function (e) {
      const b = e.target.closest(".focus-btn");
      if (!b) return;
      state.ui.focusLayer = b.dataset.focus;
      Array.prototype.forEach.call(el("focus-btns").querySelectorAll(".focus-btn"), function (x) {
        x.classList.toggle("active", x === b);
      });
      renderSvgPanels();
    });

    // Grid form -> live update (debounce 200 ms + rebuild 3D)
    const debouncedPraUpdate = A.debounce(function () {
      syncFormToProject();
      recompute();
      rebuildPraDesain3D();
      scheduleAutosave();
    }, 200);
    el("grid-form").addEventListener("input", debouncedPraUpdate);
    el("grid-form").addEventListener("change", debouncedPraUpdate);
    el("in-sealer").addEventListener("click", function (e) {
      const b = e.target.closest(".segmented__btn");
      if (!b) return;
      el("in-sealer").dataset.value = b.dataset.val;
      Array.prototype.forEach.call(el("in-sealer").querySelectorAll(".segmented__btn"), function (x) { x.classList.toggle("active", x === b); });
      debouncedPraUpdate();
    });

    // Pra-Desain: mode viewport, collapse, reset kamera, PDF, GIF
    el("pra-mode").addEventListener("click", function (e) {
      const b = e.target.closest(".pra-mode-btn");
      if (!b) return;
      state.ui.praMode = b.dataset.mode;
      Array.prototype.forEach.call(el("pra-mode").querySelectorAll(".pra-mode-btn"), function (x) { x.classList.toggle("active", x === b); });
      applyPraMode();
    });
    el("pra-collapse").addEventListener("click", function () { el("pra-params").classList.toggle("collapsed"); });
    el("pra-reset-cam").addEventListener("click", function () { TV.resetEmbeddedCamera(); });
    el("pra-pdf").addEventListener("click", downloadPraPdf);
    el("pra-gif").addEventListener("click", downloadPraGif);
    el("in-id-provinsi").addEventListener("change", function () {
      state.project.daftar.id_provinsi = el("in-id-provinsi").value;
      const p = S.PROVINSI_INDEX[el("in-id-provinsi").value];
      if (p) state.project.daftar.provinsi = p.provinsi;
      applyRegionPricing();
      recompute();
      scheduleAutosave();
    });

    // Lantai toggle & tambah ruangan
    el("btn-add-room").addEventListener("click", function () { openRoomModal(null); });

    // Ornamen grid (delegated)
    el("ornamen-grid").addEventListener("change", function (e) {
      const cb = e.target.closest("input[type=checkbox]");
      if (cb) { toggleOrnamen(cb.dataset.ref, cb.checked); }
    });

    // Custom vendor
    el("form-custom-vendor").addEventListener("submit", function (e) {
      e.preventDefault();
      addCustomVendor();
    });
    el("tbl-custom-vendor").addEventListener("click", function (e) {
      const b = e.target.closest("button[data-cv-del]");
      if (b) deleteCustomVendor(b.dataset.cvDel);
    });

    // Rekap
    el("mode-banding").addEventListener("change", function () {
      state.project.modeBanding = el("mode-banding").value;
      recompute();
      scheduleAutosave();
    });
    el("btn-save").addEventListener("click", saveProject);
    el("btn-freeze").addEventListener("click", openFreezeModal);
    el("btn-revisi").addEventListener("click", createRevision);

    // 3D, ekspor Excel & cetak PDF
    el("btn-3d-detail").addEventListener("click", function () { TV.open("detail", state.project, state.summary); });
    el("btn-3d-massa").addEventListener("click", function () { TV.open("massa", state.project, state.summary); });
    el("btn-export-excel").addEventListener("click", exportExcel);
    el("btn-print").addEventListener("click", async function () { await ensureFieldLoaded(); PP.open(state.project, state.summary, state.field); });
    el("v3d-close").addEventListener("click", function () { TV.close(); });

    // Field tracking (Tab 04 & 05)
    el("btn-load-sim").addEventListener("click", loadSim);
    el("btn-del-sim").addEventListener("click", delSim);
    el("btn-save-sched").addEventListener("click", function () { saveFieldSchedule().then(function () { renderProgres(); toast("Jadwal & RAP tersimpan", "success"); }); });
    el("btn-send-queue").addEventListener("click", sendQueue);
    el("fp-serapan").addEventListener("change", function () { renderProgres(); });
    el("fp-durasi").addEventListener("change", function () { saveFieldSchedule().then(function () { renderProgres(); }); });
    el("fp-faktor").addEventListener("change", function () { saveFieldSchedule().then(function () { renderProgres(); }); });
    el("fp-tgl").addEventListener("change", function () { saveFieldSchedule(); });
    el("form-nota").addEventListener("submit", submitNota);
    el("nt-kode").addEventListener("change", autofillNotaItem);
    el("nt-override").addEventListener("change", function () { el("nt-total").readOnly = el("nt-override").value !== "1"; });
    el("lightbox-close").addEventListener("click", closeLightbox);
    el("lightbox").addEventListener("click", function (e) { if (e.target === el("lightbox")) closeLightbox(); });

    // Master & pengaturan (white-label + impor)
    el("btn-settings").addEventListener("click", function () { TE.openPanel(); });
    el("btn-import-excel").addEventListener("click", function () { el("alat-dropdown").classList.remove("open"); el("import-file").click(); });
    el("import-file").addEventListener("change", function () { XI.openImport(el("import-file")); });
    el("btn-brand").addEventListener("click", function () { el("alat-dropdown").classList.remove("open"); XI.openBrandSwitcher(); });
    el("btn-antrean").addEventListener("click", function () { showTab("tab-kasbon"); });

    // Pita atas: dropdown Alat & aksi
    el("btn-alat-toggle").addEventListener("click", function (e) { e.stopPropagation(); el("alat-dropdown").classList.toggle("open"); });
    document.addEventListener("click", function () { const d = el("alat-dropdown"); if (d) d.classList.remove("open"); });
    el("btn-export-excel-top").addEventListener("click", function () { el("alat-dropdown").classList.remove("open"); exportExcel(); });
    el("btn-print-top").addEventListener("click", async function () { el("alat-dropdown").classList.remove("open"); await ensureFieldLoaded(); PP.open(state.project, state.summary, state.field); });
    el("btn-freeze-top").addEventListener("click", openFreezeModal);
    el("btn-archive-save").addEventListener("click", archiveSaveDraft);

    // Basis Data (baca saja)
    el("btn-tinjau-antrean").addEventListener("click", function () { XI.openAntrean(); });
    el("btn-impor-basis").addEventListener("click", function () { el("import-file").click(); });
    el("bd-search").addEventListener("input", function () { renderBasisData(); });
    el("bd-kategori").addEventListener("change", function () { renderBasisData(); });
    el("bd-subtabs").addEventListener("click", function (e) {
      const b = e.target.closest(".subtab");
      if (!b) return;
      state.ui.bdSubtab = b.dataset.bd;
      Array.prototype.forEach.call(el("bd-subtabs").querySelectorAll(".subtab"), function (x) { x.classList.toggle("active", x === b); });
      renderBasisData();
    });
    el("arsip-subtabs").addEventListener("click", function (e) {
      const b = e.target.closest(".subtab");
      if (!b) return;
      state.ui.arsipSubtab = b.dataset.arsip;
      Array.prototype.forEach.call(el("arsip-subtabs").querySelectorAll(".subtab"), function (x) { x.classList.toggle("active", x === b); });
      renderArsipSubtab();
    });
    el("arsip-subtab-body").addEventListener("click", function (e) {
      const b = e.target.closest("[data-ar]");
      if (b) handleArAction(b.dataset.ar, b.dataset.arId);
    });

    // BoM subtabs
    el("bom-subtabs").addEventListener("click", function (e) {
      const b = e.target.closest(".subtab");
      if (!b) return;
      state.ui.activeSubtab = b.dataset.subtab;
      Array.prototype.forEach.call(el("bom-subtabs").querySelectorAll(".subtab"), function (x) {
        x.classList.toggle("active", x === b);
      });
      renderBomSubtab();
    });

    // Modal close
    el("modal-close").addEventListener("click", closeModal);
    el("modal-backdrop").addEventListener("click", function (e) {
      if (e.target === el("modal-backdrop")) closeModal();
    });

    // Room cards (delegated)
    el("room-cards").addEventListener("click", function (e) {
      const editBtn = e.target.closest("button[data-room-edit]");
      const delBtn = e.target.closest("button[data-room-del]");
      const copyBtn = e.target.closest("button[data-room-copy]");
      if (editBtn) openRoomModal(editBtn.dataset.roomEdit);
      else if (delBtn) deleteRoom(delBtn.dataset.roomDel);
      else if (copyBtn) copyRoom(copyBtn.dataset.roomCopy);
    });

    // Utilitas checklist (delegated)
    el("util-checkboxes").addEventListener("change", function (e) {
      const cb = e.target.closest("input[data-util]");
      if (cb) {
        const u = state.project.utilitas.find(function (x) { return x.id_item === cb.dataset.util; });
        if (u) { u.is_aktif = cb.checked; recompute(); scheduleAutosave(); }
      }
    });
  }

  function showTab(id) {
    state.ui.activeTab = id;
    if (TV && TV.isOpen && TV.isOpen()) TV.close();
    Array.prototype.forEach.call(el("tabbar-inner").querySelectorAll(".tab-btn"), function (b) {
      b.classList.toggle("active", b.dataset.tab === id);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".tab-panel"), function (p) {
      p.classList.toggle("hidden", p.id !== id);
    });
    if (id === "tab-petak") { renderSvgPanels(); mountPraDesain(); }
    else { try { TV.disposeEmbedded(); } catch (e) { /* abaikan */ } }
    if (id === "tab-ruang") renderRuangan();
    if (id === "tab-rekap") renderRekap();
    if (id === "tab-progres") openProgresTab();
    if (id === "tab-kasbon") openNotaTab();
    if (id === "tab-arsip") renderArsip();
    if (id === "tab-basis-data") renderBasisData();
    renderTopbar();
  }

  /* ================= Sinkronisasi form <-> project ================= */
  function syncFormToProject() {
    const g = state.project.grid;
    g.panjang_P = A.parseIndoNumber(el("in-P").value, g.panjang_P);
    g.lebar_L = A.parseIndoNumber(el("in-L").value, g.lebar_L);
    g.jarak_bp = A.parseIndoNumber(el("in-bp").value, g.jarak_bp);
    g.grid_X = A.parseIndoNumber(el("in-gridX").value, g.grid_X);
    g.grid_Y = A.parseIndoNumber(el("in-gridY").value, g.grid_Y);
    g.jumlah_lantai = A.parseIndoNumber(el("in-lantai").value, g.jumlah_lantai);
    g.tinggi_dinding = A.parseIndoNumber(el("in-tinggi").value, g.tinggi_dinding);
    g.kedalaman_galian = A.parseIndoNumber(el("in-galian").value, g.kedalaman_galian);
    g.material_dinding = el("in-material").value;
    g.model_atap = el("in-atap").value;
    g.warna_eksterior = el("in-warna-ext").value;
    g.kelas_cat_eksterior = el("in-kelas-ext").value;
    g.lapis_cat = A.parseIndoNumber(el("in-lapis-cat").value, g.lapis_cat);
    g.sealer_aktif = el("in-sealer").dataset.value === "1";
  }

  function syncProjectToForm() {
    const g = state.project.grid;
    el("in-P").value = g.panjang_P;
    el("in-L").value = g.lebar_L;
    el("in-bp").value = g.jarak_bp;
    el("in-gridX").value = g.grid_X;
    el("in-gridY").value = g.grid_Y;
    el("in-lantai").value = g.jumlah_lantai;
    el("in-tinggi").value = g.tinggi_dinding;
    el("in-galian").value = g.kedalaman_galian;
    el("in-material").value = g.material_dinding;
    el("in-atap").value = g.model_atap;
    el("in-warna-ext").value = g.warna_eksterior;
    el("in-kelas-ext").value = g.kelas_cat_eksterior;
    el("in-lapis-cat").value = g.lapis_cat;
    el("in-sealer").dataset.value = g.sealer_aktif ? "1" : "0";
    Array.prototype.forEach.call(el("in-sealer").querySelectorAll(".segmented__btn"), function (x) {
      x.classList.toggle("active", x.dataset.val === (g.sealer_aktif ? "1" : "0"));
    });
    el("mode-banding").value = state.project.modeBanding || "Lengkap dengan Ornamen";
    el("in-id-provinsi").value = (state.project.daftar || {}).id_provinsi || "35";
  }

  /* ================= Recompute & render ================= */
  function recompute() {
    state.summary = CE.computeSummary(state.project);
    renderGuardrails();
    renderMaterialAwal();
    renderKpi();
    renderTopbar();
    if (state.ui.activeTab === "tab-petak") renderSvgPanels();
    if (state.ui.activeTab === "tab-ruang") renderRuangan();
    if (state.ui.activeTab === "tab-rekap") renderRekap();
  }

  function renderGuardrails() {
    const w = state.summary.guardrails;
    const box = el("guardrail-list");
    if (!box) return;
    if (!w.length) { box.innerHTML = ""; return; }
    box.innerHTML = '<ul class="warn-list">' + w.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
  }

  function renderMaterialAwal() {
    const g = state.summary.geometry;
    const rows = [
      ["Panjang As L1", g.panjangAsL1, "m'", "Total panjang as struktur"],
      ["Jumlah Kolom", g.jumlahKolom, "titik", "Grid (gridX+1) x (gridY+1)"],
      ["Keliling Bouwplank", g.kelilingBouwplank, "m'", "2x((P+2bp)+(L+2bp))"],
      ["Luas Bangunan", g.luasBangunan, "m2", "P x L x jumlah lantai"],
      ["Volume Galian", g.volGalian, "m3", "panjangAsL1 x 0.90 x kedalaman"],
      ["Urugan Pasir", g.volUruganPasir, "m3", "Bawah pondasi"],
      ["Aanstamping", g.volAanstamping, "m3", "Batu kosong"],
      ["Pasangan Batu Kali", g.volBatuKali, "m3", "Pondasi menerus"],
      ["Beton K225", g.volBetonK225, "m3", "Footplat + kolom + sloof + balok + plat"],
      ["Besi (estimasi)", g.totalBesiKg, "kg", "Berat tulangan struktur"],
      ["Luas Dinding Bersih", g.luasDindingBersih, "m2", "Setelah dikurangi bukaan"]
    ];
    el("tbl-material-awal").querySelector("tbody").innerHTML = rows.map(function (r) {
      return '<tr><td>' + esc(r[0]) + '</td><td class="num">' + num(r[1], 3) + '</td><td class="num">' + esc(r[2]) + '</td><td class="text-muted fs-small">' + esc(r[3]) + '</td></tr>';
    }).join("");
  }

  function renderSvgPanels() {
    const opts = { focus: state.ui.focusLayer };
    el("svg-gridas").innerHTML = SV.renderGridAs(state.project, state.summary.geometry, opts);
    el("svg-potongan").innerHTML = SV.renderPotongan(state.project, state.summary.geometry, opts);
  }

  /* ================= Pra-Desain: Live Preview Studio ================= */
  function applyPraMode() {
    const vp = el("pra-viewport");
    if (!vp) return;
    vp.className = "pra-studio__viewport mode-" + state.ui.praMode;
  }

  async function rebuildPraDesain3D() {
    const container = el("pra-3d");
    if (!container) return;
    if (state.ui.activeTab !== "tab-petak") return;
    const mode = state.ui.praMode;
    if (mode === "denah" || mode === "potongan") return;
    await TV.mountEmbedded(container, state.project, state.summary, "massa");
  }

  function mountPraDesain() {
    renderSvgPanels();
    applyPraMode();
    rebuildPraDesain3D();
  }

  function downloadBlob(bytes, filename, mime) {
    const blob = (bytes instanceof Blob) ? bytes : new Blob([bytes], { type: mime || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
  }

  function loadImage(dataUrl) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("gagal memuat gambar")); };
      img.src = dataUrl;
    });
  }

  function downloadPraPdf() {
    const img3d = TV.captureEmbeddedFrame();
    PP.printPraDesain(state.project, state.summary, img3d);
  }

  async function downloadPraGif() {
    if (!TV.embeddedIsReady()) { toast("Pratinjau 3D belum siap", "error"); return; }
    const btn = el("pra-gif");
    if (btn) { btn.disabled = true; btn.textContent = "Membuat GIF… 0%"; }
    try {
      const frames = [];
      const total = 24;
      const step = (Math.PI * 2) / total;
      TV.resetEmbeddedCamera();
      for (let i = 0; i < total; i++) {
        if (i > 0) TV.rotateEmbeddedCamera(step);
        const dataUrl = TV.captureEmbeddedFrame();
        if (!dataUrl) throw new Error("gagal menangkap frame 3D");
        const img = await loadImage(dataUrl);
        const canvas = document.createElement("canvas");
        canvas.width = 640; canvas.height = 400;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, 640, 400);
        const id = ctx.getImageData(0, 0, 640, 400);
        frames.push({ data: id.data, width: 640, height: 400, delayMs: 80 });
        if (btn) btn.textContent = "Membuat GIF… " + Math.round(((i + 1) / total) * 100) + "%";
      }
      const gifBytes = global.GifEncoder.encode(frames, 640, 400);
      downloadBlob(gifBytes, "pra-desain.gif", "image/gif");
      toast("GIF berhasil dibuat", "success");
    } catch (e) {
      toast("Gagal menyandikan GIF: " + (e && e.message ? e.message : e), "error");
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "Unduh GIF"; }
    }
  }

  /* ================= Ruangan ================= */
  function roomArea(r) {
    return A.parseIndoNumber(r.panjang, 0) * A.parseIndoNumber(r.lebar, 0);
  }

  function renderLantaiToggle() {
    const maxLt = A.parseIndoNumber(state.project.grid.jumlah_lantai, 2);
    let html = "";
    for (let i = 1; i <= maxLt; i++) {
      html += '<button class="btn lantai-btn' + (state.ui.activeLantai === i ? " active" : "") + '" data-lt="' + i + '">Lt ' + i + '</button>';
    }
    el("lantai-toggle").innerHTML = html;
    el("lantai-toggle").onclick = function (e) {
      const b = e.target.closest(".lantai-btn");
      if (b) {
        state.ui.activeLantai = A.parseIndoNumber(b.dataset.lt, 1);
        renderLantaiToggle();
        renderRuangan();
      }
    };
  }

  function renderRuangan() {
    renderLantaiToggle();
    const rooms = (state.project.ruangan || []).filter(function (r) {
      return parseInt(r.lantai, 10) === state.ui.activeLantai;
    });

    if (!rooms.length) {
      el("room-cards").innerHTML = '<div class="text-muted">Belum ada ruangan di lantai ' + state.ui.activeLantai + '.</div>';
    } else {
      el("room-cards").innerHTML = rooms.map(roomCardHtml).join("");
    }

    el("svg-denah-ruangan").innerHTML = SV.renderDenahRuangan(state.project, state.ui.activeLantai);
    el("svg-tampak-depan").innerHTML = SV.renderTampakDepan(state.project, state.summary.geometry);
    renderOrnamen();
    renderCustomVendor();
    renderUtilitas();
  }

  function roomCardHtml(r) {
    const area = roomArea(r);
    return '<div class="room-card">' +
      '<div class="room-card__head">' +
        '<span class="room-card__name">' + esc(r.nama_ruang) + '</span>' +
        '<span class="room-card__tag' + (String(r.jenis_area) === "basah" ? " basah" : "") + '">' + esc(r.jenis_area) + '</span>' +
        '<span class="room-card__tag num">' + num(r.panjang, 1) + ' x ' + num(r.lebar, 1) + ' m = ' + num(area, 2) + ' m2</span>' +
      '</div>' +
      '<div class="room-card__body room-card__meta">' +
        '<div class="fs-small text-muted">Pintu: <strong>' + esc(r.varian_pintu) + '</strong> (' + num(r.jml_pintu, 0) + ')</div>' +
        '<div class="fs-small text-muted">Jendela: <strong class="num">' + num(r.jml_jendela, 0) + '</strong></div>' +
        '<div class="fs-small text-muted">Lantai: <strong>' + esc(r.varian_lantai) + '</strong></div>' +
        '<div class="fs-small text-muted">Plafon: <strong>' + esc(r.varian_plafon) + '</strong></div>' +
        '<div class="fs-small text-muted">Cat: <strong>' + esc(r.kelas_cat_interior) + '</strong> · ' + esc(r.warna_cat_interior) + '</div>' +
      '</div>' +
      '<div class="room-card__foot">' +
        '<button class="btn btn--sm" data-room-edit="' + esc(r.id_ruangan) + '">Ubah</button>' +
        '<button class="btn btn--sm" data-room-copy="' + esc(r.id_ruangan) + '">Salin ke Ruangan Sejenis</button>' +
        '<button class="btn btn--sm btn--danger" data-room-del="' + esc(r.id_ruangan) + '">Hapus</button>' +
      '</div></div>';
  }

  function roomFormHtml(r) {
    const rr = r || { nama_ruang: "", tipe_ruang: "kering", panjang: 3, lebar: 3, jenis_area: "kering", varian_pintu: "Engineering HPL", jml_pintu: 1, jml_jendela: 1, varian_lantai: "Granit 60x60", varian_plafon: "Gypsum Flat", kelas_cat_interior: "Standar", warna_cat_interior: "Putih Hangat" };
    return '<div class="field-row">' +
      '<div class="field"><label>Nama Ruang</label><input id="rf-nama" type="text" value="' + esc(rr.nama_ruang) + '" /></div>' +
      '<div class="field"><label>Tipe</label><select id="rf-tipe"><option value="kering"' + (rr.tipe_ruang === "kering" ? " selected" : "") + '>Kering</option><option value="basah"' + (rr.tipe_ruang === "basah" ? " selected" : "") + '>Basah</option></select></div>' +
      '<div class="field"><label>Panjang (m)</label><input id="rf-panjang" type="number" step="0.1" min="0" value="' + num(rr.panjang, 1) + '" /></div>' +
      '<div class="field"><label>Lebar (m)</label><input id="rf-lebar" type="number" step="0.1" min="0" value="' + num(rr.lebar, 1) + '" /></div>' +
      '</div>' +
      '<div class="field-row">' +
      '<div class="field"><label>Varian Pintu</label><select id="rf-pintu">' + variantOptions("pintu", rr.varian_pintu) + '</select></div>' +
      '<div class="field"><label>Jml Pintu</label><input id="rf-jp" type="number" step="1" min="0" value="' + num(rr.jml_pintu, 0) + '" /></div>' +
      '<div class="field"><label>Jml Jendela</label><input id="rf-jj" type="number" step="1" min="0" value="' + num(rr.jml_jendela, 0) + '" /></div>' +
      '</div>' +
      '<div class="field-row">' +
      '<div class="field"><label>Varian Lantai</label><select id="rf-lantai">' + variantOptions("lantai", rr.varian_lantai) + '</select></div>' +
      '<div class="field"><label>Varian Plafon</label><select id="rf-plafon">' + variantOptions("plafon", rr.varian_plafon) + '</select></div>' +
      '</div>' +
      '<div class="field-row">' +
      '<div class="field"><label>Kelas Cat Interior</label><select id="rf-cat">' + variantOptions("cat_interior", rr.kelas_cat_interior) + '</select></div>' +
      '<div class="field"><label>Warna</label><select id="rf-warna">' + variantOptions("warna", rr.warna_cat_interior) + '</select></div>' +
      '</div>';
  }

  function openRoomModal(idRuangan) {
    const r = idRuangan ? state.project.ruangan.find(function (x) { return x.id_ruangan === idRuangan; }) : null;
    const isNew = !r;
    openModal(isNew ? "Tambah Ruangan (Lt " + state.ui.activeLantai + ")" : "Ubah Ruangan",
      roomFormHtml(r),
      [
        { label: "Batal", onClick: closeModal },
        { label: "Simpan", class: "btn--primary", onClick: function () {
            const data = {
              nama_ruang: el("rf-nama").value.trim() || "Ruangan",
              tipe_ruang: el("rf-tipe").value,
              panjang: A.parseIndoNumber(el("rf-panjang").value, 3),
              lebar: A.parseIndoNumber(el("rf-lebar").value, 3),
              jenis_area: el("rf-tipe").value,
              varian_pintu: el("rf-pintu").value,
              jml_pintu: A.parseIndoNumber(el("rf-jp").value, 0),
              jml_jendela: A.parseIndoNumber(el("rf-jj").value, 0),
              varian_lantai: el("rf-lantai").value,
              varian_plafon: el("rf-plafon").value,
              kelas_cat_interior: el("rf-cat").value,
              warna_cat_interior: el("rf-warna").value
            };
            if (data.panjang <= 0 || data.lebar <= 0) { toast("Panjang & lebar harus > 0", "error"); return; }
            if (isNew) {
              state.project.ruangan.push(Object.assign({}, data, {
                id_ruangan: "R-" + String(Date.now()).slice(-6),
                id_proyek: state.project.daftar.id_proyek,
                lantai: state.ui.activeLantai
              }));
              toast("Ruangan ditambahkan", "success");
            } else {
              Object.assign(r, data);
              toast("Ruangan diperbarui", "success");
            }
            closeModal();
            recompute();
            scheduleAutosave();
          } }
      ]);
  }

  function deleteRoom(id) {
    const r = state.project.ruangan.find(function (x) { return x.id_ruangan === id; });
    if (!r) return;
    openModal("Hapus Ruangan",
      '<p>Hapus ruangan <strong>' + esc(r.nama_ruang) + '</strong>?</p>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Hapus", class: "btn--danger", onClick: function () {
            state.project.ruangan = state.project.ruangan.filter(function (x) { return x.id_ruangan !== id; });
            closeModal();
            recompute();
            scheduleAutosave();
            toast("Ruangan dihapus", "success");
          } }
      ]);
  }

  function copyRoom(id) {
    const r = state.project.ruangan.find(function (x) { return x.id_ruangan === id; });
    if (!r) return;
    const copy = Object.assign({}, r, {
      id_ruangan: "R-" + String(Date.now()).slice(-6),
      nama_ruang: r.nama_ruang + " (salinan)"
    });
    state.project.ruangan.push(copy);
    recompute();
    scheduleAutosave();
    toast("Ruangan disalin", "success");
  }

  /* ================= Ornamen ================= */
  function renderOrnamen() {
    const cat = (state.master && state.master.Katalog_Ornamen) || S.KATALOG_ORNAMEN;
    const active = state.project.ornamen || [];
    el("ornamen-grid").innerHTML = cat.map(function (o) {
      const on = active.find(function (x) { return x.id_ornamen_ref === o.id_ornamen_ref && x.is_aktif; });
      const vol = on ? on.volume : 1;
      const harga = on ? on.harga_satuan : o.harga_satuan;
      return '<label class="ornamen-item' + (on ? " on" : "") + '">' +
        '<input type="checkbox" data-ref="' + esc(o.id_ornamen_ref) + '"' + (on ? " checked" : "") + ' />' +
        '<div><div class="ornamen-item__name">' + esc(o.nama_item) + '</div>' +
        '<div class="ornamen-item__meta">' + esc(o.zona) + ' · ' + rp(harga) + '/' + esc(o.satuan) + (on ? ' · vol ' + num(vol, 2) : '') + '</div></div>' +
        '</label>';
    }).join("");
  }

  function toggleOrnamen(ref, checked) {
    const cat = (state.master && state.master.Katalog_Ornamen) || S.KATALOG_ORNAMEN;
    const def = cat.find(function (o) { return o.id_ornamen_ref === ref; });
    if (!def) return;
    if (checked) {
      if (!state.project.ornamen.find(function (x) { return x.id_ornamen_ref === ref; })) {
        state.project.ornamen.push({
          id_item: "O-" + String(Date.now()).slice(-6),
          id_proyek: state.project.daftar.id_proyek,
          id_ornamen_ref: ref,
          nama_item: def.nama_item,
          zona: def.zona,
          satuan: def.satuan,
          volume: 1,
          harga_satuan: def.harga_satuan,
          is_aktif: true,
          is_custom_vendor: false
        });
      } else {
        state.project.ornamen.find(function (x) { return x.id_ornamen_ref === ref; }).is_aktif = true;
      }
    } else {
      const x = state.project.ornamen.find(function (y) { return y.id_ornamen_ref === ref; });
      if (x) x.is_aktif = false;
    }
    recompute();
    scheduleAutosave();
  }

  /* ================= Custom vendor ================= */
  function renderCustomVendor() {
    const items = (state.project.ornamen || []).filter(function (o) { return o.is_custom_vendor; });
    el("tbl-custom-vendor").querySelector("tbody").innerHTML = items.map(function (o) {
      return '<tr><td>' + esc(o.nama_item) + '</td><td>' + esc(o.zona) + '</td><td>' + esc(o.satuan) + '</td><td class="num">' + num(o.volume, 2) + '</td><td class="num">' + rp(o.harga_satuan) + '</td>' +
        '<td><button class="btn btn--sm btn--danger" data-cv-del="' + esc(o.id_item) + '">Hapus</button></td></tr>';
    }).join("");
  }

  function addCustomVendor() {
    const nama = el("cv-nama").value.trim();
    const harga = A.parseIndoNumber(el("cv-harga").value, 0);
    if (!nama) { toast("Nama item wajib diisi", "error"); return; }
    if (harga <= 0) { toast("Harga harus > 0", "error"); return; }
    state.project.ornamen.push({
      id_item: "CV-" + String(Date.now()).slice(-6),
      id_proyek: state.project.daftar.id_proyek,
      id_ornamen_ref: "",
      nama_item: nama,
      zona: el("cv-zona").value,
      satuan: el("cv-satuan").value.trim() || "m2",
      volume: A.parseIndoNumber(el("cv-volume").value, 1),
      harga_satuan: harga,
      is_aktif: true,
      is_custom_vendor: true
    });
    el("cv-nama").value = "";
    el("cv-harga").value = "";
    el("cv-volume").value = "1";
    recompute();
    scheduleAutosave();
    toast("Item vendor ditambahkan", "success");
  }

  function deleteCustomVendor(id) {
    state.project.ornamen = state.project.ornamen.filter(function (o) { return o.id_item !== id; });
    recompute();
    scheduleAutosave();
    toast("Item vendor dihapus", "success");
  }

  /* ================= Utilitas ================= */
  function renderUtilitas() {
    el("util-checkboxes").innerHTML = state.project.utilitas.map(function (u) {
      return '<label class="ornamen-item' + (u.is_aktif ? " on" : "") + '">' +
        '<input type="checkbox" data-util="' + esc(u.id_item) + '"' + (u.is_aktif ? " checked" : "") + ' />' +
        '<div><div class="ornamen-item__name">' + esc(u.nama_item) + '</div>' +
        '<div class="ornamen-item__meta">' + rp(u.harga_satuan) + '</div></div></label>';
    }).join("");
  }

  /* ================= Rekap / BoM ================= */
  function renderKpi() {
    const s = state.summary;
    const status = (state.project.daftar || {}).status_proyek || "Draft";
    const badges = {
      "Freeze": '<span class="badge freeze">Freeze</span>',
      "Draft": '<span class="badge draft">Draft</span>'
    };
    el("kpi-strip").innerHTML =
      '<div class="kpi"><div class="kpi__label">Grand Total</div><div class="kpi__value accent">' + rp(s.grandTotal) + '</div></div>' +
      '<div class="kpi"><div class="kpi__label">Tahap 1-8</div><div class="kpi__value">' + rp(s.subtotalTahap18) + '</div></div>' +
      '<div class="kpi"><div class="kpi__label">Ornamen</div><div class="kpi__value">' + rp(s.subtotalOrnamen) + '</div></div>' +
      '<div class="kpi"><div class="kpi__label">PPN ' + num(s.ppnPersen, 0) + '%</div><div class="kpi__value">' + rp(s.ppnRp) + '</div></div>' +
      '<div class="kpi"><div class="kpi__label">Harga / m2</div><div class="kpi__value">' + rp(s.hargaPerM2) + '</div></div>' +
      '<div class="kpi"><div class="kpi__label">' + esc((state.project.daftar || {}).nama_proyek || "") + '</div><div class="kpi__value">' + (badges[status] || status) + '</div></div>';
  }

  function renderRekap() {
    renderKpi();
    renderBomSubtab();
  }

  function bomTable(items) {
    if (!items.length) return '<p class="text-muted">Tidak ada item.</p>';
    return '<div class="table-wrap"><table class="data"><thead><tr><th>Kode</th><th>Nama Bahan</th><th>Kategori</th><th class="num">Kebutuhan</th><th class="num">Harga Pakai</th><th class="num">Biaya</th></tr></thead><tbody>' +
      items.map(function (it) {
        const disp = CE.displayInfo(it.kode_item, it.qty);
        return '<tr><td class="num">' + esc(it.kode_item) + '</td><td>' + esc(it.nama_bahan) + '</td><td>' + esc(it.kategori) + '</td><td class="num">' + esc(disp.text) + '</td><td class="num">' + rp(it.harga_pakai) + '</td><td class="num">' + rp(it.cost) + '</td></tr>';
      }).join("") +
      '<tr class="table-foot"><td colspan="5">Subtotal</td><td class="num">' + rp(items.reduce(function (s, it) { return s + it.cost; }, 0)) + '</td></tr>' +
      '</tbody></table></div>';
  }

  function renderBomSubtab() {
    const s = state.summary;
    const body = el("bom-subtab-body");
    const list = s.bom.list;
    const kat = function (names) {
      return list.filter(function (it) { return names.indexOf(it.kategori) !== -1; })
        .sort(function (a, b) { return b.cost - a.cost; });
    };

    switch (state.ui.activeSubtab) {
      case "ringkasan": {
        const th = [];
        for (let i = 1; i <= 8; i++) th.push({ tahap: i, cost: s.bom.tahapCost[i] || 0 });
        let html = '<div class="table-wrap"><table class="data"><thead><tr><th>Tahap</th><th class="num">Biaya</th></tr></thead><tbody>';
        th.forEach(function (t) {
          html += '<tr><td>Tahap ' + t.tahap + '</td><td class="num">' + rp(t.cost) + '</td></tr>';
        });
        html += '<tr class="table-foot"><td>Subtotal Tahap 1-8</td><td class="num">' + rp(s.subtotalTahap18) + '</td></tr>';
        html += '<tr><td>Tahap 9 — Ornamen (' + esc(s.modeBanding) + ')</td><td class="num">' + rp(s.subtotalOrnamen) + '</td></tr>';
        html += '<tr><td>Utilitas &amp; MEP</td><td class="num">' + rp(s.subtotalUtilitas) + '</td></tr>';
        html += '<tr><td>Overhead ' + num(s.overheadPersen, 0) + '%</td><td class="num">' + rp(s.overheadRp) + '</td></tr>';
        html += '<tr><td>PPN ' + num(s.ppnPersen, 0) + '%' + (s.ppnAktif ? "" : " (nonaktif)") + '</td><td class="num">' + rp(s.ppnRp) + '</td></tr>';
        html += '<tr class="table-foot"><td>Grand Total</td><td class="num">' + rp(s.grandTotal) + '</td></tr>';
        html += '</tbody></table></div>';
        body.innerHTML = html;
        break;
      }
      case "pasir": body.innerHTML = bomTable(kat(["Agregat", "Semen"])); break;
      case "besi": body.innerHTML = bomTable(kat(["Besi", "Kayu", "Dinding", "Lantai", "Cat", "Plafon", "Pintu", "Jendela"])); break;
      case "tenaga": body.innerHTML = bomTable(kat(["Tenaga"])); break;
      case "atap": {
        const atap = kat(["Atap", "MEP"]);
        let html = '<h3 class="mb-1">Referensi Atap</h3>' + bomTable(atap);
        html += '<h3 class="mb-1 mt-2">Checklist Utilitas Tetap</h3><div class="table-wrap"><table class="data"><thead><tr><th>Item</th><th class="num">Biaya</th></tr></thead><tbody>';
        s.utilitas.items.forEach(function (u) {
          html += '<tr><td>' + esc(u.nama_item) + '</td><td class="num">' + rp(u.cost) + '</td></tr>';
        });
        html += '<tr class="table-foot"><td>Subtotal Utilitas</td><td class="num">' + rp(s.subtotalUtilitas) + '</td></tr></tbody></table></div>';
        body.innerHTML = html;
        break;
      }
      case "freeze": renderFreezeHistory(); break;
      default: body.innerHTML = "";
    }
  }

  /* ================= Freeze history ================= */
  function loadFreezeHistory() {
    try { return JSON.parse(global.localStorage.getItem(LS_FREEZE_HISTORY) || "[]"); }
    catch (e) { return []; }
  }
  function saveFreezeHistory() {
    try { global.localStorage.setItem(LS_FREEZE_HISTORY, JSON.stringify(state.freezeHistory)); }
    catch (e) { /* abaikan */ }
  }

  function renderFreezeHistory() {
    const body = el("bom-subtab-body");
    if (!state.freezeHistory.length) {
      body.innerHTML = '<p class="text-muted">Belum ada snapshot freeze.</p>';
      return;
    }
    body.innerHTML = '<div class="table-wrap"><table class="data"><thead><tr><th>ID Snapshot</th><th>Versi</th><th>Tanggal</th><th class="num">Grand Total</th><th></th></tr></thead><tbody>' +
      state.freezeHistory.map(function (f) {
        return '<tr><td class="num">' + esc(f.id_snapshot) + '</td><td>' + esc(f.nama_versi) + '</td><td class="fs-small">' + esc(f.tanggal_kunci || "") + '</td><td class="num">' + rp(f.grand_total) + '</td>' +
          '<td><button class="btn btn--sm" data-snap-view="' + esc(f.id_snapshot) + '">Lihat</button></td></tr>';
      }).join("") + '</tbody></table></div>';
    body.querySelectorAll("button[data-snap-view]").forEach(function (b) {
      b.addEventListener("click", function () { viewSnapshot(b.dataset.snapView); });
    });
  }

  async function viewSnapshot(id) {
    const res = await ST.getFreezeSnapshot(id);
    if (res && res.ok && res.data) {
      const d = res.data;
      const sum = d.payload && d.payload.summary;
      openModal("Snapshot " + esc(id),
        '<p class="text-muted">Versi: <strong>' + esc(d.nama_versi || "") + '</strong></p>' +
        (sum ? '<p>Grand Total: <strong class="num">' + rp(sum.grandTotal) + '</strong> · PPN: ' + rp(sum.ppnRp) + '</p>' : '<p class="text-muted">Ringkasan tidak tersedia.</p>'),
        [{ label: "Tutup", onClick: closeModal }]);
    } else {
      toast((res && res.message) || "Gagal memuat snapshot", "error");
    }
  }

  /* ================= Simpan / Freeze / Revisi ================= */
  async function saveProject() {
    const res = await ST.saveProjectState({ id_proyek: state.project.daftar.id_proyek, project: state.project });
    if (res && res.ok) toast("Proyek tersimpan", "success");
    else toast((res && res.message) || "Gagal menyimpan", "error");
  }

  async function exportExcel() {
    toast("Menyiapkan file Excel…", "success");
    try {
      await ensureFieldLoaded();
      const fname = await XL.export(state.project, state.summary, state.field);
      toast("File Excel diunduh: " + fname, "success");
      if (state.mode !== "local") {
        try {
          ST.call("logExportActivity", { id_proyek: state.project.daftar.id_proyek, jenis: "excel", nama_file: fname });
        } catch (e) { /* log opsional, abaikan */ }
      }
    } catch (e) {
      toast("Gagal ekspor Excel: " + (e && e.message ? e.message : e), "error");
    }
  }

  function openFreezeModal() {
    const s = state.summary;
    openModal("Kunci Anggaran (Freeze)",
      '<p>Kunci anggaran saat ini senilai <strong class="num">' + rp(s.grandTotal) + '</strong>.</p>' +
      '<div class="field"><label>Nama Versi</label><input id="fz-nama" type="text" value="Freeze ' + new Date().toLocaleDateString("id-ID") + '" /></div>' +
      '<p class="fs-small text-muted">Setelah freeze, proyek tidak bisa diubah sampai Anda membuat revisi Draft baru.</p>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Kunci Sekarang", class: "btn--accent", onClick: doFreeze }
      ]);
  }

  async function doFreeze() {
    const nama = el("fz-nama").value.trim() || ("Freeze " + new Date().toLocaleDateString("id-ID"));
    const payload = {
      id_proyek: state.project.daftar.id_proyek,
      nama_versi: nama,
      snapshot: { project: state.project, summary: state.summary }
    };
    const res = await ST.freezeBudgetSnapshot(payload);
    if (res && res.ok) {
      state.project.daftar.status_proyek = "Freeze";
      state.project.daftar.snapshot_aktif_id = res.data.id_snapshot;
      state.freezeHistory.unshift({
        id_snapshot: res.data.id_snapshot,
        nama_versi: nama,
        tanggal_kunci: res.serverTime,
        grand_total: state.summary.grandTotal
      });
      saveFreezeHistory();
      closeModal();
      recompute();
      toast("Anggaran dikunci (freeze)", "success");
    } else {
      toast((res && res.message) || "Gagal freeze", "error");
    }
  }

  function createRevision() {
    const st = state.project.daftar.status_proyek;
    if (st !== "Freeze") {
      toast("Proyek masih Draft; tidak perlu membuat revisi", "success");
      return;
    }
    openModal("Buat Revisi Draft Baru",
      '<p>Buat revisi baru dari snapshot <strong class="num">' + esc(state.project.daftar.snapshot_aktif_id || "-") + '</strong>?</p>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Buat Revisi", class: "btn--primary", onClick: function () {
            state.project.daftar.status_proyek = "Draft";
            state.project.daftar.snapshot_aktif_id = "";
            closeModal();
            recompute();
            scheduleAutosave();
            toast("Revisi Draft baru dibuat", "success");
          } }
      ]);
  }

  /* ================= Autosave ================= */
  let autosaveTimer = null;
  function scheduleAutosave() {
    if (!state.project) return;
    state.isDirty = true;
    if (state.project.daftar.status_proyek === "Freeze") return;
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(function () {
      ST.saveProjectState({ id_proyek: state.project.daftar.id_proyek, project: state.project });
    }, 800);
  }

  /* ================= Region pricing & master ================= */
  function applyRegionPricing() {
    const idProvinsi = (state.project.daftar || {}).id_provinsi || TE.get("default_province", "35");
    const status = (state.project.daftar || {}).status_proyek || "Draft";
    const resolver = RP.buildResolver(state.master, idProvinsi, status);
    CE.setPriceResolver(resolver.resolve);
    state.priceResolver = resolver;
  }

  async function reloadMaster() {
    const res = await ST.getInitialData((state.project.daftar || {}).id_proyek || S.DEFAULT_ID_PROYEK);
    if (res && res.ok && res.data.master) {
      state.master = res.data.master;
      TE.init(state.master.App_Settings);
      applyRegionPricing();
      recompute();
    }
    return res;
  }

  /* ---------- Pita status atas (topbar) ---------- */
  function metricHtml(label, value) {
    return '<div class="metric"><span>' + esc(label) + '</span><span class="num">' + value + '</span></div>';
  }

  function renderTopbar() {
    const daftar = state.project.daftar || {};
    const nameEl = el("topbar-project-name");
    if (nameEl) nameEl.textContent = daftar.nama_proyek || "Proyek";
    const badgeEl = el("topbar-status-badge");
    if (badgeEl) {
      const status = daftar.status_proyek || "Draft";
      const isFreeze = status === "Freeze";
      badgeEl.textContent = isFreeze ? ("FREEZE " + (daftar.snapshot_aktif_id || "v1")) : "DRAFT";
      badgeEl.className = "badge " + (isFreeze ? "freeze" : "draft");
    }
    const m = el("topbar-metrics");
    if (!m) return;
    const tab = state.ui.activeTab;
    if (tab === "tab-progres" || tab === "tab-kasbon") {
      const evm = fieldEVM();
      const bb = fieldBobot();
      let prog = 0;
      FT.TAHAP_KEYS.forEach(function (t) { prog += (bb.bobot[t] / 100) * evm.progres[t]; });
      const dev = evm.totals.ev - evm.totals.ac;
      m.innerHTML = metricHtml("RAP", rp(evm.totalRap)) +
        metricHtml("Realisasi (AC)", rp(evm.totals.ac)) +
        metricHtml("Progres", num(prog, 1) + "%") +
        metricHtml("Deviasi", rp(dev));
    } else {
      const s = state.summary;
      m.innerHTML = metricHtml("Luas", num(s.geometry.luasBangunan, 0) + " m²") +
        metricHtml("As", num(s.geometry.panjangAsL1, 1) + " m'") +
        metricHtml("Total", rp(s.grandTotal)) +
        metricHtml("Biaya/m²", rp(s.hargaPerM2));
    }
  }

  /* ================= Tab Basis Data (baca saja) ================= */
  function masterRows() {
    return (state.master || {});
  }

  function renderBasisData() {
    const m = masterRows();
    const sub = state.ui.bdSubtab || "ahsp";
    const q = (el("bd-search").value || "").trim().toLowerCase();

    // isi filter kategori sesuai sub-tab
    const sel = el("bd-kategori");
    let rows = [];
    let columns = [];
    let kategoriSet = [];

    if (sub === "ahsp") {
      rows = m.DB_AHSP || [];
      columns = ["kode_ahsp", "tahap", "nama_pekerjaan_awam", "satuan_pekerjaan", "kode_item_bahan", "koefisien"];
      kategoriSet = [];
    } else if (sub === "harga") {
      rows = m.DB_Harga || [];
      columns = ["kode_item", "kategori", "nama_bahan", "satuan_beli", "kapasitas_konversi", "harga_satuan"];
      kategoriSet = Array.from(new Set(rows.map(function (r) { return r.kategori; }))).sort();
    } else if (sub === "merek") {
      rows = m.Katalog_Merek || [];
      columns = ["kode_item_induk", "nama_bahan", "merk", "tipe_seri", "harga_satuan_rp", "kelas"];
      kategoriSet = Array.from(new Set(rows.map(function (r) { return r.kelas; }))).sort();
    } else {
      rows = m.Master_Provinsi || [];
      columns = ["id_provinsi", "provinsi", "pulau", "ikk_bps_2026", "faktor_vs_jatim"];
      kategoriSet = Array.from(new Set(rows.map(function (r) { return r.pulau; }))).sort();
    }

    sel.innerHTML = '<option value="">Semua</option>' + kategoriSet.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + '</option>'; }).join("");
    const kat = (el("bd-kategori").value || "");
    const katKey = sub === "harga" ? "kategori" : (sub === "merek" ? "kelas" : (sub === "provinsi" ? "pulau" : null));

    const filtered = rows.filter(function (r) {
      if (kat && katKey && String(r[katKey]) !== kat) return false;
      if (!q) return true;
      return columns.some(function (c) { return String(r[c] || "").toLowerCase().indexOf(q) !== -1; });
    });

    const numCols = { koefisien: 1, harga_satuan: 1, harga_satuan_rp: 1, kapasitas_konversi: 1, ikk_bps_2026: 1, faktor_vs_jatim: 1 };

    if (!filtered.length) {
      el("bd-table").innerHTML = '<p class="text-muted">Tidak ada data yang cocok.</p>';
      return;
    }
    const limit = 200;
    const shown = filtered.slice(0, limit);
    let html = '<table class="data"><thead><tr>' + columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join("") + '</tr></thead><tbody>';
    shown.forEach(function (r) {
      html += '<tr>' + columns.map(function (c) {
        const v = r[c];
        if (numCols[c]) return '<td class="num">' + num(v, c === "faktor_vs_jatim" ? 4 : 2) + '</td>';
        return '<td>' + esc(v === undefined || v === null ? "" : v) + '</td>';
      }).join("") + '</tr>';
    });
    html += '</tbody></table>';
    if (filtered.length > limit) html += '<p class="fs-small text-muted mt-1">Menampilkan ' + limit + ' dari ' + filtered.length + ' baris.</p>';
    el("bd-table").innerHTML = html;
  }

  /* ================= Tab Arsip Proyek ================= */
  function buildArchiveSnapshot() {
    const m = state.master || {};
    return {
      project: state.project,
      summary: state.summary,
      master: {
        DB_Harga: m.DB_Harga || S.DB_HARGA,
        DB_AHSP: m.DB_AHSP || S.DB_AHSP,
        Master_Provinsi: m.Master_Provinsi || S.MASTER_PROVINSI,
        Katalog_Merek: m.Katalog_Merek || S.KATALOG_MEREK,
        Katalog_Varian: m.Katalog_Varian || S.KATALOG_VARIAN,
        Katalog_Ornamen: m.Katalog_Ornamen || S.KATALOG_ORNAMEN
      },
      field: state.field,
      saved_at: new Date().toISOString()
    };
  }

  function archiveProjectId() { return (state.project.daftar || {}).id_proyek || S.DEFAULT_ID_PROYEK; }

  async function ensureArchiveLoaded(force) {
    if (state.archive.loaded && !force) return;
    const res = await ST.listProjects({});
    state.archive.items = (res && res.ok && res.data && res.data.items) || [];
    state.archive.loaded = true;
  }

  async function renderArsip() {
    const body = el("arsip-subtab-body");
    if (!body) return;
    body.innerHTML = '<p class="text-muted">Memuat arsip…</p>';
    await ensureArchiveLoaded(true);
    renderArsipSubtab();
  }

  function renderArsipSubtab() {
    const body = el("arsip-subtab-body");
    if (!body) return;
    const sub = state.ui.arsipSubtab || "draft";
    if (sub === "draft") renderArsipDraft(body);
    else if (sub === "laporan") renderArsipLaporan(body);
    else renderArsipCancel(body);
  }

  function pdfStatusBadge(pdfStatus) {
    if (pdfStatus === "READY") return '<span class="badge live">READY</span>';
    if (pdfStatus === "FAILED") return '<span class="badge freeze">FAILED</span>';
    return '<span class="badge">PENDING</span>';
  }

  function arBtns(sub, item) {
    const id = esc(item.project_id);
    if (sub === "draft") {
      let h = '<button class="btn btn--sm" data-ar="edit" data-ar-id="' + id + '">Edit</button>' +
        '<button class="btn btn--sm" data-ar="pdf" data-ar-id="' + id + '">Unduh PDF</button>' +
        '<button class="btn btn--sm btn--primary" data-ar="approve" data-ar-id="' + id + '">Setujui</button>' +
        '<button class="btn btn--sm btn--danger" data-ar="cancel" data-ar-id="' + id + '">Hapus</button>';
      if (item.pdf_status === "FAILED") h += '<button class="btn btn--sm" data-ar="regen" data-ar-id="' + id + '">Buat Ulang PDF</button>';
      return h;
    }
    if (sub === "laporan") {
      let h = '<button class="btn btn--sm" data-ar="pdf" data-ar-id="' + id + '">Unduh PDF Final</button>' +
        '<button class="btn btn--sm" data-ar="continue" data-ar-id="' + id + '">Lanjut Kontrol</button>' +
        '<button class="btn btn--sm" data-ar="revision" data-ar-id="' + id + '">Buat Revisi</button>' +
        '<button class="btn btn--sm btn--danger" data-ar="cancel" data-ar-id="' + id + '">Batalkan</button>';
      if (item.pdf_status === "FAILED") h += '<button class="btn btn--sm" data-ar="regen" data-ar-id="' + id + '">Buat Ulang PDF</button>';
      return h;
    }
    return '<button class="btn btn--sm" data-ar="viewpdf" data-ar-id="' + id + '">Lihat PDF</button>' +
      '<button class="btn btn--sm btn--primary" data-ar="restore" data-ar-id="' + id + '">Pulihkan ke Draft</button>';
  }

  function arSearchRow(item) {
    return ' data-name="' + esc(String(item.nama_proyek || "").toLowerCase()) + '" data-kode="' + esc(String(item.kode_proyek || "").toLowerCase()) + '"';
  }

  function renderArsipDraft(body) {
    const items = state.archive.items.filter(function (i) { return String(i.status).toUpperCase() === "DRAFT"; });
    body.innerHTML = '<div class="field-row mb-1">' +
      '<div class="field"><label>Pencarian</label><input type="text" id="ar-search" placeholder="Cari nama / kode…" /></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Kode</th><th>Nama Proyek</th><th>Versi</th><th class="num">Total RAB</th><th>PDF</th><th class="num">Diubah</th><th>Aksi</th></tr></thead><tbody>' +
      (items.length ? items.map(function (item) {
        return '<tr' + arSearchRow(item) + '><td class="num">' + esc(item.kode_proyek || item.project_id) + '</td><td>' + esc(item.nama_proyek) + '</td><td>' + esc(item.versi || ("v" + item.version_num)) + '</td><td class="num">' + rp(item.total_rab) + '</td><td>' + pdfStatusBadge(item.pdf_status) + '</td><td class="num fs-small">' + esc(String(item.updated_at || "").slice(0, 10)) + '</td><td>' + arBtns("draft", item) + '</td></tr>';
      }).join("") : '<tr><td colspan="7" class="text-muted">Belum ada draft.</td></tr>') + '</tbody></table></div>';
    wireArSearch(body);
  }

  function renderArsipLaporan(body) {
    const items = state.archive.items.filter(function (i) { return String(i.status).toUpperCase() === "APPROVED"; });
    body.innerHTML = '<div class="field-row mb-1">' +
      '<div class="field"><label>Pencarian</label><input type="text" id="ar-search" placeholder="Cari nama / kode…" /></div></div>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>Kode</th><th>Nama Proyek</th><th>Versi</th><th class="num">Total RAB</th><th>PDF</th><th>Disetujui</th><th>Aksi</th></tr></thead><tbody>' +
      (items.length ? items.map(function (item) {
        return '<tr' + arSearchRow(item) + '><td class="num">' + esc(item.kode_proyek || item.project_id) + '</td><td>' + esc(item.nama_proyek) + '</td><td>' + esc(item.versi || ("v" + item.version_num)) + '</td><td class="num">' + rp(item.total_rab) + '</td><td>' + pdfStatusBadge(item.pdf_status) + '</td><td class="num fs-small">' + esc(String(item.approved_at || "").slice(0, 10)) + '</td><td>' + arBtns("laporan", item) + '</td></tr>';
      }).join("") : '<tr><td colspan="7" class="text-muted">Belum ada laporan (APPROVED).</td></tr>') + '</tbody></table></div>';
    wireArSearch(body);
  }

  function renderArsipCancel(body) {
    const items = state.archive.items.filter(function (i) { return String(i.status).toUpperCase() === "CANCELLED"; });
    body.innerHTML = '<div class="table-wrap"><table class="data"><thead><tr><th>Kode</th><th>Nama Proyek</th><th>Alasan</th><th class="num">Total RAB</th><th>PDF</th><th>Aksi</th></tr></thead><tbody>' +
      (items.length ? items.map(function (item) {
        return '<tr' + arSearchRow(item) + '><td class="num">' + esc(item.kode_proyek || item.project_id) + '</td><td>' + esc(item.nama_proyek) + '</td><td>' + esc(item.cancel_reason || "-") + '</td><td class="num">' + rp(item.total_rab) + '</td><td>' + pdfStatusBadge(item.pdf_status) + '</td><td>' + arBtns("cancel", item) + '</td></tr>';
      }).join("") : '<tr><td colspan="6" class="text-muted">Tidak ada proyek yang dibatalkan.</td></tr>') + '</tbody></table></div>';
  }

  function wireArSearch(body) {
    const inp = body.querySelector("#ar-search");
    if (inp) inp.addEventListener("input", function () {
      const q = inp.value.trim().toLowerCase();
      body.querySelectorAll("tr[data-name]").forEach(function (tr) {
        const ok = !q || tr.dataset.name.indexOf(q) !== -1 || (tr.dataset.kode || "").indexOf(q) !== -1;
        tr.style.display = ok ? "" : "none";
      });
    });
  }

  async function archiveLoadDoc(id) {
    const res = await ST.getProjectSnapshot({ project_id: id });
    if (!res || !res.ok || !res.data) return { doc: null, snap: null, err: (res && res.message) || "Gagal memuat snapshot" };
    let snap = null;
    try { snap = JSON.parse(res.data.snapshot_json); } catch (e) { snap = null; }
    return { doc: res.data, snap: snap, err: null };
  }

  async function archiveEdit(item) {
    if (state.isDirty) {
      openModal("Pekerjaan Belum Disimpan",
        '<p>Ada perubahan yang belum disimpan. Memuat draft lain akan menimpa pekerjaan aktif.</p>',
        [
          { label: "Batal", onClick: closeModal },
          { label: "Buang Perubahan", class: "btn--danger", onClick: function () { closeModal(); archiveLoadIntoEditor(item.project_id); } }
        ]);
      return;
    }
    await archiveLoadIntoEditor(item.project_id);
  }

  async function archiveLoadIntoEditor(id) {
    const r = await archiveLoadDoc(id);
    if (r.err || !r.snap) { toast(r.err || "Snapshot kosong/rusak", "error"); return; }
    // Pulihkan nilai pajak/overhead/pembulatan beku dari snapshot agar bukan memakai pengaturan global baru
    if (r.snap.summary) {
      const s = r.snap.summary;
      if (s.ppnPersen !== undefined) S.SETTINGS_INDEX["ppn_rate_percent"] = String(s.ppnPersen);
      if (s.overheadPersen !== undefined) S.SETTINGS_INDEX["overhead_percent"] = String(s.overheadPersen);
      if (s.ppnAktif !== undefined) S.SETTINGS_INDEX["ppn_enabled"] = s.ppnAktif ? "true" : "false";
      if (s.roundingRp !== undefined) S.SETTINGS_INDEX["rounding_rp"] = String(s.roundingRp);
    }
    state.project = normalizeProject(r.snap.project);
    if (r.snap.field) state.field = r.snap.field;
    state.draftVersion = parseInt(r.doc.version_num || "0", 10) || 0;
    state.isDirty = false;
    syncProjectToForm();
    recompute();
    showTab("tab-petak");
    toast("Draft dimuat", "success");
  }

  async function archiveSaveDraft() {
    if (state.archiving) return;
    state.archiving = true;
    const btn = el("btn-archive-save");
    if (btn) btn.disabled = true;
    try {
      const snap = buildArchiveSnapshot();
      const version = (state.draftVersion || 0) + 1;
      const payload = {
        project_id: archiveProjectId(),
        kode_proyek: archiveProjectId(),
        nama_proyek: (state.project.daftar || {}).nama_proyek || "",
        versi: "v" + version,
        provinsi_ikk: (state.project.daftar || {}).provinsi || "",
        total_rab: state.summary.grandTotal,
        luas_m2: state.summary.geometry.luasBangunan,
        snapshot_json: JSON.stringify(snap),
        version_num: version,
        idempotency_key: A.generateUUID()
      };
      const res = await ST.saveProjectDraft(payload);
      if (res && res.ok && res.code !== "DUPLICATE") {
        state.draftVersion = version;
        state.isDirty = false;
        toast("Draft tersimpan (" + payload.versi + ")", "success");
        await renderArsip();
      } else if (res && res.code === "DUPLICATE") {
        toast("Draft sudah tersimpan (idempoten)", "success");
      } else if (res && res.code === "STALE_WRITE") {
        toast("Bentrok versi: " + res.message, "error");
        await renderArsip();
      } else {
        toast((res && res.message) || "Gagal menyimpan draft", "error");
      }
    } finally {
      state.archiving = false;
      if (btn) btn.disabled = false;
    }
  }

  async function archiveDownloadPdf(item) {
    const r = await archiveLoadDoc(item.project_id);
    if (r.err || !r.snap) { toast(r.err || "Snapshot kosong", "error"); return; }
    r.snap._meta = { versi: item.versi, version_num: item.version_num, status: item.status };
    try {
      await PP.buildCompleteProjectPdf(r.snap, { mode: "download" });
    } catch (e) { toast("Gagal membuat PDF: " + (e && e.message ? e.message : e), "error"); }
  }

  async function archiveUploadFinalPdf(item) {
    const r = await archiveLoadDoc(item.project_id);
    if (r.err || !r.snap) { toast(r.err || "Snapshot kosong", "error"); return; }
    r.snap._meta = { versi: item.versi, version_num: item.version_num, status: item.status };
    try {
      const base64 = await PP.buildCompleteProjectPdf(r.snap, { mode: "base64" });
      const up = await ST.uploadProjectPdf({ project_id: item.project_id, pdf_base64: base64, pdf_filename: sanitizePdfName(item.nama_proyek) + ".pdf", idempotency_key: A.generateUUID() });
      if (up && up.ok) { toast("PDF final diunggah", "success"); await renderArsip(); }
      else toast((up && up.message) || "Gagal mengunggah PDF", "error");
    } catch (e) { toast("Gagal membuat PDF: " + (e && e.message ? e.message : e), "error"); }
  }

  function sanitizePdfName(name) {
    return String(name || "proyek").replace(/[\\\/:\*\?"<>|]/g, "_").replace(/\s+/g, "_").slice(0, 80);
  }

  function archiveApprove(item) {
    openModal("Setujui Proyek",
      '<p>Total RAB: <strong class="num">' + rp(item.total_rab) + '</strong></p>' +
      '<p class="fs-small text-muted">Proyek akan dikunci ke status APPROVED dan PDF final diunggah ke Drive.</p>' +
      '<div class="field"><label>PIN Admin</label><input id="ar-pin" type="password" /></div>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Setujui & Kunci", class: "btn--primary", onClick: async function () {
          const pin = el("ar-pin").value;
          if (!pin) { toast("PIN admin wajib diisi", "error"); return; }
          closeModal();
          const res = await ST.approveProject({ project_id: item.project_id, admin_pin: pin, idempotency_key: A.generateUUID() });
          if (res && res.ok && res.code !== "DUPLICATE") {
            toast("Proyek disetujui", "success");
            await archiveUploadFinalPdf(item);
            await renderArsip();
          } else if (res && res.code === "DUPLICATE") toast("Sudah disetujui", "success");
          else toast((res && res.message) || "Gagal menyetujui", "error");
        } }
      ]);
  }

  function archiveCancel(item) {
    openModal("Batalkan Proyek",
      '<p class="fs-small text-muted">Alasan pembatalan wajib diisi. Proyek dipindah ke Cancel Proyek (soft-delete).</p>' +
      '<div class="field"><label>Alasan</label><input id="ar-reason" type="text" /></div>' +
      '<div class="field"><label>PIN Admin</label><input id="ar-pin" type="password" /></div>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Batalkan", class: "btn--danger", onClick: async function () {
          const reason = el("ar-reason").value.trim();
          const pin = el("ar-pin").value;
          if (!reason) { toast("Alasan wajib diisi", "error"); return; }
          if (!pin) { toast("PIN admin wajib diisi", "error"); return; }
          closeModal();
          const res = await ST.cancelProject({ project_id: item.project_id, cancel_reason: reason, admin_pin: pin, idempotency_key: A.generateUUID() });
          if (res && res.ok && res.code !== "DUPLICATE") { toast("Proyek dibatalkan", "success"); await renderArsip(); }
          else if (res && res.code === "DUPLICATE") toast("Sudah dibatalkan", "success");
          else toast((res && res.message) || "Gagal membatalkan", "error");
        } }
      ]);
  }

  function archiveRestore(item) {
    openModal("Pulihkan ke Draft",
      '<div class="field"><label>PIN Admin</label><input id="ar-pin" type="password" /></div>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Pulihkan", class: "btn--primary", onClick: async function () {
          const pin = el("ar-pin").value;
          if (!pin) { toast("PIN admin wajib diisi", "error"); return; }
          closeModal();
          const res = await ST.restoreProject({ project_id: item.project_id, admin_pin: pin, idempotency_key: A.generateUUID() });
          if (res && res.ok && res.code !== "DUPLICATE") { toast("Proyek dipulihkan", "success"); await renderArsip(); }
          else if (res && res.code === "DUPLICATE") toast("Sudah dipulihkan", "success");
          else toast((res && res.message) || "Gagal memulihkan", "error");
        } }
      ]);
  }

  async function archiveCreateRevision(item) {
    const r = await archiveLoadDoc(item.project_id);
    if (r.err || !r.snap) { toast(r.err || "Snapshot kosong", "error"); return; }
    const newId = "PRJ-" + Date.now().toString(36).toUpperCase();
    const newVer = (parseInt(item.version_num || "0", 10) || 0) + 1;
    const payload = {
      project_id: newId, kode_proyek: newId,
      nama_proyek: (item.nama_proyek || "") + " (Revisi)",
      versi: "v" + newVer, provinsi_ikk: item.provinsi_ikk || "",
      total_rab: item.total_rab, luas_m2: item.luas_m2,
      snapshot_json: JSON.stringify(r.snap),
      version_num: 1, idempotency_key: A.generateUUID()
    };
    const r2 = await ST.saveProjectDraft(payload);
    if (r2 && r2.ok) { toast("Revisi dibuat sebagai DRAFT baru", "success"); await renderArsip(); }
    else toast((r2 && r2.message) || "Gagal membuat revisi", "error");
  }

  async function handleArAction(action, id) {
    const item = state.archive.items.find(function (x) { return x.project_id === id; });
    if (!item && action !== "continue") { toast("Proyek tidak ditemukan", "error"); return; }
    switch (action) {
      case "edit": await archiveEdit(item); break;
      case "pdf": await archiveDownloadPdf(item); break;
      case "approve": archiveApprove(item); break;
      case "cancel": archiveCancel(item); break;
      case "restore": archiveRestore(item); break;
      case "revision": await archiveCreateRevision(item); break;
      case "regen": await archiveUploadFinalPdf(item); break;
      case "viewpdf": await archiveDownloadPdf(item); break;
      case "continue": showTab("tab-progres"); break;
    }
  }

  /* ================= Field tracking (Tab 04 & 05) ================= */
  function fieldId() { return (state.project.daftar || {}).id_proyek || S.DEFAULT_ID_PROYEK; }
  function fieldBobot() { return FT.computeBobot(state.summary, state.project.modeBanding); }
  function fieldEVM(opts) { return FT.computeEVM(state.summary, state.project.modeBanding, state.field.rapSetting, state.field.progressLogs, state.field.notas, opts); }
  function statusLabel(s) { return s === "Overbudget" ? "Overbudget / Kritis" : s; }

  async function ensureFieldLoaded(force) {
    if (state.fieldLoaded && !force) return;
    const res = await ST.getFieldTrackingData(fieldId());
    if (res && res.ok) {
      const d = res.data || {};
      state.field.schedule = d.schedule || { id_proyek: fieldId(), tgl_mulai: "", durasi_minggu: 16, tahap: {} };
      state.field.rapSetting = d.rapSetting || { faktor_global: 90, batas_waspada: 80, tahap: {} };
      state.field.progressLogs = d.progressLogs || [];
      state.field.notas = d.notas || [];
      state.fieldLoaded = true;
    }
  }

  function isSimulasi() {
    return (state.field.progressLogs || []).some(function (l) { return l.is_simulasi; }) ||
      (state.field.notas || []).some(function (n) { return n.is_simulasi; });
  }

  function photoSrc(obj) {
    if (obj && obj.foto && obj.foto.dataUrl) return obj.foto.dataUrl;
    if (obj && obj.drive_url) return obj.drive_url;
    return "";
  }
  function photoThumb(obj) {
    const src = photoSrc(obj);
    if (!src) return '<span class="thumb na">-</span>';
    return '<img class="thumb" src="' + esc(src) + '" alt="foto" />';
  }

  function syncFieldForm() {
    const sched = state.field.schedule || {};
    el("fp-durasi").value = A.parseIndoNumber(sched.durasi_minggu, 16);
    if (sched.tgl_mulai) el("fp-tgl").value = String(sched.tgl_mulai).slice(0, 10);
    const rs = state.field.rapSetting || {};
    el("fp-faktor").value = A.parseIndoNumber(rs.faktor_global, 90);
  }

  function buildScheduleRapPayload() {
    const durasi = A.parseIndoNumber(el("fp-durasi").value, 16);
    const tgl = el("fp-tgl").value || "";
    const faktorGlobal = A.parseIndoNumber(el("fp-faktor").value, 90);
    const bb = fieldBobot();
    const sched = FT.computeSchedule(state.summary, state.project.modeBanding, durasi);
    const schedTahap = {};
    const rsTahap = {};
    FT.TAHAP_KEYS.forEach(function (t) {
      schedTahap[t] = { minggu_mulai: sched.tahap[t].minggu_mulai, minggu_selesai: sched.tahap[t].minggu_selesai, bobot_rab_persen: bb.bobot[t], target_rap_rp: Math.round(bb.rab[t] * faktorGlobal / 100) };
      const o = (state.field.rapSetting && state.field.rapSetting.tahap && state.field.rapSetting.tahap[t]) || {};
      const faktor = (o.faktor_rap_persen !== undefined && o.faktor_rap_persen !== "") ? A.parseIndoNumber(o.faktor_rap_persen, faktorGlobal) : faktorGlobal;
      rsTahap[t] = { nilai_rab: bb.rab[t], faktor_rap_persen: faktor, target_rap: Math.round(bb.rab[t] * faktor / 100), batas_waspada_persen: o.batas_waspada_persen !== undefined ? o.batas_waspada_persen : 80 };
    });
    return {
      id_proyek: fieldId(),
      schedule: { id_proyek: fieldId(), tgl_mulai: tgl, durasi_minggu: durasi, tahap: schedTahap },
      rapSetting: { faktor_global: faktorGlobal, batas_waspada: 80, tahap: rsTahap }
    };
  }

  async function saveFieldSchedule() {
    const payload = buildScheduleRapPayload();
    const res = await ST.saveScheduleAndRap(payload);
    if (res && res.ok) {
      state.field.schedule = payload.schedule;
      state.field.rapSetting = payload.rapSetting;
    }
    return res;
  }

  /* ---------- Render Tab 04 ---------- */
  function renderProgres() {
    syncFieldForm();
    const bb = fieldBobot();
    const evm = fieldEVM();
    const durasi = A.parseIndoNumber(el("fp-durasi").value, 16);
    const sc = FT.sCurve(durasi);
    const labels = [];
    for (let i = 1; i <= durasi; i++) labels.push(i);
    const showSerapan = el("fp-serapan").checked;
    CR.renderSCurve("chart-s-curve", "scurve", labels, sc.cumulative, FT.realizedOverWeeks(state.field.progressLogs, bb.bobot, durasi), FT.acOverWeeks(state.field.notas, evm.totalRap, durasi), showSerapan);
    const tLabels = [], rabArr = [], rapArr = [], acArr = [];
    FT.TAHAP_KEYS.forEach(function (t) {
      tLabels.push(FT.tahapLabel(t));
      rabArr.push(Math.round(bb.rab[t]));
      rapArr.push(Math.round(evm.rapTahap[t]));
      acArr.push(Math.round(evm.ac[t]));
    });
    CR.renderBarChart("chart-bar", "bar", tLabels, rabArr, rapArr, acArr);
    renderFieldBanner(evm);
    renderSimBanner();
    renderTahapTable(evm, bb);
    renderLogHistory();
  }

  function renderFieldBanner(evm) {
    const t = evm.totals;
    const cls = t.status.toLowerCase();
    el("field-status-banner").innerHTML =
      '<div class="status-banner"><span class="pill ' + cls + '">' + esc(statusLabel(t.status)) + '</span>' +
      '<span>Serapan: <strong class="num">' + num(t.serapan, 1) + '%</strong></span>' +
      '<span>EV: <strong class="num">' + rp(t.ev) + '</strong></span>' +
      '<span>AC: <strong class="num">' + rp(t.ac) + '</strong></span>' +
      '<span>EV−AC: <strong class="num">' + rp(t.ev - t.ac) + '</strong></span>' +
      '<span>Sisa RAP: <strong class="num">' + rp(t.sisa) + '</strong></span></div>';
  }

  function renderSimBanner() {
    el("sim-banner").innerHTML = isSimulasi()
      ? '<div class="sim-banner"><strong>Data simulasi minggu 1-4 aktif.</strong> Tekan "Hapus Simulasi" untuk menghapusnya.</div>'
      : '';
  }

  function renderTahapTable(evm, bb) {
    const rows = FT.TAHAP_KEYS.map(function (t) {
      const cur = evm.progres[t];
      const progBtns = [0, 25, 50, 75, 100].map(function (p) {
        return '<button class="btn btn--sm prog-btn' + (p === cur ? " cur" : "") + '" data-tahap="' + t + '" data-pct="' + p + '">' + p + '%</button>';
      }).join("");
      return '<tr><td>' + FT.tahapLabel(t) + '</td>' +
        '<td class="num">' + rp(bb.rab[t]) + '</td>' +
        '<td class="num">' + num(bb.bobot[t], 1) + '%</td>' +
        '<td class="num">' + rp(evm.rapTahap[t]) + '</td>' +
        '<td class="num">' + num(evm.progres[t], 0) + '%</td>' +
        '<td class="num">' + rp(evm.ev[t]) + '</td>' +
        '<td class="num">' + rp(evm.ac[t]) + '</td>' +
        '<td class="num">' + num(evm.serapan[t], 1) + '%</td>' +
        '<td><span class="status-badge ' + evm.status[t].toLowerCase() + '">' + esc(statusLabel(evm.status[t])) + '</span></td>' +
        '<td><div class="prog-btns">' + progBtns + '</div></td></tr>';
    }).join("");
    el("tbl-tahap-wrap").innerHTML = '<table class="data"><thead><tr><th>Tahap</th><th class="num">RAB</th><th class="num">Bobot</th><th class="num">RAP</th><th class="num">Progres</th><th class="num">EV</th><th class="num">AC</th><th class="num">Serapan</th><th>Status</th><th>Progres Cepat</th></tr></thead><tbody>' + rows + '</tbody></table>';
    el("tbl-tahap-wrap").querySelectorAll(".prog-btn").forEach(function (b) {
      b.addEventListener("click", function () { openProgressModal(A.parseIndoNumber(b.dataset.tahap, 1), A.parseIndoNumber(b.dataset.pct, 0)); });
    });
  }

  function renderLogHistory() {
    const logs = state.field.progressLogs.slice().sort(function (a, b) { return A.parseIndoNumber(b.minggu_ke, 0) - A.parseIndoNumber(a.minggu_ke, 0); });
    if (!logs.length) { el("log-history").innerHTML = '<p class="text-muted">Belum ada log progres.</p>'; return; }
    el("log-history").innerHTML = '<table class="data"><thead><tr><th>Minggu</th><th>Tahap</th><th class="num">Lama</th><th class="num">Baru</th><th>Pelapor</th><th>Catatan</th><th>Foto</th></tr></thead><tbody>' +
      logs.map(function (l) {
        return '<tr><td class="num">' + num(l.minggu_ke, 0) + '</td><td>' + FT.tahapLabel(A.parseIndoNumber(l.tahap, 0)) + '</td><td class="num">' + num(l.progres_lama, 0) + '%</td><td class="num">' + num(l.progres_baru, 0) + '%</td><td>' + esc(l.pelapor || "") + '</td><td>' + esc(l.catatan || "") + '</td><td>' + photoThumb(l) + '</td></tr>';
      }).join("") + '</tbody></table>';
    el("log-history").querySelectorAll("img.thumb").forEach(function (im) { im.addEventListener("click", function () { showLightbox(im.src); }); });
  }

  /* ---------- Render Tab 05 ---------- */
  function renderNota() {
    syncFieldForm();
    populateNotaSelects();
    renderRapOverride(fieldBobot());
    renderNotaTable();
    renderQueueBadge();
  }

  function populateNotaSelects() {
    const items = state.summary.bom.list.slice().sort(function (a, b) { return String(a.kode_item).localeCompare(String(b.kode_item)); });
    el("nt-kode").innerHTML = '<option value="NON-BOM">Item Non-BoM</option>' +
      items.map(function (it) { return '<option value="' + esc(it.kode_item) + '">' + esc(it.kode_item) + ' — ' + esc(it.nama_bahan) + '</option>'; }).join("");
    el("nt-tahap").innerHTML = FT.TAHAP_KEYS.map(function (t) { return '<option value="' + t + '">' + FT.tahapLabel(t) + '</option>'; }).join("");
  }

  function renderRapOverride(bb) {
    const rs = state.field.rapSetting || { tahap: {} };
    const globalFaktor = A.parseIndoNumber(el("fp-faktor") ? el("fp-faktor").value : rs.faktor_global, 90);
    el("rap-override").innerHTML = '<table class="data"><thead><tr><th>Tahap</th><th class="num">RAB</th><th>Faktor %</th><th class="num">Target RAP</th></tr></thead><tbody>' +
      FT.TAHAP_KEYS.map(function (t) {
        const o = (rs.tahap && rs.tahap[t]) || {};
        const cur = (o.faktor_rap_persen !== undefined && o.faktor_rap_persen !== "") ? o.faktor_rap_persen : "";
        const faktor = cur === "" ? globalFaktor : A.parseIndoNumber(cur, globalFaktor);
        return '<tr><td>' + FT.tahapLabel(t) + '</td><td class="num">' + rp(bb.rab[t]) + '</td>' +
          '<td><input class="rap-faktor" data-tahap="' + t + '" type="number" min="1" max="150" value="' + esc(cur) + '" placeholder="' + globalFaktor + '" style="width:80px" /></td>' +
          '<td class="num">' + rp(bb.rab[t] * faktor / 100) + '</td></tr>';
      }).join("") + '</tbody></table>';
    el("rap-override").querySelectorAll(".rap-faktor").forEach(function (inp) {
      inp.addEventListener("change", function () {
        const t = A.parseIndoNumber(inp.dataset.tahap, 1);
        if (!state.field.rapSetting.tahap) state.field.rapSetting.tahap = {};
        state.field.rapSetting.tahap[t] = state.field.rapSetting.tahap[t] || {};
        state.field.rapSetting.tahap[t].faktor_rap_persen = inp.value === "" ? "" : A.parseIndoNumber(inp.value, 90);
        saveFieldSchedule().then(function () { renderProgres(); });
      });
    });
  }

  function renderNotaTable() {
    const notas = state.field.notas.slice().sort(function (a, b) { return A.parseIndoNumber(b.minggu_ke, 0) - A.parseIndoNumber(a.minggu_ke, 0); });
    if (!notas.length) { el("tbl-nota-wrap").innerHTML = '<p class="text-muted">Belum ada nota belanja.</p>'; return; }
    el("tbl-nota-wrap").innerHTML = '<table class="data"><thead><tr><th>Minggu</th><th>Tahap</th><th>Item</th><th>Vendor</th><th class="num">Total</th><th>Bayar</th><th>Status</th><th>Foto</th><th></th></tr></thead><tbody>' +
      notas.map(function (n) {
        const voided = String(n.status_aktif) === "VOID";
        return '<tr class="' + (voided ? "text-muted" : "") + '">' +
          '<td class="num">' + num(n.minggu_ke, 0) + '</td>' +
          '<td>' + FT.tahapLabel(A.parseIndoNumber(n.tahap, 0)) + '</td>' +
          '<td>' + esc(n.nama_item || "") + '</td>' +
          '<td>' + esc(n.vendor_toko || "") + '</td>' +
          '<td class="num">' + rp(n.total_nota) + '</td>' +
          '<td>' + esc(n.status_bayar || "") + '</td>' +
          '<td>' + (voided ? '<span class="badge">VOID</span>' : esc(n.status_aktif || "aktif")) + '</td>' +
          '<td>' + photoThumb(n) + '</td>' +
          '<td>' + (voided ? '' : '<button class="btn btn--sm btn--danger" data-void="' + esc(n.client_tx_id || n.id_nota) + '">Void</button>') + '</td></tr>';
      }).join("") + '</tbody></table>';
    el("tbl-nota-wrap").querySelectorAll("[data-void]").forEach(function (b) { b.addEventListener("click", function () { openVoidModal(b.dataset.void); }); });
    el("tbl-nota-wrap").querySelectorAll("img.thumb").forEach(function (im) { im.addEventListener("click", function () { showLightbox(im.src); }); });
  }

  async function renderQueueBadge() {
    const n = await IU.queueCount();
    el("queue-badge").textContent = n > 0 ? ("Antrean offline: " + n) : "";
  }

  /* ---------- Aksi progres ---------- */
  function openProgressModal(tahap, pct) {
    const evm = fieldEVM();
    const current = evm.progres[tahap];
    const fotoWajib = pct >= 100 || pct < current;
    const sched = FT.computeSchedule(state.summary, state.project.modeBanding, A.parseIndoNumber(el("fp-durasi").value, 16));
    const mingguAuto = (sched.tahap[tahap] && sched.tahap[tahap].minggu_mulai) || 1;
    openModal("Progres " + FT.tahapLabel(tahap) + " → " + pct + "%",
      '<p class="fs-small">Lama <strong class="num">' + current + '%</strong> → baru <strong class="num">' + pct + '%</strong></p>' +
      '<div class="field-row">' +
      '<div class="field"><label>Minggu ke-</label><input id="pg-minggu" type="number" min="1" value="' + mingguAuto + '" /></div>' +
      '<div class="field"><label>Pelapor</label><input id="pg-pelapor" type="text" value="Mandor" /></div></div>' +
      '<div class="field"><label>Catatan</label><input id="pg-catatan" type="text" /></div>' +
      '<div class="field"><label>Foto ' + (fotoWajib ? "(wajib)" : "(opsional)") + '</label><input id="pg-foto" type="file" accept="image/jpeg,image/png,image/webp" /></div>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Simpan", class: "btn--primary", onClick: function () { submitProgress(tahap, pct, current, fotoWajib); } }
      ]);
  }

  async function submitProgress(tahap, pct, current, fotoWajib) {
    const minggu = A.parseIndoNumber(el("pg-minggu").value, 1);
    const pelapor = el("pg-pelapor").value.trim() || "Mandor";
    const catatan = el("pg-catatan").value.trim();
    const fi = el("pg-foto");
    let foto = null;
    if (fi && fi.files && fi.files[0]) {
      try { const c = await IU.compressImage(fi.files[0]); foto = { dataUrl: c.dataUrl, mime: c.mime }; }
      catch (e) { toast(e.message, "error"); return; }
    } else if (fotoWajib) {
      toast("Foto wajib untuk progres 100% atau koreksi turun", "error");
      return;
    }
    const payload = {
      id_proyek: fieldId(),
      client_tx_id: A.generateUUID(),
      id_log: "LOG-" + Date.now().toString(36).toUpperCase(),
      tanggal: new Date().toISOString(),
      minggu_ke: minggu,
      tahap: tahap,
      nama_pekerjaan: FT.tahapLabel(tahap),
      bobot_persen: fieldBobot().bobot[tahap],
      progres_lama: current,
      progres_baru: pct,
      pelapor: pelapor,
      catatan: catatan,
      foto: foto
    };
    const res = await ST.recordProgressUpdate(payload);
    if (res && res.ok) {
      closeModal();
      await ensureFieldLoaded(true);
      renderProgres();
      toast("Progres tercatat", "success");
    } else {
      toast((res && res.message) || "Gagal mencatat progres", "error");
    }
  }

  /* ---------- Aksi nota ---------- */
  async function submitNota(e) {
    if (e) e.preventDefault();
    const kode = el("nt-kode").value;
    const tahap = A.parseIndoNumber(el("nt-tahap").value, 1);
    const nama = el("nt-nama").value.trim();
    const volume = A.parseIndoNumber(el("nt-volume").value, 0);
    const harga = A.parseIndoNumber(el("nt-harga").value, 0);
    const override = el("nt-override").value === "1";
    const total = override ? A.parseIndoNumber(el("nt-total").value, 0) : volume * harga;
    if (!nama) { toast("Nama item wajib diisi", "error"); return; }
    if (total <= 0) { toast("Total nota harus > 0", "error"); return; }
    let foto = null;
    const fi = el("nt-foto");
    if (fi && fi.files && fi.files[0]) {
      try { const c = await IU.compressImage(fi.files[0]); foto = { dataUrl: c.dataUrl, mime: c.mime }; }
      catch (err) { toast(err.message, "error"); return; }
    }
    const payload = {
      id_proyek: fieldId(),
      client_tx_id: A.generateUUID(),
      id_nota: "NOTA-" + Date.now().toString(36).toUpperCase(),
      tanggal: el("nt-tanggal").value || new Date().toISOString(),
      minggu_ke: A.parseIndoNumber(el("nt-minggu").value, 1),
      tahap: tahap,
      kategori_biaya: "Material",
      kode_item_bom: kode === "NON-BOM" ? "" : kode,
      nama_item: nama,
      vendor_toko: el("nt-vendor").value.trim(),
      volume_riil: volume,
      satuan: el("nt-satuan").value.trim(),
      harga_satuan_riil: harga,
      total_nota: total,
      metode_bayar: el("nt-metode").value,
      status_bayar: el("nt-bayar").value,
      pelapor: el("nt-pelapor").value.trim() || "Logistik",
      catatan: el("nt-catatan").value.trim(),
      foto: foto
    };
    const res = await ST.recordExpenseReceipt(payload);
    if (res && res.ok) {
      if (res.code === "DUPLICATE") toast("Nota sudah ada (idempoten)", "success");
      else {
        resetNotaForm();
        await ensureFieldLoaded(true);
        renderNota();
        renderProgres();
        toast("Nota tersimpan", "success");
      }
    } else if (res && (res.code === "NETWORK_ERROR" || res.code === "GAS_ERROR" || res.code === "LOCK_TIMEOUT" || res.code === "PARSE_ERROR")) {
      try {
        await IU.queuePut({ client_tx_id: payload.client_tx_id, action: "recordExpenseReceipt", payload: payload });
        resetNotaForm();
        renderQueueBadge();
        toast("Offline: nota diantrekan", "success");
      } catch (qerr) { toast("Gagal mengantrekan: " + qerr.message, "error"); }
    } else {
      toast((res && res.message) || "Gagal menyimpan nota", "error");
    }
  }

  function resetNotaForm() {
    el("nt-nama").value = ""; el("nt-vendor").value = ""; el("nt-volume").value = ""; el("nt-satuan").value = "";
    el("nt-harga").value = ""; el("nt-total").value = ""; el("nt-catatan").value = ""; el("nt-foto").value = "";
  }

  function autofillNotaItem() {
    const kode = el("nt-kode").value;
    if (kode === "NON-BOM") { el("nt-nama").value = ""; el("nt-satuan").value = ""; el("nt-harga").value = ""; return; }
    const it = S.HARGA_INDEX[kode];
    if (it) {
      el("nt-nama").value = it.nama_bahan;
      el("nt-satuan").value = it.satuan_beli;
      el("nt-harga").value = Math.round(it.harga_satuan);
    }
  }

  function openVoidModal(txId) {
    openModal("Void Nota",
      '<p class="fs-small">Alasan void wajib diisi:</p><div class="field"><input id="void-alasan" type="text" /></div>',
      [
        { label: "Batal", onClick: closeModal },
        { label: "Void", class: "btn--danger", onClick: function () {
            const alasan = el("void-alasan").value.trim();
            if (!alasan) { toast("Alasan wajib diisi", "error"); return; }
            ST.voidExpenseReceipt({ id_proyek: fieldId(), client_tx_id: txId, alasan: alasan }).then(function (res) {
              if (res && res.ok) { closeModal(); ensureFieldLoaded(true).then(function () { renderNota(); renderProgres(); toast("Nota di-void", "success"); }); }
              else toast((res && res.message) || "Gagal void", "error");
            });
          } }
      ]);
  }

  function showLightbox(src) {
    el("lightbox-img").src = src;
    el("lightbox").classList.add("open");
  }
  function closeLightbox() { el("lightbox").classList.remove("open"); }

  /* ---------- Simulasi & antrean ---------- */
  async function loadSim() {
    const seed = S.buildFieldSeed(state.summary, fieldId());
    el("fp-durasi").value = seed.schedule.durasi_minggu;
    if (seed.schedule.tgl_mulai) el("fp-tgl").value = String(seed.schedule.tgl_mulai).slice(0, 10);
    await saveFieldSchedule();
    for (let i = 0; i < seed.progressLogs.length; i++) await ST.recordProgressUpdate(seed.progressLogs[i]);
    for (let j = 0; j < seed.notas.length; j++) await ST.recordExpenseReceipt(seed.notas[j]);
    await ensureFieldLoaded(true);
    renderProgres();
    toast("Simulasi minggu 1-4 dimuat", "success");
  }

  async function delSim() {
    const res = await ST.call("clearFieldSimulation", { id_proyek: fieldId() });
    if (res && res.ok) {
      await ensureFieldLoaded(true);
      renderProgres();
      toast("Simulasi dihapus", "success");
    } else {
      toast((res && res.message) || "Gagal menghapus simulasi", "error");
    }
  }

  async function sendQueue() {
    const items = await IU.queueGetAll();
    if (!items.length) { toast("Antrean kosong", "success"); return; }
    let sent = 0, failed = 0;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const res = await ST.call(item.action, item.payload);
      if (res && res.ok) { try { await IU.queueRemove(item.client_tx_id); } catch (e) { /* abaikan */ } sent++; }
      else failed++;
    }
    await ensureFieldLoaded(true);
    renderNota(); renderProgres(); renderQueueBadge();
    toast("Antrean: " + sent + " terkirim, " + failed + " gagal", failed ? "error" : "success");
  }

  async function openProgresTab() { await ensureFieldLoaded(); renderProgres(); }
  async function openNotaTab() { await ensureFieldLoaded(); renderNota(); }

  /* ================= Boot ================= */
  document.addEventListener("DOMContentLoaded", init);

  global.App = {
    state: state,
    init: init,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    recompute: recompute,
    reloadMaster: reloadMaster
  };
})(window);
