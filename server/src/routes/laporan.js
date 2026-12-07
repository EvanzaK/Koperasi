const express = require('express');
const ExcelJS = require('exceljs');
const { db } = require('../db');
const { round2, todayWIB, nowWIB } = require('../services/stockService');

const router = express.Router();

function resolvePeriod(query) {
  const today = todayWIB();
  const defaultFrom = `${today.slice(0, 7)}-01`;
  const from = query.from && /^\d{4}-\d{2}-\d{2}$/.test(query.from) ? query.from : defaultFrom;
  const to = query.to && /^\d{4}-\d{2}-\d{2}$/.test(query.to) ? query.to : today;
  return { from, to };
}

function getKeuntunganPeriodeData({ from, to, kategori_id }) {
  const katFilter = kategori_id ? 'AND b.kategori_id = ?' : '';
  const params = kategori_id ? [from, to, kategori_id] : [from, to];

  const agg = db
    .prepare(
      `SELECT
        COUNT(DISTINCT bk.id) AS jumlah_transaksi,
        COALESCE(SUM(bkd.qty), 0) AS total_qty,
        COALESCE(SUM(bkd.pendapatan), 0) AS pendapatan,
        COALESCE(SUM(bkd.total_hpp), 0) AS total_hpp,
        COALESCE(SUM(bkd.laba), 0) AS laba_kotor
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       JOIN barang b ON b.id = bkd.barang_id
       WHERE bk.status = 'SELESAI'
         AND substr(bk.tanggal, 1, 10) >= ?
         AND substr(bk.tanggal, 1, 10) <= ?
         ${katFilter}`
    )
    .get(...params);

  const kerugianRow = db
    .prepare(
      `SELECT COALESCE(SUM(CASE WHEN sod.nilai_selisih < 0 THEN ABS(sod.nilai_selisih) ELSE 0 END), 0) AS kerugian
       FROM stock_opname_detail sod
       JOIN stock_opname so ON so.id = sod.stock_opname_id
       JOIN barang b ON b.id = sod.barang_id
       WHERE so.status = 'FINAL'
         AND substr(so.tanggal, 1, 10) >= ?
         AND substr(so.tanggal, 1, 10) <= ?
         ${katFilter}`
    )
    .get(...params);

  const pendapatan = round2(agg.pendapatan);
  const totalHpp = round2(agg.total_hpp);
  const labaKotor = round2(agg.laba_kotor);
  const kerugianPersediaan = round2(kerugianRow.kerugian);
  const labaBersihPersediaan = round2(labaKotor - kerugianPersediaan);
  const marginPersen = pendapatan > 0 ? round2((labaKotor / pendapatan) * 100) : 0;

  const trenHarian = db
    .prepare(
      `SELECT substr(bk.tanggal, 1, 10) AS tanggal,
        COUNT(DISTINCT bk.id) AS transaksi,
        ROUND(SUM(bkd.pendapatan), 2) AS pendapatan,
        ROUND(SUM(bkd.total_hpp), 2) AS total_hpp,
        ROUND(SUM(bkd.laba), 2) AS laba_kotor
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       JOIN barang b ON b.id = bkd.barang_id
       WHERE bk.status = 'SELESAI'
         AND substr(bk.tanggal, 1, 10) >= ?
         AND substr(bk.tanggal, 1, 10) <= ?
         ${katFilter}
       GROUP BY substr(bk.tanggal, 1, 10)
       ORDER BY tanggal ASC`
    )
    .all(...params)
    .map((r) => ({
      ...r,
      margin_persen: r.pendapatan > 0 ? round2((r.laba_kotor / r.pendapatan) * 100) : 0,
    }));

  return {
    periode: { from, to },
    summary: {
      jumlah_transaksi: agg.jumlah_transaksi,
      total_qty: round2(agg.total_qty),
      pendapatan,
      total_hpp: totalHpp,
      laba_kotor: labaKotor,
      kerugian_persediaan: kerugianPersediaan,
      laba_bersih_persediaan: labaBersihPersediaan,
      margin_persen: marginPersen,
    },
    tren_harian: trenHarian,
  };
}

