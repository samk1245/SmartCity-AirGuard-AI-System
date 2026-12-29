import React, { useState, useEffect } from 'react';
import {
  MapPin,
  ArrowRight,
  Clock,
  Sparkles,
  Droplets,
  Thermometer,
  ArrowRightLeft,
  HeartPulse,
  Activity,
  Radio,
  Flame,
  Star,
  Bell,
  TrendingUp,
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
} from 'recharts';
import { RevealOnScroll } from '../components/RevealOnScroll';
import { CurrentSummary, City, HistoricalAnalytics, StateAnalyticsItem, AlertItem } from '../types';
import { api } from '../services/api';
import { AQIBadge } from '../components/AQIBadge';
import { AQIGauge } from '../components/AQIGauge';
import { ThreeDIcon } from '../components/ThreeDIcon';
import { ThreeDCard } from '../components/ThreeDCard';
import { CityRibbon } from '../components/CityRibbon';
import { HealthAdvisoryCard } from '../components/HealthAdvisoryCard';
import { CityComparisonModal } from '../components/CityComparisonModal';
import { SkeletonCard, SkeletonChart } from '../components/SkeletonLoader';
import { LiveAqiTicker } from '../components/LiveAqiTicker';
import { AtmosphericFlowfield3D } from '../components/AtmosphericFlowfield3D';
import { ExposureCalculatorModal } from '../components/ExposureCalculatorModal';
import { FluidWaveBanner } from '../components/FluidWaveBanner';
import { CitySlideShow } from '../components/CitySlideShow';
import { CinematicHeroSection } from '../components/CinematicHeroSection';
import { EnvironmentalMetricGrid } from '../components/EnvironmentalMetricGrid';
import { playCyberClick } from '../utils/audioSystem';
import { useAuth } from '../context/AuthContext';
import { usePreferences } from '../context/PreferencesContext';

