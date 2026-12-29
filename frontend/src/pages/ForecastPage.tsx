import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  TrendingUp,
  AlertCircle,
  Clock,
  Cpu,
  RefreshCw,
  CheckCircle2,
  Info,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { City, ForecastData, PredictionAuditResponse } from '../types';
import { api } from '../services/api';
import { AQIBadge } from '../components/AQIBadge';
import { SkeletonChart } from '../components/SkeletonLoader';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { playCyberClick } from '../utils/audioSystem';

interface ForecastPageProps {
  cities: City[];
  defaultStationId?: number;
}

export const ForecastPage: React.FC<ForecastPageProps> = ({
  cities,
  defaultStationId,
}) => {
  const allStations = cities.flatMap((c) => c.stations);
  const [selectedStationId, setSelectedStationId] = useState<number>(
    defaultStationId || (allStations[0]?.id ?? 1)
  );
  // Horizons: 24h, 48h, 7 days (168h), 30 days (720h)
  const [horizonHours, setHorizonHours] = useState<number>(24);
  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [audit, setAudit] = useState<PredictionAuditResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultStationId) setSelectedStationId(defaultStationId);
  }, [defaultStationId]);

  const loadForecast = useCallback(async () => {
    if (!selectedStationId) return;
    try {
      setLoading(true);
      setError(null);
      const [data, auditRes] = await Promise.all([
        api.getForecast(selectedStationId, horizonHours),
        api.getPredictionAudit(selectedStationId, 48).catch(() => null),
      ]);
      setForecast(data);
      setAudit(auditRes);
    } catch (err: any) {
      setError(err.message || 'Failed to generate forecast.');
      setForecast(null);
    } finally {
      setLoading(false);
    }
  }, [selectedStationId, horizonHours]);

  useEffect(() => {
    loadForecast();
  }, [loadForecast]);

  const chartData = forecast?.forecasts.map((pt) => ({
    time:
      horizonHours > 48
        ? new Date(pt.target_time).toLocaleDateString('en-IN', { weekday: 'short', hour: '2-digit' })
        : new Date(pt.target_time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
    predicted_aqi: pt.predicted_aqi,
    lower: pt.confidence_lower,
    upper: pt.confidence_upper,
    predicted_pm25: pt.predicted_pm25,
    predicted_pm10: pt.predicted_pm10,
    horizon: `+${pt.horizon_hours}h`,
  }));

  const maxPredicted = forecast?.forecasts.reduce(
    (max, pt) => (pt.predicted_aqi > max.predicted_aqi ? pt : max),
    forecast.forecasts[0]
  );
  const minPredicted = forecast?.forecasts.reduce(
    (min, pt) => (pt.predicted_aqi < min.predicted_aqi ? pt : min),
    forecast.forecasts[0]
  );

  const selectedStationObj = allStations.find((s) => s.id === selectedStationId);
  const deltaFromNow = forecast && maxPredicted ? Math.round(maxPredicted.predicted_aqi - forecast.current_aqi) : 0;

  // Data-driven narrative from actual forecast points
  const peakAqi = maxPredicted?.predicted_aqi ?? 0;
  const riskLevel = peakAqi > 300 ? 'Very Poor / Severe' : peakAqi > 200 ? 'Elevated Risk' : peakAqi > 100 ? 'Moderate Caution' : 'Low Risk';
  const riskClass = peakAqi > 300
    ? 'text-rose-600 dark:text-rose-400 bg-rose-500/12 border-rose-500/35'
    : peakAqi > 200
      ? 'text-orange-600 dark:text-orange-400 bg-orange-500/12 border-orange-500/35'
      : peakAqi > 100
        ? 'text-amber-600 dark:text-amber-400 bg-amber-500/12 border-amber-500/35'
        : 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 border-emerald-500/35';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            <span>ML Forecasting • 10th–90th Quantile Intervals</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            AQI &amp; Particulate Forecasting
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Autoregressive multi-step forecasting with dedicated AQI, PM2.5, and PM10 models and uncertainty bounds widening with lead time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedStationId}
            onChange={(e) => {
              playCyberClick();
              setSelectedStationId(Number(e.target.value));
            }}
            className="px-3 py-2 rounded-xl glass-input text-xs font-medium max-w-[260px]"
          >
            {allStations.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} ({st.city_name})
              </option>
            ))}
          </select>

          <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1 text-xs">
            {[
              { label: '24h', hours: 24 },
              { label: '48h', hours: 48 },
              { label: '7 Days', hours: 168 },
              { label: '30 Days', hours: 720 },
            ].map((btn) => (
              <button
                key={btn.hours}
                onClick={() => {
                  playCyberClick();
                  setHorizonHours(btn.hours);
                }}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors ${
                  horizonHours === btn.hours ? 'bg-emerald-700 text-white preserve-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <button
            onClick={loadForecast}
            disabled={loading}
            className="p-2 rounded-xl btn-cinematic-glass disabled:opacity-50"
            title="Re-run forecast"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !forecast ? (
        !error ? <SkeletonChart /> : null
      ) : (
        <>
          {/* Summary Strip — strictly real model values */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Latest Observed</span>
                <div className="text-3xl font-black text-white mt-1 tabular-nums">
                  <AnimatedCounter value={forecast.current_aqi} />
                </div>
                <span className="text-xs text-slate-400">{selectedStationObj?.city_name}</span>
              </div>
              <AQIBadge category={forecast.current_category} aqi={forecast.current_aqi} size="md" />
            </div>

            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">
                  Peak (+{maxPredicted?.horizon_hours}h)
                </span>
                <div className="text-3xl font-black text-rose-500 mt-1 tabular-nums">
                  <AnimatedCounter value={maxPredicted ? maxPredicted.predicted_aqi : 0} />
                </div>
                <span className="text-xs text-slate-400">
                  Best window: {minPredicted ? `${Math.round(minPredicted.predicted_aqi)} AQI (+${minPredicted.horizon_hours}h)` : '—'}
                </span>
              </div>
              {maxPredicted && <AQIBadge category={maxPredicted.predicted_category} aqi={maxPredicted.predicted_aqi} size="md" />}
            </div>

            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex flex-col justify-between">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Risk Assessment</span>
              <div className="my-1.5">
                <span className={`px-2.5 py-1 rounded-xl text-xs font-bold border inline-block ${riskClass}`}>
                  {riskLevel}
                </span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">
                Δ from baseline: {deltaFromNow >= 0 ? '+' : ''}{deltaFromNow} AQI
              </span>
            </div>

            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Model Version</span>
                <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  R² {forecast.model_r2 != null ? forecast.model_r2.toFixed(4) : '—'}
                </span>
              </div>
              <div className="text-sm font-bold text-white mt-1 flex items-center gap-1.5 font-mono truncate">
                <Cpu className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0" />
                <span className="truncate">{forecast.model_version}</span>
              </div>
              <span className="text-[11px] text-slate-400 border-t border-emerald-500/10 pt-1.5 font-mono">
                Held-out MAE: {forecast.model_mae != null ? `${forecast.model_mae} AQI` : '—'}
              </span>
            </div>
          </div>

          {/* Main Trajectory Chart */}
          <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <div className="pb-3 border-b border-emerald-500/15">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-500" />
                Predicted AQI &amp; PM2.5 with 10th–90th Quantile Uncertainty Band
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{forecast.caveats}</p>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fcBand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2BB2C4" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2BB2C4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} domain={['dataMin - 15', 'dataMax + 20']} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="upper" name="90th Pct Upper" stroke="#2BB2C4" strokeDasharray="4 4" fill="url(#fcBand)" />
                  <Line type="monotone" dataKey="predicted_aqi" name="Predicted AQI" stroke="#0F6E4A" strokeWidth={2.8} dot={{ r: 2.5 }} />
                  <Line type="monotone" dataKey="lower" name="10th Pct Lower" stroke="#2BB2C4" strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="predicted_pm25" name="Predicted PM2.5 (µg/m³)" stroke="#D97706" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Forecast Summary & Actual vs Predicted Audit */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Info className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                Model Outlook Summary (Derived from Forecast)
              </h3>
              <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                <li>
                  • Expected peak of <strong className="text-white">{Math.round(maxPredicted?.predicted_aqi ?? 0)} AQI</strong> ({maxPredicted?.predicted_category}) at{' '}
                  <span className="font-mono">{maxPredicted ? new Date(maxPredicted.target_time).toLocaleString('en-IN') : '—'}</span>.
                </li>
                <li>
                  • Lowest predicted window of <strong className="text-white">{Math.round(minPredicted?.predicted_aqi ?? 0)} AQI</strong> ({minPredicted?.predicted_category}) at{' '}
                  <span className="font-mono">{minPredicted ? new Date(minPredicted.target_time).toLocaleString('en-IN') : '—'}</span>.
                </li>
                <li>
                  • Uncertainty interval width expands from{' '}
                  <strong className="text-white">
                    ±{Math.round(((forecast.forecasts[0]?.confidence_upper ?? 0) - (forecast.forecasts[0]?.confidence_lower ?? 0)) / 2)}
                  </strong>{' '}
                  AQI at +1h to{' '}
                  <strong className="text-white">
                    ±{Math.round(((forecast.forecasts[forecast.forecasts.length - 1]?.confidence_upper ?? 0) - (forecast.forecasts[forecast.forecasts.length - 1]?.confidence_lower ?? 0)) / 2)}
                  </strong>{' '}
                  AQI at the end of the horizon due to autoregressive error propagation.
                </li>
              </ul>
            </div>

            <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Predicted vs Actual Forecast Audit
              </h3>
              {audit && audit.matched_count > 0 ? (
                <div className="space-y-3">
                  <div className="text-xs font-mono text-slate-300 flex flex-wrap gap-4">
                    <span>Matched points: <strong>{audit.matched_count}</strong></span>
                    {audit.metrics && (
                      <>
                        <span>Realized MAE: <strong>{audit.metrics.mae}</strong></span>
                        <span>RMSE: <strong>{audit.metrics.rmse}</strong></span>
                        <span>Bias: <strong>{audit.metrics.mean_bias}</strong></span>
                      </>
                    )}
                  </div>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={audit.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                        <XAxis dataKey="timestamp" fontSize={9} stroke="#64748b" tickFormatter={(v) => String(v).slice(11, 16)} />
                        <YAxis fontSize={10} stroke="#64748b" />
                        <Tooltip />
                        <Line type="monotone" dataKey="actual_aqi" name="Actual AQI" stroke="#334155" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="predicted_aqi" name="Predicted AQI" stroke="#0F6E4A" strokeWidth={2} dot={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 leading-relaxed">
                  No overlapping actual observations exist yet for persisted future forecasts at this station. View out-of-sample Actual vs Predicted accuracy on the <strong>ML Model Performance</strong> page.
                </p>
              )}
            </div>
          </div>

          {/* Step-Through Tiles */}
          <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-500" />
              Forecast Breakdown (Next 12 Returned Steps)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {forecast.forecasts.slice(0, 12).map((pt) => (
                <div
                  key={pt.horizon_hours}
                  className="p-3.5 rounded-2xl glass-card border border-emerald-500/15 text-center flex flex-col justify-between"
                >
                  <span className="text-[11px] font-mono font-bold text-cyan-700 dark:text-cyan-300">+{pt.horizon_hours}h</span>
                  <div className="my-2">
                    <span className="text-2xl font-black text-white tabular-nums">{Math.round(pt.predicted_aqi)}</span>
                    <span className="block text-[10px] font-mono text-slate-400">
                      [{Math.round(pt.confidence_lower ?? pt.predicted_aqi)}–{Math.round(pt.confidence_upper ?? pt.predicted_aqi)}]
                    </span>
                  </div>
                  <AQIBadge category={pt.predicted_category} size="sm" showNumber={false} />
                  <div className="text-[10px] text-slate-400 mt-2 pt-1.5 border-t border-emerald-500/10 font-mono">
                    PM2.5: {pt.predicted_pm25 ?? '—'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default ForecastPage;
