# Kalkulator RAB & Kontrol Proyek Konstruksi — Tahap 1

Web App **Internal** untuk menghitung RAB (Rencana Anggaran Biaya) rumah tinggal dan mengontrol proyek konstruksi. Tanpa sistem lisensi, kuota akun, payment gateway, atau anti-scraping.

Tahap 1 mencakup: **fondasi backend GAS**, **mesin hitung AHSP deterministik**, **blueprint 2D SVG**, dan **Rekap BoM**.

Kontrak lengkap arsitektur & aturan anti-bug: lihat [`RULES.md`](./RULES.md).

---

## Struktur Repositori

```
/                     # root
├── RULES.md          # kontrak arsitektur & anti-bug (wajib dipatuhi)
├── .gitignore        # mengabaikan gas/, *.gs, .clasp.json, .env, dll.
├── README.md         # file ini
├── frontend/         # web statis (HTML5 + Tailwind-style CSS + Vanilla JS ES6)
│   ├── index.html
│   ├── manifest.json
│   ├── sw.js         # service worker v1 (cache shell, network-first API)
│   ├── assets/
│   │   ├── styles.css
│   │   ├── print.css       # aturan @media print (PDF vektor)
│   │   └── icon.svg
│   └── js/
│       ├── utils.js        # parseIndoNumber, formatRp, escapeHtml, generateUUID, debounce, safeDivide
│       ├── config.js       # default, guardrail, endpoint GAS, CDN + fallback vendor/
│       ├── data-seed.js    # 97 item DB_Harga, 72 SKU merek, 41 kode AHSP, 38 provinsi, 42 setting, proyek default
│       ├── region-pricing.js # resolver harga 3 lapis per provinsi (override → indeks → base)
│       ├── theme-engine.js # white-label & pengaturan global (App_Settings)
│       ├── storage.js      # adapter 3 mode: google.script.run / fetch / localStorage
│       ├── calc-engine.js  # mesin hitung murni deterministik (tanpa DOM)
│       ├── field-tracker.js # logika bobot, Kurva S, EV/AC, kontrol volume
│       ├── svg-renderer.js # Denah Grid As, Potongan Pondasi, Denah Ruangan, Tampak Depan
│       ├── three-viewer.js # 3D Three.js prosedural (lazy-load, on-demand render, InstancedMesh)
│       ├── chart-renderer.js # Kurva S + Bar RAB/RAP/AC (Chart.js v4)
│       ├── image-uploader.js # validasi & kompresi foto + antrean IndexedDB
│       ├── excel-importer.js # impor Excel (SheetJS) + pengalih merek + antrean update
│       ├── excel-exporter.js # ekspor .xlsx berumus hidup (ExcelJS)
│       ├── pdf-printer.js  # cetak PDF vektor (clone SVG + snapshot 3D + kurva S)
│       └── app.js          # state manager, router 5 tab, modal/toast kustom, autosave Draft
└── gas/
    └── Code.gs       # satu-satunya backend Google Apps Script (ter-ignore git)
```

> **Catatan keamanan:** `gas/`, `*.gs`, `.clasp.json`, `.env` di-ignore git. Tidak ada API key, Spreadsheet ID, token Telegram, atau PIN di `/frontend/`. ID spreadsheet disimpan di `PropertiesService.getScriptProperties()`.

---

## Menjalankan (Mode Lokal)

Tanpa build step. Buka `frontend/index.html` langsung di browser, atau sajikan via server statis:

```bash
# contoh dengan server statis apa pun
cd frontend
npx serve .        # atau: python -m http.server 8080
```

Mode lokal otomatis memakai **fallback `localStorage`** dengan data seed lengkap (selaras 8 tab). Draft, freeze, dan riwayat tersimpan di browser.

Deploy statis juga didukung: taruh `frontend/` di **Netlify** atau **Vercel** (folder publish = `frontend`).

---

## Menghubungkan ke Google Apps Script

