import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Compass,
  Crosshair,
  RefreshCw,
  Sparkles,
  Flame,
  Search,
  Building2,
  Radio,
} from 'lucide-react';
import { StationMapItem, City, LiveAtmosphericData, ScoreboardItem } from '../types';
import { api } from '../services/api';
import { AQIBadge } from '../components/AQIBadge';
import { usePreferences } from '../context/PreferencesContext';
import { useToast } from '../context/ToastContext';

interface MapPageProps {
  cities: City[];
  selectedCity: string;
  focusCoord?: { lat: number; lng: number } | null;
  onSelectStationForForecast: (stationId: number) => void;
  onNavigateToStreetView?: (lat: number, lng: number, name: string) => void;
}

const MapCenterController: React.FC<{ center: [number, number]; zoom: number }> = ({
  center,
  zoom,
}) => {
  const map = useMap();
  useEffect(() => {
    map.setView(center, zoom, { animate: true });
  }, [center, zoom, map]);
  return null;
};

const MapClickListener: React.FC<{ onMapClick: (lat: number, lng: number) => void }> = ({
  onMapClick,
}) => {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
};

const getMetricValue = (st: StationMapItem, metric: 'aqi' | 'pm25' | 'pm10'): number => {
  if (metric === 'pm25') return st.pm25 ?? 0;
  if (metric === 'pm10') return st.pm10 ?? 0;
  return st.latest_aqi;
};

const getMetricColor = (value: number, metric: 'aqi' | 'pm25' | 'pm10') => {
  if (metric === 'pm25') {
    if (value <= 30) return '#10B981';
    if (value <= 60) return '#84CC16';
    if (value <= 90) return '#F59E0B';
    if (value <= 120) return '#F97316';
    return '#DC2626';
  }
  if (metric === 'pm10') {
    if (value <= 50) return '#10B981';
    if (value <= 100) return '#84CC16';
    if (value <= 250) return '#F59E0B';
    if (value <= 350) return '#F97316';
    return '#DC2626';
  }
  if (value <= 50) return '#10B981';
  if (value <= 100) return '#84CC16';
  if (value <= 200) return '#F59E0B';
  if (value <= 300) return '#F97316';
  if (value <= 400) return '#EF4444';
  return '#7F1D1D';
};

