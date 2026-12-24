import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  Server,
  Cpu,
  Database,
  Radio,
  Users,
  RefreshCw,
  Activity,
  Lock,
  AlertTriangle,
  Plus,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { City, ModelMetrics } from '../types';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { playCyberClick, playSuccessChime } from '../utils/audioSystem';

interface AdminPanelPageProps {
  cities: City[];
}

export const AdminPanelPage: React.FC<AdminPanelPageProps> = ({ cities }) => {
  const { user, setAuthModalOpen } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'stations' | 'models' | 'logs'>('overview');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [logLevelFilter, setLogLevelFilter] = useState<string>('');
  const [modelMetrics, setModelMetrics] = useState<ModelMetrics | null>(null);
  const [isTraining, setIsTraining] = useState<boolean>(false);
  const [trainStatus, setTrainStatus] = useState<string | null>(null);
  const [searchStation, setSearchStation] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add station form state
  const [newStationName, setNewStationName] = useState('');
  const [newStationCode, setNewStationCode] = useState('');
  const [newStationCityId, setNewStationCityId] = useState<number>(cities[0]?.id || 1);
  const [newStationLat, setNewStationLat] = useState('28.6139');
  const [newStationLng, setNewStationLng] = useState('77.2090');

  const allStations = cities.flatMap((c) => c.stations);

  const loadAdminData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    setErrorMsg(null);
    try {
      const [ov, usr, lg, met] = await Promise.all([
        api.getAdminOverview(),
        api.getAdminUsers(),
        api.getAdminLogs(logLevelFilter || undefined, 50),
        api.getModelMetrics().catch(() => null),
      ]);
      setOverview(ov);
      setUsers(usr);
      setLogs(lg);
      if (met) setModelMetrics(met);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load administrative telemetry');
    }
  }, [user, logLevelFilter]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 rounded-2xl glass-panel border border-emerald-500/25 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-emerald-400" />
        </div>
        <h2 className="text-xl font-bold text-white">Administrator Authorization Required</h2>
        <p className="text-sm text-slate-300">
          {user
            ? `Signed in as ${user.email} (${user.role}). Only accounts with the "admin" role can access system health, user management, and station controls.`
            : 'Please sign in with an Administrator account to access the AirGuard Command Console.'}
        </p>
        <button
          onClick={() => setAuthModalOpen(true)}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white preserve-white text-sm font-semibold transition-colors"
        >
          {user ? 'Switch to Admin Account' : 'Sign In as Administrator'}
        </button>
      </div>
    );
  }

  const handleToggleUserRole = async (u: any) => {
    const nextRole = u.role === 'admin' ? 'citizen' : 'admin';
    try {
      await api.updateAdminUser(u.id, { role: nextRole });
      await loadAdminData();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleToggleUserActive = async (u: any) => {
    try {
      await api.updateAdminUser(u.id, { is_active: !u.is_active });
      await loadAdminData();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleCreateStation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminStation({
        city_id: Number(newStationCityId),
        name: newStationName,
        code: newStationCode,
        latitude: parseFloat(newStationLat),
        longitude: parseFloat(newStationLng),
      });
      setNewStationName('');
      setNewStationCode('');
      setTrainStatus('New monitoring station registered successfully. Refresh page to sync city registry.');
      await loadAdminData();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleRetrain = async () => {
    try {
      playCyberClick();
      setIsTraining(true);
      setTrainStatus('Retraining HistGradientBoostingRegressor on latest observations...');
      await api.triggerTrainModel('HistGradientBoosting');
      setTrainStatus('Model retraining completed and persisted.');
      playSuccessChime();
      await loadAdminData();
    } catch (e: any) {
      setTrainStatus(`Retraining error: ${e.message}`);
    } finally {
      setIsTraining(false);
    }
  };

  const filteredStations = allStations.filter(
    (s) =>
      s.name.toLowerCase().includes(searchStation.toLowerCase()) ||
      s.city_name?.toLowerCase().includes(searchStation.toLowerCase()) ||
      s.code?.toLowerCase().includes(searchStation.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-2xl glass-panel border border-emerald-500/25">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-forest-900/80 border border-emerald-500/35 text-emerald-300 text-xs font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>RBAC Admin Console • {user.email}</span>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Environmental Platform Administration
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Live API health telemetry, user &amp; role management, monitoring station registry, ML lifecycle, and audit logs.
          </p>
        </div>

        <button
          onClick={loadAdminData}
          className="px-4 py-2 rounded-xl bg-forest-900/80 hover:bg-forest-800 border border-emerald-500/30 text-emerald-300 text-xs font-semibold flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl glass-card border border-emerald-500/20">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>API Requests</span>
            <Server className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">
            <AnimatedCounter value={overview?.api_health?.total_requests || 0} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Error rate: {overview?.api_health?.error_rate_percent ?? 0}% • Rate limit {overview?.api_health?.limit_per_minute ?? 180}/min
          </div>
        </div>

        <div className="p-4 rounded-2xl glass-card border border-emerald-500/20">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Registered Users</span>
            <Users className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">
            <AnimatedCounter value={overview?.database_stats?.users_count || users.length} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Multi-user RBAC enabled</div>
        </div>

        <div className="p-4 rounded-2xl glass-card border border-emerald-500/20">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Stations</span>
            <Radio className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">
            <AnimatedCounter value={overview?.database_stats?.active_stations_count || allStations.length} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Across {overview?.database_stats?.cities_count || cities.length} Indian cities
          </div>
        </div>

        <div className="p-4 rounded-2xl glass-card border border-emerald-500/20">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Observations Stored</span>
            <Database className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white mt-1">
            <AnimatedCounter value={overview?.database_stats?.observations_count || 0} />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Recent errors logged: {overview?.recent_errors_count ?? 0}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-emerald-500/20 pb-3">
        {[
          { id: 'overview', label: 'API Health', icon: Activity },
          { id: 'users', label: 'Users & Roles', icon: Users },
          { id: 'stations', label: 'Cities & Stations', icon: Radio },
          { id: 'models', label: 'ML Models', icon: Cpu },
          { id: 'logs', label: 'Activity & Error Logs', icon: Server },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors ${
              activeTab === tab.id
                ? 'bg-emerald-600 text-white preserve-white'
                : 'bg-forest-950/60 text-slate-300 hover:text-white border border-emerald-500/20'
            }`}
          >
            <tab.icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl glass-card border border-emerald-500/20 space-y-3">
            <h3 className="text-sm font-bold text-white">API Gateway &amp; Cache Telemetry</h3>
            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>Status</span>
                <span className="text-emerald-400 font-semibold uppercase">{overview?.api_health?.status || 'operational'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>Uptime (seconds)</span>
                <span className="font-mono">{overview?.api_health?.uptime_seconds ?? 0}s</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>4xx / 5xx Responses</span>
                <span className="font-mono">{overview?.api_health?.error_4xx ?? 0} / {overview?.api_health?.error_5xx ?? 0}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>Rate-Limited Requests</span>
                <span className="font-mono">{overview?.api_health?.rate_limited_count ?? 0}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span>In-Memory Cache Keys</span>
                <span className="font-mono">{overview?.api_health?.cache_entries ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl glass-card border border-emerald-500/20 space-y-3">
            <h3 className="text-sm font-bold text-white">Database Inventory</h3>
            <div className="space-y-2 text-xs text-slate-300">
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>Forecast Records</span>
                <span className="font-mono">{overview?.database_stats?.forecasts_count ?? 0}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>Pollution Alerts</span>
                <span className="font-mono">{overview?.database_stats?.alerts_count ?? 0}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-emerald-500/10">
                <span>Trained Model Versions</span>
                <span className="font-mono">{overview?.database_stats?.models_count ?? 0}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span>Total Stations</span>
                <span className="font-mono">{overview?.database_stats?.stations_count ?? allStations.length}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="p-5 rounded-2xl glass-card border border-emerald-500/20 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-emerald-500/20 text-slate-400">
                <th className="py-2.5 pr-4">Name</th>
                <th className="py-2.5 pr-4">Email</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-500/10">
              {users.map((u) => (
                <tr key={u.id} className="text-slate-200">
                  <td className="py-3 pr-4 font-medium text-white">{u.full_name}</td>
                  <td className="py-3 pr-4 font-mono">{u.email}</td>
                  <td className="py-3 pr-4">
                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${u.role === 'admin' ? 'bg-teal-500/20 text-teal-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 pr-4">
                    {u.is_active ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" /> Active</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-400"><XCircle className="w-3.5 h-3.5" /> Disabled</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 flex gap-2">
                    <button
                      onClick={() => handleToggleUserRole(u)}
                      className="px-2.5 py-1 rounded-lg bg-forest-900 hover:bg-forest-800 border border-emerald-500/25 text-[11px]"
                    >
                      Toggle Role
                    </button>
                    {u.id !== user.id && (
                      <button
                        onClick={() => handleToggleUserActive(u)}
                        className="px-2.5 py-1 rounded-lg bg-forest-900 hover:bg-forest-800 border border-rose-500/25 text-[11px]"
                      >
                        {u.is_active ? 'Disable' : 'Enable'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'stations' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateStation} className="p-5 rounded-2xl glass-card border border-emerald-500/20 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">City</label>
              <select
                value={newStationCityId}
                onChange={(e) => setNewStationCityId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl bg-forest-950/90 border border-emerald-500/25 text-xs text-white"
              >
                {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Station Name</label>
              <input required value={newStationName} onChange={(e) => setNewStationName(e.target.value)} placeholder="Sector 62, Noida" className="w-full px-3 py-2 rounded-xl bg-forest-950/90 border border-emerald-500/25 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Code</label>
              <input required value={newStationCode} onChange={(e) => setNewStationCode(e.target.value)} placeholder="NOI-S62-01" className="w-full px-3 py-2 rounded-xl bg-forest-950/90 border border-emerald-500/25 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Latitude</label>
              <input required value={newStationLat} onChange={(e) => setNewStationLat(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-forest-950/90 border border-emerald-500/25 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Longitude</label>
              <input required value={newStationLng} onChange={(e) => setNewStationLng(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-forest-950/90 border border-emerald-500/25 text-xs text-white" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white preserve-white text-xs font-semibold flex items-center justify-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              <span>Add Station</span>
            </button>
          </form>

          <div className="p-5 rounded-2xl glass-card border border-emerald-500/20 space-y-3">
            <input
              type="text"
              value={searchStation}
              onChange={(e) => setSearchStation(e.target.value)}
              placeholder="Filter stations by name, city, or code..."
              className="w-full sm:w-80 px-3.5 py-2 rounded-xl bg-forest-950/90 border border-emerald-500/25 text-xs text-white"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-96 overflow-y-auto">
              {filteredStations.slice(0, 30).map((st) => (
                <div key={st.id} className="p-3.5 rounded-xl bg-forest-950/60 border border-emerald-500/15 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-white">{st.name}</div>
                    <div className="text-[11px] text-slate-400">{st.city_name} • {st.code}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${st.is_active ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
                    {st.is_active ? 'Active' : 'Paused'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'models' && (
        <div className="p-5 rounded-2xl glass-card border border-emerald-500/20 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Active Prediction Engine: {modelMetrics?.model_name || 'HistGradientBoostingRegressor'}</h3>
              <p className="text-xs text-slate-400">
                Version: {modelMetrics?.version || 'v2.0'} • MAE: {modelMetrics?.metrics?.mae ?? '—'} • RMSE: {modelMetrics?.metrics?.rmse ?? '—'} • R²: {modelMetrics?.metrics?.r2 ?? '—'}
              </p>
            </div>
            <button
              onClick={handleRetrain}
              disabled={isTraining}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white preserve-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isTraining ? 'animate-spin' : ''}`} />
              <span>{isTraining ? 'Training...' : 'Retrain ML Pipeline'}</span>
            </button>
          </div>
          {trainStatus && <p className="text-xs text-emerald-300">{trainStatus}</p>}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="p-5 rounded-2xl glass-card border border-emerald-500/20 space-y-3">
          <div className="flex items-center gap-2">
            {['', 'INFO', 'WARNING', 'ERROR'].map((lvl) => (
              <button
                key={lvl || 'ALL'}
                onClick={() => setLogLevelFilter(lvl)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  logLevelFilter === lvl ? 'bg-emerald-600 text-white preserve-white' : 'bg-forest-950/70 text-slate-300 border border-emerald-500/20'
                }`}
              >
                {lvl || 'All Levels'}
              </button>
            ))}
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {logs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl bg-forest-950/60 border border-emerald-500/15 flex items-start justify-between gap-4 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      log.level === 'ERROR' ? 'bg-rose-500/20 text-rose-300' : log.level === 'WARNING' ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'
                    }`}>{log.level}</span>
                    <span className="font-mono text-[11px] text-teal-300">[{log.category}]</span>
                    <span className="font-semibold text-white">{log.action}</span>
                  </div>
                  {(log.details || log.actor_email) && (
                    <div className="text-[11px] text-slate-400 mt-1">
                      {log.actor_email ? `Actor: ${log.actor_email} • ` : ''}{log.details}
                    </div>
                  )}
                </div>
                <span className="text-[10px] font-mono text-slate-500 shrink-0">
                  {log.created_at ? new Date(log.created_at).toLocaleString() : ''}
                </span>
              </div>
            ))}
            {logs.length === 0 && <p className="text-xs text-slate-400">No activity logs recorded for this filter.</p>}
          </div>
        </div>
      )}
    </div>
  );
};
