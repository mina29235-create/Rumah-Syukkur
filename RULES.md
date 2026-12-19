# RULES.md — Kontrak Arsitektur & Aturan Anti-Bug

Web App Internal **Kalkulator RAB & Kontrol Proyek Konstruksi** (tanpa sistem lisensi, kuota akun, payment gateway, atau anti-scraping).

## 1. Struktur Repositori & Keamanan Git

- `/frontend/` — seluruh kode web statis: HTML5, Tailwind CSS, Vanilla JS ES6 tanpa build step berat (siap buka lokal, Netlify, atau Vercel).
- `/gas/Code.gs` — satu-satunya file backend Google Apps Script.
- `/.gitignore` — WAJIB berisi: `gas/`, `*.gs`, `.clasp.json`, `.env`, `node_modules/`, `*.log`, `.DS_Store`, `Thumbs.db`.
- Dilarang menulis API key, Spreadsheet ID asli, token Telegram, atau PIN plain-text langsung di `/frontend/`.
- ID spreadsheet disimpan di `PropertiesService.getScriptProperties()` pada `Code.gs`.

## 2. Kontrak 8 Tab Existing Google Sheets (JANGAN UBAH NAMA ATAU RUSAK RUMUSNYA)

Baca seluruh tab dengan pemetaan nama header baris 1 (`buildHeaderMap_`), BUKAN indeks kolom keras:

1. `DB_Harga` (97 item): `kode_item, kategori, nama_bahan, merk_default, tipe_seri, spesifikasi, satuan_beli, kapasitas_konversi, harga_satuan, harga_per_satuan_pakai, rentang_min_rp, rentang_max_rp, wilayah, status_data, sumber_catatan`.
2. `Katalog_Merek` (72 SKU): `kode_item_induk, kategori, nama_bahan, merk, tipe_seri, harga_satuan_rp, kelas, catatan_pasar_jatim, harga_default_aktif, selisih_vs_default_%`.
3. `DB_AHSP` (240 baris, 41 kode): `kode_ahsp, tahap, nama_pekerjaan_awam, satuan_pekerjaan, kode_item_bahan, koefisien, faktor_waste, nama_bahan, merk_default, harga_per_satuan_pakai, biaya_per_satuan_pekerjaan, catatan`.
4. `Log_Import_Master`: `waktu_import, nama_file, pelapor, jumlah_item_baru, jumlah_item_diubah, jumlah_baris_dilewati, status_import, catatan`.
5. `Master_Provinsi` (38 provinsi, acuan Jawa Timur IKK `99.28`): `id_provinsi, provinsi, pulau, ikk_bps_2026, faktor_vs_jatim, koreksi_pabrikan, koreksi_alam, koreksi_upah, est_semen_40kg_rp, est_pasir_beton_rp, tahun_ref, sumber_data`.
6. `Override_Harga_Provinsi`: `id_provinsi, provinsi, kode_item, nama_bahan, harga_lokal_rp, nama_toko, status_data, tgl_update, catatan`.
7. `Antrean_Update_Nasional`: `id_usulan, tgl_tarik, kode_item, nama_bahan, harga_lama_rp, harga_usulan_rp, selisih_persen, sumber_data, status_review, catatan`.
8. `App_Settings` (42 parameter): `kunci_setting, kategori, nilai, tipe_data, deskripsi, updated_at`.

## 3. Aturan Integritas Data & Anti-Bug Wajib

- **Parsing Angka:** helper `parseIndoNumber(val, fallback)` di frontend & backend, aman membaca number JS, string `"Rp 68.000"`, `"1.250,50"`, `"1250.50"`, menolak `NaN`/`Infinity`.
- **Anti Pembagian Nol & Negatif:** seluruh pembagian wajib cek `penyebut > 0`; `kapasitas_konversi` minimal `> 0`; `luasDindingBersih = Math.max(0, luasKotor - luasBukaan)`.
- **Batas 50.000 Karakter Sel Sheet:** dilarang menulis string JSON/base64 > 40.000 karakter ke satu sel. Snapshot JSON besar disimpan ke Google Drive (`drive_snapshot_id`), hanya tulis ringkasan + ID file ke tab `Rekap_RAB_Freeze`. Logo `App_Settings` wajib URL atau data-URI terkompresi < 30 KB jika disimpan di sel.
- **Anti-Duplicate / Idempotency:** semua operasi tambah transaksi (nota, progres, kasbon, stok, absensi) wajib kirim `client_tx_id` (UUID). Backend memeriksa `client_tx_id` di bawah `LockService.getScriptLock().waitLock(15000)` sebelum menulis baris baru.
- **Format Respons Backend Seragam:** semua endpoint mengembalikan `{ ok: boolean, code: string, data: any, message: string, serverTime: string }`.
- **Keamanan Input:** escape seluruh teks bebas saat render ke HTML/SVG (anti-XSS). Saat ekspor Excel/CSV, beri prefix `'` bila teks bebas dimulai `=`, `+`, `-`, atau `@` (anti formula injection).
- **Rumus Apps Script:** saat `Code.gs` menyisipkan rumus via `setFormula()`, selalu gunakan sintaks EN-US (koma `,` dan titik `.`).

## 4. Aturan UI Non-Template

- Latar `#F7F6F2`, border `1px solid #D6D3CB`, sudut `4-6px`, primer `#0B1F4D`, aksen `#D4AF37`, bahaya `#800000`.
- Font `IBM Plex Sans` + `IBM Plex Mono` (`tabular-nums`).
- Tanpa gradien ungu-biru, glassmorphism, bayangan tebal, emoji menu, atau 4 kartu KPI warna-warni.

## 5. Larangan

- Dilarang meninggalkan `// TODO`, fungsi kosong, atau `alert()` bawaan browser. Gunakan toast & modal kustom.
