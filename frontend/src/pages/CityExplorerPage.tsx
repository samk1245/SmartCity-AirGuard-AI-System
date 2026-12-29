import React, { useState, useEffect } from 'react';
import {
  Search,
  MapPin,
  Building2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ChevronRight,
  Filter,
  BarChart2,
  Sparkles
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../services/api';
import { StateSummary, StateCityInfo, IndiaCitySearchResult, StateAnalyticsItem } from '../types';

interface CityExplorerPageProps {
  onSelectCity: (cityName: string) => void;
  onNavigateToMap: (lat: number, lng: number) => void;
  onNavigateToStreetView: (lat: number, lng: number, name: string) => void;
}

export const CityExplorerPage: React.FC<CityExplorerPageProps> = ({
  onSelectCity,
  onNavigateToMap,
  onNavigateToStreetView
}) => {
  const [states, setStates] = useState<StateSummary[]>([]);
  const [stateAnalytics, setStateAnalytics] = useState<StateAnalyticsItem[]>([]);
  const [selectedState, setSelectedState] = useState<string>('Delhi');
  const [stateCities, setStateCities] = useState<StateCityInfo[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<IndiaCitySearchResult[]>([]);
  const [loadingStates, setLoadingStates] = useState<boolean>(true);
  const [loadingCities, setLoadingCities] = useState<boolean>(false);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'monitored' | 'unmonitored'>('all');

  useEffect(() => {
    const fetchStates = async () => {
      try {
        setLoadingStates(true);
        const [res, saRes] = await Promise.all([
          api.getStates(),
          api.getStateAnalytics().catch(() => ({ states: [] })),
        ]);
        setStates(res.states);
        setStateAnalytics(saRes.states || []);
      } catch (err) {
        console.error('Failed to load Indian states:', err);
      } finally {
        setLoadingStates(false);
      }
    };
    fetchStates();
  }, []);

  useEffect(() => {
    if (!selectedState) return;
    const fetchCities = async () => {
      try {
        setLoadingCities(true);
        const res = await api.getCitiesByState(selectedState);
        setStateCities(res.cities);
      } catch (err) {
        console.error('Failed to load cities for state:', err);
      } finally {
        setLoadingCities(false);
      }
    };
    fetchCities();
  }, [selectedState]);

  const handleSearch = async (query: string) => {
    setSearchQuery(query);
    if (!query || query.trim().length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    setIsSearching(true);
    try {
      const res = await api.searchIndiaCities(query, 25);
      setSearchResults(res.results);
    } catch (err) {
      console.error('City search failed:', err);
    }
  };

  const filteredCities = stateCities.filter((c) => {
    if (activeFilter === 'monitored') return c.has_monitoring_station;
    if (activeFilter === 'unmonitored') return !c.has_monitoring_station;
    return true;
  });

  const selectedStateObj = states.find((s) => s.state === selectedState);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-forest-950 via-forest-900 to-emerald-950/40 border border-emerald-900/40 p-6 shadow-glow-emerald/10">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div>
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-1">
              <Building2 className="w-4 h-4 text-emerald-400" />
              National Geographic Directory
            </div>
            <h1 className="text-2xl lg:text-3xl font-extrabold text-white tracking-tight">
              India City & State Explorer
            </h1>
            <p className="text-sm text-forest-200 mt-1 max-w-2xl">
              Comprehensive environmental registry covering all 28 States and 8 Union Territories.
              Track continuous CAAQMS sensor deployments, urban centroids, and district telemetry coverage.
            </p>
          </div>

          <div className="flex items-center gap-3 relative z-10">
            <div className="px-4 py-2.5 rounded-xl bg-forest-900/90 border border-emerald-900/60 text-center">
              <span className="block text-xs text-forest-300 uppercase font-semibold">States & UTs</span>
              <span className="text-xl font-black text-emerald-400">36</span>
            </div>
            <div className="px-4 py-2.5 rounded-xl bg-forest-900/90 border border-emerald-900/60 text-center">
              <span className="block text-xs text-forest-300 uppercase font-semibold">Monitored Hubs</span>
              <span className="text-xl font-black text-mint-400">
                {states.reduce((s, st) => s + st.monitored_cities, 0) || '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Global Search Bar */}
        <div className="mt-6 relative z-10">
          <div className="relative flex items-center">
            <Search className="w-5 h-5 absolute left-4 text-forest-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder="Search across all Indian cities, districts, or states (e.g., Lucknow, Bengaluru, Pune)..."
              className="w-full pl-12 pr-4 py-3 bg-forest-950 border border-emerald-900/60 rounded-xl text-sm text-white placeholder:text-forest-400 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/40 transition-all shadow-inner"
            />
            {searchQuery && (
              <button
                onClick={() => handleSearch('')}
                className="absolute right-4 text-xs font-semibold text-forest-400 hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* State-wise Pollution Comparison Chart */}
      {stateAnalytics.length > 0 && (
        <div className="p-6 rounded-2xl glass-panel border border-emerald-500/20 space-y-3">
          <div>
            <h2 className="text-base font-bold text-white">State-Wise Air Quality Comparison</h2>
            <p className="text-xs text-slate-400">Average latest AQI across {stateAnalytics.length} monitored Indian states and Union Territories.</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stateAnalytics.slice(0, 14)}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(16,122,85,0.12)" />
                <XAxis dataKey="state" stroke="#64748b" fontSize={10} angle={-20} textAnchor="end" height={52} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip />
                <Bar dataKey="avg_aqi" name="Avg AQI" fill="#0F6E4A" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search Results Mode */}
      {isSearching && searchQuery.trim().length >= 2 ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-sm text-forest-300">
            <span>
              Search Results for <strong className="text-emerald-400">"{searchQuery}"</strong> ({searchResults.length} found)
            </span>
            <button
              onClick={() => {
                setSearchQuery('');
                setIsSearching(false);
              }}
              className="text-xs text-forest-300 hover:text-emerald-400 transition"
            >
              Back to State Browser
            </button>
          </div>

          {searchResults.length === 0 ? (
            <div className="p-12 text-center bg-forest-950/50 rounded-2xl border border-emerald-900/40">
              <AlertCircle className="w-8 h-8 text-forest-400 mx-auto mb-2" />
              <p className="text-forest-300 text-sm">No Indian cities or districts matched your search.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {searchResults.map((city, idx) => (
                <div
                  key={`${city.name}-${city.state}-${idx}`}
                  className="p-4 rounded-xl bg-forest-950/80 border border-emerald-900/40 hover:border-emerald-500/50 transition-all group flex flex-col justify-between shadow-lg"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-emerald-400 transition">
                          {city.name}
                        </h4>
                        <p className="text-xs text-forest-300">{city.state}</p>
                      </div>
                      {city.has_monitoring_station ? (
                        <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" /> CAAQMS
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-forest-900 text-forest-300 border border-emerald-900/40">
                          Satellite Modeled
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-emerald-900/40 flex items-center justify-between text-xs">
                    <button
                      onClick={() => onSelectCity(city.name)}
                      className="text-emerald-400 hover:text-mint-300 font-semibold flex items-center gap-1"
                    >
                      <BarChart2 className="w-3.5 h-3.5" /> View Dashboard
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onNavigateToMap(city.latitude, city.longitude)}
                        className="p-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-forest-300 hover:text-white border border-emerald-900/50 transition"
                        title="View on Map"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => onNavigateToStreetView(city.latitude, city.longitude, `${city.name}, ${city.state}`)}
                        className="p-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-forest-300 hover:text-white border border-emerald-900/50 transition"
                        title="Open Street View"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* State & City Dual Navigation View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: State Selection List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-forest-300">
                States & Union Territories ({states.length})
              </span>
            </div>

            <div className="max-h-[640px] overflow-y-auto space-y-1.5 pr-1">
              {loadingStates ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-12 bg-forest-900/60 rounded-xl animate-pulse border border-emerald-900/40" />
                ))
              ) : (
                states.map((st) => {
                  const isSelected = selectedState === st.state;
                  return (
                    <button
                      key={st.state}
                      onClick={() => setSelectedState(st.state)}
                      className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-left transition-all ${
                        isSelected
                          ? 'bg-forest-900 border border-emerald-500/40 text-emerald-300 shadow-glow-emerald/20 font-semibold'
                          : 'bg-forest-950/80 border border-emerald-900/40 text-forest-200 hover:bg-forest-900/60 hover:text-white'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <div className="text-sm font-semibold truncate">{st.state}</div>
                        <div className="text-[11px] text-forest-400 truncate">Cap: {st.capital}</div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-forest-950 text-forest-300 border border-emerald-900/40">
                          {st.monitored_cities}/{st.total_cities} stns
                        </span>
                        <ChevronRight className={`w-4 h-4 ${isSelected ? 'text-emerald-400' : 'text-forest-400'}`} />
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Cities in Selected State */}
          <div className="lg:col-span-8 space-y-4">
            {selectedStateObj && (
              <div className="p-5 rounded-2xl bg-forest-950/80 border border-emerald-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                    <span className="px-2 py-0.5 rounded bg-forest-900 border border-emerald-500/30 text-[10px] text-emerald-300">
                      {selectedStateObj.type}
                    </span>
                    <span>Capital: {selectedStateObj.capital}</span>
                  </div>
                  <h2 className="text-xl font-extrabold text-white mt-1">{selectedState}</h2>
                  <p className="text-xs text-forest-300 mt-0.5">
                    {selectedStateObj.monitored_cities} of {selectedStateObj.total_cities} documented cities have active CPCB CAAQMS air quality monitoring towers.
                  </p>
                </div>

                {/* Filter toggle */}
                <div className="flex items-center gap-1.5 bg-forest-950 p-1 rounded-xl border border-emerald-900/60 text-xs">
                  <button
                    onClick={() => setActiveFilter('all')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      activeFilter === 'all' ? 'bg-emerald-500 text-forest-950 font-bold shadow-glow-emerald/20' : 'text-forest-300 hover:text-white'
                    }`}
                  >
                    All ({stateCities.length})
                  </button>
                  <button
                    onClick={() => setActiveFilter('monitored')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      activeFilter === 'monitored' ? 'bg-mint-400 text-forest-950 font-bold shadow-glow-emerald/20' : 'text-forest-300 hover:text-white'
                    }`}
                  >
                    Monitored
                  </button>
                  <button
                    onClick={() => setActiveFilter('unmonitored')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      activeFilter === 'unmonitored' ? 'bg-forest-900 text-emerald-300 font-bold border border-emerald-900/50' : 'text-forest-300 hover:text-white'
                    }`}
                  >
                    Modeled
                  </button>
                </div>
              </div>
            )}

            {/* City Grid */}
            {loadingCities ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-32 bg-forest-900/60 rounded-xl animate-pulse border border-emerald-900/40" />
                ))}
              </div>
            ) : filteredCities.length === 0 ? (
              <div className="p-12 text-center bg-forest-950/50 rounded-2xl border border-emerald-900/40">
                <Filter className="w-8 h-8 text-forest-400 mx-auto mb-2" />
                <p className="text-forest-300 text-sm">No cities matched the active filter for {selectedState}.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCities.map((city) => (
                  <div
                    key={city.name}
                    className="p-4 rounded-xl bg-forest-950/80 border border-emerald-900/40 hover:border-emerald-500/40 transition-all flex flex-col justify-between group shadow-lg"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-base font-bold text-white group-hover:text-emerald-400 transition">
                            {city.name}
                          </h3>
                          <span className="text-xs text-forest-400">{selectedState}</span>
                        </div>
                        {city.has_monitoring_station ? (
                          <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                            <CheckCircle2 className="w-3 h-3" /> CAAQMS Online
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-forest-900 text-forest-300 border border-emerald-900/40">
                            Modeled Satellite
                          </span>
                        )}
                      </div>

                      <div className="mt-2 text-[11px] text-forest-300 flex items-center gap-3">
                        <span>Lat: {city.latitude.toFixed(2)}° N</span>
                        <span>Lng: {city.longitude.toFixed(2)}° E</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-emerald-900/40 flex items-center justify-between text-xs">
                      <button
                        onClick={() => onSelectCity(city.name)}
                        className="text-emerald-400 hover:text-mint-300 font-semibold flex items-center gap-1.5 transition"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Select for Analysis
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onNavigateToMap(city.latitude, city.longitude)}
                          className="p-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-forest-300 hover:text-white border border-emerald-900/50 transition"
                          title="Center on 2D GIS Map"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => onNavigateToStreetView(city.latitude, city.longitude, `${city.name}, ${selectedState}`)}
                          className="p-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 text-forest-300 hover:text-white border border-emerald-900/50 transition"
                          title="Open 360° Street View"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
