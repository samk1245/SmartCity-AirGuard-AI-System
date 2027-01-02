import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { ScoreboardItem } from '../types';

interface LiveAqiTickerProps {
  onSelectCity: (city: string) => void;
  selectedCity: string;
}

export const LiveAqiTicker: React.FC<LiveAqiTickerProps> = ({
  onSelectCity,
  selectedCity,
}) => {
  const [items, setItems] = useState<ScoreboardItem[]>([]);

  useEffect(() => {
    let active = true;
    api.getScoreboard(16, 'worst')
      .then((res) => {
        if (active && Array.isArray(res.scoreboard)) {
          setItems(res.scoreboard);
        }
      })
      .catch(() => {
        if (active) setItems([]);
      });
    return () => { active = false; };
  }, []);

  if (items.length === 0) return null;

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'Good':
        return 'text-emerald-500 bg-emerald-500/10 border-emerald-500/35';
      case 'Satisfactory':
        return 'text-lime-500 bg-lime-500/10 border-lime-500/35';
      case 'Moderate':
        return 'text-amber-500 bg-amber-500/10 border-amber-500/35';
      case 'Poor':
        return 'text-orange-500 bg-orange-500/10 border-orange-500/35';
      case 'Very Poor':
        return 'text-rose-500 bg-rose-500/10 border-rose-500/35';
      default:
        return 'text-red-500 bg-red-500/10 border-red-500/35';
    }
  };

  const tickerItems = [...items, ...items];

  return (
    <div className="relative w-full glass-panel border border-emerald-500/20 rounded-2xl overflow-hidden backdrop-blur-xl">
      <div className="flex items-center">
        <div className="z-20 bg-forest-950/95 pl-4 pr-5 py-2.5 flex items-center gap-2 shrink-0 border-r border-emerald-500/15">
          <span className="inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-mint-400 whitespace-nowrap font-mono">
            Station Feed
          </span>
        </div>

        <div className="flex overflow-hidden py-1.5 w-full">
          <div className="flex items-center gap-3 animate-ticker whitespace-nowrap">
            {tickerItems.map((item, index) => {
              const isSelected = selectedCity.toLowerCase() === item.city.toLowerCase();
              return (
                <button
                  key={`${item.city}-${index}`}
                  onClick={() => onSelectCity(item.city)}
                  className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                    isSelected
                      ? 'btn-cinematic-emerald border-emerald-400'
                      : 'bg-forest-950/80 hover:bg-forest-900/90 border-emerald-500/20 text-slate-300 hover:text-white'
                  }`}
                >
                  <span className={isSelected ? 'preserve-white' : 'text-white'}>{item.city}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold border ${
                      isSelected ? 'bg-black/25 text-white preserve-white border-white/25' : getCategoryColor(item.category)
                    }`}
                  >
                    {Math.round(item.average_aqi)} • {item.category}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
