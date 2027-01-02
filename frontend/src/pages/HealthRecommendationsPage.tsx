import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Heart,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Clock,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import { api } from '../services/api';
import { CurrentSummary, HealthRecommendationResponse } from '../types';

interface HealthRecommendationsPageProps {
  summary: CurrentSummary | null;
  selectedCity: string;
}

type HealthProfile = 'general' | 'children' | 'elderly' | 'asthma' | 'pregnant' | 'outdoor_worker';

const PROFILE_OPTIONS: Array<{ id: HealthProfile; label: string }> = [
  { id: 'general', label: 'General Adult' },
  { id: 'children', label: 'Infants & Children' },
  { id: 'elderly', label: 'Elderly (65+)' },
  { id: 'asthma', label: 'Asthma / COPD' },
  { id: 'pregnant', label: 'Pregnant Individual' },
  { id: 'outdoor_worker', label: 'Outdoor Worker / Athlete' },
];

export const HealthRecommendationsPage: React.FC<HealthRecommendationsPageProps> = ({
  summary,
  selectedCity,
}) => {
  const currentAqi = summary?.overall_aqi ?? 145;
  const primaryStationId = summary?.readings[0]?.station_id;

  const [activeAqi, setActiveAqi] = useState<number>(currentAqi);
  const [profile, setProfile] = useState<HealthProfile>('general');
  const [data, setData] = useState<HealthRecommendationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setActiveAqi(currentAqi);
  }, [currentAqi]);

  const fetchGuidance = async (aqiVal: number) => {
    try {
      setError(null);
      const res = await api.getHealthRecommendations({
        aqi: aqiVal,
        category:
          aqiVal <= 50
            ? 'Good'
            : aqiVal <= 100
              ? 'Satisfactory'
              : aqiVal <= 200
                ? 'Moderate'
                : aqiVal <= 300
                  ? 'Poor'
                  : aqiVal <= 400
                    ? 'Very Poor'
                    : 'Severe',
        dominantPollutant: summary?.readings[0]?.primary_pollutant || 'pm25',
        stationId: primaryStationId,
      });
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load health recommendations.');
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

  const personalizedFocus = (() => {
    if (!data) return null;
    if (profile === 'children') return data.vulnerable_groups.find((g) => g.group.includes('Children'));
    if (profile === 'elderly') return data.vulnerable_groups.find((g) => g.group.includes('Elderly'));
    if (profile === 'asthma') return data.vulnerable_groups.find((g) => g.group.includes('Asthma'));
    if (profile === 'pregnant') return data.vulnerable_groups.find((g) => g.group.includes('Pregnant'));
    if (profile === 'outdoor_worker') return data.vulnerable_groups.find((g) => g.group.includes('Workers'));
    return null;
  })();

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-rose-500 text-xs font-bold uppercase tracking-wider mb-1 font-mono">
              <Heart className="w-4 h-4" />
              Personalized Public Health Advisory Engine
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
              Health Precautions &amp; Outdoor Activity Planner
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-2xl">
              CPCB NAQI-aligned precautions tailored to your sensitivity profile and forecasted outdoor air windows for{' '}
              <strong className="text-white">{selectedCity === 'All' ? 'India Network' : selectedCity}</strong>.
            </p>
          </div>

          <button
            onClick={() => {
              setActiveAqi(currentAqi);
              fetchGuidance(currentAqi);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl btn-cinematic-glass text-xs font-semibold self-start"
          >
            <RefreshCw className="w-3.5 h-3.5 text-emerald-500" />
            Sync Live AQI ({Math.round(currentAqi)})
          </button>
        </div>

        {/* Sensitivity Profile Selector */}
        <div className="pt-4 border-t border-emerald-500/15 space-y-2">
          <span className="text-xs font-mono font-bold uppercase text-slate-400 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-500" /> Select Personal Profile:
          </span>
          <div className="flex flex-wrap gap-2">
            {PROFILE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setProfile(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                  profile === opt.id ? 'btn-cinematic-emerald border-transparent' : 'btn-cinematic-glass'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive AQI Slider Simulator */}
        <div className="pt-4 border-t border-emerald-500/15">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="text-slate-400 font-medium font-mono">Simulate Precautions at Any AQI Level:</span>
            <span className="font-extrabold text-base font-mono" style={{ color: getAqiColor(activeAqi) }}>
              AQI {Math.round(activeAqi)} ({data?.category || 'Analyzing'})
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={500}
            step={5}
            value={activeAqi}
            onChange={(e) => setActiveAqi(Number(e.target.value))}
            className="w-full accent-emerald-500 h-2 bg-forest-900 rounded-lg cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-slate-400 mt-2 font-mono font-medium">
            <span className="text-emerald-500">Good (0–50)</span>
            <span className="text-lime-500">Satisfactory (51–100)</span>
            <span className="text-amber-500">Moderate (101–200)</span>
            <span className="text-orange-500">Poor (201–300)</span>
            <span className="text-rose-500">Very Poor (301–400)</span>
            <span className="text-red-500">Severe (401+)</span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Highlighted Personalized Profile Card */}
      {personalizedFocus && (
        <div className="p-5 rounded-2xl glass-card border border-rose-500/30 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono font-bold uppercase text-rose-500">
              Tailored Advisory: {personalizedFocus.group}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-rose-500/15 text-rose-500 border border-rose-500/30">
              {personalizedFocus.risk_level}
            </span>
          </div>
          <p className="text-sm text-white leading-relaxed">{personalizedFocus.guidance}</p>
          <p className="text-xs font-mono text-emerald-500 font-semibold">Recommended Action: {personalizedFocus.action}</p>
        </div>
      )}

      {/* Best Forecasted Outdoor Windows */}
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
                  <div className="font-mono font-bold text-cyan-500">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="p-6 rounded-3xl glass-card border border-emerald-500/15 space-y-4">
            <div className="flex items-start justify-between border-b border-emerald-500/15 pb-4 gap-3">
              <div>
                <span
                  className="text-xs font-extrabold px-2.5 py-1 rounded-full uppercase tracking-wider inline-block mb-2 font-mono"
                  style={{
                    backgroundColor: `${getAqiColor(activeAqi)}20`,
                    color: getAqiColor(activeAqi),
                    border: `1px solid ${getAqiColor(activeAqi)}40`,
                  }}
                >
                  CPCB Status: {data?.category}
                </span>
                <h3 className="text-xl font-bold text-white">General Population Guidance</h3>
                <p className="text-sm text-slate-300 mt-1 leading-relaxed">{data?.general_advice}</p>
              </div>

              <div className="text-center p-3 rounded-xl bg-forest-900/60 border border-emerald-500/15 shrink-0">
                <span className="text-[10px] text-slate-400 uppercase font-bold font-mono block">Mask Status</span>
                {data?.mask_required ? (
                  <span className="text-xs font-extrabold text-rose-500 flex items-center gap-1 justify-center mt-0.5">
                    <ShieldAlert className="w-3.5 h-3.5" /> N95 Advised
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-500 flex items-center gap-1 justify-center mt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Optional
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-forest-900/50 border border-emerald-500/15">
                <span className="text-[11px] font-bold text-emerald-500 uppercase block mb-1 font-mono">Exercise</span>
                <p className="text-xs text-slate-300">{data?.exercise_guidance}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-forest-900/50 border border-emerald-500/15">
                <span className="text-[11px] font-bold text-amber-500 uppercase block mb-1 font-mono">Ventilation</span>
                <p className="text-xs text-slate-300">{data?.window_guidance}</p>
              </div>
              <div className="p-3.5 rounded-2xl bg-forest-900/50 border border-emerald-500/15">
                <span className="text-[11px] font-bold text-cyan-500 uppercase block mb-1 font-mono">Schools &amp; Sports</span>
                <p className="text-xs text-slate-300">{data?.school_sports_guidance}</p>
              </div>
            </div>
          </div>

          <div className="p-6 rounded-3xl glass-card border border-emerald-500/15 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center justify-between">
              <span>Outdoor Activity Feasibility</span>
              <span className="text-xs font-normal text-slate-400 font-mono">CPCB Threshold Rules</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data?.activity_recommendations.map((item, idx) => (
                <div key={idx} className="p-3.5 rounded-2xl bg-forest-900/50 border border-emerald-500/15 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-sm font-bold text-white block">{item.activity}</span>
                    <p className="text-xs text-slate-300 leading-snug">{item.notes}</p>
                  </div>
                  <span
                    className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 font-mono ${
                      item.allowed
                        ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30'
                        : 'bg-rose-500/10 text-rose-500 border border-rose-500/30'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-3xl glass-card border border-emerald-500/15 space-y-3">
            <h3 className="text-sm font-bold text-rose-500 uppercase tracking-wider font-mono">
              Vulnerable Demographic Protocols
            </h3>
            <div className="space-y-3 pt-1">
              {data?.vulnerable_groups.map((group, i) => (
                <div key={i} className="p-3.5 rounded-2xl bg-forest-900/50 border border-emerald-500/15 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-white">{group.group}</span>
                    <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded font-mono bg-rose-500/12 text-rose-500 border border-rose-500/25">
                      {group.risk_level}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{group.guidance}</p>
                  <div className="text-[11px] text-emerald-500 font-mono font-medium pt-1">
                    Action: {group.action}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 text-xs text-slate-300 space-y-2">
            <div className="flex items-center gap-1.5 font-bold text-white">
              <HelpCircle className="w-4 h-4 text-emerald-500" />
              Statutory Health Disclaimer
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              {data?.disclaimer ||
                'Compiled from CPCB NAQI standards for public environmental awareness. Not a substitute for professional medical advice.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
