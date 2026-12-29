import React from 'react';
import {
  Wind,
  Flame,
  Droplets,
  Thermometer,
  Gauge,
  Activity,
  Sparkles,
  Clock,
  Radio,
  Database,
} from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';
import { AirQualityReading } from '../types';

interface MetricItem {
  id: string;
  name: string;
  code: string;
  value: number | null | undefined;
  unit: string;
  status: string;
  statusColor: string;
  benchmark: string;
  icon: React.ComponentType<{ className?: string }>;
  progressPercent: number;
  decimals?: number;
}

interface EnvironmentalMetricGridProps {
  reading?: AirQualityReading;
  overallAqi: number;
  overallCategory: string;
  lastUpdated?: string;
  cityName?: string;
}

export const EnvironmentalMetricGrid: React.FC<EnvironmentalMetricGridProps> = ({
  reading,
  overallAqi,
  overallCategory,
  lastUpdated,
  cityName = 'Selected Area',
}) => {
  const aqi = reading?.aqi ?? overallAqi;
  const pm25 = reading?.pm25;
  const pm10 = reading?.pm10;
  const no2 = reading?.no2;
  const so2 = reading?.so2;
  const co = reading?.co;
  const o3 = reading?.o3;
  const temp = reading?.temperature;
  const humidity = reading?.humidity;
  const wind = reading?.wind_speed;
  const rainfall = reading?.rainfall;
  const sourceLabel = reading?.data_source || 'sample_dataset';
  const isSample = sourceLabel.toLowerCase().includes('sample') || sourceLabel.toLowerCase().includes('historical');

  const getPm25Status = (v?: number | null) => {
    if (v === undefined || v === null) return { status: 'N/A', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20', pct: 0 };
    if (v <= 30) return { status: 'Good', color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25', pct: (v / 60) * 100 };
    if (v <= 60) return { status: 'Satisfactory', color: 'text-lime-600 dark:text-lime-400 bg-lime-500/10 border-lime-500/25', pct: (v / 60) * 100 };
    if (v <= 90) return { status: 'Moderate', color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25', pct: Math.min(100, (v / 120) * 100) };
    if (v <= 120) return { status: 'Poor', color: 'text-orange-600 dark:text-orange-400 bg-orange-500/10 border-orange-500/25', pct: 85 };
    return { status: 'Very Poor', color: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25', pct: 100 };
  };

  const getPm10Status = (v?: number | null) => {
    if (v === undefined || v === null) return { status: 'N/A', color: 'text-slate-400 bg-slate-500/10 border-slate-500/20', pct: 0 };
    if (v <= 50) return { status: 'Good', color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25', pct: (v / 100) * 100 };
    if (v <= 100) return { status: 'Satisfactory', color: 'text-lime-600 dark:text-lime-400 bg-lime-500/10 border-lime-500/25', pct: (v / 100) * 100 };
    if (v <= 250) return { status: 'Moderate', color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25', pct: Math.min(100, (v / 250) * 100) };
    return { status: 'Poor', color: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25', pct: 95 };
  };

  const pm25Eval = getPm25Status(pm25);
  const pm10Eval = getPm10Status(pm10);

  const metrics: MetricItem[] = [
    {
      id: 'aqi',
      name: 'Composite AQI',
      code: 'AQI',
      value: aqi,
      unit: 'CPCB NAQI',
      status: overallCategory || 'Moderate',
      statusColor: aqi <= 50
        ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
        : aqi <= 100
          ? 'text-lime-600 dark:text-lime-400 bg-lime-500/10 border-lime-500/25'
          : aqi <= 200
            ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25'
            : 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/25',
      benchmark: 'Good: 0–50 | Satisfactory: 51–100',
      icon: Activity,
      progressPercent: Math.min(100, (aqi / 500) * 100),
      decimals: 0,
    },
    {
      id: 'pm25',
      name: 'Fine Particulates',
      code: 'PM2.5',
      value: pm25,
      unit: 'µg/m³',
      status: pm25Eval.status,
      statusColor: pm25Eval.color,
      benchmark: 'CPCB 24h Limit: 60 µg/m³',
      icon: Flame,
      progressPercent: pm25Eval.pct,
      decimals: 1,
    },
    {
      id: 'pm10',
      name: 'Coarse Particulates',
      code: 'PM10',
      value: pm10,
      unit: 'µg/m³',
      status: pm10Eval.status,
      statusColor: pm10Eval.color,
      benchmark: 'CPCB 24h Limit: 100 µg/m³',
      icon: Gauge,
      progressPercent: pm10Eval.pct,
      decimals: 1,
    },
    {
      id: 'no2',
      name: 'Nitrogen Dioxide',
      code: 'NO₂',
      value: no2,
      unit: 'µg/m³',
      status: no2 == null ? 'N/A' : no2 <= 40 ? 'Good' : no2 <= 80 ? 'Satisfactory' : 'Elevated',
      statusColor: no2 == null
        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20'
        : no2 <= 80
          ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
          : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
      benchmark: 'CPCB 24h Limit: 80 µg/m³',
      icon: Wind,
      progressPercent: no2 != null ? Math.min(100, (no2 / 80) * 100) : 0,
      decimals: 1,
    },
    {
      id: 'so2',
      name: 'Sulfur Dioxide',
      code: 'SO₂',
      value: so2,
      unit: 'µg/m³',
      status: so2 == null ? 'N/A' : so2 <= 40 ? 'Good' : so2 <= 80 ? 'Satisfactory' : 'Elevated',
      statusColor: so2 == null
        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20'
        : so2 <= 80
          ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
          : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
      benchmark: 'CPCB 24h Limit: 80 µg/m³',
      icon: Sparkles,
      progressPercent: so2 != null ? Math.min(100, (so2 / 80) * 100) : 0,
      decimals: 1,
    },
    {
      id: 'co',
      name: 'Carbon Monoxide',
      code: 'CO',
      value: co,
      unit: 'mg/m³',
      status: co == null ? 'N/A' : co <= 1.0 ? 'Good' : co <= 2.0 ? 'Satisfactory' : 'Elevated',
      statusColor: co == null
        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20'
        : co <= 2.0
          ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
          : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
      benchmark: 'CPCB 8h Limit: 2.0 mg/m³',
      icon: Gauge,
      progressPercent: co != null ? Math.min(100, (co / 4.0) * 100) : 0,
      decimals: 2,
    },
    {
      id: 'o3',
      name: 'Surface Ozone',
      code: 'O₃',
      value: o3,
      unit: 'µg/m³',
      status: o3 == null ? 'N/A' : o3 <= 50 ? 'Good' : o3 <= 100 ? 'Satisfactory' : 'Elevated',
      statusColor: o3 == null
        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20'
        : o3 <= 100
          ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25'
          : 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25',
      benchmark: 'CPCB 8h Limit: 100 µg/m³',
      icon: Flame,
      progressPercent: o3 != null ? Math.min(100, (o3 / 100) * 100) : 0,
      decimals: 1,
    },
    {
      id: 'temp',
      name: 'Temperature',
      code: 'TEMP',
      value: temp,
      unit: '°C',
      status: temp == null ? 'N/A' : temp > 36 ? 'Hot' : temp < 14 ? 'Cool' : 'Moderate',
      statusColor: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border-cyan-500/25',
      benchmark: 'Station air temperature',
      icon: Thermometer,
      progressPercent: temp != null ? Math.min(100, (temp / 45) * 100) : 0,
      decimals: 1,
    },
    {
      id: 'humidity',
      name: 'Relative Humidity',
      code: 'RH',
      value: humidity,
      unit: '%',
      status: humidity == null ? 'N/A' : humidity > 75 ? 'High' : humidity < 30 ? 'Dry' : 'Comfortable',
      statusColor: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border-cyan-500/25',
      benchmark: 'Typical comfort: 40–60%',
      icon: Droplets,
      progressPercent: humidity ?? 0,
      decimals: 0,
    },
    {
      id: 'wind',
      name: 'Wind Speed',
      code: 'WIND',
      value: wind,
      unit: 'km/h',
      status: wind == null ? 'N/A' : wind < 6 ? 'Stagnant' : wind >= 12 ? 'Strong Dispersion' : 'Moderate Flow',
      statusColor: wind == null
        ? 'text-slate-400 bg-slate-500/10 border-slate-500/20'
        : wind < 6
          ? 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/25'
          : 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
      benchmark: 'Dispersion favorable: >8 km/h',
      icon: Wind,
      progressPercent: wind != null ? Math.min(100, (wind / 30) * 100) : 0,
      decimals: 1,
    },
    {
      id: 'rainfall',
      name: 'Precipitation',
      code: 'RAIN',
      value: rainfall,
      unit: 'mm',
      status: rainfall == null ? 'N/A' : rainfall > 0 ? 'Wet Washout' : 'Dry',
      statusColor: 'text-cyan-700 dark:text-cyan-300 bg-cyan-500/10 border-cyan-500/25',
      benchmark: 'Wet deposition clears PM',
      icon: Droplets,
      progressPercent: rainfall != null ? Math.min(100, (rainfall / 10) * 100) : 0,
      decimals: 1,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl glass-panel border border-emerald-500/20">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
            <Radio className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-tight">
                Pollutant &amp; Weather Readings — {cityName === 'All' ? 'Representative Station' : cityName}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold accent-cyan-pill inline-flex items-center gap-1">
                <Database className="w-3 h-3" />
                {isSample ? 'Dataset Baseline' : sourceLabel}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              {reading ? `${reading.station_name} (${reading.city_name})` : 'No active station reading available'} • CPCB NAQI six-pollutant panel
            </p>
          </div>
        </div>

        {lastUpdated && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-forest-950/70 border border-emerald-500/15 text-[11px] font-mono text-slate-300 self-start sm:self-auto">
            <Clock className="w-3.5 h-3.5 text-emerald-500" />
            <span>Obs: <strong className="text-white">{lastUpdated}</strong></span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {metrics.map((m) => {
          const Icon = m.icon;
          const hasValue = m.value !== undefined && m.value !== null;
          return (
            <div
              key={m.id}
              className="glass-card glass-card-hover p-4 rounded-2xl border border-emerald-500/15 flex flex-col justify-between"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400 block">
                    {m.code}
                  </span>
                  <h3 className="text-xs font-semibold text-slate-200 mt-0.5">{m.name}</h3>
                </div>
                <div className="p-2 rounded-xl bg-forest-900/60 border border-emerald-500/15 text-slate-300">
                  <Icon className="w-4 h-4" />
                </div>
              </div>

              <div className="my-3 flex items-baseline gap-2 tabular-nums">
                <span className="text-2xl font-extrabold text-white tracking-tight">
                  {hasValue ? <AnimatedCounter value={m.value as number} decimals={m.decimals ?? 0} /> : '—'}
                </span>
                <span className="text-[11px] font-mono font-medium text-slate-400">{m.unit}</span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-emerald-500/10">
                <span className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${m.statusColor}`}>
                  {m.status}
                </span>
                <span className="text-[10px] text-slate-400 truncate max-w-[140px]">{m.benchmark}</span>
              </div>

              <div className="mt-2.5 w-full bg-forest-900/70 rounded-full h-1 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-400 rounded-full transition-all duration-700 ease-out"
                  style={{ width: `${hasValue ? Math.min(100, Math.max(4, m.progressPercent)) : 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default EnvironmentalMetricGrid;
