import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  LineChart as LineChartIcon,
  Download,
  Calendar,
  Layers,
  Flame,
  AlertTriangle,
  RefreshCw,
  Wind,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { HistoricalAnalytics, City, AnomalyResponse, TrendPoint } from '../types';
import { api } from '../services/api';
import { SkeletonChart } from '../components/SkeletonLoader';
import { useToast } from '../context/ToastContext';

interface HistoricalAnalyticsPageProps {
  cities: City[];
  selectedCity: string;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const HistoricalAnalyticsPage: React.FC<HistoricalAnalyticsPageProps> = ({
  cities,
  selectedCity,
}) => {
  const toast = useToast();
  const [analytics, setAnalytics] = useState<HistoricalAnalytics | null>(null);
  const [dailyCalendarData, setDailyCalendarData] = useState<TrendPoint[]>([]);
  const [anomalies, setAnomalies] = useState<AnomalyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aggregation, setAggregation] = useState<'hourly' | 'daily' | 'weekly' | 'monthly'>('daily');
  const [selectedStationId, setSelectedStationId] = useState<number | undefined>(undefined);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [weatherFactor, setWeatherFactor] = useState<'wind_speed' | 'temperature' | 'humidity'>('wind_speed');
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [selectedCalDay, setSelectedCalDay] = useState<TrendPoint | null>(null);

  const availableStations =
    selectedCity === 'All'
      ? cities.flatMap((c) => c.stations)
      : cities.find((c) => c.name === selectedCity)?.stations || [];

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const cityFilter = selectedCity !== 'All' ? selectedCity : undefined;
      const startIso = startDate ? `${startDate}T00:00:00` : undefined;
      const endIso = endDate ? `${endDate}T23:59:59` : undefined;

