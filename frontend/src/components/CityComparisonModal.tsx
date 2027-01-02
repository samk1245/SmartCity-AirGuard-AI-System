import React, { useState, useEffect } from 'react';
import { X, ArrowRightLeft, MapPin, Thermometer, Droplets, RefreshCw } from 'lucide-react';
import { City, CityComparisonItem } from '../types';
import { api } from '../services/api';

interface CityComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  cities: City[];
  currentCity: string;
}

export const CityComparisonModal: React.FC<CityComparisonModalProps> = ({
  isOpen,
  onClose,
  cities,
  currentCity,
}) => {
  const [cityA, setCityA] = useState<string>(currentCity !== 'All' ? currentCity : 'Delhi');
  const [cityB, setCityB] = useState<string>('Mumbai');
  const [cityC, setCityC] = useState<string>('Bengaluru');
  const [items, setItems] = useState<CityComparisonItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    const list = [cityA, cityB, cityC].filter(Boolean);
    if (list.length === 0) return;
    let active = true;
    setLoading(true);
    api.compareCities(list)
      .then((res) => { if (active) setItems(res.comparison || []); })
      .catch(() => { if (active) setItems([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen, cityA, cityB, cityC]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="glass-panel border border-emerald-500/25 rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto animate-card-expand"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-emerald-500/15 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white tracking-tight">Quick City Air Quality Comparison</h2>
              <p className="text-xs text-slate-300">
                Live database readings across all six CPCB criteria pollutants
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl btn-cinematic-glass text-slate-300"
            aria-label="Close comparison modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
          {[
            { label: 'City 1', val: cityA, setter: setCityA, allowNone: false },
            { label: 'City 2', val: cityB, setter: setCityB, allowNone: false },
            { label: 'City 3 (Optional)', val: cityC, setter: setCityC, allowNone: true },
          ].map((sel) => (
            <div key={sel.label}>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">{sel.label}</label>
              <select
                value={sel.val}
                onChange={(e) => sel.setter(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs cursor-pointer"
              >
                {sel.allowNone && <option value="">None</option>}
                {cities.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({c.state})
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-emerald-500" />
            <span>Comparing station telemetry...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {items.map((item, idx) => (
              <div
                key={`${item.city}-${idx}`}
                className="glass-card rounded-2xl p-5 flex flex-col justify-between border border-emerald-500/20 space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 font-mono">
                      City #{idx + 1}
                    </span>
                    <MapPin className="w-4 h-4 text-emerald-500" />
                  </div>
                  <h3 className="text-xl font-black text-white">{item.city}</h3>
                  {item.available ? (
                    <>
                      <div className="mt-3 p-3 rounded-xl bg-forest-950/70 border border-emerald-500/15 flex items-baseline justify-between">
                        <div>
                          <span className="text-[10px] font-mono text-slate-400 block">AVG AQI</span>
                          <span className="text-3xl font-black text-white tabular-nums">{item.average_aqi}</span>
                        </div>
                        <span className="text-xs font-bold text-emerald-500">{item.category}</span>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs font-mono">
                        <div className="flex justify-between">
                          <span className="text-slate-400">PM2.5 / PM10</span>
                          <span className="text-white font-semibold">{item.avg_pm25 ?? '—'} / {item.avg_pm10 ?? '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">NO₂ / SO₂</span>
                          <span className="text-white font-semibold">{item.avg_no2 ?? '—'} / {item.avg_so2 ?? '—'}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">CO / O₃</span>
                          <span className="text-white font-semibold">{item.avg_co ?? '—'} / {item.avg_o3 ?? '—'}</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-amber-500 mt-3">{item.error || 'No continuous data'}</p>
                  )}
                </div>

                {item.available && (
                  <div className="pt-2 border-t border-emerald-500/15 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="flex items-center gap-1"><Thermometer className="w-3 h-3" /> {item.avg_temperature ?? '—'}°C</span>
                    <span className="flex items-center gap-1"><Droplets className="w-3 h-3" /> {item.avg_humidity ?? '—'}%</span>
                    <span>{item.station_count} stns</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button onClick={onClose} className="btn-cinematic-emerald px-6 py-2.5 rounded-xl text-xs font-bold">
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