const createCustomMarker = (value: number, metric: 'aqi' | 'pm25' | 'pm10' = 'aqi', sizePx: number = 34) => {
  const color = getMetricColor(value, metric);
  const pulseClass = (metric === 'aqi' && value >= 250) || (metric === 'pm25' && value >= 120) || (metric === 'pm10' && value >= 250)
    ? 'aqi-marker-pulse'
    : '';
  const textColor = value > 250 || (metric === 'pm25' && value > 90) ? '#FFFFFF' : '#061A12';

  const html = `
    <div class="${pulseClass}" style="
      background-color: ${color};
      color: ${textColor};
      width: ${sizePx}px;
      height: ${sizePx}px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 11px;
      box-shadow: 0 3px 10px rgba(0,0,0,0.38);
      border: 2px solid #ffffff;
      cursor: pointer;
    ">
      ${Math.round(value)}
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-aqi-marker',
    iconSize: [sizePx, sizePx],
    iconAnchor: [sizePx / 2, sizePx / 2],
    popupAnchor: [0, -sizePx / 2],
  });
};

const createPinMarker = () => {
  const html = `
    <div style="
      background-color: #10B981;
      width: 30px;
      height: 30px;
      border-radius: 50% 50% 50% 0;
      transform: rotate(-45deg);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 10px rgba(0,0,0,0.5);
      border: 2px solid #ffffff;
    ">
      <div style="transform: rotate(45deg); font-weight: 900; font-size: 11px; color: #ffffff;">★</div>
    </div>
  `;

  return L.divIcon({
    html,
    className: 'custom-pin-marker',
    iconSize: [30, 30],
    iconAnchor: [15, 30],
  });
};

export const MapPage: React.FC<MapPageProps> = ({
  cities,
  selectedCity,
  focusCoord,
  onSelectStationForForecast,
  onNavigateToStreetView,
}) => {
  const { prefs } = usePreferences();
  const toast = useToast();

  const [stations, setStations] = useState<StationMapItem[]>([]);
  const [cityScores, setCityScores] = useState<ScoreboardItem[]>([]);
  const [cityCenters, setCityCenters] = useState<Record<string, { lat: number; lng: number }>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedStation, setSelectedStation] = useState<StationMapItem | null>(null);
  const [selectedCityCluster, setSelectedCityCluster] = useState<ScoreboardItem | null>(null);

  const [clickedCoord, setClickedCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [clickedAtmosphere, setClickedAtmosphere] = useState<LiveAtmosphericData | null>(null);
  const [loadingClicked, setLoadingClicked] = useState<boolean>(false);

  const [viewGranularity, setViewGranularity] = useState<'stations' | 'cities'>('stations');
  const [tileLayer, setTileLayer] = useState<'dark' | 'satellite' | 'streets'>(
    prefs.colorMode === 'dark' ? 'dark' : 'streets'
  );
  const [aqiCategoryFilter, setAqiCategoryFilter] = useState<string>('All');
  const [metricFilter, setMetricFilter] = useState<'aqi' | 'pm25' | 'pm10'>('aqi');
  const [stateFilter, setStateFilter] = useState<string>('All');
  const [layerHeatmap, setLayerHeatmap] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const tileUrls = {
    dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    streets: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  };

  const cityStateMap = useMemo(
    () =>
      cities.reduce<Record<string, string>>((acc, c) => {
        acc[c.name] = c.state;
        return acc;
      }, {}),
    [cities]
  );

  const availableStates = useMemo(
    () => Array.from(new Set(cities.map((c) => c.state))).sort(),
    [cities]
  );

  const filteredStations = useMemo(
    () =>
      stations.filter((st) => {
        if (stateFilter !== 'All' && cityStateMap[st.city] !== stateFilter) return false;
        if (aqiCategoryFilter === 'All') return true;
        if (aqiCategoryFilter === 'Hotspots') return st.latest_aqi >= 200;
        return st.category === aqiCategoryFilter;
      }),
    [stations, stateFilter, cityStateMap, aqiCategoryFilter]
  );

  const filteredCities = useMemo(
    () =>
      cityScores.filter((c) => {
        if (stateFilter !== 'All' && c.state !== stateFilter) return false;
        if (aqiCategoryFilter === 'All') return true;
        if (aqiCategoryFilter === 'Hotspots') return c.average_aqi >= 200;
        return c.category === aqiCategoryFilter;
      }),
    [cityScores, stateFilter, aqiCategoryFilter]
  );

  const [currentCenter, setCurrentCenter] = useState<[number, number]>([22.5937, 78.9629]);
  const [zoomLevel, setZoomLevel] = useState<number>(selectedCity === 'All' ? 5 : 11);

  useEffect(() => {
    if (focusCoord) {
      setCurrentCenter([focusCoord.lat, focusCoord.lng]);
      setZoomLevel(12);
    } else if (selectedCity !== 'All') {
      const cObj = cities.find((c) => c.name === selectedCity);
      const center = cityCenters[selectedCity] || (cObj ? { lat: cObj.latitude, lng: cObj.longitude } : null);
      if (center) {
        setCurrentCenter([center.lat, center.lng]);
        setZoomLevel(11);
      }
    } else {
      setCurrentCenter([22.5937, 78.9629]);
      setZoomLevel(5);
    }
  }, [selectedCity, focusCoord, cities, cityCenters]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.getMapStations(selectedCity !== 'All' ? selectedCity : undefined),
      api.getScoreboard(50, 'worst').catch(() => ({ scoreboard: [] })),
    ])
      .then(([mapData, sbRes]) => {
        if (!active) return;
        setStations(mapData.stations);
        setCityCenters(mapData.city_centers || {});
        setCityScores(sbRes.scoreboard || []);
        if (mapData.stations.length > 0) setSelectedStation(mapData.stations[0]);
      })
      .catch((err) => {
        if (active) toast.error('Map load failed', err.message || 'Unable to load station coordinates.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [selectedCity, toast]);

  const handleMapClick = async (lat: number, lng: number) => {
    setClickedCoord({ lat, lng });
    setSelectedStation(null);
    setSelectedCityCluster(null);
    try {
      setLoadingClicked(true);
      const atm = await api.getLiveLocationAirQuality(lat, lng, 'Pinned Map Coordinate');
      setClickedAtmosphere(atm);
    } catch (err: any) {
      toast.error('Coordinate lookup failed', err.message || 'Unable to reach Open-Meteo.');
    } finally {
      setLoadingClicked(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      toast.warning('Geolocation unavailable', 'Your browser does not support GPS access.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setCurrentCenter([latitude, longitude]);
        setZoomLevel(12);
        handleMapClick(latitude, longitude);
      },
      (err) => {
        toast.warning('GPS unavailable', err.message);
      }
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const matchCity = cities.find((c) => c.name.toLowerCase().includes(searchQuery.toLowerCase()));
    if (matchCity) {
      setCurrentCenter([matchCity.latitude, matchCity.longitude]);
      setZoomLevel(11);
      return;
    }
    const matchStation = stations.find((s) => s.name.toLowerCase().includes(searchQuery.toLowerCase()));
    if (matchStation) {
      setCurrentCenter([matchStation.latitude, matchStation.longitude]);
      setZoomLevel(13);
      setSelectedStation(matchStation);
      setViewGranularity('stations');
    } else {
      toast.info('No match found', `No monitored city or station matched "${searchQuery}".`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl glass-panel border border-emerald-500/20">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
            <MapPin className="w-3.5 h-3.5" />
            <span>Interactive India Air Intelligence GIS</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Geospatial Pollution Map &amp; Hotspots
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl">
            Switch between city-wise and station-level AQI/PM2.5/PM10 markers, heatmap radius overlays, or click anywhere on the map for live Open-Meteo coordinate readings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-3.5 h-3.5 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search station or city..."
              className="glass-input pl-8 pr-3 py-1.5 rounded-xl text-xs w-48 sm:w-56"
            />
          </form>

          <button onClick={handleLocateMe} className="btn-cinematic-emerald px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Locate Me</span>
          </button>
        </div>
      </div>

      {/* Controls Strip */}
      <div className="p-3.5 rounded-2xl glass-card border border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-forest-950/80 border border-emerald-500/20 rounded-xl p-1 text-xs">
            <button
              onClick={() => setViewGranularity('stations')}
              className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 ${
                viewGranularity === 'stations' ? 'btn-cinematic-emerald' : 'text-slate-300'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              Stations ({filteredStations.length})
            </button>
            <button
              onClick={() => setViewGranularity('cities')}
              className={`px-3 py-1 rounded-lg font-semibold flex items-center gap-1.5 ${
                viewGranularity === 'cities' ? 'btn-cinematic-emerald' : 'text-slate-300'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Cities ({filteredCities.length})
            </button>
          </div>

          <button
            onClick={() => setLayerHeatmap((p) => !p)}
            className={`px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 border ${
              layerHeatmap ? 'bg-orange-500/15 text-orange-500 border-orange-500/35' : 'btn-cinematic-glass'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Pollution Heatmap</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {viewGranularity === 'stations' && (
            <div className="flex items-center bg-forest-950/80 border border-emerald-500/20 rounded-xl p-1 text-xs font-mono">
              {([
                { id: 'aqi', label: 'AQI' },
                { id: 'pm25', label: 'PM2.5' },
                { id: 'pm10', label: 'PM10' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMetricFilter(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    metricFilter === m.id ? 'btn-cinematic-emerald' : 'text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}

          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl glass-input text-xs font-medium cursor-pointer"
          >
            <option value="All">All States</option>
            {availableStates.map((stName) => (
              <option key={stName} value={stName}>{stName}</option>
            ))}
          </select>

          <select
            value={aqiCategoryFilter}
            onChange={(e) => setAqiCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl glass-input text-xs font-medium cursor-pointer"
          >
            <option value="All">All Categories</option>
            <option value="Hotspots">Hotspots (AQI ≥ 200)</option>
            <option value="Good">Good (0–50)</option>
            <option value="Satisfactory">Satisfactory (51–100)</option>
            <option value="Moderate">Moderate (101–200)</option>
            <option value="Poor">Poor (201–300)</option>
            <option value="Very Poor">Very Poor (301–400)</option>
            <option value="Severe">Severe (&gt; 400)</option>
          </select>

          <div className="flex items-center bg-forest-950/80 border border-emerald-500/20 rounded-xl p-1 text-xs font-mono">
            {(['dark', 'satellite', 'streets'] as const).map((tl) => (
              <button
                key={tl}
                onClick={() => setTileLayer(tl)}
                className={`px-2.5 py-1 rounded-lg capitalize font-medium ${
                  tileLayer === tl ? 'btn-cinematic-emerald' : 'text-slate-300'
                }`}
              >
                {tl === 'dark' ? 'Dark' : tl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Map + Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 lg:h-[640px]">
        <div className="lg:col-span-3 h-[440px] lg:h-full rounded-3xl overflow-hidden border border-emerald-500/25 relative glass-panel">
          {loading && (
            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm z-20 flex items-center justify-center text-white text-xs font-semibold gap-2 font-mono">
              <RefreshCw className="w-4 h-4 animate-spin text-emerald-400" />
              <span>Loading GIS coordinates...</span>
            </div>
          )}

          <MapContainer center={currentCenter} zoom={zoomLevel} scrollWheelZoom={true} style={{ width: '100%', height: '100%' }}>
            <MapCenterController center={currentCenter} zoom={zoomLevel} />
            <MapClickListener onMapClick={handleMapClick} />

            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url={tileUrls[tileLayer]}
            />

            {layerHeatmap &&
              (viewGranularity === 'stations'
                ? filteredStations.map((st) => {
                    const val = getMetricValue(st, metricFilter);
                    const clr = getMetricColor(val, metricFilter);
                    return (
                      <Circle
                        key={`heat-${st.id}`}
                        center={[st.latitude, st.longitude]}
                        radius={st.latest_aqi > 250 ? 6500 : 3800}
                        pathOptions={{ color: clr, fillColor: clr, fillOpacity: st.latest_aqi > 250 ? 0.25 : 0.16, stroke: false }}
                      />
                    );
                  })
                : filteredCities.map((c) => {
                    const clr = getMetricColor(c.average_aqi, 'aqi');
                    return (
                      <Circle
                        key={`cheat-${c.city}`}
                        center={[c.latitude, c.longitude]}
                        radius={22000}
                        pathOptions={{ color: clr, fillColor: clr, fillOpacity: 0.22, stroke: false }}
                      />
                    );
                  }))}

            {viewGranularity === 'stations' &&
              filteredStations.map((st) => (
                <Marker
                  key={`${st.id}-${metricFilter}`}
                  position={[st.latitude, st.longitude]}
                  icon={createCustomMarker(getMetricValue(st, metricFilter), metricFilter, 34)}
                  eventHandlers={{
                    click: () => {
                      setSelectedStation(st);
                      setSelectedCityCluster(null);
                      setClickedCoord(null);
                      setClickedAtmosphere(null);
                    },
                  }}
                >
                  <Popup>
                    <div className="p-3 min-w-[190px]">
                      <div className="font-bold text-sm">{st.name}</div>
                      <div className="text-xs opacity-75 mb-1.5">{st.city}</div>
                      <div className="text-xs font-mono space-y-0.5">
                        <div>AQI: <strong>{Math.round(st.latest_aqi)}</strong> ({st.category})</div>
                        <div>PM2.5: {st.pm25 ?? '—'} µg/m³</div>
                        <div>PM10: {st.pm10 ?? '—'} µg/m³</div>
                        <div>NO₂: {st.no2 ?? '—'} µg/m³</div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {viewGranularity === 'cities' &&
              filteredCities.map((c) => (
                <Marker
                  key={`city-${c.city}`}
                  position={[c.latitude, c.longitude]}
                  icon={createCustomMarker(c.average_aqi, 'aqi', 40)}
                  eventHandlers={{
                    click: () => {
                      setSelectedCityCluster(c);
                      setSelectedStation(null);
                      setClickedCoord(null);
                      setClickedAtmosphere(null);
                    },
                  }}
                >
                  <Popup>
                    <div className="p-3 min-w-[180px]">
                      <div className="font-bold text-sm">{c.city}, {c.state}</div>
                      <div className="text-xs font-mono mt-1 space-y-0.5">
                        <div>Composite AQI: <strong>{c.average_aqi}</strong> ({c.category})</div>
                        <div>Stations: {c.station_count}</div>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}

            {clickedCoord && (
              <Marker position={[clickedCoord.lat, clickedCoord.lng]} icon={createPinMarker()}>
                <Popup>
                  <div className="p-2 text-xs font-bold font-mono">
                    {clickedCoord.lat.toFixed(4)}°N, {clickedCoord.lng.toFixed(4)}°E
                  </div>
                </Popup>
              </Marker>
            )}
          </MapContainer>

          <div className="absolute bottom-4 left-4 z-[400] p-2.5 rounded-2xl glass-panel text-[10px] font-medium space-y-1 hidden md:block">
            <span className="font-mono font-bold text-white block uppercase">CPCB AQI Scale</span>
            <div className="flex items-center gap-3 text-slate-300">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> 0–50 Good</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#84CC16]" /> 51–100 Sat</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> 101–200 Mod</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" /> 201–300 Poor</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" /> 301–400 VPoor</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#7F1D1D]" /> 401+ Sev</span>
            </div>
          </div>
        </div>

        {/* Drawer */}
        <div className="glass-panel rounded-3xl p-5 pb-20 flex flex-col justify-between overflow-y-auto">
          {selectedStation && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-500">
                  Station Telemetry (Baseline)
                </span>
                <h3 className="text-base font-extrabold text-white mt-1">{selectedStation.name}</h3>
                <p className="text-xs text-slate-400">
                  {selectedStation.city} • Code: {selectedStation.code}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-forest-950/75 border border-emerald-500/20 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400 block font-mono">Latest AQI</span>
                  <div className="text-3xl font-black text-white">{Math.round(selectedStation.latest_aqi)}</div>
                </div>
                <AQIBadge category={selectedStation.category} aqi={selectedStation.latest_aqi} size="md" />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="bg-forest-900/50 p-2.5 rounded-xl border border-emerald-500/15">
                  <span className="text-slate-400 text-[10px]">PM2.5</span>
                  <div className="font-bold text-white text-sm">{selectedStation.pm25 ?? '—'} µg/m³</div>
                </div>
                <div className="bg-forest-900/50 p-2.5 rounded-xl border border-emerald-500/15">
                  <span className="text-slate-400 text-[10px]">PM10</span>
                  <div className="font-bold text-white text-sm">{selectedStation.pm10 ?? '—'} µg/m³</div>
                </div>
                <div className="bg-forest-900/50 p-2.5 rounded-xl border border-emerald-500/15">
                  <span className="text-slate-400 text-[10px]">NO₂</span>
                  <div className="font-bold text-white text-sm">{selectedStation.no2 ?? '—'} µg/m³</div>
                </div>
                <div className="bg-forest-900/50 p-2.5 rounded-xl border border-emerald-500/15">
                  <span className="text-slate-400 text-[10px]">Dominant</span>
                  <div className="font-bold text-emerald-500 text-sm uppercase">{selectedStation.dominant_pollutant}</div>
                </div>
              </div>

              <div className="text-[11px] text-slate-400 pt-2 border-t border-emerald-500/15 font-mono">
                GPS: {selectedStation.latitude.toFixed(4)}°N, {selectedStation.longitude.toFixed(4)}°E
              </div>

              <div className="space-y-2 pt-2">
                <button
                  onClick={() => onSelectStationForForecast(selectedStation.id)}
                  className="w-full btn-cinematic-emerald py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Run ML Forecast</span>
                </button>
                {onNavigateToStreetView && (
                  <button
                    onClick={() =>
                      onNavigateToStreetView(
                        selectedStation.latitude,
                        selectedStation.longitude,
                        `${selectedStation.name}, ${selectedStation.city}`
                      )
                    }
                    className="w-full btn-cinematic-glass py-2.5 rounded-xl text-xs flex items-center justify-center gap-2"
                  >
                    <Compass className="w-3.5 h-3.5 text-cyan-500" />
                    <span>360° Street View</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {selectedCityCluster && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-500">
                  City Aggregate
                </span>
                <h3 className="text-lg font-extrabold text-white mt-1">{selectedCityCluster.city}</h3>
                <p className="text-xs text-slate-400">{selectedCityCluster.state}</p>
              </div>
              <div className="p-4 rounded-2xl bg-forest-950/75 border border-emerald-500/20 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-400 block font-mono">Composite AQI</span>
                  <div className="text-3xl font-black text-white">{selectedCityCluster.average_aqi}</div>
                </div>
                <AQIBadge category={selectedCityCluster.category} size="md" showNumber={false} />
              </div>
              <p className="text-xs text-slate-300 font-mono">
                Reporting stations: {selectedCityCluster.station_count}
              </p>
              <button
                onClick={() => {
                  setViewGranularity('stations');
                  setCurrentCenter([selectedCityCluster.latitude, selectedCityCluster.longitude]);
                  setZoomLevel(11);
                }}
                className="w-full btn-cinematic-emerald py-2.5 rounded-xl text-xs font-bold"
              >
                Zoom to Stations in {selectedCityCluster.city}
              </button>
            </div>
          )}

          {clickedCoord && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-500">
                  Live Open-Meteo Coordinate Query
                </span>
                <h3 className="text-base font-bold text-white mt-1">
                  {clickedAtmosphere?.location.city || 'Custom Pin'}
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  {clickedCoord.lat.toFixed(4)}°N, {clickedCoord.lng.toFixed(4)}°E
                </p>
              </div>

              {loadingClicked ? (
                <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-cyan-500" />
                  <span>Querying Open-Meteo...</span>
                </div>
              ) : clickedAtmosphere ? (
                <>
                  <div className="p-4 rounded-2xl bg-forest-950/75 border border-emerald-500/20 flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-400 font-mono">Live Modeled AQI</div>
                      <div className="text-3xl font-black text-white">{clickedAtmosphere.air_quality.aqi}</div>
                    </div>
                    <AQIBadge category={clickedAtmosphere.air_quality.category} size="md" showNumber={false} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="bg-forest-900/50 p-2 rounded-xl border border-emerald-500/15">
                      <span className="text-slate-400 text-[10px]">PM2.5</span>
                      <div className="font-bold text-white">{clickedAtmosphere.air_quality.pm25 ?? '—'} µg/m³</div>
                    </div>
                    <div className="bg-forest-900/50 p-2 rounded-xl border border-emerald-500/15">
                      <span className="text-slate-400 text-[10px]">PM10</span>
                      <div className="font-bold text-white">{clickedAtmosphere.air_quality.pm10 ?? '—'} µg/m³</div>
                    </div>
                  </div>
                  {onNavigateToStreetView && (
                    <button
                      onClick={() => onNavigateToStreetView(clickedCoord.lat, clickedCoord.lng, clickedAtmosphere.location.city)}
                      className="w-full btn-cinematic-emerald py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>Open 360° Street View</span>
                    </button>
                  )}
                </>
              ) : null}
            </div>
          )}

          {!selectedStation && !selectedCityCluster && !clickedCoord && (
            <div className="text-center py-16 text-slate-400 text-xs space-y-2">
              <MapPin className="w-8 h-8 text-slate-500 mx-auto" />
              <p>Click any station or city marker, or click anywhere on the map for live Open-Meteo telemetry.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