function getKeuntunganBarangData({ from, to, kategori_id, q = '' }) {
  const katFilter = kategori_id ? 'AND b.kategori_id = ?' : '';
  const params = kategori_id ? [from, to, kategori_id] : [from, to];

  let rows = db
    .prepare(
      `SELECT b.id, b.kode, b.nama, k.nama AS kategori, s.singkatan AS satuan,
        ROUND(SUM(bkd.qty), 2) AS qty_terjual,
        ROUND(SUM(bkd.pendapatan), 2) AS pendapatan,
        ROUND(SUM(bkd.total_hpp), 2) AS total_hpp,
        ROUND(SUM(bkd.laba), 2) AS laba_kotor
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       JOIN barang b ON b.id = bkd.barang_id
       JOIN kategori k ON k.id = b.kategori_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE bk.status = 'SELESAI'
         AND substr(bk.tanggal, 1, 10) >= ?
         AND substr(bk.tanggal, 1, 10) <= ?
         ${katFilter}
       GROUP BY b.id
       ORDER BY laba_kotor DESC`
    )
    .all(...params);

  const search = String(q).trim().toLowerCase();
  if (search) {
    rows = rows.filter(
      (r) => r.kode.toLowerCase().includes(search) || r.nama.toLowerCase().includes(search)
    );
  }

  const totalLaba = rows.reduce((acc, r) => acc + r.laba_kotor, 0);
  return rows.map((r) => ({
    ...r,
    margin_persen: r.pendapatan > 0 ? round2((r.laba_kotor / r.pendapatan) * 100) : 0,
    kontribusi_persen: totalLaba > 0 ? round2((r.laba_kotor / totalLaba) * 100) : 0,
  }));
}

function getKeuntunganKategoriData({ from, to }) {
  const rows = db
    .prepare(
      `SELECT k.id, k.nama AS kategori,
        COUNT(DISTINCT b.id) AS jumlah_produk,
        ROUND(SUM(bkd.qty), 2) AS qty_terjual,
        ROUND(SUM(bkd.pendapatan), 2) AS pendapatan,
        ROUND(SUM(bkd.total_hpp), 2) AS total_hpp,
        ROUND(SUM(bkd.laba), 2) AS laba_kotor
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       JOIN barang b ON b.id = bkd.barang_id
       JOIN kategori k ON k.id = b.kategori_id
       WHERE bk.status = 'SELESAI'
         AND substr(bk.tanggal, 1, 10) >= ?
         AND substr(bk.tanggal, 1, 10) <= ?
       GROUP BY k.id
       ORDER BY laba_kotor DESC`
    )
    .all(from, to);

  const totalLaba = rows.reduce((s, r) => s + r.laba_kotor, 0);
  return rows.map((r) => ({
    ...r,
    margin_persen: r.pendapatan > 0 ? round2((r.laba_kotor / r.pendapatan) * 100) : 0,
    kontribusi_persen: totalLaba > 0 ? round2((r.laba_kotor / totalLaba) * 100) : 0,
  }));
}

function getBarangMasukReport({ from, to, supplier_id }) {
  let sql = `
    SELECT bm.id, bm.no_transaksi, bm.tanggal, s.nama AS supplier, bm.no_referensi, bm.total, bm.status, bm.catatan,
      (SELECT COUNT(*) FROM barang_masuk_detail d WHERE d.barang_masuk_id = bm.id) AS jumlah_item,
      (SELECT COALESCE(SUM(d.qty), 0) FROM barang_masuk_detail d WHERE d.barang_masuk_id = bm.id) AS total_qty
    FROM barang_masuk bm
    JOIN supplier s ON s.id = bm.supplier_id
    WHERE substr(bm.tanggal, 1, 10) >= ? AND substr(bm.tanggal, 1, 10) <= ?
  `;
  const params = [from, to];
  if (supplier_id) {
    sql += ' AND bm.supplier_id = ?';
    params.push(supplier_id);
  }
  sql += ' ORDER BY bm.tanggal DESC, bm.id DESC';
  return db.prepare(sql).all(...params);
}

