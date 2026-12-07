const bcrypt = require('bcryptjs');
const { db } = require('./db');
const {
  nowWIB,
  createBarangMasuk,
  createBarangKeluar,
  saveStockOpname,
  round2,
} = require('./services/stockService');

function dateOffsetWIB(daysAgo, hour = 9, minute = 0) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const day = String(wib.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`;
}

function ensureBaseData() {
  const now = nowWIB();

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const hash = bcrypt.hashSync('admin123', 10);
    db.prepare(
      `INSERT INTO users (username, nama, role, password_hash, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run('admin', 'Andi Setiawan', 'PEMILIK / ADMINISTRATOR KOPERASI', hash, now, now);
  }

  const profil = db.prepare('SELECT id FROM profil_toko WHERE id = 1').get();
  if (!profil) {
    db.prepare(
      `INSERT INTO profil_toko (id, nama_toko, subjudul, badan_hukum, alamat, telepon, footer_nota, ukuran_kertas_default, cetak_otomatis, session_timeout_minutes, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, '80mm', 0, 60, ?)`
    ).run(
      'Demo Koperasi',
      'Unit Pertokoan & Sembako',
      'No. BH: 518/BH/XII.4/KOP/2021',
      'Jl. Niaga Raya No. 45, Kompleks Koperasi Mandiri, Jakarta Timur',
      '(021) 8660-4512 / 0812-8890-4411',
      'Terima kasih telah berbelanja di Demo Koperasi.\nBarang yang sudah dibeli tidak dapat dikembalikan.',
      now
    );
  }

  const umum = db.prepare('SELECT id FROM pelanggan WHERE is_default = 1').get();
  if (!umum) {
    db.prepare(
      `INSERT INTO pelanggan (nama, telepon, alamat, catatan, aktif, is_default, created_at)
       VALUES ('Umum', '-', '-', 'Pelanggan umum (tanpa data khusus)', 1, 1, ?)`
    ).run(now);
  }
}

