const { db } = require('../db');

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function nowWIB(dateObj = new Date()) {
  const wib = new Date(dateObj.getTime() + 7 * 60 * 60 * 1000);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const d = String(wib.getUTCDate()).padStart(2, '0');
  const hh = String(wib.getUTCHours()).padStart(2, '0');
  const mm = String(wib.getUTCMinutes()).padStart(2, '0');
  const ss = String(wib.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function todayWIB(dateObj = new Date()) {
  return nowWIB(dateObj).slice(0, 10);
}

function normalizeDateTime(input) {
  if (!input) return nowWIB();
  const s = String(input).trim().replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const time = nowWIB().slice(11);
    return `${s} ${time}`;
  }
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(s)) {
    return `${s}:00`;
  }
  return s.slice(0, 19);
}

function generateNoTransaksi(prefix, table, dateTimeStr) {
  const datePart = dateTimeStr.slice(0, 10).replace(/-/g, '');
  const likePattern = `${prefix}-${datePart}-%`;
  const row = db
    .prepare(
      `SELECT no_transaksi FROM ${table} WHERE no_transaksi LIKE ? ORDER BY LENGTH(no_transaksi) DESC, no_transaksi DESC LIMIT 1`
    )
    .get(likePattern);
  let seq = 1;
  if (row && row.no_transaksi) {
    const parts = row.no_transaksi.split('-');
    const last = parseInt(parts[2], 10);
    if (!Number.isNaN(last)) seq = last + 1;
  }
  return `${prefix}-${datePart}-${String(seq).padStart(3, '0')}`;
}

function generateKodeBarang() {
  const row = db
    .prepare(
      `SELECT kode FROM barang WHERE kode LIKE 'BRG-%' ORDER BY LENGTH(kode) DESC, kode DESC LIMIT 1`
    )
    .get();
  let nextNum = 1;
  if (row && row.kode) {
    const match = row.kode.match(/BRG-(\d+)/);
    if (match) nextNum = parseInt(match[1], 10) + 1;
  }
  let candidate = `BRG-${String(nextNum).padStart(4, '0')}`;
  while (db.prepare('SELECT 1 FROM barang WHERE kode = ?').get(candidate)) {
    nextNum += 1;
    candidate = `BRG-${String(nextNum).padStart(4, '0')}`;
  }
  return candidate;
}

function barangHasTransactions(barangId) {
  const bm = db.prepare('SELECT 1 FROM barang_masuk_detail WHERE barang_id = ? LIMIT 1').get(barangId);
  if (bm) return true;
  const bk = db.prepare('SELECT 1 FROM barang_keluar_detail WHERE barang_id = ? LIMIT 1').get(barangId);
  if (bk) return true;
  const so = db.prepare('SELECT 1 FROM stock_opname_detail WHERE barang_id = ? LIMIT 1').get(barangId);
  return Boolean(so);
}

function calcWeightedAvgHpp(stokLama, hppLama, qtyMasuk, hargaBeli) {
  if (stokLama <= 0) {
    return round2(hargaBeli);
  }
  const totalQty = stokLama + qtyMasuk;
  if (totalQty <= 0) return round2(hargaBeli);
  return round2((stokLama * hppLama + qtyMasuk * hargaBeli) / totalQty);
}

/**
 * Replays all active stock events for a barang from (stok_awal, hpp_awal),
 * optionally excluding a specific barang_masuk_id (for void validation & HPP recalc).
 */