function getBarangKeluarReport({ from, to, pelanggan_id, metode }) {
  let sql = `
    SELECT bk.id, bk.no_transaksi, bk.tanggal, p.nama AS pelanggan, bk.metode_pembayaran,
      bk.total, bk.total_hpp, bk.total_laba, bk.margin_persen, bk.status,
      (SELECT COUNT(*) FROM barang_keluar_detail d WHERE d.barang_keluar_id = bk.id) AS jumlah_item,
      (SELECT COALESCE(SUM(d.qty), 0) FROM barang_keluar_detail d WHERE d.barang_keluar_id = bk.id) AS total_qty
    FROM barang_keluar bk
    JOIN pelanggan p ON p.id = bk.pelanggan_id
    WHERE substr(bk.tanggal, 1, 10) >= ? AND substr(bk.tanggal, 1, 10) <= ?
  `;
  const params = [from, to];
  if (pelanggan_id) {
    sql += ' AND bk.pelanggan_id = ?';
    params.push(pelanggan_id);
  }
  if (metode) {
    sql += ' AND bk.metode_pembayaran = ?';
    params.push(metode);
  }
  sql += ' ORDER BY bk.tanggal DESC, bk.id DESC';
  return db.prepare(sql).all(...params);
}

function getStokPersediaanReport({ kategori_id }) {
  let sql = `
    SELECT b.id, b.kode, b.nama, k.nama AS kategori, s.singkatan AS satuan,
      b.stok, b.stok_minimum, b.hpp, b.harga_jual, b.aktif,
      ROUND(b.stok * b.hpp, 2) AS nilai_persediaan
    FROM barang b
    JOIN kategori k ON k.id = b.kategori_id
    JOIN satuan s ON s.id = b.satuan_id
    WHERE 1=1
  `;
  const params = [];
  if (kategori_id) {
    sql += ' AND b.kategori_id = ?';
    params.push(kategori_id);
  }
  sql += ' ORDER BY nilai_persediaan DESC, b.nama ASC';
  const rows = db.prepare(sql).all(...params).map((r) => ({
    ...r,
    margin_persen: r.harga_jual > 0 ? round2(((r.harga_jual - r.hpp) / r.harga_jual) * 100) : 0,
    status_stok: r.stok <= 0 ? 'HABIS' : r.stok <= r.stok_minimum ? 'MENIPIS' : 'AMAN',
  }));
  const totalNilai = round2(rows.reduce((s, r) => s + r.nilai_persediaan, 0));
  return { items: rows, total_nilai_persediaan: totalNilai };
}

