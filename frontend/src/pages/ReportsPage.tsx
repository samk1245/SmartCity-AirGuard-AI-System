import React, { useState, useEffect } from 'react';
import {
  FileText,
  Download,
  Printer,
  Calendar,
  ShieldCheck,
  FileSpreadsheet,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { City, HistoricalAnalytics } from '../types';
import { api } from '../services/api';
import { playCyberClick } from '../utils/audioSystem';
import { useToast } from '../context/ToastContext';

interface ReportsPageProps {
  cities: City[];
  selectedCity: string;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  cities,
  selectedCity,
}) => {
  const [reportType, setReportType] = useState<'executive' | 'hourly' | 'daily' | 'compliance'>('executive');
  const [activeCity, setActiveCity] = useState<string>(selectedCity === 'All' ? 'Delhi' : selectedCity);
  const [compareSelection, setCompareSelection] = useState<string[]>(['Delhi', 'Bengaluru']);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<HistoricalAnalytics | null>(null);
  const toast = useToast();

  useEffect(() => {
    let active = true;
    setError(null);
    api.getHistoricalSummary(
      undefined,
      activeCity,
      'daily',
      startDate ? `${startDate}T00:00:00` : undefined,
      endDate ? `${endDate}T23:59:59` : undefined
    )
      .then((res) => { if (active) setAnalytics(res); })
      .catch((err) => {
        if (active) {
          setAnalytics(null);
          setError(err.message || 'Unable to load report data.');
        }
      });
    return () => { active = false; };
  }, [activeCity, startDate, endDate]);

  const toggleCompareCity = (name: string) => {
    setCompareSelection((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : prev.length < 5 ? [...prev, name] : prev
    );
  };

  const daysInMonth = (analytics?.trend_data || []).slice(-30).map((d) => {
    const aqi = Math.round(d.avg_aqi);
    const category = aqi <= 50 ? 'Good' : aqi <= 100 ? 'Satisfactory' : aqi <= 200 ? 'Moderate' : aqi <= 300 ? 'Poor' : 'Very Poor';
    return { period: d.period, aqi, category };
  });

  const getDayColor = (category: string) => {
    switch (category) {
      case 'Good': return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35';
      case 'Satisfactory': return 'bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/35';
      case 'Moderate': return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35';
      case 'Poor': return 'bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/35';
      default: return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35';
    }
  };

  const handleDownload = async (format: 'csv' | 'pdf') => {
    playCyberClick();
    setGenerating(true);
    setError(null);
    try {
      const url = api.getReportExportUrl(activeCity, reportType, format, {
        startDate: startDate ? `${startDate}T00:00:00` : undefined,
        endDate: endDate ? `${endDate}T23:59:59` : undefined,
        cities: compareSelection.length > 0 ? compareSelection : undefined,
      });
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Export failed (${res.status})`);
      const blob = await res.blob();
      const objUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `AirGuard_${activeCity}_${reportType}_report.${format}`;
      a.click();
      window.URL.revokeObjectURL(objUrl);
      toast.success(`Downloaded ${activeCity} ${reportType} report (${format.toUpperCase()}).`);
    } catch (err: any) {
      const msg = err.message || 'Failed to download report.';
      setError(msg);
      toast.error(msg);
    } finally {
      setGenerating(false);
    }
  };

  const comp = analytics?.compliance_summary;
  const trend = analytics?.trend_summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>PDF &amp; CSV Environmental Reports</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Reports &amp; Export Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Generate downloadable PDF and CSV reports with AQI trends, pollutant statistics, threshold exceedances, and optional multi-city comparisons from database records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => handleDownload('csv')} disabled={generating} className="btn-cinematic-emerald px-4 py-2 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50">
            <Download className="w-4 h-4" />
            <span>{generating ? 'Exporting...' : 'Export CSV'}</span>
          </button>
          <button onClick={() => handleDownload('pdf')} disabled={generating} className="btn-cinematic-emerald px-4 py-2 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50">
            <FileText className="w-4 h-4" />
            <span>{generating ? 'Exporting...' : 'Export PDF'}</span>
          </button>
          <button onClick={() => window.print()} className="btn-cinematic-glass px-4 py-2 rounded-xl text-xs flex items-center gap-2">
            <Printer className="w-4 h-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filters */}
      <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="text-slate-400 font-mono font-bold uppercase">City:</label>
            <select value={activeCity} onChange={(e) => setActiveCity(e.target.value)} className="px-3 py-1.5 rounded-xl glass-input text-xs font-semibold">
              {cities.map((c) => (
                <option key={c.id} value={c.name}>{c.name}, {c.state}</option>
              ))}
            </select>

            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl glass-input text-xs" />
            <span className="text-slate-400">to</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-1.5 rounded-xl glass-input text-xs" />
          </div>

          <div className="flex items-center gap-1 bg-forest-900/60 border border-emerald-500/15 rounded-xl p-1 text-xs">
            {[
              { id: 'executive', label: 'Executive' },
              { id: 'daily', label: 'Daily' },
              { id: 'compliance', label: 'Compliance' },
            ].map((fmt) => (
              <button
                key={fmt.id}
                onClick={() => setReportType(fmt.id as any)}
                className={`px-3 py-1 rounded-lg font-semibold ${
                  reportType === fmt.id ? 'btn-cinematic-emerald' : 'text-slate-300'
                }`}
              >
                {fmt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-2 border-t border-emerald-500/10 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-mono text-slate-400 uppercase mr-1">Include Comparison Cities:</span>
          {cities.slice(0, 10).map((c) => {
            const selected = compareSelection.includes(c.name);
            return (
              <button
                key={c.id}
                onClick={() => toggleCompareCity(c.name)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                  selected
                    ? 'btn-cinematic-emerald'
                    : 'bg-forest-900/40 border-emerald-500/15 text-slate-300'
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Real Compliance Metrics computed from DB */}
      <div className="p-6 rounded-3xl glass-card border border-emerald-500/20 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Threshold Summary — {activeCity}</h3>
              <p className="text-xs text-slate-400 font-mono">
                {analytics?.total_records ? `${analytics.total_records.toLocaleString()} observations analyzed` : 'Loading database summary...'}
                {analytics?.data_sources ? ` • Source: ${Object.keys(analytics.data_sources).join(', ')}` : ''}
              </p>
            </div>
          </div>
          {trend && (
            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold font-mono accent-cyan-pill capitalize">
              Trend: {trend.direction} ({trend.change_percent > 0 ? '+' : ''}{trend.change_percent}%)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-forest-900/50 border border-emerald-500/15">
            <span className="text-slate-400 block text-[10px] font-mono">
              <span className="uppercase">24h PM2.5 Limit</span> (60 µg/m³)
            </span>
            <span className="text-lg font-bold text-white mt-1 block">
              {comp ? `${comp.pm25_exceed_days} / ${comp.total_days} days exceeded` : '—'}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              Mean PM2.5: {analytics?.summary_statistics?.pm25?.mean ?? '—'} µg/m³
            </span>
          </div>
          <div className="p-4 rounded-xl bg-forest-900/50 border border-emerald-500/15">
            <span className="text-slate-400 block text-[10px] font-mono">
              <span className="uppercase">24h PM10 Limit</span> (100 µg/m³)
            </span>
            <span className="text-lg font-bold text-white mt-1 block">
              {comp ? `${comp.pm10_exceed_days} / ${comp.total_days} days exceeded` : '—'}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              Mean PM10: {analytics?.summary_statistics?.pm10?.mean ?? '—'} µg/m³
            </span>
          </div>
          <div className="p-4 rounded-xl bg-forest-900/50 border border-emerald-500/15">
            <span className="text-slate-400 block text-[10px] uppercase font-mono">Clean Air Days (AQI ≤ 100)</span>
            <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 block">
              {comp ? `${comp.clean_air_days} days (${comp.clean_air_percent}%)` : '—'}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {trend ? `Cleanest: ${trend.cleanest_period} (${trend.cleanest_avg_aqi})` : 'Computed from daily means'}
            </span>
          </div>
        </div>
      </div>

      {/* Daily & Weekly Environmental Report Digests */}
      {analytics && (analytics.trend_data || []).length > 0 && (() => {
        const recent = analytics.trend_data || [];
        const latestDay = recent[recent.length - 1];
        const weekSlice = recent.slice(-7);
        const weekAvgAqi = weekSlice.reduce((s, d) => s + d.avg_aqi, 0) / weekSlice.length;
        const weekAvgPm25 = weekSlice.reduce((s, d) => s + (d.avg_pm25 ?? 0), 0) / weekSlice.length;
        const weekPeak = weekSlice.reduce((best, d) => (d.avg_aqi > best.avg_aqi ? d : best), weekSlice[0]);
        const weekCleanDays = weekSlice.filter((d) => d.avg_aqi <= 100).length;

        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-5 rounded-3xl glass-card border border-emerald-500/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-500" />
                  Daily Environmental Digest ({latestDay.period})
                </span>
                <span className="text-[10px] font-mono text-emerald-500 uppercase">Latest Day</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {activeCity} recorded a daily mean AQI of <strong className="text-white">{Math.round(latestDay.avg_aqi)}</strong> (peak hourly{' '}
                <strong className="text-white">{Math.round(latestDay.max_aqi ?? latestDay.avg_aqi)}</strong>) with mean PM2.5 at{' '}
                <strong className="text-white">{(latestDay.avg_pm25 ?? 0).toFixed(1)} µg/m³</strong> and PM10 at{' '}
                <strong className="text-white">{(latestDay.avg_pm10 ?? 0).toFixed(1)} µg/m³</strong>.
              </p>
            </div>

            <div className="p-5 rounded-3xl glass-card border border-emerald-500/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-cyan-500" />
                  7-Day Weekly Environmental Digest
                </span>
                <span className="text-[10px] font-mono text-cyan-500 uppercase">{weekSlice.length} Days</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                7-day rolling AQI averaged <strong className="text-white">{Math.round(weekAvgAqi)}</strong> (PM2.5 avg{' '}
                <strong className="text-white">{weekAvgPm25.toFixed(1)} µg/m³</strong>). Clean air days (AQI ≤ 100):{' '}
                <strong className="text-emerald-500">{weekCleanDays}/{weekSlice.length}</strong>; weekly peak occurred on{' '}
                <strong className="text-white">{weekPeak.period}</strong> (AQI {Math.round(weekPeak.avg_aqi)}).
              </p>
            </div>
          </div>
        );
      })()}

      {/* Daily Calendar Heatmap */}
      <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-emerald-500/15">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-emerald-500" />
              Daily AQI Heatmap — {activeCity} (Latest 30 Days in Range)
            </h2>
            <p className="text-xs text-slate-400">Generated strictly from aggregated daily observations.</p>
          </div>
        </div>

        {daysInMonth.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">No daily observations found for the selected city and date range.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-10 gap-2.5">
            {daysInMonth.map((d) => (
              <div
                key={d.period}
                className={`p-3 rounded-xl border ${getDayColor(d.category)} flex flex-col justify-between h-20`}
              >
                <span className="text-[10px] font-mono font-semibold truncate">{d.period.slice(5)}</span>
                <div>
                  <span className="text-xl font-black block tabular-nums">{d.aqi}</span>
                  <span className="text-[9px] block truncate font-semibold">{d.category}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ReportsPage;
