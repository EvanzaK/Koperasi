const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../db');
const { issueToken, revokeToken, revokeAllUserTokens, requireAuth } = require('../middleware/auth');
const { nowWIB } = require('../services/stockService');

const router = express.Router();

// Simple in-memory rate limiter for login brute-force protection
const LOGIN_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;
const loginAttempts = new Map();

function getLoginRateKey(req, username) {
  const ip = req.ip || req.socket?.remoteAddress || 'local';
  return `${ip}:${String(username || '').trim().toLowerCase()}`;
}

function checkLoginLimit(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry) return { blocked: false };
  const recent = entry.filter((ts) => now - ts < LOGIN_WINDOW_MS);
  if (recent.length === 0) {
    loginAttempts.delete(key);
    return { blocked: false };
  }
  loginAttempts.set(key, recent);
  if (recent.length >= LOGIN_MAX_ATTEMPTS) {
    const retrySec = Math.ceil((LOGIN_WINDOW_MS - (now - recent[0])) / 1000);
    return { blocked: true, retrySec };
  }
  return { blocked: false };
}

function recordFailedLogin(key) {
  const now = Date.now();
  const existing = (loginAttempts.get(key) || []).filter((ts) => now - ts < LOGIN_WINDOW_MS);
  existing.push(now);
  loginAttempts.set(key, existing);
}

// Public endpoint to display store branding on login page
router.get('/store-info', (req, res) => {
  const profil = db.prepare('SELECT nama_toko, subjudul, alamat, telepon FROM profil_toko WHERE id = 1').get();
  res.json(profil || { nama_toko: 'Demo Koperasi', subjudul: 'Unit Pertokoan & Sembako', alamat: '', telepon: '' });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username dan password wajib diisi.' });
  }

  const rateKey = getLoginRateKey(req, username);
  const limit = checkLoginLimit(rateKey);
  if (limit.blocked) {
    const mins = Math.ceil(limit.retrySec / 60);
    return res.status(429).json({
      error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${mins} menit (${limit.retrySec} detik).`,
    });
  }

  const user = db.prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)').get(String(username).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    recordFailedLogin(rateKey);
    return res.status(401).json({ error: 'Username atau password salah.' });
  }

  loginAttempts.delete(rateKey);
  const token = issueToken(user);
  const profil = db.prepare('SELECT * FROM profil_toko WHERE id = 1').get();

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      nama: user.nama,
      role: user.role,
      login_at: nowWIB(),
    },
    profil_toko: profil,
  });
});

router.post('/logout', requireAuth, (req, res) => {
  revokeToken(req.user.jti);
  res.json({ ok: true, message: 'Anda telah berhasil logout.' });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, username, nama, role FROM users WHERE id = ?').get(req.user.id);
  const profil = db.prepare('SELECT * FROM profil_toko WHERE id = 1').get();
  const lowStock = db
    .prepare(
      `SELECT id, kode, nama, stok, stok_minimum FROM barang WHERE aktif = 1 AND stok <= stok_minimum ORDER BY stok ASC LIMIT 10`
    )
    .all();
  const lowStockCount = db
    .prepare(`SELECT COUNT(*) AS c FROM barang WHERE aktif = 1 AND stok <= stok_minimum`)
    .get().c;

  res.json({
    user,
    profil_toko: profil,
    alerts: { count: lowStockCount, items: lowStock },
  });
});

router.put('/password', requireAuth, (req, res) => {
  const { password_lama, password_baru, nama } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });

  const now = nowWIB();
  if (nama !== undefined && String(nama).trim()) {
    db.prepare('UPDATE users SET nama = ?, updated_at = ? WHERE id = ?').run(String(nama).trim(), now, user.id);
  }

  if (password_baru !== undefined && String(password_baru).length > 0) {
    if (!password_lama || !bcrypt.compareSync(String(password_lama), user.password_hash)) {
      return res.status(400).json({ error: 'Password lama tidak sesuai.' });
    }
    if (String(password_baru).length < 6) {
      return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    }
    const newHash = bcrypt.hashSync(String(password_baru), 10);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(newHash, now, user.id);
    // Revoke all other active sessions on password change
    revokeAllUserTokens(user.id, req.user.jti);
  }

  res.json({ ok: true, message: 'Akun / password berhasil diperbarui.' });
});

module.exports = router;