function getKartuStokReport({ from, to, barang_id }) {
  if (!barang_id) {
    // Summary per barang dalam periode (single aggregated SQL query — no N+1)
    const rows = db
      .prepare(
        `SELECT b.id, b.kode, b.nama, k.nama AS kategori, s.singkatan AS satuan,
          b.stok AS stok_saat_ini, b.hpp,
          COALESCE(SUM(CASE WHEN substr(m.tanggal, 1, 10) < ? THEN m.qty_delta ELSE 0 END), 0) AS saldo_awal,
          COALESCE(SUM(CASE WHEN substr(m.tanggal, 1, 10) >= ? AND substr(m.tanggal, 1, 10) <= ? AND m.jenis IN ('MASUK', 'STOK_AWAL') THEN m.qty_masuk ELSE 0 END), 0) AS masuk,
          COALESCE(SUM(CASE WHEN substr(m.tanggal, 1, 10) >= ? AND substr(m.tanggal, 1, 10) <= ? AND m.jenis = 'KELUAR' THEN m.qty_keluar ELSE 0 END), 0) AS keluar,
          COALESCE(SUM(CASE WHEN substr(m.tanggal, 1, 10) >= ? AND substr(m.tanggal, 1, 10) <= ? AND m.jenis IN ('PENYESUAIAN', 'VOID_MASUK', 'VOID_KELUAR') THEN m.qty_delta ELSE 0 END), 0) AS penyesuaian,
          COALESCE(SUM(CASE WHEN substr(m.tanggal, 1, 10) <= ? THEN m.qty_delta ELSE 0 END), 0) AS saldo_akhir
         FROM barang b
         JOIN kategori k ON k.id = b.kategori_id
         JOIN satuan s ON s.id = b.satuan_id
         LEFT JOIN mutasi_stok m ON m.barang_id = b.id
         GROUP BY b.id
         ORDER BY b.nama ASC`
      )
      .all(from, from, to, from, to, from, to, to);

    return rows.map((r) => ({
      ...r,
      saldo_awal: round2(r.saldo_awal),
      masuk: round2(r.masuk),
      keluar: round2(r.keluar),
      penyesuaian: round2(r.penyesuaian),
      saldo_akhir: round2(r.saldo_akhir),
    }));
  }

  const barang = db
    .prepare(
      `SELECT b.*, k.nama AS kategori, s.singkatan AS satuan
       FROM barang b JOIN kategori k ON k.id = b.kategori_id JOIN satuan s ON s.id = b.satuan_id WHERE b.id = ?`
    )
    .get(barang_id);
  if (!barang) return { barang: null, saldo_awal: 0, saldo_akhir: 0, mutasi: [] };

  const saldoAwal = round2(
    db
      .prepare(
        `SELECT COALESCE(SUM(qty_delta), 0) AS saldo FROM mutasi_stok WHERE barang_id = ? AND substr(tanggal, 1, 10) < ?`
      )
      .get(barang.id, from).saldo
  );

  const mutasi = db
    .prepare(
      `SELECT * FROM mutasi_stok
       WHERE barang_id = ? AND substr(tanggal, 1, 10) >= ? AND substr(tanggal, 1, 10) <= ?
       ORDER BY tanggal ASC, id ASC`
    )
    .all(barang.id, from, to);

  const saldoAkhir = round2(
    saldoAwal + mutasi.reduce((acc, m) => acc + Number(m.qty_delta || 0), 0)
  );
  return { barang, saldo_awal: saldoAwal, saldo_akhir: saldoAkhir, mutasi };
}

function getStockOpnameReport({ from, to }) {
  const sessions = db
    .prepare(
      `SELECT so.*, k.nama AS kategori_nama,
        (SELECT COUNT(*) FROM stock_opname_detail d WHERE d.stock_opname_id = so.id) AS jumlah_barang,
        (SELECT COUNT(*) FROM stock_opname_detail d WHERE d.stock_opname_id = so.id AND d.selisih != 0) AS jumlah_selisih
       FROM stock_opname so
       LEFT JOIN kategori k ON k.id = so.kategori_id
       WHERE substr(so.tanggal, 1, 10) >= ? AND substr(so.tanggal, 1, 10) <= ?
       ORDER BY so.tanggal DESC, so.id DESC`
    )
    .all(from, to);

  const details = db
    .prepare(
      `SELECT so.no_transaksi, so.tanggal, so.status, b.kode, b.nama AS barang_nama, s.singkatan AS satuan,
        sod.stok_sistem, sod.stok_fisik, sod.selisih, sod.hpp_saat_itu, sod.nilai_selisih, sod.alasan, sod.catatan
       FROM stock_opname_detail sod
       JOIN stock_opname so ON so.id = sod.stock_opname_id
       JOIN barang b ON b.id = sod.barang_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE substr(so.tanggal, 1, 10) >= ? AND substr(so.tanggal, 1, 10) <= ?
       ORDER BY so.tanggal DESC, b.nama ASC`
    )
    .all(from, to);

  return { sessions, details };
}