function replayBarangStockAndHpp(barangId, excludeBmId = null) {
  const item = db.prepare('SELECT * FROM barang WHERE id = ?').get(barangId);
  if (!item) throw new Error('Barang tidak ditemukan.');

  const events = [];

  const masukRows = db
    .prepare(
      `SELECT bm.id, bm.tanggal, bm.created_at, bmd.qty, bmd.harga_beli
       FROM barang_masuk_detail bmd
       JOIN barang_masuk bm ON bm.id = bmd.barang_masuk_id
       WHERE bmd.barang_id = ? AND bm.status = 'SELESAI' ${excludeBmId ? 'AND bm.id != ?' : ''}`
    )
    .all(...(excludeBmId ? [barangId, excludeBmId] : [barangId]));

  for (const r of masukRows) {
    events.push({
      type: 'MASUK',
      tanggal: r.tanggal,
      created_at: r.created_at,
      id: r.id,
      qty: Number(r.qty),
      harga_beli: Number(r.harga_beli),
    });
  }

  const keluarRows = db
    .prepare(
      `SELECT bk.id, bk.tanggal, bk.created_at, bkd.qty
       FROM barang_keluar_detail bkd
       JOIN barang_keluar bk ON bk.id = bkd.barang_keluar_id
       WHERE bkd.barang_id = ? AND bk.status = 'SELESAI'`
    )
    .all(barangId);

  for (const r of keluarRows) {
    events.push({
      type: 'KELUAR',
      tanggal: r.tanggal,
      created_at: r.created_at,
      id: r.id,
      qty: Number(r.qty),
    });
  }

  const opnameRows = db
    .prepare(
      `SELECT so.id, COALESCE(so.finalized_at, so.tanggal) AS tanggal, so.created_at, sod.selisih
       FROM stock_opname_detail sod
       JOIN stock_opname so ON so.id = sod.stock_opname_id
       WHERE sod.barang_id = ? AND so.status = 'FINAL' AND sod.selisih != 0`
    )
    .all(barangId);

  for (const r of opnameRows) {
    events.push({
      type: 'PENYESUAIAN',
      tanggal: r.tanggal,
      created_at: r.created_at,
      id: r.id,
      selisih: Number(r.selisih),
    });
  }

  const orderWeight = { MASUK: 1, PENYESUAIAN: 2, KELUAR: 3 };
  events.sort((a, b) => {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? -1 : 1;
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
    return (orderWeight[a.type] || 9) - (orderWeight[b.type] || 9);
  });

  let stok = round2(item.stok_awal || 0);
  let hpp = round2(item.hpp_awal || 0);
  let hargaBeliTerakhir = round2(item.hpp_awal || 0);

  for (const ev of events) {
    if (ev.type === 'MASUK') {
      hpp = calcWeightedAvgHpp(stok, hpp, ev.qty, ev.harga_beli);
      stok = round2(stok + ev.qty);
      hargaBeliTerakhir = round2(ev.harga_beli);
    } else if (ev.type === 'KELUAR') {
      stok = round2(stok - ev.qty);
      if (stok < 0) {
        return {
          valid: false,
          reason: `Stok "${item.nama}" (${item.kode}) akan menjadi negatif (${stok}) jika transaksi ini dibatalkan.`,
        };
      }
    } else if (ev.type === 'PENYESUAIAN') {
      stok = round2(stok + ev.selisih);
      if (stok < 0) {
        return {
          valid: false,
          reason: `Stok "${item.nama}" (${item.kode}) akan menjadi negatif (${stok}) setelah penyesuaian opname.`,
        };
      }
    }
  }

  return { valid: true, stok, hpp, hargaBeliTerakhir };
}