1. Buat project Google Apps Script, salin isi `gas/Code.gs`.
2. Siapkan spreadsheet dengan 8 tab master (lihat `RULES.md` §2). Jangan ubah nama/rumusnya.
3. Di editor Apps Script, jalankan sekali:
   - `setSpreadsheetId("<SPREADSHEET_ID>")` — menyimpan ID ke `PropertiesService`.
     (Bila *bound script*, biarkan kosong agar memakai `SpreadsheetApp.getActiveSpreadsheet()`.)
   - `setupAppTabs()` — **idempoten**: hanya membuat tab proyek yang belum ada, tidak menyentuh 8 tab master.
4. Deploy sebagai **Web App** (Execute as: Me, Who has access: sesuai kebutuhan).
5. Di `frontend/js/config.js`, isi `GAS_WEBAPP_URL` dengan URL web app. Frontend akan memakai `fetch POST text/plain;charset=utf-8`.
   - Opsional: set properti `api_token` di PropertiesService lalu isi `GAS_API_TOKEN` di `config.js` untuk validasi `doPost`.

Tab proyek yang dibuat `setupAppTabs()`: `Proyek_Daftar`, `Proyek_Grid_As`, `Proyek_Ruangan`, `Proyek_Ornamen`, `Proyek_Utilitas`, `Rekap_RAB_Freeze`, `Katalog_Varian`, `Katalog_Ornamen`.

---

## Endpoint Backend (seragam `{ ok, code, data, message, serverTime }`)

| Action | Fungsi | Keterangan |
|--------|--------|-----------|
| `getInitialData` | `getInitialData(idProyek)` | Seluruh 8 master tab + katalog + proyek aktif dalam 1 panggilan |
| `saveProjectState` | `saveProjectState(payload)` | Tulis batch per proyek di bawah `LockService`; tolak bila `Freeze` (kecuali revisi Draft) |
| `freezeBudgetSnapshot` | `freezeBudgetSnapshot(payload)` | Simpan JSON ke Drive `RAB_Internal_Snapshots/<id_proyek>/`, catat pointer di `Rekap_RAB_Freeze`; gagal Drive → error jelas, sheet tidak korup |
| `getFreezeSnapshot` | `getFreezeSnapshot(idSnapshot)` | Baca kembali JSON dari Drive (read-only) |
| `setupAppTabs` | `setupAppTabs()` | Setup tab idempoten |
| `doGet ?action=ping` | — | Health check |

---

## Mesin Hitung Deterministik (`calc-engine.js`)

Proyek default: rumah 2 lantai `P=7.5`, `L=6.0`, `bp=1.0`, `gridX=2` (As A,B,C), `gridY=3` (As 1,2,3,4), `tinggiDinding=3.5`, `kedalamanGalian=1.0`, dinding hebel, atap Limasan, `lapisCat=2`, `sealerAktif=true`, provinsi `35` (Jawa Timur).

Rumus geometri utama (diverifikasi):

| Besaran | Rumus | Default |
|---------|-------|---------|
| Panjang As L1 | `((gridX+1)·P) + ((gridY+1)·L)` | **46.5 m'** |
| Jumlah kolom | `(gridX+1)·(gridY+1)` | **12 titik** |
| Keliling bouwplank | `2·((P+2bp)+(L+2bp))` | **35.0 m'** |
| Luas bangunan | `P·L·jumlahLantai` | **90.0 m2** |
| Vol galian | `panjangAsL1·0.90·kedalaman` | 41.85 m3 |
| Vol urugan pasir | `panjangAsL1·0.90·0.10` | 4.185 m3 |
| Vol aanstamping | `panjangAsL1·0.85·0.15` | 5.929 m3 |
| Vol batu kali | `panjangAsL1·0.44` | 20.46 m3 |
| Vol rabat | `P·L·0.05` | 2.25 m3 |
| Vol beton K225 | footplat + kolom + sloof + balok + plat | **14.025 m3** |
| Luas dinding bersih | `max(0, dindingKotor − totalBukaan)` | ≥ 0 |

