const express = require('express');
const { db } = require('../db');
const { createBarangMasuk, voidBarangMasuk } = require('../services/stockService');

const router = express.Router();

router.get('/', (req, res) => {
  const { q = '', supplier_id = '', status = '', from = '', to = '' } = req.query;
  let sql = `
    SELECT bm.*, s.nama AS supplier_nama,
      (SELECT COUNT(*) FROM barang_masuk_detail bmd WHERE bmd.barang_masuk_id = bm.id) AS jumlah_item,
      (SELECT COALESCE(SUM(bmd.qty), 0) FROM barang_masuk_detail bmd WHERE bmd.barang_masuk_id = bm.id) AS total_qty
    FROM barang_masuk bm
    JOIN supplier s ON s.id = bm.supplier_id
    WHERE 1=1
  `;
  const params = [];
  if (supplier_id) {
    sql += ' AND bm.supplier_id = ?';
    params.push(supplier_id);
  }
  if (status) {
    sql += ' AND bm.status = ?';
    params.push(status);
  }
  if (from) {
    sql += ' AND substr(bm.tanggal, 1, 10) >= ?';
    params.push(from);
  }
  if (to) {
    sql += ' AND substr(bm.tanggal, 1, 10) <= ?';
    params.push(to);
  }
  sql += ' ORDER BY bm.tanggal DESC, bm.id DESC';

  let rows = db.prepare(sql).all(...params);
  const search = String(q).trim().toLowerCase();
  if (search) {
    rows = rows.filter(
      (r) =>
        r.no_transaksi.toLowerCase().includes(search) ||
        r.no_referensi.toLowerCase().includes(search) ||
        r.supplier_nama.toLowerCase().includes(search)
    );
  }
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const header = db
    .prepare(
      `SELECT bm.*, s.nama AS supplier_nama, s.telepon AS supplier_telepon, s.alamat AS supplier_alamat
       FROM barang_masuk bm
       JOIN supplier s ON s.id = bm.supplier_id
       WHERE bm.id = ?`
    )
    .get(req.params.id);
  if (!header) return res.status(404).json({ error: 'Transaksi barang masuk tidak ditemukan.' });

  const items = db
    .prepare(
      `SELECT bmd.*, b.kode, b.nama AS barang_nama, s.singkatan AS satuan_singkatan, s.nama AS satuan_nama
       FROM barang_masuk_detail bmd
       JOIN barang b ON b.id = bmd.barang_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE bmd.barang_masuk_id = ?`
    )
    .all(header.id);

  res.json({ ...header, items });
});

router.post('/', (req, res) => {
  try {
    const id = createBarangMasuk(req.body || {});
    const created = db
      .prepare(
        `SELECT bm.*, s.nama AS supplier_nama FROM barang_masuk bm JOIN supplier s ON s.id = bm.supplier_id WHERE bm.id = ?`
      )
      .get(id);
    const items = db.prepare('SELECT * FROM barang_masuk_detail WHERE barang_masuk_id = ?').all(id);
    res.status(201).json({ ...created, items });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/void', (req, res) => {
  try {
    const { alasan } = req.body || {};
    voidBarangMasuk(Number(req.params.id), alasan);
    res.json({ ok: true, message: 'Transaksi barang masuk berhasil dibatalkan (VOID) dan HPP telah dihitung ulang.' });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
