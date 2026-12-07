const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { db, DATA_DIR } = require('../db');

function loadOrCreateJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 32) {
    return process.env.JWT_SECRET.trim();
  }
  const secretFile = path.join(DATA_DIR, '.jwt_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
  } catch (err) {
    console.warn('[AUTH] Gagal membaca .jwt_secret, membuat ulang:', err.message);
  }
  const generated = crypto.randomBytes(48).toString('hex');
  try {
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn('[AUTH] Gagal menyimpan .jwt_secret ke disk:', err.message);
  }
  return generated;
}

const JWT_SECRET = loadOrCreateJwtSecret();
const SESSION_RETENTION_MS = 48 * 60 * 60 * 1000;

function getTimeoutMinutes() {
  try {
    const row = db.prepare('SELECT session_timeout_minutes FROM profil_toko WHERE id = 1').get();
    return row && row.session_timeout_minutes > 0 ? row.session_timeout_minutes : 60;
  } catch {
    return 60;
  }
}

function pruneExpiredSessions() {
  try {
    const cutoff = Date.now() - SESSION_RETENTION_MS;
    db.prepare('DELETE FROM user_sessions WHERE created_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)').run(
      cutoff,
      cutoff
    );
  } catch {
    // non-fatal
  }
}

function issueToken(user) {
  pruneExpiredSessions();
  const jti = crypto.randomBytes(24).toString('hex');
  const nowMs = Date.now();
  db.prepare(
    `INSERT INTO user_sessions (jti, user_id, created_at, last_activity, revoked_at)
     VALUES (?, ?, ?, ?, NULL)`
  ).run(jti, user.id, nowMs, nowMs);

  return jwt.sign(
    { id: user.id, username: user.username, nama: user.nama, role: user.role, jti },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function revokeToken(jti) {
  if (!jti) return;
  db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE jti = ? AND revoked_at IS NULL').run(
    Date.now(),
    jti
  );
}

function revokeAllUserTokens(userId, exceptJti = null) {
  if (!userId) return;
  const nowMs = Date.now();
  if (exceptJti) {
    db.prepare(
      'UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND jti != ? AND revoked_at IS NULL'
    ).run(nowMs, userId, exceptJti);
  } else {
    db.prepare('UPDATE user_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').run(
      nowMs,
      userId
    );
  }
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return res.status(401).json({ error: 'Sesi login tidak ditemukan. Silakan login kembali.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded || !decoded.jti || !decoded.id) {
      return res.status(401).json({ error: 'Token tidak valid. Silakan login kembali.' });
    }

    const sess = db
      .prepare('SELECT jti, user_id, last_activity, revoked_at FROM user_sessions WHERE jti = ?')
      .get(decoded.jti);

    if (!sess || sess.revoked_at !== null || sess.user_id !== decoded.id) {
      return res.status(401).json({ error: 'Sesi telah berakhir atau dicabut. Silakan login kembali.' });
    }

    const timeoutMs = getTimeoutMinutes() * 60 * 1000;
    const nowMs = Date.now();
    if (nowMs - sess.last_activity > timeoutMs) {
      revokeToken(decoded.jti);
      return res.status(401).json({
        error: 'Sesi berakhir karena tidak aktif. Silakan login kembali.',
        code: 'SESSION_TIMEOUT',
      });
    }

    const user = db.prepare('SELECT id, username, nama, role FROM users WHERE id = ?').get(decoded.id);
    if (!user) {
      revokeToken(decoded.jti);
      return res.status(401).json({ error: 'Akun pengguna tidak ditemukan.' });
    }

    db.prepare('UPDATE user_sessions SET last_activity = ? WHERE jti = ?').run(nowMs, decoded.jti);

    req.user = { ...user, jti: decoded.jti };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token tidak valid atau telah kedaluwarsa.' });
  }
}

module.exports = {
  JWT_SECRET,
  issueToken,
  revokeToken,
  revokeAllUserTokens,
  requireAuth,
  getTimeoutMinutes,
};
