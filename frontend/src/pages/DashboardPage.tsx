import React, { useState, useEffect, useMemo } from 'react';
import {
  MapPin,
  ArrowRight,
  Clock,
  Sparkles,
  Droplets,
  Thermometer,
  ArrowRightLeft,
  HeartPulse,
  Radio,
  Star,
  Bell,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Calendar,
  RefreshCw,
  Check,
  CheckCircle2,
  Brain,
  Database,
  Globe,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  CurrentSummary,
  City,
  HistoricalAnalytics,
  StateAnalyticsItem,
  AlertItem,
  ForecastData,
  ScoreboardItem,
  LiveAtmosphericData,
  AnomalyResponse,
} from '../types';
import { api } from '../services/api';
import { AQIBadge } from '../components/AQIBadge';
import { AQIGauge } from '../components/AQIGauge';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { CityRibbon } from '../components/CityRibbon';
import { HealthAdvisoryCard } from '../components/HealthAdvisoryCard';
import { CityComparisonModal } from '../components/CityComparisonModal';
import { SkeletonCard, SkeletonChart } from '../components/SkeletonLoader';
import { LiveAqiTicker } from '../components/LiveAqiTicker';
import { AtmosphericFlowfield3D } from '../components/AtmosphericFlowfield3D';
import { ExposureCalculatorModal } from '../components/ExposureCalculatorModal';
import { CitySlideShow } from '../components/CitySlideShow';
import { EnvironmentalMetricGrid } from '../components/EnvironmentalMetricGrid';
import { playCyberClick } from '../utils/audioSystem';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';

interface DashboardPageProps {
  summary: CurrentSummary | null;
  loading: boolean;
  selectedCity: string;
  cities: City[];
  onSelectCity: (city: string) => void;
  onNavigate: (tab: any) => void;
  onSelectStationForForecast: (stationId: number) => void;
}