      const [data, dailyCal, anomRes] = await Promise.all([
        api.getHistoricalSummary(selectedStationId, cityFilter, aggregation, startIso, endIso),
        aggregation === 'daily'
          ? Promise.resolve(null)
          : api.getHistoricalSummary(selectedStationId, cityFilter, 'daily', startIso, endIso).catch(() => null),
        api.getAnomalies({
          cityName: cityFilter,
          stationId: selectedStationId,
          startDate: startIso,
          endDate: endIso,
          zThreshold: 2.5,
          limit: 25,
        }).catch(() => null),
      ]);
      setAnalytics(data);
      const dailyPoints = dailyCal ? dailyCal.trend_data : data.trend_data;
      setDailyCalendarData(dailyPoints || []);
      setAnomalies(anomRes);
    } catch (e: any) {
      const msg = e.message || 'Failed to load historical analytics.';
      setError(msg);
      toast.error('Analytics error', msg);
    } finally {
      setLoading(false);
    }
  }, [selectedCity, selectedStationId, aggregation, startDate, endDate, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Available months for Historical Pollution Calendar
  const months = useMemo(() => {
    const set = new Set<string>();
    dailyCalendarData.forEach((pt) => {
      if (pt.period && pt.period.length >= 7) set.add(pt.period.slice(0, 7));
    });
    return Array.from(set).sort();
  }, [dailyCalendarData]);

  useEffect(() => {
    if (months.length > 0 && (!selectedMonth || !months.includes(selectedMonth))) {
      setSelectedMonth(months[months.length - 1]);
    }
  }, [months, selectedMonth]);

  const calendarCells = useMemo(() => {
    if (!selectedMonth) return [];
    const [yrStr, moStr] = selectedMonth.split('-');
    const year = Number(yrStr);
    const monthIdx = Number(moStr) - 1;
    const firstDay = new Date(year, monthIdx, 1);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    // Monday-first padding (0=Mon..6=Sun)
    const leadingBlanks = (firstDay.getDay() + 6) % 7;

    const byDate = new Map<string, TrendPoint>();
    dailyCalendarData.forEach((pt) => byDate.set(pt.period, pt));

    const cells: Array<{ key: string; dayNum: number | null; point?: TrendPoint }> = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ key: `blank-${i}`, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      cells.push({ key: iso, dayNum: d, point: byDate.get(iso) });
    }
    return cells;
  }, [selectedMonth, dailyCalendarData]);

  const getCalendarColor = (aqi?: number) => {
    if (aqi === undefined) return 'bg-forest-900/30 border-emerald-500/10 text-slate-400';
    if (aqi <= 50) return 'bg-emerald-500/18 border-emerald-500/40 text-emerald-500';
    if (aqi <= 100) return 'bg-lime-500/18 border-lime-500/40 text-lime-500';
    if (aqi <= 200) return 'bg-amber-500/18 border-amber-500/40 text-amber-500';
    if (aqi <= 300) return 'bg-orange-500/18 border-orange-500/40 text-orange-500';
    return 'bg-rose-500/18 border-rose-500/40 text-rose-500';
  };

  const exportUrl = api.getReportExportUrl(
    selectedCity || 'All',
    aggregation === 'hourly' ? 'hourly' : 'daily',
    'csv',
    {
      startDate: startDate ? `${startDate}T00:00:00` : undefined,
      endDate: endDate ? `${endDate}T23:59:59` : undefined,
    }
  );

  const monthIdxPos = months.indexOf(selectedMonth);

  return (
    <div className="space-y-6">
      {/* Header & Date-Range Controls */}
      <div className="flex flex-col gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider mb-2">
              <LineChartIcon className="w-3.5 h-3.5" />
              <span>Historical Analytics, Calendar &amp; Anomaly Detection</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Historical Pollution Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Date-range trends, calendar view, statistical Z-score &amp; Isolation Forest spike detection, and weather-pollutant correlations.
            </p>
          </div>

          <a
            href={exportUrl}
            onClick={() => toast.success('CSV export started', 'Downloading historical observations.')}
            className="self-start sm:self-auto px-4 py-2 rounded-xl btn-cinematic-emerald text-xs flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-emerald-500/15 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedStationId || ''}
              onChange={(e) => setSelectedStationId(e.target.value ? Number(e.target.value) : undefined)}
              aria-label="Filter by monitoring station"
              className="px-3 py-1.5 rounded-xl glass-input text-xs font-medium"
            >
              <option value="">All Stations ({selectedCity})</option>
              {availableStations.map((st) => (
                <option key={st.id} value={st.id}>{st.name}</option>
              ))}
            </select>

            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="px-2.5 py-1.5 rounded-xl glass-input text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="px-2.5 py-1.5 rounded-xl glass-input text-xs"
            />
            {(startDate || endDate) && (
              <button
                onClick={() => { setStartDate(''); setEndDate(''); }}
                className="px-2.5 py-1.5 rounded-xl btn-cinematic-glass text-[11px]"
              >
                Reset Dates
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1 text-xs">
              {(['hourly', 'daily', 'weekly', 'monthly'] as const).map((freq) => (
                <button
                  key={freq}
                  onClick={() => setAggregation(freq)}
                  className={`px-3 py-1 rounded-lg capitalize font-semibold ${
                    aggregation === freq ? 'btn-cinematic-emerald' : 'text-slate-300'
                  }`}
                >
                  {freq}
                </button>
              ))}
            </div>
            <button onClick={loadData} className="p-2 rounded-xl btn-cinematic-glass" title="Reload">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading || !analytics ? (
        !error ? <SkeletonChart /> : null
      ) : (
        <>
          {/* Multi-Pollutant Trajectory */}
          <div className="glass-panel border border-emerald-500/20 rounded-3xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
              <div>
                <h2 className="text-base font-bold text-white">
                  Multi-Pollutant Trend ({aggregation.toUpperCase()})
                </h2>
                <p className="text-xs text-slate-400">
                  CPCB AQI, PM2.5, and PM10 • {analytics.total_records.toLocaleString()} observations
                </p>
              </div>
              {analytics.trend_summary && (
                <span className="text-xs font-mono px-3 py-1 rounded-full accent-cyan-pill capitalize">
                  {analytics.trend_summary.direction} ({analytics.trend_summary.change_percent > 0 ? '+' : ''}{analytics.trend_summary.change_percent}%)
                </span>
              )}
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics.trend_data.slice(-120)}>
                  <defs>
                    <linearGradient id="aqiGradHist" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                  <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="avg_aqi" name="Avg AQI" stroke="#10B981" strokeWidth={2.5} fill="url(#aqiGradHist)" />
                  <Area type="monotone" dataKey="avg_pm25" name="Avg PM2.5 (µg/m³)" stroke="#2BB2C4" strokeWidth={1.8} fill="none" />
                  <Area type="monotone" dataKey="avg_pm10" name="Avg PM10 (µg/m³)" stroke="#F59E0B" strokeWidth={1.5} fill="none" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Historical Pollution Calendar */}
          <div className="glass-panel border border-emerald-500/20 rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-500/15">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-emerald-500" />
                  Historical Pollution Calendar
                </h2>
                <p className="text-xs text-slate-400">
                  Click any recorded day to inspect daily average, min, max AQI, and particulate concentrations.
                </p>
              </div>

              {months.length > 0 && (
                <div className="flex items-center gap-2 text-xs font-mono">
                  <button
                    onClick={() => monthIdxPos > 0 && setSelectedMonth(months[monthIdxPos - 1])}
                    disabled={monthIdxPos <= 0}
                    className="p-1.5 rounded-lg btn-cinematic-glass disabled:opacity-40"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3 py-1.5 rounded-xl glass-input text-xs font-bold"
                  >
                    {months.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => monthIdxPos < months.length - 1 && setSelectedMonth(months[monthIdxPos + 1])}
                    disabled={monthIdxPos >= months.length - 1}
                    className="p-1.5 rounded-lg btn-cinematic-glass disabled:opacity-40"
                    aria-label="Next month"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            {calendarCells.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No daily calendar data for the selected range.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-8 space-y-2">
                  <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-mono uppercase text-slate-400">
                    {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {calendarCells.map((c) => (
                      <button
                        key={c.key}
                        disabled={!c.dayNum || !c.point}
                        onClick={() => c.point && setSelectedCalDay(c.point)}
                        className={`h-16 rounded-xl border p-1.5 flex flex-col justify-between text-left transition-transform ${
                          !c.dayNum
                            ? 'opacity-0 pointer-events-none'
                            : `${getCalendarColor(c.point?.avg_aqi)} ${c.point ? 'hover:scale-[1.03] cursor-pointer' : 'opacity-40'}`
                        } ${selectedCalDay?.period === c.point?.period ? 'ring-2 ring-emerald-500' : ''}`}
                      >
                        <span className="text-[10px] font-mono font-bold">{c.dayNum}</span>
                        {c.point && (
                          <span className="text-sm font-black tabular-nums self-end">
                            {Math.round(c.point.avg_aqi)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-4 p-4 rounded-2xl bg-forest-900/50 border border-emerald-500/15 space-y-3 text-xs">
                  <h4 className="font-bold text-white uppercase font-mono text-[11px]">
                    Selected Day Summary
                  </h4>
                  {selectedCalDay ? (
                    <div className="space-y-2 font-mono">
                      <div className="text-base font-black text-white">{selectedCalDay.period}</div>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="p-2 rounded-lg bg-forest-950/70">
                          <span className="text-[10px] text-slate-400 block">Avg AQI</span>
                          <strong className="text-lg text-emerald-500">{selectedCalDay.avg_aqi}</strong>
                        </div>
                        <div className="p-2 rounded-lg bg-forest-950/70">
                          <span className="text-[10px] text-slate-400 block">Min / Max</span>
                          <strong className="text-white">{selectedCalDay.min_aqi}–{selectedCalDay.max_aqi}</strong>
                        </div>
                        <div className="p-2 rounded-lg bg-forest-950/70">
                          <span className="text-[10px] text-slate-400 block">PM2.5</span>
                          <strong className="text-white">{selectedCalDay.avg_pm25 ?? '—'} µg/m³</strong>
                        </div>
                        <div className="p-2 rounded-lg bg-forest-950/70">
                          <span className="text-[10px] text-slate-400 block">PM10</span>
                          <strong className="text-white">{selectedCalDay.avg_pm10 ?? '—'} µg/m³</strong>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Samples recorded: {selectedCalDay.sample_count}
                      </div>
                    </div>
                  ) : (
                    <p className="text-slate-400">
                      Click any highlighted calendar cell to inspect day-level metrics.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Anomaly & Unusual Spike Detection */}
          {anomalies && (
            <div className="glass-panel border border-emerald-500/20 rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-500/15">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-500" />
                    Abnormal Pollution &amp; Spike Anomaly Detection
                  </h2>
                  <p className="text-xs text-slate-400">
                    Causal 72h rolling Z-score (z ≥ {anomalies.z_threshold}) + multivariate Isolation Forest over {anomalies.total_analyzed.toLocaleString()} observations.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-rose-500/12 border border-rose-500/30 text-rose-500 font-bold">
                    {anomalies.anomaly_count} Anomalies ({anomalies.anomaly_rate_percent}%)
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-500/30 text-amber-500 font-bold">
                    {anomalies.spike_count} Spikes
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={anomalies.timeline}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                      <XAxis dataKey="date" stroke="#64748b" fontSize={9} />
                      <YAxis stroke="#64748b" fontSize={10} />
                      <Tooltip />
                      <Bar dataKey="anomalies" name="Anomalous Hours" fill="#EF4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="lg:col-span-7 overflow-x-auto max-h-60">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-emerald-500/15 text-slate-400 font-mono text-[10px] uppercase">
                        <th className="py-2 pr-2">Timestamp</th>
                        <th className="py-2 pr-2">Station</th>
                        <th className="py-2 pr-2 text-right">AQI (Base)</th>
                        <th className="py-2 pr-2 text-right">Z / Δ</th>
                        <th className="py-2 pr-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-emerald-500/10">
                      {anomalies.anomalies.slice(0, 12).map((a, idx) => (
                        <tr key={`${a.station_id}-${a.timestamp}-${idx}`}>
                          <td className="py-2 pr-2 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                            {new Date(a.timestamp).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit' })}
                          </td>
                          <td className="py-2 pr-2">
                            <span className="font-semibold text-white">{a.station_name}</span>
                            <span className="block text-[10px] text-slate-400">{a.city_name}</span>
                          </td>
                          <td className="py-2 pr-2 text-right font-mono font-bold text-rose-500">
                            {a.aqi} <span className="text-slate-400 font-normal">({a.baseline_aqi})</span>
                          </td>
                          <td className="py-2 pr-2 text-right font-mono text-amber-500">
                            {a.z_score}σ / {a.hourly_delta >= 0 ? '+' : ''}{a.hourly_delta}
                          </td>
                          <td className="py-2 pr-2 text-[11px] text-slate-300 max-w-[240px]">{a.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Weather Scatter + Statistical Distribution + Correlation Heatmap */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Weather Correlation Scatter */}
            {analytics.weather_scatter && analytics.weather_scatter.length > 0 && (
              <div className="lg:col-span-6 glass-panel border border-emerald-500/20 rounded-3xl p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Wind className="w-4 h-4 text-cyan-500" />
                    Weather vs. AQI Correlation
                  </h3>
                  <select
                    value={weatherFactor}
                    onChange={(e) => setWeatherFactor(e.target.value as any)}
                    className="px-2.5 py-1 rounded-lg glass-input text-xs"
                  >
                    <option value="wind_speed">Wind Speed (km/h)</option>
                    <option value="temperature">Temperature (°C)</option>
                    <option value="humidity">Humidity (%)</option>
                  </select>
                </div>
                <p className="text-xs text-slate-400">
                  Pearson r = <strong className="text-cyan-500">{analytics.correlations?.matrix?.[weatherFactor]?.aqi?.toFixed(2) ?? '—'}</strong>
                </p>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 8, right: 12, bottom: 8, left: -10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                      <XAxis type="number" dataKey={weatherFactor} name={weatherFactor} stroke="#64748b" fontSize={10} />
                      <YAxis type="number" dataKey="aqi" name="AQI" stroke="#64748b" fontSize={10} />
                      <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                      <Scatter name="Observations" data={analytics.weather_scatter} fill="#2BB2C4" fillOpacity={0.7} />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* Correlation Matrix */}
            <div className="lg:col-span-6 glass-panel border border-emerald-500/20 rounded-3xl p-6 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Flame className="w-4 h-4 text-emerald-500" />
                Pollutant &amp; Weather Correlation Matrix
              </h3>
              {analytics.correlations ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] text-center border-collapse">
                    <thead>
                      <tr>
                        <th className="p-1.5 text-left text-slate-400"></th>
                        {analytics.correlations.pollutants.slice(0, 7).map((p) => (
                          <th key={p} className="p-1.5 text-slate-300 uppercase font-semibold">{p}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.correlations.pollutants.slice(0, 7).map((rowP) => (
                        <tr key={rowP}>
                          <td className="p-1.5 text-left font-semibold text-slate-300 uppercase">{rowP}</td>
                          {analytics.correlations?.pollutants.slice(0, 7).map((colP) => {
                            const val = analytics.correlations?.matrix[rowP]?.[colP] ?? 0;
                            const isPositive = val > 0;
                            const intensity = Math.abs(val);
                            const bg = val === 1
                              ? 'rgba(16, 185, 129, 0.25)'
                              : isPositive
                                ? `rgba(16, 185, 129, ${intensity * 0.42})`
                                : `rgba(244, 63, 94, ${intensity * 0.38})`;
                            return (
                              <td
                                key={colP}
                                className="p-1.5 font-mono text-[10px] rounded border border-emerald-500/15"
                                style={{ backgroundColor: bg }}
                              >
                                {val.toFixed(2)}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-400">Insufficient points for correlation matrix.</p>
              )}
            </div>
          </div>

          {/* Summary Statistics Table */}
          <div className="glass-panel border border-emerald-500/20 rounded-3xl p-6 overflow-x-auto">
            <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-500" />
              Descriptive Statistical Distribution
            </h3>
            <table className="w-full text-xs text-left">
              <thead className="bg-forest-900/60 text-slate-300 border-b border-emerald-500/15 font-mono">
                <tr>
                  <th className="py-2.5 px-3">Variable</th>
                  <th className="py-2.5 px-3">Mean</th>
                  <th className="py-2.5 px-3">Median</th>
                  <th className="py-2.5 px-3">Min</th>
                  <th className="py-2.5 px-3">Max</th>
                  <th className="py-2.5 px-3">Std Dev</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-500/10">
                {Object.entries(analytics.summary_statistics).map(([param, stats]) => (
                  <tr key={param}>
                    <td className="py-2.5 px-3 font-semibold text-white uppercase">{param}</td>
                    <td className="py-2.5 px-3 text-emerald-500 font-mono">{stats.mean}</td>
                    <td className="py-2.5 px-3 text-slate-300 font-mono">{stats.median}</td>
                    <td className="py-2.5 px-3 text-cyan-500 font-mono">{stats.min}</td>
                    <td className="py-2.5 px-3 text-rose-500 font-mono">{stats.max}</td>
                    <td className="py-2.5 px-3 text-slate-400 font-mono">±{stats.std}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
