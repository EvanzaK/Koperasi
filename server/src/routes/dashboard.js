const express = require('express');
const { db } = require('../db');
const { round2, todayWIB } = require('../services/stockService');

const router = express.Router();

router.get('/', (req, res) => {
  const today = todayWIB();
  const monthPrefix = today.slice(0, 7); // YYYY-MM

  const totalBarang = db.prepare('SELECT COUNT(*) AS c FROM barang WHERE aktif = 1').get().c;
  const totalKategori = db
    .prepare('SELECT COUNT(DISTINCT kategori_id) AS c FROM barang WHERE aktif = 1')
    .get().c;
  const totalSupplier = db.prepare('SELECT COUNT(*) AS c FROM supplier WHERE aktif = 1').get().c;

  const stokHabisCount = db
    .prepare('SELECT COUNT(*) AS c FROM barang WHERE aktif = 1 AND stok <= 0')
    .get().c;
  const stokMenipisCount = db
    .prepare('SELECT COUNT(*) AS c FROM barang WHERE aktif = 1 AND stok > 0 AND stok <= stok_minimum')
    .get().c;
  const totalNilaiPersediaan = round2(
    db.prepare('SELECT COALESCE(SUM(stok * hpp), 0) AS total FROM barang WHERE aktif = 1').get().total
  );
  const marginNegatifCount = db
    .prepare('SELECT COUNT(*) AS c FROM barang WHERE aktif = 1 AND harga_jual < hpp')
    .get().c;

  const hariIni = db
    .prepare(
      `SELECT COUNT(*) AS jumlah_transaksi,
        COALESCE(SUM(total), 0) AS pendapatan,
        COALESCE(SUM(total_hpp), 0) AS total_hpp,
        COALESCE(SUM(total_laba), 0) AS laba_kotor
       FROM barang_keluar
       WHERE status = 'SELESAI' AND substr(tanggal, 1, 10) = ?`
    )
    .get(today);

  const bulanIni = db
    .prepare(
      `SELECT COUNT(*) AS jumlah_transaksi,
        COALESCE(SUM(total), 0) AS pendapatan,
        COALESCE(SUM(total_hpp), 0) AS total_hpp,
        COALESCE(SUM(total_laba), 0) AS laba_kotor
       FROM barang_keluar
       WHERE status = 'SELESAI' AND substr(tanggal, 1, 7) = ?`
    )
    .get(monthPrefix);

  const marginHariIni =
    hariIni.pendapatan > 0 ? round2((hariIni.laba_kotor / hariIni.pendapatan) * 100) : 0;
  const marginBulanIni =
    bulanIni.pendapatan > 0 ? round2((bulanIni.laba_kotor / bulanIni.pendapatan) * 100) : 0;

  const topProfitable = db
    .prepare(
      `SELECT b.id, b.kode, b.nama, s.singkatan AS satuan,
        SUM(bkd.qty) AS qty_terjual,
        ROUND(SUM(bkd.total_hpp), 2) AS total_hpp,
        ROUND(SUM(bkd.pendapatan), 2) AS pendapatan,
        ROUND(SUM(bkd.laba), 2) AS laba_kotor
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       JOIN barang b ON b.id = bkd.barang_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE bk.status = 'SELESAI' AND substr(bk.tanggal, 1, 7) = ?
       GROUP BY b.id
       ORDER BY laba_kotor DESC
       LIMIT 5`
    )
    .all(monthPrefix)
    .map((r) => ({
      ...r,
      margin_persen: r.pendapatan > 0 ? round2((r.laba_kotor / r.pendapatan) * 100) : 0,
    }));

  const topBestselling = db
    .prepare(
      `SELECT b.id, b.kode, b.nama, s.singkatan AS satuan,
        SUM(bkd.qty) AS qty_terjual,
        ROUND(SUM(bkd.pendapatan), 2) AS pendapatan,
        ROUND(SUM(bkd.laba), 2) AS laba_kotor
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       JOIN barang b ON b.id = bkd.barang_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE bk.status = 'SELESAI' AND substr(bk.tanggal, 1, 7) = ?
       GROUP BY b.id
       ORDER BY qty_terjual DESC
       LIMIT 5`
    )
    .all(monthPrefix)
    .map((r) => ({
      ...r,
      margin_persen: r.pendapatan > 0 ? round2((r.laba_kotor / r.pendapatan) * 100) : 0,
    }));

  const lowStockItems = db
    .prepare(
      `SELECT b.id, b.kode, b.nama, k.nama AS kategori, s.singkatan AS satuan, b.stok, b.stok_minimum, b.harga_beli_terakhir
       FROM barang b
       JOIN kategori k ON k.id = b.kategori_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE b.aktif = 1 AND b.stok <= b.stok_minimum
       ORDER BY b.stok ASC, b.nama ASC
       LIMIT 10`
    )
    .all();

  const recentSales = db
    .prepare(
      `SELECT bk.id, bk.no_transaksi, 'KELUAR' AS tipe, p.nama AS rekanan, bk.tanggal, bk.total, bk.status, bk.metode_pembayaran,
        (SELECT COUNT(*) FROM barang_keluar_detail d WHERE d.barang_keluar_id = bk.id) AS jumlah_item
       FROM barang_keluar bk
       JOIN pelanggan p ON p.id = bk.pelanggan_id
       ORDER BY bk.tanggal DESC, bk.id DESC LIMIT 6`
    )
    .all();

  const recentPurchases = db
    .prepare(
      `SELECT bm.id, bm.no_transaksi, 'MASUK' AS tipe, s.nama AS rekanan, bm.tanggal, bm.total, bm.status, '' AS metode_pembayaran,
        (SELECT COUNT(*) FROM barang_masuk_detail d WHERE d.barang_masuk_id = bm.id) AS jumlah_item
       FROM barang_masuk bm
       JOIN supplier s ON s.id = bm.supplier_id
       ORDER BY bm.tanggal DESC, bm.id DESC LIMIT 6`
    )
    .all();

  const recentTransactions = [...recentSales, ...recentPurchases]
    .sort((a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : 0))
    .slice(0, 8);

  const profilToko = db.prepare('SELECT * FROM profil_toko WHERE id = 1').get();

  res.json({
    today,
    month: monthPrefix,
    kpi: {
      total_barang: totalBarang,
      total_kategori: totalKategori,
      total_supplier: totalSupplier,
      stok_habis: stokHabisCount,
      stok_menipis: stokMenipisCount,
      stok_kritis_total: stokHabisCount + stokMenipisCount,
      margin_negatif_count: marginNegatifCount,
      total_nilai_persediaan: totalNilaiPersediaan,
      hari_ini: {
        ...hariIni,
        pendapatan: round2(hariIni.pendapatan),
        laba_kotor: round2(hariIni.laba_kotor),
        margin_persen: marginHariIni,
        rata_rata: hariIni.jumlah_transaksi > 0 ? round2(hariIni.pendapatan / hariIni.jumlah_transaksi) : 0,
      },
      bulan_ini: {
        ...bulanIni,
        pendapatan: round2(bulanIni.pendapatan),
        laba_kotor: round2(bulanIni.laba_kotor),
        margin_persen: marginBulanIni,
      },
    },
    top_profitable: topProfitable,
    top_bestselling: topBestselling,
    low_stock_items: lowStockItems,
    recent_transactions: recentTransactions,
    profil_toko: profilToko,
  });
});

module.exports = router;
