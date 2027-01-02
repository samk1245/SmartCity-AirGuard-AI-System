import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Sparkles,
  TrendingUp,
  AlertCircle,
  Clock,
  Cpu,
  RefreshCw,
  CheckCircle2,
  Brain,
  Layers,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  LineChart,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { City, ForecastData, PredictionAuditResponse, BacktestResponse } from '../types';
import { api } from '../services/api';
import { AQIBadge } from '../components/AQIBadge';
import { SkeletonChart } from '../components/SkeletonLoader';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { useToast } from '../context/ToastContext';
import { playCyberClick } from '../utils/audioSystem';

interface ForecastPageProps {
  cities: City[];
  defaultStationId?: number;
}

type PollutantKey = 'predicted_pm25' | 'predicted_pm10' | 'predicted_no2' | 'predicted_so2' | 'predicted_co' | 'predicted_o3';

const POLLUTANT_META: Record<PollutantKey, { label: string; unit: string; color: string }> = {
  predicted_pm25: { label: 'PM2.5', unit: 'µg/m³', color: '#10B981' },
  predicted_pm10: { label: 'PM10', unit: 'µg/m³', color: '#2BB2C4' },
  predicted_no2: { label: 'NO₂', unit: 'µg/m³', color: '#F59E0B' },
  predicted_so2: { label: 'SO₂', unit: 'µg/m³', color: '#EC4899' },
  predicted_co: { label: 'CO', unit: 'mg/m³', color: '#8B5CF6' },
  predicted_o3: { label: 'O₃', unit: 'µg/m³', color: '#3B82F6' },
};

