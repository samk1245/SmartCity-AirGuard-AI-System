import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Clock,
  Filter,
  RefreshCw,
  BellRing,
  Plus,
  Trash2,
  Play,
  Sliders,
  Check,
  Mail,
  AlertCircle,
  HeartPulse,
} from 'lucide-react';
import { AlertSummary, AlertRule, City, NotificationStatus } from '../types';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';

interface AlertsPageProps {
  cities?: City[];
  onAlertsChanged?: () => void;
}

export const AlertsPage: React.FC<AlertsPageProps> = ({ cities = [], onAlertsChanged }) => {
  const [alertSummary, setAlertSummary] = useState<AlertSummary | null>(null);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState('All');
  const [ackFilter, setAckFilter] = useState<boolean | undefined>(undefined);
  const [showDismissed, setShowDismissed] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Rule form state
  const [ruleName, setRuleName] = useState('');
  const [ruleCity, setRuleCity] = useState('');
  const [rulePollutant, setRulePollutant] = useState('aqi');
  const [ruleThreshold, setRuleThreshold] = useState('180');
  const [ruleSeverity, setRuleSeverity] = useState<'Info' | 'Warning' | 'Danger' | 'Critical'>('Warning');
  const [evaluating, setEvaluating] = useState(false);
  const [evalMessage, setEvalMessage] = useState<string | null>(null);
  const toast = useToast();

  const loadAlerts = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [data, rulesData, statusData] = await Promise.all([
        api.getAlerts(severityFilter !== 'All' ? severityFilter : undefined, ackFilter, undefined, showDismissed),
        api.getAlertRules(),
        api.getNotificationStatus().catch(() => null),
      ]);
      setAlertSummary(data);
      setRules(rulesData);
      if (statusData) setNotifStatus(statusData);
    } catch (e: any) {
      setError(e.message || 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  }, [severityFilter, ackFilter, showDismissed]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = ruleName.trim();
    const thresholdNum = Number(ruleThreshold);
    if (trimmed.length < 2) {
      setError('Rule name must be at least 2 characters.');
      return;
    }
    if (Number.isNaN(thresholdNum) || thresholdNum <= 0 || thresholdNum > 1000) {
      setError('Threshold must be a number between 1 and 1000.');
      return;
    }
    try {
      const created = await api.createAlertRule({
        name: trimmed,
        city_name: ruleCity || undefined,
        pollutant: rulePollutant,
        threshold: thresholdNum,
        severity: ruleSeverity,
      });
      setRules((prev) => [created, ...prev]);
      setRuleName('');
      setRuleCity('');
      const msg = `Rule "${created.name}" created. Click "Evaluate Rules Now" to check latest station readings.`;
      setEvalMessage(msg);
      toast.success(`Alert rule "${created.name}" saved.`);
    } catch (err: any) {
      const msg = err.message || 'Failed to create alert rule.';
      setError(msg);
      toast.error(msg);
    }
  };

  const handleDeleteRule = async (id: number) => {
    try {
      await api.deleteAlertRule(id);
      setRules((prev) => prev.filter((r) => r.id !== id));
      toast.info('Alert rule deleted.');
    } catch (err: any) {
      const msg = err.message || 'Failed to delete alert rule.';
      setError(msg);
      toast.error(msg);
    }
  };

  const handleEvaluateRules = async () => {
    try {
      setEvaluating(true);
      setError(null);
      const res = await api.evaluateAlertRules();
      const msg =
        `Evaluated ${res.evaluated_rules} rule(s); triggered ${res.triggered_alerts} new alert(s)` +
        (res.emails_sent ? ` and sent ${res.emails_sent} email digest.` : '.');
      setEvalMessage(msg);
      toast.success(msg);
      await loadAlerts();
      onAlertsChanged?.();
    } catch (err: any) {
      const msg = err.message || 'Failed to evaluate rules.';
      setError(msg);
      toast.error(msg);
    } finally {
      setEvaluating(false);
    }
  };

  const handleAcknowledge = async (id: number) => {
    try {
      setBusyId(id);
      const updated = await api.acknowledgeAlert(id);
      setAlertSummary((prev) =>
        prev
          ? {
              ...prev,
              total_unread: Math.max(0, prev.total_unread - 1),
              recent_alerts: prev.recent_alerts.map((a) => (a.id === id ? { ...a, ...updated } : a)),
            }
          : null
      );
      toast.success('Alert acknowledged.');
      onAlertsChanged?.();
    } catch (e: any) {
      const msg = e.message || 'Failed to acknowledge alert.';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      setBusyId(id);
      const updated = await api.markAlertRead(id);
      setAlertSummary((prev) =>
        prev
          ? {
              ...prev,
              total_unread: Math.max(0, prev.total_unread - 1),
              recent_alerts: prev.recent_alerts.map((a) => (a.id === id ? { ...a, ...updated } : a)),
            }
          : null
      );
      toast.info('Alert marked as read.');
      onAlertsChanged?.();
    } catch (e: any) {
      const msg = e.message || 'Failed to mark alert read.';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleDismiss = async (id: number) => {
    try {
      setBusyId(id);
      await api.dismissAlert(id);
      setAlertSummary((prev) =>
        prev
          ? {
              ...prev,
              recent_alerts: showDismissed
                ? prev.recent_alerts.map((a) => (a.id === id ? { ...a, is_dismissed: true, is_read: true } : a))
                : prev.recent_alerts.filter((a) => a.id !== id),
            }
          : null
      );
      toast.info('Alert dismissed.');
      onAlertsChanged?.();
    } catch (e: any) {
      const msg = e.message || 'Failed to dismiss alert.';
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await api.markAllAlertsRead();
      const msg = `Marked ${res.marked_read} notification(s) as read.`;
      setEvalMessage(msg);
      toast.success(msg);
      await loadAlerts();
      onAlertsChanged?.();
    } catch (e: any) {
      const msg = e.message || 'Failed to mark all as read.';
      setError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <BellRing className="w-6 h-6 text-rose-500" />
            Smart Pollution Alerts &amp; Health Advisories
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Event-key deduplicated threshold alerts (4-hour window) with read/dismiss controls and optional SMTP email delivery.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 bg-forest-900/60 border border-emerald-500/20 rounded-xl px-3 py-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="bg-transparent text-white focus:outline-none cursor-pointer"
            >
              <option value="All">All Severities</option>
              <option value="Critical">Critical (AQI &gt; 400)</option>
              <option value="Danger">Danger (AQI &gt; 300)</option>
              <option value="Warning">Warning (AQI &gt; 200)</option>
            </select>
          </div>

          <div className="flex bg-forest-900/60 border border-emerald-500/20 rounded-xl p-1 text-xs">
            {[
              { label: 'All', val: undefined },
              { label: 'Active', val: false },
              { label: 'Ack', val: true },
            ].map((b) => (
              <button
                key={b.label}
                onClick={() => setAckFilter(b.val)}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  ackFilter === b.val ? 'btn-cinematic-emerald' : 'text-slate-300'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer">
            <input type="checkbox" checked={showDismissed} onChange={(e) => setShowDismissed(e.target.checked)} className="accent-emerald-600" />
            Dismissed
          </label>

          <button onClick={handleMarkAllRead} className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs">
            Mark all read
          </button>

          <button onClick={loadAlerts} className="p-2 rounded-xl btn-cinematic-glass" title="Refresh Alerts">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Status & KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="glass-card border border-emerald-500/15 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 uppercase font-semibold">Unread</span>
            <div className="text-2xl font-extrabold text-white mt-0.5 tabular-nums">{alertSummary?.total_unread || 0}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-500/12 text-rose-500 border border-rose-500/25">
            <ShieldAlert className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card border border-emerald-500/15 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 uppercase font-semibold">Critical</span>
            <div className="text-2xl font-extrabold text-rose-500 mt-0.5 tabular-nums">{alertSummary?.critical_count || 0}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-500/12 text-rose-500 border border-rose-500/25">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card border border-emerald-500/15 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 uppercase font-semibold">Warning</span>
            <div className="text-2xl font-extrabold text-amber-500 mt-0.5 tabular-nums">{alertSummary?.warning_count || 0}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-500/12 text-amber-500 border border-amber-500/25">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="glass-card border border-emerald-500/15 rounded-2xl p-4 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-400 uppercase font-semibold">Email Delivery</span>
            <div className="text-sm font-bold text-white mt-1">
              {notifStatus?.email_configured ? 'SMTP Active' : 'Disabled (No SMTP)'}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-cyan-500/12 text-cyan-600 dark:text-cyan-400 border border-cyan-500/25">
            <Mail className="w-5 h-5" />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {evalMessage && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-mint-300 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{evalMessage}</span>
        </div>
      )}

      {/* Alerts Feed */}
      <div className="space-y-3">
        {alertSummary?.recent_alerts.map((alert) => {
          const isCrit = alert.severity === 'Critical';
          const isDanger = alert.severity === 'Danger';
          const badgeClass = isCrit
            ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/35'
            : isDanger
              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/35'
              : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35';

          return (
            <div
              key={alert.id}
              className={`glass-card border rounded-2xl p-5 flex flex-col md:flex-row md:items-start justify-between gap-4 ${
                alert.is_read ? 'border-emerald-500/10 opacity-80' : 'border-emerald-500/25'
              }`}
            >
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border uppercase tracking-wider font-mono ${badgeClass}`}>
                    {alert.severity}
                  </span>
                  <span className="text-xs font-bold text-white">
                    {alert.station_name}, {alert.city_name}
                  </span>
                  <span className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3 text-emerald-500" />
                    {new Date(alert.triggered_at).toLocaleString('en-IN')}
                  </span>
                  {alert.is_read && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-forest-900/60 text-slate-400">Read</span>
                  )}
                  {alert.is_dismissed && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-forest-900/60 text-slate-400">Dismissed</span>
                  )}
                </div>

                <p className="text-sm text-slate-200 leading-relaxed">{alert.message}</p>

                {alert.health_recommendation && (
                  <div className="flex items-start gap-2 text-xs p-2.5 rounded-xl bg-emerald-500/8 border border-emerald-500/15 text-slate-200">
                    <HeartPulse className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{alert.health_recommendation}</span>
                  </div>
                )}

                <div className="text-[11px] text-slate-400 font-mono">
                  {alert.pollutant}: <strong className="text-white">{Math.round(alert.measured_value)}</strong> • Threshold: {alert.threshold_value}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!alert.is_read && (
                  <button
                    onClick={() => handleMarkRead(alert.id)}
                    disabled={busyId === alert.id}
                    className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" /> Read
                  </button>
                )}
                {!alert.is_acknowledged && (
                  <button
                    onClick={() => handleAcknowledge(alert.id)}
                    disabled={busyId === alert.id}
                    className="px-3 py-1.5 rounded-xl btn-cinematic-emerald text-xs flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledge
                  </button>
                )}
                {!alert.is_dismissed && (
                  <button
                    onClick={() => handleDismiss(alert.id)}
                    disabled={busyId === alert.id}
                    className="px-3 py-1.5 rounded-xl bg-forest-900/60 border border-rose-500/25 text-rose-500 hover:bg-rose-500/10 text-xs flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Dismiss
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {!loading && alertSummary?.recent_alerts.length === 0 && (
          <div className="p-12 text-center glass-panel rounded-2xl border border-emerald-500/15 text-slate-400">
            <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500 mb-2" />
            <p className="font-semibold text-white">No alerts match your current filters</p>
          </div>
        )}
      </div>

      {/* Configurable Alert Rules */}
      <div className="glass-card rounded-2xl p-6 border border-emerald-500/20 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Sliders className="w-5 h-5 text-emerald-500" />
              Configurable Threshold Rules
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Set custom AQI, PM2.5, PM10, NO₂, SO₂, CO, or O₃ thresholds per city and evaluate against latest observations.
            </p>
          </div>
          <button
            onClick={handleEvaluateRules}
            disabled={evaluating}
            className="btn-cinematic-emerald px-4 py-2 rounded-xl text-xs flex items-center gap-2 self-start sm:self-auto"
          >
            <Play className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
            {evaluating ? 'Evaluating...' : 'Evaluate Rules Now'}
          </button>
        </div>

        <form onSubmit={handleCreateRule} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            type="text"
            placeholder="Rule name (e.g. Delhi High PM2.5)"
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            required
            className="lg:col-span-2 px-3 py-2 rounded-xl glass-input text-xs"
          />
          <select
            value={ruleCity}
            onChange={(e) => setRuleCity(e.target.value)}
            className="px-3 py-2 rounded-xl glass-input text-xs"
          >
            <option value="">All Cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </select>
          <select
            value={rulePollutant}
            onChange={(e) => setRulePollutant(e.target.value)}
            className="px-3 py-2 rounded-xl glass-input text-xs"
          >
            <option value="aqi">AQI</option>
            <option value="pm25">PM2.5 (µg/m³)</option>
            <option value="pm10">PM10 (µg/m³)</option>
            <option value="no2">NO₂ (µg/m³)</option>
            <option value="so2">SO₂ (µg/m³)</option>
            <option value="co">CO (mg/m³)</option>
            <option value="o3">O₃ (µg/m³)</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={1000}
              value={ruleThreshold}
              onChange={(e) => setRuleThreshold(e.target.value)}
              className="w-24 px-3 py-2 rounded-xl glass-input text-xs"
            />
            <select
              value={ruleSeverity}
              onChange={(e) => setRuleSeverity(e.target.value as any)}
              className="flex-1 px-2 py-2 rounded-xl glass-input text-xs"
            >
              <option value="Warning">Warning</option>
              <option value="Danger">Danger</option>
              <option value="Critical">Critical</option>
            </select>
          </div>
          <button type="submit" className="btn-cinematic-emerald px-4 py-2 rounded-xl text-xs flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" /> Add Rule
          </button>
        </form>

        {rules.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rules.map((rule) => (
              <div key={rule.id} className="flex items-center justify-between p-3.5 rounded-xl bg-forest-900/50 border border-emerald-500/15 text-xs">
                <div>
                  <div className="font-semibold text-white">{rule.name}</div>
                  <div className="text-slate-400 font-mono mt-0.5">
                    {rule.city_name || 'All Cities'} • {rule.pollutant.toUpperCase()} ≥ {rule.threshold} • {rule.severity}
                  </div>
                </div>
                <button onClick={() => handleDeleteRule(rule.id)} className="p-2 rounded-lg text-slate-400 hover:text-rose-500" title="Delete rule">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
