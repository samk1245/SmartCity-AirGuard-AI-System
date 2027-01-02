import React, { useState, useEffect, useRef } from 'react';
import {
  Wind,
  Bell,
  RefreshCw,
  Search,
  Sun,
  Moon,
  User,
  Volume2,
  VolumeX,
  Menu,
  LogIn,
  LogOut,
  Palette,
  Check,
} from 'lucide-react';
import { City } from '../types';
import { useAuth } from '../context/AuthContext';
import { AVAILABLE_THEMES, ThemeId } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';
import { isSoundEnabled, setSoundEnabled, playCyberClick } from '../utils/audioSystem';
import { NotificationCenter } from './NotificationCenter';

interface NavbarProps {
  cities: City[];
  selectedCity: string;
  onSelectCity: (city: string) => void;
  unreadAlertsCount: number;
  onOpenAlerts: () => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  onOpenGlobalSearch: () => void;
  onNavigateToShowcase?: () => void;
  onNavigateToEarth3D?: () => void;
  onNavigateToStreetView?: () => void;
  theme?: 'dark' | 'light';
  themeId?: ThemeId;
  onSelectTheme?: (themeId: ThemeId) => void;
  onToggleTheme?: () => void;
  onToggleMobileMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  cities,
  selectedCity,
  onSelectCity,
  unreadAlertsCount,
  onOpenAlerts,
  onRefresh,
  isRefreshing,
  onOpenGlobalSearch,
  theme = 'dark',
  themeId = 'midnight-forest',
  onSelectTheme,
  onToggleTheme,
  onToggleMobileMenu,
}) => {
  const { user, setAuthModalOpen, logout } = useAuth();
  const toast = useToast();
  const [soundActive, setSoundActive] = useState<boolean>(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState<boolean>(false);
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<string>('');
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSoundActive(isSoundEnabled());
    const updateClock = () => {
      setCurrentTime(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleToggleSound = () => {
    const next = !soundActive;
    setSoundEnabled(next);
    setSoundActive(next);
    if (next) playCyberClick();
  };

  const activeThemeMeta = AVAILABLE_THEMES.find((t) => t.id === themeId) || AVAILABLE_THEMES[0];

  return (
    <header className="sticky top-0 z-30 glass-panel border-b border-emerald-500/20 px-3 sm:px-6 py-3 backdrop-blur-2xl transition-all duration-300">
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        {/* Brand identity */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          {onToggleMobileMenu && (
            <button
              onClick={onToggleMobileMenu}
              className="lg:hidden p-2 rounded-xl border border-emerald-500/25 bg-forest-950/80 text-slate-300 hover:text-emerald-500 transition-colors shrink-0"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-2xl bg-gradient-to-tr from-emerald-700 via-emerald-600 to-teal-500 flex items-center justify-center shadow-sm border border-emerald-400/30 shrink-0">
            <Wind className="w-5 h-5 text-white preserve-white stroke-[2.2]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 truncate">
              <span className="font-display font-extrabold text-sm sm:text-lg text-white tracking-tight truncate">
                AirGuard <span className="text-emerald-500 hidden xs:inline sm:inline">Intelligence</span>
              </span>
            </div>
            <p className="text-[11px] text-slate-300 hidden lg:block font-medium">
              Smart City Air Intelligence &amp; Forecasting
            </p>
          </div>
        </div>

        {/* Global Search Bar Trigger */}
        <div className="flex-1 max-w-md hidden md:block">
          <button
            onClick={() => {
              playCyberClick();
              onOpenGlobalSearch();
            }}
            className="w-full flex items-center justify-between px-4 py-2 rounded-2xl bg-forest-950/75 hover:bg-forest-900/90 border border-emerald-500/25 text-xs text-slate-300 transition-all group"
          >
            <div className="flex items-center gap-2.5 truncate">
              <Search className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="truncate">Search cities, stations, forecasts, analytics...</span>
            </div>
            <div className="flex items-center gap-1 font-mono text-[10px] bg-forest-900 px-2 py-0.5 rounded-md text-mint-300 border border-emerald-500/30 shrink-0">
              <span>Ctrl</span>
              <span>K</span>
            </div>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          {/* IST Clock */}
          <div className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-forest-950/80 border border-emerald-500/25 text-[11px] font-mono text-slate-200">
            <span className="inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            <span>IST: <strong className="text-white">{currentTime}</strong></span>
          </div>

          {/* City Selector Pill */}
          <div className="flex items-center gap-1 bg-forest-950/85 border border-emerald-500/25 rounded-xl px-2 py-1.5 text-xs">
            <span className="text-slate-300 font-mono hidden md:inline text-[11px]">City:</span>
            <select
              value={selectedCity}
              onChange={(e) => onSelectCity(e.target.value)}
              aria-label="Select monitored city"
              className="bg-transparent text-white font-bold focus:outline-none cursor-pointer max-w-[76px] sm:max-w-[140px] truncate"
            >
              <option value="All">All Cities</option>
              {cities.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Refresh Button */}
          <button
            onClick={() => {
              playCyberClick();
              onRefresh();
            }}
            disabled={isRefreshing}
            className="hidden sm:inline-flex p-2 rounded-xl bg-forest-950/80 hover:bg-forest-900 border border-emerald-500/25 text-slate-300 hover:text-mint-300 transition-all"
            title="Refresh Air Quality Telemetry"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-mint-400' : ''}`} />
          </button>

          {/* Multi-Theme Picker Dropdown (5 Themes) */}
          {onSelectTheme && (
            <div className="relative" ref={themeMenuRef}>
              <button
                onClick={() => {
                  playCyberClick();
                  setIsThemeMenuOpen((prev) => !prev);
                }}
                className="px-2.5 py-2 rounded-xl bg-forest-950/80 hover:bg-forest-900 border border-emerald-500/25 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all"
                title={`Active theme: ${activeThemeMeta.name}`}
              >
                <Palette className="w-4 h-4 text-emerald-500" />
                <span className="hidden lg:inline">{activeThemeMeta.name}</span>
              </button>

              {isThemeMenuOpen && (
                <div className="absolute right-0 top-12 w-72 rounded-2xl glass-panel border border-emerald-500/25 shadow-2xl p-2 z-50 animate-card-expand space-y-1">
                  <div className="px-2.5 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-emerald-500/15">
                    Interface Theme ({AVAILABLE_THEMES.length})
                  </div>
                  {AVAILABLE_THEMES.map((t) => {
                    const active = t.id === themeId;
                    return (
                      <button
                        key={t.id}
                        onClick={() => {
                          playCyberClick();
                          onSelectTheme(t.id);
                          setIsThemeMenuOpen(false);
                          toast.info(`Theme: ${t.name}`, t.subtitle);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left text-xs transition-colors ${
                          active
                            ? 'bg-emerald-500/15 border border-emerald-500/35 text-white'
                            : 'hover:bg-forest-900/60 text-slate-200 border border-transparent'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span>{t.name}</span>
                            <span className="text-[9px] font-mono uppercase text-slate-400">
                              {t.defaultMode}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{t.subtitle}</div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {t.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="w-3 h-3 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                          {active && <Check className="w-3.5 h-3.5 text-emerald-500 ml-1" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Light / Dark Mode Toggle */}
          {onToggleTheme && (
            <button
              onClick={() => {
                playCyberClick();
                onToggleTheme();
              }}
              className="p-2 rounded-xl bg-forest-950/80 border border-emerald-500/25 text-slate-300 hover:text-emerald-500 transition-all"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          )}

          {/* Sound Toggle */}
          <button
            onClick={handleToggleSound}
            className={`hidden sm:inline-flex p-2 rounded-xl border transition-all ${
              soundActive
                ? 'bg-emerald-500/20 border-emerald-400/50 text-mint-300'
                : 'bg-forest-950/80 border-emerald-500/25 text-slate-400 hover:text-white'
            }`}
            title={soundActive ? 'Sound Feedback Enabled' : 'Sound Feedback Disabled'}
          >
            {soundActive ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Notifications Bell Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                playCyberClick();
                setIsNotificationOpen(!isNotificationOpen);
              }}
              className="relative p-2 rounded-xl bg-forest-950/80 hover:bg-forest-900 border border-emerald-500/25 text-slate-300 hover:text-white transition-all"
              title="Environmental Alerts"
            >
              <Bell className="w-4 h-4" />
              {unreadAlertsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-mono font-bold text-white preserve-white">
                  {unreadAlertsCount}
                </span>
              )}
            </button>

            <NotificationCenter
              isOpen={isNotificationOpen}
              onClose={() => setIsNotificationOpen(false)}
              onNavigateToAlerts={onOpenAlerts}
            />
          </div>

          {/* User Profile / Auth Control */}
          <div className="flex items-center gap-1.5 sm:gap-2 pl-1.5 sm:pl-2 border-l border-emerald-500/20">
            {user ? (
              <>
                <div className="w-8 h-8 rounded-xl bg-emerald-600/25 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-xs">
                  <User className="w-4 h-4" />
                </div>
                <div className="hidden xl:block text-left text-xs">
                  <span className="font-bold text-white block leading-tight">{user.full_name}</span>
                  <span className="text-[10px] text-emerald-400 font-mono font-semibold uppercase">{user.role}</span>
                </div>
                <button
                  onClick={() => {
                    logout();
                    toast.info('Signed out', 'Your session has been closed.');
                  }}
                  className="p-2 rounded-xl bg-forest-950/80 hover:bg-rose-950/60 border border-emerald-500/20 text-slate-300 hover:text-rose-300 transition-colors"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                className="px-2 sm:px-3 py-1.5 rounded-xl btn-cinematic-emerald text-xs font-semibold flex items-center gap-1.5"
                title="Sign In"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
