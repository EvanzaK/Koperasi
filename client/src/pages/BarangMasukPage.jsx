import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest, downloadFile } from '../lib/api';
import { useDebounce } from '../lib/useDebounce';
import { formatRp, formatNum, formatPercent, formatDateTimeID, todayYMD } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';

export default function BarangMasukPage() {
  const { refreshMe } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const metaLoadedRef = useRef(false);

  const [rows, setRows] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [barangList, setBarangList] = useState([]);
  const [kategoriList, setKategoriList] = useState([]);
  const [satuanList, setSatuanList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Filters
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);
  const [supplierFilter, setSupplierFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    supplier_id: '',
    tanggal: todayYMD(),
    no_referensi: '',
    catatan: '',
    items: [],
  });
  const [itemSearch, setItemSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Quick-Create Product Modal inside PO
  const [quickBarangOpen, setQuickBarangOpen] = useState(false);
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickError, setQuickError] = useState('');
  const [quickForm, setQuickForm] = useState({
    kode: '',
    nama: '',
    kategori_id: '',
    satuan_id: '',
    harga_beli: '',
    harga_jual: '',
    qty: '1',
    stok_minimum: '5',
  });

  // Detail & Void Modals
  const [detailData, setDetailData] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadMeta = useCallback(async () => {
    const [sups, brgs, kats, sats] = await Promise.all([
      apiRequest('/master/supplier?aktif=1'),
      apiRequest('/barang?aktif=1'),
      apiRequest('/master/kategori'),
      apiRequest('/master/satuan'),
    ]);
    setSuppliers(sups);
    setBarangList(brgs.items || []);
    setKategoriList(kats);
    setSatuanList(sats);
    return { sups, brgs: brgs.items || [] };
  }, []);

  const loadRows = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedQ) qs.set('q', debouncedQ);
      if (supplierFilter) qs.set('supplier_id', supplierFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const data = await apiRequest(`/barang-masuk?${qs.toString()}`);
      setRows(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, supplierFilter, statusFilter, from, to]);

  const openDetail = useCallback(async (id) => {
    try {
      const data = await apiRequest(`/barang-masuk/${id}`);
      setDetailData(data);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (metaLoadedRef.current) return;
    metaLoadedRef.current = true;
    loadMeta().catch((e) => setError(e.message));
  }, [loadMeta]);

  useEffect(() => {
    const preBarangId = searchParams.get('barang_id');
    const detailId = searchParams.get('detail');

    if (detailId) {
      openDetail(detailId);
      setSearchParams({}, { replace: true });
      return;
    }

    if (preBarangId && barangList.length > 0) {
      const found = barangList.find((b) => String(b.id) === String(preBarangId));
      if (found) {
        setForm({
          supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
          tanggal: todayYMD(),
          no_referensi: '',
          catatan: 'Restock peringatan stok minimum',
          items: [
            {
              barang_id: found.id,
              kode: found.kode,
              nama: found.nama,
              satuan: found.satuan_singkatan || found.satuan_nama,
              stok_lama: found.stok,
              hpp_lama: found.hpp,
              qty: Math.max(10, (found.stok_minimum || 5) * 2),
              harga_beli: found.harga_beli_terakhir || found.hpp || 0,
            },
          ],
        });
        setCreateOpen(true);
        setSearchParams({}, { replace: true });
      }
    }
  }, [searchParams, setSearchParams, barangList, suppliers, openDetail]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openCreateModal = () => {
    setFormError('');
    setItemSearch('');
    setForm({
      supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
      tanggal: todayYMD(),
      no_referensi: '',
      catatan: '',
      items: [],
    });
    setCreateOpen(true);
  };

  const addItemLine = (b, overrides = {}) => {
    setForm((prev) => {
      const exists = prev.items.find((i) => i.barang_id === b.id);
      if (exists) {
        return {
          ...prev,
          items: prev.items.map((i) =>
            i.barang_id === b.id ? { ...i, qty: Number(i.qty) + (Number(overrides.qty) || 1) } : i
          ),
        };
      }
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            barang_id: b.id,
            kode: b.kode,
            nama: b.nama,
            satuan: b.satuan_singkatan || b.satuan_nama,
            stok_lama: b.stok,
            hpp_lama: b.hpp,
            qty: overrides.qty ?? 1,
            harga_beli: overrides.harga_beli ?? b.harga_beli_terakhir ?? b.hpp ?? 0,
          },
        ],
      };
    });
    setItemSearch('');
  };

  const openQuickBarang = async (prefillName = '') => {
    setQuickError('');
    let nextKode = '';
    try {
      const res = await apiRequest('/barang/next-code');
      nextKode = res.kode;
    } catch {
      nextKode = '';
    }
    setQuickForm({
      kode: nextKode,
      nama: String(prefillName || '').trim(),
      kategori_id: kategoriList[0]?.id ? String(kategoriList[0].id) : '',
      satuan_id: satuanList[0]?.id ? String(satuanList[0].id) : '',
      harga_beli: '',
      harga_jual: '',
      qty: '1',
      stok_minimum: '5',
    });
    setQuickBarangOpen(true);
  };

  const handleCreateQuickBarang = async (e) => {
    e.preventDefault();
    setQuickError('');
    const qtyNum = Number(quickForm.qty);
    const hargaBeliNum = Number(quickForm.harga_beli || 0);
    const hargaJualNum = Number(quickForm.harga_jual);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      return setQuickError('Qty barang masuk harus lebih dari 0.');
    }
    if (!Number.isFinite(hargaBeliNum) || hargaBeliNum < 0) {
      return setQuickError('Harga beli tidak valid.');
    }
    if (!Number.isFinite(hargaJualNum) || hargaJualNum < 0) {
      return setQuickError('Harga jual tidak valid.');
    }

    setQuickSaving(true);
    try {
      const created = await apiRequest('/barang', {
        method: 'POST',
        body: {
          kode: quickForm.kode,
          nama: quickForm.nama,
          kategori_id: Number(quickForm.kategori_id),
          satuan_id: Number(quickForm.satuan_id),
          harga_jual: hargaJualNum,
          harga_beli_awal: hargaBeliNum,
          stok_awal: 0,
          stok_minimum: Number(quickForm.stok_minimum || 0),
        },
      });
      setBarangList((prev) => [...prev, created]);
      addItemLine(created, { qty: qtyNum, harga_beli: hargaBeliNum });
      setQuickBarangOpen(false);
    } catch (err) {
      setQuickError(err.message);
    } finally {
      setQuickSaving(false);
    }
  };

  const updateLine = (idx, field, val) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((line, i) => (i === idx ? { ...line, [field]: val } : line)),
    }));
  };

  const removeLine = (idx) => {
    setForm((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }));
  };

  const grandTotal = form.items.reduce(
    (s, l) => s + Number(l.qty || 0) * Number(l.harga_beli || 0),
    0
  );

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.supplier_id) return setFormError('Supplier wajib dipilih.');
    if (form.items.length === 0) return setFormError('Tambahkan minimal 1 barang masuk.');

    setSaving(true);
    try {
      const res = await apiRequest('/barang-masuk', {
        method: 'POST',
        body: {
          supplier_id: Number(form.supplier_id),
          tanggal: form.tanggal,
          no_referensi: form.no_referensi,
          catatan: form.catatan,
          items: form.items.map((l) => ({
            barang_id: l.barang_id,
            qty: Number(l.qty),
            harga_beli: Number(l.harga_beli),
          })),
        },
      });
      setCreateOpen(false);
      showToast(`PO ${res.no_transaksi} tersimpan. Stok bertambah & HPP rata-rata diperbarui.`);
      loadRows();
      loadMeta();
      refreshMe();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (e) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoiding(true);
    setVoidError('');
    try {
      await apiRequest(`/barang-masuk/${voidTarget.id}/void`, {
        method: 'POST',
        body: { alasan: voidReason },
      });
      setVoidTarget(null);
      setVoidReason('');
      setVoidError('');
      showToast(`Transaksi ${voidTarget.no_transaksi} dibatalkan (VOID) dan HPP telah dihitung ulang.`);
      loadRows();
      loadMeta();
      refreshMe();
    } catch (err) {
      setVoidError(err.message);
    } finally {
      setVoiding(false);
    }
  };

  const searchMatches = itemSearch.trim()
    ? barangList
        .filter(
          (b) =>
            b.kode.toLowerCase().includes(itemSearch.toLowerCase()) ||
            b.nama.toLowerCase().includes(itemSearch.toLowerCase())
        )
        .slice(0, 8)
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Transaksi Barang Masuk (Pembelian / PO)</h1>
          <p className="text-xs text-text-muted">
            Catat pembelian stok dari supplier — stok bertambah dan HPP rata-rata tertimbang diperbarui otomatis.
          </p>
        </div>
        <div className="flex items-center gap-2 no-print">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                '/laporan/export-excel',
                {
                  type: 'barang-masuk',
                  from: from || '2020-01-01',
                  to: to || todayYMD(),
                  supplier_id: supplierFilter,
                },
                'laporan-barang-masuk.xlsx'
              ).catch((e) => setError(e.message))
            }
            className="btn-secondary text-xs"
          >
            <span className="material-symbols-outlined text-[16px] text-stat-green">table_view</span>
            Export Excel
          </button>
          <button type="button" onClick={openCreateModal} className="btn-primary text-xs">
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            Tambah Barang Masuk
          </button>
        </div>
      </div>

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

      {/* Filter & History Table (Stitch 08) */}
      <div className="card-enterprise overflow-hidden">
        <div className="p-3.5 border-b border-border-neutral grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center no-print">
          <div className="lg:col-span-4">
            <input
              type="text"
              className="input-enterprise"
              placeholder="Cari No. BM, No. Faktur, atau Supplier..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="lg:col-span-3">
            <select
              className="input-enterprise"
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
            >
              <option value="">Semua Supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <input
              type="date"
              className="input-enterprise"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              title="Dari Tanggal"
            />
          </div>
          <div className="lg:col-span-2">
            <input
              type="date"
              className="input-enterprise"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              title="Sampai Tanggal"
            />
          </div>
          <div className="lg:col-span-1">
            <select
              className="input-enterprise"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">Semua</option>
              <option value="SELESAI">Selesai</option>
              <option value="BATAL">Batal</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase tracking-wider border-b-2 border-border-neutral">
                <th className="py-2.5 px-3 text-left w-10">No</th>
                <th className="py-2.5 px-3 text-left">No. Transaksi</th>
                <th className="py-2.5 px-3 text-left">Tanggal</th>
                <th className="py-2.5 px-3 text-left">Supplier</th>
                <th className="py-2.5 px-3 text-left">No. Referensi</th>
                <th className="py-2.5 px-3 text-right">Item / Qty</th>
                <th className="py-2.5 px-3 text-right">Total Pembelian</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-text-muted">
                    Memuat transaksi barang masuk...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-text-muted">
                    Belum ada transaksi barang masuk.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr
                    key={r.id}
                    className={`hover:bg-surface-container-low/50 ${
                      r.status === 'BATAL' ? 'opacity-65 bg-badge-danger-bg/15' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-code-num text-xs text-text-muted">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-code-num text-xs font-bold text-primary">
                      {r.no_transaksi}
                    </td>
                    <td className="py-2.5 px-3 font-code-num text-xs text-text-muted whitespace-nowrap">
                      {formatDateTimeID(r.tanggal)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-text-primary">{r.supplier_nama}</td>
                    <td className="py-2.5 px-3 font-code-num text-xs text-text-muted">
                      {r.no_referensi || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num text-xs">
                      {r.jumlah_item} item ({formatNum(r.total_qty)})
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num font-bold text-text-primary">
                      {formatRp(r.total)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          r.status === 'BATAL'
                            ? 'bg-badge-danger-bg text-badge-danger-text'
                            : 'bg-stat-green/15 text-stat-green'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetail(r.id)}
                          className="p-1.5 rounded text-primary hover:bg-primary/10"
                          title="Lihat Detail PO"
                        >
                          <span className="material-symbols-outlined text-[18px]">visibility</span>
                        </button>
                        {r.status === 'SELESAI' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(r);
                              setVoidReason('');
                              setVoidError('');
                            }}
                            className="p-1.5 rounded text-stat-red hover:bg-stat-red/10"
                            title="Batalkan (VOID) Transaksi"
                          >
                            <span className="material-symbols-outlined text-[18px]">cancel</span>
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

      {/* Modal Input Barang Masuk (Pembelian Baru) */}
      <Modal
        open={createOpen}
        onClose={() => {
          if (!quickBarangOpen) setCreateOpen(false);
        }}
        title="Input Barang Masuk (Pembelian Baru)"
        subtitle="Harga beli otomatis terisi dari pembelian terakhir dan dapat diubah. HPP dihitung dengan Weighted Average."
        maxWidth="max-w-4xl"
        accent="success"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>
              Batal
            </button>
            <button type="submit" form="bm-create-form" disabled={saving} className="btn-success">
              <span className="material-symbols-outlined text-[18px]">check_circle</span>
              {saving ? 'Menyimpan...' : `Simpan Transaksi (${formatRp(grandTotal)})`}
            </button>
          </>
        }
      >
        {formError && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {formError}
          </div>
        )}
        <form id="bm-create-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Supplier *
              </label>
              <select
                className="input-enterprise"
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                required
              >
                <option value="">-- Pilih Supplier --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Tanggal Pembelian *
              </label>
              <input
                type="date"
                className="input-enterprise font-code-num"
                value={form.tanggal}
                onChange={(e) => setForm({ ...form, tanggal: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                No. Referensi / Surat Jalan
              </label>
              <input
                type="text"
                className="input-enterprise"
                value={form.no_referensi}
                onChange={(e) => setForm({ ...form, no_referensi: e.target.value })}
                placeholder="Contoh: SJ-2026/11/A1"
              />
            </div>
          </div>

          {/* Autocomplete Search Barang (PRD F-SRC-02) */}
          <div className="relative">
            <div className="flex items-end justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-text-muted uppercase">
                Tambah Barang (Cari Kode / Nama)
              </label>
              <button
                type="button"
                onClick={() => openQuickBarang(itemSearch)}
                className="px-2.5 py-1 rounded border border-primary/30 bg-primary/5 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition"
              >
                Daftarkan Barang Baru
              </button>
            </div>
            <input
              type="text"
              className="input-enterprise border-stat-cyan focus:border-primary"
              placeholder="Ketik kode atau nama barang untuk ditambahkan ke daftar PO..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
            />
            {itemSearch.trim() && (
              <div className="absolute left-0 right-0 mt-1 bg-white border border-border-neutral rounded shadow-lg z-20 max-h-64 overflow-y-auto divide-y divide-surface-container">
                {searchMatches.length > 0 ? (
                  searchMatches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => addItemLine(b)}
                      className="w-full text-left px-3 py-2 hover:bg-surface-container-low flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-code-num font-bold text-primary mr-2">{b.kode}</span>
                        <span className="font-semibold text-text-primary">{b.nama}</span>
                        <span className="text-text-muted ml-2">
                          (Stok: {formatNum(b.stok)} {b.satuan_singkatan})
                        </span>
                      </div>
                      <div className="font-code-num text-right text-text-muted">
                        Beli terakhir: <strong className="text-text-primary">{formatRp(b.harga_beli_terakhir)}</strong>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="px-3 py-2.5 text-xs text-text-muted">
                    Barang <strong className="text-text-primary">&quot;{itemSearch.trim()}&quot;</strong> belum terdaftar di katalog.
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => openQuickBarang(itemSearch)}
                  className="w-full text-left px-3 py-2.5 bg-primary/5 hover:bg-primary/15 text-primary font-semibold text-xs border-t border-primary/15 transition sticky bottom-0"
                >
                  Daftarkan Barang Baru &quot;{itemSearch.trim()}&quot; &amp; Masukkan ke PO
                </button>
              </div>
            )}
          </div>

          {/* Table Daftar Item */}
          <div className="border border-border-neutral rounded overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-canvas-bg text-text-muted uppercase border-b border-border-neutral">
                  <th className="py-2 px-2.5 text-left">Barang</th>
                  <th className="py-2 px-2.5 text-right w-24">Qty</th>
                  <th className="py-2 px-2.5 text-right w-36">Harga Beli (Rp)</th>
                  <th className="py-2 px-2.5 text-right">Est. HPP Baru</th>
                  <th className="py-2 px-2.5 text-right">Subtotal</th>
                  <th className="py-2 px-2 text-center w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {form.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-text-muted">
                      Gunakan kolom pencarian di atas untuk menambah item barang masuk.
                    </td>
                  </tr>
                ) : (
                  form.items.map((line, idx) => {
                    const qty = Number(line.qty || 0);
                    const harga = Number(line.harga_beli || 0);
                    const estHpp =
                      line.stok_lama <= 0
                        ? harga
                        : (line.stok_lama * line.hpp_lama + qty * harga) / (line.stok_lama + qty || 1);
                    return (
                      <tr key={line.barang_id}>
                        <td className="py-2 px-2.5">
                          <div className="font-semibold text-text-primary">{line.nama}</div>
                          <div className="text-[11px] font-code-num text-text-muted">
                            {line.kode} &bull; Stok skrg: {formatNum(line.stok_lama)} {line.satuan} &bull; HPP lama:{' '}
                            {formatRp(line.hpp_lama)}
                          </div>
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            className="input-enterprise text-right font-code-num"
                            value={line.qty}
                            onChange={(e) => updateLine(idx, 'qty', e.target.value)}
                            required
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className="input-enterprise text-right font-code-num"
                            value={line.harga_beli}
                            onChange={(e) => updateLine(idx, 'harga_beli', e.target.value)}
                            required
                          />
                        </td>
                        <td className="py-2 px-2.5 text-right font-code-num text-stat-blue font-semibold">
                          {formatRp(estHpp)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-code-num font-bold text-text-primary">
                          {formatRp(qty * harga)}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeLine(idx)}
                            className="text-stat-red hover:bg-stat-red/10 p-1 rounded"
                          >
                            <span className="material-symbols-outlined text-[16px]">delete</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {form.items.length > 0 && (
                <tfoot>
                  <tr className="bg-surface-container-low font-bold">
                    <td colSpan={4} className="py-2.5 px-3 text-right uppercase text-text-muted">
                      Total Pembelian
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-code-num text-sm text-primary">
                      {formatRp(grandTotal)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Keterangan / Catatan Tambahan
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={form.catatan}
              onChange={(e) => setForm({ ...form, catatan: e.target.value })}
              placeholder="Catatan supplier, kondisi kemasan, nomor loker gudang..."
            />
          </div>
        </form>
      </Modal>

      {/* Modal Daftarkan Barang Baru Cepat dari Form PO */}
      <Modal
        open={quickBarangOpen}
        onClose={() => setQuickBarangOpen(false)}
        title="Daftarkan Barang Baru Cepat"
        subtitle="Barang tersimpan otomatis ke Katalog (stok awal 0) lalu langsung masuk ke daftar PO ini."
        maxWidth="max-w-lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setQuickBarangOpen(false)}>
              Batal
            </button>
            <button type="submit" form="quick-barang-form" disabled={quickSaving} className="btn-primary">
              {quickSaving ? 'Menyimpan...' : 'Simpan & Masukkan ke PO'}
            </button>
          </>
        }
      >
        {quickError && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {quickError}
          </div>
        )}
        <form id="quick-barang-form" onSubmit={handleCreateQuickBarang} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Kode Barang *
              </label>
              <input
                type="text"
                className="input-enterprise font-code-num"
                value={quickForm.kode}
                onChange={(e) => setQuickForm({ ...quickForm, kode: e.target.value })}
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
                value={quickForm.nama}
                onChange={(e) => setQuickForm({ ...quickForm, nama: e.target.value })}
                placeholder="Contoh: Kecap Manis Botol 500ml"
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
                value={quickForm.kategori_id}
                onChange={(e) => setQuickForm({ ...quickForm, kategori_id: e.target.value })}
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
                Satuan *
              </label>
              <select
                className="input-enterprise"
                value={quickForm.satuan_id}
                onChange={(e) => setQuickForm({ ...quickForm, satuan_id: e.target.value })}
                required
              >
                <option value="">-- Pilih Satuan --</option>
                {satuanList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama} ({s.singkatan})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Harga Beli di PO Ini (Rp) *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input-enterprise font-code-num"
                value={quickForm.harga_beli}
                onChange={(e) => setQuickForm({ ...quickForm, harga_beli: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Harga Jual Kasir (Rp) *
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input-enterprise font-code-num font-bold"
                value={quickForm.harga_jual}
                onChange={(e) => setQuickForm({ ...quickForm, harga_jual: e.target.value })}
                required
              />
            </div>
          </div>

          {Number(quickForm.harga_jual) > 0 && (
            <div
              className={`px-3 py-2 rounded text-xs flex items-center justify-between ${
                Number(quickForm.harga_jual) < Number(quickForm.harga_beli || 0)
                  ? 'bg-badge-warning-bg text-badge-warning-text border border-stat-orange/40 font-semibold'
                  : 'bg-surface-container-low text-text-primary'
              }`}
            >
              <span>
                {Number(quickForm.harga_jual) < Number(quickForm.harga_beli || 0)
                  ? 'Peringatan: Harga jual lebih rendah dari harga beli!'
                  : 'Estimasi Keuntungan / Unit:'}
              </span>
              <span className="font-code-num font-bold">
                {formatRp(Number(quickForm.harga_jual) - Number(quickForm.harga_beli || 0))} (
                {formatPercent(
                  ((Number(quickForm.harga_jual) - Number(quickForm.harga_beli || 0)) /
                    Number(quickForm.harga_jual)) *
                    100
                )}
                )
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                Qty Masuk di PO Ini *
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                className="input-enterprise font-code-num"
                value={quickForm.qty}
                onChange={(e) => setQuickForm({ ...quickForm, qty: e.target.value })}
                required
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
                value={quickForm.stok_minimum}
                onChange={(e) => setQuickForm({ ...quickForm, stok_minimum: e.target.value })}
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal Detail PO */}
      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={`Detail Barang Masuk — ${detailData?.no_transaksi || ''}`}
        subtitle={`Supplier: ${detailData?.supplier_nama || '-'} | ${formatDateTimeID(detailData?.tanggal)}`}
        maxWidth="max-w-2xl"
        footer={
          <button type="button" className="btn-secondary" onClick={() => setDetailData(null)}>
            Tutup
          </button>
        }
      >
        {detailData && (
          <div className="space-y-4 text-xs">
            {detailData.status === 'BATAL' && (
              <div className="p-3 bg-badge-danger-bg text-badge-danger-text rounded font-semibold">
                TRANSAKSI DIBATALKAN (VOID) pada {formatDateTimeID(detailData.dibatalkan_pada)} — Alasan:{' '}
                {detailData.alasan_batal}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 bg-canvas-bg p-3 rounded border border-border-neutral">
              <div>
                <span className="text-text-muted">No. Referensi:</span>{' '}
                <strong className="font-code-num">{detailData.no_referensi || '-'}</strong>
              </div>
              <div>
                <span className="text-text-muted">Status:</span>{' '}
                <strong>{detailData.status}</strong>
              </div>
              <div className="col-span-2">
                <span className="text-text-muted">Catatan:</span> {detailData.catatan || '-'}
              </div>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-canvas-bg text-text-muted uppercase border-b border-border-neutral">
                  <th className="py-2 px-2.5 text-left">Barang</th>
                  <th className="py-2 px-2.5 text-right">Qty</th>
                  <th className="py-2 px-2.5 text-right">Harga Beli</th>
                  <th className="py-2 px-2.5 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {(detailData.items || []).map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 px-2.5">
                      <span className="font-code-num text-secondary mr-1.5">{i.kode}</span>
                      <strong>{i.barang_nama}</strong>
                    </td>
                    <td className="py-2 px-2.5 text-right font-code-num">
                      {formatNum(i.qty)} {i.satuan_singkatan}
                    </td>
                    <td className="py-2 px-2.5 text-right font-code-num">{formatRp(i.harga_beli)}</td>
                    <td className="py-2 px-2.5 text-right font-code-num font-bold">
                      {formatRp(i.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-surface-container-low font-bold">
                  <td colSpan={3} className="py-2.5 px-2.5 text-right">
                    TOTAL PEMBELIAN
                  </td>
                  <td className="py-2.5 px-2.5 text-right font-code-num text-sm text-primary">
                    {formatRp(detailData.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Modal>

      {/* Modal Void PO */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Batalkan (VOID) PO ${voidTarget?.no_transaksi || ''}`}
        subtitle="Stok dan HPP rata-rata akan dihitung ulang. Pembatalan ditolak jika menyebabkan stok negatif."
        accent="danger"
        maxWidth="max-w-md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setVoidTarget(null)}>
              Tutup
            </button>
            <button type="submit" form="void-bm-form" disabled={voiding} className="btn-danger">
              {voiding ? 'Memproses...' : 'Ya, Batalkan (VOID)'}
            </button>
          </>
        }
      >
        {voidError && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {voidError}
          </div>
        )}
        <form id="void-bm-form" onSubmit={handleVoid} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Alasan Pembatalan *
            </label>
            <textarea
              rows={3}
              className="input-enterprise"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Contoh: Salah input jumlah atau faktur supplier dibatalkan..."
              required
              autoFocus
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
