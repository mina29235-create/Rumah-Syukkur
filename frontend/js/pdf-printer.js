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

  const PdfPrinter = {
    open: open,
    buildContent: buildContent
  };

  global.PdfPrinter = PdfPrinter;
})(window);
