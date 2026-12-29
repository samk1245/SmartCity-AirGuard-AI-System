import React, { useState, useEffect } from 'react';
import {
  Bell,
  CheckCircle2,
  Clock,
  X,
  ExternalLink,
  Check,
  RefreshCw,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { AlertItem } from '../types';
import { api } from '../services/api';
import { playCyberClick } from '../utils/audioSystem';

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToAlerts: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  onClose,
  onNavigateToAlerts,
}) => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAlerts = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getAlerts(undefined, undefined, undefined, false);
      setAlerts(res.recent_alerts || []);
    } catch (e: any) {
      setError(e.message || 'Unable to reach alerts service.');
      setAlerts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchAlerts();
    }
  }, [isOpen]);

  const handleMarkRead = async (id: number) => {
    try {
      playCyberClick();
      const updated = await api.markAlertRead(id);
      setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, ...updated, is_read: true } : a)));
    } catch (e: any) {
      setError(e.message || 'Failed to mark alert as read.');
    }
  };

  const handleDismiss = async (id: number) => {
    try {
      playCyberClick();
      await api.dismissAlert(id);
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch (e: any) {
      setError(e.message || 'Failed to dismiss alert.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      playCyberClick();
      await api.markAllAlertsRead();
      setAlerts((prev) => prev.map((a) => ({ ...a, is_read: true })));
    } catch (e: any) {
      setError(e.message || 'Failed to mark notifications read.');
    }
  };

  if (!isOpen) return null;

  const unreadCount = alerts.filter((a) => !a.is_read).length;

  const getSeverityStyle = (sev: string) => {
    switch (sev) {
      case 'Critical':
      case 'Danger':
        return 'text-rose-600 dark:text-rose-400 bg-rose-500/12 border-rose-500/35';
      case 'Warning':
        return 'text-amber-600 dark:text-amber-400 bg-amber-500/12 border-amber-500/35';
      default:
        return 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/12 border-cyan-500/35';
    }
  };

  return (
    <div
      className="absolute right-0 top-14 w-80 sm:w-96 rounded-2xl glass-panel border border-emerald-500/25 shadow-xl z-50 overflow-hidden animate-card-expand"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="p-4 bg-forest-900/70 border-b border-emerald-500/20 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-rose-500" />
          <h3 className="text-xs font-bold text-white uppercase tracking-wider">Alerts &amp; Inbox</h3>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500 text-white preserve-white">
              {unreadCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="text-[11px] text-emerald-600 dark:text-mint-300 hover:underline font-semibold"
            >
              Mark all read
            </button>
          )}
          <button onClick={onClose} className="text-slate-400 hover:text-white p-1 rounded-lg" aria-label="Close notifications">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="max-h-[380px] overflow-y-auto p-3 space-y-2">
        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-500" />
            <span>Loading alerts...</span>
          </div>
        ) : alerts.length === 0 && !error ? (
          <div className="py-8 text-center text-xs text-slate-400">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-1.5" />
            <span>No active alerts in your inbox.</span>
          </div>
        ) : (
          alerts.slice(0, 12).map((a) => (
            <div
              key={a.id}
              className={`p-3 rounded-xl border transition-colors ${
                a.is_read
                  ? 'bg-forest-950/40 border-emerald-500/10 opacity-75'
                  : 'bg-forest-900/60 border-emerald-500/25'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold border uppercase font-mono shrink-0 ${getSeverityStyle(a.severity)}`}>
                    {a.severity}
                  </span>
                  <span className="text-[11px] font-bold text-white truncate">{a.city_name}</span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!a.is_read && (
                    <button
                      onClick={() => handleMarkRead(a.id)}
                      className="text-[10px] text-emerald-600 dark:text-mint-300 hover:underline flex items-center gap-0.5 font-semibold"
                      title="Mark as read"
                    >
                      <Check className="w-3 h-3" /> Read
                    </button>
                  )}
                  <button
                    onClick={() => handleDismiss(a.id)}
                    className="text-slate-400 hover:text-rose-500 p-0.5"
                    title="Dismiss alert"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-200 mt-1.5 leading-relaxed">{a.message}</p>

              <div className="mt-2 pt-1.5 border-t border-emerald-500/10 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                <span className="truncate max-w-[160px]">{a.station_name}</span>
                <span className="flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3 text-emerald-500" />
                  {new Date(a.triggered_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-3 bg-forest-900/70 border-t border-emerald-500/20 text-center">
        <button
          onClick={() => {
            playCyberClick();
            onNavigateToAlerts();
            onClose();
          }}
          className="text-xs text-emerald-600 dark:text-mint-300 hover:underline font-bold flex items-center justify-center gap-1.5 w-full"
        >
          <span>Open Full Alerts &amp; Rules Center</span>
          <ExternalLink className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};

export default NotificationCenter;
