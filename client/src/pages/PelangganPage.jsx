import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../lib/api';
import { useDebounce } from '../lib/useDebounce';
import { formatRp } from '../lib/format';
import Modal from '../components/Modal';

export default function PelangganPage() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 300);
  const [aktifFilter, setAktifFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({ nama: '', telepon: '', alamat: '', catatan: '' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedQ) qs.set('q', debouncedQ);
      if (aktifFilter !== 'all') qs.set('aktif', aktifFilter);
      const data = await apiRequest(`/master/pelanggan?${qs.toString()}`);
      setRows(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedQ, aktifFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const openAdd = () => {
    setEditItem(null);
    setForm({ nama: '', telepon: '', alamat: '', catatan: '' });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditItem(item);
    setForm({
      nama: item.nama,
      telepon: item.telepon || '',
      alamat: item.alamat || '',
      catatan: item.catatan || '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editItem) {
        await apiRequest(`/master/pelanggan/${editItem.id}`, { method: 'PUT', body: form });
        showToast('Data pelanggan berhasil diperbarui.');
      } else {
        await apiRequest('/master/pelanggan', { method: 'POST', body: form });
        showToast('Pelanggan baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAktif = async (item) => {
    try {
      await apiRequest(`/master/pelanggan/${item.id}/aktif`, { method: 'PATCH' });
      showToast(`Status pelanggan "${item.nama}" diperbarui.`);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus pelanggan "${item.nama}"?`)) return;
    setError('');
    try {
      await apiRequest(`/master/pelanggan/${item.id}`, { method: 'DELETE' });
      showToast(`Pelanggan "${item.nama}" berhasil dihapus.`);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Data Master Pelanggan</h1>
          <p className="text-xs text-text-muted">
            Daftar anggota &amp; pelanggan koperasi. Pelanggan default &quot;Umum&quot; tersedia otomatis untuk penjualan cepat.
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn-primary">
          <span className="material-symbols-outlined text-[18px]">add</span>
          Tambah Pelanggan
        </button>
      </div>

      {toast && (
        <div className="bg-stat-green/15 border border-stat-green/30 text-tertiary px-4 py-2 rounded text-xs font-semibold">
          {toast}
        </div>
      )}
      {error && !modalOpen && (
        <div className="bg-badge-danger-bg border border-stat-red/30 text-badge-danger-text px-4 py-2 rounded text-xs font-semibold">
          {error}
        </div>
      )}

      <div className="card-enterprise overflow-hidden">
        <div className="p-3.5 border-b border-border-neutral flex flex-col sm:flex-row gap-2.5 justify-between">
          <input
            type="text"
            className="input-enterprise sm:max-w-sm"
            placeholder="Cari nama pelanggan atau no. telepon..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="input-enterprise sm:w-44"
            value={aktifFilter}
            onChange={(e) => setAktifFilter(e.target.value)}
          >
            <option value="all">Semua Status</option>
            <option value="1">Aktif</option>
            <option value="0">Nonaktif</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase tracking-wider border-b-2 border-border-neutral">
                <th className="py-2.5 px-4 text-left w-12">No</th>
                <th className="py-2.5 px-4 text-left">Nama Pelanggan</th>
                <th className="py-2.5 px-4 text-left">No. Telepon</th>
                <th className="py-2.5 px-4 text-left">Alamat</th>
                <th className="py-2.5 px-4 text-right">Transaksi</th>
                <th className="py-2.5 px-4 text-right">Total Belanja</th>
                <th className="py-2.5 px-4 text-center">Status</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-text-muted text-xs">
                    Memuat data pelanggan...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-text-muted text-xs">
                    Tidak ada pelanggan yang cocok.
                  </td>
                </tr>
              ) : (
                rows.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-surface-container-low/50">
                    <td className="py-2.5 px-4 font-code-num text-xs text-text-muted">{idx + 1}</td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-text-primary">{item.nama}</span>
                        {Boolean(item.is_default) && (
                          <span className="bg-primary/15 text-primary text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                            Default
                          </span>
                        )}
                      </div>
                      {item.catatan && <div className="text-xs text-text-muted">{item.catatan}</div>}
                    </td>
                    <td className="py-2.5 px-4 font-code-num text-xs">{item.telepon || '-'}</td>
                    <td className="py-2.5 px-4 text-xs text-text-muted max-w-xs">{item.alamat || '-'}</td>
                    <td className="py-2.5 px-4 text-right font-code-num">{item.jumlah_transaksi}</td>
                    <td className="py-2.5 px-4 text-right font-code-num font-semibold">
                      {formatRp(item.total_belanja)}
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                          item.aktif
                            ? 'bg-stat-green/15 text-stat-green'
                            : 'bg-surface-container text-text-muted'
                        }`}
                      >
                        {item.aktif ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {item.is_default ? (
                        <span className="text-[11px] text-text-muted italic">Terkunci sistem</span>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded text-primary hover:bg-primary/10"
                            title="Edit"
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
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            disabled={item.jumlah_transaksi > 0}
                            className="p-1.5 rounded text-stat-red hover:bg-stat-red/10 disabled:opacity-30 disabled:cursor-not-allowed"
                            title={
                              item.jumlah_transaksi > 0
                                ? 'Sudah punya transaksi — hanya dapat dinonaktifkan'
                                : 'Hapus'
                            }
                          >
                            <span className="material-symbols-outlined text-[18px]">delete</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editItem ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
        maxWidth="max-w-lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="pelanggan-form" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : 'Simpan Pelanggan'}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {error}
          </div>
        )}
        <form id="pelanggan-form" onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Nama Pelanggan *
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              required
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              No. Telepon / WhatsApp
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={form.telepon}
              onChange={(e) => setForm({ ...form, telepon: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Alamat
            </label>
            <textarea
              rows={2}
              className="input-enterprise"
              value={form.alamat}
              onChange={(e) => setForm({ ...form, alamat: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Catatan
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={form.catatan}
              onChange={(e) => setForm({ ...form, catatan: e.target.value })}
              placeholder="No. anggota, keterangan..."
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
