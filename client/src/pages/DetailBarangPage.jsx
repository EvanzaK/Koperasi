import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { apiRequest, downloadFile } from '../lib/api';
import { formatRp, formatNum, formatPercent, formatDateTimeID } from '../lib/format';
import Modal from '../components/Modal';

export default function DetailBarangPage() {
  const { id } = useParams();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('mutasi');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [jenis, setJenis] = useState('');

  // Modal Ubah Harga
  const [priceModal, setPriceModal] = useState(false);
  const [hargaBaru, setHargaBaru] = useState('');
  const [alasanHarga, setAlasanHarga] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      if (jenis) qs.set('jenis', jenis);
      const data = await apiRequest(`/barang/${id}?${qs.toString()}`);
      setItem(data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [id, from, to, jenis]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleUbahHarga = async (e) => {
    e.preventDefault();
    setSavingPrice(true);
    setErr('');
    try {
      await apiRequest(`/barang/${id}/ubah-harga`, {
        method: 'POST',
        body: { harga_baru: Number(hargaBaru), alasan: alasanHarga },
      });
      setPriceModal(false);
      setToast('Harga jual berhasil diperbarui dan dicatat pada riwayat.');
      setTimeout(() => setToast(''), 3000);
      loadDetail();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSavingPrice(false);
    }
  };

  if (loading || !item) {
    return (
      <div className="py-16 text-center text-text-muted text-sm">
        {err || 'Memuat detail barang & kartu stok...'}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header (Stitch 11) */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-text-muted mb-1">
            <Link to="/barang" className="text-primary hover:underline">
              Katalog Barang
            </Link>
            <span>/</span>
            <span className="font-code-num">{item.kode}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-text-primary">{item.nama}</h1>
            <span className="bg-surface-container text-secondary font-code-num text-xs font-bold px-2 py-0.5 rounded">
              {item.kode}
            </span>
            {item.status_stok === 'HABIS' && (
              <span className="bg-stat-red text-white text-xs font-bold px-2 py-0.5 rounded uppercase">
                Stok Habis
              </span>
            )}
            {item.status_stok === 'MENIPIS' && (
              <span className="bg-badge-warning-bg text-badge-warning-text text-xs font-bold px-2 py-0.5 rounded uppercase">
                Stok Menipis
              </span>
            )}
            {item.margin_negatif && (
              <span className="bg-badge-danger-bg text-badge-danger-text text-xs font-bold px-2 py-0.5 rounded uppercase">
                Margin Negatif!
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted mt-1">
            Kategori: <strong>{item.kategori_nama}</strong> &bull; Satuan Tunggal:{' '}
            <strong>
              {item.satuan_nama} ({item.satuan_singkatan})
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button type="button" onClick={() => window.print()} className="btn-secondary text-xs">
            <span className="material-symbols-outlined text-[16px]">print</span>
            Cetak Kartu Stok
          </button>
          <button
            type="button"
            onClick={() => {
              setHargaBaru(String(item.harga_jual));
              setAlasanHarga('');
              setErr('');
              setPriceModal(true);
            }}
            className="btn-primary text-xs"
          >
            <span className="material-symbols-outlined text-[16px]">price_change</span>
            Ubah Harga Jual
          </button>
        </div>
      </div>

      {toast && (
        <div className="bg-stat-green/15 border border-stat-green/30 text-tertiary px-4 py-2 rounded text-xs font-semibold">
          {toast}
        </div>
      )}

      {/* Financial & Stock KPI Cards (PRD F-DTL-01..05) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="card-enterprise p-3.5 border-t-4 border-t-stat-blue">
          <div className="text-[11px] font-bold uppercase text-text-muted">Stok Saat Ini</div>
          <div
            className={`text-2xl font-bold font-code-num mt-1 ${
              item.status_stok === 'HABIS'
                ? 'text-stat-red'
                : item.status_stok === 'MENIPIS'
                ? 'text-stat-orange'
                : 'text-text-primary'
            }`}
          >
            {formatNum(item.stok)}{' '}
            <span className="text-sm font-normal text-text-muted">{item.satuan_singkatan}</span>
          </div>
          <div className="text-xs text-text-muted mt-1">
            Stok Minimum: <strong className="font-code-num">{formatNum(item.stok_minimum)}</strong>
          </div>
        </div>

        <div className="card-enterprise p-3.5 border-t-4 border-t-secondary">
          <div className="text-[11px] font-bold uppercase text-text-muted">HPP Rata-rata</div>
          <div className="text-xl font-bold font-code-num text-text-primary mt-1">
            {formatRp(item.hpp)}
          </div>
          <div className="text-xs text-text-muted mt-1">
            Beli Terakhir: <strong className="font-code-num">{formatRp(item.harga_beli_terakhir)}</strong>
          </div>
        </div>

        <div className="card-enterprise p-3.5 border-t-4 border-t-primary">
          <div className="text-[11px] font-bold uppercase text-text-muted">Harga Jual Berlaku</div>
          <div className="text-xl font-bold font-code-num text-primary mt-1">
            {formatRp(item.harga_jual)}
          </div>
          <div className="text-xs text-text-muted mt-1">Harga tetap di kasir (F-OUT-03)</div>
        </div>

        <div className="card-enterprise p-3.5 border-t-4 border-t-stat-green">
          <div className="text-[11px] font-bold uppercase text-text-muted">Est. Laba &amp; Margin</div>
          <div
            className={`text-xl font-bold font-code-num mt-1 ${
              item.margin_negatif ? 'text-stat-red' : 'text-stat-green'
            }`}
          >
            {formatRp(item.laba_unit)}
          </div>
          <div className="text-xs text-text-muted mt-1 font-code-num">
            Margin <strong>{formatPercent(item.margin_persen)}</strong> &bull; Markup{' '}
            <strong>{formatPercent(item.markup_persen)}</strong>
          </div>
        </div>

        <div className="card-enterprise p-3.5 border-t-4 border-t-stat-cyan">
          <div className="text-[11px] font-bold uppercase text-text-muted">Nilai Persediaan</div>
          <div className="text-xl font-bold font-code-num text-stat-blue mt-1">
            {formatRp(item.nilai_persediaan)}
          </div>
          <div className="text-xs text-text-muted mt-1">Stok &times; HPP Rata-rata</div>
        </div>
      </div>

      {/* Tabs (Stitch 11) */}
      <div className="card-enterprise overflow-hidden">
        <div className="flex flex-wrap items-center gap-1 px-4 pt-3 border-b border-border-neutral bg-canvas-bg no-print">
          <button
            type="button"
            onClick={() => setTab('mutasi')}
            className={`px-4 py-2 text-xs font-bold rounded-t border-t border-x flex items-center gap-1.5 ${
              tab === 'mutasi'
                ? 'bg-white text-primary border-border-neutral -mb-px'
                : 'bg-transparent border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">receipt_long</span>
            Kartu Mutasi Riwayat Stok ({item.mutasi.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('harga')}
            className={`px-4 py-2 text-xs font-bold rounded-t border-t border-x flex items-center gap-1.5 ${
              tab === 'harga'
                ? 'bg-white text-primary border-border-neutral -mb-px'
                : 'bg-transparent border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">price_change</span>
            Riwayat Perubahan Harga Jual ({item.riwayat_harga.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`px-4 py-2 text-xs font-bold rounded-t border-t border-x flex items-center gap-1.5 ${
              tab === 'info'
                ? 'bg-white text-primary border-border-neutral -mb-px'
                : 'bg-transparent border-transparent text-text-muted hover:text-text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">storefront</span>
            Informasi Spesifikasi &amp; Supplier ({item.suppliers.length})
          </button>
        </div>

        {/* Tab 1: Kartu Mutasi Stok */}
        {tab === 'mutasi' && (
          <div>
            <div className="p-3.5 border-b border-border-neutral flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  className="input-enterprise w-36"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
                <span className="text-xs text-text-muted">s/d</span>
                <input
                  type="date"
                  className="input-enterprise w-36"
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
                <select
                  className="input-enterprise w-40"
                  value={jenis}
                  onChange={(e) => setJenis(e.target.value)}
                >
                  <option value="">Semua Jenis</option>
                  <option value="MASUK">Barang Masuk</option>
                  <option value="KELUAR">Barang Keluar</option>
                  <option value="PENYESUAIAN">Penyesuaian Opname</option>
                  <option value="VOID_MASUK">Void Masuk</option>
                  <option value="VOID_KELUAR">Void Keluar</option>
                  <option value="STOK_AWAL">Stok Awal</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    '/laporan/export-excel',
                    {
                      type: 'kartu-stok',
                      barang_id: item.id,
                      from: from || '2020-01-01',
                      to: to || '2099-12-31',
                    },
                    `kartu-stok-${item.kode}.xlsx`
                  ).catch((e) => setErr(e.message))
                }
                className="btn-secondary text-xs"
              >
                <span className="material-symbols-outlined text-[16px] text-stat-green">table_view</span>
                Export Excel
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase tracking-wider border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left">Tanggal &amp; Waktu</th>
                    <th className="py-2.5 px-3 text-left">No. Bukti</th>
                    <th className="py-2.5 px-3 text-center">Jenis</th>
                    <th className="py-2.5 px-3 text-left">Keterangan</th>
                    <th className="py-2.5 px-3 text-right">Harga / HPP</th>
                    <th className="py-2.5 px-3 text-right text-stat-green">Masuk (+)</th>
                    <th className="py-2.5 px-3 text-right text-stat-red">Keluar (-)</th>
                    <th className="py-2.5 px-3 text-right">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {item.mutasi.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-xs text-text-muted">
                        Belum ada mutasi stok pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    item.mutasi.map((m) => (
                      <tr key={m.id} className="hover:bg-surface-container-low/50">
                        <td className="py-2.5 px-3 font-code-num text-xs text-text-muted whitespace-nowrap">
                          {formatDateTimeID(m.tanggal)}
                        </td>
                        <td className="py-2.5 px-3 font-code-num text-xs font-semibold text-primary">
                          {m.referensi_no || '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              m.jenis === 'MASUK' || m.jenis === 'STOK_AWAL'
                                ? 'bg-stat-green/15 text-stat-green'
                                : m.jenis === 'KELUAR'
                                ? 'bg-stat-purple/15 text-stat-purple'
                                : m.jenis.startsWith('VOID')
                                ? 'bg-badge-danger-bg text-badge-danger-text'
                                : 'bg-badge-warning-bg text-badge-warning-text'
                            }`}
                          >
                            {m.jenis.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-text-primary">{m.keterangan}</td>
                        <td className="py-2.5 px-3 text-right font-code-num text-xs">
                          <div>{formatRp(m.harga_satuan)}</div>
                          <div className="text-[10px] text-text-muted">HPP: {formatRp(m.hpp_setelah)}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                          {m.qty_masuk > 0 ? `+${formatNum(m.qty_masuk)}` : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-red">
                          {m.qty_keluar > 0 ? `-${formatNum(m.qty_keluar)}` : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-text-primary">
                          {formatNum(m.saldo_setelah)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Riwayat Perubahan Harga Jual */}
        {tab === 'harga' && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase tracking-wider border-b-2 border-border-neutral">
                  <th className="py-2.5 px-3 text-left">Tanggal Efektif</th>
                  <th className="py-2.5 px-3 text-right">Harga Jual Lama</th>
                  <th className="py-2.5 px-3 text-right">Harga Jual Baru</th>
                  <th className="py-2.5 px-3 text-right">HPP Saat Itu</th>
                  <th className="py-2.5 px-3 text-right">Margin (%)</th>
                  <th className="py-2.5 px-3 text-left">Alasan / Catatan</th>
                  <th className="py-2.5 px-3 text-left">Diubah Oleh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {item.riwayat_harga.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-text-muted">
                      Belum ada riwayat perubahan harga jual untuk barang ini.
                    </td>
                  </tr>
                ) : (
                  item.riwayat_harga.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-container-low/50">
                      <td className="py-2.5 px-3 font-code-num text-xs">
                        {formatDateTimeID(r.tanggal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                        {formatRp(r.harga_lama)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold text-primary">
                        {formatRp(r.harga_baru)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                        {formatRp(r.hpp_saat_itu)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                        {formatPercent(r.margin_persen)}
                      </td>
                      <td className="py-2.5 px-3 text-xs">{r.alasan || '-'}</td>
                      <td className="py-2.5 px-3 text-xs text-text-muted">{r.diubah_oleh}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 3: Info & Supplier */}
        {tab === 'info' && (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-border-neutral rounded p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                <span className="material-symbols-outlined text-primary text-[18px]">info</span>
                Spesifikasi Produk Koperasi
              </h3>
              <dl className="grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-text-muted">Kode Barang</dt>
                <dd className="font-code-num font-semibold">{item.kode}</dd>
                <dt className="text-text-muted">Kategori</dt>
                <dd className="font-semibold">{item.kategori_nama}</dd>
                <dt className="text-text-muted">Satuan Tunggal</dt>
                <dd className="font-semibold">
                  {item.satuan_nama} ({item.satuan_singkatan})
                </dd>
                <dt className="text-text-muted">Stok Awal</dt>
                <dd className="font-code-num">
                  {formatNum(item.stok_awal)} (HPP awal {formatRp(item.hpp_awal)})
                </dd>
                <dt className="text-text-muted">Status Barang</dt>
                <dd>{item.aktif ? 'Aktif' : 'Nonaktif'}</dd>
                <dt className="text-text-muted">Catatan</dt>
                <dd>{item.catatan || '-'}</dd>
              </dl>
            </div>

            <div className="border border-border-neutral rounded p-4 space-y-2.5">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                <span className="material-symbols-outlined text-stat-blue text-[18px]">
                  local_shipping
                </span>
                Riwayat Supplier Pemasok
              </h3>
              {item.suppliers.length === 0 ? (
                <p className="text-xs text-text-muted">Belum ada transaksi pembelian (PO) untuk barang ini.</p>
              ) : (
                <div className="space-y-2">
                  {item.suppliers.map((s) => (
                    <div
                      key={s.id}
                      className="p-2.5 rounded bg-canvas-bg border border-border-neutral text-xs flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-text-primary">{s.nama}</div>
                        <div className="text-text-muted">{s.telepon || '-'}</div>
                      </div>
                      <div className="text-right font-code-num">
                        <div className="font-bold text-primary">{formatRp(s.harga_beli_terakhir)}</div>
                        <div className="text-[10px] text-text-muted">{s.frekuensi_po}x PO</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Ubah Harga Jual */}
      <Modal
        open={priceModal}
        onClose={() => setPriceModal(false)}
        title={`Ubah Harga Jual — ${item.nama}`}
        subtitle={`HPP saat ini: ${formatRp(item.hpp)} | Harga jual lama: ${formatRp(item.harga_jual)}`}
        maxWidth="max-w-md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPriceModal(false)}>
              Batal
            </button>
            <button type="submit" form="ubah-harga-form" disabled={savingPrice} className="btn-primary">
              {savingPrice ? 'Menyimpan...' : 'Simpan Harga Baru'}
            </button>
          </>
        }
      >
        {err && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {err}
          </div>
        )}
        <form id="ubah-harga-form" onSubmit={handleUbahHarga} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Harga Jual Baru (Rp) *
            </label>
            <input
              type="number"
              min="0"
              step="1"
              className="input-enterprise font-code-num font-bold text-base"
              value={hargaBaru}
              onChange={(e) => setHargaBaru(e.target.value)}
              required
              autoFocus
            />
          </div>
          {Number(hargaBaru) > 0 && Number(hargaBaru) < item.hpp && (
            <div className="p-2.5 rounded bg-badge-warning-bg text-badge-warning-text text-xs font-semibold">
              Peringatan: Harga jual baru ({formatRp(hargaBaru)}) lebih rendah dari HPP ({formatRp(item.hpp)})!
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Alasan Penyesuaian
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={alasanHarga}
              onChange={(e) => setAlasanHarga(e.target.value)}
              placeholder="Contoh: Kenaikan harga pasar / promo anggota"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
