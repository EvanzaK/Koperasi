const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const DATA_DIR = path.join(__dirname, '..', 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const DB_PATH = path.join(DATA_DIR, 'koperasi.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(BACKUP_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      nama TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'PEMILIK',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS profil_toko (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      nama_toko TEXT NOT NULL,
      subjudul TEXT NOT NULL DEFAULT 'Unit Pertokoan & Sembako',
      badan_hukum TEXT NOT NULL DEFAULT '',
      alamat TEXT NOT NULL DEFAULT '',
      telepon TEXT NOT NULL DEFAULT '',
      footer_nota TEXT NOT NULL DEFAULT 'Terima kasih atas kunjungan Anda!',
      ukuran_kertas_default TEXT NOT NULL DEFAULT '80mm',
      cetak_otomatis INTEGER NOT NULL DEFAULT 0,
      session_timeout_minutes INTEGER NOT NULL DEFAULT 60,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kategori (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL UNIQUE,
      deskripsi TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS satuan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL UNIQUE,
      singkatan TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS supplier (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL,
      telepon TEXT NOT NULL DEFAULT '',
      alamat TEXT NOT NULL DEFAULT '',
      catatan TEXT NOT NULL DEFAULT '',
      aktif INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pelanggan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL,
      telepon TEXT NOT NULL DEFAULT '',
      alamat TEXT NOT NULL DEFAULT '',
      catatan TEXT NOT NULL DEFAULT '',
      aktif INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barang (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kode TEXT NOT NULL UNIQUE,
      nama TEXT NOT NULL,
      kategori_id INTEGER NOT NULL REFERENCES kategori(id),
      satuan_id INTEGER NOT NULL REFERENCES satuan(id),
      harga_jual REAL NOT NULL DEFAULT 0,
      hpp REAL NOT NULL DEFAULT 0,
      harga_beli_terakhir REAL NOT NULL DEFAULT 0,
      stok REAL NOT NULL DEFAULT 0,
      stok_awal REAL NOT NULL DEFAULT 0,
      hpp_awal REAL NOT NULL DEFAULT 0,
      stok_minimum REAL NOT NULL DEFAULT 0,
      catatan TEXT NOT NULL DEFAULT '',
      aktif INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barang_masuk (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      no_transaksi TEXT NOT NULL UNIQUE,
      tanggal TEXT NOT NULL,
      supplier_id INTEGER NOT NULL REFERENCES supplier(id),
      no_referensi TEXT NOT NULL DEFAULT '',
      catatan TEXT NOT NULL DEFAULT '',
      total REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'SELESAI',
      alasan_batal TEXT NOT NULL DEFAULT '',
      dibatalkan_pada TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barang_masuk_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barang_masuk_id INTEGER NOT NULL REFERENCES barang_masuk(id) ON DELETE CASCADE,
      barang_id INTEGER NOT NULL REFERENCES barang(id),
      qty REAL NOT NULL,
      harga_beli REAL NOT NULL,
      subtotal REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barang_keluar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      no_transaksi TEXT NOT NULL UNIQUE,
      tanggal TEXT NOT NULL,
      pelanggan_id INTEGER NOT NULL REFERENCES pelanggan(id),
      metode_pembayaran TEXT NOT NULL DEFAULT 'TUNAI',
      total REAL NOT NULL DEFAULT 0,
      total_hpp REAL NOT NULL DEFAULT 0,
      total_laba REAL NOT NULL DEFAULT 0,
      margin_persen REAL NOT NULL DEFAULT 0,
      jumlah_bayar REAL NOT NULL DEFAULT 0,
      kembalian REAL NOT NULL DEFAULT 0,
      catatan TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'SELESAI',
      alasan_batal TEXT NOT NULL DEFAULT '',
      dibatalkan_pada TEXT,
      cetak_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS barang_keluar_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barang_keluar_id INTEGER NOT NULL REFERENCES barang_keluar(id) ON DELETE CASCADE,
      barang_id INTEGER NOT NULL REFERENCES barang(id),
      nama_barang_snapshot TEXT NOT NULL,
      satuan_snapshot TEXT NOT NULL,
      qty REAL NOT NULL,
      harga_jual REAL NOT NULL,
      hpp_snapshot REAL NOT NULL,
      pendapatan REAL NOT NULL,
      total_hpp REAL NOT NULL,
      laba REAL NOT NULL,
      margin_persen REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_opname (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      no_transaksi TEXT NOT NULL UNIQUE,
      tanggal TEXT NOT NULL,
      kategori_id INTEGER REFERENCES kategori(id),
      catatan TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'DRAFT',
      total_selisih_nilai REAL NOT NULL DEFAULT 0,
      kerugian_persediaan REAL NOT NULL DEFAULT 0,
      finalized_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_opname_detail (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stock_opname_id INTEGER NOT NULL REFERENCES stock_opname(id) ON DELETE CASCADE,
      barang_id INTEGER NOT NULL REFERENCES barang(id),
      stok_sistem REAL NOT NULL,
      stok_fisik REAL NOT NULL,
      selisih REAL NOT NULL,
      hpp_saat_itu REAL NOT NULL,
      nilai_selisih REAL NOT NULL,
      alasan TEXT NOT NULL DEFAULT '',
      catatan TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS mutasi_stok (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barang_id INTEGER NOT NULL REFERENCES barang(id),
      tanggal TEXT NOT NULL,
      jenis TEXT NOT NULL,
      referensi_no TEXT NOT NULL DEFAULT '',
      referensi_id INTEGER,
      keterangan TEXT NOT NULL DEFAULT '',
      qty_masuk REAL NOT NULL DEFAULT 0,
      qty_keluar REAL NOT NULL DEFAULT 0,
      qty_delta REAL NOT NULL DEFAULT 0,
      harga_satuan REAL NOT NULL DEFAULT 0,
      hpp_setelah REAL NOT NULL DEFAULT 0,
      saldo_setelah REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS riwayat_harga_jual (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barang_id INTEGER NOT NULL REFERENCES barang(id),
      tanggal TEXT NOT NULL,
      harga_lama REAL NOT NULL,
      harga_baru REAL NOT NULL,
      hpp_saat_itu REAL NOT NULL,
      margin_persen REAL NOT NULL,
      alasan TEXT NOT NULL DEFAULT '',
      diubah_oleh TEXT NOT NULL DEFAULT 'Pemilik'
    );

    CREATE TABLE IF NOT EXISTS user_sessions (
      jti TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      last_activity INTEGER NOT NULL,
      revoked_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_barang_kode ON barang(kode);
    CREATE INDEX IF NOT EXISTS idx_barang_nama ON barang(nama);
    CREATE INDEX IF NOT EXISTS idx_barang_kat ON barang(kategori_id);
    CREATE INDEX IF NOT EXISTS idx_bm_tanggal ON barang_masuk(tanggal);
    CREATE INDEX IF NOT EXISTS idx_bk_tanggal ON barang_keluar(tanggal);
    CREATE INDEX IF NOT EXISTS idx_mutasi_barang_tgl ON mutasi_stok(barang_id, tanggal);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON user_sessions(user_id);
  `);
}

function pruneOldDailyBackups(maxKeep = 14) {
  try {
    const files = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => /^koperasi-\d{4}-\d{2}-\d{2}\.db$/.test(f))
      .sort()
      .reverse();
    for (const oldFile of files.slice(maxKeep)) {
      fs.unlinkSync(path.join(BACKUP_DIR, oldFile));
    }
  } catch (err) {
    console.warn('[AUTO-BACKUP PRUNE]', err.message);
  }
}

function runDailyAutoBackup() {
  try {
    const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
    const ymd = now.toISOString().slice(0, 10);
    const target = path.join(BACKUP_DIR, `koperasi-${ymd}.db`);
    if (!fs.existsSync(target) && fs.existsSync(DB_PATH)) {
      db.backup(target)
        .then(() => pruneOldDailyBackups(14))
        .catch((err) => console.warn('[AUTO-BACKUP]', err.message));
    } else {
      pruneOldDailyBackups(14);
    }
  } catch (err) {
    console.warn('[AUTO-BACKUP]', err.message);
  }
}

initSchema();

module.exports = {
  db,
  DB_PATH,
  DATA_DIR,
  BACKUP_DIR,
  initSchema,
  runDailyAutoBackup,
};