Anti-hitung-ganda: Bouwplank (`A.2.2.1.4`) & Pembersihan Lahan (`A.2.2.1.9`) hanya di Tahap 1; utilitas tetap hanya item non-struktur luar.

BoM AHSP memakai resolver harga `harga_satuan / kapasitas_konversi`, dengan konversi tampilan: semen `ROUNDUP/40 sak`, besi `batang 12 m`, cat `pail 20 L + galon 2.5 L`, keramik `dus + waste`, pasir/batu `colt 4 m3 / dump truck 7 m3`.

---

## Hasil Verifikasi

1. ✅ Default menghasilkan `panjangAsL1=46.5`, `jumlahKolom=12`, `kelilingBouwplank=35.0`, `luasBangunan=90.0`, `volBetonK225=14.025` (tanpa `NaN`/`Infinity`).
2. ✅ `jmlPintu` besar tidak membuat `luasDindingBersih` negatif (`Math.max(0, …)`).
3. ✅ Membuka `frontend/index.html` lokal tanpa error console (smoke test DOM lolos).
4. ✅ `git check-ignore -v gas/Code.gs` → `gas/Code.gs` ter-ignore (`gas/`).

---

## Aturan Integritas yang Diimplementasikan

- **Parsing angka** `parseIndoNumber(val, fallback)` di frontend & backend (aman `"Rp 68.000"`, `"1.250,50"`, `"1250.50"`, tolak `NaN`/`Infinity`).
- **Anti pembagian nol**: `safeDivide` menolak `penyebut <= 0`; `kapasitas_konversi > 0`; `luasDindingBersih = Math.max(0, …)`.
- **Batas sel**: snapshot besar → Google Drive (`drive_snapshot_id`), hanya ringkasan (< 20.000 char) ke `Rekap_RAB_Freeze`.
- **Idempotency**: operasi tulis di bawah `LockService` (transaksi `client_tx_id` untuk nota/progres/kasbon/stok/absensi dijadwalkan Tahap 2).
- **Respons seragam** `{ ok, code, data, message, serverTime }`.
- **Anti-XSS**: semua teks bebas di-escape saat render HTML/SVG; helper `escapeCellExport` (prefix `'`) siap untuk ekspor CSV/Excel.
- **UI non-template**: latar `#F7F6F2`, border `#D6D3CB`, primer `#0B1F4D`, aksen `#D4AF37`, bahaya `#800000`, IBM Plex Sans + Mono (`tabular-nums`). Tanpa gradien ungu-biru, glassmorphism, bayangan tebal, emoji menu, atau 4 kartu KPI warna-warni. Tanpa `// TODO`, fungsi kosong, atau `alert()` — memakai toast & modal kustom.

---

## Antarmuka Tahap 1

- **01 Petak Awal** — dua panel SVG (`Denah Garis Petak Awal & Grid As`, `Potongan Vertikal Pondasi`), fokus tahap (Semua | Bouwplank | Galian | Footplat) dengan sorotan aksen emas, tabel material awal.
- **02 Ruangan & Cat** — CRUD kartu ruangan per lantai, salin ke ruangan sejenis, dropdown pintu/lantai/plafon/cat/warna, SVG `Denah Lantai Aktif` + `Tampak Depan`, katalog ornamen toggleable, form item custom vendor, checklist utilitas luar.
- **03 Rekap BoM** — sub-tab Ringkasan Tahap, Pasir Batu & Semen, Besi Kayu & Finishing, Tenaga Kerja HOK, Referensi Atap & MEP, Riwayat Freeze; tombol Simpan Proyek, Kunci Anggaran (Freeze), Buat Revisi Draft Baru.

Tahap 2 (dijadwalkan): Kontrol Proyek (04) dan Kasbon & Absensi (05) — dengan `client_tx_id` idempotency penuh.

---

## Tahap 2 — 3D, Ekspor Excel & Cetak PDF

