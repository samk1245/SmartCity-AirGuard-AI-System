import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  X,
  MapPin,
  Building2,
  Activity,
  Sparkles,
  Sliders,
  Globe,
  FileText,
  AlertTriangle,
  ArrowRight,
  Compass,
  Trophy,
  Plane,
  Clock,
  Trash2,
} from 'lucide-react';
import { City, IndiaCitySearchResult } from '../types';
import { NavTab } from './Sidebar';
import { api } from '../services/api';
import { usePreferences } from '../context/PreferencesContext';
import { playCyberClick } from '../utils/audioSystem';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  cities: City[];
  onSelectCity: (city: string) => void;
  onNavigateTab: (tab: NavTab) => void;
}

interface SearchItem {
  id: string;
  title: string;
  category: 'City' | 'Station' | 'India Directory' | 'Navigation' | 'Simulation' | 'Analytics';
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  cities,
  onSelectCity,
  onNavigateTab,
}) => {
  const [query, setQuery] = useState('');
  const [indiaResults, setIndiaResults] = useState<IndiaCitySearchResult[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { recentSearches, addRecentSearch, clearRecentSearches } = usePreferences();

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setIndiaResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
      }
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || query.trim().length < 2) {
      setIndiaResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setSearchingRemote(true);
        const res = await api.searchIndiaCities(query.trim(), 8);
        if (!cancelled) setIndiaResults(res.results || []);
      } catch {
        if (!cancelled) setIndiaResults([]);
      } finally {
        if (!cancelled) setSearchingRemote(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  if (!isOpen) return null;

  const totalStations = cities.reduce((sum, c) => sum + (c.stations?.length || 0), 0);

  const navigationItems: SearchItem[] = [
    { id: 'tab-dash', title: 'Overview Dashboard', category: 'Navigation', description: 'Current AQI summary, trends, and city monitoring', icon: Activity, action: () => { onNavigateTab('dashboard'); onClose(); } },
    { id: 'tab-pred', title: 'AI Predictions & Forecast', category: 'Navigation', description: 'Hourly, 24h, 48h, 7-day & 30-day quantile forecasts', icon: Sparkles, action: () => { onNavigateTab('forecast'); onClose(); } },
    { id: 'tab-map', title: 'Interactive AQI Map', category: 'Navigation', description: 'Stations with AQI, PM2.5 and PM10 map filters', icon: MapPin, action: () => { onNavigateTab('map'); onClose(); } },
    { id: 'tab-hotspots', title: 'Pollution Hotspots', category: 'Analytics', description: 'Live DB station ranking by AQI severity score', icon: AlertTriangle, action: () => { onNavigateTab('hotspots'); onClose(); } },
    { id: 'tab-comp', title: 'City Comparison', category: 'Analytics', description: 'Compare current & historical AQI across Indian cities', icon: Building2, action: () => { onNavigateTab('comparison'); onClose(); } },
    { id: 'tab-analytics', title: 'Environmental Analytics', category: 'Analytics', description: 'Daily/weekly/monthly trends, seasonality, correlations', icon: FileText, action: () => { onNavigateTab('analytics'); onClose(); } },
    { id: 'tab-reports', title: 'Reports & Export', category: 'Analytics', description: 'Download PDF and CSV reports with date filtering', icon: FileText, action: () => { onNavigateTab('reports'); onClose(); } },
    { id: 'tab-earth', title: '3D Earth & Atmosphere', category: 'Simulation', description: 'Interactive global reference visualizer', icon: Globe, action: () => { onNavigateTab('earth3d'); onClose(); } },
    { id: 'tab-plume', title: '3D Plume Dispersion', category: 'Simulation', description: 'Gaussian plume physics simulator', icon: Compass, action: () => { onNavigateTab('plume'); onClose(); } },
    { id: 'tab-travel', title: 'Travel Air Guard', category: 'Analytics', description: 'Route exposure deltas between cities', icon: Plane, action: () => { onNavigateTab('travel'); onClose(); } },
    { id: 'tab-score', title: 'India AQI Scoreboard', category: 'Analytics', description: 'Rankings of monitored municipal centers', icon: Trophy, action: () => { onNavigateTab('scoreboard'); onClose(); } },
    { id: 'tab-settings', title: 'System Settings', category: 'Navigation', description: 'Persistent thresholds, auto-refresh & email status', icon: Sliders, action: () => { onNavigateTab('settings'); onClose(); } },
  ];

  const cityItems: SearchItem[] = cities.map((c) => ({
    id: `city-${c.id}`,
    title: `${c.name}, ${c.state}`,
    category: 'City',
    description: `${c.stations?.length || 0} monitoring station${(c.stations?.length || 0) === 1 ? '' : 's'}`,
    icon: Building2,
    action: () => {
      addRecentSearch(c.name, c.name);
      onSelectCity(c.name);
      onClose();
    },
  }));

  const stationItems: SearchItem[] = cities.flatMap((c) =>
    (c.stations || []).map((st) => ({
      id: `st-${st.id}`,
      title: st.name,
      category: 'Station' as const,
      description: `${c.name} • Code ${st.code}`,
      icon: MapPin,
      action: () => {
        addRecentSearch(c.name, c.name);
        onSelectCity(c.name);
        onClose();
      },
    }))
  );

  const remoteItems: SearchItem[] = indiaResults
    .filter((r) => !cities.some((c) => c.name.toLowerCase() === r.name.toLowerCase()))
    .map((r, i) => ({
      id: `india-${r.name}-${i}`,
      title: `${r.name}, ${r.state}`,
      category: 'India Directory',
      description: r.has_monitoring_station ? 'Monitored hub — open Explorer' : 'Open City & State Explorer',
      icon: Building2,
      action: () => {
        addRecentSearch(r.name, r.name);
        onNavigateTab('explorer');
        onClose();
      },
    }));

  const q = query.trim().toLowerCase();
  const filtered = q
    ? [...cityItems, ...stationItems, ...navigationItems, ...remoteItems]
        .filter(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            item.category.toLowerCase().includes(q)
        )
        .slice(0, 14)
    : [...navigationItems.slice(0, 6), ...cityItems.slice(0, 6)];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl glass-panel border border-emerald-500/25 shadow-2xl overflow-hidden animate-card-expand"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center px-4 py-3.5 border-b border-emerald-500/20 bg-forest-900/60 gap-3">
          <Search className="w-5 h-5 text-emerald-500" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Indian cities, stations, pages, or tools..."
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          {searchingRemote && <span className="text-[10px] font-mono text-slate-400">Searching...</span>}
          {query && (
            <button onClick={() => setQuery('')} className="text-slate-400 hover:text-white p-1 rounded">
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-forest-950/70 text-slate-300 border border-emerald-500/20">
            ESC
          </span>
        </div>

        {/* Recent Searches */}
        {!q && recentSearches.length > 0 && (
          <div className="px-4 py-2.5 border-b border-emerald-500/15 flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono uppercase text-slate-400 flex items-center gap-1 mr-1">
              <Clock className="w-3 h-3" /> Recent:
            </span>
            {recentSearches.map((term) => (
              <button
                key={term}
                onClick={() => {
                  const matched = cities.find((c) => c.name.toLowerCase() === term.toLowerCase());
                  if (matched) {
                    onSelectCity(matched.name);
                    onClose();
                  } else {
                    setQuery(term);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-forest-900/60 border border-emerald-500/15 text-xs text-slate-200 hover:border-emerald-500/40"
              >
                {term}
              </button>
            ))}
            <button
              onClick={clearRecentSearches}
              className="ml-auto text-[10px] text-slate-400 hover:text-rose-500 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          </div>
        )}

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-sm">
              No matching cities, stations, or modules found for &quot;{query}&quot;.
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    playCyberClick();
                    item.action();
                  }}
                  className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-emerald-500/10 border border-transparent hover:border-emerald-500/20 transition-all group text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-forest-900/60 border border-emerald-500/15 text-slate-300 group-hover:text-emerald-500 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-white truncate">{item.title}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-forest-900/70 text-slate-300 border border-emerald-500/15 shrink-0">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 truncate">{item.description}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 shrink-0" />
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-forest-900/50 border-t border-emerald-500/15 flex items-center justify-between text-[11px] text-slate-400">
          <span>
            {cities.length} monitored cities • {totalStations} stations in database
          </span>
          <span className="font-mono">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
};

export default GlobalSearchModal;