interface DashboardPageProps {
  summary: CurrentSummary | null;
  loading: boolean;
  selectedCity: string;
  cities: City[];
  onSelectCity: (city: string) => void;
  onNavigate: (tab: any) => void;
  onSelectStationForForecast: (stationId: number) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  summary,
  loading,
  selectedCity,
  cities,
  onSelectCity,
  onNavigate,
  onSelectStationForForecast,
}) => {
  const [showComparison, setShowComparison] = useState(false);
  const [showExposureModal, setShowExposureModal] = useState(false);
  const [trendPollutant, setTrendPollutant] = useState<'avg_aqi' | 'avg_pm25' | 'avg_pm10' | 'avg_no2'>('avg_aqi');
  const [trendAgg, setTrendAgg] = useState<'daily' | 'weekly'>('daily');
  const [trendData, setTrendData] = useState<HistoricalAnalytics | null>(null);
  const [stateStats, setStateStats] = useState<StateAnalyticsItem[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<AlertItem[]>([]);
  const { favorites, toggleFavorite } = useAuth();
  const { prefs } = usePreferences();

  useEffect(() => {
    let active = true;
    const cityFilter = selectedCity !== 'All' ? selectedCity : undefined;
    api.getHistoricalSummary(undefined, cityFilter, trendAgg)
      .then((res) => { if (active) setTrendData(res); })
      .catch(() => { if (active) setTrendData(null); });
    return () => { active = false; };
  }, [selectedCity, trendAgg]);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getStateAnalytics().catch(() => ({ states: [] })),
      api.getAlerts(undefined, false, undefined, false).catch(() => ({ recent_alerts: [] })),
    ]).then(([stRes, alRes]) => {
      if (!active) return;
      setStateStats(stRes.states || []);
      setRecentAlerts((alRes.recent_alerts || []).slice(0, 4));
    });
    return () => { active = false; };
  }, [selectedCity]);

  const formatFreshness = (isoDate?: string) => {
    if (!isoDate) return 'Recently';
    const ts = new Date(isoDate);
    if (Number.isNaN(ts.getTime())) return 'Recently';
    const diffMins = Math.max(0, Math.round((Date.now() - ts.getTime()) / 60000));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.round(diffMins / 60);
    if (diffHours < 48) return `${diffHours}h ago`;
    return ts.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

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

  const highest = summary.highest_polluted_station;
  const cleanest = summary.cleanest_station;
  const primaryReading = summary.readings[0];
  const currentPm25 = primaryReading?.pm25;
  const currentPm10 = primaryReading?.pm10;
  const currentTemp = primaryReading?.temperature;
  const currentWind = primaryReading?.wind_speed;

  return (
    <div className="space-y-6">
      {/* Real-Time National Cities Ticker */}
      <LiveAqiTicker onSelectCity={onSelectCity} selectedCity={selectedCity} />

      {/* Pinned Favorite Locations Bar */}
      {favorites.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 rounded-2xl glass-card border border-emerald-500/20">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-mint-300 mr-1">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
            Favorites:
          </span>
          <button
            onClick={() => onSelectCity('All')}
            className={`px-3 py-1 rounded-xl text-xs font-medium transition-colors ${
              selectedCity === 'All'
                ? 'bg-emerald-700 text-white preserve-white'
                : 'bg-forest-900/70 text-slate-300 hover:border-emerald-500/40 border border-emerald-500/15'
            }`}
          >
            All Cities
          </button>
          {favorites.map((fav) => (
            <button
              key={fav}
              onClick={() => onSelectCity(fav)}
              className={`px-3 py-1 rounded-xl text-xs font-medium transition-colors ${
                selectedCity === fav
                  ? 'bg-emerald-700 text-white preserve-white'
                  : 'bg-forest-900/70 text-slate-300 hover:border-emerald-500/40 border border-emerald-500/15'
              }`}
            >
              {fav}
            </button>
          ))}
        </div>
      )}

      {/* Hero Section */}
      <CinematicHeroSection
        selectedCity={selectedCity}
        overallAqi={Math.round(summary.overall_aqi)}
        overallCategory={summary.overall_category}
        stationCount={summary.readings.length}
        pm25={currentPm25 ?? undefined}
        pm10={currentPm10 ?? undefined}
        temperature={currentTemp ?? undefined}
        windSpeed={currentWind ?? undefined}
        lastUpdated={formatFreshness(summary.last_updated)}
        isFavorite={favorites.includes(selectedCity)}
        onToggleFavorite={() => toggleFavorite(selectedCity)}
        onExploreDashboard={() => {
          const el = document.getElementById('live-metrics-grid');
          el?.scrollIntoView({ behavior: 'smooth' });
        }}
        onPredictFuture={() => onNavigate('forecast')}
      />

      {/* Live 11-Parameter Environmental Metric Grid */}
      <RevealOnScroll>
        <div id="live-metrics-grid">
          <EnvironmentalMetricGrid
            reading={primaryReading}
            overallAqi={summary.overall_aqi}
            overallCategory={summary.overall_category}
            lastUpdated={new Date(summary.last_updated).toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
              hour12: true,
            })}
            cityName={selectedCity}
          />
        </div>
      </RevealOnScroll>

      {/* Quick City Navigation Ribbon */}
      <CityRibbon
        cities={cities}
        selectedCity={selectedCity}
        onSelectCity={onSelectCity}
      />

      {/* Hero Animated Watery Flow Telemetry Banner */}
      <FluidWaveBanner
        selectedCity={selectedCity}
        stationCount={summary.readings.length}
        overallAqi={Math.round(summary.overall_aqi)}
        onNavigate={onNavigate}
        onOpenExposureModal={() => setShowExposureModal(true)}
      />

      {/* Overview Radar Speedometer + Quick Command Launchpad */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 glass-panel border border-emerald-500/20 rounded-3xl p-6 lg:p-8 relative overflow-hidden">
        {/* Left Side: Overview & Description */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-6 z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-mint-300 text-xs font-bold uppercase tracking-wider font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Atmospheric Monitoring Overview</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {selectedCity === 'All' ? 'India Monitoring Network' : `${selectedCity} Air Quality`}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
              Aggregated across {summary.readings.length} reporting stations using CPCB NAQI sub-index breakpoints.
            </p>
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
            <div className="p-3.5 rounded-2xl bg-forest-950/70 border border-emerald-500/15">
              <span className="text-[10px] text-slate-400 uppercase font-mono font-bold tracking-wider">
                Reporting Nodes
              </span>
              <div className="text-xl font-black text-white mt-0.5 tabular-nums">
                {summary.readings.length} Stations
              </div>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                {primaryReading?.data_source === 'sample_dataset' ? 'Dataset Baseline' : 'Active'}
              </span>
            </div>

            <div className="p-3.5 rounded-2xl bg-forest-950/70 border border-emerald-500/15">
              <span className="text-[10px] text-slate-400 uppercase font-mono font-bold tracking-wider">
                Primary Pollutant
              </span>
              <div className="text-xl font-black text-cyan-700 dark:text-cyan-300 mt-0.5 uppercase font-mono">
                {primaryReading?.primary_pollutant || '—'}
              </div>
              <span className="text-[11px] text-slate-400">Dominant sub-index</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-forest-950/70 border border-emerald-500/15 col-span-2 sm:col-span-1">
              <span className="text-[10px] text-slate-400 uppercase font-mono font-bold tracking-wider">
                CPCB Category
              </span>
              <div className="text-xl font-black text-white mt-0.5 truncate">
                {summary.overall_category}
              </div>
              <span className="text-[11px] text-slate-400">NAQI Classification</span>
            </div>
          </div>

          {/* Action Launchpad Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              onClick={() => {
                playCyberClick();
                onNavigate('map');
              }}
              className="btn-cinematic-emerald px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>3D City Map</span>
            </button>

            <button
              onClick={() => {
                playCyberClick();
                onNavigate('hotspots');
              }}
              className="btn-cinematic-glass px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 hover:text-rose-400"
            >
              <Flame className="w-3.5 h-3.5 text-rose-400" />
              <span>Pollution Hotspots</span>
            </button>

            <button
              onClick={() => {
                playCyberClick();
                onNavigate('comparison');
              }}
              className="btn-cinematic-glass px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 hover:text-mint-300"
            >
              <ArrowRightLeft className="w-3.5 h-3.5 text-mint-400" />
              <span>City Comparison</span>
            </button>

            <button
              onClick={() => {
                playCyberClick();
                onNavigate('assistant');
              }}
              className="btn-cinematic-glass px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 hover:text-emerald-300"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>ECO AI Copilot</span>
            </button>

            <button
              onClick={() => {
                playCyberClick();
                onNavigate('analytics');
              }}
              className="btn-cinematic-glass px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span>Longitudinal Analytics</span>
            </button>

            <button
              onClick={() => {
                playCyberClick();
                setShowExposureModal(true);
              }}
              className="btn-cinematic-glass px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 hover:text-rose-300"
            >
              <HeartPulse className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
              <span>Inhaled Dose</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-400 flex items-center gap-2 font-mono">
            <Clock className="w-3.5 h-3.5 text-mint-400" />
            <span>Synced: {new Date(summary.last_updated).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
          </div>
        </div>

        {/* Right Side: Speedometer Radial Gauge */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center p-4 bg-forest-950/70 rounded-2xl border border-emerald-900/40 backdrop-blur-md z-10">
          <div className="text-xs font-mono font-bold uppercase tracking-wider text-slate-400 mb-2">
            Air Quality Speedometer
          </div>
          <AQIGauge aqi={summary.overall_aqi} category={summary.overall_category} size={280} />
          <div className="text-center mt-3 text-xs text-slate-400 max-w-xs font-sans">
            Statutory Central Pollution Control Board (CPCB) Standard
          </div>
        </div>
      </div>

      {/* Featured Indian City Intelligence Carousel */}
      <CitySlideShow
        selectedCity={selectedCity}
        onSelectCity={onSelectCity}
      />

      {/* Citizen Health & Actionable Advisories */}
      <HealthAdvisoryCard aqi={summary.overall_aqi} category={summary.overall_category} />

      {/* 4 KPI Cards Row with Parallax Tilt */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <ThreeDCard glowColor="emerald" tiltStrength={10} depth={20}>
          <div className="glass-card p-5 rounded-2xl border border-slate-800 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Cleanest Zone
                </span>
                <ThreeDIcon name="leaf" size="sm" />
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-extrabold text-emerald-400 tracking-tight">
                  {cleanest ? Math.round(cleanest.aqi) : '—'}
                </span>
                <span className="text-xs font-mono font-medium text-slate-400">AQI</span>
              </div>
              <div className="text-xs text-slate-300 font-semibold truncate mt-2">
                {cleanest ? cleanest.station_name : '—'}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400">{cleanest?.city || 'India'}</span>
              {cleanest && <AQIBadge category={cleanest.category} size="sm" showNumber={false} />}
            </div>
          </div>
        </ThreeDCard>

        <ThreeDCard glowColor="rose" tiltStrength={10} depth={20}>
          <div className="glass-card p-5 rounded-2xl border border-slate-800 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Highest Pollution Peak
                </span>
                <ThreeDIcon name="alert" size="sm" />
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-extrabold text-rose-400 tracking-tight">
                  {highest ? Math.round(highest.aqi) : '—'}
                </span>
                <span className="text-xs font-mono font-medium text-slate-400">AQI</span>
              </div>
              <div className="text-xs text-slate-300 font-semibold truncate mt-2">
                {highest ? highest.station_name : 'No active alerts'}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400">{highest?.city || 'India'}</span>
              {highest && <AQIBadge category={highest.category} size="sm" showNumber={false} />}
            </div>
          </div>
        </ThreeDCard>

        <ThreeDCard glowColor="emerald" tiltStrength={10} depth={20}>
          <div className="glass-card p-5 rounded-2xl border border-emerald-900/40 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  AI Forecast Readiness
                </span>
                <ThreeDIcon name="ai" size="sm" />
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-3xl font-extrabold text-white tracking-tight">
                  7-Day
                </span>
                <span className="text-xs font-mono font-medium text-slate-400">168h</span>
              </div>
              <div className="text-xs text-slate-300 font-semibold truncate mt-2">
                Quantile Uncertainty Active
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-emerald-900/40 flex items-center justify-between text-xs">
              <span className="text-slate-400">Confidence</span>
              <span className="text-mint-400 font-mono font-bold">10th - 90th Pct</span>
            </div>
          </div>
        </ThreeDCard>

        <ThreeDCard glowColor={summary.active_alerts_count > 0 ? 'amber' : 'emerald'} tiltStrength={10} depth={20}>
          <div className="glass-card p-5 rounded-2xl border border-emerald-900/40 h-full flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">
                  Active Health Advisories
                </span>
                <ThreeDIcon name="lungs" size="sm" />
              </div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className={`text-3xl font-extrabold tracking-tight ${summary.active_alerts_count > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  {summary.active_alerts_count}
                </span>
                <span className="text-xs font-mono font-medium text-slate-400">Active</span>
              </div>
              <div className="text-xs text-slate-300 font-semibold truncate mt-2">
                {summary.active_alerts_count > 0 ? 'Requires Operator Review' : 'All Clear / Safe'}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-emerald-900/40 flex items-center justify-between text-xs">
              <span className="text-slate-400">Status</span>
              <button
                onClick={() => onNavigate('alerts')}
                className="text-mint-400 font-bold hover:underline"
              >
                View Feed &rarr;
              </button>
            </div>
          </div>
        </ThreeDCard>
      </div>

      {/* Interactive Trend Chart + State-wise Mini Comparison */}
      <RevealOnScroll>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-emerald-500/15">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                  Pollution Trend — {selectedCity === 'All' ? 'All India' : selectedCity}
                </h2>
                <p className="text-xs text-slate-400">
                  {trendData?.trend_summary
                    ? `Trend: ${trendData.trend_summary.direction} (${trendData.trend_summary.change_percent > 0 ? '+' : ''}${trendData.trend_summary.change_percent}%) • ${trendData.total_records.toLocaleString()} records`
                    : 'Historical observations from database'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-lg p-0.5 text-[11px]">
                  {(['daily', 'weekly'] as const).map((agg) => (
                    <button
                      key={agg}
                      onClick={() => setTrendAgg(agg)}
                      className={`px-2.5 py-1 rounded-md capitalize font-semibold ${
                        trendAgg === agg ? 'bg-emerald-700 text-white preserve-white' : 'text-slate-300'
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
                </select>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={(trendData?.trend_data || []).slice(-45)}>
                  <defs>
                    <linearGradient id="dashTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F6E4A" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#0F6E4A" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                  <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip />
                  <Area type="monotone" dataKey={trendPollutant} stroke="#0F6E4A" strokeWidth={2.5} fill="url(#dashTrendGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-4 p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-emerald-500/15">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Bell className="w-4 h-4 text-rose-500" />
                Recent Alerts
              </h2>
              <button onClick={() => onNavigate('alerts')} className="text-xs font-semibold text-emerald-600 dark:text-mint-300 hover:underline">
                View all →
              </button>
            </div>
            <div className="space-y-2.5">
              {recentAlerts.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No active alerts at the moment.</p>
              ) : (
                recentAlerts.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl bg-forest-900/50 border border-emerald-500/15 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white truncate">{a.city_name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 border border-rose-500/30">
                        {a.severity}
                      </span>
                    </div>
                    <p className="text-slate-300 line-clamp-2">{a.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </RevealOnScroll>

      {/* State-Wise Quick Bar Comparison */}
      {stateStats.length > 0 && (
        <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-white">Top Polluted States Snapshot</h2>
              <p className="text-xs text-slate-400">Latest average AQI across {stateStats.length} monitored Indian states &amp; UTs.</p>
            </div>
            <button onClick={() => onNavigate('analytics')} className="text-xs font-semibold text-emerald-600 dark:text-mint-300 hover:underline">
              Full analytics →
            </button>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stateStats.slice(0, 8)}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                <XAxis dataKey="state" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip />
                <Bar dataKey="avg_aqi" name="Avg AQI" fill="#0F6E4A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 3D Atmospheric Wind & Particulate Flowfield Digital Twin */}
      {prefs.showFlowfield3D && (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ThreeDIcon name="wind" size="sm" />
            <div>
              <h2 className="text-lg font-black text-white tracking-tight flex items-center gap-2">
                3D Atmospheric Particulate Dispersion Flowfield
                <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full bg-forest-900/80 text-mint-300 border border-emerald-800/60 shadow-sm">
                  WebGL Physics Simulation
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Live particle dispersal vector driven by real-time micro-climate wind covariates.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('scenario')}
            className="text-xs font-bold text-mint-400 hover:text-mint-300 flex items-center gap-1.5 transition-colors hidden sm:flex"
          >
            Launch "What-If" Policy Studio &rarr;
          </button>
        </div>

        <AtmosphericFlowfield3D
          aqi={summary.overall_aqi}
          windSpeed={primaryReading?.wind_speed ?? 6}
          windDirection={190}
          temperature={primaryReading?.temperature ?? 25}
          height="360px"
        />
      </div>
      )}

      {/* Monitoring Stations Grid */}
      <div className="p-6 rounded-3xl glass-panel border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Radio className="w-5 h-5 text-emerald-400" />
              <span>Urban Monitoring Stations ({summary.readings.length})</span>
            </h2>
            <p className="text-xs text-slate-400">
              Station-level pollutant breakdown across {selectedCity === 'All' ? 'major Indian municipal centers' : selectedCity}
            </p>
          </div>
          <button
            onClick={() => onNavigate('live')}
            className="text-xs font-bold text-mint-400 hover:text-mint-300 flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          >
            Detailed Metrics Table <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {summary.readings.slice(0, 9).map((reading) => (
            <div
              key={reading.station_id}
              className="glass-card glass-card-hover p-4 rounded-2xl border border-emerald-900/30 flex flex-col justify-between"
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

                <div className="grid grid-cols-3 gap-2 my-3 text-[11px] bg-forest-950/70 p-2.5 rounded-xl border border-emerald-900/40 font-mono">
                  <div>
                    <div className="text-slate-400">PM2.5</div>
                    <div className="font-bold text-slate-200">
                      {reading.pm25 !== undefined ? `${reading.pm25} µg` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">PM10</div>
                    <div className="font-bold text-slate-200">
                      {reading.pm10 !== undefined ? `${reading.pm10} µg` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">NO2</div>
                    <div className="font-bold text-slate-200">
                      {reading.no2 !== undefined ? `${reading.no2} µg` : '—'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-emerald-900/40 text-xs">
                <div className="flex items-center gap-3 text-slate-400 text-[11px] font-mono">
                  {reading.temperature && (
                    <span className="flex items-center gap-1">
                      <Thermometer className="w-3 h-3 text-mint-400" />
                      {reading.temperature}°C
                    </span>
                  )}
                  {reading.humidity && (
                    <span className="flex items-center gap-1">
                      <Droplets className="w-3 h-3 text-mint-400" />
                      {reading.humidity}%
                    </span>
                  )}
                </div>
                <button
                  onClick={() => onSelectStationForForecast(reading.station_id)}
                  className="text-[11px] font-bold text-mint-400 hover:text-mint-300 flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-mint-400" /> Forecast
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Multi-City Comparison Modal */}
      <CityComparisonModal
        isOpen={showComparison}
        onClose={() => setShowComparison(false)}
        cities={cities}
        currentCity={selectedCity}
      />

      {/* Personal Respiratory Exposure Calculator Modal */}
      <ExposureCalculatorModal
        isOpen={showExposureModal}
        onClose={() => setShowExposureModal(false)}
        currentAqi={summary.overall_aqi}
        currentPm25={currentPm25 ?? 0}
        cityName={selectedCity === 'All' ? 'All Monitored Cities' : selectedCity}
      />
    </div>
  );
};
export default DashboardPage;
