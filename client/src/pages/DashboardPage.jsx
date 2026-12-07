import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api';
import { formatRp, formatNum, formatPercent, formatDateTimeID } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import ReceiptModal from '../components/ReceiptModal';

export default function DashboardPage() {
  const { profilToko } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topTab, setTopTab] = useState('profitable'); // profitable | bestselling
  const [receiptTrx, setReceiptTrx] = useState(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/dashboard');
      setData(res);
    } catch (e) {
      setError(e.message || 'Gagal memuat data dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const openReceipt = async (bkId) => {
    setError('');
    try {
      const detail = await apiRequest(`/barang-keluar/${bkId}`);
      setReceiptTrx(detail);
    } catch (e) {
      setError(e.message || 'Gagal memuat nota penjualan.');
    }
  };

  if (loading && !data) {
    return (
      <div className="py-16 text-center text-text-muted text-sm">Memuat ringkasan dashboard...</div>
    );
  }

  if (!data) {
    return (
      <div className="py-16 text-center space-y-3">
        <div className="text-sm font-semibold text-badge-danger-text">
          {error || 'Gagal memuat ringkasan dashboard.'}
        </div>
        <button type="button" onClick={loadDashboard} className="btn-primary text-xs">
          Coba Lagi
        </button>
      </div>
    );
  }

  const { kpi, top_profitable, top_bestselling, low_stock_items, recent_transactions } = data;
  const store = data.profil_toko || profilToko || {};

  return (
    <div className="space-y-5">
      {/* Header & Breadcrumb (Stitch 05) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h1 className="text-2xl font-bold text-text-primary tracking-tight">Dashboard</h1>
          <span className="text-sm text-text-muted">Control panel</span>
        </div>
        <nav className="flex items-center gap-1.5 text-xs text-text-muted">
          <span className="material-symbols-outlined text-[15px] text-stat-blue">home</span>
          <span>Home</span>
          <span>/</span>
          <span className="text-text-primary font-semibold">Dashboard</span>
        </nav>
      </div>

      {/* Primary KPI Stat Cards (AdminLTE 4-column grid) */}
      {error && (
        <div className="bg-badge-danger-bg border border-stat-red/30 text-badge-danger-text px-4 py-2 rounded text-xs font-semibold">
          {error}
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Total Barang (Hijau) */}
        <div className="bg-stat-green text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10 flex flex-col">
            <span className="text-3xl font-bold font-code-num leading-tight">{kpi.total_barang}</span>
            <p className="text-sm text-white/90 font-medium mt-0.5">Total Barang Terdaftar</p>
            <span className="font-code-num text-xs text-white/80 mt-1">
              {kpi.total_kategori} Kategori Aktif
            </span>
          </div>
          <span className="material-symbols-outlined text-[52px] text-white/20 absolute right-2 top-2 pointer-events-none group-hover:scale-110 transition-transform">
            bar_chart
          </span>
          <Link
            to="/barang"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 z-10"
          >
            <span>Lihat Katalog Barang</span>
            <span className="material-symbols-outlined text-[14px]">arrow_circle_right</span>
          </Link>
        </div>

        {/* Card 2: Stok Menipis / Habis (Oranye) */}
        <div className="bg-stat-orange text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10 flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-3xl font-bold font-code-num leading-tight">
                {kpi.stok_kritis_total}
              </span>
              {kpi.stok_kritis_total > 0 && (
                <span className="bg-stat-red text-white text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                  Kritis
                </span>
              )}
            </div>
            <p className="text-sm text-white/90 font-medium mt-0.5">Stok Menipis / Habis</p>
            <span className="font-code-num text-xs text-white/85 mt-1">
              {kpi.stok_habis} Habis Total, {kpi.stok_menipis} &le; Min
            </span>
          </div>
          <span className="material-symbols-outlined text-[52px] text-white/20 absolute right-2 top-2 pointer-events-none group-hover:scale-110 transition-transform">
            warning
          </span>
          <a
            href="#alert-stok-section"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 z-10"
          >
            <span>Lihat Daftar Restock</span>
            <span className="material-symbols-outlined text-[14px]">arrow_circle_right</span>
          </a>
        </div>

        {/* Card 3: Mitra Supplier (Merah) */}
        <div className="bg-stat-red text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10 flex flex-col">
            <span className="text-3xl font-bold font-code-num leading-tight">{kpi.total_supplier}</span>
            <p className="text-sm text-white/90 font-medium mt-0.5">Mitra Supplier Aktif</p>
            <span className="font-code-num text-xs text-white/80 mt-1">
              {kpi.margin_negatif_count > 0
                ? `${kpi.margin_negatif_count} Barang Margin Negatif!`
                : 'Semua Margin Positif'}
            </span>
          </div>
          <span className="material-symbols-outlined text-[52px] text-white/20 absolute right-2 top-2 pointer-events-none group-hover:scale-110 transition-transform">
            local_shipping
          </span>
          <Link
            to="/master/supplier"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 z-10"
          >
            <span>Kelola Data Supplier</span>
            <span className="material-symbols-outlined text-[14px]">arrow_circle_right</span>
          </Link>
        </div>

        {/* Card 4: Total Nilai Persediaan (Cyan) */}
        <div className="bg-stat-cyan text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10 flex flex-col">
            <span className="text-xl font-bold font-code-num leading-tight mt-1">
              {formatRp(kpi.total_nilai_persediaan)}
            </span>
            <p className="text-sm text-white/95 font-medium mt-1">Total Nilai Persediaan</p>
            <span className="text-xs text-white/85 mt-1">Berdasarkan HPP Rata-rata</span>
          </div>
          <span className="material-symbols-outlined text-[52px] text-white/20 absolute right-2 top-2 pointer-events-none group-hover:scale-110 transition-transform">
            account_balance_wallet
          </span>
          <Link
            to="/laporan?tab=stok"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1.5 z-10"
          >
            <span>Laporan Nilai Aset</span>
            <span className="material-symbols-outlined text-[14px]">arrow_circle_right</span>
          </Link>
        </div>
      </div>

      {/* Secondary Financial Stat Row (3 columns) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Penjualan Hari Ini */}
        <div className="bg-stat-purple text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10">
            <div className="font-code-num text-xl font-bold">{formatRp(kpi.hari_ini.pendapatan)}</div>
            <p className="text-sm font-semibold text-white/95 mt-0.5">Penjualan Hari Ini</p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="bg-white/20 text-white text-[11px] font-code-num px-2 py-0.5 rounded font-bold">
                {kpi.hari_ini.jumlah_transaksi} Transaksi
              </span>
              <span className="text-white/80 text-xs font-code-num">
                Rata2 {formatRp(kpi.hari_ini.rata_rata)}
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[48px] text-white/15 absolute right-2 top-2 pointer-events-none">
            point_of_sale
          </span>
          <Link
            to="/transaksi/barang-keluar"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1 z-10"
          >
            <span>Buka Kasir &amp; Riwayat Harian</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>

        {/* Laba Kotor Hari Ini */}
        <div className="bg-gradient-to-r from-stat-orange to-[#e67e22] text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10">
            <div className="font-code-num text-xl font-bold">{formatRp(kpi.hari_ini.laba_kotor)}</div>
            <p className="text-sm font-semibold text-white/95 mt-0.5">Laba Kotor Hari Ini</p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="bg-white text-stat-orange text-[11px] font-code-num px-2 py-0.5 rounded font-bold">
                Margin {formatPercent(kpi.hari_ini.margin_persen)}
              </span>
              <span className="text-white/90 text-xs font-code-num">
                HPP {formatRp(kpi.hari_ini.total_hpp)}
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[48px] text-white/15 absolute right-2 top-2 pointer-events-none">
            trending_up
          </span>
          <Link
            to="/laporan?tab=keuntungan"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1 z-10"
          >
            <span>Rincian Margin Harian</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>

        {/* Laba Bulan Ini */}
        <div className="bg-stat-blue text-white rounded-md shadow-sm relative overflow-hidden flex flex-col justify-between group">
          <div className="p-4 relative z-10">
            <div className="font-code-num text-xl font-bold">{formatRp(kpi.bulan_ini.laba_kotor)}</div>
            <p className="text-sm font-semibold text-white/95 mt-0.5">
              Laba Kotor Bulan Ini ({data.month})
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="bg-tertiary-fixed text-on-tertiary-fixed text-[11px] font-code-num px-2 py-0.5 rounded font-bold">
                Margin {formatPercent(kpi.bulan_ini.margin_persen)}
              </span>
              <span className="text-white/85 text-xs font-code-num">
                Omset: {formatRp(kpi.bulan_ini.pendapatan)}
              </span>
            </div>
          </div>
          <span className="material-symbols-outlined text-[48px] text-white/15 absolute right-2 top-2 pointer-events-none">
            payments
          </span>
          <Link
            to="/laporan?tab=keuntungan"
            className="bg-black/15 hover:bg-black/25 transition py-1.5 px-4 text-xs font-semibold flex items-center justify-center gap-1 z-10"
          >
            <span>Laporan Laba Rugi Bulanan</span>
            <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
          </Link>
        </div>
      </div>

      {/* Main Content Tables (Full Width) */}
      <div className="space-y-5">
          {/* Card 1: 5 Barang Paling Menguntungkan / 5 Barang Terlaris (PRD 6.14 + Stitch 05) */}
          <div className="card-enterprise overflow-hidden">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-primary">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-stat-blue text-[20px]">stars</span>
                <h2 className="text-sm sm:text-base font-bold text-text-primary">
                  {topTab === 'profitable'
                    ? '5 Barang Paling Menguntungkan (Bulan Ini)'
                    : '5 Barang Terlaris (Bulan Ini)'}
                </h2>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTopTab('profitable')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded ${
                    topTab === 'profitable'
                      ? 'bg-primary text-white'
                      : 'bg-canvas-bg text-text-muted hover:text-text-primary'
                  }`}
                >
                  Paling Menguntungkan
                </button>
                <button
                  type="button"
                  onClick={() => setTopTab('bestselling')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded ${
                    topTab === 'bestselling'
                      ? 'bg-primary text-white'
                      : 'bg-canvas-bg text-text-muted hover:text-text-primary'
                  }`}
                >
                  Terlaris
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-text-muted text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-left">Kode</th>
                    <th className="py-2.5 px-3 text-left">Nama Barang</th>
                    <th className="py-2.5 px-2 text-center">Satuan</th>
                    <th className="py-2.5 px-3 text-right">Terjual</th>
                    <th className="py-2.5 px-3 text-right">Pendapatan</th>
                    <th className="py-2.5 px-3 text-right text-stat-green">Laba Kotor</th>
                    <th className="py-2.5 px-3 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {(topTab === 'profitable' ? top_profitable : top_bestselling).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-text-muted">
                        Belum ada data penjualan bulan ini.
                      </td>
                    </tr>
                  ) : (
                    (topTab === 'profitable' ? top_profitable : top_bestselling).map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-surface-container-low/60 cursor-pointer"
                        onClick={() => navigate(`/barang/${row.id}`)}
                      >
                        <td className="py-2.5 px-3 font-code-num text-xs text-secondary">{row.kode}</td>
                        <td className="py-2.5 px-3 font-medium text-text-primary">{row.nama}</td>
                        <td className="py-2.5 px-2 text-center text-xs text-text-muted">{row.satuan}</td>
                        <td className="py-2.5 px-3 text-right font-code-num font-semibold">
                          {formatNum(row.qty_terjual)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num">
                          {formatRp(row.pendapatan)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-green">
                          {formatRp(row.laba_kotor)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-code-num">
                          <span className="bg-stat-green/10 text-stat-green px-2 py-0.5 rounded text-xs font-bold">
                            {formatPercent(row.margin_persen)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Card 2: Peringatan Stok Minimum */}
          <div id="alert-stok-section" className="card-enterprise overflow-hidden">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-stat-orange">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-stat-orange text-[20px]">
                  notification_important
                </span>
                <h2 className="text-sm sm:text-base font-bold text-text-primary">
                  Peringatan Stok Minimum (Perlu Restock Segera)
                </h2>
              </div>
              <span className="bg-stat-red/10 text-stat-red text-xs font-bold px-2.5 py-0.5 rounded">
                {kpi.stok_kritis_total} Barang Membutuhkan Order
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-text-muted text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-left">Kode</th>
                    <th className="py-2.5 px-3 text-left">Nama Barang</th>
                    <th className="py-2.5 px-3 text-left">Kategori</th>
                    <th className="py-2.5 px-3 text-right">Stok</th>
                    <th className="py-2.5 px-3 text-right">Min.</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {low_stock_items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-stat-green font-semibold">
                        Semua stok barang berada di atas batas minimum.
                      </td>
                    </tr>
                  ) : (
                    low_stock_items.map((item) => {
                      const habis = item.stok <= 0;
                      return (
                        <tr
                          key={item.id}
                          className={habis ? 'bg-error-container/20' : 'hover:bg-badge-warning-bg/30'}
                        >
                          <td
                            className={`py-2.5 px-3 font-code-num text-xs font-bold ${
                              habis ? 'text-stat-red' : 'text-stat-orange'
                            }`}
                          >
                            {item.kode}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-text-primary">
                            <Link to={`/barang/${item.id}`} className="hover:text-primary hover:underline">
                              {item.nama}
                            </Link>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-text-muted">{item.kategori}</td>
                          <td
                            className={`py-2.5 px-3 text-right font-code-num font-bold ${
                              habis ? 'text-stat-red' : 'text-stat-orange'
                            }`}
                          >
                            {formatNum(item.stok)} {item.satuan}
                          </td>
                          <td className="py-2.5 px-3 text-right font-code-num text-text-muted">
                            {formatNum(item.stok_minimum)} {item.satuan}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                                habis
                                  ? 'bg-stat-red text-white'
                                  : 'bg-badge-warning-bg text-badge-warning-text'
                              }`}
                            >
                              {habis ? 'Habis' : 'Menipis'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => navigate(`/transaksi/barang-masuk?barang_id=${item.id}`)}
                              className="bg-stat-blue hover:bg-primary text-white text-xs font-semibold px-2.5 py-1 rounded inline-flex items-center gap-1"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                add_shopping_cart
                              </span>
                              PO Masuk
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Card 3: Transaksi Terakhir */}
          <div className="card-enterprise overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between border-b-2 border-header-teal">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-header-teal text-[20px]">
                  receipt_long
                </span>
                <h2 className="text-sm sm:text-base font-bold text-text-primary">
                  Transaksi Terakhir (Arus Kas &amp; Barang)
                </h2>
              </div>
              <Link
                to="/laporan?tab=mutasi"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Lihat Semua &rarr;
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-surface-container-low text-text-muted text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 text-left">No. Bukti</th>
                    <th className="py-2.5 px-3 text-center">Tipe</th>
                    <th className="py-2.5 px-3 text-left">Pelanggan / Supplier</th>
                    <th className="py-2.5 px-3 text-left">Waktu</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {recent_transactions.map((t) => (
                    <tr key={`${t.tipe}-${t.id}`} className="hover:bg-surface-container-low/50">
                      <td className="py-2.5 px-3 font-code-num text-xs font-semibold text-primary">
                        {t.no_transaksi}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            t.tipe === 'KELUAR'
                              ? 'bg-stat-purple/15 text-stat-purple'
                              : 'bg-stat-cyan/20 text-stat-blue'
                          }`}
                        >
                          {t.tipe === 'KELUAR' ? 'Penjualan' : 'PO Masuk'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-xs font-medium text-text-primary">
                        {t.rekanan}
                      </td>
                      <td className="py-2.5 px-3 font-code-num text-xs text-text-muted">
                        {formatDateTimeID(t.tanggal)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num font-semibold">
                        {formatRp(t.total)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            t.status === 'BATAL'
                              ? 'bg-badge-danger-bg text-badge-danger-text'
                              : 'bg-stat-green/15 text-stat-green'
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {t.tipe === 'KELUAR' ? (
                          <button
                            type="button"
                            onClick={() => openReceipt(t.id)}
                            className="p-1 text-header-teal hover:bg-surface-container rounded"
                            title="Cetak Nota"
                          >
                            <span className="material-symbols-outlined text-[18px]">print</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => navigate(`/transaksi/barang-masuk?detail=${t.id}`)}
                            className="p-1 text-primary hover:bg-primary/10 rounded"
                            title="Lihat PO"
                          >
                            <span className="material-symbols-outlined text-[18px]">visibility</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
      </div>

      <ReceiptModal
        open={Boolean(receiptTrx)}
        onClose={() => setReceiptTrx(null)}
        transaksi={receiptTrx}
        profilToko={store}
      />
    </div>
  );
}
