import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Heart,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { api } from '../services/api';
import { CurrentSummary, HealthRecommendationResponse } from '../types';

interface HealthRecommendationsPageProps {
  summary: CurrentSummary | null;
  selectedCity: string;
}

export const HealthRecommendationsPage: React.FC<HealthRecommendationsPageProps> = ({
  summary,
  selectedCity
}) => {
  const currentAqi = summary?.overall_aqi ?? 145;
  const primaryStationId = summary?.readings[0]?.station_id;

  const [activeAqi, setActiveAqi] = useState<number>(currentAqi);
  const [data, setData] = useState<HealthRecommendationResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setActiveAqi(currentAqi);
  }, [currentAqi]);

  const fetchGuidance = async (aqiVal: number) => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getHealthRecommendations({
        aqi: aqiVal,
        category: aqiVal <= 50 ? 'Good' : aqiVal <= 100 ? 'Satisfactory' : aqiVal <= 200 ? 'Moderate' : aqiVal <= 300 ? 'Poor' : aqiVal <= 400 ? 'Very Poor' : 'Severe',
        dominantPollutant: summary?.readings[0]?.primary_pollutant || 'pm25',
        stationId: primaryStationId,
      });
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load health recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGuidance(activeAqi);
  }, [activeAqi, primaryStationId]);

  const getAqiColor = (aqi: number) => {
    if (aqi <= 50) return '#10b981';
    if (aqi <= 100) return '#84cc16';
    if (aqi <= 200) return '#f59e0b';
    if (aqi <= 300) return '#f97316';
    if (aqi <= 400) return '#ef4444';
    return '#7f1d1d';
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="p-6 rounded-3xl glass-panel bg-forest-950/70 border border-emerald-500/25 shadow-2xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-mint-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider mb-1 font-mono">
              <Heart className="w-4 h-4" />
              Public Health Advisory Engine
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
              Health Recommendations & Outdoor Activity Planner
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              Evidence-based exercise advisories, school protocols, and vulnerable group protections for{' '}
              <strong className="text-white">{selectedCity === 'All' ? 'Current Grid' : selectedCity}</strong> based on CPCB NAQI standards.
            </p>
          </div>

          {/* Quick sync button with live AQI */}
          <button
            onClick={() => {
              setActiveAqi(currentAqi);
              fetchGuidance(currentAqi);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 border border-emerald-900/50 text-slate-200 text-xs font-semibold transition"
          >
            <RefreshCw className="w-3.5 h-3.5 text-mint-400" />
            Reset to Live City AQI ({currentAqi})
          </button>
        </div>

        {/* Interactive AQI Slider Simulator */}
        <div className="mt-6 pt-5 border-t border-emerald-900/40 relative z-10">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-400 font-medium font-mono">Simulate Health Impact at Different AQI Levels:</span>
            <span className="font-extrabold text-base font-mono" style={{ color: getAqiColor(activeAqi) }}>
              AQI {activeAqi} ({data?.category || 'Analyzing'})
            </span>
          </div>

          <input
            type="range"
            min={10}
            max={500}
            step={5}
            value={activeAqi}
            onChange={(e) => setActiveAqi(Number(e.target.value))}
            className="w-full accent-emerald-400 h-2 bg-forest-950 rounded-lg cursor-pointer"
          />

          <div className="flex justify-between text-[11px] text-slate-400 mt-2 font-mono font-medium">
            <span className="text-emerald-400">Good (0-50)</span>
            <span className="text-lime-400">Satisfactory (51-100)</span>
            <span className="text-amber-400">Moderate (101-200)</span>
            <span className="text-orange-400">Poor (201-300)</span>
            <span className="text-rose-400">Very Poor (301-400)</span>
            <span className="text-rose-700">Severe (401-500)</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Best Forecasted Outdoor Activity Windows */}
      {data?.best_outdoor_windows && data.best_outdoor_windows.length > 0 && (
        <div className="p-5 rounded-2xl glass-panel border border-emerald-500/20 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-500" />
              Best Upcoming Outdoor Windows (Next 24h ML Forecast)
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              {summary?.readings[0]?.station_name || selectedCity}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {data.best_outdoor_windows.map((w, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-forest-900/50 border border-emerald-500/15 flex items-center justify-between text-xs">
                <div>
                  <div className="font-mono font-bold text-cyan-700 dark:text-cyan-300">
                    {new Date(w.target_time).toLocaleString('en-IN', { weekday: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{w.suitability} (+{w.horizon_hours}h)</div>
                </div>
                <div className="text-right font-mono">
                  <div className="text-lg font-black text-white">{Math.round(w.predicted_aqi)}</div>
                  <div className="text-[10px] text-slate-400">{w.predicted_category}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary Status Card & Profile Filter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Core Status Matrix */}
        <div className="lg:col-span-8 space-y-6">
          {/* Executive Advisory Box */}
          <div className="p-6 rounded-3xl glass-card bg-forest-950/70 border border-emerald-900/40 space-y-4">
            <div className="flex items-start justify-between border-b border-emerald-900/40 pb-4">
              <div>
                <span
                  className="text-xs font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider inline-block mb-2 font-mono"
                  style={{
                    backgroundColor: `${getAqiColor(activeAqi)}20`,
                    color: getAqiColor(activeAqi),
                    border: `1px solid ${getAqiColor(activeAqi)}40`
                  }}
                >
                  CPCB Status: {data?.category}
                </span>
                <h3 className="text-xl font-bold text-white">General Population Guidance</h3>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                  {data?.general_advice}
                </p>
              </div>

              <div className="text-center p-3 rounded-xl bg-forest-900/80 border border-emerald-900/50 flex-shrink-0">
                <span className="text-[10px] text-slate-400 uppercase font-bold font-mono block">Mask Status</span>
                {data?.mask_required ? (
                  <span className="text-xs font-extrabold text-rose-400 flex items-center gap-1 justify-center mt-0.5">
                    <ShieldAlert className="w-3.5 h-3.5" /> N95 Advised
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1 justify-center mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Optional
                  </span>
                )}
              </div>
            </div>

            {/* Quick Guidelines Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-forest-900/70 border border-emerald-900/40">
                <span className="text-[11px] font-bold text-mint-400 uppercase block mb-1 font-mono">Exercise</span>
                <p className="text-xs text-slate-300">{data?.exercise_guidance}</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-forest-900/70 border border-emerald-900/40">
                <span className="text-[11px] font-bold text-amber-400 uppercase block mb-1 font-mono">Ventilation</span>
                <p className="text-xs text-slate-300">{data?.window_guidance}</p>
              </div>

              <div className="p-3.5 rounded-2xl bg-forest-900/70 border border-emerald-900/40">
                <span className="text-[11px] font-bold text-pista-400 uppercase block mb-1 font-mono">Schools & Sports</span>
                <p className="text-xs text-slate-300">{data?.school_sports_guidance}</p>
              </div>
            </div>
          </div>

          {/* Outdoor Activity Recommendations */}
          <div className="p-6 rounded-3xl glass-card bg-forest-950/70 border border-emerald-900/40 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center justify-between">
              <span>Outdoor Activity & Sports Feasibility</span>
              <span className="text-xs font-normal text-slate-400 font-mono">Real-time Safety Check</span>
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data?.activity_recommendations.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-forest-900/60 border border-emerald-900/40 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <span className="text-sm font-bold text-slate-200 block">{item.activity}</span>
                    <p className="text-xs text-slate-400 leading-snug">{item.notes}</p>
                  </div>

                  <span
                    className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap flex-shrink-0 font-mono ${
                      item.allowed
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Vulnerable Groups & Disclaimer */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-3xl glass-card bg-forest-950/70 border border-emerald-900/40 space-y-3">
            <h3 className="text-sm font-bold text-rose-400 uppercase tracking-wider font-mono">
              Vulnerable Demographic Protocols
            </h3>
            <p className="text-xs text-slate-400">
              Targeted protective advisories for high-susceptibility community segments.
            </p>

            <div className="space-y-3 pt-2">
              {data?.vulnerable_groups.map((group, i) => (
                <div key={i} className="p-3.5 rounded-2xl bg-forest-900/60 border border-emerald-900/40 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200">{group.group}</span>
                    <span
                      className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded font-mono ${
                        group.risk_level === 'Critical' || group.risk_level === 'Immediate Alert'
                          ? 'bg-rose-950 text-rose-400 border border-rose-800'
                          : group.risk_level === 'High'
                          ? 'bg-amber-950 text-amber-400 border border-amber-800'
                          : 'bg-forest-950 text-slate-400'
                      }`}
                    >
                      {group.risk_level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{group.guidance}</p>
                  <div className="text-[11px] text-mint-400 font-mono font-medium pt-1">
                    Action: {group.action}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Statutory Disclaimer */}
          <div className="p-4 rounded-2xl bg-forest-950/80 border border-emerald-900/40 text-xs text-slate-400 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-slate-300">
              <HelpCircle className="w-4 h-4 text-mint-400" />
              Statutory Health Disclaimer
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {data?.disclaimer ||
                'This environmental guidance is compiled strictly for public health education from Central Pollution Control Board (CPCB) publications. It does not constitute individualized clinical diagnosis or replace consultation with certified healthcare physicians.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
