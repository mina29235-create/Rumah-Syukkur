/* ============================================================
 * excel-importer.js — Impor master Excel (SheetJS) + pengalih
 * merek cepat + panel Antrean Update Nasional.
 * - Lazy-load SheetJS saat tombol "Impor Excel" ditekan.
 * - sheet_to_json raw:true (nilai hasil rumus, bukan teks rumus).
 * - Validasi ketat, pratinjau diff, apply via importMasterFromExcel.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;

  let XLSX = null;
  let loadPromise = null;

  const TAB_ALIASES = {
    DB_Harga: ["02_DB_Harga", "DB_Harga"],
    Katalog_Merek: ["03_Katalog_Merek", "Katalog_Merek"],
    DB_AHSP: ["04_DB_AHSP", "DB_AHSP"]
  };
  const REQUIRED = {
    DB_Harga: ["kode_item", "kategori", "nama_bahan", "satuan_beli", "kapasitas_konversi", "harga_satuan"],
    Katalog_Merek: ["kode_item_induk", "nama_bahan", "merk", "harga_satuan_rp", "kelas"],
    DB_AHSP: ["kode_ahsp", "tahap", "nama_pekerjaan_awam", "satuan_pekerjaan", "kode_item_bahan", "koefisien"]
  };

  function toast(msg, type) { if (global.App && global.App.toast) global.App.toast(msg, type); }
  function esc(s) { return A.escapeHtml(s); }
  function rp(v) { return A.formatRp(v); }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = src; s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }
  async function ensureXLSX() {
    if (XLSX) return XLSX;
    if (loadPromise) return loadPromise;
    loadPromise = (async function () {
      if (global.XLSX) { XLSX = global.XLSX; return XLSX; }
      try { await loadScript(C.CDN.xlsx); } catch (e) { await loadScript(C.VENDOR.xlsx); }
      if (!global.XLSX) { loadPromise = null; throw new Error("SheetJS gagal dimuat"); }
      XLSX = global.XLSX;
      return XLSX;
    })();
    return loadPromise;
  }

  function parseWorkbook(arrayBuffer) {
    const wb = XLSX.read(arrayBuffer, { type: "array" });
    const out = {};
    Object.keys(TAB_ALIASES).forEach(function (kind) {
      for (let i = 0; i < TAB_ALIASES[kind].length; i++) {
        const ws = wb.Sheets[TAB_ALIASES[kind][i]];
        if (ws) { out[kind] = XLSX.utils.sheet_to_json(ws, { raw: true, defval: null }); break; }
      }
    });
    return out;
  }

  function validateRows(kind, rows) {
    const req = REQUIRED[kind];
    const errors = [];
    const seen = {};
    rows.forEach(function (r, i) {
      const rowNo = i + 2; // + header
      // kolom wajib
      for (let k = 0; k < req.length; k++) {
        const v = r[req[k]];
        if (v === null || v === undefined || String(v).trim() === "") {
          errors.push({ row: rowNo, message: "Kolom wajib kosong: " + req[k] });
        }
      }
      if (kind === "DB_Harga") {
        const harga = A.parseIndoNumber(r.harga_satuan, 0);
        const kap = A.parseIndoNumber(r.kapasitas_konversi, 0);
        if (harga <= 0) errors.push({ row: rowNo, message: "harga_satuan harus > 0 (dapat: " + r.harga_satuan + ")" });
        if (kap <= 0) errors.push({ row: rowNo, message: "kapasitas_konversi harus > 0" });
        const kode = String(r.kode_item || "").trim();
        if (kode && seen[kode]) errors.push({ row: rowNo, message: "Duplikat kode_item: " + kode });
        if (kode) seen[kode] = true;
      }
      if (kind === "Katalog_Merek" && A.parseIndoNumber(r.harga_satuan_rp, 0) <= 0) {
        errors.push({ row: rowNo, message: "harga_satuan_rp harus > 0" });
      }
      if (kind === "DB_AHSP" && A.parseIndoNumber(r.koefisien, 0) <= 0) {
        errors.push({ row: rowNo, message: "koefisien harus > 0" });
      }
    });
    return errors;
  }

  function buildDiff(data, existing) {
    const existingIndex = {};
    (existing || []).forEach(function (h) { existingIndex[String(h.kode_item)] = h; });
    const existingKode = {};
    (existing || []).forEach(function (h) { existingKode[String(h.kode_item)] = true; });

    const newItems = [], changed = [], unchanged = [], problems = [];
    const allErrors = validateRows("DB_Harga", data);

    data.forEach(function (r, i) {
      const rowNo = i + 2;
      const errs = allErrors.filter(function (e) { return e.row === rowNo; });
      if (errs.length) { problems.push({ row: rowNo, item: r, errors: errs }); return; }
      const kode = String(r.kode_item);
      if (!existingIndex[kode]) newItems.push({ row: rowNo, item: r });
      else {
        const oldHarga = A.parseIndoNumber(existingIndex[kode].harga_satuan, 0);
        const newHarga = A.parseIndoNumber(r.harga_satuan, 0);
        if (oldHarga !== newHarga) {
          const pct = oldHarga > 0 ? ((newHarga - oldHarga) / oldHarga) * 100 : 0;
          changed.push({ row: rowNo, item: r, oldHarga: oldHarga, newHarga: newHarga, pct: A.roundTo(pct, 1) });
        } else unchanged.push({ row: rowNo, item: r });
      }
    });
    return { newItems, changed, unchanged, problems, existingIndex, existingKode };
  }

  function openImport(fileInput) {
    const file = fileInput.files && fileInput.files[0];
    if (!file) { toast("Pilih file .xlsx dahulu", "error"); return; }
    ensureXLSX().then(function () {
      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          const parsed = parseWorkbook(e.target.result);
          if (!parsed.DB_Harga) { toast("Tab DB_Harga / 02_DB_Harga tidak ditemukan", "error"); return; }
          const existing = (global.App && global.App.state && global.App.state.master && global.App.state.master.DB_Harga) || S.DB_HARGA;
          const diff = buildDiff(parsed.DB_Harga, existing);
          // validasi kode_item_bahan di AHSP punya induk
          const ahspRows = parsed.DB_AHSP || [];
          const allKode = {};
          existing.forEach(function (h) { allKode[String(h.kode_item)] = true; });
          diff.newItems.forEach(function (n) { allKode[String(n.item.kode_item)] = true; });
          const ahspProblems = [];
          ahspRows.forEach(function (r, i) {
            const kb = String(r.kode_item_bahan || "").trim();
            if (kb && !allKode[kb]) ahspProblems.push({ row: i + 2, message: "kode_item_bahan tanpa induk di DB_Harga: " + kb });
          });
          openPreview(diff, parsed, ahspProblems);
        } catch (err) { toast("Gagal parse Excel: " + (err && err.message), "error"); }
      };
      reader.readAsArrayBuffer(file);
    }).catch(function (e) { toast(e.message, "error"); });
  }

  function openPreview(diff, parsed, ahspProblems) {
    let html = '<div class="import-stats">' +
      '<span class="badge">Baru: ' + diff.newItems.length + '</span>' +
      '<span class="badge">Berubah: ' + diff.changed.length + '</span>' +
      '<span class="badge">Tidak Berubah: ' + diff.unchanged.length + '</span>' +
      '<span class="badge text-danger">Bermasalah: ' + (diff.problems.length + ahspProblems.length) + '</span></div>';

    function rows(list, kind) {
      return list.map(function (x) {
        if (kind === "problem") {
          return '<div class="import-row problem"><label class="fs-small text-danger">Baris ' + x.row + ': ' + x.errors.map(function (e) { return e.message; }).join("; ") + '</label></div>';
        }
        const it = x.item;
        const label = kind === "new" ? "Baru" : (kind === "changed" ? "Berubah" : "Sama");
        const price = kind === "changed" ? (rp(x.oldHarga) + " → " + rp(x.newHarga) + " (" + x.pct + "%)") : rp(it.harga_satuan);
        return '<label class="import-row"><input type="checkbox" class="imp-chk" data-kind="' + kind + '" data-idx="' + x.row + '" checked />' +
          '<div><strong class="num">' + esc(it.kode_item) + '</strong> ' + esc(it.nama_bahan) + ' · <span class="num">' + price + '</span> <span class="badge">' + label + '</span></div></label>';
      }).join("");
    }

    html += '<div class="mt-1"><h4>Item Baru</h4>' + rows(diff.newItems, "new") + '</div>';
    html += '<div class="mt-1"><h4>Berubah</h4>' + rows(diff.changed, "changed") + '</div>';
    html += '<div class="mt-1"><h4>Bermasalah (ditolak otomatis)</h4>' + rows(diff.problems, "problem") +
      ahspProblems.map(function (p) { return '<div class="import-row problem"><label class="fs-small text-danger">AHSP Baris ' + p.row + ': ' + esc(p.message) + '</label></div>'; }).join("") + '</div>';

    global.App.openModal("Pratinjau Impor Excel", html, [
      { label: "Batal", onClick: function () { global.App.closeModal(); } },
      { label: "Terapkan Perubahan", class: "btn--primary", onClick: function () { applySelection(diff, parsed); } }
    ]);
  }

  function applySelection(diff, parsed) {
    const checked = {};
    document.querySelectorAll(".imp-chk").forEach(function (cb) { checked[cb.dataset.kind + ":" + cb.dataset.idx] = cb.checked; });
    const selectedHarga = [];
    diff.newItems.forEach(function (x) { if (checked["new:" + x.row]) selectedHarga.push(x.item); });
    diff.changed.forEach(function (x) { if (checked["changed:" + x.row]) selectedHarga.push(x.item); });
    diff.unchanged.forEach(function (x) { if (checked["same:" + x.row]) selectedHarga.push(x.item); });

    const payload = {
      id_proyek: (global.App && global.App.state && global.App.state.project && global.App.state.project.daftar && global.App.state.project.daftar.id_proyek) || S.DEFAULT_ID_PROYEK,
      dbHarga: selectedHarga,
      katalogMerek: parsed.Katalog_Merek || [],
      dbAhsp: parsed.DB_AHSP || [],
      pelapor: "Impor Excel"
    };
    global.StorageAdapter.importMasterFromExcel(payload).then(function (res) {
      if (res && res.ok) {
        global.App.closeModal();
        toast("Impor diterapkan (" + selectedHarga.length + " item)", "success");
        if (global.App.reloadMaster) global.App.reloadMaster();
      } else {
        toast((res && res.message) || "Gagal impor", "error");
      }
    });
  }

  /* ---------- Pengalih merek cepat ---------- */
  function openBrandSwitcher() {
    const katalog = (global.App && global.App.state && global.App.state.master && global.App.state.master.Katalog_Merek) || S.KATALOG_MEREK;
    const byKelas = { "Ekonomis": [], "Standar": [], "Premium": [] };
    const seen = {};
    katalog.forEach(function (m) {
      const key = m.kode_item_induk + "|" + m.kelas;
      if (!seen[key]) {
        seen[key] = true;
        const k = m.kelas || "Standar";
        if (!byKelas[k]) byKelas[k] = [];
        byKelas[k].push(m);
      }
    });
    const rows = Object.keys(byKelas).map(function (k) {
      const items = byKelas[k];
      return '<h4 class="mb-1">Kelas ' + esc(k) + ' (' + items.length + ' SKU)</h4>' +
        '<div class="table-wrap"><table class="data"><thead><tr><th>Kode</th><th>Bahan</th><th>Merk</th><th class="num">Harga</th></tr></thead><tbody>' +
        items.slice(0, 30).map(function (m) {
          return '<tr><td class="num">' + esc(m.kode_item_induk) + '</td><td>' + esc(m.nama_bahan) + '</td><td>' + esc(m.merk) + '</td><td class="num">' + rp(m.harga_satuan_rp) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
    }).join("");
    global.App.openModal("Pengalih Merek Cepat (Katalog_Merek)", '<p class="fs-small text-muted">Pilih kelas merek untuk menyesuaikan harga default; perubahan dikirim sebagai upsert DB_Harga tanpa menghapus kode lama.</p>' + rows, [
      { label: "Tutup", onClick: function () { global.App.closeModal(); } }
    ]);
  }

  /* ---------- Antrean Update Nasional ---------- */
  function openAntrean() {
    const antrean = (global.App && global.App.state && global.App.state.master && global.App.state.master.Antrean_Update_Nasional) || [];
    if (!antrean.length) {
      global.App.openModal("Antrean Update Nasional", '<p class="text-muted">Tidak ada usulan update harga.</p>', [{ label: "Tutup", onClick: function () { global.App.closeModal(); } }]);
      return;
    }
    const rows = antrean.map(function (a, i) {
      const reviewed = String(a.status_review).toLowerCase() === "disetujui" || String(a.status_review).toLowerCase() === "ditolak";
      return '<tr><td class="num">' + esc(a.id_usulan || "") + '</td><td class="num">' + esc(a.kode_item || "") + '</td><td>' + esc(a.nama_bahan || "") + '</td>' +
        '<td class="num">' + rp(a.harga_lama_rp) + ' → ' + rp(a.harga_usulan_rp) + '</td>' +
        '<td class="num">' + (a.selisih_persen !== undefined ? num(a.selisih_persen) + '%' : '') + '</td>' +
        '<td>' + esc(a.status_review || "") + '</td>' +
        '<td>' + (reviewed ? '' : '<button class="btn btn--sm" data-antre="' + i + '" data-aksi="disetujui">Setujui</button> <button class="btn btn--sm btn--danger" data-antre="' + i + '" data-aksi="ditolak">Tolak</button>') + '</td></tr>';
    }).join("");
    function num(v, d) { return A.formatNumber(v, d === undefined ? 1 : d); }
    global.App.openModal("Antrean Update Nasional",
      '<p class="fs-small text-muted">Persetujuan hanya mengubah status_review; tidak menimpa DB_Harga langsung.</p>' +
      '<div class="table-wrap"><table class="data"><thead><tr><th>ID</th><th>Kode</th><th>Bahan</th><th class="num">Harga</th><th class="num">Selisih</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>',
      [{ label: "Tutup", onClick: function () { global.App.closeModal(); } }]);

    document.querySelectorAll("[data-antre]").forEach(function (b) {
      b.addEventListener("click", function () {
        const i = A.parseIndoNumber(b.dataset.antre, 0);
        const aksi = b.dataset.aksi;
        const item = antrean[i];
        global.StorageAdapter.updateAntreanStatus({ id_usulan: item.id_usulan, status_review: aksi, catatan: "Review manual" }).then(function (res) {
          if (res && res.ok) { global.App.closeModal(); toast("Usulan " + aksi, "success"); if (global.App.reloadMaster) global.App.reloadMaster(); }
          else toast((res && res.message) || "Gagal", "error");
        });
      });
    });
  }

  const ExcelImporter = {
    openImport: openImport,
    openBrandSwitcher: openBrandSwitcher,
    openAntrean: openAntrean,
    parseWorkbook: parseWorkbook,
    buildDiff: buildDiff
  };

  global.ExcelImporter = ExcelImporter;
})(window);
