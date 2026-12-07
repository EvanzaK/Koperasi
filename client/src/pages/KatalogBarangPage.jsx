import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { apiRequest, downloadFile } from '../lib/api';
import { useDebounce } from '../lib/useDebounce';
import { formatRp, formatNum, formatPercent } from '../lib/format';
import Modal from '../components/Modal';

export default function KatalogBarangPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const searchInputRef = useRef(null);

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [kategoriList, setKategoriList] = useState([]);
  const [satuanList, setSatuanList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Filters
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);
  const [kategoriId, setKategoriId] = useState('');
  const [statusStok, setStatusStok] = useState(searchParams.get('status_stok') || 'all');
  const [aktifFilter, setAktifFilter] = useState('all');
  const [sort, setSort] = useState('nama');
  const [order, setOrder] = useState('asc');

  useEffect(() => {
    const paramStatus = searchParams.get('status_stok');
    if (paramStatus) {
      setStatusStok(paramStatus);
    }
  }, [searchParams]);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    kode: '',
    nama: '',
    kategori_id: '',
    satuan_id: '',
    harga_jual: '',
    harga_beli_awal: '',
    stok_awal: '0',
    stok_minimum: '5',
    catatan: '',
    alasan_harga: '',
  });

  useEffect(() => {
    Promise.all([apiRequest('/master/kategori'), apiRequest('/master/satuan')]).then(([k, s]) => {
      setKategoriList(k);
      setSatuanList(s);
    });
  }, []);

  // Shortcut [F2] focus search (DESIGN.md #4 & Stitch 06)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadBarang = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedQ) qs.set('q', debouncedQ);
      if (kategoriId) qs.set('kategori_id', kategoriId);
      if (statusStok !== 'all') qs.set('status_stok', statusStok);
      if (aktifFilter !== 'all') qs.set('aktif', aktifFilter);
      qs.set('sort', sort);
      qs.set('order', order);
      const data = await apiRequest(`/barang?${qs.toString()}`);
      setItems(data.items || []);
      setSummary(data.summary || null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, kategoriId, statusStok, aktifFilter, sort, order]);

  useEffect(() => {
    loadBarang();
  }, [loadBarang]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const resetFilters = () => {
    setQ('');
    setKategoriId('');
    setStatusStok('all');
    setAktifFilter('all');
    setSort('nama');
    setOrder('asc');
    setSearchParams({});
  };

  const openAdd = async () => {
    setEditItem(null);
    setFormError('');
    let nextKode = '';
    try {
      const res = await apiRequest('/barang/next-code');
      nextKode = res.kode;
    } catch {
      nextKode = '';
    }
    setForm({
      kode: nextKode,
      nama: '',
      kategori_id: kategoriList[0]?.id ? String(kategoriList[0].id) : '',
      satuan_id: satuanList[0]?.id ? String(satuanList[0].id) : '',
      harga_jual: '',
      harga_beli_awal: '',
      stok_awal: '0',
      stok_minimum: '5',
      catatan: '',
      alasan_harga: '',
    });
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditItem(item);
    setFormError('');
    setForm({
      kode: item.kode,
      nama: item.nama,
      kategori_id: String(item.kategori_id),
      satuan_id: String(item.satuan_id),
      harga_jual: String(item.harga_jual),
      harga_beli_awal: String(item.hpp),
      stok_awal: String(item.stok),
      stok_minimum: String(item.stok_minimum),
      catatan: item.catatan || '',
      alasan_harga: '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      if (editItem) {
        await apiRequest(`/barang/${editItem.id}`, {
          method: 'PUT',
          body: {
            kode: form.kode,
            nama: form.nama,
            kategori_id: Number(form.kategori_id),
            satuan_id: Number(form.satuan_id),
            harga_jual: Number(form.harga_jual),
            stok_minimum: Number(form.stok_minimum),
            catatan: form.catatan,
            alasan_harga: form.alasan_harga || 'Pembaruan master barang',
          },
        });
        showToast(`Barang "${form.nama}" berhasil diperbarui.`);
      } else {
        await apiRequest('/barang', {
          method: 'POST',
          body: {
            kode: form.kode,
            nama: form.nama,
            kategori_id: Number(form.kategori_id),
            satuan_id: Number(form.satuan_id),
            harga_jual: Number(form.harga_jual),
            harga_beli_awal: Number(form.harga_beli_awal || 0),
            stok_awal: Number(form.stok_awal || 0),
            stok_minimum: Number(form.stok_minimum || 0),
            catatan: form.catatan,
          },
        });
        showToast(`Barang "${form.nama}" berhasil ditambahkan.`);
      }
      setModalOpen(false);
      loadBarang();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAktif = async (item) => {
    try {
      await apiRequest(`/barang/${item.id}/aktif`, { method: 'PATCH' });
      showToast(`Status "${item.nama}" berhasil diubah.`);
      loadBarang();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus permanen barang "${item.nama}"?`)) return;
    try {
      await apiRequest(`/barang/${item.id}`, { method: 'DELETE' });
      showToast(`Barang "${item.nama}" berhasil dihapus.`);
      loadBarang();
    } catch (err) {
      setError(err.message);
    }
  };

  const previewHpp = Number(form.harga_beli_awal || 0);
  const previewJual = Number(form.harga_jual || 0);
  const previewMargin = previewJual > 0 ? ((previewJual - previewHpp) / previewJual) * 100 : 0;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Katalog &amp; Master Data Barang</h1>
          <p className="text-xs text-text-muted">
            Daftar persediaan tanpa foto — pantau HPP rata-rata, harga jual, estimasi margin, dan stok minimum.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                '/laporan/export-excel',
                { type: 'katalog', kategori_id: kategoriId },
                'katalog-barang.xlsx'
              ).catch((e) => setError(e.message))
            }
            className="btn-secondary text-xs"
          >
            <span className="material-symbols-outlined text-[16px] text-stat-green">table_view</span>
            Excel (.xlsx)
          </button>
          <button type="button" onClick={() => window.print()} className="btn-secondary text-xs">
            <span className="material-symbols-outlined text-[16px] text-stat-red">picture_as_pdf</span>
            Cetak / PDF
          </button>
          <button type="button" onClick={openAdd} className="btn-primary text-xs">
            <span className="material-symbols-outlined text-[16px]">add</span>
            Tambah Barang Baru
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="card-enterprise p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase text-text-muted">Total Item</div>
              <div className="text-lg font-bold font-code-num text-text-primary">{summary.total}</div>
            </div>
            <span className="material-symbols-outlined text-stat-blue text-[28px] opacity-60">inventory_2</span>
          </div>
          <div className="card-enterprise p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase text-text-muted">Stok Menipis / Habis</div>
              <div className="text-lg font-bold font-code-num text-stat-red">
                {summary.stok_kritis}{' '}
                <span className="text-xs font-normal text-text-muted">({summary.stok_habis} habis)</span>
              </div>
            </div>
            <span className="material-symbols-outlined text-stat-orange text-[28px] opacity-70">warning</span>
          </div>
          <div className="card-enterprise p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase text-text-muted">Margin Negatif</div>
              <div className="text-lg font-bold font-code-num text-stat-orange">
                {summary.margin_negatif}
              </div>
            </div>
            <span className="material-symbols-outlined text-stat-red text-[28px] opacity-60">trending_down</span>
          </div>
          <div className="card-enterprise p-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase text-text-muted">Nilai Persediaan</div>
              <div className="text-base font-bold font-code-num text-stat-green">
                {formatRp(summary.total_nilai_persediaan)}
              </div>
            </div>
            <span className="material-symbols-outlined text-stat-green text-[28px] opacity-60">
              account_balance_wallet
            </span>
          </div>
        </div>
      )}

      {toast && (
        <div className="bg-stat-green/15 border border-stat-green/30 text-tertiary px-4 py-2 rounded text-xs font-semibold">
          {toast}
        </div>
      )}
      {error && (
        <div className="bg-badge-danger-bg border border-stat-red/30 text-badge-danger-text px-4 py-2 rounded text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Filter Bar + Table */}
      <div className="card-enterprise overflow-hidden">
        <div className="p-3.5 border-b border-border-neutral bg-surface-white grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center no-print">
          <div className="md:col-span-4 relative">
            <span className="material-symbols-outlined text-[18px] text-text-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              ref={searchInputRef}
              type="text"
              className="input-enterprise pl-9"
              placeholder="Cari berdasarkan kode atau nama barang... [F2]"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <select
              className="input-enterprise"
              value={kategoriId}
              onChange={(e) => setKategoriId(e.target.value)}
            >
              <option value="">Semua Kategori</option>
              {kategoriList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.nama}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              className="input-enterprise"
              value={statusStok}
              onChange={(e) => setStatusStok(e.target.value)}
            >
              <option value="all">Semua Status Stok</option>
              <option value="kritis">Stok Menipis &amp; Habis</option>
              <option value="menipis">Stok Menipis</option>
              <option value="habis">Stok Habis</option>
              <option value="aman">Stok Aman</option>
              <option value="margin_negatif">Margin Negatif</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <select
              className="input-enterprise"
              value={`${sort}:${order}`}
              onChange={(e) => {
                const [s, o] = e.target.value.split(':');
                setSort(s);
                setOrder(o);
              }}
            >
              <option value="nama:asc">Urut: Nama (A-Z)</option>
              <option value="nama:desc">Urut: Nama (Z-A)</option>
              <option value="stok:asc">Urut: Stok Terendah</option>
              <option value="stok:desc">Urut: Stok Tertinggi</option>
              <option value="margin:desc">Urut: Margin Tertinggi</option>
              <option value="margin:asc">Urut: Margin Terendah</option>
              <option value="kode:asc">Urut: Kode</option>
            </select>
          </div>
          <div className="md:col-span-2 flex items-center gap-1.5">
            <select
              className="input-enterprise"
              value={aktifFilter}
              onChange={(e) => setAktifFilter(e.target.value)}
            >
              <option value="all">Aktif &amp; Nonaktif</option>
              <option value="1">Aktif</option>
              <option value="0">Nonaktif</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-secondary px-2.5"
              title="Reset Filter"
            >
              <span className="material-symbols-outlined text-[18px]">restart_alt</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase tracking-wider border-b-2 border-border-neutral">
                <th className="py-2.5 px-3 text-left w-10">No</th>
                <th className="py-2.5 px-3 text-left">Kode</th>
                <th className="py-2.5 px-3 text-left">Nama Barang</th>
                <th className="py-2.5 px-3 text-left">Kategori</th>
                <th className="py-2.5 px-2 text-center">Satuan</th>
                <th className="py-2.5 px-3 text-right">Stok Fisik</th>
                <th className="py-2.5 px-2 text-right">Min</th>
                <th className="py-2.5 px-3 text-right">HPP Rata2</th>
                <th className="py-2.5 px-3 text-right">Harga Jual</th>
                <th className="py-2.5 px-3 text-right">Est. Margin</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-right no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-text-muted text-xs">
                    Memuat katalog barang...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-8 text-center text-text-muted text-xs">
                    Tidak ada barang yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={`hover:bg-surface-container-low/60 ${
                      !item.aktif ? 'opacity-60 bg-canvas-bg/60' : idx % 2 === 1 ? 'bg-[#fcfcfc]' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-code-num text-xs text-text-muted">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-code-num text-xs font-semibold text-secondary">
                      <Link to={`/barang/${item.id}`} className="hover:text-primary hover:underline">
                        {item.kode}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        to={`/barang/${item.id}`}
                        className="font-semibold text-text-primary hover:text-primary"
                      >
                        {item.nama}
                      </Link>
                      {item.margin_negatif && (
                        <div className="mt-0.5 inline-flex items-center gap-1 bg-badge-warning-bg text-badge-warning-text px-1.5 py-0.5 rounded text-[10px] font-bold ml-1.5">
                          <span className="material-symbols-outlined text-[12px] text-stat-red">
                            warning
                          </span>
                          Margin Negatif
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-text-muted">{item.kategori_nama}</td>
                    <td className="py-2.5 px-2 text-center text-xs font-code-num">
                      {item.satuan_singkatan || item.satuan_nama}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-code-num font-bold ${
                        item.status_stok === 'HABIS'
                          ? 'text-stat-red'
                          : item.status_stok === 'MENIPIS'
                          ? 'text-stat-orange'
                          : 'text-text-primary'
                      }`}
                    >
                      {formatNum(item.stok)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-code-num text-xs text-text-muted">
                      {formatNum(item.stok_minimum)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num text-xs text-text-muted">
                      {formatRp(item.hpp)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num font-semibold text-text-primary">
                      {formatRp(item.harga_jual)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          item.margin_negatif
                            ? 'bg-badge-danger-bg text-badge-danger-text'
                            : item.margin_persen < 10
                            ? 'bg-badge-warning-bg text-badge-warning-text'
                            : 'bg-stat-green/10 text-stat-green'
                        }`}
                      >
                        {formatPercent(item.margin_persen)}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {!item.aktif ? (
                        <span className="bg-surface-container text-text-muted px-2 py-0.5 rounded text-[11px] font-bold uppercase">
                          Nonaktif
                        </span>
                      ) : item.status_stok === 'HABIS' ? (
                        <span className="bg-stat-red text-white px-2 py-0.5 rounded text-[11px] font-bold uppercase">
                          Habis
                        </span>
                      ) : item.status_stok === 'MENIPIS' ? (
                        <span className="bg-badge-warning-bg text-badge-warning-text px-2 py-0.5 rounded text-[11px] font-bold uppercase">
                          Menipis
                        </span>
                      ) : (
                        <span className="bg-stat-green/15 text-stat-green px-2 py-0.5 rounded text-[11px] font-bold uppercase">
                          Aman
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/barang/${item.id}`)}
                          className="p-1.5 rounded text-stat-blue hover:bg-stat-blue/10"
                          title="Detail & Kartu Stok"
                        >
                          <span className="material-symbols-outlined text-[18px]">visibility</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="p-1.5 rounded text-primary hover:bg-primary/10"
                          title="Edit Barang"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleAktif(item)}
                          className="p-1.5 rounded text-stat-orange hover:bg-stat-orange/10"
                          title={item.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                        >
                          <span className="material-symbols-outlined text-[18px]">
                            {item.aktif ? 'block' : 'check_circle'}
                          </span>
                        </button>
                        {!item.has_transactions && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded text-stat-red hover:bg-stat-red/10"
                            title="Hapus Barang"
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Barang */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editItem ? `Edit Barang — ${editItem.kode}` : 'Tambah Barang Baru'}
        subtitle="Satuan tunggal berlaku untuk pembelian, stok, penjualan, dan stock opname."
        maxWidth="max-w-xl"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="barang-form" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : 'Simpan Barang'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {formError}
          </div>
        )}

        <form id="barang-form" onSubmit={handleSave} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Kode Barang *
              </label>
              <input
                type="text"
                className="input-enterprise font-code-num"
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value })}
                placeholder="BRG-0001"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Nama Barang *
              </label>
              <input
                type="text"
                className="input-enterprise"
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                placeholder="Contoh: Minyak Goreng Kita 2L"
                required
                autoFocus
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Kategori *
              </label>
              <select
                className="input-enterprise"
                value={form.kategori_id}
                onChange={(e) => setForm({ ...form, kategori_id: e.target.value })}
                required
              >
                <option value="">-- Pilih Kategori --</option>
                {kategoriList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Satuan * {editItem?.has_transactions ? '(Terkunci)' : ''}
              </label>
              <select
                className="input-enterprise disabled:bg-canvas-bg"
                value={form.satuan_id}
                onChange={(e) => setForm({ ...form, satuan_id: e.target.value })}
                disabled={Boolean(editItem?.has_transactions)}
                required
              >
                <option value="">-- Pilih Satuan --</option>
                {satuanList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} ({s.singkatan})
                  </option>
                ))}
              </select>
              {Boolean(editItem?.has_transactions) && (
                <p className="text-[11px] text-text-muted mt-0.5">
                  Satuan tidak dapat diubah setelah barang memiliki transaksi.
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                {editItem ? 'HPP Rata-rata Saat Ini (Rp)' : 'Harga Beli Awal / HPP (Rp)'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input-enterprise font-code-num disabled:bg-canvas-bg"
                value={form.harga_beli_awal}
                onChange={(e) => setForm({ ...form, harga_beli_awal: e.target.value })}
                disabled={Boolean(editItem)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Harga Jual (Rp) *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input-enterprise font-code-num font-bold"
                value={form.harga_jual}
                onChange={(e) => setForm({ ...form, harga_jual: e.target.value })}
                required
              />
            </div>
          </div>

          {previewJual > 0 && (
            <div
              className={`px-3 py-2 rounded text-xs flex items-center justify-between ${
                previewJual < previewHpp
                  ? 'bg-badge-warning-bg text-badge-warning-text border border-stat-orange/40 font-semibold'
                  : 'bg-surface-container-low text-text-primary'
              }`}
            >
              <span>
                {previewJual < previewHpp
                  ? 'Peringatan: Harga jual lebih rendah dari HPP (margin negatif)!'
                  : 'Estimasi Keuntungan / Unit:'}
              </span>
              <span className="font-code-num font-bold">
                {formatRp(previewJual - previewHpp)} ({formatPercent(previewMargin)})
              </span>
            </div>
          )}

          {editItem && Number(form.harga_jual) !== Number(editItem.harga_jual) && (
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Alasan Perubahan Harga Jual (dicatat di riwayat harga)
              </label>
              <input
                type="text"
                className="input-enterprise"
                value={form.alasan_harga}
                onChange={(e) => setForm({ ...form, alasan_harga: e.target.value })}
                placeholder="Contoh: Penyesuaian harga supplier"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                {editItem ? 'Stok Saat Ini (Read-only)' : 'Stok Awal'}
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input-enterprise font-code-num disabled:bg-canvas-bg"
                value={form.stok_awal}
                onChange={(e) => setForm({ ...form, stok_awal: e.target.value })}
                disabled={Boolean(editItem)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Stok Minimum (Peringatan)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                className="input-enterprise font-code-num"
                value={form.stok_minimum}
                onChange={(e) => setForm({ ...form, stok_minimum: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Catatan Barang
            </label>
            <textarea
              rows={2}
              className="input-enterprise"
              value={form.catatan}
              onChange={(e) => setForm({ ...form, catatan: e.target.value })}
              placeholder="Spesifikasi kemasan, lokasi rak, dll."
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
