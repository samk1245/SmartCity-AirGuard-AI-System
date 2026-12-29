import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowRightLeft,
  X,
  Trophy,
  BarChart2,
  AlertCircle,
  RefreshCw,
  Calendar,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  LineChart,
  Line,
} from 'recharts';
import { City, CityComparisonItem, CityComparisonHistoryResponse } from '../types';
import { api } from '../services/api';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { playCyberClick } from '../utils/audioSystem';

interface CityComparisonPageProps {
  cities: City[];
  onSelectCityForDashboard?: (city: string) => void;
}

const CITY_PALETTE = ['#0F6E4A', '#2BB2C4', '#D97706', '#DC2626', '#6366F1'];

const getAqiColor = (val: number) => {
  if (val <= 50) return '#10B981';
  if (val <= 100) return '#65A30D';
  if (val <= 200) return '#D97706';
  if (val <= 300) return '#EA580C';
  if (val <= 400) return '#DC2626';
  return '#7F1D1D';
};

export const CityComparisonPage: React.FC<CityComparisonPageProps> = ({
  cities,
  onSelectCityForDashboard,
}) => {
  const [selectedCities, setSelectedCities] = useState<string[]>(['Delhi', 'Bengaluru', 'Mumbai']);
  const [comparisons, setComparisons] = useState<CityComparisonItem[]>([]);
  const [historyData, setHistoryData] = useState<CityComparisonHistoryResponse | null>(null);
  const [aggregation, setAggregation] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [cityToAdd, setCityToAdd] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeChartTab, setActiveChartTab] = useState<'bar' | 'trend' | 'radar'>('bar');

  const fetchComparison = useCallback(async () => {
    if (selectedCities.length === 0) return;
    try {
      setLoading(true);
      setError(null);
      const [currentRes, histRes] = await Promise.all([
        api.compareCities(selectedCities),
        api.compareCitiesHistory(
          selectedCities,
          aggregation,
          startDate ? `${startDate}T00:00:00` : undefined,
          endDate ? `${endDate}T23:59:59` : undefined
        ),
      ]);
      setComparisons(currentRes.comparison || []);
      setHistoryData(histRes);
    } catch (err: any) {
      setError(err.message || 'Failed to load city comparison data.');
      setComparisons([]);
      setHistoryData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedCities, aggregation, startDate, endDate]);

  useEffect(() => {
    fetchComparison();
  }, [fetchComparison]);

  const handleToggleCity = (cityName: string) => {
    playCyberClick();
    if (selectedCities.includes(cityName)) {
      if (selectedCities.length > 2) {
        setSelectedCities(selectedCities.filter((c) => c !== cityName));
      }
    } else if (selectedCities.length < 5) {
      setSelectedCities([...selectedCities, cityName]);
    }
  };

  const handleAddCity = () => {
    if (!cityToAdd || selectedCities.includes(cityToAdd) || selectedCities.length >= 5) return;
    playCyberClick();
    setSelectedCities((prev) => [...prev, cityToAdd]);
    setCityToAdd('');
  };

  const availableComparisons = comparisons.filter((c) => c.available && c.average_aqi != null);
  const sortedByAqi = [...availableComparisons].sort((a, b) => (a.average_aqi ?? 0) - (b.average_aqi ?? 0));
  const cleanest = sortedByAqi[0];
  const mostPolluted = sortedByAqi[sortedByAqi.length - 1];

  const barChartData = availableComparisons.map((c) => ({
    city: c.city,
    AQI: c.average_aqi ?? 0,
    'PM2.5': c.avg_pm25 ?? 0,
    PM10: c.avg_pm10 ?? 0,
    'NO2': c.avg_no2 ?? 0,
  }));

  const radarChartData = [
    { subject: 'AQI (÷5)', fn: (c: CityComparisonItem) => Math.min(100, ((c.average_aqi ?? 0) / 500) * 100) },
    { subject: 'PM2.5', fn: (c: CityComparisonItem) => Math.min(100, ((c.avg_pm25 ?? 0) / 250) * 100) },
    { subject: 'PM10', fn: (c: CityComparisonItem) => Math.min(100, ((c.avg_pm10 ?? 0) / 400) * 100) },
    { subject: 'NO₂', fn: (c: CityComparisonItem) => Math.min(100, ((c.avg_no2 ?? 0) / 100) * 100) },
    { subject: 'SO₂', fn: (c: CityComparisonItem) => Math.min(100, ((c.avg_so2 ?? 0) / 80) * 100) },
    { subject: 'O₃', fn: (c: CityComparisonItem) => Math.min(100, ((c.avg_o3 ?? 0) / 120) * 100) },
  ].map(({ subject, fn }) => {
    const row: Record<string, string | number> = { subject };
    availableComparisons.forEach((c) => {
      row[c.city] = Math.round(fn(c));
    });
    return row;
  });

  const quickCities = cities.slice(0, 12).map((c) => c.name);
  const addableCities = cities.filter((c) => !selectedCities.includes(c.name));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Multi-City Benchmark</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            City Air Quality Comparison
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Compare live database readings, pollutant-wise differences (PM2.5, PM10, NO₂, SO₂, CO, O₃), and historical AQI trends across 2 to 5 Indian cities.
          </p>
        </div>

        <button
          onClick={fetchComparison}
          disabled={loading}
          className="self-start sm:self-auto px-4 py-2 rounded-xl btn-cinematic-glass text-xs flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* City Selector & Date Range Controls */}
      <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono font-bold text-slate-400 uppercase">Selected ({selectedCities.length}/5):</span>
            {selectedCities.map((city, idx) => (
              <span
                key={city}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold border border-emerald-500/30 bg-forest-900/70 text-white"
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CITY_PALETTE[idx % CITY_PALETTE.length] }} />
                {city}
                {selectedCities.length > 2 && (
                  <button onClick={() => handleToggleCity(city)} className="text-slate-400 hover:text-rose-500">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={cityToAdd}
              onChange={(e) => setCityToAdd(e.target.value)}
              className="px-3 py-1.5 rounded-xl glass-input text-xs"
            >
              <option value="">Add any monitored city...</option>
              {addableCities.map((c) => (
                <option key={c.id} value={c.name}>{c.name}, {c.state}</option>
              ))}
            </select>
            <button
              onClick={handleAddCity}
              disabled={!cityToAdd || selectedCities.length >= 5}
              className="px-3 py-1.5 rounded-xl btn-cinematic-emerald text-xs disabled:opacity-40"
            >
              Add
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {quickCities.map((cityName) => {
            const active = selectedCities.includes(cityName);
            return (
              <button
                key={cityName}
                onClick={() => handleToggleCity(cityName)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                  active
                    ? 'bg-emerald-700 text-white preserve-white border-emerald-700'
                    : 'bg-forest-900/40 border-emerald-500/15 text-slate-300 hover:border-emerald-500/40'
                }`}
              >
                {cityName}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-emerald-500/10 text-xs">
          <span className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px]">
            <Calendar className="w-3.5 h-3.5" /> Historical Window:
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1 rounded-lg glass-input text-xs"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1 rounded-lg glass-input text-xs"
          />
          <div className="flex bg-forest-900/60 border border-emerald-500/15 rounded-lg p-0.5 ml-auto">
            {(['daily', 'weekly', 'monthly'] as const).map((agg) => (
              <button
                key={agg}
                onClick={() => setAggregation(agg)}
                className={`px-2.5 py-1 rounded-md capitalize text-[11px] font-semibold ${
                  aggregation === agg ? 'bg-emerald-700 text-white preserve-white' : 'text-slate-300'
                }`}
              >
                {agg}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {loading
          ? selectedCities.map((c) => (
              <div key={c} className="h-64 rounded-2xl glass-card animate-pulse border border-emerald-500/15" />
            ))
          : comparisons.map((c, idx) => {
              const color = CITY_PALETTE[idx % CITY_PALETTE.length];
              if (!c.available) {
                return (
                  <div key={c.city} className="p-5 rounded-2xl glass-card border border-amber-500/30 text-xs space-y-2">
                    <h3 className="text-lg font-bold text-white">{c.city}</h3>
                    <p className="text-amber-600 dark:text-amber-400">{c.error || 'No continuous station data available.'}</p>
                  </div>
                );
              }
              const aqiVal = c.average_aqi ?? 0;
              return (
                <div
                  key={c.city}
                  className="p-5 rounded-2xl glass-card glass-card-hover border border-emerald-500/15 flex flex-col justify-between space-y-4 overflow-hidden"
                >
                  <div className="absolute top-0 left-0 right-0 h-1" style={{ backgroundColor: color }} />
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono text-slate-400 uppercase">
                        {c.station_count} station{(c.station_count || 0) === 1 ? '' : 's'}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{
                          backgroundColor: `${getAqiColor(aqiVal)}18`,
                          color: getAqiColor(aqiVal),
                          border: `1px solid ${getAqiColor(aqiVal)}44`,
                        }}
                      >
                        {c.category}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-white mt-1">{c.city}</h3>
                  </div>

                  <div className="p-3 rounded-xl bg-forest-900/60 border border-emerald-500/15 flex items-baseline justify-between">
                    <div>
                      <span className="text-[10px] font-mono text-slate-400 block">AVG AQI</span>
                      <span className="text-3xl font-black tabular-nums" style={{ color: getAqiColor(aqiVal) }}>
                        <AnimatedCounter value={aqiVal} decimals={1} />
                      </span>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-300">
                      <div>{c.avg_temperature != null ? `${c.avg_temperature}°C` : '—'}</div>
                      <div className="text-slate-400">{c.avg_humidity != null ? `${c.avg_humidity}% RH` : '—'}</div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs font-mono">
                    <div className="flex justify-between border-b border-emerald-500/10 pb-1">
                      <span className="text-slate-400">PM2.5</span>
                      <span className="font-semibold text-white">{c.avg_pm25 ?? '—'} µg/m³</span>
                    </div>
                    <div className="flex justify-between border-b border-emerald-500/10 pb-1">
                      <span className="text-slate-400">PM10</span>
                      <span className="font-semibold text-white">{c.avg_pm10 ?? '—'} µg/m³</span>
                    </div>
                    <div className="flex justify-between border-b border-emerald-500/10 pb-1">
                      <span className="text-slate-400">NO₂ / SO₂</span>
                      <span className="font-semibold text-white">{c.avg_no2 ?? '—'} / {c.avg_so2 ?? '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">CO / O₃</span>
                      <span className="font-semibold text-white">{c.avg_co ?? '—'} / {c.avg_o3 ?? '—'}</span>
                    </div>
                  </div>

                  {onSelectCityForDashboard && (
                    <button
                      onClick={() => onSelectCityForDashboard(c.city)}
                      className="w-full py-2 rounded-xl btn-cinematic-glass text-xs"
                    >
                      Open Dashboard
                    </button>
                  )}
                </div>
              );
            })}
      </div>

      {/* Delta Summary */}
      {cleanest && mostPolluted && cleanest.city !== mostPolluted.city && (
        <div className="p-4 rounded-2xl glass-panel border border-emerald-500/20 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
              <Trophy className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-white">
              <strong className="text-emerald-600 dark:text-emerald-400">{cleanest.city}</strong> (AQI {cleanest.average_aqi}) is{' '}
              <strong>
                {Math.round((((mostPolluted.average_aqi ?? 0) - (cleanest.average_aqi ?? 0)) / Math.max(1, mostPolluted.average_aqi ?? 1)) * 100)}%
              </strong>{' '}
              lower than <strong className="text-rose-500">{mostPolluted.city}</strong> (AQI {mostPolluted.average_aqi}).
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Δ {Math.round((mostPolluted.average_aqi ?? 0) - (cleanest.average_aqi ?? 0))} AQI points
          </span>
        </div>
      )}

      {/* Charts */}
      <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-500/15">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-emerald-500" />
            Comparative Visualizations
          </h2>
          <div className="flex gap-1.5 bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1 text-xs">
            {[
              { id: 'bar', label: 'Pollutant Bars' },
              { id: 'trend', label: 'Historical AQI' },
              { id: 'radar', label: 'Multi-Pollutant Radar' },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveChartTab(t.id as any)}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  activeChartTab === t.id ? 'bg-emerald-700 text-white preserve-white' : 'text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-80 w-full">
          {activeChartTab === 'bar' && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                <XAxis dataKey="city" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="AQI" fill="#0F6E4A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="PM2.5" fill="#2BB2C4" radius={[6, 6, 0, 0]} />
                <Bar dataKey="PM10" fill="#84BFA0" radius={[6, 6, 0, 0]} />
                <Bar dataKey="NO2" fill="#D97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {activeChartTab === 'trend' && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historyData?.timeline || []} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                <XAxis dataKey="period" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip />
                <Legend />
                {selectedCities.map((cityName, idx) => (
                  <Line
                    key={cityName}
                    type="monotone"
                    dataKey={cityName}
                    stroke={CITY_PALETTE[idx % CITY_PALETTE.length]}
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}

          {activeChartTab === 'radar' && (
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarChartData}>
                <PolarGrid stroke="rgba(16,122,85,0.2)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 11 }} />
                <PolarRadiusAxis domain={[0, 100]} stroke="rgba(16,122,85,0.15)" />
                {availableComparisons.map((c, idx) => (
                  <Radar
                    key={c.city}
                    name={c.city}
                    dataKey={c.city}
                    stroke={CITY_PALETTE[idx % CITY_PALETTE.length]}
                    fill={CITY_PALETTE[idx % CITY_PALETTE.length]}
                    fillOpacity={0.2}
                  />
                ))}
                <Legend />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

export default CityComparisonPage;
