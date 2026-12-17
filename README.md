# EIGER BANJAR — Pusat Operasional Store Head

Aplikasi web operasional harian Store Head yang bekerja **100% di browser (offline-first, tanpa server, tanpa database cloud)**. Data penjualan, stok, master artikel, promo, jadwal shift, dan blind counting tersimpan aman di perangkat masing-masing toko.

> **Website ini dibuat oleh Muhammad Naufal Adib**

---

## Fitur Utama

1. **Beranda (Morning Command Center) & Laporan WhatsApp**
   - Sales dihitung dari **Gross Amount** (penjualan voucher otomatis tidak dimasukkan), **Transaksi = Invoice No unik**, **UPT** mengecualikan Paper Bag / Packing WAB, serta **KPI Endless Aisle** terpisah (tetap masuk sales toko).
   - **Prioritas Aksi Store Head** otomatis (produk kosong di display, kepatuhan display, blast Story WA, dan selisih blind counting) + generator **Laporan Harian WhatsApp** siap kirim.
2. **Performa RA & Target**
   - Hitung otomatis **Sales Gross, Transaksi unik, UPT, BS/ATV, Endless Aisle, kontribusi %, dan peringkat** per RA.
   - Mode **Coaching RA** serta pengaturan target bulanan toko, Endless Aisle, dan target per RA.
3. **Analisa Penjualan**
   - Tren harian, peta panas jam & hari ramai, kategori, produk terlaris (dengan foto produk), promo & tipe transaksi, serta tab khusus **Endless Aisle**.
4. **Promo & Story WA (Studio Poster Otomatis)**
   - Desain poster **Story WA (9:16 · 1080×1920)** dan **Feed (1:1 · 1080×1080)** untuk **1 Produk** maupun **Katalog 4 Produk (Grid 2×2)** — langsung unduh PNG HD + salin caption WA.
   - Manajemen **Promo Berjalan** (Diskon %, Potongan Rp, Harga Spesial, Label Khusus) dan **pencocokan otomatis Excel Promo HO × Inventory Toko**.
5. **Stok, Kepatuhan Display & Cek Produk**
   - **Kepatuhan Display** (*By generic*: cukup minimal 1 perwakilan warna & ukuran dari tiap generic/artikel terpajang di sales area), otomatis mengecualikan *Eigerindo Voucher, Eco Friendly Shopping Bag, dan Drawstring Bags* (dapat diubah di Pengaturan).
   - **Isi Ulang Display (Refill)**, daftar habis & *slow-moving*, serta **Cek Produk + Scan Barcode** dengan foto produk & pintasan buat Story WA.
6. **Blind Counting & Berita Acara (`REG-FRM-35`)**
   - Format resmi **BA Blind Counting `REG-FRM-35`** (A. Barang Minus & B. Barang Plus, 4 kolom tanda tangan, catatan berjenjang Rp5jt/Rp10jt/Rp15jt), pilihan item *Masuk BA*, cetak A4, dan ekspor Excel 3 sheet (`BA BC`, `Rincian`, `Ringkasan`).
7. **Shift & Briefing Harian, Kalkulator Lembur (PP 35/2021) & Multi-Cabang**
   - **Jadwal Shift Mingguan RA** (ketuk untuk ganti `P / M / S / F / OFF / C`, cek kelengkapan Pagi & Sore, kirim WA & ekspor Excel) + **Checklist Opening & Closing Harian**.
   - **Kalkulator Lembur PP 35/2021** beserta rekap karyawan.
   - **Multi-Cabang & Backup/Restore JSON**: Toko lain cukup membuka link yang sama dan mengganti Nama Toko, Kode Site, Nomor WA, dan Store Head di Pengaturan.

---

## File Excel yang Didukung (Deteksi Otomatis)

Unggah lewat tombol **Unggah file** atau *drag & drop*:
- **DSR** (`ItemDSRReport_*.xlsx`)
- **Inventory by Bin** (`export_by_bin_*.xlsx`)
- **Blind Counting** (`blind_counting_details_*.xlsx`)
- **Master Artikel & Foto** (`Data_Stock_WH_&_Master_Artikel_Eiger_Tabel_*.xlsx` — foto & harga resmi disimpan di IndexedDB)
- **Excel Promo HO** (diunggah lewat menu **Promo & Story WA → Unggah Excel Promo HO**)

---

## Cara Membagikan ke Toko Lain (Gratis via GitHub Pages)

1. Buat akun gratis di [github.com](https://github.com) lalu buat repository baru (misalnya `eiger-banjar`, pilih **Public**).
2. Unggah seluruh isi folder `eiger-banjar` (`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `icons/`, `README.md`).
3. Buka **Settings → Pages → Build and deployment**, pilih **Deploy from a branch**, branch `main`, folder `/ (root)`, lalu klik **Save**.
4. Website aktif di `https://<username>.github.io/eiger-banjar/` dan bisa dipasang ke layar utama HP (*Add to Home Screen*). Setiap toko punya penyimpanan lokal sendiri di perangkat masing-masing.