// ==================== JSON ENDPOINTS ====================
router.get('/keuntungan-periode', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  res.json(getKeuntunganPeriodeData({ from, to, kategori_id: req.query.kategori_id }));
});

router.get('/keuntungan-barang', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  res.json({
    periode: { from, to },
    items: getKeuntunganBarangData({ from, to, kategori_id: req.query.kategori_id, q: req.query.q }),
  });
});

router.get('/keuntungan-kategori', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  res.json({
    periode: { from, to },
    items: getKeuntunganKategoriData({ from, to }),
  });
});

router.get('/barang-masuk', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  const items = getBarangMasukReport({ from, to, supplier_id: req.query.supplier_id });
  const totalPembelian = round2(
    items.filter((i) => i.status === 'SELESAI').reduce((s, i) => s + i.total, 0)
  );
  res.json({ periode: { from, to }, total_pembelian: totalPembelian, items });
});

router.get('/barang-keluar', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  const items = getBarangKeluarReport({
    from,
    to,
    pelanggan_id: req.query.pelanggan_id,
    metode: req.query.metode,
  });
  const active = items.filter((i) => i.status === 'SELESAI');
  res.json({
    periode: { from, to },
    summary: {
      total_pendapatan: round2(active.reduce((s, i) => s + i.total, 0)),
      total_hpp: round2(active.reduce((s, i) => s + i.total_hpp, 0)),
      total_laba: round2(active.reduce((s, i) => s + i.total_laba, 0)),
    },
    items,
  });
});

router.get('/stok-persediaan', (req, res) => {
  res.json(getStokPersediaanReport({ kategori_id: req.query.kategori_id }));
});

router.get('/kartu-stok', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  res.json({
    periode: { from, to },
    data: getKartuStokReport({ from, to, barang_id: req.query.barang_id }),
  });
});

router.get('/stock-opname', (req, res) => {
  const { from, to } = resolvePeriod(req.query);
  res.json({
    periode: { from, to },
    ...getStockOpnameReport({ from, to }),
  });
});

