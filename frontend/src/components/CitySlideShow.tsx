import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ArrowUpRight, Radio, Wind } from 'lucide-react';
import { AQIBadge } from './AQIBadge';
import { api } from '../services/api';
import { ScoreboardItem } from '../types';

interface CitySlideShowProps {
  selectedCity: string;
  onSelectCity: (cityName: string) => void;
}

export const CitySlideShow: React.FC<CitySlideShowProps> = ({
  selectedCity,
  onSelectCity,
}) => {
  const [slides, setSlides] = useState<ScoreboardItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getScoreboard(5, 'worst').catch(() => ({ scoreboard: [] })),
      api.getScoreboard(5, 'best').catch(() => ({ scoreboard: [] })),
    ]).then(([worstRes, bestRes]) => {
      if (!active) return;
      const seen = new Set<string>();
      const combined: ScoreboardItem[] = [];
      for (const item of [...(worstRes.scoreboard || []), ...(bestRes.scoreboard || [])]) {
        if (!seen.has(item.city)) {
          seen.add(item.city);
          combined.push(item);
        }
      }
      setSlides(combined);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!isAutoPlaying || slides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isAutoPlaying, slides.length]);

  if (slides.length === 0) return null;

  const currentSlide = slides[currentIndex % slides.length];

  return (
    <div
      className="relative rounded-3xl overflow-hidden glass-panel border border-emerald-500/20 p-6 transition-all"
      onMouseEnter={() => setIsAutoPlaying(false)}
      onMouseLeave={() => setIsAutoPlaying(true)}
    >
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Radio className="w-4 h-4 text-emerald-500" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
            Monitored City Spotlight (Highest &amp; Cleanest Centers)
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length)}
            className="w-8 h-8 rounded-full bg-forest-950/80 hover:bg-forest-900 text-slate-300 border border-emerald-500/25 flex items-center justify-center transition-colors"
            title="Previous City"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentIndex((prev) => (prev + 1) % slides.length)}
            className="w-8 h-8 rounded-full bg-forest-950/80 hover:bg-forest-900 text-slate-300 border border-emerald-500/25 flex items-center justify-center transition-colors"
            title="Next City"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-8 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full accent-cyan-pill text-xs font-bold font-mono">
              {currentSlide.state}
            </span>
            <span className="text-xs text-slate-400 font-mono">
              {currentSlide.station_count} CPCB station{currentSlide.station_count === 1 ? '' : 's'}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-2.5">
            <span>{currentSlide.city}</span>
            {selectedCity === currentSlide.city && (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500/35 font-mono">
                Active Filter
              </span>
            )}
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
            {currentSlide.data_coverage} • Coordinates {currentSlide.latitude.toFixed(2)}°N, {currentSlide.longitude.toFixed(2)}°E
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-forest-950/70 border border-emerald-500/15 text-xs font-medium text-slate-300 font-mono">
              <Wind className="w-3.5 h-3.5 text-emerald-500" />
              <span>Composite Mean across {currentSlide.station_count} node(s)</span>
            </div>

            <button
              onClick={() => onSelectCity(currentSlide.city)}
              className="btn-cinematic-emerald px-3.5 py-1.5 rounded-xl text-xs flex items-center gap-1.5"
            >
              <span>Inspect {currentSlide.city}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="md:col-span-4 flex flex-col items-center justify-center p-4 rounded-2xl bg-forest-950/85 border border-emerald-500/20">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1 font-mono">
            Latest Composite AQI
          </span>
          <div className="text-4xl font-black text-white tracking-tight my-1 tabular-nums">
            {Math.round(currentSlide.average_aqi)}
          </div>
          <AQIBadge category={currentSlide.category} size="md" />
          <span className="text-[10px] text-slate-400 mt-2 font-mono">Database Baseline</span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1.5 mt-5">
        {slides.map((slide, idx) => (
          <button
            key={slide.city}
            onClick={() => setCurrentIndex(idx)}
            className={`h-1.5 rounded-full transition-all ${
              idx === currentIndex % slides.length ? 'w-6 bg-emerald-500' : 'w-2 bg-slate-600/40'
            }`}
            title={slide.city}
          />
        ))}
      </div>
    </div>
  );
};
