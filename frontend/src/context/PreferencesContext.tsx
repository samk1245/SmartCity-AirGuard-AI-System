import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

export interface DashboardPreferences {
  defaultCity: string;
  autoRefreshMinutes: number; // 0 = manual only
  warningThreshold: number;
  dangerThreshold: number;
  criticalThreshold: number;
  cooldownHours: number;
  defaultPollutant: 'aqi' | 'pm25' | 'pm10' | 'no2';
  showFlowfield3D: boolean;
}

const DEFAULT_PREFS: DashboardPreferences = {
  defaultCity: 'All',
  autoRefreshMinutes: 0,
  warningThreshold: 200,
  dangerThreshold: 300,
  criticalThreshold: 400,
  cooldownHours: 4,
  defaultPollutant: 'aqi',
  showFlowfield3D: true,
};

const PREFS_KEY = 'airguard_dashboard_prefs';
const RECENT_KEY = 'airguard_recent_searches';

interface PreferencesContextValue {
  prefs: DashboardPreferences;
  updatePrefs: (patch: Partial<DashboardPreferences>) => void;
  recentSearches: string[];
  addRecentSearch: (term: string, cityName?: string) => void;
  clearRecentSearches: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<DashboardPreferences>(() => {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });

  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    api.getUserHistory()
      .then((entries) => {
        if (!active || !Array.isArray(entries)) return;
        const unique = Array.from(new Set(entries.map((e: any) => String(e.query || '').trim()).filter(Boolean)));
        if (unique.length > 0) setRecentSearches(unique.slice(0, 8));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [user]);

  const updatePrefs = useCallback((patch: Partial<DashboardPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const addRecentSearch = useCallback((term: string, cityName?: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => [cleaned, ...prev.filter((t) => t.toLowerCase() !== cleaned.toLowerCase())].slice(0, 8));
    if (user) {
      api.recordUserSearch(cleaned, cityName).catch(() => undefined);
    }
  }, [user]);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  return (
    <PreferencesContext.Provider
      value={{
        prefs,
        updatePrefs,
        recentSearches,
        addRecentSearch,
        clearRecentSearches,
      }}
    >
      {children}
    </PreferencesContext.Provider>
  );
};

export const usePreferences = (): PreferencesContextValue => {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used within PreferencesProvider');
  return ctx;
};