export const ForecastPage: React.FC<ForecastPageProps> = ({
  cities,
  defaultStationId,
}) => {
  const toast = useToast();
  const allStations = cities.flatMap((c) => c.stations);
  const [selectedStationId, setSelectedStationId] = useState<number>(
    defaultStationId || (allStations[0]?.id ?? 1)
  );
  const [horizonHours, setHorizonHours] = useState<number>(24);
  const [selectedPollutant, setSelectedPollutant] = useState<PollutantKey>('predicted_pm25');
  const [forecast, setForecast] = useState<ForecastData | null>(null);
  const [backtest, setBacktest] = useState<BacktestResponse | null>(null);
  const [audit, setAudit] = useState<PredictionAuditResponse | null>(null);
  const [compareTab, setCompareTab] = useState<'backtest' | 'audit'>('backtest');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const requestSeqRef = useRef<number>(0);

  useEffect(() => {
    if (defaultStationId) setSelectedStationId(defaultStationId);
  }, [defaultStationId]);

  const loadForecast = useCallback(async () => {
    if (!selectedStationId) return;
    const seq = ++requestSeqRef.current;
    try {
      setLoading(true);
      setError(null);
      const [data, btRes, auditRes] = await Promise.all([
        api.getForecast(selectedStationId, horizonHours),
        api.getPredictionBacktest(selectedStationId, 72).catch(() => null),
        api.getPredictionAudit(selectedStationId, 48).catch(() => null),
      ]);
      if (seq !== requestSeqRef.current) return;
      setForecast(data);
      setBacktest(btRes);
      setAudit(auditRes);
    } catch (err: any) {
      if (seq !== requestSeqRef.current) return;
      const msg = err.message || 'Failed to generate forecast.';
      setError(msg);
      setForecast(null);
      toast.error('Forecast generation failed', msg);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [selectedStationId, horizonHours, toast]);

  useEffect(() => {
    loadForecast();
  }, [loadForecast]);

  const chartData = (forecast?.forecasts || []).map((pt) => ({
    time:
      horizonHours > 72
        ? new Date(pt.target_time).toLocaleDateString('en-IN', { weekday: 'short', hour: '2-digit' })
        : new Date(pt.target_time).toLocaleTimeString('en-IN', { day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }),
    predicted_aqi: pt.predicted_aqi,
    lower: pt.confidence_lower,
    upper: pt.confidence_upper,
    predicted_pm25: pt.predicted_pm25,
    predicted_pm10: pt.predicted_pm10,
    predicted_no2: pt.predicted_no2,
    predicted_so2: pt.predicted_so2,
    predicted_co: pt.predicted_co,
    predicted_o3: pt.predicted_o3,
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
  const peakAqi = maxPredicted?.predicted_aqi ?? 0;
  const riskLevel = peakAqi > 300 ? 'Very Poor / Severe' : peakAqi > 200 ? 'Elevated Risk' : peakAqi > 100 ? 'Moderate Caution' : 'Low Risk';
  const riskClass = peakAqi > 300
    ? 'text-rose-500 bg-rose-500/12 border-rose-500/35'
    : peakAqi > 200
      ? 'text-orange-500 bg-orange-500/12 border-orange-500/35'
      : peakAqi > 100
        ? 'text-amber-500 bg-amber-500/12 border-amber-500/35'
        : 'text-emerald-500 bg-emerald-500/12 border-emerald-500/35';

  const latestForecastPoint = forecast?.forecasts?.[forecast.forecasts.length - 1];
  const next24Pt = forecast?.forecasts?.find((p) => p.horizon_hours >= 24) || forecast?.forecasts?.[forecast.forecasts.length - 1];
  const next48Pt = forecast?.forecasts?.find((p) => p.horizon_hours >= 48);
  const next72Pt = forecast?.forecasts?.find((p) => p.horizon_hours >= 72);

  const sourceBadge = forecast?.data_source?.includes('upload')
    ? 'Uploaded Telemetry'
    : forecast?.data_source?.includes('open_meteo')
      ? 'Live API Baseline'
      : 'Sample Dataset Baseline';

  return (
    <div className="space-y-6">
      {/* Header & Horizon Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Multi-Pollutant ML Forecasting</span>
            </div>
            {forecast && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-forest-900/70 border border-emerald-500/20 text-[11px] font-mono text-slate-300">
                <Database className="w-3 h-3 text-emerald-500" />
                {sourceBadge} • ML Predicted
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            AQI &amp; Six-Pollutant Forecasting Studio
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Autoregressive forecasting for 24h, 48h, 72h, 7-day, and 30-day horizons across AQI, PM2.5, PM10, NO₂, SO₂, CO, and O₃ with 10th–90th quantile intervals and Explainable AI drivers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedStationId}
            onChange={(e) => {
              playCyberClick();
              setSelectedStationId(Number(e.target.value));
            }}
            aria-label="Select station for forecast"
            className="px-3 py-2 rounded-xl glass-input text-xs font-medium max-w-[260px]"
          >
            {allStations.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} ({st.city_name})
              </option>
            ))}
          </select>

          <div className="flex flex-wrap bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1 text-xs">
            {[
              { label: '24h', hours: 24 },
              { label: '48h', hours: 48 },
              { label: '72h', hours: 72 },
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
                  horizonHours === btn.hours ? 'btn-cinematic-emerald' : 'text-slate-300 hover:text-white'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              loadForecast();
              toast.info('Regenerating ML forecast...');
            }}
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
          {/* Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Observed Baseline</span>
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
                  Forecast Peak (+{maxPredicted?.horizon_hours}h)
                </span>
                <div className="text-3xl font-black text-rose-500 mt-1 tabular-nums">
                  <AnimatedCounter value={maxPredicted ? maxPredicted.predicted_aqi : 0} />
                </div>
                <span className="text-xs text-slate-400">
                  Lowest: {minPredicted ? `${Math.round(minPredicted.predicted_aqi)} AQI (+${minPredicted.horizon_hours}h)` : '—'}
                </span>
              </div>
              {maxPredicted && <AQIBadge category={maxPredicted.predicted_category} aqi={maxPredicted.predicted_aqi} size="md" />}
            </div>

            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex flex-col justify-between">
              <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Horizon Milestones</span>
              <div className="grid grid-cols-3 gap-1.5 my-1.5 text-center font-mono text-xs">
                <div className="p-1.5 rounded-lg bg-forest-900/50 border border-emerald-500/10">
                  <span className="text-[9px] text-slate-400 block">+24h</span>
                  <strong className="text-white">{next24Pt ? Math.round(next24Pt.predicted_aqi) : '—'}</strong>
                </div>
                <div className="p-1.5 rounded-lg bg-forest-900/50 border border-emerald-500/10">
                  <span className="text-[9px] text-slate-400 block">+48h</span>
                  <strong className="text-white">{next48Pt ? Math.round(next48Pt.predicted_aqi) : '—'}</strong>
                </div>
                <div className="p-1.5 rounded-lg bg-forest-900/50 border border-emerald-500/10">
                  <span className="text-[9px] text-slate-400 block">+72h</span>
                  <strong className="text-white">{next72Pt ? Math.round(next72Pt.predicted_aqi) : '—'}</strong>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border inline-block w-fit ${riskClass}`}>
                {riskLevel} ({deltaFromNow >= 0 ? '+' : ''}{deltaFromNow})
              </span>
            </div>

            <div className="p-5 rounded-2xl glass-card border border-emerald-500/15 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase">Model Version</span>
                <span className="text-[11px] font-mono font-bold text-emerald-500">
                  R² {forecast.model_r2 != null ? forecast.model_r2.toFixed(4) : '—'}
                </span>
              </div>
              <div className="text-sm font-bold text-white mt-1 flex items-center gap-1.5 font-mono truncate">
                <Cpu className="w-4 h-4 text-cyan-500 shrink-0" />
                <span className="truncate">{forecast.model_version}</span>
              </div>
              <span className="text-[11px] text-slate-400 border-t border-emerald-500/10 pt-1.5 font-mono">
                Held-out MAE: {forecast.model_mae != null ? `${forecast.model_mae} AQI` : '—'}
              </span>
            </div>
          </div>

          {/* Primary Trajectory Chart with Quantile Confidence Band */}
          <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <div className="pb-3 border-b border-emerald-500/15">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-emerald-500" />
                Predicted AQI Trajectory &amp; 10th–90th Quantile Confidence Interval ({horizonHours}h)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{forecast.caveats}</p>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fcBand" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2BB2C4" stopOpacity={0.24} />
                      <stop offset="95%" stopColor="#2BB2C4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.14)" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} domain={['dataMin - 15', 'dataMax + 20']} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="upper" name="90th Pct Upper" stroke="#2BB2C4" strokeDasharray="4 4" fill="url(#fcBand)" />
                  <Line type="monotone" dataKey="predicted_aqi" name="Predicted AQI" stroke="#10B981" strokeWidth={2.8} dot={{ r: 2 }} />
                  <Line type="monotone" dataKey="lower" name="10th Pct Lower" stroke="#2BB2C4" strokeDasharray="4 4" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Six Criteria Pollutant Predictions + Explainable AI */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Multi-Pollutant Forecast Panel */}
            <div className="lg:col-span-7 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-cyan-500" />
                    Multi-Pollutant Forecast (PM2.5, PM10, NO₂, SO₂, CO, O₃)
                  </h3>
                  <p className="text-xs text-slate-400">Dedicated ML sub-models evaluated per pollutant.</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(POLLUTANT_META) as PollutantKey[]).map((pk) => (
                    <button
                      key={pk}
                      onClick={() => setSelectedPollutant(pk)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors ${
                        selectedPollutant === pk
                          ? 'btn-cinematic-emerald border-transparent'
                          : 'bg-forest-900/50 border-emerald-500/15 text-slate-300'
                      }`}
                    >
                      {POLLUTANT_META[pk].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 6-Pollutant Snapshot Strip at end of horizon / +24h */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono">
                {(Object.keys(POLLUTANT_META) as PollutantKey[]).map((pk) => {
                  const meta = POLLUTANT_META[pk];
                  const val = (next24Pt || latestForecastPoint)?.[pk];
                  return (
                    <div
                      key={pk}
                      onClick={() => setSelectedPollutant(pk)}
                      className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                        selectedPollutant === pk
                          ? 'bg-emerald-500/12 border-emerald-500/45'
                          : 'bg-forest-900/50 border-emerald-500/15'
                      }`}
                    >
                      <span className="text-[10px] text-slate-400 block">{meta.label}</span>
                      <span className="text-sm font-black text-white tabular-nums">
                        {val !== null && val !== undefined ? val : '—'}
                      </span>
                      <span className="text-[9px] text-slate-400 block">{meta.unit}</span>
                    </div>
                  );
                })}
              </div>

              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                    <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey={selectedPollutant}
                      name={`${POLLUTANT_META[selectedPollutant].label} (${POLLUTANT_META[selectedPollutant].unit})`}
                      stroke={POLLUTANT_META[selectedPollutant].color}
                      strokeWidth={2.5}
                      dot={false}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Explainable AI Drivers Panel */}
            <div className="lg:col-span-5 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
              <div className="pb-3 border-b border-emerald-500/15">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Brain className="w-4 h-4 text-emerald-500" />
                  Explainable AI: Prediction Drivers
                </h3>
                <p className="text-xs text-slate-400">
                  Signed AQI impact measured by perturbing each feature group against training baselines.
                </p>
              </div>

              {forecast.explainability && forecast.explainability.length > 0 ? (
                <>
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={forecast.explainability} layout="vertical" margin={{ left: 10, right: 16 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                        <XAxis type="number" stroke="#64748b" fontSize={10} />
                        <YAxis type="category" dataKey="factor" stroke="#64748b" fontSize={10} width={125} />
                        <Tooltip formatter={(v: any) => [`${Number(v) > 0 ? '+' : ''}${v} AQI`, 'Model Impact']} />
                        <Bar dataKey="impact_aqi" radius={[0, 4, 4, 0]}>
                          {forecast.explainability.map((entry, idx) => (
                            <Cell
                              key={idx}
                              fill={entry.impact_aqi > 0 ? '#F97316' : entry.impact_aqi < 0 ? '#10B981' : '#64748B'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {forecast.explainability.map((drv) => (
                      <div key={drv.factor} className="p-2.5 rounded-xl bg-forest-900/50 border border-emerald-500/15 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white">{drv.factor}</span>
                          <span
                            className={`font-mono font-bold ${
                              drv.impact_aqi > 0 ? 'text-orange-500' : drv.impact_aqi < 0 ? 'text-emerald-500' : 'text-slate-400'
                            }`}
                          >
                            {drv.impact_aqi > 0 ? '+' : ''}{drv.impact_aqi} AQI ({drv.share_percent}%)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">{drv.description}</p>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Explainability drivers unavailable for legacy bundle.
                </p>
              )}
            </div>
          </div>

          {/* Actual vs Predicted Comparison (Backtest & Persisted Audit) */}
          <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-500/15">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  Actual vs. Predicted AQI Comparison — {forecast.station_name}
                </h3>
                <p className="text-xs text-slate-400">
                  {compareTab === 'backtest'
                    ? '1-hour-ahead out-of-sample evaluation across the station’s latest 72 recorded hours.'
                    : 'Comparison of previously stored forecasts against subsequent observed records.'}
                </p>
              </div>
              <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1 text-xs">
                <button
                  onClick={() => setCompareTab('backtest')}
                  className={`px-3 py-1 rounded-lg font-semibold ${compareTab === 'backtest' ? 'btn-cinematic-emerald' : 'text-slate-300'}`}
                >
                  Recent 72h Backtest
                </button>
                <button
                  onClick={() => setCompareTab('audit')}
                  className={`px-3 py-1 rounded-lg font-semibold ${compareTab === 'audit' ? 'btn-cinematic-emerald' : 'text-slate-300'}`}
                >
                  Persisted Audit ({audit?.matched_count ?? 0})
                </button>
              </div>
            </div>

            {compareTab === 'backtest' ? (
              backtest && backtest.matched_count > 0 ? (
                <div className="space-y-3">
                  {backtest.metrics && (
                    <div className="flex flex-wrap gap-4 text-xs font-mono text-slate-300">
                      <span>Evaluated hours: <strong className="text-white">{backtest.matched_count}</strong></span>
                      <span>Station MAE: <strong className="text-emerald-500">{backtest.metrics.mae} AQI</strong></span>
                      <span>RMSE: <strong className="text-white">{backtest.metrics.rmse}</strong></span>
                      <span>R²: <strong className="text-cyan-500">{backtest.metrics.r2}</strong></span>
                    </div>
                  )}
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={backtest.points}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                        <XAxis dataKey="timestamp" fontSize={9} stroke="#64748b" tickFormatter={(v) => String(v).slice(5, 16)} />
                        <YAxis fontSize={10} stroke="#64748b" />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="actual_aqi" name="Actual AQI" stroke="#64748B" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="predicted_aqi" name="Predicted AQI" stroke="#10B981" strokeWidth={2.3} dot={false} />
                        <Line type="monotone" dataKey="confidence_upper" name="90th Pct" stroke="#2BB2C4" strokeDasharray="3 3" dot={false} />
                        <Line type="monotone" dataKey="confidence_lower" name="10th Pct" stroke="#2BB2C4" strokeDasharray="3 3" dot={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Insufficient observations for station backtest.</p>
              )
            ) : audit && audit.matched_count > 0 ? (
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
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={audit.points}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                      <XAxis dataKey="timestamp" fontSize={9} stroke="#64748b" tickFormatter={(v) => String(v).slice(11, 16)} />
                      <YAxis fontSize={10} stroke="#64748b" />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="actual_aqi" name="Actual AQI" stroke="#64748B" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="predicted_aqi" name="Predicted AQI" stroke="#10B981" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                No overlapping actual observations exist yet for previously saved future timestamps at this station. Use the <strong>Recent 72h Backtest</strong> tab above to inspect actual vs. predicted accuracy.
              </p>
            )}
          </div>

          {/* Step-Through Tiles */}
          <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-500" />
              Horizon Breakdown (Next 12 Steps)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {forecast.forecasts.slice(0, 12).map((pt) => (
                <div
                  key={pt.horizon_hours}
                  className="p-3.5 rounded-2xl glass-card border border-emerald-500/15 text-center flex flex-col justify-between"
                >
                  <span className="text-[11px] font-mono font-bold text-cyan-500">+{pt.horizon_hours}h</span>
                  <div className="my-2">
                    <span className="text-2xl font-black text-white tabular-nums">{Math.round(pt.predicted_aqi)}</span>
                    <span className="block text-[10px] font-mono text-slate-400">
                      [{Math.round(pt.confidence_lower ?? pt.predicted_aqi)}–{Math.round(pt.confidence_upper ?? pt.predicted_aqi)}]
                    </span>
                  </div>
                  <AQIBadge category={pt.predicted_category} size="sm" showNumber={false} />
                  <div className="text-[10px] text-slate-400 mt-2 pt-1.5 border-t border-emerald-500/10 font-mono space-y-0.5">
                    <div>PM2.5: {pt.predicted_pm25 ?? '—'} • NO₂: {pt.predicted_no2 ?? '—'}</div>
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
