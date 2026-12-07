const express = require('express');
const { db } = require('../db');
const {
  round2,
  nowWIB,
  generateKodeBarang,
  barangHasTransactions,
} = require('../services/stockService');

const router = express.Router();

function enrichBarang(row) {
  const labaUnit = round2(row.harga_jual - row.hpp);
  const marginPersen = row.harga_jual > 0 ? round2((labaUnit / row.harga_jual) * 100) : 0;
  const markupPersen = row.hpp > 0 ? round2((labaUnit / row.hpp) * 100) : 0;
  const nilaiPersediaan = round2(row.stok * row.hpp);
  const statusStok =
    row.stok <= 0 ? 'HABIS' : row.stok <= row.stok_minimum ? 'MENIPIS' : 'AMAN';
  return {
    ...row,
    laba_unit: labaUnit,
    margin_persen: marginPersen,
    markup_persen: markupPersen,
    nilai_persediaan: nilaiPersediaan,
    status_stok: statusStok,
    margin_negatif: row.harga_jual < row.hpp,
  };
}

router.get('/next-code', (req, res) => {
  res.json({ kode: generateKodeBarang() });
});

router.get('/', (req, res) => {
  const {
    q = '',
    kategori_id = '',
    status_stok = 'all',
    aktif = 'all',
    sort = 'nama',
    order = 'asc',
  } = req.query;

  let rows = db
    .prepare(
      `SELECT b.*, k.nama AS kategori_nama, s.nama AS satuan_nama, s.singkatan AS satuan_singkatan,
        (
          EXISTS(SELECT 1 FROM barang_masuk_detail bmd WHERE bmd.barang_id = b.id) OR
          EXISTS(SELECT 1 FROM barang_keluar_detail bkd WHERE bkd.barang_id = b.id) OR
          EXISTS(SELECT 1 FROM stock_opname_detail sod WHERE sod.barang_id = b.id)
        ) AS has_transactions
       FROM barang b
       JOIN kategori k ON k.id = b.kategori_id
       JOIN satuan s ON s.id = b.satuan_id`
    )
    .all()
    .map(enrichBarang);

  const search = String(q).trim().toLowerCase();
  if (search) {
    rows = rows.filter(
      (r) =>
        r.kode.toLowerCase().includes(search) ||
        r.nama.toLowerCase().includes(search) ||
        r.kategori_nama.toLowerCase().includes(search)
    );
  }

  if (kategori_id) {
    rows = rows.filter((r) => String(r.kategori_id) === String(kategori_id));
  }

  if (aktif === '1' || aktif === '0') {
    rows = rows.filter((r) => String(r.aktif) === aktif);
  }

  if (status_stok === 'menipis') {
    rows = rows.filter((r) => r.stok > 0 && r.stok <= r.stok_minimum);
  } else if (status_stok === 'habis') {
    rows = rows.filter((r) => r.stok <= 0);
  } else if (status_stok === 'kritis') {
    rows = rows.filter((r) => r.stok <= r.stok_minimum);
  } else if (status_stok === 'aman') {
    rows = rows.filter((r) => r.stok > r.stok_minimum);
  } else if (status_stok === 'margin_negatif') {
    rows = rows.filter((r) => r.margin_negatif);
  }

  const dir = order === 'desc' ? -1 : 1;
  rows.sort((a, b) => {
    if (sort === 'stok') return (a.stok - b.stok) * dir;
    if (sort === 'margin') return (a.margin_persen - b.margin_persen) * dir;
    if (sort === 'harga_jual') return (a.harga_jual - b.harga_jual) * dir;
    if (sort === 'hpp') return (a.hpp - b.hpp) * dir;
    if (sort === 'kode') return a.kode.localeCompare(b.kode) * dir;
    return a.nama.localeCompare(b.nama) * dir;
  });

  const summary = {
    total: rows.length,
    aktif: rows.filter((r) => r.aktif).length,
    stok_kritis: rows.filter((r) => r.aktif && r.stok <= r.stok_minimum).length,
    stok_habis: rows.filter((r) => r.aktif && r.stok <= 0).length,
    margin_negatif: rows.filter((r) => r.aktif && r.margin_negatif).length,
    total_nilai_persediaan: round2(rows.reduce((s, r) => s + r.nilai_persediaan, 0)),
  };

  res.json({ items: rows, summary });
});

