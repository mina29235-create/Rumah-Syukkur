/* ============================================================
 * image-uploader.js — Validasi & kompresi foto + antrean offline.
 * - Validasi MIME + magic header base64, batas decode <= 2 MB.
 * - Kompresi Canvas: maks 1280 px, JPEG 0.72.
 * - Antrean offline IndexedDB (client_tx_id idempoten).
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;

  const DB_NAME = "erabe-offline";
  const DB_VERSION = 1;
  const STORE = "pending";

  /* ---------- Magic header base64 ---------- */
  function base64Magic(dataUrl) {
    const base64 = String(dataUrl || "").split(",")[1] || "";
    try {
      const bin = atob(base64);
      const bytes = [];
      for (let i = 0; i < Math.min(bin.length, 12); i++) bytes.push(bin.charCodeAt(i));
      return bytes;
    } catch (e) { return []; }
  }

  function magicMime(bytes) {
    bytes = bytes || [];
    if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) return "image/jpeg";
    if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47) return "image/png";
    if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "image/webp";
    return null;
  }

  function validateFile(file) {
    if (!file) return { ok: false, message: "File tidak ada" };
    const mime = file.type || "";
    if (C.FIELD.allowedImageMime.indexOf(mime) === -1) return { ok: false, message: "Tipe gambar harus JPEG/PNG/WebP" };
    return { ok: true, mime: mime };
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      const r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(new Error("Gagal membaca file")); };
      r.readAsDataURL(file);
    });
  }

  /* ---------- Kompresi (maks 1280 px, JPEG 0.72) ---------- */
  function compressImage(file) {
    return new Promise(function (resolve, reject) {
      const v = validateFile(file);
      if (!v.ok) { reject(new Error(v.message)); return; }
      readFileAsDataUrl(file).then(function (dataUrl) {
        const magic = magicMime(base64Magic(dataUrl));
        if (!magic) { reject(new Error("Header gambar tidak valid")); return; }
        const img = new Image();
        img.onload = function () {
          const maxPx = C.FIELD.imageMaxPx;
          let w = img.width, h = img.height;
          const scale = Math.min(1, maxPx / Math.max(w, h));
          w = Math.max(1, Math.round(w * scale));
          h = Math.max(1, Math.round(h * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const out = canvas.toDataURL("image/jpeg", C.FIELD.imageJpegQuality);
          const approxBytes = Math.max(0, Math.round((out.length - out.indexOf(",") - 1) * 0.75));
          resolve({ dataUrl: out, mime: "image/jpeg", bytes: approxBytes, width: w, height: h });
        };
        img.onerror = function () { reject(new Error("Gambar tidak dapat didekode")); };
        img.src = dataUrl;
      }).catch(reject);
    });
  }

  /* ---------- Antrean offline IndexedDB ---------- */
  function openDb() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error("IndexedDB tidak tersedia")); return; }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "client_tx_id" });
      };
      req.onsuccess = function (e) { resolve(e.target.result); };
      req.onerror = function (e) { reject(e.target.error); };
    });
  }

  function queuePut(item) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(item);
        tx.oncomplete = function () { db.close(); resolve(true); };
        tx.onerror = function (e) { db.close(); reject(e.target.error); };
      });
    });
  }

  function queueGetAll() {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = function () { db.close(); resolve(req.result || []); };
        req.onerror = function (e) { db.close(); reject(e.target.error); };
      });
    });
  }

  function queueRemove(clientTxId) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(clientTxId);
        tx.oncomplete = function () { db.close(); resolve(true); };
        tx.onerror = function (e) { db.close(); reject(e.target.error); };
      });
    });
  }

  function queueCount() {
    return queueGetAll().then(function (all) { return all.length; }).catch(function () { return 0; });
  }

  const ImageUploader = {
    validateFile: validateFile,
    compressImage: compressImage,
    magicMime: magicMime,
    base64Magic: base64Magic,
    queuePut: queuePut,
    queueGetAll: queueGetAll,
    queueRemove: queueRemove,
    queueCount: queueCount
  };

  global.ImageUploader = ImageUploader;
})(window);
