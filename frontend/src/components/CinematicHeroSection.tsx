import React from 'react';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Activity,
  Compass,
  Radio,
  Star,
  Clock,
} from 'lucide-react';
import { CityDigitalTwin3D } from './CityDigitalTwin3D';
import { AnimatedCounter } from './AnimatedCounter';
import { playCyberClick } from '../utils/audioSystem';

interface CinematicHeroSectionProps {
  selectedCity: string;
  overallAqi: number;
  overallCategory: string;
  stationCount: number;
  pm25?: number;
  pm10?: number;
  temperature?: number;
  windSpeed?: number;
  lastUpdated?: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onExploreDashboard: () => void;
  onPredictFuture: () => void;
}

export const CinematicHeroSection: React.FC<CinematicHeroSectionProps> = ({
  selectedCity,
  overallAqi,
  overallCategory,
  stationCount,
  pm25,
  pm10,
  temperature,
  windSpeed,
  lastUpdated,
  isFavorite = false,
  onToggleFavorite,
  onExploreDashboard,
  onPredictFuture,
}) => {
  const getAqiColor = (val: number) => {
    if (val <= 50) return { text: 'text-emerald-400', border: 'border-emerald-500/40', bg: 'bg-emerald-500/15', glow: 'shadow-glow-emerald' };
    if (val <= 100) return { text: 'text-lime-400', border: 'border-lime-500/40', bg: 'bg-lime-500/15', glow: 'shadow-glow-emerald' };
    if (val <= 200) return { text: 'text-amber-400', border: 'border-amber-500/40', bg: 'bg-amber-500/15', glow: 'shadow-glow-orange' };
    if (val <= 300) return { text: 'text-orange-400', border: 'border-orange-500/40', bg: 'bg-orange-500/15', glow: 'shadow-glow-orange' };
    if (val <= 400) return { text: 'text-rose-400', border: 'border-rose-500/40', bg: 'bg-rose-500/15', glow: 'shadow-glow-red' };
    return { text: 'text-red-500', border: 'border-red-600/40', bg: 'bg-red-900/30', glow: 'shadow-glow-red' };
  };

  const aqiStyle = getAqiColor(overallAqi);

  return (
    <section className="relative w-full rounded-3xl overflow-hidden glass-panel border border-emerald-500/20 p-6 sm:p-8 lg:p-10 mb-6">
      {/* Subtle environmental ambient tint */}
      <div className="absolute -top-32 -left-32 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-80 h-80 bg-mint-400/10 rounded-full blur-3xl pointer-events-none" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
        {/* Left Column: Heading, Subtitle, Key Stats & CTAs */}
        <div className="lg:col-span-6 space-y-5">
          {/* Location & Data Freshness Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-forest-900/90 border border-emerald-500/30 text-emerald-600 dark:text-mint-300 text-xs font-semibold">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>{selectedCity === 'All' ? 'India Monitoring Network' : selectedCity}</span>
            </div>

            {selectedCity !== 'All' && onToggleFavorite && (
              <button
                onClick={onToggleFavorite}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${
                  isFavorite
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-600'
                    : 'bg-forest-950/70 border-emerald-500/20 text-slate-300 hover:border-emerald-500/40'
                }`}
                title={isFavorite ? 'Remove from favorites' : 'Pin city to favorites'}
              >
                <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-amber-500 text-amber-500' : ''}`} />
                <span>{isFavorite ? 'Pinned' : 'Pin City'}</span>
              </button>
            )}

            {lastUpdated && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-950/70 border border-emerald-500/20 text-[11px] font-mono text-slate-300">
                <Clock className="w-3 h-3 text-emerald-500" />
                <span>Updated {lastUpdated}</span>
              </div>
            )}
          </div>

          {/* Main Heading & Subtitle with staggered text reveal */}
          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl xl:text-[2.65rem] font-extrabold text-white tracking-tight leading-[1.15]">
              <span className="block animate-text-reveal">Air Quality Intelligence</span>
              <span
                className="block animate-text-reveal text-emerald-600 dark:text-emerald-400"
                style={{ animationDelay: '90ms' }}
              >
                for Cleaner Cities
              </span>
            </h1>
            <p
              className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl animate-text-reveal"
              style={{ animationDelay: '160ms' }}
            >
              Monitor CPCB ambient pollutants, explore city-level dispersion, and forecast AQI, PM2.5, and PM10 with quantile confidence intervals.
            </p>
          </div>

          {/* Live Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-1">
            <div className={`p-3.5 rounded-2xl border ${aqiStyle.border} ${aqiStyle.bg} flex flex-col justify-between`}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider font-mono">AQI</span>
                <Radio className={`w-3.5 h-3.5 ${aqiStyle.text}`} />
              </div>
              <div className="mt-1">
                <span className={`text-2xl sm:text-3xl font-extrabold ${aqiStyle.text}`}>
                  <AnimatedCounter value={overallAqi} />
                </span>
                <span className="text-[11px] block font-semibold text-slate-300 truncate">
                  {overallCategory}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-emerald-500/20 bg-forest-950/70 flex flex-col justify-between">
              <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider font-mono">PM2.5</span>
              <div className="mt-1">
                <span className="text-2xl font-bold text-white">
                  {pm25 != null ? <AnimatedCounter value={pm25} decimals={1} /> : '—'}
                </span>
                <span className="text-[11px] block text-emerald-600 dark:text-mint-300 font-mono">µg/m³</span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-emerald-500/20 bg-forest-950/70 flex flex-col justify-between">
              <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider font-mono">PM10</span>
              <div className="mt-1">
                <span className="text-2xl font-bold text-white">
                  {pm10 != null ? <AnimatedCounter value={pm10} decimals={1} /> : '—'}
                </span>
                <span className="text-[11px] block text-emerald-600 dark:text-mint-300 font-mono">µg/m³</span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl border border-emerald-500/20 bg-forest-950/70 flex flex-col justify-between">
              <span className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider font-mono">Stations</span>
              <div className="mt-1">
                <span className="text-2xl font-bold text-white">
                  <AnimatedCounter value={stationCount || 0} />
                </span>
                <span className="text-[11px] block text-emerald-600 dark:text-emerald-400 font-mono">Active</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={() => {
                playCyberClick();
                onExploreDashboard();
              }}
              className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white preserve-white flex items-center gap-2 text-sm font-semibold shadow-sm transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <Activity className="w-4 h-4" />
              <span>Explore Telemetry</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => {
                playCyberClick();
                onPredictFuture();
              }}
              className="px-5 py-3 rounded-xl border border-emerald-500/30 bg-forest-900/80 hover:border-emerald-500/60 text-white flex items-center gap-2 text-sm font-semibold transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>View AQI Forecast</span>
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs text-slate-300 pt-1">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>CPCB NAQI Standards</span>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive 3D Smart City Digital Twin */}
        <div className="lg:col-span-6 relative">
          <div className="relative rounded-2xl overflow-hidden border border-emerald-500/30 shadow-spatial-glass bg-forest-950/95">
            {/* 3D City Visualization Component */}
            <CityDigitalTwin3D
              cityName={selectedCity === 'All' ? 'National Digital Twin' : `${selectedCity} Twin`}
              aqi={overallAqi}
              category={overallCategory}
              pm25={pm25}
              pm10={pm10}
              windSpeed={windSpeed}
              temperature={temperature}
              height="440px"
            />

            {/* Quick interactive overlay badge */}
            <div className="absolute top-3 left-3 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-forest-950/85 backdrop-blur-md border border-emerald-500/30 text-[11px] text-mint-300 font-mono shadow-glass">
              <Compass className="w-3.5 h-3.5 text-emerald-400 animate-spin-slow" />
              <span>Drag to Orbit • Scroll to Zoom</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CinematicHeroSection;
