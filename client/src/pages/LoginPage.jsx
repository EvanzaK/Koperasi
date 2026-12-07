import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';

export default function LoginPage() {
  const { login, logoutReason, user } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [storeInfo, setStoreInfo] = useState({
    nama_toko: 'Demo Koperasi',
    subjudul: 'Unit Pertokoan & Sembako',
    alamat: 'Jl. Niaga Raya No. 45, Kompleks Koperasi Mandiri, Jakarta Timur',
    telepon: '(021) 8660-4512 / 0812-8890-4411',
  });

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    apiRequest('/auth/store-info')
      .then((d) => {
        if (d?.nama_toko) setStoreInfo(d);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Gagal login.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas-bg flex items-center justify-center p-4">
      <div className="w-full max-w-[820px] bg-surface-white rounded shadow-[0_8px_28px_rgba(0,0,0,0.12)] overflow-hidden grid grid-cols-1 md:grid-cols-2 border border-border-neutral">
        {/* Left Brand Panel (matches login_hd.png) */}
        <div className="bg-gradient-to-br from-primary to-primary-container text-white p-8 flex flex-col items-center justify-center text-center">
          <div className="w-20 h-20 rounded-full bg-white text-primary flex items-center justify-center shadow-md mb-5">
            <span className="material-symbols-outlined text-[42px]">storefront</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight">{storeInfo.nama_toko}</h1>
          <p className="text-xs font-semibold text-white/85 uppercase tracking-wider mt-1">
            {storeInfo.subjudul}
          </p>
          <div className="w-12 h-0.5 bg-white/30 my-4" />
          <p className="text-xs text-white/85 leading-relaxed max-w-xs">{storeInfo.alamat}</p>
          {storeInfo.telepon && (
            <p className="text-xs text-white/85 mt-1 font-code-num">Telp: {storeInfo.telepon}</p>
          )}
        </div>

        {/* Right Login Form Panel */}
        <div className="p-8 sm:p-10 flex flex-col justify-center">
          <h2 className="text-2xl font-bold text-text-primary text-center mb-2">Login</h2>
          <p className="text-xs text-text-muted text-center mb-5 leading-relaxed">
            Silakan login untuk mengelola Aplikasi Manajemen Stok &amp; Keuntungan Barang{' '}
            <strong className="text-text-primary">{storeInfo.nama_toko}</strong>.
          </p>

          {logoutReason && (
            <div className="mb-4 px-3.5 py-2.5 rounded bg-stat-green/15 border border-stat-green/30 text-tertiary text-xs font-medium text-center">
              {logoutReason}
            </div>
          )}

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded bg-badge-danger-bg border border-stat-red/30 text-badge-danger-text text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mb-1">
                Username
              </label>
              <input
                type="text"
                className="input-enterprise py-2"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username"
                autoFocus
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-text-muted uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPass ? 'text' : 'password'}
                  className="input-enterprise py-2 pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPass ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary px-6 py-2 text-sm"
              >
                {submitting ? 'Memproses...' : 'Login'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