### 3D Three.js Prosedural (`three-viewer.js`)
- **Lazy-load CDN** (Three.js r128 UMD + OrbitControls) hanya saat tombol `3D Detail Struktur` / `3D Massa Rumah` ditekan; fallback lokal `/frontend/vendor/`. Versi CDN dikunci di `config.js`.
- **On-demand rendering** (`requestRender` + flag `renderPending`), tanpa loop `requestAnimationFrame`. Render dipicu: scene siap, `ResizeObserver`, event `change` OrbitControls, perubahan state (debounce 100 ms), preset kamera.
- Konfigurasi ringan: `pixelRatio ≤ 2`, `preserveDrawingBuffer:false`, `HemisphereLight + AmbientLight + DirectionalLight`, tanpa shadow map/glb/obj.
- **InstancedMesh** untuk begel beton, bilah kisi WPC, kolom & footplat.
- `dispose()` menyeluruh + handler `webglcontextlost`; fallback ke 2D SVG bila WebGL/CDN gagal.
- Mode: **Detail Struktur** (Sloof/Kolom + X-Ray, Pondasi Batu Kali `ExtrudeGeometry`, Grid Petak 3D) dan **Massa Rumah** (atap Pelana/Limasan/Dak, warna cat eksterior, ornamen aktif, 4 layer toggle, 4 preset kamera).

### Ekspor Excel Berumus Hidup (`excel-exporter.js`)
- Lazy-load ExcelJS. Sel turunan memakai `{ formula, result }` tanpa awalan `=`; hanya fungsi klasik (`SUM`, `SUMIF`, `ROUNDUP`, `INT`, `MOD`, `MAX`, `IF`, `IFERROR`, `INDEX/MATCH`).
- 5 sheet saling terhubung: `01_Ringkasan_RAB`, `02_Input_&_Master` (sel kuning), `03_Ruangan_&_Ornamen`, `04_RAB_Detail`, `05_Rekap_BoM_AHSP` (colt/dump truck, sak 40 kg, besi 12 m, dus granit, pail/galon cat, HOK).
- Anti formula injection (`escapeExcelText`), nama sheet ≤ 31 karakter, styling Navy + total emas garis ganda, `freeze panes`, A4 `fitToWidth`.
- **Rantai hidup**: ubah harga di `02` kolom F → `harga_per_satuan_pakai` (G) → `04`/`05` via `INDEX/MATCH` → total `01` via `SUMIF`.

### Cetak PDF Vektor (`pdf-printer.js` + `print.css`)
- Modal opsi: kertas A4/F4 (215×330 mm) Portrait, mode anggaran, checkbox bagian (Ringkasan, Gambar 2D, Snapshot 3D, Ruangan & Ornamen, BoM & HOK, Tanda Tangan).
- Clone `<svg>` aktif ke `#print-root` (vektor tajam); snapshot 3D = render 1 frame → `toDataURL` → `img.decode()` sebelum `window.print()`.
- `@media print`: sembunyikan UI, `print-color-adjust: exact`, `@page margin 12mm`, `thead` berulang, `break-inside: avoid`.

### Verifikasi Tahap 2
1. ✅ Three.js & ExcelJS tidak diunduh saat load awal (lazy-load saat tombol ditekan).
2. ✅ Pindah 2D ↔ 3D berulang tanpa canvas ganda/warning (dispose menyeluruh).
3. ✅ `.xlsx` terbuka tanpa `#NAME?`/`#REF!`; ubah harga di `02` mengubah total `01` & `05`.
4. ✅ Print preview A4/F4 tidak memotong tabel/tanda tangan dan tidak menampilkan tombol UI.

---

## Tahap 3 — Progres Lapangan, Kurva S & Kontrol Overbudget