router.get('/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT b.*, k.nama AS kategori_nama, s.nama AS satuan_nama, s.singkatan AS satuan_singkatan
       FROM barang b
       JOIN kategori k ON k.id = b.kategori_id
       JOIN satuan s ON s.id = b.satuan_id
       WHERE b.id = ?`
    )
    .get(req.params.id);

  if (!row) return res.status(404).json({ error: 'Barang tidak ditemukan.' });

  const { from = '', to = '', jenis = '' } = req.query;
  let mutasiSql = 'SELECT * FROM mutasi_stok WHERE barang_id = ?';
  const mutasiParams = [row.id];
  if (from) {
    mutasiSql += ' AND substr(tanggal, 1, 10) >= ?';
    mutasiParams.push(from);
  }
  if (to) {
    mutasiSql += ' AND substr(tanggal, 1, 10) <= ?';
    mutasiParams.push(to);
  }
  if (jenis) {
    mutasiSql += ' AND jenis = ?';
    mutasiParams.push(jenis);
  }
  mutasiSql += ' ORDER BY tanggal DESC, id DESC';

  const mutasi = db.prepare(mutasiSql).all(...mutasiParams);
  const riwayatHarga = db
    .prepare('SELECT * FROM riwayat_harga_jual WHERE barang_id = ? ORDER BY tanggal DESC, id DESC')
    .all(row.id);

  const suppliers = db
    .prepare(
      `SELECT DISTINCT s.id, s.nama, s.telepon, s.alamat,
        MAX(bm.tanggal) AS terakhir_pasok,
        COUNT(DISTINCT bm.id) AS frekuensi_po,
        (SELECT bmd2.harga_beli FROM barang_masuk_detail bmd2
         JOIN barang_masuk bm2 ON bm2.id = bmd2.barang_masuk_id
         WHERE bmd2.barang_id = ? AND bm2.supplier_id = s.id AND bm2.status = 'SELESAI'
         ORDER BY bm2.tanggal DESC, bm2.id DESC LIMIT 1) AS harga_beli_terakhir
       FROM barang_masuk_detail bmd
       JOIN barang_masuk bm ON bm.id = bmd.barang_masuk_id
       JOIN supplier s ON s.id = bm.supplier_id
       WHERE bmd.barang_id = ? AND bm.status = 'SELESAI'
       GROUP BY s.id
       ORDER BY terakhir_pasok DESC`
    )
    .all(row.id, row.id);

  res.json({
    ...enrichBarang(row),
    has_transactions: barangHasTransactions(row.id),
    mutasi,
    riwayat_harga: riwayatHarga,
    suppliers,
  });
});

router.post('/', (req, res) => {
  const {
    kode,
    nama,
    kategori_id,
    satuan_id,
    harga_jual = 0,
    harga_beli_awal = 0,
    stok_awal = 0,
    stok_minimum = 0,
    catatan = '',
  } = req.body || {};

  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama barang wajib diisi.' });
  if (!kategori_id || !satuan_id) return res.status(400).json({ error: 'Kategori dan satuan wajib dipilih.' });

  const hppAwal = round2(harga_beli_awal);
  const stAwal = round2(stok_awal);
  const hJual = round2(harga_jual);
  const stMin = round2(stok_minimum);
  if (
    !Number.isFinite(stAwal) ||
    !Number.isFinite(stMin) ||
    !Number.isFinite(hJual) ||
    !Number.isFinite(hppAwal) ||
    stAwal < 0 ||
    stMin < 0 ||
    hJual < 0 ||
    hppAwal < 0
  ) {
    return res.status(400).json({ error: 'Nilai stok dan harga harus berupa angka yang valid (>= 0).' });
  }

  const finalKode = kode && String(kode).trim() ? String(kode).trim().toUpperCase() : generateKodeBarang();
  const now = nowWIB();

  try {
    const createTx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO barang (kode, nama, kategori_id, satuan_id, harga_jual, hpp, harga_beli_terakhir, stok, stok_awal, hpp_awal, stok_minimum, catatan, aktif, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
        )
        .run(
          finalKode,
          String(nama).trim(),
          Number(kategori_id),
          Number(satuan_id),
          hJual,
          hppAwal,
          hppAwal,
          stAwal,
          stAwal,
          hppAwal,
          stMin,
          String(catatan).trim(),
          now,
          now
        );

      const barangId = info.lastInsertRowid;
      if (stAwal > 0) {
        db.prepare(
          `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
           VALUES (?, ?, 'STOK_AWAL', 'INIT', 'Stok awal pendaftaran barang', ?, 0, ?, ?, ?, ?, ?)`
        ).run(barangId, now, stAwal, stAwal, hppAwal, hppAwal, stAwal, now);
      }
      return barangId;
    });

    const newId = createTx();
    const created = db
      .prepare(
        `SELECT b.*, k.nama AS kategori_nama, s.nama AS satuan_nama, s.singkatan AS satuan_singkatan
         FROM barang b JOIN kategori k ON k.id = b.kategori_id JOIN satuan s ON s.id = b.satuan_id WHERE b.id = ?`
      )
      .get(newId);
    res.status(201).json(enrichBarang(created));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(400).json({ error: `Kode barang "${finalKode}" sudah digunakan.` });
    }
    res.status(400).json({ error: e.message });
  }
});

router.put('/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Barang tidak ditemukan.' });

  const {
    kode,
    nama,
    kategori_id,
    satuan_id,
    harga_jual,
    stok_minimum,
    catatan,
    aktif,
    alasan_harga = 'Pembaruan master barang',
  } = req.body || {};

  if (!nama || !String(nama).trim()) return res.status(400).json({ error: 'Nama barang wajib diisi.' });

  const hasTx = barangHasTransactions(cur.id);
  if (hasTx && satuan_id !== undefined && Number(satuan_id) !== cur.satuan_id) {
    return res.status(400).json({
      error: 'Satuan barang tidak dapat diubah karena barang sudah memiliki transaksi (PRD F-MD-03c).',
    });
  }

  const nextKode = kode && String(kode).trim() ? String(kode).trim().toUpperCase() : cur.kode;
  const nextHargaJual = harga_jual !== undefined ? round2(harga_jual) : cur.harga_jual;
  const nextStokMin = stok_minimum !== undefined ? round2(stok_minimum) : cur.stok_minimum;
  const nextAktif = aktif !== undefined ? (aktif ? 1 : 0) : cur.aktif;
  const now = nowWIB();

  if (!Number.isFinite(nextHargaJual) || !Number.isFinite(nextStokMin) || nextHargaJual < 0 || nextStokMin < 0) {
    return res.status(400).json({ error: 'Harga jual dan stok minimum harus berupa angka yang valid (>= 0).' });
  }

  try {
    db.transaction(() => {
      db.prepare(
        `UPDATE barang
         SET kode = ?, nama = ?, kategori_id = ?, satuan_id = ?, harga_jual = ?, stok_minimum = ?, catatan = ?, aktif = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        nextKode,
        String(nama).trim(),
        Number(kategori_id || cur.kategori_id),
        Number(satuan_id || cur.satuan_id),
        nextHargaJual,
        nextStokMin,
        catatan !== undefined ? String(catatan).trim() : cur.catatan,
        nextAktif,
        now,
        cur.id
      );

      if (nextHargaJual !== cur.harga_jual) {
        const margin = nextHargaJual > 0 ? round2(((nextHargaJual - cur.hpp) / nextHargaJual) * 100) : 0;
        db.prepare(
          `INSERT INTO riwayat_harga_jual (barang_id, tanggal, harga_lama, harga_baru, hpp_saat_itu, margin_persen, alasan, diubah_oleh)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          cur.id,
          now,
          cur.harga_jual,
          nextHargaJual,
          cur.hpp,
          margin,
          String(alasan_harga || 'Pembaruan master barang').trim(),
          req.user ? req.user.nama : 'Pemilik'
        );
      }
    })();

    const updated = db
      .prepare(
        `SELECT b.*, k.nama AS kategori_nama, s.nama AS satuan_nama, s.singkatan AS satuan_singkatan
         FROM barang b JOIN kategori k ON k.id = b.kategori_id JOIN satuan s ON s.id = b.satuan_id WHERE b.id = ?`
      )
      .get(cur.id);
    res.json(enrichBarang(updated));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) {
      return res.status(400).json({ error: `Kode barang "${nextKode}" sudah digunakan.` });
    }
    res.status(400).json({ error: e.message });
  }
});

router.post('/:id/ubah-harga', (req, res) => {
  const cur = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
  const { harga_baru, alasan = '' } = req.body || {};
  const nextHarga = round2(harga_baru);
  if (!Number.isFinite(nextHarga) || nextHarga < 0) {
    return res.status(400).json({ error: 'Harga jual baru tidak valid.' });
  }
  if (nextHarga === cur.harga_jual) {
    return res.status(400).json({ error: 'Harga jual baru sama dengan harga saat ini.' });
  }

  const now = nowWIB();
  const margin = nextHarga > 0 ? round2(((nextHarga - cur.hpp) / nextHarga) * 100) : 0;
  db.transaction(() => {
    db.prepare('UPDATE barang SET harga_jual = ?, updated_at = ? WHERE id = ?').run(nextHarga, now, cur.id);
    db.prepare(
      `INSERT INTO riwayat_harga_jual (barang_id, tanggal, harga_lama, harga_baru, hpp_saat_itu, margin_persen, alasan, diubah_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      cur.id,
      now,
      cur.harga_jual,
      nextHarga,
      cur.hpp,
      margin,
      String(alasan || 'Penyesuaian harga jual').trim(),
      req.user ? req.user.nama : 'Pemilik'
    );
  })();

  res.json({ ok: true, harga_jual: nextHarga, margin_persen: margin });
});

router.patch('/:id/aktif', (req, res) => {
  const cur = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
  const next = cur.aktif ? 0 : 1;
  db.prepare('UPDATE barang SET aktif = ?, updated_at = ? WHERE id = ?').run(next, nowWIB(), cur.id);
  res.json({ id: cur.id, aktif: next });
});

router.delete('/:id', (req, res) => {
  const cur = db.prepare('SELECT * FROM barang WHERE id = ?').get(req.params.id);
  if (!cur) return res.status(404).json({ error: 'Barang tidak ditemukan.' });
  if (barangHasTransactions(cur.id)) {
    return res.status(400).json({
      error: 'Barang sudah memiliki riwayat transaksi dan tidak dapat dihapus. Silakan nonaktifkan saja (PRD F-KAT-04).',
    });
  }
  db.transaction(() => {
    db.prepare('DELETE FROM mutasi_stok WHERE barang_id = ?').run(cur.id);
    db.prepare('DELETE FROM riwayat_harga_jual WHERE barang_id = ?').run(cur.id);
    db.prepare('DELETE FROM barang WHERE id = ?').run(cur.id);
  })();
  res.json({ ok: true });
});

module.exports = router;
