const express = require('express');
const { db } = require('../db');
const { saveStockOpname } = require('../services/stockService');

const router = express.Router();

router.get('/', (req, res) => {
  const rows = db
    .prepare(
      `SELECT so.*, k.nama AS kategori_nama,
        (SELECT COUNT(*) FROM stock_opname_detail sod WHERE sod.stock_opname_id = so.id) AS jumlah_barang,
        (SELECT COUNT(*) FROM stock_opname_detail sod WHERE sod.stock_opname_id = so.id AND sod.selisih != 0) AS jumlah_selisih
       FROM stock_opname so
       LEFT JOIN kategori k ON k.id = so.kategori_id
       ORDER BY so.tanggal DESC, so.id DESC`
    )
    .all();
  res.json(rows);
});

router.get('/:id', (req, res) => {
  const header = db
    .prepare(
      `SELECT so.*, k.nama AS kategori_nama
       FROM stock_opname so
       LEFT JOIN kategori k ON k.id = so.kategori_id
       WHERE so.id = ?`
    )
    .get(req.params.id);
  if (!header) return res.status(404).json({ error: 'Sesi stock opname tidak ditemukan.' });

  const items = db
    .prepare(
      `SELECT sod.*, b.kode, b.nama AS barang_nama, k.nama AS kategori_nama, s.singkatan AS satuan_singkatan, s.nama AS satuan_nama
       FROM stock_opname_detail sod
       JOIN barang b ON b.id = sod.barang_id
       JOIN kategori k ON k.id = b.kategori_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE sod.stock_opname_id = ?
       ORDER BY b.nama ASC`
    )
    .all(header.id);

  res.json({ ...header, items });
});

router.post('/', (req, res) => {
  try {
    const id = saveStockOpname({ ...(req.body || {}), id: null });
    const header = db.prepare('SELECT * FROM stock_opname WHERE id = ?').get(id);
    const items = db.prepare('SELECT * FROM stock_opname_detail WHERE stock_opname_id = ?').all(id);
    res.status(201).json({ ...header, items });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const id = saveStockOpname({ ...(req.body || {}), id: Number(req.params.id) });
    const header = db.prepare('SELECT * FROM stock_opname WHERE id = ?').get(id);
    const items = db.prepare('SELECT * FROM stock_opname_detail WHERE stock_opname_id = ?').all(id);
    res.json({ ...header, items });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM stock_opname WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Sesi stock opname tidak ditemukan.' });
  if (cur.status === 'FINAL') {
    return res.status(400).json({ error: 'Sesi stock opname yang sudah difinalisasi tidak dapat dihapus.' });
  }
  db.prepare('DELETE FROM stock_opname WHERE id = ?').run(cur.id);
  res.json({ ok: true });
});

module.exports = router;
