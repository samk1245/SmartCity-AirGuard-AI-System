import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

export type ThemeId =
  | 'midnight-forest'
  | 'arctic-intelligence'
  | 'earth-mode'
  | 'midnight-blue'
  | 'high-contrast';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  subtitle: string;
  defaultMode: 'dark' | 'light';
  swatches: [string, string, string];
}

export const AVAILABLE_THEMES: ThemeMeta[] = [
  {
    id: 'midnight-forest',
    name: 'Midnight Forest',
    subtitle: 'Deep green, charcoal black & subtle emerald',
    defaultMode: 'dark',
    swatches: ['#050E09', '#0D2318', '#10B981'],
  },
  {
    id: 'arctic-intelligence',
    name: 'Arctic Intelligence',
    subtitle: 'Crisp white, cool light grey & precision cyan',
    defaultMode: 'light',
    swatches: ['#FFFFFF', '#EEF2F6', '#0891B2'],
  },
  {
    id: 'earth-mode',
    name: 'Earth Mode',
    subtitle: 'Natural pista, warm beige & forest green',
    defaultMode: 'light',
    swatches: ['#F4EFE4', '#DCE9DA', '#1B5E3F'],
  },
  {
    id: 'midnight-blue',
    name: 'Midnight Blue',
    subtitle: 'Deep navy, atmospheric blue & subtle teal',
    defaultMode: 'dark',
    swatches: ['#060D1D', '#112244', '#14B8A6'],
  },
  {
    id: 'high-contrast',
    name: 'High Contrast',
    subtitle: 'Accessible WCAG AAA contrast & sharp clarity',
    defaultMode: 'dark',
    swatches: ['#000000', '#FFFFFF', '#00E5FF'],
  },
];

export interface DashboardPreferences {
  defaultCity: string;
  autoRefreshMinutes: number; // 0 = manual only
  warningThreshold: number;
  dangerThreshold: number;
  criticalThreshold: number;
  cooldownHours: number;
  defaultPollutant: 'aqi' | 'pm25' | 'pm10' | 'no2';
  showFlowfield3D: boolean;
  themeId: ThemeId;
  colorMode: 'light' | 'dark';
}

const DEFAULT_PREFS: DashboardPreferences = {
  defaultCity: 'All',
  autoRefreshMinutes: 5,
  warningThreshold: 200,
  dangerThreshold: 300,
  criticalThreshold: 400,
  cooldownHours: 4,
  defaultPollutant: 'aqi',
  showFlowfield3D: true,
  themeId: 'midnight-forest',
  colorMode: 'dark',
};

const PREFS_KEY = 'airguard_dashboard_prefs';
const RECENT_KEY = 'airguard_recent_searches';

interface PreferencesContextValue {
  prefs: DashboardPreferences;
  updatePrefs: (patch: Partial<DashboardPreferences>) => void;
  setTheme: (themeId: ThemeId) => void;
  toggleColorMode: () => void;
  recentSearches: string[];
  addRecentSearch: (term: string, cityName?: string) => void;
  clearRecentSearches: () => void;
}

const PreferencesContext = createContext<PreferencesContextValue | undefined>(undefined);

function getInitialPrefs(): DashboardPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const parsed = raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : { ...DEFAULT_PREFS };
    // Migrate legacy airguard_theme if themeId was never explicitly stored
    if (!raw) {
      const legacyTheme = localStorage.getItem('airguard_theme');
      if (legacyTheme === 'light') {
        parsed.themeId = 'arctic-intelligence';
        parsed.colorMode = 'light';
      } else if (legacyTheme === 'dark') {
        parsed.themeId = 'midnight-forest';
        parsed.colorMode = 'dark';
      }
    }
    return parsed;
  } catch {
    return DEFAULT_PREFS;
  }
}

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState<DashboardPreferences>(getInitialPrefs);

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
      localStorage.setItem('airguard_theme', prefs.colorMode);
    } catch {
      // ignore storage quota errors
    }
  }, [prefs]);

  // Apply root HTML attributes for theme CSS variables and Tailwind dark/light polarity
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', prefs.themeId);
    root.setAttribute('data-mode', prefs.colorMode);
    if (prefs.colorMode === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
  }, [prefs.themeId, prefs.colorMode]);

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

  const setTheme = useCallback((themeId: ThemeId) => {
    const meta = AVAILABLE_THEMES.find((t) => t.id === themeId);
    setPrefs((prev) => ({
      ...prev,
      themeId,
      colorMode: meta ? meta.defaultMode : prev.colorMode,
    }));
  }, []);

  const toggleColorMode = useCallback(() => {
    setPrefs((prev) => {
      if (prev.themeId === 'high-contrast') {
        return { ...prev, colorMode: prev.colorMode === 'dark' ? 'light' : 'dark' };
      }
      if (prev.colorMode === 'dark') {
        return { ...prev, themeId: 'arctic-intelligence', colorMode: 'light' };
      }
      return { ...prev, themeId: 'midnight-forest', colorMode: 'dark' };
    });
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
        setTheme,
        toggleColorMode,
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