const createBarangMasuk = db.transaction((payload) => {
  const { supplier_id, tanggal, no_referensi = '', catatan = '', items = [] } = payload;
  if (!supplier_id) throw new Error('Supplier wajib dipilih.');
  const supplier = db.prepare('SELECT * FROM supplier WHERE id = ?').get(supplier_id);
  if (!supplier) throw new Error('Supplier tidak ditemukan.');
  if (!supplier.aktif) throw new Error(`Supplier "${supplier.nama}" berstatus nonaktif.`);
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Minimal harus ada 1 item barang masuk.');
  }

  const tgl = normalizeDateTime(tanggal);
  const now = nowWIB();
  const noTransaksi = generateNoTransaksi('BM', 'barang_masuk', tgl);

  let total = 0;
  const preparedLines = items.map((line) => {
    const barangId = Number(line.barang_id);
    const qty = round2(line.qty);
    const hargaBeli = round2(line.harga_beli);
    if (
      !Number.isFinite(barangId) ||
      barangId <= 0 ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !Number.isFinite(hargaBeli) ||
      hargaBeli < 0
    ) {
      throw new Error('Data barang, jumlah (> 0), dan harga beli (>= 0) harus valid.');
    }
    const barang = db.prepare('SELECT * FROM barang WHERE id = ?').get(barangId);
    if (!barang) throw new Error(`Barang ID ${barangId} tidak ditemukan.`);
    if (!barang.aktif) throw new Error(`Barang "${barang.nama}" berstatus nonaktif.`);
    const subtotal = round2(qty * hargaBeli);
    total = round2(total + subtotal);
    return { barang, qty, hargaBeli, subtotal };
  });

  const info = db
    .prepare(
      `INSERT INTO barang_masuk (no_transaksi, tanggal, supplier_id, no_referensi, catatan, total, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'SELESAI', ?)`
    )
    .run(noTransaksi, tgl, supplier_id, no_referensi.trim(), catatan.trim(), total, now);

  const bmId = info.lastInsertRowid;
  const insertDetail = db.prepare(
    `INSERT INTO barang_masuk_detail (barang_masuk_id, barang_id, qty, harga_beli, subtotal)
     VALUES (?, ?, ?, ?, ?)`
  );
  const updateBarang = db.prepare(
    `UPDATE barang SET stok = ?, hpp = ?, harga_beli_terakhir = ?, updated_at = ? WHERE id = ?`
  );
  const insertMutasi = db.prepare(
    `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, referensi_id, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
     VALUES (?, ?, 'MASUK', ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
  );

  for (const line of preparedLines) {
    // Re-read fresh barang state in case same barang appears twice in one PO
    const fresh = db.prepare('SELECT * FROM barang WHERE id = ?').get(line.barang.id);
    const newHpp = calcWeightedAvgHpp(fresh.stok, fresh.hpp, line.qty, line.hargaBeli);
    const newStok = round2(fresh.stok + line.qty);

    insertDetail.run(bmId, fresh.id, line.qty, line.hargaBeli, line.subtotal);
    updateBarang.run(newStok, newHpp, line.hargaBeli, now, fresh.id);
    insertMutasi.run(
      fresh.id,
      tgl,
      noTransaksi,
      bmId,
      `Pembelian dari ${supplier.nama}${no_referensi ? ` (Ref: ${no_referensi})` : ''}`,
      line.qty,
      line.qty,
      line.hargaBeli,
      newHpp,
      newStok,
      now
    );
  }

  return bmId;
});

const voidBarangMasuk = db.transaction((bmId, alasan) => {
  const reason = String(alasan || '').trim();
  if (!reason) throw new Error('Alasan pembatalan wajib diisi.');

  const bm = db.prepare('SELECT * FROM barang_masuk WHERE id = ?').get(bmId);
  if (!bm) throw new Error('Transaksi barang masuk tidak ditemukan.');
  if (bm.status === 'BATAL') throw new Error('Transaksi ini sudah dibatalkan sebelumnya.');

  const details = db
    .prepare('SELECT * FROM barang_masuk_detail WHERE barang_masuk_id = ?')
    .all(bmId);

  const uniqueBarangIds = [...new Set(details.map((d) => d.barang_id))];
  const recalcMap = new Map();

  for (const barangId of uniqueBarangIds) {
    const res = replayBarangStockAndHpp(barangId, bmId);
    if (!res.valid) {
      throw new Error(res.reason);
    }
    recalcMap.set(barangId, res);
  }

  const now = nowWIB();
  db.prepare(
    `UPDATE barang_masuk SET status = 'BATAL', alasan_batal = ?, dibatalkan_pada = ? WHERE id = ?`
  ).run(reason, now, bmId);

  const updateBarang = db.prepare(
    `UPDATE barang SET stok = ?, hpp = ?, harga_beli_terakhir = ?, updated_at = ? WHERE id = ?`
  );
  const insertMutasi = db.prepare(
    `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, referensi_id, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
     VALUES (?, ?, 'VOID_MASUK', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
  );

  for (const barangId of uniqueBarangIds) {
    const res = recalcMap.get(barangId);
    const qtySum = round2(
      details.filter((d) => d.barang_id === barangId).reduce((acc, d) => acc + Number(d.qty), 0)
    );
    updateBarang.run(res.stok, res.hpp, res.hargaBeliTerakhir, now, barangId);
    insertMutasi.run(
      barangId,
      now,
      bm.no_transaksi,
      bmId,
      `Pembatalan (VOID) PO: ${reason}`,
      qtySum,
      -qtySum,
      res.hpp,
      res.hpp,
      res.stok,
      now
    );
  }

  return bmId;
});

