# Koperasi Inti Niaga — Aplikasi Manajemen Stok & Keuntungan Barang

Aplikasi web responsif (PC & HP) berbasis **React (Vite + Tailwind CSS) + Express.js + SQLite** yang diimplementasikan mengikuti desain **Google Stitch (`Koperasi Inti Niaga`)** dan spesifikasi **PRD v1.1**.

## Akun Login Default
- **Username:** `admin`
- **Password:** `admin123`
*(Password dapat diubah kapan saja melalui menu **Pengaturan Toko**.)*

## Cara Menjalankan Proyek

### 1. Mode Development (Frontend + Backend bersamaan)
```bash
npm run dev
```
- Frontend (Vite): `http://localhost:5173`
- Backend API (Express): `http://localhost:3001`

### 2. Mode Production (Build Frontend & Jalankan 1 Server)
```bash
npm run build
npm start
```
Aplikasi lengkap akan berjalan di `http://localhost:3001`.

## Fitur Utama (Sesuai PRD v1.1 + Desain Stitch)
- **Autentikasi & Keamanan:** Login, logout, ganti password (`bcryptjs`), auto-logout sesi tidak aktif (default 60 menit).
- **Dashboard:** KPI barang, peringatan stok minimum/habis, total nilai persediaan, penjualan & laba hari ini/bulan ini, top 5 barang paling menguntungkan & terlaris, serta transaksi terakhir.
- **Data Master:** Kategori & Satuan (aturan satuan tunggal + proteksi hapus), Supplier, Pelanggan (default `Umum`), dan Katalog Barang tanpa foto dengan peringatan stok minimum & margin negatif.
- **Detail Item & Kartu Stok:** HPP rata-rata, harga beli terakhir, harga jual, margin & markup (%), nilai persediaan, kartu mutasi stok, riwayat perubahan harga jual, dan daftar supplier.
- **Barang Masuk (PO):** Multi-item, autocomplete, auto-isi harga beli terakhir, pembaruan **HPP Rata-rata Tertimbang (Weighted Average)** otomatis, serta pembatalan (VOID) dengan perhitungan ulang HPP & validasi anti-stok-negatif.
- **Barang Keluar (Penjualan Kasir):** Harga jual terkunci dari master barang, snapshot HPP & margin permanen, pilihan metode bayar **Tunai / Transfer / QRIS** (lunas), hitung kembalian, pembatalan (VOID), serta pratinjau & **Cetak Nota** (**Thermal 58 mm**, **Thermal 80 mm**, **A4/A5**) dengan penanda `SALINAN` / `BATAL` dan tanpa menampilkan HPP/margin.
- **Stock Opname:** Draft & finalisasi penyesuaian stok, wajib alasan untuk setiap selisih, pencatatan kerugian persediaan tanpa mengubah HPP.
- **8 Laporan Lengkap & Ekspor:** Keuntungan periode (+ grafik tren), per barang, per kategori, barang masuk, barang keluar, stok & nilai persediaan, kartu stok, dan stock opname — lengkap dengan ekspor **Excel (`.xlsx`)** dan **Cetak / PDF**.
- **Pengaturan & Backup:** Profil toko (kop & footer nota), ukuran kertas default, opsi cetak otomatis, backup otomatis harian & unduh backup manual `.db`.
