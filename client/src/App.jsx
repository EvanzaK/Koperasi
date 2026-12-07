import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import KatalogBarangPage from './pages/KatalogBarangPage';
import DetailBarangPage from './pages/DetailBarangPage';
import KategoriSatuanPage from './pages/KategoriSatuanPage';
import SupplierPage from './pages/SupplierPage';
import PelangganPage from './pages/PelangganPage';
import BarangMasukPage from './pages/BarangMasukPage';
import BarangKeluarPage from './pages/BarangKeluarPage';
import StockOpnamePage from './pages/StockOpnamePage';
import LaporanPage from './pages/LaporanPage';
import PengaturanPage from './pages/PengaturanPage';

function ProtectedShell({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-canvas-bg flex items-center justify-center text-sm text-text-muted">
        Memuat sesi Demo Koperasi...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedShell>
                <DashboardPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/barang"
            element={
              <ProtectedShell>
                <KatalogBarangPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/barang/:id"
            element={
              <ProtectedShell>
                <DetailBarangPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/master/kategori-satuan"
            element={
              <ProtectedShell>
                <KategoriSatuanPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/master/supplier"
            element={
              <ProtectedShell>
                <SupplierPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/master/pelanggan"
            element={
              <ProtectedShell>
                <PelangganPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/transaksi/barang-masuk"
            element={
              <ProtectedShell>
                <BarangMasukPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/transaksi/barang-keluar"
            element={
              <ProtectedShell>
                <BarangKeluarPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/transaksi/stock-opname"
            element={
              <ProtectedShell>
                <StockOpnamePage />
              </ProtectedShell>
            }
          />
          <Route
            path="/laporan"
            element={
              <ProtectedShell>
                <LaporanPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/pengaturan"
            element={
              <ProtectedShell>
                <PengaturanPage />
              </ProtectedShell>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
