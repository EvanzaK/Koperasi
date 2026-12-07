const express = require('express');
const os = require('os');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { nowWIB } = require('../services/stockService');
const { seedDemoData } = require('../seed');

const router = express.Router();

router.get('/', (req, res) => {
  const profil = db.prepare('SELECT * FROM profil_toko WHERE id = 1').get();
  res.json(profil);
});

router.put('/', (req, res) => {
  const {
    nama_toko,
    subjudul = '',
    badan_hukum = '',
    alamat = '',
    telepon = '',
    footer_nota = '',
    ukuran_kertas_default = '80mm',
    cetak_otomatis = 0,
    session_timeout_minutes = 60,
  } = req.body || {};

  if (!nama_toko || !String(nama_toko).trim()) {
    return res.status(400).json({ error: 'Nama toko wajib diisi.' });
  }

  const allowedPaper = ['58mm', '80mm', 'A4', 'A5'];
  const paper = allowedPaper.includes(ukuran_kertas_default) ? ukuran_kertas_default : '80mm';
  const parsedTimeout = Number(session_timeout_minutes);
  const timeout = Number.isFinite(parsedTimeout)
    ? Math.max(5, Math.min(480, Math.round(parsedTimeout)))
    : 60;

  db.prepare(
    `UPDATE profil_toko
     SET nama_toko = ?, subjudul = ?, badan_hukum = ?, alamat = ?, telepon = ?,
         footer_nota = ?, ukuran_kertas_default = ?, cetak_otomatis = ?, session_timeout_minutes = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    String(nama_toko).trim(),
    String(subjudul).trim(),
    String(badan_hukum).trim(),
    String(alamat).trim(),
    String(telepon).trim(),
    String(footer_nota).trim(),
    paper,
    cetak_otomatis ? 1 : 0,
    timeout,
    nowWIB()
  );

  res.json(db.prepare('SELECT * FROM profil_toko WHERE id = 1').get());
});

router.get('/backup', async (req, res) => {
  const stamp = nowWIB().replace(/[: ]/g, '-');
  const filename = `koperasi-backup-${stamp}.db`;
  const tempPath = path.join(os.tmpdir(), `${filename}-${Date.now()}.tmp`);
  try {
    await db.backup(tempPath);
    res.download(tempPath, filename, (err) => {
      fs.unlink(tempPath, () => {});
      if (err && !res.headersSent) {
        res.status(500).json({ error: 'Gagal mengunduh file backup.' });
      }
    });
  } catch (err) {
    fs.unlink(tempPath, () => {});
    console.error('[BACKUP ERROR]', err);
    res.status(500).json({ error: 'Gagal membuat file backup database.' });
  }
});

router.post('/reset-demo', (req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_RESET_DEMO !== 'true') {
    return res.status(403).json({ error: 'Fitur reset data demo dinonaktifkan pada mode produksi.' });
  }

  const { password } = req.body || {};
  if (!password) {
    return res.status(400).json({ error: 'Konfirmasi password admin wajib diisi untuk reset data demo.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(403).json({ error: 'Password konfirmasi tidak sesuai.' });
  }

  try {
    seedDemoData({ forceReset: true });
    res.json({ ok: true, message: 'Data demo berhasil direset ulang.' });
  } catch (err) {
    console.error('[RESET DEMO ERROR]', err);
    res.status(500).json({ error: 'Gagal mereset data demo.' });
  }
});

module.exports = router;
