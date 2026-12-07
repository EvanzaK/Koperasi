import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest, getToken, setToken, onUnauthorized } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profilToko, setProfilToko] = useState(null);
  const [alerts, setAlerts] = useState({ count: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [logoutReason, setLogoutReason] = useState('');
  const idleTimerRef = useRef(null);

  const clearSession = useCallback((reason = '') => {
    setToken('');
    setUser(null);
    setLogoutReason(reason);
  }, []);

  const refreshMe = useCallback(async () => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/auth/me');
      setUser(data.user);
      setProfilToko(data.profil_toko);
      setAlerts(data.alerts || { count: 0, items: [] });
    } catch {
      clearSession('');
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    onUnauthorized((reason) => {
      clearSession(reason === 'timeout' ? 'Sesi Anda berakhir otomatis karena tidak aktif.' : 'Sesi berakhir. Silakan login kembali.');
    });
    refreshMe();
  }, [refreshMe, clearSession]);

  // Client-side inactivity auto-logout (PRD F-AUTH-03, default 60 min)
  useEffect(() => {
    if (!user) return;
    const timeoutMin = profilToko?.session_timeout_minutes || 60;
    const timeoutMs = timeoutMin * 60 * 1000;

    const resetTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
        clearSession(`Sesi otomatis berakhir setelah ${timeoutMin} menit tidak aktif.`);
      }, timeoutMs);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, profilToko?.session_timeout_minutes, clearSession]);

  const login = async (username, password) => {
    const data = await apiRequest('/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    setToken(data.token);
    setUser(data.user);
    setProfilToko(data.profil_toko);
    setLogoutReason('');
    refreshMe();
    return data;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearSession('Anda telah berhasil logout.');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profilToko,
        alerts,
        loading,
        logoutReason,
        setLogoutReason,
        login,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
