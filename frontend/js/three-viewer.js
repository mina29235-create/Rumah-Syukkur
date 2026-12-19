/* ============================================================
 * three-viewer.js — 3D Three.js prosedural anti-lag.
 * - Lazy-load Three.js/OrbitControls (CDN -> fallback lokal vendor/).
 * - On-demand rendering (requestRender + renderPending), tanpa loop RAF.
 * - InstancedMesh untuk begel, bilah WPC, kolom & footplat.
 * - dispose() menyeluruh + handler webglcontextlost.
 * ============================================================ */
(function (global) {
  "use strict";

  const A = global.AppUtils;
  const C = global.AppConfig;

  const WALL_COLORS = {
    "putih": 0xf6f4ec, "putih hangat": 0xf0e9d8, "krem": 0xe8dcc0,
    "abu muda": 0xd9d9d9, "abu tua": 0x9a9a9a, "hijau sage": 0xb8c4a8,
    "biru muda": 0xb8c8d8, "coklat muda": 0xc8b090
  };

  let THREE = null;
  let loadPromise = null;

  const state = {
    mode: null,
    renderer: null, scene: null, camera: null, controls: null,
    container: null, canvas: null,
    renderPending: false, rafId: 0,
    resizeObserver: null,
    groups: {},
    xray: false,
    project: null, summary: null,
    onDisposeCb: null
  };

  function toast(msg, type) {
    if (global.App && typeof global.App.toast === "function") global.App.toast(msg, type);
  }
  function esc(s) { return A.escapeHtml(s); }

  function themeClearColor() {
    const hex = (global.ThemeEngine && global.ThemeEngine.get) ? global.ThemeEngine.get("color_surface_bg", "#F7F6F2") : "#F7F6F2";
    try { return new THREE.Color(hex); } catch (e) { return 0xf7f6f2; }
  }

  /* ================= Lazy load ================= */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error("gagal memuat " + src)); };
      document.head.appendChild(s);
    });
  }

  async function ensureThree() {
    if (THREE) return THREE;
    if (loadPromise) return loadPromise;
    loadPromise = (async function () {
      if (global.THREE && global.THREE.OrbitControls) { THREE = global.THREE; return THREE; }
      try {
        await loadScript(C.CDN.three);
        await loadScript(C.CDN.orbitControls);
        if (global.THREE && global.THREE.OrbitControls) THREE = global.THREE;
        else throw new Error("OrbitControls tidak terpasang");
      } catch (e) {
        try {
          await loadScript(C.VENDOR.three);
          await loadScript(C.VENDOR.orbitControls);
          if (global.THREE && global.THREE.OrbitControls) THREE = global.THREE;
          else throw e;
        } catch (e2) {
          loadPromise = null;
          throw e2;
        }
      }
      return THREE;
    })();
    return loadPromise;
  }

  /* ================= Render on-demand ================= */
  function requestRender() {
    if (!state.renderer || state.renderPending) return;
    state.renderPending = true;
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = requestAnimationFrame(function () {
      state.renderPending = false;
      state.rafId = 0;
      if (state.renderer && state.scene && state.camera) {
        state.renderer.render(state.scene, state.camera);
      }
    });
  }

  const debouncedStateRender = A.debounce(requestRender, 100);

  /* ================= Lights ================= */
  function setupLights(scene) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c4, 0.85));
    scene.add(new THREE.AmbientLight(0xffffff, 0.25));
    const dir = new THREE.DirectionalLight(0xffffff, 0.65);
    dir.position.set(12, 20, 10);
    scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0xffffff, 0.25);
    dir2.position.set(-8, 10, -6);
    scene.add(dir2);
  }

  function wallColor(name) {
    const key = String(name || "").toLowerCase();
    return WALL_COLORS[key] !== undefined ? WALL_COLORS[key] : 0xf0ede4;
  }

  /* ================= Util geometry ================= */
  function instanced(count, geometry, material) {
    const m = new THREE.InstancedMesh(geometry, material, count);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = count;
    return m;
  }

  function setInstanceAt(mesh, i, x, y, z, rx, ry, rz, sx, sy, sz) {
    const d = new THREE.Object3D();
    d.position.set(x, y, z);
    d.rotation.set(rx || 0, ry || 0, rz || 0);
    d.scale.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  }

  /* ================= Detail struktur (Tab 01) ================= */
  function buildDetail(scene, project, summary) {
    const g = project.grid || {};
    const P = A.parseIndoNumber(g.panjang_P, 7.5);
    const L = A.parseIndoNumber(g.lebar_L, 6);
    const gridX = A.parseIndoNumber(g.grid_X, 2);
    const gridY = A.parseIndoNumber(g.grid_Y, 3);
    const jumlahLantai = A.parseIndoNumber(g.jumlah_lantai, 2);
    const tinggiDinding = A.parseIndoNumber(g.tinggi_dinding, 3.5);
    const kedalaman = A.parseIndoNumber(g.kedalaman_galian, 1);
    const nX = gridX + 1, nY = gridY + 1;
    const jumlahKolom = nX * nY;

    const groups = {
      grid: new THREE.Group(),
      pondasi: new THREE.Group(),
      sloofKolom: new THREE.Group()
    };
    groups.grid.name = "grid";
    groups.pondasi.name = "pondasi";
    groups.sloofKolom.name = "sloofKolom";
    Object.keys(groups).forEach(function (k) { scene.add(groups[k]); });

    // ---- Grid Petak Awal 3D (garis tipis) ----
    const gridMat = new THREE.LineBasicMaterial({ color: 0x8a9bbd });
    const axisMat = new THREE.LineBasicMaterial({ color: 0xD4AF37 });
    for (let i = 0; i < nX; i++) {
      const x = -P / 2 + (P * i) / Math.max(1, nX - 1);
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x, 0.01, -L / 2), new THREE.Vector3(x, 0.01, L / 2)
      ]);
      groups.grid.add(new THREE.Line(geo, gridMat));
    }
    for (let j = 0; j < nY; j++) {
      const z = -L / 2 + (L * j) / Math.max(1, nY - 1);
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-P / 2, 0.01, z), new THREE.Vector3(P / 2, 0.01, z)
      ]);
      groups.grid.add(new THREE.Line(geo, gridMat));
    }
    // outline bangunan
    const outline = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-P / 2, 0.02, -L / 2), new THREE.Vector3(P / 2, 0.02, -L / 2),
      new THREE.Vector3(P / 2, 0.02, L / 2), new THREE.Vector3(-P / 2, 0.02, L / 2),
      new THREE.Vector3(-P / 2, 0.02, -L / 2)
    ]);
    groups.grid.add(new THREE.Line(outline, axisMat));

    // ---- Pondasi Batu Kali (ExtrudeGeometry lapisan) ----
    const pondW = 0.44;
    function ringShape(pw) {
      const s = new THREE.Shape();
      s.moveTo(-P / 2, -L / 2); s.lineTo(P / 2, -L / 2);
      s.lineTo(P / 2, L / 2); s.lineTo(-P / 2, L / 2); s.closePath();
      const hole = new THREE.Path();
      const w = pw;
      hole.moveTo(-P / 2 + w, -L / 2 + w); hole.lineTo(P / 2 - w, -L / 2 + w);
      hole.lineTo(P / 2 - w, L / 2 - w); hole.lineTo(-P / 2 + w, L / 2 - w); hole.closePath();
      s.holes.push(hole);
      return s;
    }
    function ringMesh(depth, y, color, pw) {
      const geo = new THREE.ExtrudeGeometry(ringShape(pw), { depth: depth, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: color }));
      mesh.position.y = y;
      return mesh;
    }
    groups.pondasi.add(ringMesh(0.10, -0.55, 0xd9c98f, pondW)); // urug pasir
    groups.pondasi.add(ringMesh(0.15, -0.45, 0xb9a86a, pondW)); // aanstamping
    groups.pondasi.add(ringMesh(0.30, -0.30, 0x6d7a94, pondW)); // batu kali
    groups.pondasi.add(ringMesh(0.20, 0.00, 0x46536e, 0.30));  // sloof

    // ---- Kolom & footplat (InstancedMesh) ----
    const kolomH = tinggiDinding * jumlahLantai;
    const kolomMat = new THREE.MeshLambertMaterial({ color: 0x8f9bb5 });
    const kolomMesh = instanced(jumlahKolom, new THREE.BoxGeometry(0.15, kolomH, 0.20), kolomMat);
    const footMesh = instanced(jumlahKolom, new THREE.BoxGeometry(0.80, 0.25, 0.80), new THREE.MeshLambertMaterial({ color: 0xd4af37 }));
    let idx = 0;
    for (let i = 0; i < nX; i++) {
      for (let j = 0; j < nY; j++) {
        const x = -P / 2 + (P * i) / Math.max(1, nX - 1);
        const z = -L / 2 + (L * j) / Math.max(1, nY - 1);
        setInstanceAt(kolomMesh, idx, x, kolomH / 2, z, 0, 0, 0, 1, 1, 1);
        setInstanceAt(footMesh, idx, x, -0.125 - 0.30, z, 0, 0, 0, 1, 1, 1);
        idx++;
      }
    }
    kolomMesh.instanceMatrix.needsUpdate = true;
    footMesh.instanceMatrix.needsUpdate = true;
    groups.sloofKolom.add(kolomMesh);
    groups.sloofKolom.add(footMesh);

    // ---- Sloof balok (kotak biasa) ----
    const sloofMat = new THREE.MeshLambertMaterial({ color: 0x46536e });
    for (let i = 0; i < nX; i++) {
      const x = -P / 2 + (P * i) / Math.max(1, nX - 1);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.20, L), sloofMat);
      b.position.set(x, 0.10, 0);
      groups.sloofKolom.add(b);
    }
    for (let j = 0; j < nY; j++) {
      const z = -L / 2 + (L * j) / Math.max(1, nY - 1);
      const b = new THREE.Mesh(new THREE.BoxGeometry(P, 0.20, 0.15), sloofMat);
      b.position.set(0, 0.10, z);
      groups.sloofKolom.add(b);
    }

    // ---- Begel (InstancedMesh cincin) ----
    const ringCount = jumlahKolom * Math.max(2, Math.round(kolomH));
    const begelMesh = instanced(ringCount, new THREE.TorusGeometry(0.11, 0.008, 4, 10), new THREE.MeshLambertMaterial({ color: 0x9a6b1f }));
    let bi = 0;
    for (let i = 0; i < nX; i++) {
      for (let j = 0; j < nY; j++) {
        const x = -P / 2 + (P * i) / Math.max(1, nX - 1);
        const z = -L / 2 + (L * j) / Math.max(1, nY - 1);
        const rings = Math.max(2, Math.round(kolomH));
        for (let r = 0; r < rings; r++) {
          const y = 0.25 + (kolomH * r) / Math.max(1, rings - 1);
          setInstanceAt(begelMesh, bi, x, y, z, Math.PI / 2, 0, 0, 1, 1, 1);
          bi++;
        }
      }
    }
    begelMesh.instanceMatrix.needsUpdate = true;
    begelMesh.count = bi;
    groups.sloofKolom.add(begelMesh);

    return groups;
  }

  /* ================= Massa rumah (Tab 02) ================= */
  function hasActive(project, keyword) {
    const kw = keyword.toLowerCase();
    const inOrnamen = (project.ornamen || []).some(function (o) {
      return o.is_aktif && String(o.nama_item || "").toLowerCase().indexOf(kw) !== -1;
    });
    const inUtil = (project.utilitas || []).some(function (u) {
      return u.is_aktif && String(u.nama_item || "").toLowerCase().indexOf(kw) !== -1;
    });
    return inOrnamen || inUtil;
  }

  function buildHipRoofGeometry(P, L, y, h) {
    // atap limasan (hip roof) dengan ridge di tengah
    const e = Math.min(P, L) / 3;
    const x0 = -P / 2, x1 = P / 2, z0 = -L / 2, z1 = L / 2;
    const top = y + h;
    const verts = [
      [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], // base 0..3
      [x0 + e, top, 0], [x1 - e, top, 0]                   // ridge 4..5
    ];
    const faces = [
      [0, 1, 5, 4], // depan
      [2, 3, 4, 5], // belakang
      [0, 4, 3],     // kiri
      [1, 2, 5]      // kanan
    ];
    const positions = [];
    const indices = [];
    verts.forEach(function (v) { positions.push(v[0], v[1], v[2]); });
    faces.forEach(function (f) {
      // triangulasi quad
      if (f.length === 4) { indices.push(f[0], f[1], f[2], f[0], f[2], f[3]); }
      else indices.push(f[0], f[1], f[2]);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function buildMassa(scene, project, summary) {
    const g = project.grid || {};
    const P = A.parseIndoNumber(g.panjang_P, 7.5);
    const L = A.parseIndoNumber(g.lebar_L, 6);
    const jumlahLantai = A.parseIndoNumber(g.jumlah_lantai, 2);
    const tinggiDinding = A.parseIndoNumber(g.tinggi_dinding, 3.5);
    const gridX = A.parseIndoNumber(g.grid_X, 2);
    const gridY = A.parseIndoNumber(g.grid_Y, 3);
    const wallH = tinggiDinding * jumlahLantai;
    const wallC = wallColor(g.warna_eksterior);

    const groups = {
      fondasi: new THREE.Group(),
      dinding: new THREE.Group(),
      partisi: new THREE.Group(),
      atap: new THREE.Group(),
      ornamen: new THREE.Group()
    };
    Object.keys(groups).forEach(function (k) { groups[k].name = k; scene.add(groups[k]); });

    // ---- Fondasi & sloof ----
    const sloofH = 0.20;
    const fondMat = new THREE.MeshLambertMaterial({ color: 0x6d7a94 });
    const sloofGeo = new THREE.BoxGeometry(P, sloofH, L);
    const sloof = new THREE.Mesh(sloofGeo, fondMat);
    sloof.position.y = sloofH / 2;
    groups.fondasi.add(sloof);

    // ---- Lantai slab ----
    const slabMat = new THREE.MeshLambertMaterial({ color: 0xd8d4c8 });
    for (let f = 0; f < jumlahLantai; f++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(P, 0.12, L), slabMat);
      slab.position.y = sloofH + tinggiDinding * f + 0.06;
      groups.partisi.add(slab);
    }

    // ---- Dinding luar ----
    const wallT = 0.15;
    const wallMat = new THREE.MeshLambertMaterial({ color: wallC });
    const wallTop = sloofH + wallH;
    function wallBox(w, h, d, x, y, z) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      b.position.set(x, y, z);
      groups.dinding.add(b);
    }
    wallBox(P, wallH, wallT, 0, sloofH + wallH / 2, -L / 2); // depan
    wallBox(P, wallH, wallT, 0, sloofH + wallH / 2, L / 2);  // belakang
    wallBox(wallT, wallH, L, -P / 2, sloofH + wallH / 2, 0); // kiri
    wallBox(wallT, wallH, L, P / 2, sloofH + wallH / 2, 0);  // kanan

    // ---- Partisi dalam (dari grid) ----
    const partMat = new THREE.MeshLambertMaterial({ color: 0xe6e2d6 });
    const nX = gridX + 1, nY = gridY + 1;
    for (let i = 1; i < nX - 1; i++) {
      const x = -P / 2 + (P * i) / Math.max(1, nX - 1);
      const p = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, L), partMat);
      p.position.set(x, sloofH + wallH / 2, 0);
      groups.partisi.add(p);
    }
    for (let j = 1; j < nY - 1; j++) {
      const z = -L / 2 + (L * j) / Math.max(1, nY - 1);
      const p = new THREE.Mesh(new THREE.BoxGeometry(P, wallH, wallT), partMat);
      p.position.set(0, sloofH + wallH / 2, z);
      groups.partisi.add(p);
    }

    // ---- Atap ----
    const roofH = Math.min(P, L) * 0.4;
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x0B1F4D });
    if (g.model_atap === "Pelana") {
      const tri = new THREE.Shape();
      tri.moveTo(-P / 2, 0); tri.lineTo(P / 2, 0); tri.lineTo(0, roofH); tri.closePath();
      const geo = new THREE.ExtrudeGeometry(tri, { depth: L, bevelEnabled: false });
      geo.translate(0, wallTop, -L / 2);
      const roof = new THREE.Mesh(geo, roofMat);
      groups.atap.add(roof);
    } else if (g.model_atap === "Limasan") {
      const geo = buildHipRoofGeometry(P, L, wallTop, roofH);
      const roof = new THREE.Mesh(geo, roofMat);
      groups.atap.add(roof);
    } else {
      const dak = new THREE.Mesh(new THREE.BoxGeometry(P + 0.3, 0.15, L + 0.3), roofMat);
      dak.position.y = wallTop + 0.075;
      groups.atap.add(dak);
    }

    // ---- Ornamen aktif (prosedural) ----
    buildOrnamen(groups, project, P, L, wallTop, wallH, sloofH);

    return groups;
  }

  function buildOrnamen(groups, project, P, L, wallTop, wallH, sloofH) {
    const orn = groups.ornamen;

    // Kisi WPC fasad (InstancedMesh bilah)
    if (hasActive(project, "kisi wpc") || hasActive(project, "wpc")) {
      const nSlats = 20;
      const slatMesh = instanced(nSlats, new THREE.BoxGeometry(0.05, wallH * 0.6, 0.03), new THREE.MeshLambertMaterial({ color: 0x7a5c38 }));
      for (let i = 0; i < nSlats; i++) {
        const x = -P / 2 + 0.2 + (P - 0.4) * i / Math.max(1, nSlats - 1);
        setInstanceAt(slatMesh, i, x, sloofH + wallH * 0.3, -L / 2 + wallH * 0.1, 0, 0, 0, 1, 1, 1);
      }
      slatMesh.instanceMatrix.needsUpdate = true;
      orn.add(slatMesh);
    }

    // Batu Alam (band bawah dinding)
    if (hasActive(project, "batu alam")) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(P, 0.8, 0.18), new THREE.MeshLambertMaterial({ color: 0x9a8a72 }));
      band.position.set(0, sloofH + 0.4, -L / 2);
      orn.add(band);
    }

    // Lisplank GRC (strip horizontal tepi atap)
    if (hasActive(project, "lisplank") || hasActive(project, "lisplang")) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(P + 0.3, 0.2, 0.2), new THREE.MeshLambertMaterial({ color: 0xd4af37 }));
      strip.position.set(0, wallTop + 0.1, -L / 2);
      orn.add(strip);
    }

    // Mahkota pilar (kolom dekoratif + tutup)
    if (hasActive(project, "mahkota pilar") || hasActive(project, "pilar")) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.5), new THREE.MeshLambertMaterial({ color: 0xd4af37 }));
      cap.position.set(-P / 2 - 0.1, sloofH + wallH, -L / 2 - 0.1);
      orn.add(cap);
    }

    // Roster (blok perforated instanced)
    if (hasActive(project, "roster")) {
      const n = 8;
      const roster = instanced(n, new THREE.BoxGeometry(0.3, 0.3, 0.1), new THREE.MeshLambertMaterial({ color: 0xc8bfa8 }));
      for (let i = 0; i < n; i++) {
        setInstanceAt(roster, i, -P / 2 + (P * i) / Math.max(1, n - 1), sloofH + wallH * 0.75, -L / 2 + 0.08, 0, 0, 0, 1, 1, 1);
      }
      roster.instanceMatrix.needsUpdate = true;
      orn.add(roster);
    }

    // Kanopi (overhang depan)
    if (hasActive(project, "kanopi")) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(P * 0.4, 0.12, 2.5), new THREE.MeshLambertMaterial({ color: 0x3a4a68 }));
      canopy.position.set(P * 0.15, sloofH + 2.6, -L / 2 - 1.2);
      orn.add(canopy);
    }

    // Pagar (tiang + rel)
    if (hasActive(project, "pagar")) {
      const postMat = new THREE.MeshLambertMaterial({ color: 0x5b5b5b });
      for (let i = 0; i < 5; i++) {
        const x = -P / 2 + (P * i) / 4;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.12), postMat);
        post.position.set(x, 0.6, -L / 2 - 2.5);
        orn.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(P, 0.1, 0.08), postMat);
      rail.position.set(0, 1.0, -L / 2 - 2.5);
      orn.add(rail);
    }
  }

  /* ================= Kamera & presets ================= */
  function cameraTarget() {
    return new THREE.Vector3(0, 1.2, 0);
  }
  function presetPosition(kind) {
    const d = 18;
    switch (kind) {
      case "Depan": return new THREE.Vector3(0, 2.5, d);
      case "Atas": return new THREE.Vector3(0, d, 0.01);
      case "Isometrik": return new THREE.Vector3(d * 0.85, d * 0.7, d * 0.85);
      default: return new THREE.Vector3(d * 0.85, d * 0.7, d * 0.85);
    }
  }
  function applyPreset(kind) {
    if (!state.camera || !state.controls) return;
    const p = presetPosition(kind);
    state.camera.position.copy(p);
    state.camera.lookAt(cameraTarget());
    state.controls.target.copy(cameraTarget());
    state.controls.update();
    requestRender();
  }

  /* ================= Toolbar ================= */
  function renderToolbar(mode) {
    const tools = document.getElementById("v3d-tools");
    if (!tools) return;
    let html = "";
    if (mode === "massa") {
      const layers = [
        ["fondasi", "Pondasi & Sloof"], ["dinding", "Dinding Luar"],
        ["partisi", "Partisi & Lantai"], ["atap", "Atap"]
      ];
      html += '<div class="btn-group--seg" id="v3d-layers">' + layers.map(function (l) {
        return '<button class="btn btn--sm v3d-layer active" data-layer="' + l[0] + '">' + esc(l[1]) + '</button>';
      }).join("") + '</div>';
    } else {
      html += '<button class="btn btn--sm" id="v3d-xray">X-Ray Sloof/Kolom</button>';
    }
    html += '<div class="btn-group--seg" id="v3d-presets">' +
      ["Isometrik", "Depan", "Atas", "Reset"].map(function (p) {
        return '<button class="btn btn--sm v3d-preset" data-preset="' + p + '">' + esc(p) + '</button>';
      }).join("") + '</div>';
    tools.innerHTML = html;

    // Layer toggle
    tools.querySelectorAll(".v3d-layer").forEach(function (b) {
      b.addEventListener("click", function () {
        const layer = b.dataset.layer;
        const grp = state.groups[layer];
        if (grp) { grp.visible = !grp.visible; b.classList.toggle("active", grp.visible); }
        requestRender();
      });
    });
    // Preset
    tools.querySelectorAll(".v3d-preset").forEach(function (b) {
      b.addEventListener("click", function () { applyPreset(b.dataset.preset); });
    });
    // X-Ray
    const xrayBtn = tools.querySelector("#v3d-xray");
    if (xrayBtn) {
      xrayBtn.addEventListener("click", function () {
        state.xray = !state.xray;
        toggleXray(state.xray);
        xrayBtn.classList.toggle("active", state.xray);
        requestRender();
      });
    }
  }

  function toggleXray(on) {
    if (!state.scene) return;
    const grp = state.groups.sloofKolom;
    if (!grp) return;
    grp.traverse(function (o) {
      if (o.isMesh && o.material) {
        if (on) { o.material.transparent = true; o.material.opacity = 0.35; o.material.depthWrite = false; }
        else { o.material.transparent = false; o.material.opacity = 1; o.material.depthWrite = true; }
      }
    });
  }

  /* ================= Open / build / dispose ================= */
  function onContextLost(e) {
    if (e) e.preventDefault();
    toast("Konteks WebGL terputus; kembali ke tampilan 2D", "error");
    closeViewer();
  }

  function resize() {
    if (!state.renderer || !state.container) return;
    const w = state.container.clientWidth || 1;
    const h = state.container.clientHeight || 1;
    state.camera.aspect = w / h;
    state.camera.updateProjectionMatrix();
    state.renderer.setSize(w, h);
  }

  async function open(mode, project, summary) {
    try {
      await ensureThree();
      if (!webglSupported()) throw new Error("WebGL tidak didukung");
    } catch (e) {
      toast("Tidak dapat membuka 3D (" + (e && e.message) + "). Tetap di mode 2D SVG.", "error");
      return;
    }

    // Tutup viewer lama jika ada
    if (state.renderer) dispose();

    const overlay = document.getElementById("viewer3d");
    const container = document.getElementById("v3d-canvas");
    const title = document.getElementById("v3d-title");
    if (!overlay || !container) return;

    state.mode = mode;
    state.project = project;
    state.summary = summary;
    state.xray = false;

    if (title) title.textContent = mode === "detail" ? "3D Detail Struktur" : "3D Massa Rumah";

    state.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false, alpha: false });
    state.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    state.renderer.setClearColor(themeClearColor(), 1);
    state.container = container;
    state.canvas = state.renderer.domElement;
    state.canvas.addEventListener("webglcontextlost", onContextLost, false);
    container.appendChild(state.canvas);

    state.scene = new THREE.Scene();
    setupLights(state.scene);

    if (mode === "detail") state.groups = buildDetail(state.scene, project, summary);
    else state.groups = buildMassa(state.scene, project, summary);

    state.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    state.camera.position.copy(presetPosition("Isometrik"));
    state.camera.lookAt(cameraTarget());

    state.controls = new THREE.OrbitControls(state.camera, state.canvas);
    state.controls.enableDamping = false;
    state.controls.target.copy(cameraTarget());
    state.controls.addEventListener("change", requestRender);
    state.controls.update();

    resize();
    state.resizeObserver = new ResizeObserver(function () { resize(); requestRender(); });
    state.resizeObserver.observe(container);

    renderToolbar(mode);
    overlay.classList.remove("hidden");
    requestRender();
  }

  function closeViewer() {
    const overlay = document.getElementById("viewer3d");
    if (overlay) overlay.classList.add("hidden");
    dispose();
    if (state.onDisposeCb) { try { state.onDisposeCb(); } catch (e) { /* abaikan */ } }
  }

  function dispose() {
    if (state.rafId) cancelAnimationFrame(state.rafId);
    state.rafId = 0;
    if (state.resizeObserver) { state.resizeObserver.disconnect(); state.resizeObserver = null; }
    if (state.controls) { try { state.controls.dispose(); } catch (e) { /* abaikan */ } state.controls = null; }
    if (state.scene) {
      state.scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); });
          else o.material.dispose();
        }
      });
      state.scene = null;
    }
    if (state.renderer) {
      if (state.canvas && state.canvas.parentNode) state.canvas.parentNode.removeChild(state.canvas);
      try { state.renderer.dispose(); } catch (e) { /* abaikan */ }
      state.renderer = null;
    }
    state.canvas = null;
    state.container = null;
    state.groups = {};
    state.mode = null;
  }

  function webglSupported() {
    try {
      const c = document.createElement("canvas");
      return !!(global.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) { return false; }
  }

  /* ================= Capture (untuk PDF) ================= */
  async function capture(mode, project, summary) {
    await ensureThree();
    if (!webglSupported()) throw new Error("WebGL tidak didukung");
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.setSize(1280, 800);
    renderer.setClearColor(themeClearColor(), 1);
    const scene = new THREE.Scene();
    setupLights(scene);
    const camera = new THREE.PerspectiveCamera(40, 1280 / 800, 0.1, 200);
    camera.position.copy(presetPosition("Isometrik"));
    camera.lookAt(cameraTarget());
    if (mode === "detail") buildDetail(scene, project, summary);
    else buildMassa(scene, project, summary);
    // render sinkron 1 frame
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL("image/png");
    scene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) { if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); }); else o.material.dispose(); }
    });
    renderer.dispose();
    return dataUrl;
  }

  /* ================= 3D tertanam (Live Preview Studio) ================= */
  const embedded = {
    renderer: null, scene: null, camera: null, controls: null,
    container: null, canvas: null, resizeObserver: null,
    project: null, summary: null, mode: "massa"
  };

  function resizeEmbedded() {
    if (!embedded.renderer || !embedded.container) return;
    const w = embedded.container.clientWidth || 1;
    const h = embedded.container.clientHeight || 1;
    if (embedded.camera) { embedded.camera.aspect = w / h; embedded.camera.updateProjectionMatrix(); }
    embedded.renderer.setSize(w, h);
  }

  function disposeEmbedded() {
    if (embedded.resizeObserver) { embedded.resizeObserver.disconnect(); embedded.resizeObserver = null; }
    if (embedded.controls) { try { embedded.controls.dispose(); } catch (e) { /* abaikan */ } embedded.controls = null; }
    if (embedded.scene) {
      embedded.scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { if (Array.isArray(o.material)) o.material.forEach(function (m) { m.dispose(); }); else o.material.dispose(); }
      });
      embedded.scene = null;
    }
    if (embedded.renderer) {
      if (embedded.canvas && embedded.canvas.parentNode) embedded.canvas.parentNode.removeChild(embedded.canvas);
      try { embedded.renderer.dispose(); } catch (e) { /* abaikan */ }
      embedded.renderer = null;
    }
    embedded.canvas = null;
    embedded.container = null;
  }

  async function mountEmbedded(container, project, summary, mode) {
    if (!container) return null;
    try { await ensureThree(); if (!webglSupported()) return null; }
    catch (e) { return null; }
    disposeEmbedded();
    embedded.mode = mode || "massa";
    embedded.project = project;
    embedded.summary = summary;
    embedded.container = container;
    embedded.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
    embedded.renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    embedded.renderer.setClearColor(themeClearColor(), 1);
    embedded.canvas = embedded.renderer.domElement;
    container.appendChild(embedded.canvas);
    embedded.scene = new THREE.Scene();
    setupLights(embedded.scene);
    if (embedded.mode === "detail") buildDetail(embedded.scene, project, summary);
    else buildMassa(embedded.scene, project, summary);
    embedded.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    embedded.camera.position.copy(presetPosition("Isometrik"));
    embedded.camera.lookAt(cameraTarget());
    embedded.controls = new THREE.OrbitControls(embedded.camera, embedded.canvas);
    embedded.controls.enableDamping = false;
    embedded.controls.target.copy(cameraTarget());
    embedded.controls.addEventListener("change", function () {
      if (embedded.renderer && embedded.scene && embedded.camera) embedded.renderer.render(embedded.scene, embedded.camera);
    });
    embedded.controls.update();
    resizeEmbedded();
    embedded.resizeObserver = new ResizeObserver(function () {
      resizeEmbedded();
      if (embedded.renderer && embedded.scene && embedded.camera) embedded.renderer.render(embedded.scene, embedded.camera);
    });
    embedded.resizeObserver.observe(container);
    embedded.renderer.render(embedded.scene, embedded.camera);
    return {
      resetCamera: resetEmbeddedCamera,
      dispose: disposeEmbedded,
      requestRender: function () { if (embedded.renderer && embedded.scene && embedded.camera) embedded.renderer.render(embedded.scene, embedded.camera); }
    };
  }

  function resetEmbeddedCamera() {
    if (!embedded.camera || !embedded.controls) return;
    embedded.camera.position.copy(presetPosition("Isometrik"));
    embedded.camera.lookAt(cameraTarget());
    embedded.controls.target.copy(cameraTarget());
    embedded.controls.update();
    if (embedded.renderer) embedded.renderer.render(embedded.scene, embedded.camera);
  }

  function rotateEmbeddedCamera(stepRad) {
    if (!embedded.camera || !embedded.controls) return;
    const center = cameraTarget();
    const dx = embedded.camera.position.x - center.x;
    const dz = embedded.camera.position.z - center.z;
    const radius = Math.sqrt(dx * dx + dz * dz) || 1;
    const angle = Math.atan2(dx, dz) + stepRad;
    embedded.camera.position.x = center.x + radius * Math.sin(angle);
    embedded.camera.position.z = center.z + radius * Math.cos(angle);
    embedded.camera.lookAt(center);
    embedded.controls.target.copy(center);
    embedded.controls.update();
    if (embedded.renderer) embedded.renderer.render(embedded.scene, embedded.camera);
  }

  function captureEmbeddedFrame() {
    if (!embedded.renderer || !embedded.scene || !embedded.camera) return null;
    embedded.renderer.render(embedded.scene, embedded.camera);
    try { return embedded.renderer.domElement.toDataURL("image/png"); }
    catch (e) { return null; }
  }

  function embeddedIsReady() { return !!(embedded.renderer && embedded.scene && embedded.camera); }

  const ThreeViewer = {
    open: open,
    close: closeViewer,
    dispose: dispose,
    requestRender: requestRender,
    capture: capture,
    mountEmbedded: mountEmbedded,
    disposeEmbedded: disposeEmbedded,
    resetEmbeddedCamera: resetEmbeddedCamera,
    rotateEmbeddedCamera: rotateEmbeddedCamera,
    captureEmbeddedFrame: captureEmbeddedFrame,
    embeddedIsReady: embeddedIsReady,
    isOpen: function () { return !!state.renderer && !!state.scene; },
    setOnDispose: function (cb) { state.onDisposeCb = cb; }
  };

  global.ThreeViewer = ThreeViewer;
})(window);
