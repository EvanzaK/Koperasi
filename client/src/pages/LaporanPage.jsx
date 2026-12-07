import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest, downloadFile } from '../lib/api';
import { useDebounce } from '../lib/useDebounce';
import {
  formatRp,
  formatNum,
  formatPercent,
  formatDateID,
  formatDateTimeID,
  todayYMD,
  monthStartYMD,
  daysAgoYMD,
} from '../lib/format';
import { useAuth } from '../context/AuthContext';

function ProfitTrendChart({ rows = [] }) {
  if (!rows.length) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-text-muted">
        Belum ada data tren penjualan pada periode ini.
      </div>
    );
  }
  const maxVal = Math.max(...rows.map((r) => Math.max(r.pendapatan, Math.abs(r.laba_kotor))), 1);
  const hasLoss = rows.some((r) => r.laba_kotor < 0);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-end gap-4 text-[11px] text-text-muted">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-stat-blue inline-block" /> Pendapatan (Omset)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-stat-green inline-block" /> Laba Kotor
        </span>
        {hasLoss && (
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-stat-red inline-block" /> Rugi Harian
          </span>
        )}
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="flex items-end gap-2 min-w-[420px] h-48 pt-4 px-2 border-b border-border-neutral">
          {rows.map((r) => {
            const isLoss = r.laba_kotor < 0;
            const hRev = Math.max(4, Math.round((r.pendapatan / maxVal) * 145));
            const hProf = Math.max(4, Math.round((Math.abs(r.laba_kotor) / maxVal) * 145));
            return (
              <div key={r.tanggal} className="flex-1 min-w-[46px] flex flex-col items-center gap-1 group">
                <div className="flex items-end gap-1 h-[150px]">
                  <div
                    className="w-4 sm:w-5 bg-stat-blue/85 hover:bg-primary rounded-t transition-all"
                    style={{ height: `${hRev}px` }}
                    title={`${r.tanggal} | Omset: ${formatRp(r.pendapatan)}`}
                  />
                  <div
                    className={`w-4 sm:w-5 rounded-t transition-all ${
                      isLoss
                        ? 'bg-stat-red hover:bg-error'
                        : 'bg-stat-green hover:bg-tertiary'
                    }`}
                    style={{ height: `${hProf}px` }}
                    title={`${r.tanggal} | ${isLoss ? 'Rugi' : 'Laba'}: ${formatRp(r.laba_kotor)} (${formatPercent(r.margin_persen)})`}
                  />
                </div>
                <span className="text-[10px] font-code-num text-text-muted">
                  {r.tanggal.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function LaporanPage() {
  const { profilToko } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const mainTab = searchParams.get('tab') || 'keuntungan'; // keuntungan | kartu-stok | mutasi | stok
  const [subTab, setSubTab] = useState('barang');

  // Filters
  const [from, setFrom] = useState(monthStartYMD());
  const [to, setTo] = useState(todayYMD());
  const [kategoriId, setKategoriId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [pelangganId, setPelangganId] = useState('');
  const [barangId, setBarangId] = useState('');
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);

  // Metadata
  const [kategoriList, setKategoriList] = useState([]);
  const [supplierList, setSupplierList] = useState([]);
  const [pelangganList, setPelangganList] = useState([]);
  const [barangList, setBarangList] = useState([]);

  // Report Data
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [periodeData, setPeriodeData] = useState(null);
  const [perBarangData, setPerBarangData] = useState([]);
  const [perKategoriData, setPerKategoriData] = useState([]);
  const [bmReport, setBmReport] = useState({ total_pembelian: 0, items: [] });
  const [bkReport, setBkReport] = useState({ summary: {}, items: [] });
  const [stokReport, setStokReport] = useState({ total_nilai_persediaan: 0, items: [] });
  const [kartuReport, setKartuReport] = useState(null);
  const [opnameReport, setOpnameReport] = useState({ sessions: [], details: [] });

  useEffect(() => {
    Promise.all([
      apiRequest('/master/kategori'),
      apiRequest('/master/supplier'),
      apiRequest('/master/pelanggan'),
      apiRequest('/barang'),
    ]).then(([k, s, p, b]) => {
      setKategoriList(k);
      setSupplierList(s);
      setPelangganList(p);
      setBarangList(b.items || []);
    });
  }, []);

  useEffect(() => {
    if (mainTab === 'keuntungan') setSubTab('barang');
    else if (mainTab === 'mutasi') setSubTab('keluar');
    else if (mainTab === 'stok') setSubTab('persediaan');
  }, [mainTab]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const baseQs = new URLSearchParams({ from, to });
      if (kategoriId) baseQs.set('kategori_id', kategoriId);

      if (mainTab === 'keuntungan') {
        const qBrg = new URLSearchParams(baseQs);
        if (debouncedQ) qBrg.set('q', debouncedQ);
        const [p, b, k] = await Promise.all([
          apiRequest(`/laporan/keuntungan-periode?${baseQs.toString()}`),
          apiRequest(`/laporan/keuntungan-barang?${qBrg.toString()}`),
          apiRequest(`/laporan/keuntungan-kategori?from=${from}&to=${to}`),
        ]);
        setPeriodeData(p);
        setPerBarangData(b.items || []);
        setPerKategoriData(k.items || []);
      } else if (mainTab === 'kartu-stok') {
        const qs = new URLSearchParams({ from, to });
        if (barangId) qs.set('barang_id', barangId);
        const res = await apiRequest(`/laporan/kartu-stok?${qs.toString()}`);
        setKartuReport(res.data);
      } else if (mainTab === 'mutasi') {
        const qsBm = new URLSearchParams({ from, to });
        if (supplierId) qsBm.set('supplier_id', supplierId);
        const qsBk = new URLSearchParams({ from, to });
        if (pelangganId) qsBk.set('pelanggan_id', pelangganId);
        const [bm, bk] = await Promise.all([
          apiRequest(`/laporan/barang-masuk?${qsBm.toString()}`),
          apiRequest(`/laporan/barang-keluar?${qsBk.toString()}`),
        ]);
        setBmReport(bm);
        setBkReport(bk);
      } else if (mainTab === 'stok') {
        const [st, op] = await Promise.all([
          apiRequest(`/laporan/stok-persediaan${kategoriId ? `?kategori_id=${kategoriId}` : ''}`),
          apiRequest(`/laporan/stock-opname?from=${from}&to=${to}`),
        ]);
        setStokReport(st);
        setOpnameReport(op);
      }
    } catch (e) {
      setError(e.message || 'Gagal memuat data laporan.');
    } finally {
      setLoading(false);
    }
  }, [mainTab, from, to, kategoriId, supplierId, pelangganId, barangId, debouncedQ]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const setPreset = (key) => {
    const today = todayYMD();
    if (key === 'today') {
      setFrom(today);
      setTo(today);
    } else if (key === '7d') {
      setFrom(daysAgoYMD(6));
      setTo(today);
    } else if (key === 'month') {
      setFrom(monthStartYMD());
      setTo(today);
    } else if (key === '30d') {
      setFrom(daysAgoYMD(29));
      setTo(today);
    }
  };

  const getCurrentExportType = () => {
    if (mainTab === 'keuntungan') {
      if (subTab === 'kategori') return 'keuntungan-kategori';
      if (subTab === 'harian') return 'keuntungan-periode';
      return 'keuntungan-barang';
    }
    if (mainTab === 'kartu-stok') return 'kartu-stok';
    if (mainTab === 'mutasi') return subTab === 'masuk' ? 'barang-masuk' : 'barang-keluar';
    return subTab === 'opname' ? 'stock-opname' : 'stok-persediaan';
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setError('');
    try {
      const exportType = getCurrentExportType();
      await downloadFile(
        '/laporan/export-excel',
        {
          type: exportType,
          from,
          to,
          ...(kategoriId ? { kategori_id: kategoriId } : {}),
          ...(supplierId ? { supplier_id: supplierId } : {}),
          ...(pelangganId ? { pelanggan_id: pelangganId } : {}),
          ...(barangId ? { barang_id: barangId } : {}),
          ...(q ? { q } : {}),
        },
        `laporan-${exportType}-${from}_sd_${to}.xlsx`
      );
    } catch (e) {
      setError(e.message || 'Gagal mengunduh file Excel.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Print-Only Formal Header (PRD F-RPT-10) */}
      <div className="hidden print-only-header border-b-2 border-black pb-2 mb-4">
        <div className="text-lg font-bold uppercase">{profilToko?.nama_toko || 'Demo Koperasi'}</div>
        <div className="text-xs">
          Periode: {formatDateID(from)} s/d {formatDateID(to)} | Dicetak: {formatDateID(todayYMD())} WIB
        </div>
      </div>

      {/* Screen Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Laporan &amp; Analitik Koperasi</h1>
          <p className="text-xs text-text-muted">
            Keuntungan &amp; margin, pergerakan barang masuk/keluar, kartu stok, nilai persediaan, dan stock opname — ekspor Excel (.xlsx) &amp; PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportExcel}
            className="btn-success text-xs"
          >
            <span className="material-symbols-outlined text-[16px]">table_chart</span>
            {exporting ? 'Menyiapkan Excel...' : 'Export Excel (.xlsx)'}
          </button>
          <button type="button" onClick={() => window.print()} className="btn-dark text-xs">
            <span className="material-symbols-outlined text-[16px]">picture_as_pdf</span>
            Cetak / Export PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-badge-danger-bg border border-stat-red/30 text-badge-danger-text px-4 py-2 rounded text-xs font-semibold no-print">
          {error}
        </div>
      )}

      {/* Main Report Group Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 no-print">
        {[
          { key: 'keuntungan', label: 'Keuntungan & Margin', icon: 'trending_up' },
          { key: 'kartu-stok', label: 'Kartu Riwayat Stok', icon: 'receipt_long' },
          { key: 'mutasi', label: 'Barang Masuk / Keluar', icon: 'sync_alt' },
          { key: 'stok', label: 'Stok & Stock Opname', icon: 'inventory' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSearchParams({ tab: t.key })}
            className={`px-3.5 py-2 text-xs font-bold rounded flex items-center gap-1.5 border transition ${
              mainTab === t.key
                ? 'bg-header-teal text-white border-header-teal shadow-sm'
                : 'bg-surface-white text-text-primary border-border-neutral hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </div>

      {/* Global Period Filter Bar */}
      <div className="card-enterprise p-3.5 flex flex-wrap items-end gap-3 no-print">
        <div>
          <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
            Preset Periode
          </label>
          <div className="flex items-center gap-1">
            {[
              { k: 'today', l: 'Hari Ini' },
              { k: '7d', l: '7 Hari' },
              { k: 'month', l: 'Bulan Ini' },
              { k: '30d', l: '30 Hari' },
            ].map((p) => (
              <button
                key={p.k}
                type="button"
                onClick={() => setPreset(p.k)}
                className="px-2.5 py-1.5 text-xs bg-canvas-bg hover:bg-primary hover:text-white border border-border-neutral rounded font-semibold transition"
              >
                {p.l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">Dari</label>
          <input
            type="date"
            className="input-enterprise w-36 font-code-num"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">Sampai</label>
          <input
            type="date"
            className="input-enterprise w-36 font-code-num"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        {(mainTab === 'keuntungan' || mainTab === 'stok') && (
          <div>
            <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
              Kategori
            </label>
            <select
              className="input-enterprise w-44"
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
        )}
        {mainTab === 'kartu-stok' && (
          <div className="min-w-[240px]">
            <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
              Filter Barang (Kosong = Rekap Semua)
            </label>
            <select
              className="input-enterprise"
              value={barangId}
              onChange={(e) => setBarangId(e.target.value)}
            >
              <option value="">Semua Barang (Rekap Saldo)</option>
              {barangList.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.kode} — {b.nama}
                </option>
              ))}
            </select>
          </div>
        )}
        {mainTab === 'mutasi' && subTab === 'masuk' && (
          <div>
            <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
              Supplier
            </label>
            <select
              className="input-enterprise w-48"
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
            >
              <option value="">Semua Supplier</option>
              {supplierList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nama}
                </option>
              ))}
            </select>
          </div>
        )}
        {mainTab === 'mutasi' && subTab === 'keluar' && (
          <div>
            <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
              Pelanggan
            </label>
            <select
              className="input-enterprise w-48"
              value={pelangganId}
              onChange={(e) => setPelangganId(e.target.value)}
            >
              <option value="">Semua Pelanggan</option>
              {pelangganList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
          </div>
        )}
        <button type="button" onClick={loadReports} className="btn-secondary py-1.5" title="Muat Ulang">
          <span className="material-symbols-outlined text-[18px]">refresh</span>
        </button>
      </div>

      {loading && (
        <div className="py-6 text-center text-xs text-text-muted">Memproses data laporan...</div>
      )}

      {/* ==================== TAB 1: KEUNTUNGAN & MARGIN (PRD F-RPT-01..03, Stitch 10) ==================== */}
      {mainTab === 'keuntungan' && periodeData && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="card-enterprise p-3 border-t-4 border-t-stat-blue">
              <div className="text-[11px] font-bold uppercase text-text-muted">Pendapatan</div>
              <div className="text-base font-bold font-code-num text-text-primary mt-0.5">
                {formatRp(periodeData.summary.pendapatan)}
              </div>
              <div className="text-[11px] text-text-muted">
                {periodeData.summary.jumlah_transaksi} transaksi
              </div>
            </div>
            <div className="card-enterprise p-3 border-t-4 border-t-secondary">
              <div className="text-[11px] font-bold uppercase text-text-muted">Total HPP</div>
              <div className="text-base font-bold font-code-num text-text-primary mt-0.5">
                {formatRp(periodeData.summary.total_hpp)}
              </div>
            </div>
            <div className="card-enterprise p-3 border-t-4 border-t-stat-green">
              <div className="text-[11px] font-bold uppercase text-text-muted">Laba Kotor</div>
              <div className="text-base font-bold font-code-num text-stat-green mt-0.5">
                {formatRp(periodeData.summary.laba_kotor)}
              </div>
            </div>
            <div className="card-enterprise p-3 border-t-4 border-t-stat-red">
              <div className="text-[11px] font-bold uppercase text-text-muted">Rugi Opname</div>
              <div className="text-base font-bold font-code-num text-stat-red mt-0.5">
                {formatRp(periodeData.summary.kerugian_persediaan)}
              </div>
            </div>
            <div className="card-enterprise p-3 border-t-4 border-t-primary">
              <div className="text-[11px] font-bold uppercase text-text-muted">Laba Bersih Stok</div>
              <div className="text-base font-bold font-code-num text-primary mt-0.5">
                {formatRp(periodeData.summary.laba_bersih_persediaan)}
              </div>
            </div>
            <div className="card-enterprise p-3 border-t-4 border-t-stat-orange">
              <div className="text-[11px] font-bold uppercase text-text-muted">Margin Kotor</div>
              <div className="text-xl font-bold font-code-num text-stat-orange mt-0.5">
                {formatPercent(periodeData.summary.margin_persen)}
              </div>
            </div>
          </div>

          {/* Trend Chart + Category Margin Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 card-enterprise p-4">
              <h2 className="text-sm font-bold text-text-primary mb-2">
                Tren Laba &amp; Omset Harian ({formatDateID(from)} &ndash; {formatDateID(to)})
              </h2>
              <ProfitTrendChart rows={periodeData.tren_harian} />
            </div>
            <div className="lg:col-span-4 card-enterprise p-4">
              <h2 className="text-sm font-bold text-text-primary mb-3">Margin per Kategori</h2>
              <div className="space-y-2.5">
                {perKategoriData.length === 0 ? (
                  <p className="text-xs text-text-muted">Belum ada data penjualan.</p>
                ) : (
                  perKategoriData.map((k) => (
                    <div key={k.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-text-primary truncate">{k.kategori}</span>
                        <span className="font-code-num font-bold text-stat-green">
                          {formatRp(k.laba_kotor)} ({formatPercent(k.margin_persen)})
                        </span>
                      </div>
                      <div className="w-full h-2 bg-surface-container rounded overflow-hidden">
                        <div
                          className="h-full bg-stat-green"
                          style={{ width: `${Math.min(100, Math.max(4, k.kontribusi_persen))}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Detail Sub-tabs */}
          <div className="card-enterprise overflow-hidden">
            <div className="px-4 py-3 border-b border-border-neutral flex flex-wrap items-center justify-between gap-2 no-print">
              <div className="flex items-center gap-1.5">
                {[
                  { k: 'barang', l: 'Keuntungan per Barang (F-RPT-02)' },
                  { k: 'kategori', l: 'Keuntungan per Kategori (F-RPT-03)' },
                  { k: 'harian', l: 'Rincian Harian (F-RPT-01)' },
                ].map((st) => (
                  <button
                    key={st.k}
                    type="button"
                    onClick={() => setSubTab(st.k)}
                    className={`px-3 py-1.5 text-xs font-bold rounded ${
                      subTab === st.k
                        ? 'bg-primary text-white'
                        : 'bg-canvas-bg text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {st.l}
                  </button>
                ))}
              </div>
              {subTab === 'barang' && (
                <input
                  type="text"
                  className="input-enterprise w-56"
                  placeholder="Cari nama barang / kode..."
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              )}
            </div>

            <div className="overflow-x-auto">
              {subTab === 'barang' && (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                      <th className="py-2.5 px-3 text-left">No</th>
                      <th className="py-2.5 px-3 text-left">Kode</th>
                      <th className="py-2.5 px-3 text-left">Nama Produk</th>
                      <th className="py-2.5 px-3 text-left">Kategori</th>
                      <th className="py-2.5 px-3 text-right">Qty Terjual</th>
                      <th className="py-2.5 px-3 text-right">Pendapatan</th>
                      <th className="py-2.5 px-3 text-right">Total HPP</th>
                      <th className="py-2.5 px-3 text-right text-stat-green">Laba Kotor</th>
                      <th className="py-2.5 px-3 text-right">Margin</th>
                      <th className="py-2.5 px-3 text-right">Kontribusi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container">
                    {perBarangData.map((r, i) => (
                      <tr key={r.id} className="hover:bg-surface-container-low/50">
                        <td className="py-2.5 px-3 font-code-num text-text-muted">{i + 1}</td>
                        <td className="py-2.5 px-3 font-code-num text-secondary">{r.kode}</td>
                        <td className="py-2.5 px-3 font-semibold">{r.nama}</td>
                        <td className="py-2.5 px-3 text-text-muted">{r.kategori}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">
                          {formatNum(r.qty_terjual)} {r.satuan}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num">{formatRp(r.pendapatan)}</td>
                        <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                          {formatRp(r.total_hpp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                          {formatRp(r.laba_kotor)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold">
                          {formatPercent(r.margin_persen)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                          {formatPercent(r.kontribusi_persen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {subTab === 'kategori' && (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                      <th className="py-2.5 px-3 text-left">Kategori</th>
                      <th className="py-2.5 px-3 text-right">Jml Produk</th>
                      <th className="py-2.5 px-3 text-right">Qty Terjual</th>
                      <th className="py-2.5 px-3 text-right">Pendapatan</th>
                      <th className="py-2.5 px-3 text-right">Total HPP</th>
                      <th className="py-2.5 px-3 text-right text-stat-green">Laba Kotor</th>
                      <th className="py-2.5 px-3 text-right">Margin</th>
                      <th className="py-2.5 px-3 text-right">Kontribusi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container">
                    {perKategoriData.map((r) => (
                      <tr key={r.id} className="hover:bg-surface-container-low/50">
                        <td className="py-2.5 px-3 font-semibold">{r.kategori}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">{r.jumlah_produk}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">{formatNum(r.qty_terjual)}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">{formatRp(r.pendapatan)}</td>
                        <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                          {formatRp(r.total_hpp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                          {formatRp(r.laba_kotor)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold">
                          {formatPercent(r.margin_persen)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num">
                          {formatPercent(r.kontribusi_persen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {subTab === 'harian' && (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                      <th className="py-2.5 px-3 text-left">Tanggal</th>
                      <th className="py-2.5 px-3 text-right">Transaksi</th>
                      <th className="py-2.5 px-3 text-right">Pendapatan</th>
                      <th className="py-2.5 px-3 text-right">Total HPP</th>
                      <th className="py-2.5 px-3 text-right text-stat-green">Laba Kotor</th>
                      <th className="py-2.5 px-3 text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container">
                    {periodeData.tren_harian.map((r) => (
                      <tr key={r.tanggal} className="hover:bg-surface-container-low/50">
                        <td className="py-2.5 px-3 font-code-num font-semibold">{formatDateID(r.tanggal)}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">{r.transaksi}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">{formatRp(r.pendapatan)}</td>
                        <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                          {formatRp(r.total_hpp)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                          {formatRp(r.laba_kotor)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold">
                          {formatPercent(r.margin_persen)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: KARTU STOK (PRD F-RPT-07) ==================== */}
      {mainTab === 'kartu-stok' && kartuReport && (
        <div className="card-enterprise overflow-hidden">
          {Array.isArray(kartuReport) ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left">Kode</th>
                    <th className="py-2.5 px-3 text-left">Nama Barang</th>
                    <th className="py-2.5 px-3 text-left">Kategori</th>
                    <th className="py-2.5 px-3 text-center">Satuan</th>
                    <th className="py-2.5 px-3 text-right">Saldo Awal</th>
                    <th className="py-2.5 px-3 text-right text-stat-green">Masuk (+)</th>
                    <th className="py-2.5 px-3 text-right text-stat-red">Keluar (-)</th>
                    <th className="py-2.5 px-3 text-right">Penyesuaian</th>
                    <th className="py-2.5 px-3 text-right font-bold">Saldo Akhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {kartuReport.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setBarangId(String(r.id))}
                      className="hover:bg-surface-container-low/60 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-code-num text-primary font-semibold">{r.kode}</td>
                      <td className="py-2.5 px-3 font-semibold">{r.nama}</td>
                      <td className="py-2.5 px-3 text-text-muted">{r.kategori}</td>
                      <td className="py-2.5 px-3 text-center">{r.satuan}</td>
                      <td className="py-2.5 px-3 text-right font-code-num">{formatNum(r.saldo_awal)}</td>
                      <td className="py-2.5 px-3 text-right font-code-num text-stat-green font-semibold">
                        +{formatNum(r.masuk)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num text-stat-red font-semibold">
                        -{formatNum(r.keluar)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num">{formatNum(r.penyesuaian)}</td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold text-text-primary">
                        {formatNum(r.saldo_akhir)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div>
              <div className="p-3.5 bg-surface-container-low border-b border-border-neutral flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <strong className="text-sm text-primary">
                    {kartuReport.barang?.kode} — {kartuReport.barang?.nama}
                  </strong>{' '}
                  ({kartuReport.barang?.satuan})
                </div>
                <div className="font-code-num flex gap-4">
                  <span>
                    Saldo Awal: <strong>{formatNum(kartuReport.saldo_awal)}</strong>
                  </span>
                  <span>
                    Saldo Akhir: <strong className="text-primary">{formatNum(kartuReport.saldo_akhir)}</strong>
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                      <th className="py-2.5 px-3 text-left">Tanggal</th>
                      <th className="py-2.5 px-3 text-left">Referensi</th>
                      <th className="py-2.5 px-3 text-center">Jenis</th>
                      <th className="py-2.5 px-3 text-left">Keterangan</th>
                      <th className="py-2.5 px-3 text-right">Harga/HPP</th>
                      <th className="py-2.5 px-3 text-right text-stat-green">Masuk</th>
                      <th className="py-2.5 px-3 text-right text-stat-red">Keluar</th>
                      <th className="py-2.5 px-3 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container">
                    {(kartuReport.mutasi || []).map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 px-3 font-code-num">{formatDateTimeID(m.tanggal)}</td>
                        <td className="py-2 px-3 font-code-num font-semibold text-primary">{m.referensi_no}</td>
                        <td className="py-2 px-3 text-center font-bold">{m.jenis}</td>
                        <td className="py-2 px-3">{m.keterangan}</td>
                        <td className="py-2 px-3 text-right font-code-num">{formatRp(m.harga_satuan)}</td>
                        <td className="py-2 px-3 text-right font-code-num text-stat-green font-bold">
                          {m.qty_masuk > 0 ? `+${formatNum(m.qty_masuk)}` : '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-code-num text-stat-red font-bold">
                          {m.qty_keluar > 0 ? `-${formatNum(m.qty_keluar)}` : '-'}
                        </td>
                        <td className="py-2 px-3 text-right font-code-num font-bold">
                          {formatNum(m.saldo_setelah)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: BARANG MASUK & KELUAR (PRD F-RPT-04 & F-RPT-05) ==================== */}
      {mainTab === 'mutasi' && (
        <div className="card-enterprise overflow-hidden">
          <div className="px-4 py-3 border-b border-border-neutral flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 no-print">
              <button
                type="button"
                onClick={() => setSubTab('keluar')}
                className={`px-3 py-1.5 text-xs font-bold rounded ${
                  subTab === 'keluar' ? 'bg-primary text-white' : 'bg-canvas-bg text-text-muted'
                }`}
              >
                Laporan Penjualan / Barang Keluar (F-RPT-05)
              </button>
              <button
                type="button"
                onClick={() => setSubTab('masuk')}
                className={`px-3 py-1.5 text-xs font-bold rounded ${
                  subTab === 'masuk' ? 'bg-primary text-white' : 'bg-canvas-bg text-text-muted'
                }`}
              >
                Laporan Pembelian / Barang Masuk (F-RPT-04)
              </button>
            </div>
            <div className="text-xs font-code-num font-bold text-primary">
              {subTab === 'masuk'
                ? `Total Pembelian Aktif: ${formatRp(bmReport.total_pembelian)}`
                : `Total Penjualan Aktif: ${formatRp(bkReport.summary?.total_pendapatan)} | Laba: ${formatRp(
                    bkReport.summary?.total_laba
                  )}`}
            </div>
          </div>

          <div className="overflow-x-auto">
            {subTab === 'masuk' ? (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left">No. Transaksi</th>
                    <th className="py-2.5 px-3 text-left">Tanggal</th>
                    <th className="py-2.5 px-3 text-left">Supplier</th>
                    <th className="py-2.5 px-3 text-left">No. Referensi</th>
                    <th className="py-2.5 px-3 text-right">Item / Qty</th>
                    <th className="py-2.5 px-3 text-right">Total Pembelian</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {bmReport.items.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-code-num font-bold text-primary">{r.no_transaksi}</td>
                      <td className="py-2.5 px-3 font-code-num">{formatDateTimeID(r.tanggal)}</td>
                      <td className="py-2.5 px-3 font-medium">{r.supplier}</td>
                      <td className="py-2.5 px-3 font-code-num text-text-muted">{r.no_referensi || '-'}</td>
                      <td className="py-2.5 px-3 text-right font-code-num">
                        {r.jumlah_item} ({formatNum(r.total_qty)})
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold">{formatRp(r.total)}</td>
                      <td className="py-2.5 px-3 text-center font-bold">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left">No. Transaksi</th>
                    <th className="py-2.5 px-3 text-left">Tanggal</th>
                    <th className="py-2.5 px-3 text-left">Pelanggan</th>
                    <th className="py-2.5 px-3 text-center">Metode</th>
                    <th className="py-2.5 px-3 text-right">Pendapatan</th>
                    <th className="py-2.5 px-3 text-right">HPP</th>
                    <th className="py-2.5 px-3 text-right text-stat-green">Laba Kotor</th>
                    <th className="py-2.5 px-3 text-right">Margin</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {bkReport.items.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-code-num font-bold text-primary">{r.no_transaksi}</td>
                      <td className="py-2.5 px-3 font-code-num">{formatDateTimeID(r.tanggal)}</td>
                      <td className="py-2.5 px-3 font-medium">{r.pelanggan}</td>
                      <td className="py-2.5 px-3 text-center font-bold">{r.metode_pembayaran}</td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold">{formatRp(r.total)}</td>
                      <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                        {formatRp(r.total_hpp)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                        {formatRp(r.total_laba)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num">
                        {formatPercent(r.margin_persen)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{r.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: STOK & STOCK OPNAME (PRD F-RPT-06 & F-RPT-08) ==================== */}
      {mainTab === 'stok' && (
        <div className="card-enterprise overflow-hidden">
          <div className="px-4 py-3 border-b border-border-neutral flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 no-print">
              <button
                type="button"
                onClick={() => setSubTab('persediaan')}
                className={`px-3 py-1.5 text-xs font-bold rounded ${
                  subTab === 'persediaan' ? 'bg-primary text-white' : 'bg-canvas-bg text-text-muted'
                }`}
              >
                Stok &amp; Nilai Persediaan (F-RPT-06)
              </button>
              <button
                type="button"
                onClick={() => setSubTab('opname')}
                className={`px-3 py-1.5 text-xs font-bold rounded ${
                  subTab === 'opname' ? 'bg-primary text-white' : 'bg-canvas-bg text-text-muted'
                }`}
              >
                Laporan Stock Opname (F-RPT-08)
              </button>
            </div>
            {subTab === 'persediaan' && (
              <div className="text-xs font-code-num font-bold text-stat-green">
                Total Nilai Persediaan: {formatRp(stokReport.total_nilai_persediaan)}
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            {subTab === 'persediaan' ? (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left">Kode</th>
                    <th className="py-2.5 px-3 text-left">Nama Barang</th>
                    <th className="py-2.5 px-3 text-left">Kategori</th>
                    <th className="py-2.5 px-3 text-right">Stok</th>
                    <th className="py-2.5 px-3 text-right">HPP Rata2</th>
                    <th className="py-2.5 px-3 text-right">Harga Jual</th>
                    <th className="py-2.5 px-3 text-right font-bold">Nilai Persediaan</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {stokReport.items.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 px-3 font-code-num text-secondary">{r.kode}</td>
                      <td className="py-2.5 px-3 font-semibold">{r.nama}</td>
                      <td className="py-2.5 px-3 text-text-muted">{r.kategori}</td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold">
                        {formatNum(r.stok)} {r.satuan}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num">{formatRp(r.hpp)}</td>
                      <td className="py-2.5 px-3 text-right font-code-num">{formatRp(r.harga_jual)}</td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold text-primary">
                        {formatRp(r.nilai_persediaan)}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold">{r.status_stok}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left">No. Opname</th>
                    <th className="py-2.5 px-3 text-left">Tanggal</th>
                    <th className="py-2.5 px-3 text-left">Barang</th>
                    <th className="py-2.5 px-3 text-right">Sistem</th>
                    <th className="py-2.5 px-3 text-right">Fisik</th>
                    <th className="py-2.5 px-3 text-right">Selisih</th>
                    <th className="py-2.5 px-3 text-right">Nilai Selisih</th>
                    <th className="py-2.5 px-3 text-left">Alasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {opnameReport.details.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-text-muted">
                        Belum ada data stock opname pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    opnameReport.details.map((d, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 px-3 font-code-num font-bold text-primary">
                          {d.no_transaksi}
                        </td>
                        <td className="py-2.5 px-3 font-code-num">{formatDateID(d.tanggal)}</td>
                        <td className="py-2.5 px-3 font-medium">
                          {d.kode} — {d.barang_nama}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num">{formatNum(d.stok_sistem)}</td>
                        <td className="py-2.5 px-3 text-right font-code-num">{formatNum(d.stok_fisik)}</td>
                        <td
                          className={`py-2.5 px-3 text-right font-code-num font-bold ${
                            d.selisih < 0 ? 'text-stat-red' : d.selisih > 0 ? 'text-stat-green' : ''
                          }`}
                        >
                          {d.selisih > 0 ? `+${formatNum(d.selisih)}` : formatNum(d.selisih)}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-code-num font-bold ${
                            d.nilai_selisih < 0 ? 'text-stat-red' : 'text-stat-green'
                          }`}
                        >
                          {formatRp(d.nilai_selisih)}
                        </td>
                        <td className="py-2.5 px-3">
                          {d.alasan || '-'} {d.catatan ? `(${d.catatan})` : ''}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
