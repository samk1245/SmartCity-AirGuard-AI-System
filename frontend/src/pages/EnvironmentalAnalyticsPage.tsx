import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Download,
  Wind,
  Activity,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Printer,
  HeartPulse,
  AlertCircle,
  RefreshCw,
  Factory,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { HistoricalAnalytics, StateAnalyticsItem, ZoneInsightsResponse } from '../types';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { SkeletonChart } from '../components/SkeletonLoader';
import { useToast } from '../context/ToastContext';
import { playCyberClick } from '../utils/audioSystem';

interface EnvironmentalAnalyticsPageProps {
  selectedCity?: string;
}

export const EnvironmentalAnalyticsPage: React.FC<EnvironmentalAnalyticsPageProps> = ({
  selectedCity = 'All',
}) => {
  const toast = useToast();
  const [aggregation, setAggregation] = useState<'hourly' | 'daily' | 'weekly' | 'monthly'>('daily');
  const [pollutantKey, setPollutantKey] = useState<'avg_aqi' | 'avg_pm25' | 'avg_pm10' | 'avg_no2' | 'avg_so2' | 'avg_co' | 'avg_o3'>('avg_aqi');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [analytics, setAnalytics] = useState<HistoricalAnalytics | null>(null);
  const [seasonal, setSeasonal] = useState<Array<{ season: string; avg_aqi: number | null; avg_pm25: number | null; avg_pm10: number | null; observations: number }>>([]);
  const [states, setStates] = useState<StateAnalyticsItem[]>([]);
  const [zoneInsights, setZoneInsights] = useState<ZoneInsightsResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const cityFilter = selectedCity && selectedCity !== 'All' ? selectedCity : undefined;
      const [sumRes, seaRes, stateRes, zoneRes] = await Promise.all([
        api.getHistoricalSummary(
          undefined,
          cityFilter,
          aggregation,
          startDate ? `${startDate}T00:00:00` : undefined,
          endDate ? `${endDate}T23:59:59` : undefined
        ),
        api.getSeasonalComparison(cityFilter),
        api.getStateAnalytics(),
        api.getZoneInsights(cityFilter).catch(() => null),
      ]);
      setAnalytics(sumRes);
      setSeasonal(seaRes.seasons || []);
      setStates(stateRes.states || []);
      setZoneInsights(zoneRes);
    } catch (err: any) {
      setError(err.message || 'Failed to load environmental analytics.');
    } finally {
      setLoading(false);
    }
  }, [selectedCity, aggregation, startDate, endDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const meanPm25 = analytics?.summary_statistics?.pm25?.mean;
  const cigarettesPerDay = meanPm25 != null ? (meanPm25 / 22).toFixed(1) : null;
  const windAqiCorr = analytics?.correlations?.matrix?.wind_speed?.aqi;
  const compliance = analytics?.compliance_summary;
  const trendSummary = analytics?.trend_summary;

  const chartSeries = (analytics?.trend_data || []).slice(-90);
  const pollutantLabels: Record<typeof pollutantKey, string> = {
    avg_aqi: 'AQI',
    avg_pm25: 'PM2.5 (µg/m³)',
    avg_pm10: 'PM10 (µg/m³)',
    avg_no2: 'NO₂ (µg/m³)',
    avg_so2: 'SO₂ (µg/m³)',
    avg_co: 'CO (mg/m³)',
    avg_o3: 'O₃ (µg/m³)',
  };

  const handleDownloadCsv = () => {
    playCyberClick();
    const url = api.getReportExportUrl(
      selectedCity || 'All',
      aggregation === 'hourly' ? 'hourly' : 'daily',
      'csv',
      {
        startDate: startDate ? `${startDate}T00:00:00` : undefined,
        endDate: endDate ? `${endDate}T23:59:59` : undefined,
      }
    );
    window.open(url, '_blank');
    toast.success('CSV export started', 'Downloading longitudinal analytics report.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
            <FileText className="w-3.5 h-3.5" />
            <span>Longitudinal, Seasonal &amp; Zone Telemetry</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Environmental Analytics — {selectedCity === 'All' ? 'All India' : selectedCity}
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Aggregated trends, seasonal comparisons, Industrial vs. Traffic zone analysis, state rankings, and Pearson wind–AQI correlations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={handleDownloadCsv} className="btn-cinematic-emerald px-4 py-2 rounded-xl text-xs flex items-center gap-2">
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
          <button onClick={() => window.print()} className="btn-cinematic-glass px-4 py-2 rounded-xl text-xs flex items-center gap-2">
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl glass-input text-xs" />
          <span className="text-slate-400">to</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl glass-input text-xs" />
          <button onClick={loadAnalytics} className="p-1.5 rounded-lg btn-cinematic-glass" title="Refresh">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1">
            {(['hourly', 'daily', 'weekly', 'monthly'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setAggregation(r)}
                className={`px-2.5 py-1 rounded-lg capitalize font-semibold ${
                  aggregation === r ? 'btn-cinematic-emerald' : 'text-slate-300'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <select
            value={pollutantKey}
            onChange={(e) => setPollutantKey(e.target.value as any)}
            className="px-3 py-1.5 rounded-xl glass-input text-xs font-semibold"
          >
            {Object.entries(pollutantLabels).map(([k, lbl]) => (
              <option key={k} value={k}>{lbl}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !analytics ? (
        <SkeletonChart />
      ) : (
        <>
          {/* Real KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>CPCB CLEAN DAYS (AQI ≤ 100)</span>
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-3xl font-black text-emerald-500 tabular-nums">
                {compliance ? <AnimatedCounter value={compliance.clean_air_percent} decimals={1} suffix="%" /> : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                {compliance ? `${compliance.clean_air_days} of ${compliance.total_days} days` : 'Insufficient data'}
              </div>
            </div>

            <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>TREND DIRECTION</span>
                {trendSummary?.direction === 'improving' ? (
                  <TrendingDown className="w-4 h-4 text-emerald-500" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-amber-500" />
                )}
              </div>
              <div className="text-2xl font-black text-white capitalize">
                {trendSummary ? `${trendSummary.direction} (${trendSummary.change_percent > 0 ? '+' : ''}${trendSummary.change_percent}%)` : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                {trendSummary ? `Peak: ${trendSummary.peak_period} (${trendSummary.peak_avg_aqi})` : 'Need ≥ 2 periods'}
              </div>
            </div>

            <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>PM2.5 EQUIVALENT</span>
                <HeartPulse className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-3xl font-black text-rose-500 tabular-nums">
                {cigarettesPerDay ?? '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                Cigarettes/day (Mean PM2.5 ÷ 22)
              </div>
            </div>

            <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>WIND vs AQI CORRELATION</span>
                <Wind className="w-4 h-4 text-cyan-500" />
              </div>
              <div className="text-3xl font-black text-cyan-500 font-mono tabular-nums">
                {windAqiCorr != null ? `r = ${windAqiCorr.toFixed(2)}` : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                Pearson coefficient across {analytics.total_records.toLocaleString()} rows
              </div>
            </div>
          </div>

          {/* Trend Chart */}
          <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-5 h-5 text-emerald-500" />
                  {pollutantLabels[pollutantKey]} Trend ({aggregation})
                </h2>
                <p className="text-xs text-slate-400">
                  Source attribution: {Object.entries(analytics.data_sources || {}).map(([k, v]) => `${k} (${v.toLocaleString()})`).join(', ') || 'DB'}
                </p>
              </div>
              {trendSummary && (
                <div className="text-xs font-mono text-slate-300">
                  Cleanest: <strong className="text-emerald-500">{trendSummary.cleanest_period} ({trendSummary.cleanest_avg_aqi})</strong>
                </div>
              )}
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartSeries} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="envTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                  <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip />
                  <Area type="monotone" dataKey={pollutantKey} name={pollutantLabels[pollutantKey]} stroke="#10B981" strokeWidth={2.5} fill="url(#envTrendGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Traffic & Industrial Pollution Insights */}
          {zoneInsights && zoneInsights.zones.length > 0 && (
            <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Factory className="w-5 h-5 text-amber-500" />
                    Traffic, Industrial &amp; Green Zone Pollution Insights
                  </h2>
                  <p className="text-xs text-slate-400">
                    Computed from {zoneInsights.total_stations} monitored stations grouped by site classification.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {zoneInsights.zones.map((z) => (
                  <div key={z.zone_type} className="p-4 rounded-2xl bg-forest-900/50 border border-emerald-500/15 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white text-sm">{z.zone_type}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-forest-950/70 text-slate-300">
                        {z.station_count} stn{z.station_count === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-white tabular-nums">{z.avg_aqi}</span>
                      <span className="text-xs text-emerald-500 font-semibold">{z.category}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] pt-1 border-t border-emerald-500/10">
                      <div>PM2.5: <strong className="text-white">{z.avg_pm25 ?? '—'}</strong></div>
                      <div>PM10: <strong className="text-white">{z.avg_pm10 ?? '—'}</strong></div>
                      <div>NO₂: <strong className="text-white">{z.avg_no2 ?? '—'}</strong></div>
                      <div>SO₂: <strong className="text-white">{z.avg_so2 ?? '—'}</strong></div>
                    </div>
                  </div>
                ))}
              </div>

              {zoneInsights.insights.length > 0 && (
                <ul className="space-y-1.5 text-xs text-slate-300">
                  {zoneInsights.insights.map((ins, i) => (
                    <li key={i}>• {ins}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Seasonal + State-Wise Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
              <h3 className="text-base font-bold text-white">Seasonal Comparison</h3>
              <p className="text-xs text-slate-400">Average AQI, PM2.5, and PM10 grouped by Indian meteorological seasons.</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={seasonal.filter((s) => s.observations > 0)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                    <XAxis dataKey="season" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="avg_aqi" name="Avg AQI" fill="#10B981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="avg_pm25" name="Avg PM2.5" fill="#2BB2C4" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="avg_pm10" name="Avg PM10" fill="#84BFA0" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
              <h3 className="text-base font-bold text-white">State-Wise Pollution Comparison (Top 10)</h3>
              <p className="text-xs text-slate-400">Latest average AQI across monitored Indian states.</p>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={states.slice(0, 10)} layout="vertical" margin={{ left: 20, right: 16 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                    <XAxis type="number" stroke="#64748b" fontSize={11} />
                    <YAxis type="category" dataKey="state" stroke="#64748b" fontSize={10} width={105} />
                    <Tooltip />
                    <Bar dataKey="avg_aqi" name="Avg AQI" fill="#10B981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default EnvironmentalAnalyticsPage;
