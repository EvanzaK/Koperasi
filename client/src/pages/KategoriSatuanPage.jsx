import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../lib/api';
import { useDebounce } from '../lib/useDebounce';
import Modal from '../components/Modal';

export default function KategoriSatuanPage() {
  const [tab, setTab] = useState('kategori');
  const [kategori, setKategori] = useState([]);
  const [satuan, setSatuan] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState({ nama: '', extra: '' });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [k, s] = await Promise.all([
        apiRequest(`/master/kategori?q=${encodeURIComponent(debouncedSearch)}`),
        apiRequest(`/master/satuan?q=${encodeURIComponent(debouncedSearch)}`),
      ]);
      setKategori(k);
      setSatuan(s);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const openAdd = () => {
    setEditItem(null);
    setForm({ nama: '', extra: '' });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (item) => {
    setEditItem(item);
    setForm({
      nama: item.nama,
      extra: tab === 'kategori' ? item.deskripsi || '' : item.singkatan || '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body =
        tab === 'kategori'
          ? { nama: form.nama, deskripsi: form.extra }
          : { nama: form.nama, singkatan: form.extra || form.nama };
      if (editItem) {
        await apiRequest(`/master/${tab}/${editItem.id}`, { method: 'PUT', body });
        showToast(`${tab === 'kategori' ? 'Kategori' : 'Satuan'} berhasil diperbarui.`);
      } else {
        await apiRequest(`/master/${tab}`, { method: 'POST', body });
        showToast(`${tab === 'kategori' ? 'Kategori' : 'Satuan'} baru berhasil ditambahkan.`);
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Hapus ${tab} "${item.nama}"?`)) return;
    setError('');
    try {
      await apiRequest(`/master/${tab}/${item.id}`, { method: 'DELETE' });
      showToast(`"${item.nama}" berhasil dihapus.`);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  };

  const rows = tab === 'kategori' ? kategori : satuan;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Master Kategori &amp; Satuan</h1>
          <p className="text-xs text-text-muted">
            Kelola pengelompokan barang dan satuan tunggal (beli, stok, jual, dan opname memakai satuan yang sama).
          </p>
        </div>
        <button type="button" onClick={openAdd} className="btn-primary">
          <span className="material-symbols-outlined text-[18px]">add</span>
          Tambah {tab === 'kategori' ? 'Kategori' : 'Satuan'}
        </button>
      </div>

      <div className="bg-surface-container-low border border-primary/25 rounded px-4 py-2.5 text-xs text-on-surface flex items-start gap-2">
        <span className="material-symbols-outlined text-primary text-[18px] mt-0.5 shrink-0">info</span>
        <div>
          <strong>Aturan Satuan Tunggal (PRD F-MD-03a–c):</strong> Setiap barang hanya memiliki satu satuan. Jika barang yang sama dijual dalam satuan berbeda (mis. per Box dan per Pcs), daftarkan sebagai dua barang terpisah. Kategori/satuan yang sudah dipakai barang tidak dapat dihapus.
        </div>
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 border-b border-border-neutral bg-surface-white">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('kategori')}
              className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded transition ${
                tab === 'kategori'
                  ? 'bg-primary text-white'
                  : 'bg-canvas-bg text-text-muted hover:text-text-primary'
              }`}
            >
              Kategori ({kategori.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('satuan')}
              className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded transition ${
                tab === 'satuan'
                  ? 'bg-primary text-white'
                  : 'bg-canvas-bg text-text-muted hover:text-text-primary'
              }`}
            >
              Satuan ({satuan.length})
            </button>
          </div>
          <div className="w-full sm:w-64">
            <input
              type="text"
              className="input-enterprise"
              placeholder={`Cari ${tab}...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-canvas-bg text-text-muted text-[11px] uppercase tracking-wider border-b-2 border-border-neutral">
                <th className="py-2.5 px-4 text-left w-12">No</th>
                <th className="py-2.5 px-4 text-left">
                  Nama {tab === 'kategori' ? 'Kategori' : 'Satuan'}
                </th>
                <th className="py-2.5 px-4 text-left">
                  {tab === 'kategori' ? 'Deskripsi' : 'Singkatan'}
                </th>
                <th className="py-2.5 px-4 text-right">Dipakai Barang</th>
                <th className="py-2.5 px-4 text-right w-32">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-container">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-text-muted text-xs">
                    Memuat data...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-text-muted text-xs">
                    Belum ada data {tab}.
                  </td>
                </tr>
              ) : (
                rows.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-surface-container-low/50">
                    <td className="py-2.5 px-4 font-code-num text-xs text-text-muted">{idx + 1}</td>
                    <td className="py-2.5 px-4 font-semibold text-text-primary">{item.nama}</td>
                    <td className="py-2.5 px-4 text-text-muted text-xs">
                      {tab === 'kategori' ? item.deskripsi || '-' : (
                        <span className="font-code-num bg-surface-container px-2 py-0.5 rounded font-semibold text-text-primary">
                          {item.singkatan}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-code-num font-semibold">
                      {item.jumlah_barang}
                    </td>
                    <td className="py-2.5 px-4 text-right">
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
                          onClick={() => handleDelete(item)}
                          disabled={item.jumlah_barang > 0}
                          className="p-1.5 rounded text-stat-red hover:bg-stat-red/10 disabled:opacity-30 disabled:cursor-not-allowed"
                          title={
                            item.jumlah_barang > 0
                              ? 'Tidak dapat dihapus karena masih dipakai barang'
                              : 'Hapus'
                          }
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>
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
        title={`${editItem ? 'Edit' : 'Tambah'} ${tab === 'kategori' ? 'Kategori' : 'Satuan'}`}
        maxWidth="max-w-md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="master-ks-form" disabled={saving} className="btn-primary">
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </>
        }
      >
        {error && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {error}
          </div>
        )}
        <form id="master-ks-form" onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Nama {tab === 'kategori' ? 'Kategori' : 'Satuan'} *
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
              placeholder={tab === 'kategori' ? 'Contoh: Bahan Pokok' : 'Contoh: Kilogram'}
              required
              autoFocus
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              {tab === 'kategori' ? 'Deskripsi (Opsional)' : 'Singkatan'}
            </label>
            <input
              type="text"
              className="input-enterprise"
              value={form.extra}
              onChange={(e) => setForm({ ...form, extra: e.target.value })}
              placeholder={tab === 'kategori' ? 'Keterangan kategori...' : 'Contoh: Kg, Pcs, Box'}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