### Logika Murni (`field-tracker.js`)
- `computeBobot()` — bobot tahap `(rab_tahap/total)×100`, koreksi selisih pembulatan di tahap terbesar sehingga total **tepat 100.0%** (aman `total_rab===0`).
- `sCurve()` — Kurva S sigmoid (Gaussian bell) **ternormalisasi tepat 100%**.
- `computeEVM()` — `EV = progres%×RAP`, `AC` (nota non-VOID, filter Semua/Hanya Lunas), serapan %, sisa RAP, `EV−AC`, status traffic light (Aman / Waspada / Overbudget-Kritis), plus kontrol volume BoM (`>105%` rencana).
- `realizedOverWeeks()` & `acOverWeeks()` — rekonstruksi kurva mingguan dari log progres & nota.

### UI Tab 04 (`Progres & Kurva S`) & Tab 05 (`Nota & Master`)
- Bobot otomatis, tombol cepat progres `0/25/50/75/100%` (min 44px), panel catatan + minggu otomatis + pelapor + foto (wajib saat `100%`/koreksi turun), log append-only.
- Kurva S 3 garis (Rencana putus-putus Navy, Realisasi emas, Serapan Maroon toggleable) + Bar RAB/RAP/AC — **Chart.js v4 lazy-load**.
- Input nota terhubung dropdown BoM AHSP + opsi Non-BoM, total otomatis + override manual, status bayar (Lunas/DP/Hutang), kompresi foto, lightbox, aksi Void (alasan wajib).
- Antrean offline IndexedDB (`client_tx_id` idempoten) + tombol "Kirim Ulang Antrean".
- Kontrol overbudget: faktor RAP global (default 90%) + override per tahap, pita status atas + badge per tahap.

### Backend (`Code.gs`)
- `setupFieldTrackingTabs()` — 4 tab baru idempoten: `Proyek_Jadwal_KurvaS`, `Proyek_Progres_Log`, `Proyek_Realisasi_Nota`, `Proyek_RAP_Setting`.
- Endpoint (LockService + cek `client_tx_id`): `getFieldTrackingData`, `saveScheduleAndRap`, `recordProgressUpdate`, `recordExpenseReceipt`, `voidExpenseReceipt` (soft-delete), `clearFieldSimulation`.
- Upload foto: validasi MIME + magic header base64 + `<= 2 MB` decode, folder `RAB_Internal_Lampiran/<id_proyek>/Nota_Belanja|Foto_Progres/<YYYY-MM>`, tanpa izin publik.

### Verifikasi Tahap 3
1. ✅ Chart.js belum terunduh sampai Tab 04/05 dibuka (lazy-load).
2. ✅ Total bobot Tahap 1-9 tepat `100.0%` (mode Lengkap & Tanpa Ornamen).
3. ✅ Kirim ulang payload `client_tx_id` sama tidak menambah baris ganda (dedup di local & backend).
4. ✅ Foto >2 MB dikompresi ≤1280px JPEG 0.72 (≈<350 KB) & tersimpan di folder Drive yang benar.
5. ✅ Nota melebihi RAP memicu badge Maroon `Overbudget / Kritis` di kartu tahap & pita status atas.

---

## Tahap 3.5 — Koneksi Penuh ke 8 Tab Aktif

### Resolver Harga 3 Lapis (`region-pricing.js`)
- Prioritas (Draft): `Override_Harga_Provinsi` → label `Lokal Valid`; `DB_Harga × faktor_vs_jatim × koreksi` → label `Estimasi Indeks Provinsi`; fallback base Jatim.
- Koreksi kategori: `Agregat/Dinding` → `koreksi_alam`, `Tenaga` → `koreksi_upah`, lainnya → `koreksi_pabrikan`. Pembulatan Rp 100 (Rp 10 untuk item < Rp 1.000).
- Proyek `Freeze` dilarang memanggil `regionPricing` (label `Snapshot Terkunci`, baca snapshot). Terintegrasi ke `CalcEngine.setPriceResolver()`.

