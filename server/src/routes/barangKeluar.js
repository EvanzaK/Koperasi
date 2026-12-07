const express = require('express');
const { db } = require('../db');
const { createBarangKeluar, voidBarangKeluar } = require('../services/stockService');

const router = express.Router();

router.get('/', (req, res) => {
  const { q = '', pelanggan_id = '', metode = '', status = '', from = '', to = '' } = req.query;
  let sql = `
    SELECT bk.*, p.nama AS pelanggan_nama,
      (SELECT COUNT(*) FROM barang_keluar_detail bkd WHERE bkd.barang_keluar_id = bk.id) AS jumlah_item,
      (SELECT COALESCE(SUM(bkd.qty), 0) FROM barang_keluar_detail bkd WHERE bkd.barang_keluar_id = bk.id) AS total_qty
    FROM barang_keluar bk
    JOIN pelanggan p ON p.id = bk.pelanggan_id
    WHERE 1=1
  `;
  const params = [];
  if (pelanggan_id) {
    sql += ' AND bk.pelanggan_id = ?';
    params.push(pelanggan_id);
  }
  if (metode) {
    sql += ' AND bk.metode_pembayaran = ?';
    params.push(metode);
  }
  if (status) {
    sql += ' AND bk.status = ?';
    params.push(status);
  }
  if (from) {
    sql += ' AND substr(bk.tanggal, 1, 10) >= ?';
    params.push(from);
  }
  if (to) {
    sql += ' AND substr(bk.tanggal, 1, 10) <= ?';
    params.push(to);
  }
  sql += ' ORDER BY bk.tanggal DESC, bk.id DESC';

  let rows = db.prepare(sql).all(...params);
  const search = String(q).trim().toLowerCase();
  if (search) {
    rows = rows.filter(
      (r) =>
        r.no_transaksi.toLowerCase().includes(search) ||
        r.pelanggan_nama.toLowerCase().includes(search)
    );
  }
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const header = db
    .prepare(
      `SELECT bk.*, p.nama AS pelanggan_nama, p.telepon AS pelanggan_telepon, p.alamat AS pelanggan_alamat
       FROM barang_keluar bk
       JOIN pelanggan p ON p.id = bk.pelanggan_id
       WHERE bk.id = ?`
    )
    .get(req.params.id);
  if (!header) return res.status(404).json({ error: 'Transaksi barang keluar tidak ditemukan.' });

  const items = db
    .prepare(
      `SELECT bkd.*, b.kode
       FROM barang_keluar_detail bkd
       JOIN barang b ON b.id = bkd.barang_id
       WHERE bkd.barang_keluar_id = ?`
    )
    .all(header.id);

  const profil_toko = db.prepare('SELECT * FROM profil_toko WHERE id = 1').get();
  res.json({ ...header, items, profil_toko });
});

router.post('/', (req, res) => {
  try {
    const id = createBarangKeluar(req.body || {});
    const header = db
      .prepare(
        `SELECT bk.*, p.nama AS pelanggan_nama FROM barang_keluar bk JOIN pelanggan p ON p.id = bk.pelanggan_id WHERE bk.id = ?`
      )
      .get(id);
    const items = db
      .prepare(
        `SELECT bkd.*, b.kode FROM barang_keluar_detail bkd JOIN barang b ON b.id = bkd.barang_id WHERE bkd.barang_keluar_id = ?`
      )
      .all(id);
    const profil_toko = db.prepare('SELECT * FROM profil_toko WHERE id = 1').get();
    res.status(201).json({ ...header, items, profil_toko });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/void', (req, res) => {
  try {
    const { alasan } = req.body || {};
    voidBarangKeluar(Number(req.params.id), alasan);
    res.json({ ok: true, message: 'Transaksi penjualan berhasil dibatalkan (VOID) dan stok dikembalikan.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/print', (req, res) => {
  const bk = db.prepare('SELECT id, cetak_count, status FROM barang_keluar WHERE id = ?').get(req.params.id);
  if (!bk) return res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
  const nextCount = (bk.cetak_count || 0) + 1;
  db.prepare('UPDATE barang_keluar SET cetak_count = ? WHERE id = ?').run(nextCount, bk.id);
  res.json({
    id: bk.id,
    cetak_count: nextCount,
    is_salinan: nextCount > 1,
    is_batal: bk.status === 'BATAL',
  });
});

module.exports = router;
