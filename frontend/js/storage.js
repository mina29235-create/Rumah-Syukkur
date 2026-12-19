/* ============================================================
 * storage.js — Adapter 3 mode penyimpanan:
 *  1. google.script.run (dalam iframe GAS)
 *  2. fetch POST text/plain;charset=utf-8 (GAS_WEBAPP_URL diisi)
 *  3. localStorage (mode lokal / fallback)
 * Semua mengembalikan respons seragam:
 *  { ok, code, data, message, serverTime }
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;
  const S = global.SeedData;

  const LS_PROJECT = C.LS_PREFIX + "project:";
  const LS_SNAPSHOT = C.LS_PREFIX + "snapshot:";
  const LS_MASTER = C.LS_PREFIX + "master:v1";
  const LS_INITIALIZED = C.LS_PREFIX + "initialized";
  const LS_FIELD = C.LS_PREFIX + "field:";

  function serverTime() { return new Date().toISOString(); }

  function resp(ok, code, data, message) {
    return { ok: ok, code: code, data: data, message: message, serverTime: serverTime() };
  }

  function detectMode() {
    if (typeof google !== "undefined" && google && google.script && google.script.run) {
      return "gas";
    }
    if (C.GAS_WEBAPP_URL) {
      return "fetch";
    }
    return "local";
  }

  /* ---------- Mode GAS ---------- */
  function gasRun(fnName) {
    return function (payload) {
      return new Promise(function (resolve) {
        var handler = {
          onSuccess: function (result) { resolve(result); },
          onFailure: function (err) {
            resolve(resp(false, "GAS_ERROR", null, (err && err.message) ? err.message : "Kesalahan Google Apps Script"));
          }
        };
        google.script.run.withSuccessHandler(handler.onSuccess)
          .withFailureHandler(handler.onFailure)[fnName](payload);
      });
    };
  }

  /* ---------- Mode fetch ---------- */
  async function fetchPost(action, payload) {
    const body = JSON.stringify(Object.assign({}, payload, { action: action }));
    try {
      const res = await fetch(C.GAS_WEBAPP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: body
      });
      const text = await res.text();
      try { return JSON.parse(text); }
      catch (e) { return resp(false, "PARSE_ERROR", null, "Respons server bukan JSON"); }
    } catch (e) {
      return resp(false, "NETWORK_ERROR", null, "Gagal menghubungi server");
    }
  }

  /* ---------- Mode lokal (localStorage) ---------- */
  function lsGet(key) {
    try { return global.localStorage.getItem(key); } catch (e) { return null; }
  }
  function lsSet(key, val) {
    try { global.localStorage.setItem(key, val); return true; } catch (e) { return false; }
  }

  /** Master dengan key = nama tab (konsisten dengan backend Code.gs). */
  function masterSeed_() {
    return {
      DB_Harga: S.DB_HARGA,
      Katalog_Merek: S.KATALOG_MEREK,
      DB_AHSP: S.DB_AHSP,
      Log_Import_Master: [],
      Master_Provinsi: S.MASTER_PROVINSI,
      Override_Harga_Provinsi: [],
      Antrean_Update_Nasional: [],
      App_Settings: S.APP_SETTINGS,
      Katalog_Varian: S.KATALOG_VARIAN,
      Katalog_Ornamen: S.KATALOG_ORNAMEN
    };
  }

  function initLocal() {
    // Seed master sekali
    if (!lsGet(LS_INITIALIZED)) {
      lsSet(LS_MASTER, JSON.stringify(masterSeed_()));
      lsSet(LS_INITIALIZED, "1");
    }
  }

  function localGetInitialData(idProyek) {
    initLocal();
    let master;
    try { master = JSON.parse(lsGet(LS_MASTER) || "null"); } catch (e) { master = null; }
    if (!master) {
      master = masterSeed_();
    }
    let project = null;
    const raw = lsGet(LS_PROJECT + idProyek);
    if (raw) { try { project = JSON.parse(raw); } catch (e) { project = null; } }
    if (!project) {
      project = S.buildDefaultProject();
    }
    return resp(true, "OK", { master: master, project: project }, "Data lokal dimuat");
  }

  function localSaveProjectState(payload) {
    initLocal();
    const project = payload.project || payload;
    const id = (project.daftar && project.daftar.id_proyek) || payload.id_proyek || S.DEFAULT_ID_PROYEK;
    // Jangan timpa proyek berstatus Freeze (mirip aturan backend)
    const existing = lsGet(LS_PROJECT + id);
    if (existing) {
      try {
        const cur = JSON.parse(existing);
        if (cur.daftar && cur.daftar.status_proyek === "Freeze" && project.daftar.status_proyek !== "Draft") {
          return resp(false, "FROZEN", null, "Proyek terkunci (Freeze). Buat revisi Draft baru.");
        }
      } catch (e) { /* abaikan */ }
    }
    if (project.daftar) project.daftar.updated_at = serverTime();
    const okSave = lsSet(LS_PROJECT + id, JSON.stringify(project));
    if (!okSave) return resp(false, "STORAGE_FULL", null, "Gagal menyimpan (penyimpanan penuh)");
    return resp(true, "OK", { id_proyek: id }, "Proyek tersimpan");
  }

  function localFreeze(payload) {
    initLocal();
    const idProyek = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    const idSnapshot = payload.id_snapshot || ("SNP-" + Date.now().toString(36).toUpperCase());
    const driveId = "LOCAL-" + idSnapshot;
    const snap = {
      id_snapshot: idSnapshot,
      id_proyek: idProyek,
      nama_versi: payload.nama_versi || ("Freeze " + serverTime()),
      tanggal_kunci: serverTime(),
      drive_snapshot_id: driveId,
      payload: payload.snapshot || payload.summary || {}
    };
    lsSet(LS_SNAPSHOT + idSnapshot, JSON.stringify(snap));
    // Tandai proyek Freeze
    const raw = lsGet(LS_PROJECT + idProyek);
    if (raw) {
      try {
        const p = JSON.parse(raw);
        p.daftar.status_proyek = "Freeze";
        p.daftar.snapshot_aktif_id = idSnapshot;
        lsSet(LS_PROJECT + idProyek, JSON.stringify(p));
      } catch (e) { /* abaikan */ }
    }
    return resp(true, "OK", { id_snapshot: idSnapshot, drive_snapshot_id: driveId }, "Snapshot dibekukan");
  }

  function localGetFreeze(idSnapshot) {
    const raw = lsGet(LS_SNAPSHOT + idSnapshot);
    if (!raw) return resp(false, "NOT_FOUND", null, "Snapshot tidak ditemukan");
    try { return resp(true, "OK", JSON.parse(raw), "Snapshot dimuat"); }
    catch (e) { return resp(false, "PARSE_ERROR", null, "Snapshot korup"); }
  }

  /* ---------- Field tracking (lokal) ---------- */
  function localFieldData(idProyek) {
    const raw = lsGet(LS_FIELD + idProyek);
    if (raw) { try { return JSON.parse(raw); } catch (e) { /* abaikan */ } }
    return {
      schedule: { id_proyek: idProyek, tgl_mulai: "", durasi_minggu: 16 },
      rapSetting: { faktor_global: 90, batas_waspada: 80, tahap: {} },
      progressLogs: [],
      notas: []
    };
  }
  function localSaveField(idProyek, data) {
    lsSet(LS_FIELD + idProyek, JSON.stringify(data));
    return data;
  }

  function localGetFieldTracking(payload) {
    const id = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    return resp(true, "OK", localFieldData(id), "Data lapangan dimuat");
  }

  function localSaveScheduleAndRap(payload) {
    const id = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    const data = localFieldData(id);
    if (payload.schedule) data.schedule = Object.assign({}, data.schedule, payload.schedule);
    if (payload.rapSetting) data.rapSetting = Object.assign({}, data.rapSetting, payload.rapSetting);
    localSaveField(id, data);
    return resp(true, "OK", data, "Jadwal & RAP tersimpan");
  }

  function localRecordProgress(payload) {
    const id = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    const data = localFieldData(id);
    const dup = data.progressLogs.find(function (l) { return l.client_tx_id === payload.client_tx_id; });
    if (dup) return resp(true, "DUPLICATE", dup, "Log sudah ada (idempoten)");
    const log = Object.assign({}, payload, { created_at: serverTime(), status_sync: "lokal" });
    data.progressLogs.push(log);
    localSaveField(id, data);
    return resp(true, "OK", log, "Progres tercatat");
  }

  function localRecordExpense(payload) {
    const id = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    const data = localFieldData(id);
    const dup = data.notas.find(function (n) { return n.client_tx_id === payload.client_tx_id; });
    if (dup) return resp(true, "DUPLICATE", dup, "Nota sudah ada (idempoten)");
    const nota = Object.assign({}, payload, { status_aktif: "aktif", created_at: serverTime(), status_sync: "lokal" });
    data.notas.push(nota);
    localSaveField(id, data);
    return resp(true, "OK", nota, "Nota tercatat");
  }

  function localVoidExpense(payload) {
    const id = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    const data = localFieldData(id);
    const n = data.notas.find(function (x) { return x.client_tx_id === payload.client_tx_id || x.id_nota === payload.id_nota; });
    if (!n) return resp(false, "NOT_FOUND", null, "Nota tidak ditemukan");
    if (!payload.alasan) return resp(false, "INVALID", null, "Alasan void wajib diisi");
    n.status_aktif = "VOID";
    n.alasan_void = payload.alasan;
    n.updated_at = serverTime();
    localSaveField(id, data);
    return resp(true, "OK", n, "Nota di-void");
  }

  function localClearFieldSimulation(payload) {
    const id = payload.id_proyek || S.DEFAULT_ID_PROYEK;
    const data = localFieldData(id);
    data.progressLogs = data.progressLogs.filter(function (l) { return !l.is_simulasi && String(l.client_tx_id || "").indexOf("SEED-") !== 0; });
    data.notas = data.notas.filter(function (n) { return !n.is_simulasi && String(n.client_tx_id || "").indexOf("SEED-") !== 0; });
    localSaveField(id, data);
    return resp(true, "OK", data, "Simulasi dihapus");
  }

  /* ---------- Master & pengaturan (lokal) ---------- */
  function localReadMaster() {
    initLocal();
    let master;
    try { master = JSON.parse(lsGet(LS_MASTER) || "null"); } catch (e) { master = null; }
    return master || masterSeed_();
  }
  function localImportMasterFromExcel(payload) {
    const master = localReadMaster();
    const hargaIndex = {};
    master.DB_Harga.forEach(function (h) { hargaIndex[String(h.kode_item)] = h; });
    (payload.dbHarga || []).forEach(function (h) {
      const kap = A.parseIndoNumber(h.kapasitas_konversi, 1);
      const hs = A.parseIndoNumber(h.harga_satuan, 0);
      hargaIndex[String(h.kode_item)] = Object.assign({}, hargaIndex[String(h.kode_item)] || {}, h, {
        harga_per_satuan_pakai: kap > 0 ? hs / kap : 0
      });
    });
    master.DB_Harga = Object.keys(hargaIndex).map(function (k) { return hargaIndex[k]; });
    if (payload.katalogMerek && payload.katalogMerek.length) master.Katalog_Merek = payload.katalogMerek;
    if (payload.dbAhsp && payload.dbAhsp.length) master.DB_AHSP = payload.dbAhsp;
    lsSet(LS_MASTER, JSON.stringify(master));
    return resp(true, "OK", { imported: (payload.dbHarga || []).length }, "Master diimpor (lokal)");
  }
  function localUpdateAntreanStatus(payload) {
    const master = localReadMaster();
    const item = (master.Antrean_Update_Nasional || []).find(function (a) { return String(a.id_usulan) === String(payload.id_usulan); });
    if (item) item.status_review = payload.status_review;
    lsSet(LS_MASTER, JSON.stringify(master));
    return resp(true, "OK", item || null, "Status usulan diperbarui");
  }
  function localSaveAppSettings(payload) {
    const master = localReadMaster();
    if (payload.rows && payload.rows.length) master.App_Settings = payload.rows;
    lsSet(LS_MASTER, JSON.stringify(master));
    return resp(true, "OK", { saved: (payload.rows || []).length }, "Pengaturan disimpan (lokal)");
  }

  /* ---------- Arsip proyek (lokal) ---------- */
  const LS_ARCHIVE = C.LS_PREFIX + "archive:v1";

  function localArchive() {
    let a;
    try { a = JSON.parse(lsGet(LS_ARCHIVE) || "null"); } catch (e) { a = null; }
    return a || { docs: [], audit: [] };
  }
  function localSaveArchive(a) { lsSet(LS_ARCHIVE, JSON.stringify(a)); return a; }
  function localAuditKeyExists(a, key) {
    return !!(key && a.audit && a.audit.some(function (x) { return x.idempotency_key === key; }));
  }
  function localAppendAudit(a, projectId, aksi, dari, ke, catatan, key) {
    a.audit.push({ log_id: "AUD-" + Date.now().toString(36), timestamp: new Date().toISOString(), project_id: projectId, aksi: aksi, status_dari: dari, status_ke: ke, catatan: catatan || "", idempotency_key: key || "" });
  }

  function localSaveProjectDraft(payload) {
    const a = localArchive();
    const projectId = String(payload.project_id || "");
    const versionNum = parseInt(payload.version_num || "1", 10) || 1;
    const idKey = String(payload.idempotency_key || "");
    if (!projectId) return resp(false, "INVALID", null, "project_id wajib diisi");
    if (idKey && localAuditKeyExists(a, idKey)) return resp(true, "DUPLICATE", { duplicated: true }, "Draft sudah tersimpan (idempoten)");
    const existing = a.docs.find(function (d) { return d.project_id === projectId; });
    if (existing && (parseInt(existing.version_num || "0", 10) || 0) >= versionNum) {
      return resp(false, "STALE_WRITE", null, "Versi baru sudah ada (version_num " + existing.version_num + ")");
    }
    const now = new Date().toISOString();
    const doc = {
      project_id: projectId, kode_proyek: payload.kode_proyek || projectId, nama_proyek: payload.nama_proyek || "",
      versi: payload.versi || "", status: String(payload.status || "DRAFT").toUpperCase(),
      previous_status: existing ? (existing.previous_status || "") : "",
      provinsi_ikk: payload.provinsi_ikk || "", total_rab: payload.total_rab !== undefined ? payload.total_rab : 0,
      luas_m2: payload.luas_m2 !== undefined ? payload.luas_m2 : 0,
      snapshot_json: (typeof payload.snapshot_json === "string") ? payload.snapshot_json : JSON.stringify(payload.snapshot_json || {}),
      pdf_status: existing ? (existing.pdf_status || "PENDING") : "PENDING",
      pdf_file_id: existing ? (existing.pdf_file_id || "") : "", pdf_url: existing ? (existing.pdf_url || "") : "",
      cancel_reason: existing ? (existing.cancel_reason || "") : "", approved_at: existing ? (existing.approved_at || "") : "",
      created_at: existing ? (existing.created_at || now) : now, updated_at: now, version_num: versionNum
    };
    if (existing) Object.assign(existing, doc);
    else a.docs.push(doc);
    localAppendAudit(a, projectId, "saveProjectDraft", existing ? existing.status : "", doc.status, "Simpan draft v" + versionNum, idKey);
    localSaveArchive(a);
    return resp(true, "OK", { project_id: projectId, version_num: versionNum }, "Draft tersimpan");
  }

  function localListProjects(payload) {
    const a = localArchive();
    const filter = String((payload && payload.status) || "").toUpperCase();
    const items = a.docs.filter(function (d) { return !filter || String(d.status).toUpperCase() === filter; })
      .map(function (d) { const o = Object.assign({}, d); delete o.snapshot_json; return o; });
    return resp(true, "OK", { items: items, count: items.length }, "Daftar proyek dimuat");
  }

  function localGetProjectSnapshot(payload) {
    const a = localArchive();
    const d = a.docs.find(function (x) { return x.project_id === String(payload.project_id) || x.kode_proyek === String(payload.kode_proyek); });
    if (!d) return resp(false, "NOT_FOUND", null, "Proyek tidak ditemukan");
    return resp(true, "OK", d, "Snapshot dimuat");
  }

  function localUploadProjectPdf(payload) {
    const a = localArchive();
    const projectId = String(payload.project_id || "");
    const idKey = String(payload.idempotency_key || "");
    if (idKey && localAuditKeyExists(a, idKey)) return resp(true, "DUPLICATE", { duplicated: true }, "PDF sudah diunggah (idempoten)");
    const d = a.docs.find(function (x) { return x.project_id === projectId; });
    if (!d) return resp(false, "NOT_FOUND", null, "Proyek tidak ditemukan");
    // Hanya simpan metadata ringan; base64 PDF TIDAK disimpan
    d.pdf_status = "READY"; d.pdf_file_id = "LOCAL-" + Date.now().toString(36).toUpperCase(); d.updated_at = new Date().toISOString();
    localAppendAudit(a, projectId, "uploadProjectPdf", "PENDING", "READY", "PDF (metadata lokal)", idKey);
    localSaveArchive(a);
    return resp(true, "OK", { pdf_file_id: d.pdf_file_id }, "PDF tersimpan (metadata lokal)");
  }

  function localApproveProject(payload) {
    const a = localArchive();
    const projectId = String(payload.project_id || "");
    const idKey = String(payload.idempotency_key || "");
    if (!String(payload.admin_pin || "")) return resp(false, "UNAUTHORIZED", null, "PIN admin wajib diisi");
    if (idKey && localAuditKeyExists(a, idKey)) return resp(true, "DUPLICATE", { duplicated: true }, "Proyek sudah disetujui (idempoten)");
    const d = a.docs.find(function (x) { return x.project_id === projectId; });
    if (!d) return resp(false, "NOT_FOUND", null, "Proyek tidak ditemukan");
    if (String(d.status).toUpperCase() !== "DRAFT") return resp(false, "INVALID_STATUS", null, "Hanya DRAFT yang dapat disetujui");
    localAppendAudit(a, projectId, "approveProject", d.status, "APPROVED", "Disetujui admin", idKey);
    d.previous_status = d.status; d.status = "APPROVED"; d.approved_at = new Date().toISOString(); d.updated_at = d.approved_at;
    localSaveArchive(a);
    return resp(true, "OK", { status: "APPROVED" }, "Proyek disetujui");
  }

  function localCancelProject(payload) {
    const a = localArchive();
    const projectId = String(payload.project_id || "");
    const reason = String(payload.cancel_reason || "").trim();
    const idKey = String(payload.idempotency_key || "");
    if (!String(payload.admin_pin || "")) return resp(false, "UNAUTHORIZED", null, "PIN admin wajib diisi");
    if (!reason) return resp(false, "INVALID", null, "cancel_reason wajib diisi");
    if (idKey && localAuditKeyExists(a, idKey)) return resp(true, "DUPLICATE", { duplicated: true }, "Proyek sudah dibatalkan (idempoten)");
    const d = a.docs.find(function (x) { return x.project_id === projectId; });
    if (!d) return resp(false, "NOT_FOUND", null, "Proyek tidak ditemukan");
    if (String(d.status).toUpperCase() === "CANCELLED") return resp(false, "INVALID_STATUS", null, "Proyek sudah CANCELLED");
    localAppendAudit(a, projectId, "cancelProject", d.status, "CANCELLED", reason, idKey);
    d.previous_status = d.status; d.status = "CANCELLED"; d.cancel_reason = reason; d.updated_at = new Date().toISOString();
    localSaveArchive(a);
    return resp(true, "OK", { status: "CANCELLED" }, "Proyek dibatalkan (soft-delete)");
  }

  function localRestoreProject(payload) {
    const a = localArchive();
    const projectId = String(payload.project_id || "");
    const idKey = String(payload.idempotency_key || "");
    if (!String(payload.admin_pin || "")) return resp(false, "UNAUTHORIZED", null, "PIN admin wajib diisi");
    if (idKey && localAuditKeyExists(a, idKey)) return resp(true, "DUPLICATE", { duplicated: true }, "Proyek sudah dipulihkan (idempoten)");
    const d = a.docs.find(function (x) { return x.project_id === projectId; });
    if (!d) return resp(false, "NOT_FOUND", null, "Proyek tidak ditemukan");
    if (String(d.status).toUpperCase() !== "CANCELLED") return resp(false, "INVALID_STATUS", null, "Hanya CANCELLED yang dapat dipulihkan");
    localAppendAudit(a, projectId, "restoreProject", d.status, "DRAFT", "Dipulihkan ke DRAFT", idKey);
    d.previous_status = d.status; d.status = "DRAFT"; d.cancel_reason = ""; d.updated_at = new Date().toISOString();
    localSaveArchive(a);
    return resp(true, "OK", { status: "DRAFT" }, "Proyek dipulihkan");
  }

  /* ---------- Load/save/validasi pengaturan White-Label ---------- */
  const SETTING_COLOR_KEYS = ["color_primary", "color_accent", "color_danger", "color_surface_bg", "color_card_bg", "color_border"];
  const LS_SETTINGS_KEY = C.LS_PREFIX + "settings:v2";

  function validateColorHex(v) { return typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v); }

  function validateSettingsMap(m) {
    if (!m || typeof m !== "object" || Array.isArray(m)) return { ok: false, message: "Bukan objek pengaturan yang valid" };
    for (let i = 0; i < SETTING_COLOR_KEYS.length; i++) {
      const k = SETTING_COLOR_KEYS[i];
      if (m[k] !== undefined && m[k] !== "" && !validateColorHex(m[k])) {
        return { ok: false, message: "Format warna salah untuk " + k + " (harus #RRGGBB)" };
      }
    }
    return { ok: true };
  }

  function loadSettingsLocal() {
    try {
      const raw = lsGet(LS_SETTINGS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const map = parsed && parsed.map ? parsed.map : parsed;
      const v = validateSettingsMap(map);
      if (!v.ok) return null;
      return map;
    } catch (e) { return null; }
  }

  function saveSettingsLocal(map) {
    const v = validateSettingsMap(map);
    if (!v.ok) return resp(false, "INVALID_SETTINGS", null, v.message);
    const okSave = lsSet(LS_SETTINGS_KEY, JSON.stringify({ updated_at: serverTime(), map: map }));
    if (!okSave) return resp(false, "STORAGE_FULL", null, "Gagal menyimpan pengaturan (penyimpanan penuh)");
    return resp(true, "OK", map, "Pengaturan tersimpan");
  }

  /* ---------- API publik ---------- */
  function call(action, payload) {
    const mode = detectMode();
    if (mode === "gas") {
      const fnName = {
        getInitialData: "getInitialData",
        saveProjectState: "saveProjectState",
        freezeBudgetSnapshot: "freezeBudgetSnapshot",
        getFreezeSnapshot: "getFreezeSnapshot",
        getFieldTrackingData: "getFieldTrackingData",
        saveScheduleAndRap: "saveScheduleAndRap",
        recordProgressUpdate: "recordProgressUpdate",
        recordExpenseReceipt: "recordExpenseReceipt",
        voidExpenseReceipt: "voidExpenseReceipt",
        clearFieldSimulation: "clearFieldSimulation",
        importMasterFromExcel: "importMasterFromExcel",
        updateAntreanStatus: "updateAntreanStatus",
        saveAppSettings: "saveAppSettings",
        saveProjectDraft: "saveProjectDraft",
        listProjects: "listProjects",
        getProjectSnapshot: "getProjectSnapshot",
        uploadProjectPdf: "uploadProjectPdf",
        approveProject: "approveProject",
        cancelProject: "cancelProject",
        restoreProject: "restoreProject"
      }[action];
      if (!fnName) return Promise.resolve(resp(false, "UNKNOWN_ACTION", null, "Aksi tidak dikenal"));
      return gasRun(fnName)(payload);
    }
    if (mode === "fetch") {
      return fetchPost(action, payload);
    }
    // mode lokal
    switch (action) {
      case "getInitialData": return Promise.resolve(localGetInitialData(payload.id_proyek || S.DEFAULT_ID_PROYEK));
      case "saveProjectState": return Promise.resolve(localSaveProjectState(payload));
      case "freezeBudgetSnapshot": return Promise.resolve(localFreeze(payload));
      case "getFreezeSnapshot": return Promise.resolve(localGetFreeze(payload.id_snapshot));
      case "getFieldTrackingData": return Promise.resolve(localGetFieldTracking(payload));
      case "saveScheduleAndRap": return Promise.resolve(localSaveScheduleAndRap(payload));
      case "recordProgressUpdate": return Promise.resolve(localRecordProgress(payload));
      case "recordExpenseReceipt": return Promise.resolve(localRecordExpense(payload));
      case "voidExpenseReceipt": return Promise.resolve(localVoidExpense(payload));
      case "clearFieldSimulation": return Promise.resolve(localClearFieldSimulation(payload));
      case "importMasterFromExcel": return Promise.resolve(localImportMasterFromExcel(payload));
      case "updateAntreanStatus": return Promise.resolve(localUpdateAntreanStatus(payload));
      case "saveAppSettings": return Promise.resolve(localSaveAppSettings(payload));
      case "saveProjectDraft": return Promise.resolve(localSaveProjectDraft(payload));
      case "listProjects": return Promise.resolve(localListProjects(payload));
      case "getProjectSnapshot": return Promise.resolve(localGetProjectSnapshot(payload));
      case "uploadProjectPdf": return Promise.resolve(localUploadProjectPdf(payload));
      case "approveProject": return Promise.resolve(localApproveProject(payload));
      case "cancelProject": return Promise.resolve(localCancelProject(payload));
      case "restoreProject": return Promise.resolve(localRestoreProject(payload));
      default: return Promise.resolve(resp(false, "UNKNOWN_ACTION", null, "Aksi tidak dikenal"));
    }
  }

  const StorageAdapter = {
    mode: detectMode,
    call: call,
    getInitialData: function (idProyek) { return call("getInitialData", { id_proyek: idProyek }); },
    saveProjectState: function (payload) { return call("saveProjectState", payload); },
    freezeBudgetSnapshot: function (payload) { return call("freezeBudgetSnapshot", payload); },
    getFreezeSnapshot: function (idSnapshot) { return call("getFreezeSnapshot", { id_snapshot: idSnapshot }); },
    getFieldTrackingData: function (idProyek) { return call("getFieldTrackingData", { id_proyek: idProyek }); },
    saveScheduleAndRap: function (payload) { return call("saveScheduleAndRap", payload); },
    recordProgressUpdate: function (payload) { return call("recordProgressUpdate", payload); },
    recordExpenseReceipt: function (payload) { return call("recordExpenseReceipt", payload); },
    voidExpenseReceipt: function (payload) { return call("voidExpenseReceipt", payload); },
    importMasterFromExcel: function (payload) { return call("importMasterFromExcel", payload); },
    updateAntreanStatus: function (payload) { return call("updateAntreanStatus", payload); },
    saveAppSettings: function (payload) { return call("saveAppSettings", payload); },
    saveProjectDraft: function (payload) { return call("saveProjectDraft", payload); },
    listProjects: function (payload) { return call("listProjects", payload || {}); },
    getProjectSnapshot: function (payload) { return call("getProjectSnapshot", payload); },
    uploadProjectPdf: function (payload) { return call("uploadProjectPdf", payload); },
    approveProject: function (payload) { return call("approveProject", payload); },
    cancelProject: function (payload) { return call("cancelProject", payload); },
    restoreProject: function (payload) { return call("restoreProject", payload); },
    loadSettingsLocal: loadSettingsLocal,
    saveSettingsLocal: saveSettingsLocal,
    validateSettingsMap: validateSettingsMap,
    validateColorHex: validateColorHex
  };

  global.StorageAdapter = StorageAdapter;
})(window);
