import React, { useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest } from '../lib/api';
import { useDebounce } from '../lib/useDebounce';
import { formatRp, formatNum, formatPercent, formatDateTimeID, todayYMD } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import ReceiptModal, { ReceiptDocument } from '../components/ReceiptModal';

export default function BarangKeluarPage() {
  const { user, profilToko, refreshMe } = useAuth();
  const searchRef = useRef(null);

  const [pelangganList, setPelangganList] = useState([]);
  const [barangList, setBarangList] = useState([]);
  const [history, setHistory] = useState([]);
  const [histQuery, setHistQuery] = useState('');
  const debouncedHistQuery = useDebounce(histQuery, 300);
  const [histDate, setHistDate] = useState(todayYMD());

  // POS Cart State
  const [pelangganId, setPelangganId] = useState('');
  const [metodeBayar, setMetodeBayar] = useState('TUNAI');
  const [jumlahBayar, setJumlahBayar] = useState('');
  const [catatan, setCatatan] = useState('');
  const [cart, setCart] = useState([]);
  const [itemSearch, setItemSearch] = useState('');
  const [previewPaper, setPreviewPaper] = useState(profilToko?.ukuran_kertas_default || '80mm');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Receipt & Detail & Void Modals
  const [receiptModalTrx, setReceiptModalTrx] = useState(null);
  const [autoPrintFlag, setAutoPrintFlag] = useState(false);
  const [detailModalTrx, setDetailModalTrx] = useState(null);
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState('');
  const [voiding, setVoiding] = useState(false);

  const loadMaster = useCallback(async () => {
    const [pels, brgs] = await Promise.all([
      apiRequest('/master/pelanggan?aktif=1'),
      apiRequest('/barang?aktif=1'),
    ]);
    setPelangganList(pels);
    setBarangList(brgs.items || []);
    const defPel = pels.find((p) => p.is_default) || pels[0];
    setPelangganId((cur) => cur || (defPel ? String(defPel.id) : ''));
  }, []);

  const loadHistory = useCallback(async () => {
    const qs = new URLSearchParams();
    if (debouncedHistQuery) qs.set('q', debouncedHistQuery);
    if (histDate) {
      qs.set('from', histDate);
      qs.set('to', histDate);
    }
    const rows = await apiRequest(`/barang-keluar?${qs.toString()}`);
    setHistory(rows);
  }, [debouncedHistQuery, histDate]);

  useEffect(() => {
    loadMaster();
  }, [loadMaster]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (profilToko?.ukuran_kertas_default) setPreviewPaper(profilToko.ukuran_kertas_default);
  }, [profilToko?.ukuran_kertas_default]);

  const clearDraftWithConfirm = useCallback(() => {
    if (cart.length === 0 && !jumlahBayar && !catatan) return;
    if (!window.confirm('Batalkan dan kosongkan seluruh item di keranjang saat ini?')) return;
    setCart([]);
    setJumlahBayar('');
    setCatatan('');
    setError('');
  }, [cart.length, jumlahBayar, catatan]);

  // Keyboard shortcuts [F2] search, [F9] clear draft (with confirmation)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (receiptModalTrx || detailModalTrx || voidTarget) return;
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        clearDraftWithConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearDraftWithConfirm, receiptModalTrx, detailModalTrx, voidTarget]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const addToCart = (b) => {
    setError('');
    if (b.stok <= 0) {
      setError(`Stok "${b.nama}" habis (0). Tidak dapat dijual.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.barang_id === b.id);
      if (existing) {
        if (existing.qty + 1 > b.stok) {
          setError(`Jumlah melebihi stok tersedia (${b.stok} ${b.satuan_singkatan}).`);
          return prev;
        }
        return prev.map((c) => (c.barang_id === b.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          barang_id: b.id,
          kode: b.kode,
          nama: b.nama,
          satuan: b.satuan_singkatan || b.satuan_nama,
          stok: b.stok,
          harga_jual: b.harga_jual, // Locked from master (PRD F-OUT-03)
          hpp: b.hpp,
          qty: 1,
        },
      ];
    });
    setItemSearch('');
  };

  const updateQty = (barangId, nextQty) => {
    setError('');
    const raw = String(nextQty);
    if (raw === '') {
      setCart((prev) => prev.map((c) => (c.barang_id === barangId ? { ...c, qty: '' } : c)));
      return;
    }
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return;
    setCart((prev) =>
      prev.map((c) => {
        if (c.barang_id !== barangId) return c;
        if (num > c.stok) {
          setError(`Stok "${c.nama}" hanya tersedia ${c.stok} ${c.satuan}.`);
          return { ...c, qty: c.stok };
        }
        return { ...c, qty: raw };
      })
    );
  };

  const commitQtyOnBlur = (barangId) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.barang_id !== barangId) return c;
        const num = Number(c.qty);
        if (!Number.isFinite(num) || num <= 0) return { ...c, qty: 1 };
        return { ...c, qty: Math.min(num, c.stok) };
      })
    );
  };

  const removeFromCart = (barangId) => {
    setCart((prev) => prev.filter((c) => c.barang_id !== barangId));
  };

  // Calculations
  const totalPendapatan = cart.reduce((s, c) => s + (Number(c.qty) || 0) * c.harga_jual, 0);
  const totalHpp = cart.reduce((s, c) => s + (Number(c.qty) || 0) * c.hpp, 0);
  const totalLaba = totalPendapatan - totalHpp;
  const totalMargin = totalPendapatan > 0 ? (totalLaba / totalPendapatan) * 100 : 0;

  const bayarNum = metodeBayar === 'TUNAI' ? Number(jumlahBayar || 0) : totalPendapatan;
  const kembalian = metodeBayar === 'TUNAI' ? bayarNum - totalPendapatan : 0;

  const handleCheckout = async ({ shouldPrint = false } = {}) => {
    setError('');
    if (cart.length === 0) return setError('Keranjang belanja masih kosong.');
    const invalidLine = cart.find((c) => !Number.isFinite(Number(c.qty)) || Number(c.qty) <= 0);
    if (invalidLine) {
      return setError(`Jumlah (Qty) untuk "${invalidLine.nama}" harus lebih dari 0.`);
    }
    if (metodeBayar === 'TUNAI' && bayarNum < totalPendapatan) {
      return setError(`Jumlah bayar tunai kurang dari total belanja (${formatRp(totalPendapatan)}).`);
    }

    setSubmitting(true);
    try {
      const created = await apiRequest('/barang-keluar', {
        method: 'POST',
        body: {
          pelanggan_id: Number(pelangganId),
          metode_pembayaran: metodeBayar,
          jumlah_bayar: bayarNum,
          catatan,
          items: cart.map((c) => ({ barang_id: c.barang_id, qty: Number(c.qty) })),
        },
      });

      setCart([]);
      setJumlahBayar('');
      setCatatan('');
      showToast(
        `Transaksi ${created.no_transaksi} berhasil disimpan! Laba: ${formatRp(created.total_laba)}`
      );

      if (shouldPrint || profilToko?.cetak_otomatis) {
        setAutoPrintFlag(Boolean(shouldPrint || profilToko?.cetak_otomatis));
        setReceiptModalTrx(created);
      }

      loadMaster();
      loadHistory();
      refreshMe();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openReceiptById = async (id) => {
    try {
      const data = await apiRequest(`/barang-keluar/${id}`);
      setAutoPrintFlag(false);
      setReceiptModalTrx(data);
    } catch (e) {
      setError(e.message);
    }
  };

  const openDetailById = async (id) => {
    try {
      const data = await apiRequest(`/barang-keluar/${id}`);
      setDetailModalTrx(data);
    } catch (e) {
      setError(e.message);
    }
  };

  const handleVoid = async (e) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoiding(true);
    setVoidError('');
    try {
      await apiRequest(`/barang-keluar/${voidTarget.id}/void`, {
        method: 'POST',
        body: { alasan: voidReason },
      });
      setVoidTarget(null);
      setVoidReason('');
      setVoidError('');
      showToast(`Penjualan ${voidTarget.no_transaksi} dibatalkan (VOID) dan stok telah dikembalikan.`);
      loadMaster();
      loadHistory();
      refreshMe();
    } catch (err) {
      setVoidError(err.message);
    } finally {
      setVoiding(false);
    }
  };

  const matches = itemSearch.trim()
    ? barangList
        .filter(
          (b) =>
            b.kode.toLowerCase().includes(itemSearch.toLowerCase()) ||
            b.nama.toLowerCase().includes(itemSearch.toLowerCase())
        )
        .slice(0, 8)
    : [];

  const quickChips = barangList.filter((b) => b.stok > 0).slice(0, 5);
  const selectedPelanggan = pelangganList.find((p) => String(p.id) === String(pelangganId));

  const draftPreviewTrx = {
    no_transaksi: 'BK-DRAFT-PREVIEW',
    tanggal: `${todayYMD()} (Draft)`,
    pelanggan_nama: selectedPelanggan?.nama || 'Umum',
    metode_pembayaran: metodeBayar,
    total: totalPendapatan,
    jumlah_bayar: bayarNum,
    kembalian: Math.max(0, kembalian),
    status: 'SELESAI',
    items: cart.map((c) => ({
      nama_barang_snapshot: c.nama,
      satuan_snapshot: c.satuan,
      qty: Number(c.qty) || 0,
      harga_jual: c.harga_jual,
      pendapatan: (Number(c.qty) || 0) * c.harga_jual,
    })),
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            Transaksi Barang Keluar (Penjualan Kasir)
          </h1>
          <p className="text-xs text-text-muted">
            Harga jual terkunci sesuai master barang (PRD F-OUT-03). HPP dan margin direkam otomatis saat simpan.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="bg-stat-green/15 text-stat-green font-bold px-2.5 py-1 rounded flex items-center gap-1">
            <span className="material-symbols-outlined text-[15px]">person</span>
            Kasir: {user?.nama}
          </span>
        </div>
      </div>

      {toast && (
        <div className="bg-stat-green/15 border border-stat-green/30 text-tertiary px-4 py-2 rounded text-xs font-semibold">
          {toast}
        </div>
      )}
      {error && (
        <div className="bg-badge-danger-bg border border-stat-red/30 text-badge-danger-text px-4 py-2 rounded text-xs font-semibold flex items-center gap-2">
          <span className="material-symbols-outlined text-[16px]">error</span>
          {error}
        </div>
      )}

      {/* Split POS Workspace (Stitch 07) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Col 8: Form & Cart */}
        <div className="xl:col-span-8 space-y-4">
          <div className="card-enterprise p-4 space-y-4">
            {/* Header Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                  Pelanggan
                </label>
                <select
                  className="input-enterprise"
                  value={pelangganId}
                  onChange={(e) => setPelangganId(e.target.value)}
                >
                  {pelangganList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                  Metode Pembayaran (Lunas)
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {['TUNAI', 'TRANSFER', 'QRIS'].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMetodeBayar(m)}
                      className={`py-1.5 text-xs font-bold rounded border transition ${
                        metodeBayar === m
                          ? 'bg-primary text-white border-primary'
                          : 'bg-surface-white text-text-primary border-border-neutral hover:bg-surface-container-low'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                  Catatan (Opsional)
                </label>
                <input
                  type="text"
                  className="input-enterprise"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder="Keterangan penjualan..."
                />
              </div>
            </div>

            {/* Fast Search (F2) */}
            <div className="relative">
              <label className="flex items-center justify-between text-xs font-semibold text-text-muted uppercase mb-1">
                <span className="flex items-center gap-1">
                  <span className="material-symbols-outlined text-[16px] text-stat-cyan">search</span>
                  Pencarian Produk Cepat (Autocomplete)
                </span>
                <span className="font-code-num text-[11px] bg-canvas-bg px-1.5 py-0.5 rounded border border-border-neutral">
                  [F2] Cari
                </span>
              </label>
              <input
                ref={searchRef}
                type="text"
                className="input-enterprise border-stat-cyan focus:border-primary py-2"
                placeholder="Ketik Kode Barang atau Nama Produk (misal: Beras, Kopi, Minyak)..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
              />
              {matches.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 bg-white border border-border-neutral rounded shadow-lg z-30 max-h-60 overflow-y-auto divide-y divide-surface-container">
                  {matches.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      disabled={b.stok <= 0}
                      onClick={() => addToCart(b)}
                      className="w-full text-left px-3.5 py-2 hover:bg-surface-container-low disabled:opacity-45 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-code-num font-bold text-primary mr-2">{b.kode}</span>
                        <span className="font-semibold text-text-primary">{b.nama}</span>
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            b.stok <= 0
                              ? 'bg-stat-red text-white'
                              : b.stok <= b.stok_minimum
                              ? 'bg-badge-warning-bg text-badge-warning-text'
                              : 'bg-stat-green/15 text-stat-green'
                          }`}
                        >
                          Stok: {formatNum(b.stok)} {b.satuan_singkatan}
                        </span>
                      </div>
                      <span className="font-code-num font-bold text-text-primary">
                        {formatRp(b.harga_jual)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Quick Pick Chips (Stitch 07) */}
              {quickChips.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  <span className="text-[11px] text-text-muted mr-1">Cepat pilih:</span>
                  {quickChips.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => addToCart(b)}
                      className="text-[11px] bg-surface-container-low hover:bg-primary/15 text-text-primary border border-border-neutral px-2 py-0.5 rounded transition"
                    >
                      {b.nama.slice(0, 22)} ({formatNum(b.stok)})
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Cart Table */}
            <div className="border border-border-neutral rounded overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2 px-2.5 text-left w-8">No</th>
                    <th className="py-2 px-2.5 text-left">Produk</th>
                    <th className="py-2 px-2.5 text-center w-28">Qty</th>
                    <th className="py-2 px-2.5 text-right">Harga Jual</th>
                    <th className="py-2 px-2.5 text-right">Subtotal</th>
                    <th className="py-2 px-2.5 text-right">HPP Avg</th>
                    <th className="py-2 px-2.5 text-right text-stat-green">Laba (Margin)</th>
                    <th className="py-2 px-2 text-center w-9"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-text-muted">
                        Belum ada item di keranjang. Cari produk di atas untuk mulai transaksi.
                      </td>
                    </tr>
                  ) : (
                    cart.map((c, idx) => {
                      const qtyNum = Number(c.qty) || 0;
                      const sub = qtyNum * c.harga_jual;
                      const laba = sub - qtyNum * c.hpp;
                      const margin = sub > 0 ? (laba / sub) * 100 : 0;
                      return (
                        <tr key={c.barang_id} className="hover:bg-surface-container-low/40">
                          <td className="py-2 px-2.5 font-code-num text-text-muted">{idx + 1}</td>
                          <td className="py-2 px-2.5">
                            <div className="font-semibold text-text-primary">{c.nama}</div>
                            <div className="text-[10px] font-code-num text-text-muted">
                              {c.kode} &bull; Maks: {formatNum(c.stok)} {c.satuan}
                            </div>
                          </td>
                          <td className="py-2 px-2.5">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateQty(c.barang_id, Math.max(1, qtyNum - 1))}
                                className="w-6 h-6 rounded border border-border-neutral bg-canvas-bg hover:bg-surface-container font-bold"
                              >
                                &minus;
                              </button>
                              <input
                                type="number"
                                min="0.01"
                                max={c.stok}
                                step="any"
                                className="w-12 text-center border border-border-neutral rounded py-0.5 font-code-num font-bold"
                                value={c.qty}
                                onChange={(e) => updateQty(c.barang_id, e.target.value)}
                                onBlur={() => commitQtyOnBlur(c.barang_id)}
                              />
                              <button
                                type="button"
                                onClick={() => updateQty(c.barang_id, qtyNum + 1)}
                                className="w-6 h-6 rounded border border-border-neutral bg-canvas-bg hover:bg-surface-container font-bold"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-2 px-2.5 text-right font-code-num font-medium">
                            {formatRp(c.harga_jual)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-code-num font-bold text-text-primary">
                            {formatRp(sub)}
                          </td>
                          <td className="py-2 px-2.5 text-right font-code-num text-text-muted">
                            {formatRp(c.hpp)}
                          </td>
                          <td
                            className={`py-2 px-2.5 text-right font-code-num font-bold ${
                              laba < 0 ? 'text-stat-red' : 'text-stat-green'
                            }`}
                          >
                            {formatRp(laba)}{' '}
                            <span className="text-[10px] font-normal">({formatPercent(margin)})</span>
                          </td>
                          <td className="py-2 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => removeFromCart(c.barang_id)}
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
              </table>
            </div>

            {/* Profit Summary + Payment Box */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-border-neutral">
              {/* Profit Summary (Internal Only — NOT printed on receipt!) */}
              <div className="bg-surface-container-low p-3.5 rounded border border-border-neutral space-y-1.5 text-xs">
                <div className="font-bold uppercase text-text-muted text-[11px] mb-2">
                  Ringkasan Keuntungan (Internal — Tidak Tercetak di Nota)
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Total Pendapatan</span>
                  <span className="font-code-num font-bold text-text-primary">
                    {formatRp(totalPendapatan)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Total HPP (Snapshot)</span>
                  <span className="font-code-num text-text-muted">{formatRp(totalHpp)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-border-neutral text-sm">
                  <span className="font-bold text-stat-green">Laba Kotor</span>
                  <span className="font-code-num font-bold text-stat-green">
                    {formatRp(totalLaba)} ({formatPercent(totalMargin)})
                  </span>
                </div>
              </div>

              {/* Payment & Kembalian */}
              <div className="bg-canvas-bg p-3.5 rounded border border-border-neutral space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase text-text-muted">TOTAL TAGIHAN</span>
                  <span className="text-xl font-bold font-code-num text-primary">
                    {formatRp(totalPendapatan)}
                  </span>
                </div>

                {metodeBayar === 'TUNAI' ? (
                  <>
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                        Jumlah Bayar Tunai (Rp)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="100"
                        className="input-enterprise font-code-num font-bold text-base text-right"
                        value={jumlahBayar}
                        onChange={(e) => setJumlahBayar(e.target.value)}
                        placeholder={String(totalPendapatan || 0)}
                      />
                      {totalPendapatan > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          <button
                            type="button"
                            onClick={() => setJumlahBayar(String(totalPendapatan))}
                            className="text-[11px] font-code-num bg-white border border-border-neutral hover:border-primary px-2 py-0.5 rounded font-semibold"
                          >
                            Pas ({formatNum(totalPendapatan)})
                          </button>
                          {[50000, 100000, 200000, 500000]
                            .filter((n) => n >= totalPendapatan)
                            .slice(0, 3)
                            .map((amt) => (
                              <button
                                key={amt}
                                type="button"
                                onClick={() => setJumlahBayar(String(amt))}
                                className="text-[11px] font-code-num bg-white border border-border-neutral hover:border-primary px-2 py-0.5 rounded"
                              >
                                {amt / 1000}k
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-1.5 border-t border-border-neutral text-sm">
                      <span className="font-semibold text-text-muted">Kembalian</span>
                      <span
                        className={`font-code-num font-bold ${
                          kembalian < 0 ? 'text-stat-red' : 'text-stat-green'
                        }`}
                      >
                        {formatRp(kembalian)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="p-2.5 bg-stat-green/15 text-tertiary rounded text-xs font-semibold flex items-center gap-2">
                    <span className="material-symbols-outlined text-[18px]">check_circle</span>
                    Pembayaran {metodeBayar} — Lunas pas sebesar {formatRp(totalPendapatan)} (Kembalian Rp 0).
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={clearDraftWithConfirm}
                className="btn-secondary text-xs text-stat-red border-stat-red/40 hover:bg-badge-danger-bg/30"
              >
                <span className="material-symbols-outlined text-[16px]">clear_all</span>
                Batalkan Draft [F9]
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={submitting || cart.length === 0}
                  onClick={() => handleCheckout({ shouldPrint: false })}
                  className="btn-success text-xs py-2 px-4"
                >
                  <span className="material-symbols-outlined text-[16px]">check_circle</span>
                  {submitting ? 'Menyimpan...' : 'Simpan & Selesai'}
                </button>
                <button
                  type="button"
                  disabled={submitting || cart.length === 0}
                  onClick={() => handleCheckout({ shouldPrint: true })}
                  className="btn-primary text-xs py-2 px-4"
                >
                  <span className="material-symbols-outlined text-[16px]">print</span>
                  Simpan &amp; Cetak Nota
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Col 4: Live Receipt Preview (Stitch 07) */}
        <div className="xl:col-span-4 card-enterprise overflow-hidden">
          <div className="px-4 py-3 border-b border-border-neutral flex items-center justify-between bg-surface-white">
            <h2 className="text-sm font-bold text-text-primary flex items-center gap-1.5">
              <span className="material-symbols-outlined text-header-teal text-[18px]">receipt</span>
              Pratinjau Struk Cetak
            </h2>
            <div className="flex items-center gap-1">
              {['58mm', '80mm', 'A4'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPreviewPaper(sz)}
                  className={`px-2 py-0.5 text-[11px] font-bold rounded border ${
                    previewPaper === sz
                      ? 'bg-header-teal text-white border-header-teal'
                      : 'bg-canvas-bg text-text-muted border-border-neutral'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
          <div className="p-3 bg-canvas-bg overflow-x-auto">
            <ReceiptDocument
              trx={draftPreviewTrx}
              profil={profilToko}
              paperSize={previewPaper}
              isSalinan={false}
              printable={false}
            />
          </div>
        </div>
      </div>

      {/* Riwayat Transaksi Penjualan (Stitch 07 Bottom) */}
      <div className="card-enterprise overflow-hidden">
        <div className="px-4 py-3 border-b border-border-neutral flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-text-primary">
            Riwayat Transaksi Penjualan
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              className="input-enterprise w-36 font-code-num"
              value={histDate}
              onChange={(e) => setHistDate(e.target.value)}
              title="Filter tanggal (kosongkan untuk semua)"
            />
            {histDate && (
              <button
                type="button"
                onClick={() => setHistDate('')}
                className="btn-secondary text-xs py-1.5"
              >
                Semua Tgl
              </button>
            )}
            <input
              type="text"
              className="input-enterprise w-48"
              placeholder="Cari No. Nota / Pelanggan..."
              value={histQuery}
              onChange={(e) => setHistQuery(e.target.value)}
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                <th className="py-2.5 px-3 text-left">No. Transaksi</th>
                <th className="py-2.5 px-3 text-left">Waktu</th>
                <th className="py-2.5 px-3 text-left">Pelanggan</th>
                <th className="py-2.5 px-3 text-center">Metode</th>
                <th className="py-2.5 px-3 text-right">Item</th>
                <th className="py-2.5 px-3 text-right">Total Transaksi</th>
                <th className="py-2.5 px-3 text-right text-stat-green">Laba Kotor</th>
                <th className="py-2.5 px-3 text-center">Status</th>
                <th className="py-2.5 px-3 text-right">Opsi / Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-text-muted">
                    Belum ada transaksi penjualan pada filter ini.
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr
                    key={h.id}
                    className={`hover:bg-surface-container-low/50 ${
                      h.status === 'BATAL' ? 'opacity-65 bg-badge-danger-bg/15' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-code-num font-bold text-primary">
                      {h.no_transaksi}
                    </td>
                    <td className="py-2.5 px-3 font-code-num text-text-muted whitespace-nowrap">
                      {formatDateTimeID(h.tanggal)}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-text-primary">{h.pelanggan_nama}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="bg-surface-container px-2 py-0.5 rounded font-bold text-[10px]">
                        {h.metode_pembayaran}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num">{h.jumlah_item}</td>
                    <td className="py-2.5 px-3 text-right font-code-num font-bold">
                      {formatRp(h.total)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                      {formatRp(h.total_laba)}{' '}
                      <span className="text-[10px] font-normal">({formatPercent(h.margin_persen)})</span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          h.status === 'BATAL'
                            ? 'bg-badge-danger-bg text-badge-danger-text'
                            : 'bg-stat-green/15 text-stat-green'
                        }`}
                      >
                        {h.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openDetailById(h.id)}
                          className="p-1 rounded text-primary hover:bg-primary/10"
                          title="Detail & Profit"
                        >
                          <span className="material-symbols-outlined text-[17px]">visibility</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openReceiptById(h.id)}
                          className="p-1 rounded text-header-teal hover:bg-surface-container"
                          title={h.cetak_count > 0 ? 'Cetak Ulang (SALINAN)' : 'Cetak Nota'}
                        >
                          <span className="material-symbols-outlined text-[17px]">print</span>
                        </button>
                        {h.status === 'SELESAI' && (
                          <button
                            type="button"
                            onClick={() => {
                              setVoidTarget(h);
                              setVoidReason('');
                              setVoidError('');
                            }}
                            className="p-1 rounded text-stat-red hover:bg-stat-red/10"
                            title="Batalkan (VOID)"
                          >
                            <span className="material-symbols-outlined text-[17px]">cancel</span>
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

      {/* Receipt Print Modal */}
      <ReceiptModal
        open={Boolean(receiptModalTrx)}
        onClose={() => {
          setReceiptModalTrx(null);
          setAutoPrintFlag(false);
        }}
        transaksi={receiptModalTrx}
        profilToko={profilToko}
        autoPrint={autoPrintFlag}
        onPrinted={() => loadHistory()}
      />

      {/* Detail Penjualan Modal (includes Profit/HPP breakdown) */}
      <Modal
        open={Boolean(detailModalTrx)}
        onClose={() => setDetailModalTrx(null)}
        title={`Detail Penjualan — ${detailModalTrx?.no_transaksi || ''}`}
        subtitle={`Pelanggan: ${detailModalTrx?.pelanggan_nama || ''} | ${formatDateTimeID(detailModalTrx?.tanggal)}`}
        maxWidth="max-w-3xl"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setDetailModalTrx(null)}>
              Tutup
            </button>
            {detailModalTrx && (
              <button
                type="button"
                className="btn-dark"
                onClick={() => {
                  const trx = detailModalTrx;
                  setDetailModalTrx(null);
                  setAutoPrintFlag(false);
                  setReceiptModalTrx(trx);
                }}
              >
                <span className="material-symbols-outlined text-[16px]">print</span>
                Cetak Nota
              </button>
            )}
          </>
        }
      >
        {detailModalTrx && (
          <div className="space-y-4 text-xs">
            {detailModalTrx.status === 'BATAL' && (
              <div className="p-2.5 bg-badge-danger-bg text-badge-danger-text rounded font-semibold">
                TRANSAKSI DIBATALKAN (VOID): {detailModalTrx.alasan_batal}
              </div>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-canvas-bg p-3 rounded border border-border-neutral">
              <div>
                <div className="text-text-muted">Metode Bayar</div>
                <div className="font-bold">{detailModalTrx.metode_pembayaran}</div>
              </div>
              <div>
                <div className="text-text-muted">Total</div>
                <div className="font-code-num font-bold text-primary">{formatRp(detailModalTrx.total)}</div>
              </div>
              <div>
                <div className="text-text-muted">Total HPP</div>
                <div className="font-code-num font-semibold">{formatRp(detailModalTrx.total_hpp)}</div>
              </div>
              <div>
                <div className="text-text-muted">Laba &amp; Margin</div>
                <div className="font-code-num font-bold text-stat-green">
                  {formatRp(detailModalTrx.total_laba)} ({formatPercent(detailModalTrx.margin_persen)})
                </div>
              </div>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-canvas-bg text-text-muted uppercase border-b border-border-neutral">
                  <th className="py-2 px-2 text-left">Barang</th>
                  <th className="py-2 px-2 text-right">Qty</th>
                  <th className="py-2 px-2 text-right">Harga Jual</th>
                  <th className="py-2 px-2 text-right">HPP Snapshot</th>
                  <th className="py-2 px-2 text-right">Pendapatan</th>
                  <th className="py-2 px-2 text-right text-stat-green">Laba (Margin)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {(detailModalTrx.items || []).map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 px-2 font-medium">{i.nama_barang_snapshot}</td>
                    <td className="py-2 px-2 text-right font-code-num">
                      {formatNum(i.qty)} {i.satuan_snapshot}
                    </td>
                    <td className="py-2 px-2 text-right font-code-num">{formatRp(i.harga_jual)}</td>
                    <td className="py-2 px-2 text-right font-code-num text-text-muted">
                      {formatRp(i.hpp_snapshot)}
                    </td>
                    <td className="py-2 px-2 text-right font-code-num font-semibold">
                      {formatRp(i.pendapatan)}
                    </td>
                    <td className="py-2 px-2 text-right font-code-num font-bold text-stat-green">
                      {formatRp(i.laba)} ({formatPercent(i.margin_persen)})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Void Penjualan Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Batalkan (VOID) Penjualan ${voidTarget?.no_transaksi || ''}`}
        subtitle="Stok barang akan dikembalikan. Nota transaksi ini akan berstatus BATAL."
        accent="danger"
        maxWidth="max-w-md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setVoidTarget(null)}>
              Tutup
            </button>
            <button type="submit" form="void-bk-form" disabled={voiding} className="btn-danger">
              {voiding ? 'Memproses...' : 'Ya, Batalkan Penjualan'}
            </button>
          </>
        }
      >
        {voidError && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {voidError}
          </div>
        )}
        <form id="void-bk-form" onSubmit={handleVoid} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Alasan Pembatalan *
            </label>
            <textarea
              rows={3}
              className="input-enterprise"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Contoh: Pembeli membatalkan pesanan / salah input item..."
              required
              autoFocus
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