const createBarangKeluar = db.transaction((payload) => {
  const {
    pelanggan_id,
    tanggal,
    metode_pembayaran = 'TUNAI',
    jumlah_bayar,
    catatan = '',
    items = [],
  } = payload;

  const metode = String(metode_pembayaran || 'TUNAI').toUpperCase();
  if (!['TUNAI', 'TRANSFER', 'QRIS'].includes(metode)) {
    throw new Error('Metode pembayaran tidak valid (pilih TUNAI, TRANSFER, atau QRIS).');
  }

  let pelId = pelanggan_id;
  if (!pelId) {
    const defPel = db.prepare('SELECT id FROM pelanggan WHERE is_default = 1 LIMIT 1').get();
    if (!defPel) throw new Error('Pelanggan default "Umum" tidak ditemukan.');
    pelId = defPel.id;
  }
  const pelanggan = db.prepare('SELECT * FROM pelanggan WHERE id = ?').get(pelId);
  if (!pelanggan) throw new Error('Pelanggan tidak ditemukan.');
  if (!pelanggan.aktif) throw new Error(`Pelanggan "${pelanggan.nama}" berstatus nonaktif.`);

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Keranjang penjualan tidak boleh kosong.');
  }

  // Merge duplicate barang_id entries cleanly & validate stock
  const qtyByBarang = new Map();
  for (const rawLine of items) {
    const barangId = Number(rawLine.barang_id);
    const qty = round2(rawLine.qty);
    if (!Number.isFinite(barangId) || barangId <= 0 || !Number.isFinite(qty) || qty <= 0) {
      throw new Error('Item dan jumlah (> 0) harus valid.');
    }
    qtyByBarang.set(barangId, round2((qtyByBarang.get(barangId) || 0) + qty));
  }

  const lines = [];
  let grandTotal = 0;
  let grandHpp = 0;
  let grandLaba = 0;

  for (const [barangId, qty] of qtyByBarang.entries()) {
    const barang = db
      .prepare(
        `SELECT b.*, s.nama AS satuan_nama, s.singkatan AS satuan_singkatan
         FROM barang b JOIN satuan s ON s.id = b.satuan_id
         WHERE b.id = ?`
      )
      .get(barangId);
    if (!barang) throw new Error(`Barang ID ${barangId} tidak ditemukan.`);
    if (!barang.aktif) throw new Error(`Barang "${barang.nama}" berstatus nonaktif.`);
    if (qty > barang.stok) {
      throw new Error(
        `Stok "${barang.nama}" tidak mencukupi (tersedia: ${barang.stok} ${barang.satuan_singkatan || barang.satuan_nama}, diminta: ${qty}).`
      );
    }

    // PRD F-OUT-03: Harga jual strictly from master barang, cannot be overridden
    const hargaJual = round2(barang.harga_jual);
    const hppSnapshot = round2(barang.hpp);
    const pendapatan = round2(qty * hargaJual);
    const totalHpp = round2(qty * hppSnapshot);
    const laba = round2(pendapatan - totalHpp);
    const marginPersen = pendapatan > 0 ? round2((laba / pendapatan) * 100) : 0;

    grandTotal = round2(grandTotal + pendapatan);
    grandHpp = round2(grandHpp + totalHpp);
    grandLaba = round2(grandLaba + laba);

    lines.push({
      barang,
      qty,
      hargaJual,
      hppSnapshot,
      pendapatan,
      totalHpp,
      laba,
      marginPersen,
    });
  }

  const grandMargin = grandTotal > 0 ? round2((grandLaba / grandTotal) * 100) : 0;

  let bayar = round2(jumlah_bayar);
  let kembalian = 0;
  if (metode === 'TUNAI') {
    if (!Number.isFinite(bayar) || bayar < grandTotal) {
      throw new Error(`Jumlah bayar tunai kurang dari total transaksi (${grandTotal}).`);
    }
    kembalian = round2(bayar - grandTotal);
  } else {
    bayar = grandTotal;
    kembalian = 0;
  }

  const tgl = normalizeDateTime(tanggal);
  const now = nowWIB();
  const noTransaksi = generateNoTransaksi('BK', 'barang_keluar', tgl);

  const info = db
    .prepare(
      `INSERT INTO barang_keluar
       (no_transaksi, tanggal, pelanggan_id, metode_pembayaran, total, total_hpp, total_laba, margin_persen, jumlah_bayar, kembalian, catatan, status, cetak_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SELESAI', 0, ?)`
    )
    .run(
      noTransaksi,
      tgl,
      pelanggan.id,
      metode,
      grandTotal,
      grandHpp,
      grandLaba,
      grandMargin,
      bayar,
      kembalian,
      catatan.trim(),
      now
    );

  const bkId = info.lastInsertRowid;
  const insertDetail = db.prepare(
    `INSERT INTO barang_keluar_detail
     (barang_keluar_id, barang_id, nama_barang_snapshot, satuan_snapshot, qty, harga_jual, hpp_snapshot, pendapatan, total_hpp, laba, margin_persen)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const updateBarang = db.prepare(`UPDATE barang SET stok = ?, updated_at = ? WHERE id = ?`);
  const insertMutasi = db.prepare(
    `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, referensi_id, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
     VALUES (?, ?, 'KELUAR', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`
  );

  for (const line of lines) {
    const newStok = round2(line.barang.stok - line.qty);
    insertDetail.run(
      bkId,
      line.barang.id,
      line.barang.nama,
      line.barang.satuan_singkatan || line.barang.satuan_nama,
      line.qty,
      line.hargaJual,
      line.hppSnapshot,
      line.pendapatan,
      line.totalHpp,
      line.laba,
      line.marginPersen
    );
    updateBarang.run(newStok, now, line.barang.id);
    insertMutasi.run(
      line.barang.id,
      tgl,
      noTransaksi,
      bkId,
      `Penjualan ke ${pelanggan.nama} (${metode})`,
      line.qty,
      -line.qty,
      line.hargaJual,
      line.hppSnapshot,
      newStok,
      now
    );
  }

  return bkId;
});

const voidBarangKeluar = db.transaction((bkId, alasan) => {
  const reason = String(alasan || '').trim();
  if (!reason) throw new Error('Alasan pembatalan wajib diisi.');

  const bk = db.prepare('SELECT * FROM barang_keluar WHERE id = ?').get(bkId);
  if (!bk) throw new Error('Transaksi barang keluar tidak ditemukan.');
  if (bk.status === 'BATAL') throw new Error('Transaksi ini sudah dibatalkan sebelumnya.');

  const details = db
    .prepare('SELECT * FROM barang_keluar_detail WHERE barang_keluar_id = ?')
    .all(bkId);

  const now = nowWIB();
  db.prepare(
    `UPDATE barang_keluar SET status = 'BATAL', alasan_batal = ?, dibatalkan_pada = ? WHERE id = ?`
  ).run(reason, now, bkId);

  const updateBarang = db.prepare(`UPDATE barang SET stok = ?, updated_at = ? WHERE id = ?`);
  const insertMutasi = db.prepare(
    `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, referensi_id, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
     VALUES (?, ?, 'VOID_KELUAR', ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
  );

  for (const d of details) {
    const barang = db.prepare('SELECT * FROM barang WHERE id = ?').get(d.barang_id);
    const newStok = round2(barang.stok + Number(d.qty));
    updateBarang.run(newStok, now, barang.id);
    insertMutasi.run(
      barang.id,
      now,
      bk.no_transaksi,
      bkId,
      `Pembatalan (VOID) Penjualan: ${reason}`,
      Number(d.qty),
      Number(d.qty),
      Number(d.harga_jual),
      barang.hpp,
      newStok,
      now
    );
  }

  return bkId;
});

const saveStockOpname = db.transaction((payload) => {
  const { id, tanggal, kategori_id = null, catatan = '', items = [], finalize = false } = payload;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Daftar barang stock opname tidak boleh kosong.');
  }

  const now = nowWIB();
  const tgl = normalizeDateTime(tanggal);

  let soId = id ? Number(id) : null;
  let noTransaksi;

  if (soId) {
    const existing = db.prepare('SELECT * FROM stock_opname WHERE id = ?').get(soId);
    if (!existing) throw new Error('Sesi stock opname tidak ditemukan.');
    if (existing.status === 'FINAL') {
      throw new Error('Sesi stock opname yang sudah difinalisasi tidak dapat diubah.');
    }
    noTransaksi = existing.no_transaksi;
    db.prepare('DELETE FROM stock_opname_detail WHERE stock_opname_id = ?').run(soId);
  } else {
    noTransaksi = generateNoTransaksi('SO', 'stock_opname', tgl);
    const info = db
      .prepare(
        `INSERT INTO stock_opname (no_transaksi, tanggal, kategori_id, catatan, status, total_selisih_nilai, kerugian_persediaan, created_at)
         VALUES (?, ?, ?, ?, 'DRAFT', 0, 0, ?)`
      )
      .run(noTransaksi, tgl, kategori_id || null, catatan.trim(), now);
    soId = info.lastInsertRowid;
  }

  let totalSelisihNilai = 0;
  let kerugianPersediaan = 0;

  const seenBarangIds = new Set();
  const prepared = items.map((line) => {
    const barangId = Number(line.barang_id);
    if (!Number.isFinite(barangId) || barangId <= 0) {
      throw new Error('ID barang pada stock opname tidak valid.');
    }
    if (seenBarangIds.has(barangId)) {
      throw new Error('Terdapat barang duplikat dalam satu sesi stock opname.');
    }
    seenBarangIds.add(barangId);
    const barang = db.prepare('SELECT * FROM barang WHERE id = ?').get(barangId);
    if (!barang) throw new Error(`Barang ID ${line.barang_id} tidak ditemukan.`);
    const stokSistem = round2(barang.stok);
    const stokFisik = round2(line.stok_fisik);
    if (!Number.isFinite(stokFisik) || stokFisik < 0) {
      throw new Error(`Stok fisik untuk "${barang.nama}" harus berupa angka valid (>= 0).`);
    }
    const selisih = round2(stokFisik - stokSistem);
    const hppSaatItu = round2(barang.hpp);
    const nilaiSelisih = round2(selisih * hppSaatItu);
    const alasan = String(line.alasan || '').trim();
    const lineCatatan = String(line.catatan || '').trim();

    if (finalize && selisih !== 0 && !alasan) {
      throw new Error(`Alasan selisih wajib diisi untuk barang "${barang.nama}" (selisih ${selisih}).`);
    }

    totalSelisihNilai = round2(totalSelisihNilai + nilaiSelisih);
    if (nilaiSelisih < 0) {
      kerugianPersediaan = round2(kerugianPersediaan + Math.abs(nilaiSelisih));
    }

    return {
      barang,
      stokSistem,
      stokFisik,
      selisih,
      hppSaatItu,
      nilaiSelisih,
      alasan,
      lineCatatan,
    };
  });

  const insertDetail = db.prepare(
    `INSERT INTO stock_opname_detail
     (stock_opname_id, barang_id, stok_sistem, stok_fisik, selisih, hpp_saat_itu, nilai_selisih, alasan, catatan)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const p of prepared) {
    insertDetail.run(
      soId,
      p.barang.id,
      p.stokSistem,
      p.stokFisik,
      p.selisih,
      p.hppSaatItu,
      p.nilaiSelisih,
      p.alasan,
      p.lineCatatan
    );
  }

  if (finalize) {
    const updateBarang = db.prepare(`UPDATE barang SET stok = ?, updated_at = ? WHERE id = ?`);
    const insertMutasi = db.prepare(
      `INSERT INTO mutasi_stok (barang_id, tanggal, jenis, referensi_no, referensi_id, keterangan, qty_masuk, qty_keluar, qty_delta, harga_satuan, hpp_setelah, saldo_setelah, created_at)
       VALUES (?, ?, 'PENYESUAIAN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const p of prepared) {
      if (p.selisih !== 0) {
        updateBarang.run(p.stokFisik, now, p.barang.id);
        insertMutasi.run(
          p.barang.id,
          tgl,
          noTransaksi,
          soId,
          `Stock Opname (${p.alasan})${p.lineCatatan ? ` - ${p.lineCatatan}` : ''}`,
          p.selisih > 0 ? p.selisih : 0,
          p.selisih < 0 ? Math.abs(p.selisih) : 0,
          p.selisih,
          p.hppSaatItu,
          p.hppSaatItu,
          p.stokFisik,
          now
        );
      }
    }

    db.prepare(
      `UPDATE stock_opname
       SET tanggal = ?, kategori_id = ?, catatan = ?, status = 'FINAL', total_selisih_nilai = ?, kerugian_persediaan = ?, finalized_at = ?
       WHERE id = ?`
    ).run(tgl, kategori_id || null, catatan.trim(), totalSelisihNilai, kerugianPersediaan, now, soId);
  } else {
    db.prepare(
      `UPDATE stock_opname
       SET tanggal = ?, kategori_id = ?, catatan = ?, status = 'DRAFT', total_selisih_nilai = ?, kerugian_persediaan = ?
       WHERE id = ?`
    ).run(tgl, kategori_id || null, catatan.trim(), totalSelisihNilai, kerugianPersediaan, soId);
  }

  return soId;
});

module.exports = {
  round2,
  nowWIB,
  todayWIB,
  normalizeDateTime,
  generateNoTransaksi,
  generateKodeBarang,
  barangHasTransactions,
  calcWeightedAvgHpp,
  replayBarangStockAndHpp,
  createBarangMasuk,
  voidBarangMasuk,
  createBarangKeluar,
  voidBarangKeluar,
  saveStockOpname,
};