function seedDemoData({ forceReset = false } = {}) {
  if (forceReset) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      DELETE FROM riwayat_harga_jual;
      DELETE FROM mutasi_stok;
      DELETE FROM stock_opname_detail;
      DELETE FROM stock_opname;
      DELETE FROM barang_keluar_detail;
      DELETE FROM barang_keluar;
      DELETE FROM barang_masuk_detail;
      DELETE FROM barang_masuk;
      DELETE FROM barang;
      DELETE FROM pelanggan;
      DELETE FROM supplier;
      DELETE FROM satuan;
      DELETE FROM kategori;
      DELETE FROM sqlite_sequence WHERE name != 'users';
    `);
    db.pragma('foreign_keys = ON');
  }

  ensureBaseData();

  const barangCount = db.prepare('SELECT COUNT(*) AS c FROM barang').get().c;
  if (barangCount > 0) return false;

  const created = dateOffsetWIB(20, 8, 0);

  // Kategori
  const kategoriNames = [
    ['Bahan Pokok', 'Beras, minyak goreng, gula, tepung, telur'],
    ['Minuman & Susu', 'Kopi, teh, susu kental manis, air mineral'],
    ['Bumbu Dapur', 'Kecap, saus, garam, penyedap rasa'],
    ['Mie & Makanan Instan', 'Mie instan, sarden, kornet'],
    ['Kebutuhan Rumah Tangga', 'Sabun, deterjen, tisu, pembersih'],
    ['ATK & Lainnya', 'Alat tulis kantor dan perlengkapan anggota'],
  ];
  const katMap = {};
  for (const [nama, deskripsi] of kategoriNames) {
    const info = db
      .prepare('INSERT INTO kategori (nama, deskripsi, created_at) VALUES (?, ?, ?)')
      .run(nama, deskripsi, created);
    katMap[nama] = info.lastInsertRowid;
  }

  // Satuan
  const satuanList = [
    ['Pcs', 'Pcs'],
    ['Pouch', 'Pouch'],
    ['Sak', 'Sak'],
    ['Kg', 'Kg'],
    ['Bungkus', 'Bks'],
    ['Botol', 'Btl'],
    ['Kaleng', 'Klg'],
    ['Box', 'Box'],
    ['Dus', 'Dus'],
    ['Rim', 'Rim'],
  ];
  const satMap = {};
  for (const [nama, singkatan] of satuanList) {
    const info = db
      .prepare('INSERT INTO satuan (nama, singkatan, created_at) VALUES (?, ?, ?)')
      .run(nama, singkatan, created);
    satMap[nama] = info.lastInsertRowid;
  }

  // Supplier
  const supplierList = [
    ['PT Sumber Makmur Pangan', '021-5432110', 'Kawasan Industri Pulogadung Blok C4, Jakarta Timur', 'Distributor beras & minyak goreng'],
    ['CV Karya Niaga Nusantara', '021-8891204', 'Jl. Raya Bekasi Km 21, Cakung', 'Distributor gula, tepung, & bahan kue'],
    ['UD Berkah Sembako Jaya', '0813-1122-3344', 'Pasar Induk Kramat Jati Los B-12', 'Supplier telur & hasil pertanian'],
    ['PT Indo Distribusi Utama', '021-4409876', 'Jl. Yos Sudarso No. 88, Jakarta Utara', 'Distributor mie instan, minuman & FMCG'],
    ['CV Mitra Usaha Abadi', '0812-7765-9001', 'Jl. Raya Kalimalang No. 12, Bekasi', 'Supplier produk rumah tangga & ATK'],
  ];
  const supIds = [];
  for (const [nama, telepon, alamat, catatan] of supplierList) {
    const info = db
      .prepare('INSERT INTO supplier (nama, telepon, alamat, catatan, aktif, created_at) VALUES (?, ?, ?, ?, 1, ?)')
      .run(nama, telepon, alamat, catatan, created);
    supIds.push(info.lastInsertRowid);
  }

  // Pelanggan (Umum already created)
  const pelangganList = [
    ['Ibu Ratna (Anggota #014)', '0812-3344-5566', 'Blok A2 No. 11', 'Anggota aktif koperasi'],
    ['Bpk. Hendra Wijaya', '0813-9900-1122', 'Jl. Melati No. 7', 'Pemilik kantin sekolah'],
    ['Warung Bu Siti', '0856-7788-9900', 'Gang Kenanga RT 04/02', 'Pembelian rutin mingguan'],
    ['Unit Kantin Karyawan', '021-8660-1100', 'Gedung Utama Lt. 1', 'Belanja operasional harian'],
  ];
  const pelIds = [db.prepare('SELECT id FROM pelanggan WHERE is_default = 1').get().id];
  for (const [nama, telepon, alamat, catatan] of pelangganList) {
    const info = db
      .prepare('INSERT INTO pelanggan (nama, telepon, alamat, catatan, aktif, is_default, created_at) VALUES (?, ?, ?, ?, 1, 0, ?)')
      .run(nama, telepon, alamat, catatan, created);
    pelIds.push(info.lastInsertRowid);
  }

  // 16 Barang Koperasi (termasuk beberapa stok menipis, 2 habis, dan 1 contoh margin sangat tipis)
  const barangSeed = [
    ['BRG-0001', 'Minyak Goreng Kita 2L', 'Bahan Pokok', 'Pouch', 36000, 29500, 40, 15, 'Minyak goreng kemasan pouch 2 liter'],
    ['BRG-0002', 'Beras Rojolele Super 5kg', 'Bahan Pokok', 'Sak', 75000, 60000, 35, 10, 'Beras pulen kualitas premium 5kg'],
    ['BRG-0003', 'Gula Pasir Kristal Putih 1kg', 'Bahan Pokok', 'Kg', 18000, 14000, 60, 20, 'Gula pasir putih lokal kemasan 1kg'],
    ['BRG-0004', 'Telur Ayam Ras Segar 1kg', 'Bahan Pokok', 'Kg', 30000, 25000, 30, 10, 'Telur ayam negeri segar per kilogram'],
    ['BRG-0005', 'Tepung Terigu Segitiga Biru 1kg', 'Bahan Pokok', 'Pcs', 14500, 11500, 5, 15, 'Tepung terigu serbaguna 1kg'],
    ['BRG-0006', 'Kopi Bubuk Robusta Dampit 250g', 'Minuman & Susu', 'Bungkus', 40000, 25000, 28, 10, 'Kopi bubuk murni robusta 250 gram'],
    ['BRG-0007', 'Susu Kental Manis Putih 370g', 'Minuman & Susu', 'Kaleng', 13500, 10800, 4, 20, 'Kaleng 370g varian putih'],
    ['BRG-0008', 'Teh Celup Sariwangi Isi 25', 'Minuman & Susu', 'Box', 9500, 7200, 42, 12, 'Kemasan kotak isi 25 kantong'],
    ['BRG-0009', 'Air Mineral Galon/Dus 600ml (24)', 'Minuman & Susu', 'Dus', 52000, 41000, 18, 8, '1 dus isi 24 botol 600ml'],
    ['BRG-0010', 'Kecap Manis Bango Botol 275ml', 'Bumbu Dapur', 'Botol', 18500, 14500, 8, 12, 'Botol plastik 275ml'],
    ['BRG-0011', 'Saus Sambal ABC 335ml', 'Bumbu Dapur', 'Botol', 16000, 12200, 25, 10, 'Botol kaca 335ml'],
    ['BRG-0012', 'Indomie Goreng Original', 'Mie & Makanan Instan', 'Bungkus', 3500, 2750, 140, 40, 'Satuan bungkus 85g'],
    ['BRG-0013', 'Indomie Goreng — 1 Dus (40 Bks)', 'Mie & Makanan Instan', 'Dus', 122000, 106000, 12, 5, 'Barang terpisah untuk penjualan per dus'],
    ['BRG-0014', 'Deterjen Bubuk Rinso 770g', 'Kebutuhan Rumah Tangga', 'Pcs', 26500, 21000, 16, 10, 'Deterjen anti noda 770g'],
    ['BRG-0015', 'Sabun Mandi Cair Lifebuoy 400ml', 'Kebutuhan Rumah Tangga', 'Pouch', 24000, 19000, 7, 10, 'Refill pouch 400ml'],
    ['BRG-0016', 'Kertas HVS A4 75gsm Sinar Dunia', 'ATK & Lainnya', 'Rim', 56000, 47000, 14, 5, '1 rim isi 500 lembar'],
  ];

  const brgIds = {};
  for (const [kode, nama, kat, sat, jual, hppAwal, stokAwal, stokMin, catatan] of barangSeed) {
    const info = db
      .prepare(
        `INSERT INTO barang (kode, nama, kategori_id, satuan_id, harga_jual, hpp, harga_beli_terakhir, stok, stok_awal, hpp_awal, stok_minimum, catatan, aktif, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
      )
      .run(
        kode,
        nama,
        katMap[kat],
        satMap[sat],
        jual,
        hppAwal,
        hppAwal,
        stokAwal,
        stokAwal,
        hppAwal,
        stokMin,
        catatan,
        created,
        created
      );
    const id = info.lastInsertRowid;
    brgIds[kode] = id;

    if (stokAwal > 0) {
      db.prepare(
        `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
         VALUES (?, ?, 'STOK_AWAL', 'INIT', 'Saldo stok awal pembukaan', ?, 0, ?, ?, ?, ?, ?)`
      ).run(id, created, stokAwal, stokAwal, hppAwal, hppAwal, stokAwal, created);
    }
  }

  // Riwayat perubahan harga jual contoh (untuk Detail Item Minyak Goreng Kita 2L)
  db.prepare(
    `INSERT INTO riwayat_harga_jual (barang_id, tanggal, harga_lama, harga_baru, hpp_saat_itu, margin_persen, alasan, diubah_oleh)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    brgIds['BRG-0001'],
    dateOffsetWIB(12, 10, 15),
    34000,
    36000,
    29500,
    round2(((36000 - 29500) / 36000) * 100),
    'Penyesuaian harga pasar minyak goreng kemasan 2L',
    'Andi Setiawan'
  );

  // Transaksi Barang Masuk (PO) beberapa hari lalu -> memicu perhitungan HPP Average
  createBarangMasuk({
    supplier_id: supIds[0],
    tanggal: dateOffsetWIB(10, 9, 30),
    no_referensi: 'SJ-SMP/2026/1101',
    catatan: 'Restock minyak & beras bulanan',
    items: [
      { barang_id: brgIds['BRG-0001'], qty: 40, harga_beli: 30500 }, // HPP avg 29500 & 30500 -> 30000
      { barang_id: brgIds['BRG-0002'], qty: 25, harga_beli: 61500 },
    ],
  });

  createBarangMasuk({
    supplier_id: supIds[1],
    tanggal: dateOffsetWIB(7, 11, 0),
    no_referensi: 'INV-KNN-8892',
    catatan: 'Pembelian gula pasir & kopi',
    items: [
      { barang_id: brgIds['BRG-0003'], qty: 50, harga_beli: 14500 },
      { barang_id: brgIds['BRG-0006'], qty: 20, harga_beli: 26000 },
    ],
  });

  createBarangMasuk({
    supplier_id: supIds[3],
    tanggal: dateOffsetWIB(4, 14, 20),
    no_referensi: 'DO-IDU-4410',
    catatan: 'Restock Indomie & Air Mineral',
    items: [
      { barang_id: brgIds['BRG-0012'], qty: 80, harga_beli: 2800 },
      { barang_id: brgIds['BRG-0009'], qty: 15, harga_beli: 42000 },
    ],
  });

  // Transaksi Barang Keluar (Penjualan) tersebar dalam 10 hari terakhir termasuk hari ini
  createBarangKeluar({
    pelanggan_id: pelIds[2],
    tanggal: dateOffsetWIB(8, 10, 15),
    metode_pembayaran: 'TRANSFER',
    catatan: 'Belanja stok kantin mingguan',
    items: [
      { barang_id: brgIds['BRG-0001'], qty: 15 },
      { barang_id: brgIds['BRG-0002'], qty: 10 },
      { barang_id: brgIds['BRG-0003'], qty: 25 },
    ],
  });

  createBarangKeluar({
    pelanggan_id: pelIds[3],
    tanggal: dateOffsetWIB(5, 13, 40),
    metode_pembayaran: 'TUNAI',
    jumlah_bayar: 1500000,
    catatan: 'Order Warung Bu Siti',
    items: [
      { barang_id: brgIds['BRG-0001'], qty: 12 },
      { barang_id: brgIds['BRG-0012'], qty: 60 },
      { barang_id: brgIds['BRG-0005'], qty: 5 }, // Membuat Tepung Terigu habis (stok 0)
      { barang_id: brgIds['BRG-0007'], qty: 4 }, // Membuat Susu Kental Manis habis (stok 0)
      { barang_id: brgIds['BRG-0010'], qty: 5 }, // Kecap menipis jadi 3
    ],
  });

  createBarangKeluar({
    pelanggan_id: pelIds[1],
    tanggal: dateOffsetWIB(2, 16, 10),
    metode_pembayaran: 'QRIS',
    catatan: 'Belanja bulanan anggota',
    items: [
      { barang_id: brgIds['BRG-0006'], qty: 8 },
      { barang_id: brgIds['BRG-0004'], qty: 10 },
      { barang_id: brgIds['BRG-0014'], qty: 6 },
    ],
  });

  createBarangKeluar({
    pelanggan_id: pelIds[4],
    tanggal: dateOffsetWIB(1, 9, 45),
    metode_pembayaran: 'TRANSFER',
    catatan: 'Kebutuhan kantin karyawan',
    items: [
      { barang_id: brgIds['BRG-0002'], qty: 8 },
      { barang_id: brgIds['BRG-0003'], qty: 20 },
      { barang_id: brgIds['BRG-0009'], qty: 6 },
      { barang_id: brgIds['BRG-0013'], qty: 3 },
    ],
  });

  // Penjualan HARI INI
  createBarangKeluar({
    pelanggan_id: pelIds[0],
    tanggal: dateOffsetWIB(0, 8, 25),
    metode_pembayaran: 'TUNAI',
    jumlah_bayar: 400000,
    catatan: 'Pembelian tunai pagi',
    items: [
      { barang_id: brgIds['BRG-0001'], qty: 4 },
      { barang_id: brgIds['BRG-0002'], qty: 2 },
      { barang_id: brgIds['BRG-0003'], qty: 5 },
    ],
  });

  createBarangKeluar({
    pelanggan_id: pelIds[1],
    tanggal: dateOffsetWIB(0, 10, 10),
    metode_pembayaran: 'QRIS',
    catatan: 'Pembayaran QRIS koperasi',
    items: [
      { barang_id: brgIds['BRG-0006'], qty: 5 },
      { barang_id: brgIds['BRG-0008'], qty: 6 },
      { barang_id: brgIds['BRG-0004'], qty: 4 },
    ],
  });

  // 1 sesi Stock Opname FINAL contoh (dengan sedikit kerugian persediaan rusak)
  const telur = db.prepare('SELECT stok FROM barang WHERE id = ?').get(brgIds['BRG-0004']);
  const sabun = db.prepare('SELECT stok FROM barang WHERE id = ?').get(brgIds['BRG-0015']);
  saveStockOpname({
    tanggal: dateOffsetWIB(3, 17, 0),
    catatan: 'Audit rutin mingguan rak bahan pokok & rumah tangga',
    finalize: true,
    items: [
      {
        barang_id: brgIds['BRG-0004'],
        stok_fisik: Math.max(0, telur.stok - 1),
        alasan: 'Rusak',
        catatan: '1 kg telur retak saat pengiriman rak',
      },
      {
        barang_id: brgIds['BRG-0015'],
        stok_fisik: Math.max(0, sabun.stok - 1),
        alasan: 'Rusak',
        catatan: 'Kemasan pouch bocor',
      },
    ],
  });

  return true;
}

module.exports = {
  ensureBaseData,
  seedDemoData,
};
