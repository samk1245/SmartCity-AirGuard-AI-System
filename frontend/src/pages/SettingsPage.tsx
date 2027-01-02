import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Bell,
  Database,
  Save,
  CheckCircle2,
  Mail,
  Sliders,
  AlertCircle,
  Palette,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import { City, NotificationStatus } from '../types';
import { api } from '../services/api';
import { AVAILABLE_THEMES, usePreferences } from '../context/PreferencesContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface SettingsPageProps {
  cities?: City[];
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ cities = [] }) => {
  const { prefs, updatePrefs, setTheme, toggleColorMode } = usePreferences();
  const { user, refreshProfile } = useAuth();
  const toast = useToast();

  const [defaultCity, setDefaultCity] = useState(prefs.defaultCity);
  const [autoRefreshMinutes, setAutoRefreshMinutes] = useState(String(prefs.autoRefreshMinutes));
  const [defaultPollutant, setDefaultPollutant] = useState(prefs.defaultPollutant);
  const [showFlowfield3D, setShowFlowfield3D] = useState(prefs.showFlowfield3D);

  const [warningThreshold, setWarningThreshold] = useState(String(prefs.warningThreshold));
  const [dangerThreshold, setDangerThreshold] = useState(String(prefs.dangerThreshold));
  const [criticalThreshold, setCriticalThreshold] = useState(String(prefs.criticalThreshold));
  const [cooldownHours, setCooldownHours] = useState(String(prefs.cooldownHours));
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState<boolean>(user?.email_alerts_enabled ?? false);

  const [notifStatus, setNotifStatus] = useState<NotificationStatus | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.getNotificationStatus()
      .then(setNotifStatus)
      .catch(() => setNotifStatus(null));
  }, []);

  useEffect(() => {
    if (user) {
      setEmailAlertsEnabled(user.email_alerts_enabled);
      if (user.alert_aqi_threshold) {
        setWarningThreshold(String(Math.round(user.alert_aqi_threshold)));
      }
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    setErrorMsg(null);

    const warn = Number(warningThreshold);
    const danger = Number(dangerThreshold);
    const crit = Number(criticalThreshold);
    const cd = Number(cooldownHours);

    if (Number.isNaN(warn) || Number.isNaN(danger) || Number.isNaN(crit) || !(warn > 0 && warn < danger && danger < crit && crit <= 500)) {
      const msg = 'Thresholds must satisfy 0 < Warning < Danger < Critical ≤ 500.';
      setErrorMsg(msg);
      toast.error('Invalid thresholds', msg);
      return;
    }
    if (Number.isNaN(cd) || cd < 1 || cd > 48) {
      const msg = 'Cooldown window must be between 1 and 48 hours.';
      setErrorMsg(msg);
      toast.error('Invalid cooldown', msg);
      return;
    }

    setSaving(true);
    try {
      updatePrefs({
        defaultCity,
        autoRefreshMinutes: Number(autoRefreshMinutes) || 0,
        defaultPollutant,
        showFlowfield3D,
        warningThreshold: warn,
        dangerThreshold: danger,
        criticalThreshold: crit,
        cooldownHours: cd,
      });

      if (user) {
        await api.updateMe({
          preferred_city: defaultCity === 'All' ? user.preferred_city : defaultCity,
          alert_aqi_threshold: warn,
          email_alerts_enabled: emailAlertsEnabled,
        });
        await refreshProfile();
        const msg = 'Preferences saved locally and synced to your account profile.';
        setSavedMsg(msg);
        toast.success('Settings saved', msg);
      } else {
        const msg = 'Preferences saved locally in your browser. Sign in to sync across devices.';
        setSavedMsg(msg);
        toast.success('Settings saved locally', msg);
      }
    } catch (err: any) {
      const msg = err.message || 'Failed to save preferences to account.';
      setErrorMsg(msg);
      toast.error('Save failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <SettingsIcon className="w-6 h-6 text-emerald-500" />
            Interface Themes &amp; System Preferences
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Switch between 5 environmental color themes, light/dark polarity, auto-refresh intervals, and alert thresholds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            toggleColorMode();
            toast.info('Color polarity updated');
          }}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl btn-cinematic-glass text-xs flex items-center gap-2"
        >
          {prefs.colorMode === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-cyan-600" />}
          <span>{prefs.colorMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
        </button>
      </div>

      {/* 5-Theme Selector */}
      <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-emerald-500" />
            Environmental Interface Themes
          </h3>
          <span className="text-[11px] font-mono text-slate-400">
            Persisted automatically across sessions
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {AVAILABLE_THEMES.map((t) => {
            const active = prefs.themeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTheme(t.id);
                  toast.success(`Theme switched to ${t.name}`, t.subtitle);
                }}
                className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-emerald-500/12 border-emerald-500 shadow-sm'
                    : 'bg-forest-900/40 border-emerald-500/15 hover:border-emerald-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-white flex items-center gap-2">
                      <span>{t.name}</span>
                    </div>
                    <span className="text-[10px] font-mono uppercase text-slate-400">
                      {t.defaultMode} mode
                    </span>
                  </div>
                  {active && (
                    <span className="p-1 rounded-full bg-emerald-500/20 text-emerald-500">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-300 leading-snug">{t.subtitle}</p>

                <div className="flex items-center gap-2 pt-1">
                  {t.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="h-4 flex-1 rounded-md border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {savedMsg && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-mint-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-5">
        {/* Dashboard Preferences */}
        <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-emerald-500" />
            Dashboard Preferences
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Default City</label>
              <select
                value={defaultCity}
                onChange={(e) => setDefaultCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              >
                <option value="All">All Monitored Cities</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}, {c.state}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Default Chart Pollutant</label>
              <select
                value={defaultPollutant}
                onChange={(e) => setDefaultPollutant(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              >
                <option value="aqi">Overall AQI</option>
                <option value="pm25">PM2.5 (µg/m³)</option>
                <option value="pm10">PM10 (µg/m³)</option>
                <option value="no2">NO₂ (µg/m³)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1.5">Auto-Refresh Data</label>
              <select
                value={autoRefreshMinutes}
                onChange={(e) => setAutoRefreshMinutes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              >
                <option value="0">Manual refresh only</option>
                <option value="1">Every 1 minute</option>
                <option value="5">Every 5 minutes</option>
                <option value="15">Every 15 minutes</option>
                <option value="30">Every 30 minutes</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={showFlowfield3D}
              onChange={(e) => setShowFlowfield3D(e.target.checked)}
              className="accent-emerald-600 rounded"
            />
            <span>Show 3D Atmospheric Dispersion Flowfield widget on Dashboard</span>
          </label>
        </div>

        {/* Alert Thresholds */}
        <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Bell className="w-4 h-4 text-emerald-500" />
            Alert Threshold Preferences (CPCB NAQI)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs font-mono">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Warning (AQI)</label>
              <input
                type="number"
                min={25}
                max={480}
                value={warningThreshold}
                onChange={(e) => setWarningThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Danger (AQI)</label>
              <input
                type="number"
                min={50}
                max={490}
                value={dangerThreshold}
                onChange={(e) => setDangerThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Critical (AQI)</label>
              <input
                type="number"
                min={100}
                max={500}
                value={criticalThreshold}
                onChange={(e) => setCriticalThreshold(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Cooldown (hrs)</label>
              <input
                type="number"
                min={1}
                max={48}
                value={cooldownHours}
                onChange={(e) => setCooldownHours(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input text-xs"
              />
            </div>
          </div>

          {user && (
            <label className="flex items-center gap-2.5 text-xs text-slate-300 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={emailAlertsEnabled}
                onChange={(e) => setEmailAlertsEnabled(e.target.checked)}
                className="accent-emerald-600 rounded"
              />
              <span>Receive email alerts for Danger/Critical events when SMTP is enabled on the server</span>
            </label>
          )}
        </div>

        {/* Email Service Status */}
        <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-2 text-xs">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Mail className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            Email Notification Service Status
          </h3>
          {notifStatus ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold font-mono border ${
                    notifStatus.email_configured
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/35'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35'
                  }`}
                >
                  {notifStatus.email_configured ? 'SMTP CONFIGURED' : 'NOT CONFIGURED'}
                </span>
                {notifStatus.smtp_host && (
                  <span className="font-mono text-slate-300">{notifStatus.smtp_host}:{notifStatus.smtp_port}</span>
                )}
              </div>
              <p className="text-slate-400">{notifStatus.note}</p>
            </div>
          ) : (
            <p className="text-slate-400">Checking backend SMTP configuration...</p>
          )}
        </div>

        {/* Storage Note */}
        <div className="glass-panel border border-emerald-500/20 rounded-2xl p-6 space-y-2 text-xs">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-amber-500" />
            API Keys &amp; Storage
          </h3>
          <p className="text-slate-300">
            External API keys (OpenAQ, Weather, Google Maps, SMTP credentials) are kept strictly server-side in <code className="font-mono text-emerald-600 dark:text-mint-300">backend/.env</code> and never stored in the browser.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="btn-cinematic-emerald px-6 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-2 disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>
    </div>
  );
};
