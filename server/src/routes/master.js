const express = require('express');
const { db } = require('../db');
const { nowWIB } = require('../services/stockService');

const router = express.Router();

// ==================== KATEGORI ====================
router.get('/kategori', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = db
    .prepare(
      `SELECT k.*, (SELECT COUNT(*) FROM barang b WHERE b.kategori_id = k.id) AS jumlah_barang
       FROM kategori k ORDER BY k.nama ASC`
    )
    .all();
  if (q) rows = rows.filter((r) => r.nama.toLowerCase().includes(q) || r.deskripsi.toLowerCase().includes(q));
  res.json(rows);
});

router.post('/kategori', (req, res) => {
  const { nama, deskripsi = '' } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama kategori wajib diisi.' });
  try {
    const info = db
      .prepare('INSERT INTO kategori (nama, deskripsi, created_at) VALUES (?, ?, ?)')
      .run(String(nama).trim(), String(deskripsi).trim(), nowWIB());
    res.status(201).json(db.prepare('SELECT * FROM kategori WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Nama kategori sudah ada.' });
    console.error('[MASTER KATEGORI POST]', e);
    res.status(500).json({ error: 'Gagal menyimpan kategori.' });
  }
});

router.put('/kategori/:id', (req, res) => {
  const { nama, deskripsi = '' } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama kategori wajib diisi.' });
  const cur = db.prepare('SELECT id FROM kategori WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
  try {
    db.prepare('UPDATE kategori SET nama = ?, deskripsi = ? WHERE id = ?').run(
      String(nama).trim(),
      String(deskripsi).trim(),
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM kategori WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Nama kategori sudah digunakan.' });
    console.error('[MASTER KATEGORI PUT]', e);
    res.status(500).json({ error: 'Gagal memperbarui kategori.' });
  }
});

router.delete('/kategori/:id', (req, res) => {
  const cur = db.prepare('SELECT id FROM kategori WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Kategori tidak ditemukan.' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM barang WHERE kategori_id = ?').get(req.params.id).c;
  if (used > 0) {
    return res.status(400).json({ error: `Kategori tidak dapat dihapus karena masih digunakan oleh ${used} barang.` });
  }
  db.prepare('DELETE FROM kategori WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== SATUAN ====================
router.get('/satuan', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  let rows = db
    .prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM barang b WHERE b.satuan_id = s.id) AS jumlah_barang
       FROM satuan s ORDER BY s.nama ASC`
    )
    .all();
  if (q) rows = rows.filter((r) => r.nama.toLowerCase().includes(q) || r.singkatan.toLowerCase().includes(q));
  res.json(rows);
});

router.post('/satuan', (req, res) => {
  const { nama, singkatan = '' } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama satuan wajib diisi.' });
  try {
    const info = db
      .prepare('INSERT INTO satuan (nama, singkatan, created_at) VALUES (?, ?, ?)')
      .run(String(nama).trim(), String(singkatan || nama).trim(), nowWIB());
    res.status(201).json(db.prepare('SELECT * FROM satuan WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Nama satuan sudah ada.' });
    console.error('[MASTER SATUAN POST]', e);
    res.status(500).json({ error: 'Gagal menyimpan satuan.' });
  }
});

router.put('/satuan/:id', (req, res) => {
  const { nama, singkatan = '' } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama satuan wajib diisi.' });
  const cur = db.prepare('SELECT id FROM satuan WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Satuan tidak ditemukan.' });
  try {
    db.prepare('UPDATE satuan SET nama = ?, singkatan = ? WHERE id = ?').run(
      String(nama).trim(),
      String(singkatan || nama).trim(),
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM satuan WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(400).json({ error: 'Nama satuan sudah digunakan.' });
    console.error('[MASTER SATUAN PUT]', e);
    res.status(500).json({ error: 'Gagal memperbarui satuan.' });
  }
});

router.delete('/satuan/:id', (req, res) => {
  const cur = db.prepare('SELECT id FROM satuan WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Satuan tidak ditemukan.' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM barang WHERE satuan_id = ?').get(req.params.id).c;
  if (used > 0) {
    return res.status(400).json({ error: `Satuan tidak dapat dihapus karena masih digunakan oleh ${used} barang.` });
  }
  db.prepare('DELETE FROM satuan WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== SUPPLIER ====================
router.get('/supplier', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const aktif = req.query.aktif;
  let rows = db
    .prepare(
      `SELECT s.*,
        (SELECT COUNT(*) FROM barang_masuk bm WHERE bm.supplier_id = s.id) AS jumlah_transaksi,
        (SELECT COALESCE(SUM(bm.total), 0) FROM barang_masuk bm WHERE bm.supplier_id = s.id AND bm.status = 'SELESAI') AS total_pembelian
       FROM supplier s ORDER BY s.aktif DESC, s.nama ASC`
    )
    .all();
  if (aktif === '1' || aktif === '0') rows = rows.filter((r) => String(r.aktif) === aktif);
  if (q) {
    rows = rows.filter(
      (r) =>
        r.nama.toLowerCase().includes(q) ||
        r.telepon.toLowerCase().includes(q) ||
        r.alamat.toLowerCase().includes(q)
    );
  }
  res.json(rows);
});

router.post('/supplier', (req, res) => {
  const { nama, telepon = '', alamat = '', catatan = '' } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama supplier wajib diisi.' });
  const info = db
    .prepare('INSERT INTO supplier (nama, telepon, alamat, catatan, aktif, created_at) VALUES (?, ?, ?, ?, 1, ?)')
    .run(String(nama).trim(), String(telepon).trim(), String(alamat).trim(), String(catatan).trim(), nowWIB());
  res.status(201).json(db.prepare('SELECT * FROM supplier WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/supplier/:id', (req, res) => {
  const { nama, telepon = '', alamat = '', catatan = '', aktif } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama supplier wajib diisi.' });
  const cur = db.prepare('SELECT * FROM supplier WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
  const nextAktif = aktif === undefined ? cur.aktif : aktif ? 1 : 0;
  db.prepare('UPDATE supplier SET nama = ?, telepon = ?, alamat = ?, catatan = ?, aktif = ? WHERE id = ?').run(
    String(nama).trim(),
    String(telepon).trim(),
    String(alamat).trim(),
    String(catatan).trim(),
    nextAktif,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM supplier WHERE id = ?').get(req.params.id));
});

router.patch('/supplier/:id/aktif', (req, res) => {
  const cur = db.prepare('SELECT * FROM supplier WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
  const next = cur.aktif ? 0 : 1;
  db.prepare('UPDATE supplier SET aktif = ? WHERE id = ?').run(next, req.params.id);
  res.json(db.prepare('SELECT * FROM supplier WHERE id = ?').get(req.params.id));
});

router.delete('/supplier/:id', (req, res) => {
  const cur = db.prepare('SELECT id FROM supplier WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Supplier tidak ditemukan.' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM barang_masuk WHERE supplier_id = ?').get(req.params.id).c;
  if (used > 0) {
    return res.status(400).json({
      error: `Supplier memiliki ${used} transaksi dan tidak dapat dihapus. Silakan nonaktifkan saja.`,
    });
  }
  db.prepare('DELETE FROM supplier WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ==================== PELANGGAN ====================
router.get('/pelanggan', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const aktif = req.query.aktif;
  let rows = db
    .prepare(
      `SELECT p.*,
        (SELECT COUNT(*) FROM barang_keluar bk WHERE bk.pelanggan_id = p.id) AS jumlah_transaksi,
        (SELECT COALESCE(SUM(bk.total), 0) FROM barang_keluar bk WHERE bk.pelanggan_id = p.id AND bk.status = 'SELESAI') AS total_belanja
       FROM pelanggan p ORDER BY p.is_default DESC, p.aktif DESC, p.nama ASC`
    )
    .all();
  if (aktif === '1' || aktif === '0') rows = rows.filter((r) => String(r.aktif) === aktif);
  if (q) {
    rows = rows.filter(
      (r) =>
        r.nama.toLowerCase().includes(q) ||
        r.telepon.toLowerCase().includes(q) ||
        r.alamat.toLowerCase().includes(q)
    );
  }
  res.json(rows);
});

router.post('/pelanggan', (req, res) => {
  const { nama, telepon = '', alamat = '', catatan = '' } = req.body || {};
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
  const info = db
    .prepare('INSERT INTO pelanggan (nama, telepon, alamat, catatan, aktif, is_default, created_at) VALUES (?, ?, ?, ?, 1, 0, ?)')
    .run(String(nama).trim(), String(telepon).trim(), String(alamat).trim(), String(catatan).trim(), nowWIB());
  res.status(201).json(db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/pelanggan/:id', (req, res) => {
  const { nama, telepon = '', alamat = '', catatan = '', aktif } = req.body || {};
  const cur = db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
  if (cur.is_default) {
    return res.status(400).json({ error: 'Pelanggan default "Umum" tidak dapat diubah namanya atau dinonaktifkan.' });
  }
  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama pelanggan wajib diisi.' });
  const nextAktif = aktif === undefined ? cur.aktif : aktif ? 1 : 0;
  db.prepare('UPDATE pelanggan SET nama = ?, telepon = ?, alamat = ?, catatan = ?, aktif = ? WHERE id = ?').run(
    String(nama).trim(),
    String(telepon).trim(),
    String(alamat).trim(),
    String(catatan).trim(),
    nextAktif,
    req.params.id
  );
  res.json(db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(req.params.id));
});

router.patch('/pelanggan/:id/aktif', (req, res) => {
  const cur = db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
  if (cur.is_default) return res.status(400).json({ error: 'Pelanggan default "Umum" tidak dapat dinonaktifkan.' });
  const next = cur.aktif ? 0 : 1;
  db.prepare('UPDATE pelanggan SET aktif = ? WHERE id = ?').run(next, req.params.id);
  res.json(db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(req.params.id));
});

router.delete('/pelanggan/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
  if (cur.is_default) return res.status(400).json({ error: 'Pelanggan default "Umum" tidak dapat dihapus.' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM barang_keluar WHERE pelanggan_id = ?').get(req.params.id).c;
  if (used > 0) {
    return res.status(400).json({
      error: `Pelanggan memiliki ${used} transaksi dan tidak dapat dihapus. Silakan nonaktifkan saja.`,
    });
  }
  db.prepare('DELETE FROM pelanggan WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
