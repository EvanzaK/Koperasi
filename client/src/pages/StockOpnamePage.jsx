import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../lib/api';
import { formatRp, formatNum, formatDateTimeID, todayYMD } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';

const ALASAN_OPTIONS = ['Rusak', 'Hilang', 'Salah Input', 'Kedaluwarsa', 'Lainnya'];

export default function StockOpnamePage() {
  const { refreshMe } = useAuth();
  const [view, setView] = useState('workspace'); // workspace | history
  const [sessions, setSessions] = useState([]);
  const [kategoriList, setKategoriList] = useState([]);
  const [allBarang, setAllBarang] = useState([]);

  // Active Opname Form
  const [activeId, setActiveId] = useState(null);
  const [tanggal, setTanggal] = useState(todayYMD());
  const [kategoriId, setKategoriId] = useState('');
  const [catatanSesi, setCatatanSesi] = useState('');
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [detailSession, setDetailSession] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [kats, brgs, hist] = await Promise.all([
        apiRequest('/master/kategori'),
        apiRequest('/barang?aktif=1'),
        apiRequest('/stock-opname'),
      ]);
      setKategoriList(kats);
      setAllBarang(brgs.items || []);
      setSessions(hist);
      return brgs.items || [];
    } catch (e) {
      setError(e.message || 'Gagal memuat data stock opname.');
      return [];
    }
  }, []);

  const startNewSession = useCallback(
    (barangSource, katId = '') => {
      const filtered = katId
        ? barangSource.filter((b) => String(b.kategori_id) === String(katId))
        : barangSource;
      setActiveId(null);
      setTanggal(todayYMD());
      setCatatanSesi('');
      setRows(
        filtered.map((b) => ({
          barang_id: b.id,
          kode: b.kode,
          nama: b.nama,
          kategori: b.kategori_nama,
          satuan: b.satuan_singkatan || b.satuan_nama,
          stok_sistem: b.stok,
          stok_fisik: String(b.stok),
          hpp: b.hpp,
          alasan: '',
          catatan: '',
        }))
      );
      setView('workspace');
    },
    []
  );

  useEffect(() => {
    loadAll().then((brgs) => {
      startNewSession(brgs, '');
    });
  }, [loadAll, startNewSession]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleCategoryChange = (nextKat) => {
    setKategoriId(nextKat);
    if (!activeId) {
      startNewSession(allBarang, nextKat);
    }
  };

  const updateRow = (barangId, field, value) => {
    setRows((prev) =>
      prev.map((r) => (r.barang_id === barangId ? { ...r, [field]: value } : r))
    );
  };

  const handleDeleteDraft = async (session) => {
    if (!window.confirm(`Hapus draft stock opname "${session.no_transaksi}"?`)) return;
    setError('');
    try {
      await apiRequest(`/stock-opname/${session.id}`, { method: 'DELETE' });
      const freshBrgs = await loadAll();
      if (activeId === session.id) {
        setKategoriId('');
        startNewSession(freshBrgs, '');
        setView('history');
      }
      showToast(`Draft ${session.no_transaksi} berhasil dihapus.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const openDraft = async (sessionId) => {
    try {
      const data = await apiRequest(`/stock-opname/${sessionId}`);
      if (data.status === 'FINAL') {
        setDetailSession(data);
        return;
      }
      setActiveId(data.id);
      setTanggal(data.tanggal.slice(0, 10));
      setKategoriId(data.kategori_id ? String(data.kategori_id) : '');
      setCatatanSesi(data.catatan || '');
      setRows(
        (data.items || []).map((i) => ({
          barang_id: i.barang_id,
          kode: i.kode,
          nama: i.barang_nama,
          kategori: i.kategori_nama,
          satuan: i.satuan_singkatan || i.satuan_nama,
          stok_sistem: i.stok_sistem,
          stok_fisik: String(i.stok_fisik),
          hpp: i.hpp_saat_itu,
          alasan: i.alasan || '',
          catatan: i.catatan || '',
        }))
      );
      setView('workspace');
    } catch (e) {
      setError(e.message);
    }
  };

  const computedRows = rows.map((r) => {
    const fisik = r.stok_fisik === '' ? 0 : Number(r.stok_fisik);
    const selisih = Number((fisik - r.stok_sistem).toFixed(2));
    const nilaiSelisih = Number((selisih * r.hpp).toFixed(2));
    return { ...r, fisikNum: fisik, selisih, nilaiSelisih };
  });

  const visibleRows = search.trim()
    ? computedRows.filter(
        (r) =>
          r.kode.toLowerCase().includes(search.toLowerCase()) ||
          r.nama.toLowerCase().includes(search.toLowerCase())
      )
    : computedRows;

  const totalSelisihItem = computedRows.filter((r) => r.selisih !== 0).length;
  const totalSelisihNilai = computedRows.reduce((s, r) => s + r.nilaiSelisih, 0);
  const totalKerugian = computedRows.reduce(
    (s, r) => s + (r.nilaiSelisih < 0 ? Math.abs(r.nilaiSelisih) : 0),
    0
  );

  const submitOpname = async (finalize) => {
    setError('');
    if (finalize) {
      const missingReason = computedRows.find((r) => r.selisih !== 0 && !r.alasan);
      if (missingReason) {
        setConfirmOpen(false);
        return setError(
          `Alasan selisih wajib dipilih untuk "${missingReason.nama}" (selisih ${missingReason.selisih}).`
        );
      }
    }

    setSaving(true);
    try {
      const payload = {
        tanggal,
        kategori_id: kategoriId ? Number(kategoriId) : null,
        catatan: catatanSesi,
        finalize,
        items: computedRows.map((r) => ({
          barang_id: r.barang_id,
          stok_fisik: r.fisikNum,
          alasan: r.alasan,
          catatan: r.catatan,
        })),
      };
      const endpoint = activeId ? `/stock-opname/${activeId}` : '/stock-opname';
      const method = activeId ? 'PUT' : 'POST';
      const saved = await apiRequest(endpoint, { method, body: payload });

      setConfirmOpen(false);
      const freshBrgs = await loadAll();
      refreshMe();

      if (finalize) {
        showToast(
          `Stock Opname ${saved.no_transaksi} difinalisasi! Stok disesuaikan dan tercatat sebagai mutasi Penyesuaian.`
        );
        startNewSession(freshBrgs, '');
        setView('history');
      } else {
        setActiveId(saved.id);
        showToast(`Draft Stock Opname ${saved.no_transaksi} berhasil disimpan sementara.`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">
            Stock Opname &amp; Penyesuaian Fisik
          </h1>
          <p className="text-xs text-text-muted">
            Bandingkan stok sistem dengan stok fisik. Selisih dinilai memakai HPP rata-rata saat ini (tanpa mengubah HPP).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setView('history')}
            className={`text-xs ${view === 'history' ? 'btn-primary' : 'btn-secondary'}`}
          >
            <span className="material-symbols-outlined text-[16px]">history</span>
            Riwayat Opname ({sessions.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setKategoriId('');
              startNewSession(allBarang, '');
            }}
            className={`text-xs ${view === 'workspace' && !activeId ? 'btn-success' : 'btn-secondary'}`}
          >
            <span className="material-symbols-outlined text-[16px]">add_circle</span>
            Sesi Opname Baru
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

      {view === 'workspace' ? (
        <div className="space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="card-enterprise p-3">
              <div className="text-[11px] font-bold uppercase text-text-muted">Barang Diaudit</div>
              <div className="text-xl font-bold font-code-num">{computedRows.length}</div>
            </div>
            <div className="card-enterprise p-3">
              <div className="text-[11px] font-bold uppercase text-text-muted">Item Berselisih</div>
              <div className="text-xl font-bold font-code-num text-stat-orange">
                {totalSelisihItem}
              </div>
            </div>
            <div className="card-enterprise p-3">
              <div className="text-[11px] font-bold uppercase text-text-muted">Nilai Selisih Netto</div>
              <div
                className={`text-lg font-bold font-code-num ${
                  totalSelisihNilai < 0 ? 'text-stat-red' : 'text-stat-green'
                }`}
              >
                {formatRp(totalSelisihNilai)}
              </div>
            </div>
            <div className="card-enterprise p-3">
              <div className="text-[11px] font-bold uppercase text-text-muted">
                Kerugian Persediaan (Minus)
              </div>
              <div className="text-lg font-bold font-code-num text-stat-red">
                {formatRp(totalKerugian)}
              </div>
            </div>
          </div>

          <div className="card-enterprise overflow-hidden">
            <div className="p-3.5 border-b border-border-neutral grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Tanggal Opname
                </label>
                <input
                  type="date"
                  className="input-enterprise font-code-num"
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Cakupan Kategori
                </label>
                <select
                  className="input-enterprise"
                  value={kategoriId}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  disabled={Boolean(activeId)}
                >
                  <option value="">Semua Barang Aktif</option>
                  {kategoriList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-6">
                <label className="block text-[11px] font-bold uppercase text-text-muted mb-1">
                  Cari Barang di Lembar Kerja
                </label>
                <input
                  type="text"
                  className="input-enterprise"
                  placeholder="Ketik kode atau nama barang..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-canvas-bg text-text-muted uppercase border-b-2 border-border-neutral">
                    <th className="py-2.5 px-3 text-left w-8">No</th>
                    <th className="py-2.5 px-3 text-left">Kode &amp; Nama Barang</th>
                    <th className="py-2.5 px-3 text-right">Stok Sistem</th>
                    <th className="py-2.5 px-3 text-right w-28">Stok Fisik</th>
                    <th className="py-2.5 px-3 text-right">Selisih</th>
                    <th className="py-2.5 px-3 text-right">HPP Satuan</th>
                    <th className="py-2.5 px-3 text-right">Nilai Selisih</th>
                    <th className="py-2.5 px-3 text-left w-36">Alasan Selisih</th>
                    <th className="py-2.5 px-3 text-left w-44">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container">
                  {visibleRows.map((r, idx) => (
                    <tr
                      key={r.barang_id}
                      className={
                        r.selisih < 0
                          ? 'bg-badge-danger-bg/20'
                          : r.selisih > 0
                          ? 'bg-stat-green/10'
                          : 'hover:bg-surface-container-low/40'
                      }
                    >
                      <td className="py-2 px-3 font-code-num text-text-muted">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-text-primary">{r.nama}</div>
                        <div className="text-[11px] text-text-muted">
                          <span className="font-code-num">{r.kode}</span> &bull; {r.kategori} ({r.satuan})
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-code-num font-semibold">
                        {formatNum(r.stok_sistem)}
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className="input-enterprise text-right font-code-num font-bold"
                          value={r.stok_fisik}
                          onChange={(e) => updateRow(r.barang_id, 'stok_fisik', e.target.value)}
                        />
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-code-num font-bold ${
                          r.selisih < 0
                            ? 'text-stat-red'
                            : r.selisih > 0
                            ? 'text-stat-green'
                            : 'text-text-muted'
                        }`}
                      >
                        {r.selisih > 0 ? `+${formatNum(r.selisih)}` : formatNum(r.selisih)}
                      </td>
                      <td className="py-2 px-3 text-right font-code-num text-text-muted">
                        {formatRp(r.hpp)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-code-num font-bold ${
                          r.nilaiSelisih < 0
                            ? 'text-stat-red'
                            : r.nilaiSelisih > 0
                            ? 'text-stat-green'
                            : 'text-text-muted'
                        }`}
                      >
                        {formatRp(r.nilaiSelisih)}
                      </td>
                      <td className="py-2 px-3">
                        <select
                          className={`input-enterprise text-xs ${
                            r.selisih !== 0 && !r.alasan ? 'border-stat-red bg-badge-danger-bg/25' : ''
                          }`}
                          value={r.alasan}
                          disabled={r.selisih === 0}
                          onChange={(e) => updateRow(r.barang_id, 'alasan', e.target.value)}
                        >
                          <option value="">{r.selisih === 0 ? '-' : '-- Pilih Alasan * --'}</option>
                          {ALASAN_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          className="input-enterprise text-xs"
                          value={r.catatan}
                          onChange={(e) => updateRow(r.barang_id, 'catatan', e.target.value)}
                          placeholder="Keterangan fisik..."
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-4 border-t border-border-neutral bg-canvas-bg space-y-3">
              <div>
                <label className="block text-xs font-bold uppercase text-text-muted mb-1">
                  Catatan &amp; Risalah Sesi Opname
                </label>
                <textarea
                  rows={2}
                  className="input-enterprise"
                  value={catatanSesi}
                  onChange={(e) => setCatatanSesi(e.target.value)}
                  placeholder="Tuliskan keterangan kondisi gudang atau hasil audit stok..."
                />
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => submitOpname(false)}
                  className="btn-secondary text-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">save</span>
                  Simpan Draft Sementara
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmOpen(true)}
                  className="btn-primary text-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">task_alt</span>
                  Finalisasi Penyesuaian Stok
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* History Table */
        <div className="card-enterprise overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase border-b-2 border-border-neutral">
                  <th className="py-2.5 px-3 text-left">No. Opname</th>
                  <th className="py-2.5 px-3 text-left">Tanggal</th>
                  <th className="py-2.5 px-3 text-left">Cakupan</th>
                  <th className="py-2.5 px-3 text-right">Diperiksa / Selisih</th>
                  <th className="py-2.5 px-3 text-right">Kerugian Persediaan</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-text-muted">
                      Belum ada riwayat stock opname.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-container-low/50">
                      <td className="py-2.5 px-3 font-code-num text-xs font-bold text-primary">
                        {s.no_transaksi}
                      </td>
                      <td className="py-2.5 px-3 font-code-num text-xs text-text-muted">
                        {formatDateTimeID(s.tanggal)}
                      </td>
                      <td className="py-2.5 px-3 text-xs">{s.kategori_nama || 'Semua Barang'}</td>
                      <td className="py-2.5 px-3 text-right font-code-num text-xs">
                        {s.jumlah_barang} item ({s.jumlah_selisih} selisih)
                      </td>
                      <td className="py-2.5 px-3 text-right font-code-num font-bold text-stat-red">
                        {formatRp(s.kerugian_persediaan)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                            s.status === 'FINAL'
                              ? 'bg-stat-green/15 text-stat-green'
                              : 'bg-badge-warning-bg text-badge-warning-text'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDraft(s.id)}
                            className="btn-secondary text-xs py-1 px-2.5"
                          >
                            {s.status === 'FINAL' ? 'Lihat Hasil' : 'Lanjutkan Draft'}
                          </button>
                          {s.status !== 'FINAL' && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDraft(s)}
                              className="p-1.5 rounded text-stat-red hover:bg-stat-red/10"
                              title="Hapus Draft"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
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
      )}

      {/* Confirm Finalize Modal (Stitch 09) */}
      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Apakah Anda yakin ingin memfinalisasi data?"
        subtitle="Sesi opname yang sudah difinalisasi tidak dapat diubah lagi (PRD F-OPN-06)."
        accent="warning"
        maxWidth="max-w-md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setConfirmOpen(false)}>
              Batal &amp; Periksa Kembali
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => submitOpname(true)}
              className="btn-primary"
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
              {saving ? 'Memfinalisasi...' : 'Ya, Finalisasi & Sesuaikan Stok'}
            </button>
          </>
        }
      >
        <div className="space-y-2 text-xs">
          <p className="text-text-primary">
            Stok sistem untuk <strong>{totalSelisihItem} barang berselisih</strong> akan langsung diperbarui sesuai stok fisik dan dicatat pada kartu mutasi stok sebagai <strong>Penyesuaian</strong>.
          </p>
          <div className="p-3 bg-canvas-bg rounded border border-border-neutral space-y-1">
            <div className="flex justify-between">
              <span className="text-text-muted">Nilai Selisih Netto:</span>
              <strong className="font-code-num">{formatRp(totalSelisihNilai)}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Kerugian Persediaan (Minus):</span>
              <strong className="font-code-num text-stat-red">{formatRp(totalKerugian)}</strong>
            </div>
          </div>
        </div>
      </Modal>

      {/* Detail Finalized Opname Modal */}
      <Modal
        open={Boolean(detailSession)}
        onClose={() => setDetailSession(null)}
        title={`Hasil Stock Opname — ${detailSession?.no_transaksi || ''}`}
        subtitle={`Difinalisasi: ${formatDateTimeID(detailSession?.finalized_at)} | ${detailSession?.catatan || '-'}`}
        maxWidth="max-w-4xl"
        footer={
          <button type="button" className="btn-secondary" onClick={() => setDetailSession(null)}>
            Tutup
          </button>
        }
      >
        {detailSession && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-canvas-bg text-text-muted uppercase border-b border-border-neutral">
                  <th className="py-2 px-2 text-left">Barang</th>
                  <th className="py-2 px-2 text-right">Sistem</th>
                  <th className="py-2 px-2 text-right">Fisik</th>
                  <th className="py-2 px-2 text-right">Selisih</th>
                  <th className="py-2 px-2 text-right">HPP</th>
                  <th className="py-2 px-2 text-right">Nilai Selisih</th>
                  <th className="py-2 px-2 text-left">Alasan &amp; Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container">
                {(detailSession.items || []).map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 px-2 font-medium">
                      <span className="font-code-num text-secondary mr-1.5">{i.kode}</span>
                      {i.barang_nama}
                    </td>
                    <td className="py-2 px-2 text-right font-code-num">{formatNum(i.stok_sistem)}</td>
                    <td className="py-2 px-2 text-right font-code-num font-bold">{formatNum(i.stok_fisik)}</td>
                    <td
                      className={`py-2 px-2 text-right font-code-num font-bold ${
                        i.selisih < 0 ? 'text-stat-red' : i.selisih > 0 ? 'text-stat-green' : ''
                      }`}
                    >
                      {i.selisih > 0 ? `+${formatNum(i.selisih)}` : formatNum(i.selisih)}
                    </td>
                    <td className="py-2 px-2 text-right font-code-num">{formatRp(i.hpp_saat_itu)}</td>
                    <td className="py-2 px-2 text-right font-code-num font-bold">
                      {formatRp(i.nilai_selisih)}
                    </td>
                    <td className="py-2 px-2">
                      {i.alasan || '-'} {i.catatan ? `(${i.catatan})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
