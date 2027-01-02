import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Cpu,
  Database,
  Flame,
  Globe,
  MapPin,
  ShieldCheck,
  Sparkles,
  FileSpreadsheet,
  ArrowRightLeft,
} from 'lucide-react';
import { api } from '../services/api';
import { ModelMetrics } from '../types';

interface LandingShowcasePageProps {
  onNavigateToApp?: (tab: string) => void;
}

export const LandingShowcasePage: React.FC<LandingShowcasePageProps> = ({
  onNavigateToApp,
}) => {
  const [health, setHealth] = useState<any>(null);
  const [metrics, setMetrics] = useState<ModelMetrics | null>(null);
  const [cityCount, setCityCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getHealth().catch(() => null),
      api.getModelMetrics().catch(() => null),
      api.getLocations().catch(() => []),
    ]).then(([h, m, locs]) => {
      if (!active) return;
      setHealth(h);
      setMetrics(m);
      setCityCount(Array.isArray(locs) ? locs.length : 0);
    });
    return () => { active = false; };
  }, []);

  const modules = [
    {
      title: 'Live Monitoring & CPCB Dashboard',
      desc: 'Track AQI, PM2.5, PM10, NO₂, SO₂, CO, and O₃ across monitored Indian cities with date filters, distribution charts, and automatic refresh.',
      tab: 'dashboard',
      icon: Activity,
    },
    {
      title: '24h / 48h / 72h / 7-Day ML Forecasting',
      desc: 'Autoregressive Scikit-Learn regressors predicting all 6 criteria pollutants with 10th–90th quantile uncertainty bands and local Explainable AI drivers.',
      tab: 'forecast',
      icon: Sparkles,
    },
    {
      title: 'Anomaly & Pollution Hotspot Detection',
      desc: 'Severity-ranked monitoring hotspots paired with causal rolling Z-score and Isolation Forest spike detection.',
      tab: 'hotspots',
      icon: Flame,
    },
    {
      title: 'Interactive India GIS & City Map',
      desc: 'Explore city-level and station-level AQI/PM2.5/PM10 markers across India plus live Open-Meteo coordinate queries.',
      tab: 'map',
      icon: MapPin,
    },
    {
      title: 'Multi-City Comparison & Analytics',
      desc: 'Side-by-side pollutant comparison, historical pollution calendar, weather correlations, and Industrial vs Traffic vs Green zone insights.',
      tab: 'comparison',
      icon: ArrowRightLeft,
    },
    {
      title: 'Environmental Reports & Alert Rules',
      desc: 'Generate downloadable PDF and CSV environmental compliance reports and manage event-deduplicated alert rules.',
      tab: 'reports',
      icon: FileSpreadsheet,
    },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Executive Header */}
      <div className="p-6 sm:p-8 rounded-3xl glass-panel border border-emerald-500/20 space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
          <Globe className="w-3.5 h-3.5" />
          <span>Smart City Environmental Intelligence Platform</span>
        </div>

        <div className="space-y-2 max-w-3xl">
          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            SmartCity AirGuard AI — Architecture &amp; Capabilities
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Full-stack urban air quality intelligence platform built with FastAPI, SQLAlchemy, Scikit-Learn, React 19, TypeScript, Recharts, and Leaflet. Implements statutory Indian CPCB NAQI breakpoints across six criteria pollutants with strict chronological ML validation.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => onNavigateToApp?.('dashboard')}
            className="btn-cinematic-emerald px-5 py-2.5 rounded-xl text-xs flex items-center gap-2"
          >
            <span>Open Operations Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => onNavigateToApp?.('forecast')}
            className="btn-cinematic-glass px-5 py-2.5 rounded-xl text-xs flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-emerald-500" />
            <span>Launch ML Forecasting</span>
          </button>
          <button
            onClick={() => onNavigateToApp?.('model')}
            className="btn-cinematic-glass px-5 py-2.5 rounded-xl text-xs flex items-center gap-2"
          >
            <Cpu className="w-4 h-4 text-cyan-500" />
            <span>Inspect Model Evaluation</span>
          </button>
        </div>
      </div>

      {/* Live Verified Platform Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
          <span className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-emerald-500" /> Monitored Network
          </span>
          <div className="text-2xl font-black text-white tabular-nums">
            {cityCount || '—'} Cities • {health?.active_stations_count ?? '—'} Stations
          </div>
          <span className="text-xs text-slate-400">SQLite / SQLAlchemy ORM</span>
        </div>

        <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
          <span className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-cyan-500" /> Active ML Model
          </span>
          <div className="text-2xl font-black text-white truncate">
            {metrics?.model_name || 'HistGradientBoosting'}
          </div>
          <span className="text-xs text-slate-400 font-mono">{metrics?.version || '—'}</span>
        </div>

        <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
          <span className="text-[11px] font-mono uppercase text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" /> Held-Out Accuracy
          </span>
          <div className="text-2xl font-black text-emerald-500 tabular-nums">
            {metrics ? `R² ${metrics.metrics.r2} • MAE ${metrics.metrics.mae}` : '—'}
          </div>
          <span className="text-xs text-slate-400">
            {metrics ? `${metrics.test_samples.toLocaleString()} future test rows` : 'Evaluating...'}
          </span>
        </div>

        <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
          <span className="text-[11px] font-mono uppercase text-slate-400">Data Provenance</span>
          <div className="text-lg font-extrabold text-white">Transparent Sources</div>
          <span className="text-xs text-slate-400">
            Distinguishes sample baseline, user CSVs, Open-Meteo API &amp; ML predictions
          </span>
        </div>
      </div>

      {/* Core Modules Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <div
              key={mod.tab}
              className="p-5 rounded-2xl glass-card glass-card-hover border border-emerald-500/15 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-500">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="text-base font-bold text-white">{mod.title}</h2>
                <p className="text-xs text-slate-300 leading-relaxed">{mod.desc}</p>
              </div>
              <button
                onClick={() => onNavigateToApp?.(mod.tab)}
                className="w-full py-2 rounded-xl btn-cinematic-glass text-xs flex items-center justify-center gap-1.5"
              >
                <span>Open Module</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default LandingShowcasePage;
