import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  role: 'citizen' | 'admin' | string;
  is_active: boolean;
  preferred_city: string;
  alert_aqi_threshold: number;
  email_alerts_enabled: boolean;
  created_at: string;
  last_login_at?: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  favorites: string[];
  isAuthModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, fullName: string, password: string, preferredCity?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  toggleFavorite: (cityName: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isAuthModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('airguard_favorites');
      return saved ? JSON.parse(saved) : ['Delhi', 'Bengaluru', 'Mumbai'];
    } catch {
      return ['Delhi', 'Bengaluru', 'Mumbai'];
    }
  });

  const syncFavoritesFromServer = useCallback(async () => {
    try {
      const favs = await api.getUserFavorites();
      if (Array.isArray(favs)) {
        const names = favs.map((f: any) => f.city_name);
        setFavorites(names);
      }
    } catch {
      // Keep local fallback if offline
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.getMe();
      setUser(me);
      await syncFavoritesFromServer();
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [syncFavoritesFromServer]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = async (email: string, password: string) => {
    const res = await api.login({ email, password });
    setUser(res.user);
    await syncFavoritesFromServer();
    setAuthModalOpen(false);
  };

  const register = async (email: string, fullName: string, password: string, preferredCity = 'Delhi') => {
    const res = await api.register({ email, full_name: fullName, password, preferred_city: preferredCity });
    setUser(res.user);
    await syncFavoritesFromServer();
    setAuthModalOpen(false);
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  const toggleFavorite = async (cityName: string) => {
    if (!cityName || cityName === 'All') return;
    const exists = favorites.includes(cityName);
    const next = exists ? favorites.filter((c) => c !== cityName) : [...favorites, cityName];
    setFavorites(next);
    try {
      localStorage.setItem('airguard_favorites', JSON.stringify(next));
    } catch {
      // ignore
    }

    if (user) {
      try {
        if (exists) await api.removeUserFavorite(cityName);
        else await api.addUserFavorite(cityName);
      } catch {
        // revert not strictly required for smooth UX
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        favorites,
        isAuthModalOpen,
        setAuthModalOpen,
        login,
        register,
        logout,
        refreshProfile,
        toggleFavorite,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