// Prevent Excel formula injection (CSV/Spreadsheet Injection)
function sanitizeExcelCell(val) {
  if (typeof val !== 'string') return val;
  if (/^[=+\-@\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

// ==================== EXCEL (.XLSX) EXPORT (PRD F-RPT-09 & F-RPT-10) ====================
router.get('/export-excel', async (req, res) => {
  try {
    const type = String(req.query.type || 'keuntungan-barang').trim();
    const titleMap = {
      'keuntungan-periode': 'LAPORAN KEUNTUNGAN PERIODE',
      'keuntungan-barang': 'LAPORAN KEUNTUNGAN PER BARANG',
      'keuntungan-kategori': 'LAPORAN KEUNTUNGAN PER KATEGORI',
      'barang-masuk': 'LAPORAN BARANG MASUK (PEMBELIAN)',
      'barang-keluar': 'LAPORAN BARANG KELUAR (PENJUALAN)',
      'stok-persediaan': 'LAPORAN STOK & NILAI PERSEDIAAN',
      'kartu-stok': 'LAPORAN KARTU STOK',
      'stock-opname': 'LAPORAN STOCK OPNAME',
      katalog: 'KATALOG & MASTER BARANG',
    };

    if (!Object.prototype.hasOwnProperty.call(titleMap, type)) {
      return res.status(400).json({ error: 'Jenis laporan export tidak valid.' });
    }

    const { from, to } = resolvePeriod(req.query);
    const profil = db.prepare('SELECT nama_toko FROM profil_toko WHERE id = 1').get();
    const storeName = profil ? profil.nama_toko : 'Demo Koperasi';

    const wb = new ExcelJS.Workbook();
    wb.creator = storeName;
    wb.created = new Date();

    const ws = wb.addWorksheet('Laporan');

    const reportTitle = titleMap[type];
    ws.addRow([sanitizeExcelCell(storeName)]);
    ws.addRow([reportTitle]);
    ws.addRow([`Periode: ${from} s/d ${to}   |   Tanggal Cetak: ${nowWIB()} WIB`]);
    ws.addRow([]);

    ws.getRow(1).font = { bold: true, size: 14 };
    ws.getRow(2).font = { bold: true, size: 12 };
    ws.getRow(3).font = { italic: true, size: 10, color: { argb: 'FF555555' } };

    let headers = [];
    let dataRows = [];

    if (type === 'keuntungan-periode') {
      const d = getKeuntunganPeriodeData({ from, to, kategori_id: req.query.kategori_id });
      ws.addRow(['Ringkasan', 'Nilai']);
      ws.addRow(['Pendapatan (Omset)', d.summary.pendapatan]);
      ws.addRow(['Total HPP', d.summary.total_hpp]);
      ws.addRow(['Laba Kotor', d.summary.laba_kotor]);
      ws.addRow(['Kerugian Persediaan (Opname)', d.summary.kerugian_persediaan]);
      ws.addRow(['Laba Bersih Persediaan', d.summary.laba_bersih_persediaan]);
      ws.addRow(['Margin Kotor (%)', d.summary.margin_persen]);
      ws.addRow([]);
      headers = ['Tanggal', 'Jumlah Transaksi', 'Pendapatan (Rp)', 'Total HPP (Rp)', 'Laba Kotor (Rp)', 'Margin (%)'];
      dataRows = d.tren_harian.map((r) => [r.tanggal, r.transaksi, r.pendapatan, r.total_hpp, r.laba_kotor, r.margin_persen]);
    } else if (type === 'keuntungan-barang') {
      const items = getKeuntunganBarangData({ from, to, kategori_id: req.query.kategori_id, q: req.query.q });
      headers = ['Kode', 'Nama Barang', 'Kategori', 'Satuan', 'Qty Terjual', 'Pendapatan (Rp)', 'Total HPP (Rp)', 'Laba Kotor (Rp)', 'Margin (%)', 'Kontribusi (%)'];
      dataRows = items.map((r) => [r.kode, r.nama, r.kategori, r.satuan, r.qty_terjual, r.pendapatan, r.total_hpp, r.laba_kotor, r.margin_persen, r.kontribusi_persen]);
    } else if (type === 'keuntungan-kategori') {
      const items = getKeuntunganKategoriData({ from, to });
      headers = ['Kategori', 'Jumlah Produk', 'Qty Terjual', 'Pendapatan (Rp)', 'Total HPP (Rp)', 'Laba Kotor (Rp)', 'Margin (%)', 'Kontribusi (%)'];
      dataRows = items.map((r) => [r.kategori, r.jumlah_produk, r.qty_terjual, r.pendapatan, r.total_hpp, r.laba_kotor, r.margin_persen, r.kontribusi_persen]);
    } else if (type === 'barang-masuk') {
      const items = getBarangMasukReport({ from, to, supplier_id: req.query.supplier_id });
      headers = ['No. Transaksi', 'Tanggal', 'Supplier', 'No. Referensi', 'Jml Item', 'Total Qty', 'Total Pembelian (Rp)', 'Status'];
      dataRows = items.map((r) => [r.no_transaksi, r.tanggal, r.supplier, r.no_referensi, r.jumlah_item, r.total_qty, r.total, r.status]);
    } else if (type === 'barang-keluar') {
      const items = getBarangKeluarReport({ from, to, pelanggan_id: req.query.pelanggan_id, metode: req.query.metode });
      headers = ['No. Transaksi', 'Tanggal', 'Pelanggan', 'Metode', 'Jml Item', 'Pendapatan (Rp)', 'Total HPP (Rp)', 'Laba Kotor (Rp)', 'Margin (%)', 'Status'];
      dataRows = items.map((r) => [r.no_transaksi, r.tanggal, r.pelanggan, r.metode_pembayaran, r.jumlah_item, r.total, r.total_hpp, r.total_laba, r.margin_persen, r.status]);
    } else if (type === 'stok-persediaan' || type === 'katalog') {
      const rep = getStokPersediaanReport({ kategori_id: req.query.kategori_id });
      headers = ['Kode', 'Nama Barang', 'Kategori', 'Satuan', 'Stok', 'Stok Min', 'HPP Rata2 (Rp)', 'Harga Jual (Rp)', 'Margin (%)', 'Nilai Persediaan (Rp)', 'Status'];
      dataRows = rep.items.map((r) => [r.kode, r.nama, r.kategori, r.satuan, r.stok, r.stok_minimum, r.hpp, r.harga_jual, r.margin_persen, r.nilai_persediaan, r.status_stok]);
    } else if (type === 'kartu-stok') {
      const rep = getKartuStokReport({ from, to, barang_id: req.query.barang_id });
      if (req.query.barang_id && rep.barang) {
        ws.addRow([`Barang: ${rep.barang.kode} - ${rep.barang.nama} (${rep.barang.satuan}) | Saldo Awal: ${rep.saldo_awal} | Saldo Akhir: ${rep.saldo_akhir}`]);
        headers = ['Tanggal', 'Referensi', 'Jenis', 'Keterangan', 'Harga/HPP (Rp)', 'Masuk', 'Keluar', 'Saldo Akhir'];
        dataRows = rep.mutasi.map((m) => [m.tanggal, m.referensi_no, m.jenis, m.keterangan, m.harga_satuan, m.qty_masuk, m.qty_keluar, m.saldo_setelah]);
      } else {
        headers = ['Kode', 'Nama Barang', 'Kategori', 'Satuan', 'Saldo Awal', 'Masuk', 'Keluar', 'Penyesuaian', 'Saldo Akhir'];
        dataRows = rep.map((r) => [r.kode, r.nama, r.kategori, r.satuan, r.saldo_awal, r.masuk, r.keluar, r.penyesuaian, r.saldo_akhir]);
      }
    } else if (type === 'stock-opname') {
      const rep = getStockOpnameReport({ from, to });
      headers = ['No. Opname', 'Tanggal', 'Status', 'Kode', 'Nama Barang', 'Satuan', 'Stok Sistem', 'Stok Fisik', 'Selisih', 'HPP (Rp)', 'Nilai Selisih (Rp)', 'Alasan', 'Catatan'];
      dataRows = rep.details.map((d) => [d.no_transaksi, d.tanggal, d.status, d.kode, d.barang_nama, d.satuan, d.stok_sistem, d.stok_fisik, d.selisih, d.hpp_saat_itu, d.nilai_selisih, d.alasan, d.catatan]);
    }

    const headerRow = ws.addRow(headers);
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A52' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
    });

    for (const r of dataRows) {
      const row = ws.addRow(r.map(sanitizeExcelCell));
      row.eachCell((cell) => {
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFD2D6DE' } },
          left: { style: 'thin', color: { argb: 'FFD2D6DE' } },
          bottom: { style: 'thin', color: { argb: 'FFD2D6DE' } },
          right: { style: 'thin', color: { argb: 'FFD2D6DE' } },
        };
      });
    }

    ws.columns.forEach((col) => {
      let maxLen = 12;
      col.eachCell({ includeEmpty: false }, (cell) => {
        const len = String(cell.value || '').length;
        if (len > maxLen && len < 45) maxLen = len;
      });
      col.width = maxLen + 3;
    });

    const safeType = type.replace(/[^a-z0-9-]/gi, '');
    const filename = `laporan-${safeType}-${from}_sd_${to}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    await wb.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error('[EXPORT EXCEL ERROR]', err);
    res.status(500).json({ error: 'Gagal membuat file Excel laporan.' });
  }
});

module.exports = router;
