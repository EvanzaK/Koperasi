import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout({ children }) {
  const { user, profilToko, alerts, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({
    'Data Master': true,
    'Data Transaksi': true,
    Laporan: true,
  });
  const location = useLocation();
  const navigate = useNavigate();

  const toggleGroup = (label) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const navGroups = [
    {
      label: 'Data Master',
      icon: 'database',
      items: [
        { to: '/barang', label: 'Barang & Katalog' },
        { to: '/master/kategori-satuan', label: 'Kategori & Satuan' },
        { to: '/master/supplier', label: 'Supplier' },
        { to: '/master/pelanggan', label: 'Pelanggan' },
      ],
    },
    {
      label: 'Data Transaksi',
      icon: 'sync_alt',
      items: [
        { to: '/transaksi/barang-masuk', label: 'Barang Masuk (PO)' },
        { to: '/transaksi/barang-keluar', label: 'Barang Keluar (Penjualan)' },
        { to: '/transaksi/stock-opname', label: 'Stock Opname' },
      ],
    },
    {
      label: 'Laporan',
      icon: 'assessment',
      items: [
        { to: '/laporan?tab=keuntungan', label: 'Keuntungan & Margin', matchTab: 'keuntungan' },
        { to: '/laporan?tab=kartu-stok', label: 'Kartu Riwayat Stok', matchTab: 'kartu-stok' },
        { to: '/laporan?tab=mutasi', label: 'Barang Masuk / Keluar', matchTab: 'mutasi' },
        { to: '/laporan?tab=stok', label: 'Stok & Stock Opname', matchTab: 'stok' },
      ],
    },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isLaporanActive = (matchTab) => {
    if (location.pathname !== '/laporan') return false;
    const params = new URLSearchParams(location.search);
    const currentTab = params.get('tab') || 'keuntungan';
    return currentTab === matchTab;
  };

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-sidebar-dark text-surface-variant select-none">
      {/* Brand Block */}
      <div className="h-[50px] bg-sidebar-darker flex items-center px-3.5 gap-2.5 shrink-0 border-b border-white/5">
        <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-white shrink-0 shadow-sm">
          <span className="material-symbols-outlined text-[20px]">storefront</span>
        </div>
        {(!collapsed || isMobile) && (
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-bold text-white leading-tight truncate">Persediaan</span>
            <span className="text-[10px] font-bold text-stat-cyan uppercase tracking-wider truncate">
              Koperasi App
            </span>
          </div>
        )}
      </div>

      {(!collapsed || isMobile) && (
        <div className="px-4 pt-3 pb-2 text-[10px] font-bold uppercase tracking-wider text-outline">
          Main Navigation
        </div>
      )}

      {/* Nav Links */}
      <nav className="flex-1 overflow-y-auto py-1">
        <NavLink
          to="/"
          end
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            `flex items-center px-4 py-2.5 text-sm transition-colors ${
              isActive
                ? 'bg-sidebar-active text-white border-l-4 border-stat-cyan font-bold'
                : 'text-surface-variant hover:bg-sidebar-active hover:text-white border-l-4 border-transparent'
            }`
          }
          title="Dashboard"
        >
          <span className="material-symbols-outlined text-[18px] text-stat-cyan mr-2.5 shrink-0">
            dashboard
          </span>
          {(!collapsed || isMobile) && <span>Dashboard</span>}
        </NavLink>

        {navGroups.map((group) => {
          const isOpen = openGroups[group.label] ?? true;
          const showExpanded = !collapsed || isMobile;

          return (
            <div key={group.label} className="mt-1.5">
              {showExpanded ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  aria-expanded={isOpen}
                  className="w-full px-4 py-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-outline hover:text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px]">{group.icon}</span>
                    {group.label}
                  </span>
                  <span
                    className={`material-symbols-outlined text-[15px] transition-transform duration-200 ${
                      isOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  >
                    expand_more
                  </span>
                </button>
              ) : (
                <div className="border-t border-white/10 my-1.5 mx-2" />
              )}
              {(!showExpanded || isOpen) && (
                <div className={showExpanded ? 'bg-sidebar-darker py-1 space-y-0.5' : ''}>
                  {group.items.map((item) => {
                    const getLinkClass = (isActive) =>
                      `flex items-center ${
                        showExpanded
                          ? 'pl-9 pr-4 py-2 text-[13.5px] leading-snug'
                          : 'justify-center py-2'
                      } transition-colors ${
                        isActive
                          ? 'bg-sidebar-active text-white border-l-4 border-stat-cyan font-semibold'
                          : 'text-surface-variant/85 hover:bg-sidebar-active/70 hover:text-white border-l-4 border-transparent font-normal'
                      }`;

                    if (item.matchTab) {
                      const active = isLaporanActive(item.matchTab);
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          title={item.label}
                          className={getLinkClass(active)}
                        >
                          {showExpanded ? (
                            <span className="truncate">{item.label}</span>
                          ) : (
                            <span className="material-symbols-outlined text-[18px] shrink-0">
                              {group.icon}
                            </span>
                          )}
                        </NavLink>
                      );
                    }

                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        title={item.label}
                        className={({ isActive }) => getLinkClass(isActive)}
                      >
                        {showExpanded ? (
                          <span className="truncate">{item.label}</span>
                        ) : (
                          <span className="material-symbols-outlined text-[18px] shrink-0">
                            {group.icon}
                          </span>
                        )}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        <div className="mt-1">
          <NavLink
            to="/pengaturan"
            onClick={() => setMobileOpen(false)}
            title="Pengaturan Toko"
            className={({ isActive }) =>
              `flex items-center px-4 py-2.5 text-sm transition-colors ${
                isActive
                  ? 'bg-sidebar-active text-white border-l-4 border-stat-orange font-bold'
                  : 'text-surface-variant hover:bg-sidebar-active hover:text-white border-l-4 border-transparent'
              }`
            }
          >
            <span className="material-symbols-outlined text-[18px] text-stat-orange mr-2.5 shrink-0">
              settings
            </span>
            {(!collapsed || isMobile) && <span>Pengaturan Toko</span>}
          </NavLink>
        </div>
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas-bg flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block fixed left-0 top-0 bottom-0 z-40 shadow-[0_1px_8px_rgba(0,0,0,0.2)] transition-all duration-200 no-print ${
          collapsed ? 'w-[54px]' : 'w-[230px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="w-[240px] h-full shadow-xl">{sidebarContent(true)}</div>
          <div className="flex-1 bg-black/50" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Column */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? 'lg:pl-[54px]' : 'lg:pl-[230px]'
        }`}
      >
        {/* Top Header Bar (50px #1f3a52) */}
        <header
          className={`fixed top-0 right-0 h-[50px] bg-header-teal z-30 flex items-center justify-between px-4 shadow-[0_1px_8px_rgba(0,0,0,0.12)] transition-all duration-200 no-print left-0 ${
            collapsed ? 'lg:left-[54px]' : 'lg:left-[230px]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileOpen((v) => !v);
                else setCollapsed((v) => !v);
              }}
              className="inline-flex items-center justify-center w-8 h-8 text-white hover:text-stat-cyan rounded transition shrink-0"
              title="Toggle Menu"
            >
              <span className="material-symbols-outlined text-[21px] leading-none">menu</span>
            </button>
            <div className="flex items-baseline gap-2 min-w-0">
              <span className="text-sm sm:text-base font-bold text-white tracking-tight leading-none truncate">
                {profilToko?.nama_toko || 'Demo Koperasi'}
              </span>
              <span className="hidden md:inline text-xs text-white/60 leading-none truncate">
                — {profilToko?.subjudul || 'Unit Pertokoan & Sembako'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Low Stock Bell */}
            <div className="relative flex items-center">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative inline-flex items-center justify-center w-8 h-8 text-white hover:text-stat-cyan rounded transition"
                title="Peringatan Stok Minimum"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">notifications</span>
                {alerts.count > 0 && (
                  <span className="absolute top-0.5 right-0 bg-stat-red text-white text-[10px] font-bold min-w-[16px] h-4 px-1 rounded-full inline-flex items-center justify-center leading-none">
                    {alerts.count}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-72 bg-white border border-border-neutral rounded shadow-lg z-50 overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-canvas-bg border-b border-border-neutral flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-text-primary">
                        Peringatan Stok ({alerts.count})
                      </span>
                      <button
                        type="button"
                        className="text-xs text-primary font-semibold hover:underline"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/barang?status_stok=kritis');
                        }}
                      >
                        Lihat Semua
                      </button>
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-surface-container">
                      {alerts.items.length === 0 ? (
                        <div className="p-4 text-xs text-text-muted text-center">
                          Semua stok barang dalam kondisi aman.
                        </div>
                      ) : (
                        alerts.items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(`/barang/${item.id}`);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-surface-container-low flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-text-primary truncate">
                                {item.nama}
                              </div>
                              <div className="text-[11px] font-code-num text-text-muted">
                                {item.kode} • Min: {item.stok_minimum}
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                item.stok <= 0
                                  ? 'bg-stat-red text-white'
                                  : 'bg-badge-warning-bg text-badge-warning-text'
                              }`}
                            >
                              Stok: {item.stok}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="hidden md:inline-flex items-center h-8 gap-1.5 bg-sidebar-active/40 px-3 rounded">
              <span className="text-[13px] font-semibold text-white leading-none">{user?.nama || 'Andi S.'}</span>
              <span className="text-[11px] text-surface-variant leading-none">- Pemilik</span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center h-8 gap-1.5 px-2 text-white hover:text-badge-danger-bg text-xs font-bold uppercase tracking-wider rounded transition"
            >
              <span className="material-symbols-outlined text-[18px] leading-none">logout</span>
              <span className="hidden sm:inline leading-none">Logout</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 pt-[50px] w-full">
          <div className="p-4 sm:p-5 max-w-[1600px] mx-auto w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
