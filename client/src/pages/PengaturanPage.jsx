import React, { useState, useEffect } from 'react';
import { apiRequest, downloadFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { todayYMD } from '../lib/format';
import Modal from '../components/Modal';
import { ReceiptDocument, ReceiptPrintPortal } from '../components/ReceiptModal';

export default function PengaturanPage() {
  const { user, refreshMe } = useAuth();
  const [form, setForm] = useState({
    nama_toko: '',
    subjudul: '',
    badan_hukum: '',
    alamat: '',
    telepon: '',
    footer_nota: '',
    ukuran_kertas_default: '80mm',
    cetak_otomatis: false,
    session_timeout_minutes: 60,
  });
  const [saving, setSaving] = useState(false);
  const [downloadingBackup, setDownloadingBackup] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Reset Demo Confirmation Modal
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetting, setResetting] = useState(false);

  // Change Password Form
  const [pwForm, setPwForm] = useState({
    nama: user?.nama || '',
    password_lama: '',
    password_baru: '',
    konfirmasi: '',
  });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (user?.nama) {
      setPwForm((prev) => ({ ...prev, nama: user.nama }));
    }
  }, [user?.nama]);

  useEffect(() => {
    apiRequest('/pengaturan')
      .then((d) => {
        if (d) {
          setForm({
            nama_toko: d.nama_toko || '',
            subjudul: d.subjudul || '',
            badan_hukum: d.badan_hukum || '',
            alamat: d.alamat || '',
            telepon: d.telepon || '',
            footer_nota: d.footer_nota || '',
            ukuran_kertas_default: d.ukuran_kertas_default || '80mm',
            cetak_otomatis: Boolean(d.cetak_otomatis),
            session_timeout_minutes: d.session_timeout_minutes || 60,
          });
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/pengaturan', { method: 'PUT', body: form });
      await refreshMe();
      showToast('Pengaturan profil toko & format nota berhasil disimpan.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError('');
    if (pwForm.password_baru && pwForm.password_baru !== pwForm.konfirmasi) {
      return setError('Konfirmasi password baru tidak cocok.');
    }
    setSavingPw(true);
    try {
      await apiRequest('/auth/password', {
        method: 'PUT',
        body: {
          nama: pwForm.nama,
          password_lama: pwForm.password_lama,
          password_baru: pwForm.password_baru || undefined,
        },
      });
      setPwForm((p) => ({ ...p, password_lama: '', password_baru: '', konfirmasi: '' }));
      await refreshMe();
      showToast('Profil akun / password berhasil diperbarui.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPw(false);
    }
  };

  const handleTestPrint = () => {
    const size = form.ukuran_kertas_default || '80mm';
    document.body.classList.add('printing-receipt', `receipt-${size}`);
    setTimeout(() => {
      window.print();
      setTimeout(() => {
        document.body.classList.remove(
          'printing-receipt',
          'receipt-58mm',
          'receipt-80mm',
          'receipt-A4',
          'receipt-A5'
        );
      }, 300);
    }, 80);
  };

  const handleDownloadBackup = async () => {
    setDownloadingBackup(true);
    setError('');
    try {
      await downloadFile('/pengaturan/backup', {}, `koperasi-backup-${todayYMD()}.db`);
    } catch (err) {
      setError(err.message || 'Gagal mengunduh backup database.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleResetDemo = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetting(true);
    try {
      await apiRequest('/pengaturan/reset-demo', {
        method: 'POST',
        body: { password: resetPassword },
      });
      setResetModalOpen(false);
      setResetPassword('');
      await refreshMe();
      showToast('Data demo berhasil direset ulang.');
    } catch (err) {
      setResetError(err.message);
    } finally {
      setResetting(false);
    }
  };

  const sampleTrx = {
    no_transaksi: `BK-${todayYMD().replace(/-/g, '')}-001`,
    tanggal: `${todayYMD()} 10:15:00`,
    pelanggan_nama: 'Umum',
    metode_pembayaran: 'TUNAI',
    total: 129000,
    jumlah_bayar: 150000,
    kembalian: 21000,
    status: 'SELESAI',
    items: [
      {
        nama_barang_snapshot: 'Minyak Goreng Kita 2L',
        satuan_snapshot: 'Pouch',
        qty: 1,
        harga_jual: 36000,
        pendapatan: 36000,
      },
      {
        nama_barang_snapshot: 'Beras Rojolele Super 5kg',
        satuan_snapshot: 'Sak',
        qty: 1,
        harga_jual: 75000,
        pendapatan: 75000,
      },
      {
        nama_barang_snapshot: 'Gula Pasir Kristal Putih 1kg',
        satuan_snapshot: 'Kg',
        qty: 1,
        harga_jual: 18000,
        pendapatan: 18000,
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Pengaturan Toko &amp; Printer Nota</h1>
          <p className="text-xs text-text-muted">
            Atur kop nota penjualan, ukuran kertas default (58mm/80mm/A4/A5), keamanan akun, dan backup database.
          </p>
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Col 7: Forms */}
        <div className="xl:col-span-7 space-y-5">
          <form onSubmit={handleSaveSettings} className="space-y-5">
            {/* Card 1: Profil Toko (F-SET-01) */}
            <div className="card-enterprise overflow-hidden">
              <div className="px-4 py-3 border-b border-border-neutral bg-surface-white font-bold text-sm text-text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[18px]">storefront</span>
                Profil &amp; Identitas Toko (Kop Nota)
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Nama Toko / Koperasi *
                    </label>
                    <input
                      type="text"
                      className="input-enterprise font-semibold"
                      value={form.nama_toko}
                      onChange={(e) => setForm({ ...form, nama_toko: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Subjudul / Unit Usaha
                    </label>
                    <input
                      type="text"
                      className="input-enterprise"
                      value={form.subjudul}
                      onChange={(e) => setForm({ ...form, subjudul: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Badan Hukum / Izin Usaha
                    </label>
                    <input
                      type="text"
                      className="input-enterprise"
                      value={form.badan_hukum}
                      onChange={(e) => setForm({ ...form, badan_hukum: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Nomor Kontak / WhatsApp
                    </label>
                    <input
                      type="text"
                      className="input-enterprise font-code-num"
                      value={form.telepon}
                      onChange={(e) => setForm({ ...form, telepon: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Alamat Lengkap Toko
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
                    Pesan Footer Nota
                  </label>
                  <textarea
                    rows={2}
                    className="input-enterprise"
                    value={form.footer_nota}
                    onChange={(e) => setForm({ ...form, footer_nota: e.target.value })}
                    placeholder="Terima kasih telah berbelanja!"
                  />
                </div>
              </div>
            </div>

            {/* Card 2: Printer & Format Nota (F-SET-02, F-NOTA-02, F-NOTA-07) */}
            <div className="card-enterprise overflow-hidden">
              <div className="px-4 py-3 border-b border-border-neutral bg-surface-white font-bold text-sm text-text-primary flex items-center gap-2">
                <span className="material-symbols-outlined text-stat-blue text-[18px]">print</span>
                Pengaturan Printer &amp; Format Nota Default
              </div>
              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    {
                      val: '58mm',
                      title: 'Thermal 58 mm',
                      desc: 'Printer mini kasir / Bluetooth (32 karakter/baris)',
                    },
                    {
                      val: '80mm',
                      title: 'Thermal 80 mm',
                      desc: 'Printer thermal standar kasir (48 karakter/baris)',
                    },
                    {
                      val: 'A4',
                      title: 'Kertas A4 / A5',
                      desc: 'Faktur formal untuk printer Laser & Inkjet',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setForm({ ...form, ukuran_kertas_default: opt.val })}
                      className={`text-left p-3 rounded border-2 transition ${
                        form.ukuran_kertas_default === opt.val
                          ? 'border-primary bg-surface-container-low'
                          : 'border-border-neutral bg-white hover:bg-canvas-bg'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-xs text-text-primary">
                        <span>{opt.title}</span>
                        <span className="material-symbols-outlined text-[18px] text-primary">
                          {form.ukuran_kertas_default === opt.val
                            ? 'check_circle'
                            : 'radio_button_unchecked'}
                        </span>
                      </div>
                      <p className="text-[11px] text-text-muted mt-1 leading-snug">{opt.desc}</p>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border-neutral">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-1 w-4 h-4 accent-primary"
                      checked={form.cetak_otomatis}
                      onChange={(e) => setForm({ ...form, cetak_otomatis: e.target.checked })}
                    />
                    <span className="text-xs">
                      <strong className="block text-text-primary">
                        Cetak Nota Otomatis Setelah Simpan Penjualan
                      </strong>
                      <span className="text-text-muted">
                        Langsung membuka dialog cetak browser saat transaksi barang keluar disimpan (F-NOTA-07).
                      </span>
                    </span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                      Timeout Sesi Tidak Aktif (Menit)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="480"
                      className="input-enterprise font-code-num w-32"
                      value={form.session_timeout_minutes}
                      onChange={(e) =>
                        setForm({ ...form, session_timeout_minutes: Number(e.target.value) })
                      }
                    />
                    <p className="text-[11px] text-text-muted mt-0.5">Default PRD: 60 menit (F-AUTH-03).</p>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={saving} className="btn-primary">
                    <span className="material-symbols-outlined text-[18px]">save</span>
                    {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Card 3: Akun & Ganti Password (F-AUTH-02) */}
          <form onSubmit={handleChangePassword} className="card-enterprise overflow-hidden">
            <div className="px-4 py-3 border-b border-border-neutral bg-surface-white font-bold text-sm text-text-primary flex items-center gap-2">
              <span className="material-symbols-outlined text-stat-orange text-[18px]">lock</span>
              Akun Pemilik &amp; Ganti Password
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Nama Tampilan
                  </label>
                  <input
                    type="text"
                    className="input-enterprise"
                    value={pwForm.nama}
                    onChange={(e) => setPwForm({ ...pwForm, nama: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Password Lama (wajib jika ganti password)
                  </label>
                  <input
                    type="password"
                    className="input-enterprise"
                    value={pwForm.password_lama}
                    onChange={(e) => setPwForm({ ...pwForm, password_lama: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Password Baru (min. 6 karakter)
                  </label>
                  <input
                    type="password"
                    className="input-enterprise"
                    value={pwForm.password_baru}
                    onChange={(e) => setPwForm({ ...pwForm, password_baru: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
                    Konfirmasi Password Baru
                  </label>
                  <input
                    type="password"
                    className="input-enterprise"
                    value={pwForm.konfirmasi}
                    onChange={(e) => setPwForm({ ...pwForm, konfirmasi: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={savingPw} className="btn-secondary">
                  {savingPw ? 'Memperbarui...' : 'Perbarui Akun / Password'}
                </button>
              </div>
            </div>
          </form>

          {/* Card 4: Backup Database Manual (PRD Section 10) */}
          <div className="card-enterprise p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-text-primary flex items-center gap-1.5">
                <span className="material-symbols-outlined text-stat-green text-[18px]">backup</span>
                Backup &amp; Pemeliharaan Database SQLite
              </div>
              <p className="text-xs text-text-muted mt-0.5">
                Backup otomatis harian tersimpan di folder <code>server/data/backups/</code>. Anda dapat mengunduh salinan database kapan saja.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloadingBackup}
                onClick={handleDownloadBackup}
                className="btn-success text-xs"
              >
                <span className="material-symbols-outlined text-[16px]">download</span>
                {downloadingBackup ? 'Mengunduh...' : 'Unduh Backup (.db)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResetPassword('');
                  setResetError('');
                  setResetModalOpen(true);
                }}
                className="btn-secondary text-xs text-stat-red border-stat-red/40"
              >
                Reset Data Demo
              </button>
            </div>
          </div>
        </div>

        {/* Right Col 5: Live Receipt Preview (Stitch 12) */}
        <div className="xl:col-span-5 card-enterprise overflow-hidden sticky top-[66px]">
          <div className="px-4 py-3 border-b border-border-neutral bg-surface-white flex items-center justify-between">
            <span className="text-sm font-bold text-text-primary flex items-center gap-1.5">
              <span className="material-symbols-outlined text-header-teal text-[18px]">receipt</span>
              Pratinjau Struk (Live Preview)
            </span>
            <button type="button" onClick={handleTestPrint} className="btn-dark text-xs py-1 px-2.5">
              <span className="material-symbols-outlined text-[15px]">print</span>
              Uji Cetak Sample
            </button>
          </div>
          <div className="p-4 bg-canvas-bg overflow-x-auto">
            <ReceiptDocument
              trx={sampleTrx}
              profil={form}
              paperSize={form.ukuran_kertas_default}
              isSalinan={false}
              printable={false}
            />
          </div>
        </div>
      </div>

      <ReceiptPrintPortal
        active
        trx={sampleTrx}
        profil={form}
        paperSize={form.ukuran_kertas_default}
        isSalinan={false}
      />

      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Konfirmasi Reset Data Demo"
        subtitle="Seluruh data barang, pembelian, penjualan, dan stock opname akan diganti ulang dengan data demo awal."
        accent="danger"
        maxWidth="max-w-md"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setResetModalOpen(false)}>
              Batal
            </button>
            <button type="submit" form="reset-demo-form" disabled={resetting} className="btn-danger">
              {resetting ? 'Mereset...' : 'Ya, Reset Data Demo'}
            </button>
          </>
        }
      >
        {resetError && (
          <div className="mb-3 p-2.5 bg-badge-danger-bg text-badge-danger-text text-xs rounded font-semibold">
            {resetError}
          </div>
        )}
        <form id="reset-demo-form" onSubmit={handleResetDemo} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-text-muted uppercase mb-1">
              Masukkan Password Admin untuk Konfirmasi *
            </label>
            <input
              type="password"
              className="input-enterprise"
              value={resetPassword}
              onChange={(e) => setResetPassword(e.target.value)}
              placeholder="Password akun Anda saat ini"
              required
              autoFocus
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