const CPCB_CATEGORY_COLORS: Record<string, string> = {
  Good: '#10B981',
  Satisfactory: '#84CC16',
  Moderate: '#F59E0B',
  Poor: '#F97316',
  'Very Poor': '#EF4444',
  Severe: '#991B1B',
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  summary,
  loading,
  selectedCity,
  cities,
  onSelectCity,
  onNavigate,
  onSelectStationForForecast,
}) => {
  const { favorites, toggleFavorite } = useAuth();
  const { prefs, updatePrefs } = usePreferences();
  const toast = useToast();

  const [selectedStationId, setSelectedStationId] = useState<number | undefined>(undefined);
  const [showComparison, setShowComparison] = useState(false);
  const [showExposureModal, setShowExposureModal] = useState(false);

  // Date & time range filters
  const [datePreset, setDatePreset] = useState<'7d' | '14d' | '30d' | 'all' | 'custom'>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');

  // Trend controls
  const [trendPollutant, setTrendPollutant] = useState<'avg_aqi' | 'avg_pm25' | 'avg_pm10' | 'avg_no2' | 'avg_so2' | 'avg_co' | 'avg_o3'>('avg_aqi');
  const [trendAgg, setTrendAgg] = useState<'hourly' | 'daily' | 'weekly'>('daily');

  // Data state
  const [trendData, setTrendData] = useState<HistoricalAnalytics | null>(null);
  const [stateStats, setStateStats] = useState<StateAnalyticsItem[]>([]);
  const [cityScoreboard, setCityScoreboard] = useState<ScoreboardItem[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<AlertItem[]>([]);
  const [forecastPreview, setForecastPreview] = useState<ForecastData | null>(null);
  const [anomalySummary, setAnomalySummary] = useState<AnomalyResponse | null>(null);
  const [liveApiReading, setLiveApiReading] = useState<LiveAtmosphericData | null>(null);
  const [syncingLiveApi, setSyncingLiveApi] = useState<boolean>(false);

  // Expandable cards state
  const [expandedPmCard, setExpandedPmCard] = useState<'pm25' | 'pm10' | null>(null);
  const [showAllStations, setShowAllStations] = useState<boolean>(false);
  const [showMetricGrid, setShowMetricGrid] = useState<boolean>(true);
  const [showAllDrivers, setShowAllDrivers] = useState<boolean>(false);

  // Reset station selection when city changes
  useEffect(() => {
    setSelectedStationId(undefined);
    setLiveApiReading(null);
  }, [selectedCity]);

  const availableStations = useMemo(
    () => (selectedCity === 'All' ? summary?.readings || [] : (summary?.readings || []).filter((r) => r.city_name.toLowerCase() === selectedCity.toLowerCase())),
    [summary, selectedCity]
  );

  const activeReading = useMemo(() => {
    if (!summary?.readings?.length) return undefined;
    if (selectedStationId) {
      return summary.readings.find((r) => r.station_id === selectedStationId) || summary.readings[0];
    }
    return summary.readings[0];
  }, [summary, selectedStationId]);

  const dateFilterParams = useMemo(() => {
    if (datePreset === 'custom') {
      return {
        start: customStartDate ? `${customStartDate}T00:00:00` : undefined,
        end: customEndDate ? `${customEndDate}T23:59:59` : undefined,
      };
    }
    if (datePreset === 'all' || !summary?.last_updated) {
      return { start: undefined, end: undefined };
    }
    const anchor = new Date(summary.last_updated);
    if (Number.isNaN(anchor.getTime())) return { start: undefined, end: undefined };
    const days = datePreset === '7d' ? 7 : datePreset === '14d' ? 14 : 30;
    const startDt = new Date(anchor.getTime() - days * 86400 * 1000);
    return {
      start: startDt.toISOString().slice(0, 19),
      end: anchor.toISOString().slice(0, 19),
    };
  }, [datePreset, customStartDate, customEndDate, summary?.last_updated]);

  // Fetch trend data
  useEffect(() => {
    let active = true;
    const cityFilter = selectedCity !== 'All' ? selectedCity : undefined;
    api.getHistoricalSummary(selectedStationId, cityFilter, trendAgg, dateFilterParams.start, dateFilterParams.end)
      .then((res) => { if (active) setTrendData(res); })
      .catch(() => { if (active) setTrendData(null); });
    return () => { active = false; };
  }, [selectedCity, selectedStationId, trendAgg, dateFilterParams]);

  // Fetch auxiliary dashboard panels
  useEffect(() => {
    let active = true;
    const cityFilter = selectedCity !== 'All' ? selectedCity : undefined;
    Promise.all([
      api.getStateAnalytics().catch(() => ({ states: [] })),
      api.getScoreboard(8, 'worst').catch(() => ({ scoreboard: [] })),
      api.getAlerts(undefined, false, undefined, false).catch(() => ({ recent_alerts: [] })),
      api.getAnomalies({ cityName: cityFilter, stationId: selectedStationId, limit: 10 }).catch(() => null),
    ]).then(([stRes, sbRes, alRes, anomRes]) => {
      if (!active) return;
      setStateStats(stRes.states || []);
      setCityScoreboard(sbRes.scoreboard || []);
      setRecentAlerts((alRes.recent_alerts || []).slice(0, 4));
      setAnomalySummary(anomRes);
    });
    return () => { active = false; };
  }, [selectedCity, selectedStationId]);

  // Fetch ML Forecast Preview for the active station
  useEffect(() => {
    const targetStationId = activeReading?.station_id;
    if (!targetStationId) return;
    let active = true;
    api.getForecast(targetStationId, 72)
      .then((res) => { if (active) setForecastPreview(res); })
      .catch(() => { if (active) setForecastPreview(null); });
    return () => { active = false; };
  }, [activeReading?.station_id]);

  const handleFetchLiveOpenMeteo = async () => {
    const targetCity = selectedCity !== 'All' ? selectedCity : (activeReading?.city_name || 'Delhi');
    try {
      setSyncingLiveApi(true);
      const data = await api.getLiveCityAtmospheric(targetCity);
      setLiveApiReading(data);
      toast.success(`Live Open-Meteo synced for ${targetCity}`, `Modeled AQI: ${data.air_quality.aqi} (${data.air_quality.category})`);
    } catch (err: any) {
      toast.error('Live API sync failed', err.message || 'Unable to query Open-Meteo.');
    } finally {
      setSyncingLiveApi(false);
    }
  };

  const handleQuickAlertAction = async (alertId: number, action: 'read' | 'ack') => {
    try {
      if (action === 'ack') {
        await api.acknowledgeAlert(alertId);
        toast.success('Alert acknowledged');
      } else {
        await api.markAlertRead(alertId);
        toast.info('Alert marked as read');
      }
      setRecentAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch (err: any) {
      toast.error('Action failed', err.message);
    }
  };

  // Compute PM2.5 / PM10 / Category distribution from reporting stations
  const categoryDistribution = useMemo(() => {
    const counts: Record<string, number> = {
      Good: 0,
      Satisfactory: 0,
      Moderate: 0,
      Poor: 0,
      'Very Poor': 0,
      Severe: 0,
    };
    (summary?.readings || []).forEach((r) => {
      if (counts[r.aqi_category] !== undefined) counts[r.aqi_category] += 1;
    });
    return Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([name, value]) => ({ name, value, color: CPCB_CATEGORY_COLORS[name] || '#64748B' }));
  }, [summary?.readings]);

  const meanPm25 = useMemo(() => {
    if (selectedStationId && activeReading?.pm25 != null) return activeReading.pm25;
    const vals = (summary?.readings || []).map((r) => r.pm25).filter((v): v is number => v !== undefined && v !== null);
    return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : null;
  }, [summary?.readings, selectedStationId, activeReading]);

  const meanPm10 = useMemo(() => {
    if (selectedStationId && activeReading?.pm10 != null) return activeReading.pm10;
    const vals = (summary?.readings || []).map((r) => r.pm10).filter((v): v is number => v !== undefined && v !== null);
    return vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)) : null;
  }, [summary?.readings, selectedStationId, activeReading]);

  if (loading || !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
        <SkeletonChart />
      </div>
    );
  }

  const displayAqi = selectedStationId && activeReading ? activeReading.aqi : summary.overall_aqi;
  const displayCategory = selectedStationId && activeReading ? activeReading.aqi_category : summary.overall_category;
  const highest = summary.highest_polluted_station;
  const cleanest = summary.cleanest_station;
  const sourceType = activeReading?.data_source || 'sample_dataset';
  const sourceLabel = sourceType.includes('upload')
    ? 'Uploaded Dataset'
    : sourceType.includes('open_meteo')
      ? 'Live API'
      : 'Sample Dataset Baseline';

  const next24Fc = forecastPreview?.forecasts.find((f) => f.horizon_hours >= 24) || forecastPreview?.forecasts[0];
  const next48Fc = forecastPreview?.forecasts.find((f) => f.horizon_hours >= 48);
  const next72Fc = forecastPreview?.forecasts.find((f) => f.horizon_hours >= 72);

  return (
    <div className="space-y-6">
      {/* Live Station Feed Ticker */}
      <LiveAqiTicker onSelectCity={onSelectCity} selectedCity={selectedCity} />

      {/* Top Location, Date/Time Filter & Auto-Refresh Control Bar */}
      <div className="p-4 rounded-2xl glass-panel border border-emerald-500/20 flex flex-col xl:flex-row xl:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-emerald-500" />
            <select
              value={selectedStationId || ''}
              onChange={(e) => setSelectedStationId(e.target.value ? Number(e.target.value) : undefined)}
              aria-label="Filter dashboard by station"
              className="px-3 py-1.5 rounded-xl glass-input text-xs font-semibold max-w-[230px]"
            >
              <option value="">All Stations in {selectedCity === 'All' ? 'India' : selectedCity} ({availableStations.length})</option>
              {availableStations.map((st) => (
                <option key={st.station_id} value={st.station_id}>
                  {st.station_name} ({Math.round(st.aqi)} AQI)
                </option>
              ))}
            </select>
          </div>

          {selectedCity !== 'All' && (
            <button
              onClick={() => toggleFavorite(selectedCity)}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                favorites.includes(selectedCity)
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-500'
                  : 'btn-cinematic-glass'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${favorites.includes(selectedCity) ? 'fill-amber-500' : ''}`} />
              <span>{favorites.includes(selectedCity) ? 'Pinned' : 'Pin City'}</span>
            </button>
          )}

          <button
            onClick={handleFetchLiveOpenMeteo}
            disabled={syncingLiveApi}
            className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Query live Open-Meteo reanalysis API for current city"
          >
            <Globe className={`w-3.5 h-3.5 text-cyan-500 ${syncingLiveApi ? 'animate-spin' : ''}`} />
            <span>{syncingLiveApi ? 'Fetching Open-Meteo...' : 'Fetch Live API (Open-Meteo)'}</span>
          </button>

          <button
            onClick={() => setShowComparison(true)}
            className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs inline-flex items-center gap-1.5"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-emerald-500" />
            <span>Quick Compare</span>
          </button>
        </div>

        {/* Date/Time Range & Auto-Refresh Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-xl p-0.5 text-[11px]">
            {(['7d', '14d', '30d', 'all', 'custom'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setDatePreset(p)}
                className={`px-2.5 py-1 rounded-lg uppercase font-semibold ${
                  datePreset === p ? 'btn-cinematic-emerald' : 'text-slate-300'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="px-2 py-1 rounded-lg glass-input text-[11px]"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="px-2 py-1 rounded-lg glass-input text-[11px]"
              />
            </div>
          )}

          <div className="flex items-center gap-1.5 ml-1 pl-2 border-l border-emerald-500/15">
            <RefreshCw className="w-3 h-3 text-emerald-500" />
            <select
              value={String(prefs.autoRefreshMinutes)}
              onChange={(e) => {
                const mins = Number(e.target.value);
                updatePrefs({ autoRefreshMinutes: mins });
                toast.info(mins > 0 ? `Auto-refresh: every ${mins}m` : 'Auto-refresh paused');
              }}
              aria-label="Auto refresh interval"
              className="px-2 py-1 rounded-lg glass-input text-[11px] font-mono"
            >
              <option value="0">Manual</option>
              <option value="1">1m</option>
              <option value="5">5m</option>
              <option value="15">15m</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live Open-Meteo API Card (shown on demand when user queries real-time external API) */}
      {liveApiReading && (
        <div className="p-5 rounded-2xl glass-card border border-cyan-500/40 flex flex-col md:flex-row md:items-center justify-between gap-4 animate-card-expand">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full accent-cyan-pill text-[10px] font-mono font-bold uppercase">
                Live External API • Open-Meteo Reanalysis (Modeled)
              </span>
              <span className="text-[11px] font-mono text-slate-400">
                Updated: {liveApiReading.air_quality.last_updated}
              </span>
            </div>
            <h3 className="text-base font-bold text-white">
              {liveApiReading.location.city} ({liveApiReading.location.latitude}°N, {liveApiReading.location.longitude}°E)
            </h3>
            <p className="text-xs text-slate-300 font-mono">
              PM2.5: {liveApiReading.air_quality.pm25 ?? '—'} µg/m³ • PM10: {liveApiReading.air_quality.pm10 ?? '—'} µg/m³ • NO₂: {liveApiReading.air_quality.no2 ?? '—'} • Temp: {liveApiReading.weather.temperature ?? '—'}°C • Wind: {liveApiReading.weather.wind_speed ?? '—'} km/h
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <span className="text-[10px] font-mono text-slate-400 block">LIVE API AQI</span>
              <span className="text-3xl font-black text-cyan-500 tabular-nums">{liveApiReading.air_quality.aqi}</span>
            </div>
            <AQIBadge category={liveApiReading.air_quality.category} size="md" showNumber={false} />
          </div>
        </div>
      )}

      {/* Pinned Favorites Strip */}
      {favorites.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl glass-card border border-emerald-500/15">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 mr-1">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            Favorites:
          </span>
          <button
            onClick={() => onSelectCity('All')}
            className={`px-3 py-1 rounded-xl text-xs font-medium ${selectedCity === 'All' ? 'btn-cinematic-emerald' : 'btn-cinematic-glass'}`}
          >
            All Cities
          </button>
          {favorites.map((fav) => (
            <button
              key={fav}
              onClick={() => onSelectCity(fav)}
              className={`px-3 py-1 rounded-xl text-xs font-medium ${selectedCity === fav ? 'btn-cinematic-emerald' : 'btn-cinematic-glass'}`}
            >
              {fav}
            </button>
          ))}
        </div>
      )}

      {/* Primary KPI Row: Live AQI Overview + Dedicated PM2.5 + Dedicated PM10 + Environmental Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Live AQI Overview Card */}
        <div className="glass-card glass-card-hover p-5 rounded-2xl border border-emerald-500/20 flex flex-col justify-between space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                Composite AQI Overview
              </span>
              <h2 className="text-sm font-bold text-white truncate mt-0.5">
                {selectedStationId && activeReading ? activeReading.station_name : (selectedCity === 'All' ? 'India Monitoring Network' : selectedCity)}
              </h2>
            </div>
            <span className="px-2 py-0.5 rounded-full accent-cyan-pill text-[9px] font-mono font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
              <Database className="w-2.5 h-2.5" />
              {sourceLabel}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-4xl font-black text-white tabular-nums">
              <AnimatedCounter value={displayAqi} decimals={1} />
            </div>
            <AQIBadge category={displayCategory} size="md" showNumber={false} />
          </div>

          <div className="pt-2 border-t border-emerald-500/15 flex items-center justify-between text-[11px] text-slate-400 font-mono">
            <span>{summary.readings.length} reporting stns</span>
            <span>Peak: {highest ? `${highest.city} (${Math.round(highest.aqi)})` : '—'}</span>
          </div>
        </div>

        {/* 2. Dedicated PM2.5 Monitoring Card (Expandable) */}
        <div className="glass-card glass-card-hover p-5 rounded-2xl border border-emerald-500/20 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                PM2.5 Fine Particulates
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-3xl font-black text-white tabular-nums">
                  {meanPm25 != null ? <AnimatedCounter value={meanPm25} decimals={1} /> : '—'}
                </span>
                <span className="text-xs font-mono text-slate-400">µg/m³</span>
              </div>
            </div>
            <button
              onClick={() => setExpandedPmCard((p) => (p === 'pm25' ? null : 'pm25'))}
              className="p-1.5 rounded-lg btn-cinematic-glass text-slate-300"
              title="Expand PM2.5 breakdown"
            >
              {expandedPmCard === 'pm25' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
              <span>CPCB 24h Limit: 60 µg/m³</span>
              <span className={meanPm25 != null && meanPm25 > 60 ? 'text-rose-500 font-bold' : 'text-emerald-500 font-bold'}>
                {meanPm25 != null ? `${Math.round((meanPm25 / 60) * 100)}%` : '—'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-forest-900/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${meanPm25 != null && meanPm25 > 60 ? 'bg-rose-500' : 'bg-emerald-500'}`}
                style={{ width: `${meanPm25 != null ? Math.min(100, (meanPm25 / 60) * 100) : 0}%` }}
              />
            </div>
          </div>

          {expandedPmCard === 'pm25' ? (
            <div className="pt-2 border-t border-emerald-500/15 space-y-1 text-[11px] font-mono max-h-24 overflow-y-auto">
              {availableStations.slice(0, 5).map((s) => (
                <div key={s.station_id} className="flex justify-between text-slate-300">
                  <span className="truncate max-w-[150px]">{s.station_name}</span>
                  <strong className="text-white">{s.pm25 ?? '—'}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400 font-mono">
              WHO 24h Guideline: 15 µg/m³
            </div>
          )}
        </div>

        {/* 3. Dedicated PM10 Monitoring Card (Expandable) */}
        <div className="glass-card glass-card-hover p-5 rounded-2xl border border-emerald-500/20 flex flex-col justify-between space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                PM10 Coarse Particulates
              </span>
              <div className="flex items-baseline gap-1.5 mt-1">
                <span className="text-3xl font-black text-white tabular-nums">
                  {meanPm10 != null ? <AnimatedCounter value={meanPm10} decimals={1} /> : '—'}
                </span>
                <span className="text-xs font-mono text-slate-400">µg/m³</span>
              </div>
            </div>
            <button
              onClick={() => setExpandedPmCard((p) => (p === 'pm10' ? null : 'pm10'))}
              className="p-1.5 rounded-lg btn-cinematic-glass text-slate-300"
              title="Expand PM10 breakdown"
            >
              {expandedPmCard === 'pm10' ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mb-1">
              <span>CPCB 24h Limit: 100 µg/m³</span>
              <span className={meanPm10 != null && meanPm10 > 100 ? 'text-rose-500 font-bold' : 'text-emerald-500 font-bold'}>
                {meanPm10 != null ? `${Math.round((meanPm10 / 100) * 100)}%` : '—'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-forest-900/70 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${meanPm10 != null && meanPm10 > 100 ? 'bg-amber-500' : 'bg-cyan-500'}`}
                style={{ width: `${meanPm10 != null ? Math.min(100, (meanPm10 / 100) * 100) : 0}%` }}
              />
            </div>
          </div>

          {expandedPmCard === 'pm10' ? (
            <div className="pt-2 border-t border-emerald-500/15 space-y-1 text-[11px] font-mono max-h-24 overflow-y-auto">
              {availableStations.slice(0, 5).map((s) => (
                <div key={s.station_id} className="flex justify-between text-slate-300">
                  <span className="truncate max-w-[150px]">{s.station_name}</span>
                  <strong className="text-white">{s.pm10 ?? '—'}</strong>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400 font-mono">
              WHO 24h Guideline: 45 µg/m³
            </div>
          )}
        </div>

        {/* 4. Environmental & Anomaly Statistics Card */}
        <div className="glass-card glass-card-hover p-5 rounded-2xl border border-emerald-500/20 flex flex-col justify-between space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
              Environmental Statistics
            </span>
            <span className="text-[10px] font-mono text-emerald-500 font-bold">
              {trendData?.compliance_summary ? `${trendData.compliance_summary.clean_air_percent}% Clean Days` : 'Active'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs font-mono">
            <div className="p-2 rounded-xl bg-forest-900/50 border border-emerald-500/10">
              <span className="text-[10px] text-slate-400 block">Cleanest Zone</span>
              <strong className="text-emerald-500 truncate block">{cleanest ? `${cleanest.city} (${Math.round(cleanest.aqi)})` : '—'}</strong>
            </div>
            <div className="p-2 rounded-xl bg-forest-900/50 border border-emerald-500/10">
              <span className="text-[10px] text-slate-400 block">Spikes Flagged</span>
              <strong className="text-rose-500">{anomalySummary ? anomalySummary.spike_count : '—'}</strong>
            </div>
            <div className="p-2 rounded-xl bg-forest-900/50 border border-emerald-500/10">
              <span className="text-[10px] text-slate-400 block">Wind / Temp</span>
              <strong className="text-white">{activeReading?.wind_speed ?? '—'} km/h • {activeReading?.temperature ?? '—'}°C</strong>
            </div>
            <div className="p-2 rounded-xl bg-forest-900/50 border border-emerald-500/10">
              <span className="text-[10px] text-slate-400 block">Active Alerts</span>
              <strong className={summary.active_alerts_count > 0 ? 'text-amber-500' : 'text-emerald-500'}>
                {summary.active_alerts_count}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Gauge Overview + ML Prediction Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 glass-panel border border-emerald-500/20 rounded-3xl p-6 flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                CPCB NAQI Speedometer
              </span>
              <h3 className="text-base font-bold text-white">
                {selectedStationId && activeReading ? activeReading.station_name : (selectedCity === 'All' ? 'India Average' : selectedCity)}
              </h3>
            </div>
            <button
              onClick={() => setShowExposureModal(true)}
              className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs flex items-center gap-1.5"
            >
              <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
              <span>Dose Calc</span>
            </button>
          </div>

          <div className="my-2">
            <AQIGauge aqi={displayAqi} category={displayCategory} size={250} />
          </div>

          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-emerald-500/15 text-[11px] font-mono text-slate-400">
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-emerald-500" />
              {new Date(summary.last_updated).toLocaleString('en-IN')}
            </span>
            <button
              onClick={() => onNavigate('map')}
              className="text-emerald-500 hover:underline font-bold inline-flex items-center gap-1"
            >
              Open Map <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* ML Prediction Overview Card (Expandable Drivers) */}
        <div className="lg:col-span-7 glass-panel border border-emerald-500/20 rounded-3xl p-6 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
            <div>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-500">
                ML Prediction Overview • {forecastPreview?.model_version || 'Loading...'}
              </span>
              <h3 className="text-base font-bold text-white flex items-center gap-2 mt-0.5">
                <Sparkles className="w-4 h-4 text-emerald-500" />
                72-Hour Forecast &amp; Explainable Drivers ({forecastPreview?.station_name || activeReading?.station_name || '—'})
              </h3>
            </div>
            {activeReading && (
              <button
                onClick={() => onSelectStationForForecast(activeReading.station_id)}
                className="btn-cinematic-emerald px-3.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5"
              >
                <span>Forecast Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {forecastPreview ? (
            <>
              <div className="grid grid-cols-3 gap-3 text-center">
                {[
                  { label: '+24 Hours', pt: next24Fc },
                  { label: '+48 Hours', pt: next48Fc },
                  { label: '+72 Hours', pt: next72Fc },
                ].map((h) => (
                  <div key={h.label} className="p-3.5 rounded-2xl bg-forest-900/50 border border-emerald-500/15">
                    <span className="text-[10px] font-mono uppercase text-slate-400 block">{h.label}</span>
                    <div className="text-2xl font-black text-white mt-1 tabular-nums">
                      {h.pt ? Math.round(h.pt.predicted_aqi) : '—'}
                    </div>
                    {h.pt && (
                      <>
                        <span className="text-[10px] font-mono text-cyan-500 block">
                          [{Math.round(h.pt.confidence_lower ?? h.pt.predicted_aqi)}–{Math.round(h.pt.confidence_upper ?? h.pt.predicted_aqi)}]
                        </span>
                        <span className="text-[10px] text-slate-300 font-semibold block mt-0.5">
                          {h.pt.predicted_category}
                        </span>
                      </>
                    )}
                  </div>
                ))}
              </div>

              {/* Explainable AI Drivers Preview */}
              {forecastPreview.explainability && forecastPreview.explainability.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white flex items-center gap-1.5">
                      <Brain className="w-3.5 h-3.5 text-emerald-500" />
                      Top Explainable AI Drivers
                    </span>
                    <button
                      onClick={() => setShowAllDrivers((p) => !p)}
                      className="text-[11px] text-emerald-500 hover:underline font-semibold"
                    >
                      {showAllDrivers ? 'Show less' : 'Expand all drivers'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {forecastPreview.explainability.slice(0, showAllDrivers ? 6 : 2).map((drv) => (
                      <div key={drv.factor} className="p-2.5 rounded-xl bg-forest-900/40 border border-emerald-500/15 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200 truncate pr-2">{drv.factor}</span>
                        <span className={`font-mono font-bold shrink-0 ${drv.impact_aqi > 0 ? 'text-orange-500' : 'text-emerald-500'}`}>
                          {drv.impact_aqi > 0 ? '+' : ''}{drv.impact_aqi} ({drv.share_percent}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              Generating ML prediction summary for station...
            </div>
          )}
        </div>
      </div>

      {/* Air Quality Trend Graph + Recent Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-500/15">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" />
                Air Quality Trend — {selectedCity === 'All' ? 'All India' : selectedCity}
              </h2>
              <p className="text-xs text-slate-400">
                {trendData?.trend_summary
                  ? `Direction: ${trendData.trend_summary.direction} (${trendData.trend_summary.change_percent > 0 ? '+' : ''}${trendData.trend_summary.change_percent}%) • ${trendData.total_records.toLocaleString()} rows`
                  : 'Filtered historical trend'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-lg p-0.5 text-[11px]">
                {(['hourly', 'daily', 'weekly'] as const).map((agg) => (
                  <button
                    key={agg}
                    onClick={() => setTrendAgg(agg)}
                    className={`px-2.5 py-1 rounded-md capitalize font-semibold ${
                      trendAgg === agg ? 'btn-cinematic-emerald' : 'text-slate-300'
                    }`}
                  >
                    {agg}
                  </button>
                ))}
              </div>
              <select
                value={trendPollutant}
                onChange={(e) => setTrendPollutant(e.target.value as any)}
                className="px-2.5 py-1 rounded-lg glass-input text-[11px] font-semibold"
              >
                <option value="avg_aqi">AQI</option>
                <option value="avg_pm25">PM2.5</option>
                <option value="avg_pm10">PM10</option>
                <option value="avg_no2">NO₂</option>
                <option value="avg_so2">SO₂</option>
                <option value="avg_co">CO</option>
                <option value="avg_o3">O₃</option>
              </select>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={(trendData?.trend_data || []).slice(-60)}>
                <defs>
                  <linearGradient id="dashTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip />
                <Area type="monotone" dataKey={trendPollutant} stroke="#10B981" strokeWidth={2.5} fill="url(#dashTrendGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Pollution Alerts with Quick Actions */}
        <div className="lg:col-span-4 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-emerald-500/15">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Bell className="w-4 h-4 text-rose-500" />
              Recent Pollution Alerts
            </h2>
            <button onClick={() => onNavigate('alerts')} className="text-xs font-semibold text-emerald-500 hover:underline">
              Manage →
            </button>
          </div>
          <div className="space-y-2.5">
            {recentAlerts.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
                <p className="text-xs text-slate-400">No unacknowledged alerts right now.</p>
              </div>
            ) : (
              recentAlerts.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-forest-900/50 border border-emerald-500/15 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white truncate">{a.city_name} — {a.station_name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/30 shrink-0">
                      {a.severity}
                    </span>
                  </div>
                  <p className="text-slate-300 line-clamp-2 text-[11px]">{a.message}</p>
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      onClick={() => handleQuickAlertAction(a.id, 'read')}
                      className="px-2 py-0.5 rounded-lg btn-cinematic-glass text-[10px] inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Read
                    </button>
                    <button
                      onClick={() => handleQuickAlertAction(a.id, 'ack')}
                      className="px-2 py-0.5 rounded-lg btn-cinematic-emerald text-[10px] inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Ack
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Pollution Distribution Chart + City Comparison Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">AQI Category Distribution</h2>
              <p className="text-xs text-slate-400">Share of active reporting stations across CPCB brackets.</p>
            </div>
          </div>
          <div className="h-56 w-full flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={categoryDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {categoryDistribution.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(val: any, name: any) => [`${val} stations`, String(name)]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-2 justify-center text-[11px] font-mono">
            {categoryDistribution.map((c) => (
              <span key={c.name} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-forest-900/40 border border-emerald-500/15">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                {c.name}: <strong>{c.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">City Comparison Snapshot</h2>
              <p className="text-xs text-slate-400">Composite AQI across top monitored municipal centers.</p>
            </div>
            <button onClick={() => onNavigate('comparison')} className="text-xs font-semibold text-emerald-500 hover:underline">
              Full City Comparison →
            </button>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={
                  cityScoreboard.length > 0
                    ? cityScoreboard.map((c) => ({ label: c.city, aqi: Math.round(c.average_aqi) }))
                    : stateStats.slice(0, 8).map((s) => ({ label: s.state, aqi: Math.round(s.avg_aqi) }))
                }
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip />
                <Bar dataKey="aqi" name="Composite AQI" fill="#10B981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Expandable 11-Parameter Environmental Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400 font-mono">
            Detailed Pollutant &amp; Weather Panel
          </h2>
          <button
            onClick={() => setShowMetricGrid((p) => !p)}
            className="px-3 py-1 rounded-xl btn-cinematic-glass text-xs inline-flex items-center gap-1"
          >
            {showMetricGrid ? <><ChevronUp className="w-3.5 h-3.5" /> Collapse</> : <><ChevronDown className="w-3.5 h-3.5" /> Expand</>}
          </button>
        </div>
        {showMetricGrid && (
          <EnvironmentalMetricGrid
            reading={activeReading}
            overallAqi={displayAqi}
            overallCategory={displayCategory}
            lastUpdated={new Date(summary.last_updated).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            })}
            cityName={selectedCity}
          />
        )}
      </div>

      {/* Quick City Ribbon + City Spotlight */}
      <CityRibbon cities={cities} selectedCity={selectedCity} onSelectCity={onSelectCity} />
      <CitySlideShow selectedCity={selectedCity} onSelectCity={onSelectCity} />

      {/* Citizen Health Advisories */}
      <HealthAdvisoryCard aqi={displayAqi} category={displayCategory} />

      {/* Optional 3D Atmospheric Wind Flowfield */}
      {prefs.showFlowfield3D && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <span>Atmospheric Particulate Dispersion Flowfield</span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full accent-cyan-pill">
                  WebGL Simulation
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Visualizes particle advection driven by current wind speed ({activeReading?.wind_speed ?? 6} km/h).
              </p>
            </div>
            <button onClick={() => onNavigate('scenario')} className="text-xs font-semibold text-emerald-500 hover:underline hidden sm:inline">
              Policy Scenario Studio →
            </button>
          </div>
          <AtmosphericFlowfield3D
            aqi={displayAqi}
            windSpeed={activeReading?.wind_speed ?? 6}
            windDirection={190}
            temperature={activeReading?.temperature ?? 25}
            height="320px"
          />
        </div>
      )}

      {/* Expandable Monitoring Stations Grid */}
      <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-emerald-500" />
              <span>Monitoring Stations ({summary.readings.length})</span>
            </h2>
            <p className="text-xs text-slate-400">
              Station-level pollutant breakdown across {selectedCity === 'All' ? 'India' : selectedCity}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {summary.readings.length > 9 && (
              <button
                onClick={() => setShowAllStations((p) => !p)}
                className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs"
              >
                {showAllStations ? 'Show Top 9' : `Expand All (${summary.readings.length})`}
              </button>
            )}
            <button
              onClick={() => onNavigate('live')}
              className="text-xs font-bold text-emerald-500 hover:underline flex items-center gap-1"
            >
              Metrics Table <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {summary.readings.slice(0, showAllStations ? summary.readings.length : 9).map((reading) => (
            <div
              key={reading.station_id}
              className="glass-card glass-card-hover p-4 rounded-2xl border border-emerald-500/15 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-white truncate max-w-[190px]">
                      {reading.station_name}
                    </h3>
                    <p className="text-[11px] text-slate-400 font-medium">{reading.city_name}</p>
                  </div>
                  <AQIBadge category={reading.aqi_category} aqi={reading.aqi} size="sm" />
                </div>

                <div className="grid grid-cols-3 gap-2 my-3 text-[11px] bg-forest-950/70 p-2.5 rounded-xl border border-emerald-500/15 font-mono">
                  <div>
                    <div className="text-slate-400">PM2.5</div>
                    <div className="font-bold text-white">{reading.pm25 !== undefined ? `${reading.pm25} µg` : '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">PM10</div>
                    <div className="font-bold text-white">{reading.pm10 !== undefined ? `${reading.pm10} µg` : '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">NO₂</div>
                    <div className="font-bold text-white">{reading.no2 !== undefined ? `${reading.no2} µg` : '—'}</div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-emerald-500/15 text-xs">
                <div className="flex items-center gap-3 text-slate-400 text-[11px] font-mono">
                  {reading.temperature != null && (
                    <span className="flex items-center gap-1">
                      <Thermometer className="w-3 h-3 text-emerald-500" />
                      {reading.temperature}°C
                    </span>
                  )}
                  {reading.humidity != null && (
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-cyan-500" />
                      {reading.humidity}%
                    </span>
                  )}
                </div>
                <button
                  onClick={() => {
                    playCyberClick();
                    onSelectStationForForecast(reading.station_id);
                  }}
                  className="text-[11px] font-bold text-emerald-500 hover:underline flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> Forecast
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modals */}
      <CityComparisonModal
        isOpen={showComparison}
        onClose={() => setShowComparison(false)}
        cities={cities}
        currentCity={selectedCity}
      />

      <ExposureCalculatorModal
        isOpen={showExposureModal}
        onClose={() => setShowExposureModal(false)}
        currentAqi={displayAqi}
        currentPm25={meanPm25 ?? 0}
        cityName={selectedCity === 'All' ? 'All Monitored Cities' : selectedCity}
      />
    </div>
  );
};
export default DashboardPage;
