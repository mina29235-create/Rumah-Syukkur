/* ============================================================
 * pdf-printer.js — Cetak PDF vektor via window.print().
 * - Modal opsi cetak (kertas, mode, checkbox bagian).
 * - Clone <svg> aktif ke #print-root (vektor tajam).
 * - Snapshot 3D: render 1 frame -> toDataURL -> img.decode().
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;
  const CE = global.CalcEngine;
  const SV = global.SvgRenderer;
  const TV = global.ThreeViewer;
  const FT = global.FieldTracker;
  const CR = global.ChartRenderer;

  function esc(s) { return A.escapeHtml(s); }
  function num(v, d) { return A.formatNumber(v, d === undefined ? 2 : d); }
  function rp(v) { return A.formatRp(v); }
  function toast(msg, type) { if (global.App && global.App.toast) global.App.toast(msg, type); }

  const PAPER_SIZES = { "A4": "A4 portrait", "F4": "215mm 330mm" };

  /* ================= Totals berdasarkan mode ================= */
  function computeTotals(summary, withOrnamen) {
    const ppn = A.parseIndoNumber(summary.ppnPersen, 11) / 100;
    const ornamen = withOrnamen ? summary.subtotalOrnamen : 0;
    const dasar = summary.subtotalTahap18 + ornamen + summary.subtotalUtilitas + summary.overheadRp;
    const ppnRp = summary.ppnAktif ? dasar * ppn : 0;
    return {
      subtotalTahap18: summary.subtotalTahap18,
      ornamen: ornamen,
      utilitas: summary.subtotalUtilitas,
      overheadRp: summary.overheadRp,
      ppnRp: ppnRp,
      grandTotal: dasar + ppnRp
    };
  }

  /* ================= Clone SVG / fallback render ================= */
  function svgMarkup(containerId, renderFn) {
    const el = document.getElementById(containerId);
    if (el) {
      const svg = el.querySelector("svg");
      if (svg) return svg.outerHTML;
    }
    return renderFn();
  }

  /* ================= Build konten print ================= */
  function buildContent(project, summary, field, opts, img3d, imgKurva) {
    const t = computeTotals(summary, opts.mode === "Lengkap");
    const daftar = project.daftar || {};
    const dateStr = new Date().toLocaleDateString("id-ID", { year: "numeric", month: "long", day: "numeric" });
    const te = (global.ThemeEngine && global.ThemeEngine.get) ? global.ThemeEngine.get.bind(global.ThemeEngine) : function (k, fb) { return fb; };
    const appName = te("app_name", "Kalkulator RAB & Kontrol Proyek");
    const orgName = te("org_name", "");
    const orgAddress = te("org_address", "");
    const watermark = te("draft_watermark_text", "DRAFT");

    let html = "";
    if (String(daftar.status_proyek) === "Draft" && watermark) {
      html += '<div class="watermark">' + esc(watermark) + '</div>';
    }
    html += '<div class="print-section print-header">';
    html += '<h1>' + esc(appName) + '</h1>';
    if (orgName) html += '<p>' + esc(orgName) + (orgAddress ? ' — ' + esc(orgAddress) : '') + '</p>';
    html += '<h2>' + esc(daftar.nama_proyek || "Proyek") + '</h2>';
    html += '<p>Provinsi: ' + esc(daftar.provinsi || "-") + ' · Status: ' + esc(daftar.status_proyek || "Draft") +
      ' · Tanggal: ' + esc(dateStr) + ' · Mode: ' + esc(opts.mode) + '</p>';
    html += '</div>';

    if (opts.ringkasan) {
      html += '<div class="print-section"><h3>Ringkasan RAB</h3><table><thead><tr><th>Tahap</th><th class="num">Biaya</th></tr></thead><tbody>';
      for (let i = 1; i <= 8; i++) {
        html += '<tr><td>Tahap ' + i + '</td><td class="num">' + rp(summary.bom.tahapCost[i] || 0) + '</td></tr>';
      }
      html += '<tr><td>Tahap 9 — Ornamen</td><td class="num">' + rp(t.ornamen) + '</td></tr>';
      html += '<tr><td>Utilitas &amp; MEP</td><td class="num">' + rp(t.utilitas) + '</td></tr>';
      html += '<tr><td>Overhead</td><td class="num">' + rp(t.overheadRp) + '</td></tr>';
      html += '<tr><td>PPN ' + num(summary.ppnPersen, 0) + '%</td><td class="num">' + rp(t.ppnRp) + '</td></tr>';
      html += '<tr class="total-row"><td>Grand Total</td><td class="num">' + rp(t.grandTotal) + '</td></tr>';
      html += '</tbody></table>';
      html += '<p class="fs-small">Biaya / m2: <strong>' + rp(safeDivide(t.grandTotal, summary.geometry.luasBangunan, 0)) + '</strong></p></div>';
    }

    if (opts.svg) {
      html += '<div class="print-section"><h3>Gambar 2D (SVG Vektor)</h3>';
      html += '<figure>' + svgMarkup("svg-gridas", function () { return SV.renderGridAs(project, summary.geometry, {}); }) + '</figure>';
      html += '<figure>' + svgMarkup("svg-potongan", function () { return SV.renderPotongan(project, summary.geometry, {}); }) + '</figure>';
      html += '</div>';
      html += '<div class="print-section">';
      html += '<figure>' + svgMarkup("svg-denah-ruangan", function () { return SV.renderDenahRuangan(project, 1); }) + '</figure>';
      html += '<figure>' + svgMarkup("svg-tampak-depan", function () { return SV.renderTampakDepan(project, summary.geometry); }) + '</figure>';
      html += '</div>';
    }

    if (opts.snapshot3d && img3d) {
      html += '<div class="print-section"><h3>Snapshot 3D</h3><figure><img src="' + img3d + '" alt="Snapshot 3D" style="max-width:100%;" /></figure></div>';
    }

    if (opts.ruangan) {
      html += '<div class="print-section"><h3>Ruangan &amp; Ornamen</h3><table><thead><tr><th>Nama</th><th>Lt</th><th class="num">P (m)</th><th class="num">L (m)</th><th class="num">Luas</th><th>Lantai</th><th>Plafon</th></tr></thead><tbody>';
      (project.ruangan || []).forEach(function (r) {
        html += '<tr><td>' + esc(r.nama_ruang) + '</td><td>' + num(r.lantai, 0) + '</td><td class="num">' + num(r.panjang, 1) + '</td><td class="num">' + num(r.lebar, 1) + '</td><td class="num">' + num(A.parseIndoNumber(r.panjang, 0) * A.parseIndoNumber(r.lebar, 0), 2) + '</td><td>' + esc(r.varian_lantai) + '</td><td>' + esc(r.varian_plafon) + '</td></tr>';
      });
      html += '</tbody></table>';
      const orn = (project.ornamen || []).filter(function (o) { return o.is_aktif; });
      if (orn.length) {
        html += '<h4>Ornamen Aktif</h4><table><thead><tr><th>Item</th><th>Zona</th><th class="num">Volume</th><th class="num">Biaya</th></tr></thead><tbody>';
        orn.forEach(function (o) {
          html += '<tr><td>' + esc(o.nama_item) + '</td><td>' + esc(o.zona) + '</td><td class="num">' + num(o.volume, 2) + '</td><td class="num">' + rp(A.parseIndoNumber(o.volume, 0) * A.parseIndoNumber(o.harga_satuan, 0)) + '</td></tr>';
        });
        html += '</tbody></table>';
      }
      html += '</div>';
    }

    if (opts.bom) {
      const list = summary.bom.list.slice().sort(function (a, b) { return b.cost - a.cost; });
      html += '<div class="print-section"><h3>BoM &amp; HOK</h3><table><thead><tr><th>Kode</th><th>Nama</th><th>Kategori</th><th class="num">Kebutuhan</th><th class="num">Biaya</th></tr></thead><tbody>';
      list.forEach(function (it) {
        const disp = CE.displayInfo(it.kode_item, it.qty);
        html += '<tr><td class="num">' + esc(it.kode_item) + '</td><td>' + esc(it.nama_bahan) + '</td><td>' + esc(it.kategori) + '</td><td class="num">' + esc(disp.text) + '</td><td class="num">' + rp(it.cost) + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }

    if (opts.kurva && field) {
      const evm = FT.computeEVM(summary, opts.mode, field.rapSetting, field.progressLogs, field.notas);
      const stLabel = function (s) { return s === "Overbudget" ? "Overbudget / Kritis" : s; };
      html += '<div class="print-section"><h3>Kurva S &amp; Kontrol Biaya</h3>';
      if (imgKurva) html += '<figure><img src="' + imgKurva + '" alt="Kurva S" style="max-width:100%;" /></figure>';
      html += '<table><thead><tr><th>Tahap</th><th class="num">RAB</th><th class="num">RAP</th><th class="num">AC</th><th class="num">Serapan</th><th>Status</th></tr></thead><tbody>';
      FT.TAHAP_KEYS.forEach(function (t) {
        html += '<tr><td>' + FT.tahapLabel(t) + '</td><td class="num">' + rp(evm.rabTahap[t]) + '</td><td class="num">' + rp(evm.rapTahap[t]) + '</td><td class="num">' + rp(evm.ac[t]) + '</td><td class="num">' + num(evm.serapan[t], 1) + '%</td><td>' + esc(stLabel(evm.status[t])) + '</td></tr>';
      });
      html += '<tr class="total-row"><td>Total</td><td class="num">' + rp(evm.totalRab) + '</td><td class="num">' + rp(evm.totalRap) + '</td><td class="num">' + rp(evm.totals.ac) + '</td><td class="num">' + num(evm.totals.serapan, 1) + '%</td><td>' + esc(stLabel(evm.totals.status)) + '</td></tr>';
      html += '</tbody></table></div>';
    }

    if (opts.ttd) {
      const sgn = (global.ThemeEngine && global.ThemeEngine.signers) ? global.ThemeEngine.signers() : { prepared: "", checked: "", approved: "" };
      html += '<div class="print-section signature-block"><h3>Blok Tanda Tangan</h3>';
      html += '<div style="display:flex;gap:24px;margin-top:40px;">';
      [
        { role: "Dibuat oleh", name: sgn.prepared },
        { role: "Diperiksa oleh", name: sgn.checked },
        { role: "Disetujui oleh", name: sgn.approved }
      ].forEach(function (s) {
        html += '<div style="flex:1;text-align:center;">' +
          '<div style="height:70px;"></div>' +
          '<div style="border-top:1px solid #1c1c1c;padding-top:6px;">(' + esc(s.role) + ')</div>' +
          (s.name ? '<div class="fs-small" style="margin-top:2px;">' + esc(s.name) + '</div>' : '<div class="fs-small" style="margin-top:4px;">Nama &amp; Tanggal</div>') +
          '</div>';
      });
      html += '</div></div>';
    }

    return html;
  }

  function injectPageStyle(paper) {
    let style = document.getElementById("print-page-style");
    if (!style) { style = document.createElement("style"); style.id = "print-page-style"; document.head.appendChild(style); }
    style.textContent = "@page { size: " + (PAPER_SIZES[paper] || "A4 portrait") + "; margin: 12mm; }";
  }

  /* ================= Modal opsi cetak ================= */
  function open(project, summary, field) {
    const body =
      '<div class="field"><label>Ukuran Kertas</label><select id="pr-paper"><option value="A4">A4 Portrait</option><option value="F4">F4 (215x330 mm) Portrait</option></select></div>' +
      '<div class="field"><label>Mode Anggaran</label><select id="pr-mode"><option>Lengkap dengan Ornamen</option><option>Tanpa Ornamen</option></select></div>' +
      '<div class="field"><label>Bagian yang Dicetak</label>' +
      ['ringkasan', 'svg', 'snapshot3d', 'ruangan', 'bom', 'kurva', 'ttd'].map(function (k, i) {
        const labels = { ringkasan: "Ringkasan", svg: "Gambar 2D SVG", snapshot3d: "Snapshot 3D", ruangan: "Ruangan & Ornamen", bom: "BoM & HOK", kurva: "Kurva S & Kontrol Biaya", ttd: "Blok Tanda Tangan" };
        return '<label class="ornamen-item"><input type="checkbox" id="pr-' + k + '"' + (k === "ttd" ? "" : " checked") + ' /><div class="ornamen-item__name">' + labels[k] + '</div></label>';
      }).join("") + '</div>';

    global.App.openModal("Cetak PDF", body, [
      { label: "Batal", onClick: function () { global.App.closeModal(); } },
      { label: "Cetak", class: "btn--primary", onClick: function () { readAndPrint(project, summary, field); } }
    ]);
  }

  function readAndPrint(project, summary, field) {
    const opts = {
      paper: document.getElementById("pr-paper").value,
      mode: document.getElementById("pr-mode").value,
      ringkasan: document.getElementById("pr-ringkasan").checked,
      svg: document.getElementById("pr-svg").checked,
      snapshot3d: document.getElementById("pr-snapshot3d").checked,
      ruangan: document.getElementById("pr-ruangan").checked,
      bom: document.getElementById("pr-bom").checked,
      kurva: document.getElementById("pr-kurva").checked,
      ttd: document.getElementById("pr-ttd").checked
    };
    global.App.closeModal();
    doPrint(project, summary, field, opts);
  }

  async function doPrint(project, summary, field, opts) {
    let img3d = null;
    if (opts.snapshot3d) {
      try {
        img3d = await TV.capture("massa", project, summary);
      } catch (e) {
        toast("Snapshot 3D gagal (" + (e && e.message) + "); dilewati", "error");
      }
    }
    let imgKurva = null;
    if (opts.kurva) {
      try { imgKurva = CR.captureChartDataUrl("scurve"); } catch (e) { imgKurva = null; }
    }
    const root = document.getElementById("print-root");
    if (!root) return;
    root.innerHTML = buildContent(project, summary, field, opts, img3d, imgKurva);
    injectPageStyle(opts.paper);

    // Tunggu semua <img> ter-decode sebelum print
    const imgs = root.querySelectorAll("img");
    const decodes = [];
    imgs.forEach(function (img) {
      if (img.decode) decodes.push(img.decode().catch(function () { /* abaikan */ }));
    });
    await Promise.all(decodes);
    global.setTimeout(function () { global.window.print(); }, 50);
  }

  function initAfterprint() {
    global.window.addEventListener("afterprint", function () {
      const root = document.getElementById("print-root");
      if (root) root.innerHTML = "";
    });
  }

  if (global.document && global.window && typeof global.window.addEventListener === "function") {
    initAfterprint();
  }

  /* ================= PDF Pra-Desain (ringkasan parameter + 2D + 3D) ================= */
  function printPraDesain(project, summary, img3d) {
    const root = document.getElementById("print-root");
    if (!root) return;
    const g = project.grid || {};
    const daftar = project.daftar || {};
    const te = (global.ThemeEngine && global.ThemeEngine.get) ? global.ThemeEngine.get.bind(global.ThemeEngine) : function (k, fb) { return fb; };
    const appName = te("app_name", "Kalkulator RAB & Kontrol Proyek");
    const orgName = te("org_name", "");
    const orgAddress = te("org_address", "");
    const sgn = (global.ThemeEngine && global.ThemeEngine.signers) ? global.ThemeEngine.signers() : { prepared: "", checked: "", approved: "" };

    const gridas = svgMarkup("svg-gridas", function () { return SV.renderGridAs(project, summary.geometry, {}); });
    const potongan = svgMarkup("svg-potongan", function () { return SV.renderPotongan(project, summary.geometry, {}); });

    let html = '<div class="print-section print-header"><h1>' + esc(appName) + '</h1>';
    if (orgName) html += '<p>' + esc(orgName) + (orgAddress ? ' — ' + esc(orgAddress) : '') + '</p>';
    html += '<h2>' + esc(daftar.nama_proyek || "Proyek") + '</h2></div>';

    const params = [
      ["Panjang P", g.panjang_P + " m"], ["Lebar L", g.lebar_L + " m"], ["Jarak bp", g.jarak_bp + " m"],
      ["Grid As", g.grid_X + " x " + g.grid_Y], ["Jumlah Lantai", g.jumlah_lantai],
      ["Tinggi Dinding", g.tinggi_dinding + " m"], ["Kedalaman Galian", g.kedalaman_galian + " m"],
      ["Material Dinding", g.material_dinding], ["Model Atap", g.model_atap],
      ["Lapis Cat", g.lapis_cat], ["Sealer", (g.sealer_aktif !== false ? "Ya" : "Tidak")]
    ];
    html += '<div class="print-section"><h3>Ringkasan Parameter</h3><table><thead><tr><th>Parameter</th><th class="num">Nilai</th></tr></thead><tbody>';
    params.forEach(function (p) { html += '<tr><td>' + esc(p[0]) + '</td><td class="num">' + esc(String(p[1])) + '</td></tr>'; });
    html += '</tbody></table></div>';

    html += '<div class="print-section"><h3>Denah Garis &amp; Grid As</h3><figure>' + gridas + '</figure></div>';
    html += '<div class="print-section"><h3>Potongan Vertikal Pondasi</h3><figure>' + potongan + '</figure></div>';
    if (img3d) html += '<div class="print-section"><h3>Pratinjau 3D</h3><figure><img src="' + img3d + '" alt="3D" style="max-width:100%" /></figure></div>';

    html += '<div class="print-section signature-block"><div style="display:flex;gap:24px;margin-top:40px;">' +
      [{ role: "Dibuat oleh", name: sgn.prepared }, { role: "Diperiksa oleh", name: sgn.checked }, { role: "Disetujui oleh", name: sgn.approved }]
        .map(function (s) { return '<div style="flex:1;text-align:center;"><div style="height:60px;"></div><div style="border-top:1px solid #1c1c1c;padding-top:6px;">(' + esc(s.role) + ')</div>' + (s.name ? '<div class="fs-small" style="margin-top:2px;">' + esc(s.name) + '</div>' : '') + '</div>'; }).join("") +
      '</div></div>';

    root.innerHTML = html;
    injectPageStyle(te("default_paper_size", "A4"));
    const imgs = root.querySelectorAll("img");
    const decodes = [];
    imgs.forEach(function (img) { if (img.decode) decodes.push(img.decode().catch(function () { /* abaikan */ })); });
    Promise.all(decodes).then(function () { setTimeout(function () { global.window.print(); }, 50); });
  }

  /* ================= PDF komplit (Arsip Proyek) ================= */
  let jsPDFLib = null;
  let jsPdfPromise = null;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }
  async function ensureJsPDF() {
    if (jsPDFLib) return jsPDFLib;
    if (jsPdfPromise) return jsPdfPromise;
    jsPdfPromise = (async function () {
      if (global.jspdf && global.jspdf.jsPDF) { jsPDFLib = global.jspdf.jsPDF; return jsPDFLib; }
      try { await loadScript(C.CDN.jspdf); } catch (e) { await loadScript(C.VENDOR.jspdf); }
      if (!global.jspdf || !global.jspdf.jsPDF) { jsPdfPromise = null; throw new Error("jsPDF gagal dimuat"); }
      jsPDFLib = global.jspdf.jsPDF;
      return jsPDFLib;
    })();
    return jsPdfPromise;
  }

  function buildCompleteData(snapshot) {
    const project = (snapshot && snapshot.project) || {};
    const summary = (snapshot && snapshot.summary) || {};
    const master = (snapshot && snapshot.master) || {};
    const field = (snapshot && snapshot.field) || {};
    const mode = project.modeBanding || "Lengkap dengan Ornamen";
    const bobot = FT.computeBobot(summary, mode);
    const evm = FT.computeEVM(summary, mode, field.rapSetting, field.progressLogs || [], field.notas || []);
    return { project: project, summary: summary, master: master, field: field, mode: mode, bobot: bobot, evm: evm };
  }

  function svgStringFromSnapshot(project, summary, which) {
    try {
      if (which === "gridas") return SV.renderGridAs(project, summary.geometry || {}, {});
      if (which === "potongan") return SV.renderPotongan(project, summary.geometry || {}, {});
    } catch (e) { /* abaikan */ }
    return "";
  }

  function svgToDataUrl(svgString, width, quality) {
    return new Promise(function (resolve, reject) {
      if (!svgString) { resolve(null); return; }
      const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = function () {
        try {
          const ratio = img.height / (img.width || 1);
          const w = width || 1100;
          const h = Math.max(1, Math.round(w * ratio));
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          resolve(canvas.toDataURL("image/jpeg", quality !== undefined ? quality : 0.8));
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  function compressImageToJpeg(dataUrl, width, quality) {
    return new Promise(function (resolve) {
      if (!dataUrl) { resolve(null); return; }
      const img = new Image();
      img.onload = function () {
        try {
          const w = width || Math.min(1100, img.width);
          const h = Math.max(1, Math.round(img.height * (w / (img.width || 1))));
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", quality !== undefined ? quality : 0.8));
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = function () { resolve(dataUrl); };
      img.src = dataUrl;
    });
  }

  function buildCompleteHtml(data, svgGridas, svgPotongan, img3d) {
    const te = (global.ThemeEngine && global.ThemeEngine.get) ? global.ThemeEngine.get.bind(global.ThemeEngine) : function (k, fb) { return fb; };
    const daftar = data.project.daftar || {};
    const g = data.project.grid || {};
    const s = data.summary;
    const evm = data.evm;
    const appName = te("app_name", "Kalkulator RAB & Kontrol Proyek");
    const orgName = te("org_name", "");

    let html = '<div class="print-section print-header"><h1>' + esc(appName) + '</h1>';
    if (orgName) html += '<p>' + esc(orgName) + '</p>';
    html += '<h2>' + esc(daftar.nama_proyek || "Proyek") + ' — ' + esc(daftar.provinsi || "") + '</h2></div>';

    // Parameter
    const params = [
      ["Panjang P", g.panjang_P + " m"], ["Lebar L", g.lebar_L + " m"], ["Jarak bp", g.jarak_bp + " m"],
      ["Grid As", g.grid_X + " x " + g.grid_Y], ["Jumlah Lantai", g.jumlah_lantai], ["Tinggi Dinding", g.tinggi_dinding + " m"],
      ["Kedalaman Galian", g.kedalaman_galian + " m"], ["Material Dinding", g.material_dinding], ["Model Atap", g.model_atap]
    ];
    html += '<div class="print-section"><h3>Ringkasan Pra-Desain</h3><table><tbody>';
    params.forEach(function (p) { html += '<tr><td>' + esc(p[0]) + '</td><td class="num">' + esc(String(p[1])) + '</td></tr>'; });
    html += '</tbody></table>';
    if (svgGridas) html += '<figure>' + svgGridas + '</figure>';
    if (svgPotongan) html += '<figure>' + svgPotongan + '</figure>';
    if (img3d) html += '<figure><img src="' + img3d + '" alt="3D" style="max-width:100%" /></figure></div>';

    // RAB & Struktur
    html += '<div class="print-section"><h3>RAB &amp; Struktur</h3><table><thead><tr><th>Tahap</th><th class="num">Biaya</th></tr></thead><tbody>';
    for (let i = 1; i <= 8; i++) html += '<tr><td>Tahap ' + i + '</td><td class="num">' + rp(s.bom ? (s.bom.tahapCost[i] || 0) : 0) + '</td></tr>';
    html += '<tr><td>Tahap 9 — Ornamen</td><td class="num">' + rp(s.subtotalOrnamen || 0) + '</td></tr>';
    html += '<tr><td>Utilitas &amp; MEP</td><td class="num">' + rp(s.subtotalUtilitas || 0) + '</td></tr>';
    html += '<tr class="total-row"><td>Grand Total</td><td class="num">' + rp(s.grandTotal || 0) + '</td></tr></tbody></table></div>';

    // Spesifikasi (material & merek dari snapshot master)
    const hargaList = data.master.DB_Harga || [];
    const merekList = data.master.Katalog_Merek || [];
    html += '<div class="print-section"><h3>Spesifikasi Material</h3><table><thead><tr><th>Kode</th><th>Nama</th><th class="num">Harga</th></tr></thead><tbody>';
    hargaList.slice(0, 30).forEach(function (h) {
      html += '<tr><td class="num">' + esc(h.kode_item) + '</td><td>' + esc(h.nama_bahan) + '</td><td class="num">' + rp(h.harga_satuan) + '</td></tr>';
    });
    html += '</tbody></table>';
    if (merekList.length) {
      html += '<p class="fs-small">Katalog merek: ' + merekList.length + ' SKU (terlampir di snapshot).</p>';
    }
    html += '</div>';

    // Baseline Kontrol Proyek (bobot + EVM)
    html += '<div class="print-section"><h3>Baseline Kontrol Proyek</h3><table><thead><tr><th>Tahap</th><th class="num">Bobot</th><th class="num">RAP</th><th class="num">AC</th><th>Status</th></tr></thead><tbody>';
    FT.TAHAP_KEYS.forEach(function (t) {
      html += '<tr><td>' + FT.tahapLabel(t) + '</td><td class="num">' + num(data.bobot.bobot[t], 2) + '%</td><td class="num">' + rp(evm.rapTahap[t]) + '</td><td class="num">' + rp(evm.ac[t]) + '</td><td>' + esc(evm.status[t]) + '</td></tr>';
    });
    html += '</tbody></table></div>';

    // Tanda tangan
    const sgn = (global.ThemeEngine && global.ThemeEngine.signers) ? global.ThemeEngine.signers() : { prepared: "", checked: "", approved: "" };
    html += '<div class="print-section signature-block"><div style="display:flex;gap:24px;margin-top:40px;">' +
      [{ role: "Dibuat oleh", name: sgn.prepared }, { role: "Diperiksa oleh", name: sgn.checked }, { role: "Disetujui oleh", name: sgn.approved }]
        .map(function (x) { return '<div style="flex:1;text-align:center;"><div style="height:60px;"></div><div style="border-top:1px solid #1c1c1c;padding-top:6px;">(' + esc(x.role) + ')</div>' + (x.name ? '<div class="fs-small">' + esc(x.name) + '</div>' : '') + '</div>'; }).join("") +
      '</div></div>';

    return html;
  }

  async function drawCompletePdf(snapshot, options) {
    await ensureJsPDF();
    const data = buildCompleteData(snapshot);
    const te = (global.ThemeEngine && global.ThemeEngine.get) ? global.ThemeEngine.get.bind(global.ThemeEngine) : function (k, fb) { return fb; };
    const daftar = data.project.daftar || {};
    const g = data.project.grid || {};
    const s = data.summary;

    const svgGridas = svgStringFromSnapshot(data.project, s, "gridas");
    const svgPotongan = svgStringFromSnapshot(data.project, s, "potongan");
    const imgGridas = await svgToDataUrl(svgGridas, 1100, 0.8);
    const imgPotongan = await svgToDataUrl(svgPotongan, 1100, 0.8);
    const img3d = await compressImageToJpeg((options && options.img3d) || null, 1100, 0.8);

    const doc = new jsPDFLib({ orientation: "portrait", unit: "pt", format: "a4" });
    const W = 595.28, M = 42, CW = W - 2 * M;
    let y = M;

    function pageBreak(needed) {
      if (y + needed > 842 - M) { doc.addPage(); y = M; }
    }
    function title(text, size) {
      pageBreak(size + 12);
      doc.setFont("helvetica", "bold"); doc.setFontSize(size); doc.setTextColor(11, 31, 77);
      doc.text(String(text), M, y); y += size + 8;
    }
    function body(text, size) {
      pageBreak(size + 6);
      doc.setFont("helvetica", "normal"); doc.setFontSize(size); doc.setTextColor(28, 28, 28);
      doc.text(String(text), M, y); y += size + 4;
    }
    function table(headers, rows, colWidths) {
      const rowH = 16;
      pageBreak(rowH * (rows.length + 1) + 8);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(255, 255, 255);
      doc.setFillColor(11, 31, 77); doc.rect(M, y - 10, CW, rowH, "F");
      let x = M;
      headers.forEach(function (h, i) { doc.text(String(h), x + 4, y); x += colWidths[i]; });
      y += rowH - 4;
      doc.setFont("helvetica", "normal"); doc.setTextColor(28, 28, 28);
      rows.forEach(function (r) {
        pageBreak(rowH + 2);
        x = M;
        r.forEach(function (cell, i) { doc.text(String(cell), x + 4, y); x += colWidths[i]; });
        y += rowH - 4;
      });
      y += 4;
    }

    title(te("app_name", "Kalkulator RAB & Kontrol Proyek"), 16);
    if (te("org_name", "")) body(te("org_name", ""), 10);
    body(daftar.nama_proyek + " — " + (daftar.provinsi || "") + " · Versi " + (daftar.versi || snapshot.version_num || "-"), 11);

    title("Ringkasan Pra-Desain", 13);
    const params = [
      ["Panjang P", g.panjang_P + " m"], ["Lebar L", g.lebar_L + " m"], ["Jarak bp", g.jarak_bp + " m"],
      ["Grid As", g.grid_X + " x " + g.grid_Y], ["Jumlah Lantai", g.jumlah_lantai], ["Tinggi Dinding", g.tinggi_dinding + " m"],
      ["Kedalaman Galian", g.kedalaman_galian + " m"], ["Material Dinding", g.material_dinding], ["Model Atap", g.model_atap]
    ];
    table(["Parameter", "Nilai"], params.map(function (p) { return [p[0], p[1]]; }), [CW * 0.6, CW * 0.4]);
    if (imgGridas) { const h = Math.min(220, (CW * 0.48) * 0.75); pageBreak(h + 8); doc.addImage(imgGridas, "JPEG", M, y, CW * 0.48, h); }
    if (imgPotongan) { const h = Math.min(220, (CW * 0.48) * 0.75); pageBreak(h + 8); doc.addImage(imgPotongan, "JPEG", M, y, CW * 0.48, h); y += h + 8; }
    if (img3d) { const h = 200; pageBreak(h + 8); doc.addImage(img3d, "JPEG", M, y, CW, h); y += h + 8; }

    title("RAB & Struktur", 13);
    const rabRows = [];
    for (let i = 1; i <= 8; i++) rabRows.push(["Tahap " + i, rp(s.bom ? (s.bom.tahapCost[i] || 0) : 0)]);
    rabRows.push(["Tahap 9 — Ornamen", rp(s.subtotalOrnamen || 0)]);
    rabRows.push(["Utilitas & MEP", rp(s.subtotalUtilitas || 0)]);
    rabRows.push(["Grand Total", rp(s.grandTotal || 0)]);
    table(["Tahap", "Biaya"], rabRows, [CW * 0.55, CW * 0.45]);

    title("Spesifikasi Material", 13);
    const hargaList = data.master.DB_Harga || [];
    table(["Kode", "Nama", "Harga"], hargaList.slice(0, 24).map(function (h) { return [h.kode_item, h.nama_bahan, rp(h.harga_satuan)]; }), [CW * 0.22, CW * 0.5, CW * 0.28]);

    title("Baseline Kontrol Proyek", 13);
    const evm = data.evm;
    table(["Tahap", "Bobot", "RAP", "AC", "Status"],
      FT.TAHAP_KEYS.map(function (t) { return [FT.tahapLabel(t), num(data.bobot.bobot[t], 2) + "%", rp(evm.rapTahap[t]), rp(evm.ac[t]), evm.status[t]]; }),
      [CW * 0.34, CW * 0.16, CW * 0.2, CW * 0.2, CW * 0.1]);

    return doc;
  }

  async function buildCompleteProjectPdf(snapshot, options) {
    const opts = options || {};
    const doc = await drawCompletePdf(snapshot, opts);
    if (opts.mode === "base64") {
      return doc.output("datauristring"); // data:application/pdf;base64,...
    }
    // unduh lokal
    const fname = sanitizePdfName((snapshot && snapshot.project && snapshot.project.daftar && snapshot.project.daftar.nama_proyek) || "proyek");
    doc.save(fname + ".pdf");
    return null;
  }

  function sanitizePdfName(name) {
    return String(name || "proyek").replace(/[\\\/:\*\?"<>|]/g, "_").replace(/\s+/g, "_").slice(0, 80);
  }

  const PdfPrinter = {
    open: open,
    buildContent: buildContent,
    printPraDesain: printPraDesain,
    buildCompleteProjectPdf: buildCompleteProjectPdf
  };

  global.PdfPrinter = PdfPrinter;
})(window);
