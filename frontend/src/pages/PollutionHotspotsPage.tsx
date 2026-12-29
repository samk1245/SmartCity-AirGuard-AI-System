import React, { useState, useEffect, useCallback } from 'react';
import {
  Flame,
  MapPin,
  Activity,
  ShieldAlert,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import { api } from '../services/api';
import { HotspotItem } from '../types';
import { AnimatedCounter } from '../components/AnimatedCounter';
import { AQIBadge } from '../components/AQIBadge';
import { playCyberClick } from '../utils/audioSystem';

interface PollutionHotspotsPageProps {
  onNavigateToMap?: (lat: number, lng: number) => void;
  onSelectCity?: (city: string) => void;
}

export const PollutionHotspotsPage: React.FC<PollutionHotspotsPageProps> = ({
  onNavigateToMap,
  onSelectCity,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [thresholdAqi, setThresholdAqi] = useState<number>(150);
  const [hotspots, setHotspots] = useState<HotspotItem[]>([]);
  const [totalHotspots, setTotalHotspots] = useState<number>(0);
  const [activeHotspot, setActiveHotspot] = useState<HotspotItem | null>(null);

  const loadHotspotData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getHotspots(thresholdAqi, 20);
      setHotspots(res.hotspots || []);
      setTotalHotspots(res.total_hotspots || 0);
      setActiveHotspot((prev) => {
        if (prev && res.hotspots.some((h) => h.station_id === prev.station_id)) {
          return res.hotspots.find((h) => h.station_id === prev.station_id) || null;
        }
        return res.hotspots[0] || null;
      });
    } catch (err: any) {
      setError(err.message || 'Failed to load hotspot telemetry from backend.');
      setHotspots([]);
      setActiveHotspot(null);
    } finally {
      setLoading(false);
    }
  }, [thresholdAqi]);

  useEffect(() => {
    loadHotspotData();
  }, [loadHotspotData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-semibold uppercase tracking-wider">
            <Flame className="w-3.5 h-3.5" />
            <span>Station Severity Ranking</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Pollution Hotspots
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Ranked directly from latest station observations in the database using composite severity score (AQI + weighted PM2.5 and PM10 exceedance).
          </p>
        </div>

        <button
          onClick={() => {
            playCyberClick();
            loadHotspotData();
          }}
          disabled={loading}
          className="self-start sm:self-auto px-4 py-2 rounded-xl btn-cinematic-glass text-xs flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Threshold Filter */}
      <div className="p-4 rounded-2xl glass-card border border-emerald-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-white">
          <Sliders className="w-4 h-4 text-emerald-500" />
          <span>Minimum AQI Threshold: <span className="font-mono text-rose-500">{thresholdAqi}</span></span>
        </div>
        <div className="flex items-center gap-3 flex-1 max-w-md">
          <span className="text-[10px] font-mono text-slate-400">50</span>
          <input
            type="range"
            min={50}
            max={400}
            step={10}
            value={thresholdAqi}
            onChange={(e) => setThresholdAqi(Number(e.target.value))}
            className="flex-1 accent-emerald-600 cursor-pointer"
          />
          <span className="text-[10px] font-mono text-slate-400">400</span>
        </div>
        <span className="text-xs font-mono text-slate-300">
          {totalHotspots} station{totalHotspots === 1 ? '' : 's'} matched
        </span>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && hotspots.length === 0 ? (
        <div className="p-12 rounded-2xl glass-panel border border-emerald-500/15 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="text-base font-bold text-white">No stations exceed AQI {thresholdAqi}</h3>
          <p className="text-xs text-slate-400">Lower the AQI threshold slider above to inspect more monitoring locations.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 p-5 rounded-2xl glass-panel border border-emerald-500/15 overflow-x-auto">
            <h2 className="text-sm font-bold text-white flex items-center gap-2 pb-3 border-b border-emerald-500/15">
              <ShieldAlert className="w-4 h-4 text-rose-500" />
              Ranked Hotspots ({hotspots.length})
            </h2>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">Scanning station observations...</div>
            ) : (
              <table className="w-full text-left text-xs mt-2">
                <thead>
                  <tr className="border-b border-emerald-500/15 text-slate-400 uppercase font-mono text-[10px]">
                    <th className="py-2.5 px-2">#</th>
                    <th className="py-2.5 px-2">Station</th>
                    <th className="py-2.5 px-2">State</th>
                    <th className="py-2.5 px-2 text-right">AQI</th>
                    <th className="py-2.5 px-2 text-right">PM2.5</th>
                    <th className="py-2.5 px-2 text-right">PM10</th>
                    <th className="py-2.5 px-2 text-right">Severity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-500/10">
                  {hotspots.map((item, idx) => (
                    <tr
                      key={item.station_id}
                      onClick={() => setActiveHotspot(item)}
                      className={`cursor-pointer transition-colors hover:bg-emerald-500/5 ${
                        activeHotspot?.station_id === item.station_id ? 'bg-rose-500/10' : ''
                      }`}
                    >
                      <td className="py-3 px-2 font-mono font-bold text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-2">
                        <div className="font-bold text-white">{item.station_name}</div>
                        <div className="text-[11px] text-slate-400">{item.city_name} • {item.station_code}</div>
                      </td>
                      <td className="py-3 px-2 text-slate-300">{item.state}</td>
                      <td className="py-3 px-2 text-right font-mono font-extrabold text-rose-500 tabular-nums">
                        {Math.round(item.aqi)}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-slate-300 tabular-nums">
                        {item.pm25 != null ? `${item.pm25}` : '—'}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-slate-300 tabular-nums">
                        {item.pm10 != null ? `${item.pm10}` : '—'}
                      </td>
                      <td className="py-3 px-2 text-right font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                        {item.severity_score}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="lg:col-span-4">
            {activeHotspot && (
              <div className="p-5 rounded-2xl glass-card border border-rose-500/30 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-rose-500">
                    Hotspot Detail
                  </span>
                  <AQIBadge category={activeHotspot.aqi_category} size="sm" showNumber={false} />
                </div>

                <div>
                  <h3 className="text-lg font-bold text-white">{activeHotspot.station_name}</h3>
                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-500" />
                    {activeHotspot.city_name}, {activeHotspot.state}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-forest-900/60 border border-emerald-500/15 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono text-slate-400 block">LATEST AQI</span>
                    <span className="text-3xl font-black text-rose-500 tabular-nums">
                      <AnimatedCounter value={activeHotspot.aqi} />
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-mono text-slate-400 block">SEVERITY SCORE</span>
                    <span className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono">
                      {activeHotspot.severity_score}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                  <div className="p-2.5 rounded-xl bg-forest-900/50 border border-emerald-500/10">
                    <span className="text-[10px] text-slate-400 block">PM2.5</span>
                    <span className="font-bold text-white">{activeHotspot.pm25 ?? '—'}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-forest-900/50 border border-emerald-500/10">
                    <span className="text-[10px] text-slate-400 block">PM10</span>
                    <span className="font-bold text-white">{activeHotspot.pm10 ?? '—'}</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-forest-900/50 border border-emerald-500/10">
                    <span className="text-[10px] text-slate-400 block">NO₂</span>
                    <span className="font-bold text-white">{activeHotspot.no2 ?? '—'}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-400 font-mono">
                  Observed: {new Date(activeHotspot.timestamp).toLocaleString('en-IN')}
                </p>

                <div className="flex flex-col gap-2">
                  {onSelectCity && (
                    <button
                      onClick={() => {
                        playCyberClick();
                        onSelectCity(activeHotspot.city_name);
                      }}
                      className="w-full btn-cinematic-emerald py-2.5 rounded-xl text-xs flex items-center justify-center gap-2"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Open {activeHotspot.city_name} Dashboard</span>
                    </button>
                  )}
                  {onNavigateToMap && (
                    <button
                      onClick={() => {
                        playCyberClick();
                        onNavigateToMap(activeHotspot.latitude, activeHotspot.longitude);
                      }}
                      className="w-full btn-cinematic-glass py-2.5 rounded-xl text-xs flex items-center justify-center gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Locate on Interactive Map</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default PollutionHotspotsPage;
