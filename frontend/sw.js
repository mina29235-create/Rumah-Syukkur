/* ============================================================
 * sw.js — Service Worker (versi v8)
 * - Cache shell statis saat install
 * - Network-first untuk permintaan API (fetch POST / action=)
 * - Three.js/ExcelJS TIDAK di-cache (lazy-load saat dipakai)
 * ============================================================ */
"use strict";

const CACHE_NAME = "erabe-v8";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/styles.css",
  "./assets/print.css",
  "./assets/icon.svg",
  "./js/utils.js",
  "./js/config.js",
  "./js/data-seed.js",
  "./js/region-pricing.js",
  "./js/theme-engine.js",
  "./js/gif-encoder.js",
  "./js/storage.js",
  "./js/calc-engine.js",
  "./js/field-tracker.js",
  "./js/svg-renderer.js",
  "./js/three-viewer.js",
  "./js/chart-renderer.js",
  "./js/image-uploader.js",
  "./js/excel-importer.js",
  "./js/excel-exporter.js",
  "./js/pdf-printer.js",
  "./js/app.js"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(STATIC_ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
          .map(function (k) { return caches.delete(k); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET") {
    // API (POST dsb.): network-first.
    event.respondWith(
      fetch(request).catch(function () { return caches.match(request); })
    );
    return;
  }
  const url = new URL(request.url);
  const isApi = url.pathname.indexOf("/exec") !== -1 ||
    url.search.indexOf("action=") !== -1 ||
    url.pathname.indexOf("/api") !== -1;

  if (isApi) {
    event.respondWith(
      fetch(request).catch(function () { return caches.match(request); })
    );
    return;
  }

  // Statis: cache-first, fallback ke network.
  event.respondWith(
    caches.match(request).then(function (cached) {
      return cached || fetch(request);
    })
  );
});