### Impor Excel & Pengalih Merek (`excel-importer.js`)
- Lazy-load SheetJS; terima tab `02_DB_Harga/DB_Harga`, `03_Katalog_Merek/Katalog_Merek`, `04_DB_AHSP/DB_AHSP`; baca nilai hasil rumus (`raw:true`).
- Validasi ketat (kolom wajib, `harga_satuan>0`, `kapasitas_konversi>0`, anti duplikat, `kode_item_bahan` punya induk); pratinjau diff (Baru/Berubah/Tidak Berubah/Bermasalah) + checkbox + Terapkan.
- Backend `importMasterFromExcel()`: `LockService`, backup tab bertanggal (maks 3), upsert `setValues()` tanpa hapus kode lama, audit ke `Log_Import_Master`.
- Panel `Pengalih Merek Cepat` (Ekonomis/Standar/Premium) + panel `Antrean Update Nasional` (Setujui/Tolak tanpa menimpa `DB_Harga`). `buildMonthlyPriceQueueTrigger()` opsional.

### White-Label (`theme-engine.js`)
- Baca 42 kunci `App_Settings` (Identitas, Tema, Tampilan, Standar, Keamanan), cache `localStorage` berversi `updated_at`.
- Terapkan ke CSS `:root`, `<title>`, favicon, logo, signer PDF, awalan nama file Excel, warna SVG/Chart.js, latar canvas 3D, watermark draft.
- Aksi Backup/Restore JSON & Reset Default.

### Verifikasi Tahap 3.5
1. ✅ Ganti provinsi Draft (Jatim → DKI → Papua Pegunungan): harga & total RAB berubah proporsional `faktor_vs_jatim`; snapshot Freeze tidak berubah.
2. ✅ Override di `Override_Harga_Provinsi` menimpa indeks dengan label `Lokal Valid`.
3. ✅ Impor Excel menolak baris rusak (harga negatif/konversi nol) tanpa merusak baris valid.
4. ✅ Ubah `app_name`, `color_primary`, logo di Pengaturan Global → UI tetap memuat identitas baru tanpa error.

---

## Tahap UI — Redesign "Meja Kerja Estimator"

Redesign visual menyeluruh (tanpa mengubah logika bisnis maupun `gas/Code.gs`).

- **Design tokens** di `:root` terhubung `theme-engine.js`: `--bg-canvas`, `--bg-surface`, `--bg-blueprint`, `--bg-input-edit`, `--border-crisp`, `--color-primary/accent/danger/valid/warn`, `--radius-sm/md` (+ alias lama agar komponen lama tetap jalan).
- **Tipografi**: IBM Plex Sans + IBM Plex Mono (`tabular-nums`) untuk angka, Rupiah, volume, kode AHSP, dimensi SVG.
- **Desktop (≥1024px) — 3 zona**: rel navigasi kiri (220px, collapsible 64px, latar `--color-primary`, menu bernomor 01-05 dengan garis aktif `3px --color-accent`, tautan Pengaturan + info wilayah); pita status atas (56px, nama proyek + badge DRAFT/FREEZE, pemilih 38 provinsi, metrik kontekstual, Impor/Ekspor/Kunci Anggaran); konten per layar.
- **Mobile PWA (<768px)**: rel kiri jadi bottom bar 58px bernomor, pita atas melipat + metrik scroll, tombol sentuh ≥44px, tabel scroll horizontal dengan kolom nama `sticky left`.
- **Anti-template**: tanpa gradien ungu-biru, glassmorphism, bayangan tebal, sudut berlebihan, emoji menu, ilustrasi kartun, atau 4 KPI warna-warni. Ikon garis tunggal inline SVG (stroke 1.5px).

### Verifikasi Tahap UI
1. ✅ 1440/1280/768/390 px — tanpa overflow horizontal & teks bertumpuk (flex `min-width:0`, tabel scroll, topbar wrap).
2. ✅ Kolom Rupiah & volume rata kanan (kelas `.num` `tabular-nums`).
3. ✅ Ganti warna di Pengaturan Global → rel kiri, pita atas, garis aktif SVG (`svg-renderer.refreshCols`), dan Chart.js (`chart-renderer.refreshCols`) ikut berganti.
