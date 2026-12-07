const express = require('express');
const cors = require('cors');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { runDailyAutoBackup } = require('./db');
const { seedDemoData } = require('./seed');
const { requireAuth } = require('./middleware/auth');

const authRoutes = require('./routes/auth');
const masterRoutes = require('./routes/master');
const barangRoutes = require('./routes/barang');
const barangMasukRoutes = require('./routes/barangMasuk');
const barangKeluarRoutes = require('./routes/barangKeluar');
const stockOpnameRoutes = require('./routes/stockOpname');
const dashboardRoutes = require('./routes/dashboard');
const laporanRoutes = require('./routes/laporan');
const pengaturanRoutes = require('./routes/pengaturan');

// Initialize seed data on first launch and daily auto-backup
seedDemoData();
runDailyAutoBackup();

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '0.0.0.0';

app.disable('x-powered-by');

// Basic security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

const defaultAllowedOrigins = [
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];
const envOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
const allowedOrigins = new Set([...defaultAllowedOrigins, ...envOrigins]);
const lanOriginPattern = new RegExp(
  `^https?:\\/\\/(10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}|192\\.168\\.\\d{1,3}\\.\\d{1,3}|172\\.(1[6-9]|2\\d|3[0-1])\\.\\d{1,3}\\.\\d{1,3})(:(${PORT}|5173))?$`
);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin || allowedOrigins.has(origin) || lanOriginPattern.test(origin)) {
        return cb(null, true);
      }
      return cb(null, false);
    },
    exposedHeaders: ['Content-Disposition'],
  })
);
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (req, res) => {
  res.json({ ok: true, app: 'Demo Koperasi API', version: '1.1.0' });
});

app.use('/api/auth', authRoutes);
app.use('/api/master', requireAuth, masterRoutes);
app.use('/api/barang', requireAuth, barangRoutes);
app.use('/api/barang-masuk', requireAuth, barangMasukRoutes);
app.use('/api/barang-keluar', requireAuth, barangKeluarRoutes);
app.use('/api/stock-opname', requireAuth, stockOpnameRoutes);
app.use('/api/dashboard', requireAuth, dashboardRoutes);
app.use('/api/laporan', requireAuth, laporanRoutes);
app.use('/api/pengaturan', requireAuth, pengaturanRoutes);

// Serve built frontend if client/dist exists (for production `npm start`)
const distDir = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err);
  res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
});

app.listen(PORT, HOST, () => {
  console.log(`Demo Koperasi API berjalan di http://${HOST}:${PORT}`);
  console.log(`  Lokal : http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(nets)) {
    for (const net of addrs || []) {
      if (net.family === 'IPv4' && !net.internal && !name.toLowerCase().includes('vethernet')) {
        console.log(`  LAN/WiFi (${name}): http://${net.address}:${PORT}`);
      }
    }
  }
});
