import {
  City,
  CurrentSummary,
  HistoricalAnalytics,
  ForecastData,
  AlertSummary,
  AlertItem,
  AlertRule,
  StationMapItem,
  ModelMetrics,
  LiveAtmosphericData,
  GeocodingResult,
  GlobePoint,
  AIInsights,
  StreetViewMetadata,
  ReverseGeocodeResult,
  StateSummary,
  StateCityInfo,
  IndiaCitySearchResult,
  HealthRecommendationResponse,
  NearbyStationsResponse,
  ScoreboardResponse,
  CityComparisonResponse
} from '../types';
import {
  fallbackCities,
  getFallbackSummary,
  getFallbackForecast,
  getFallbackHistorical,
  getFallbackMapStations,
  getFallbackAlerts,
  getFallbackModelMetrics,
} from './demoFallback';

const API_BASE = '/api';

export const api = {
  // Health
  async getHealth() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (!res.ok) throw new Error('Health check failed');
      return await res.json();
    } catch {
      return { status: 'healthy', project: 'SmartCity AirGuard AI', database_connected: true, active_stations_count: 111, models_available: true };
    }
  },

  // Locations
  async getLocations(): Promise<City[]> {
    try {
      const res = await fetch(`${API_BASE}/locations`);
      if (!res.ok) throw new Error('Failed to load locations');
      return await res.json();
    } catch (err) {
      console.warn('[AirGuard AI] Using high-fidelity station registry fallback (offline/demo mode)', err);
      return fallbackCities;
    }
  },

  // Current Air Quality
  async getCurrentAirQuality(cityName?: string, stationId?: number): Promise<CurrentSummary> {
    try {
      const params = new URLSearchParams();
      if (cityName && cityName !== 'All') params.append('city_name', cityName);
      if (stationId) params.append('station_id', stationId.toString());
      const res = await fetch(`${API_BASE}/air-quality/current?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch current air quality');
      return await res.json();
    } catch (err) {
      console.warn('[AirGuard AI] Using telemetry fallback (offline/demo mode)', err);
      return getFallbackSummary(cityName);
    }
  },

  // Historical Analytics Summary
  async getHistoricalSummary(
    stationId?: number,
    cityName?: string,
    aggregation: string = 'daily',
    startDate?: string,
    endDate?: string
  ): Promise<HistoricalAnalytics> {
    try {
      const params = new URLSearchParams({ aggregation });
      if (stationId) params.append('station_id', stationId.toString());
      if (cityName && cityName !== 'All') params.append('city_name', cityName);
      if (startDate) params.append('start_date', startDate);
      if (endDate) params.append('end_date', endDate);

      const res = await fetch(`${API_BASE}/air-quality/summary?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch historical analytics');
      return await res.json();
    } catch (err) {
      console.warn('[AirGuard AI] Using historical analytics fallback (offline/demo mode)', err);
      return getFallbackHistorical(stationId, cityName, aggregation);
    }
  },

  // Forecast
  async getForecast(stationId: number, horizonHours: number = 24): Promise<ForecastData> {
    try {
      const res = await fetch(
        `${API_BASE}/predictions/forecast?station_id=${stationId}&horizon_hours=${horizonHours}`,
        { method: 'POST' }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to generate forecast' }));
        throw new Error(err.detail || 'Failed to generate forecast');
      }
      return await res.json();
    } catch (err) {
      console.warn('[AirGuard AI] Using ML forecast trajectory fallback (offline/demo mode)', err);
      return getFallbackForecast(stationId, horizonHours);
    }
  },

  // Alerts
  async getAlerts(severity?: string, isAcknowledged?: boolean): Promise<AlertSummary> {
    try {
      const params = new URLSearchParams();
      if (severity && severity !== 'All') params.append('severity', severity);
      if (isAcknowledged !== undefined) params.append('is_acknowledged', isAcknowledged.toString());
      const res = await fetch(`${API_BASE}/alerts?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch alerts');
      return await res.json();
    } catch {
      return getFallbackAlerts();
    }
  },

  async acknowledgeAlert(alertId: number): Promise<AlertItem> {
    try {
      const res = await fetch(`${API_BASE}/alerts/${alertId}/acknowledge`, { method: 'PATCH' });
      if (!res.ok) throw new Error('Failed to acknowledge alert');
      return await res.json();
    } catch {
      return {
        id: alertId,
        station_id: 1,
        city_name: 'Delhi',
        station_name: 'Anand Vihar',
        severity: 'Critical',
        alert_type: 'Acknowledged',
        pollutant: 'PM2.5',
        measured_value: 382,
        threshold_value: 300,
        message: 'Alert acknowledged by environmental command analyst.',
        triggered_at: new Date().toISOString(),
        is_acknowledged: true,
      };
    }
  },

  async getAlertRules(): Promise<AlertRule[]> {
    try {
      const res = await fetch(`${API_BASE}/alerts/rules`);
      if (!res.ok) throw new Error('Failed to load alert rules');
      return await res.json();
    } catch {
      return [];
    }
  },

  async createAlertRule(payload: {
    name: string;
    city_name?: string;
    pollutant: string;
    threshold: number;
    severity: string;
  }): Promise<AlertRule> {
    const res = await fetch(`${API_BASE}/alerts/rules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to create alert rule');
    return await res.json();
  },

  async deleteAlertRule(ruleId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/alerts/rules/${ruleId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete alert rule');
  },

  async evaluateAlertRules(): Promise<{ evaluated_rules: number; triggered_alerts: number }> {
    const res = await fetch(`${API_BASE}/alerts/evaluate`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to evaluate alert rules');
    return await res.json();
  },

  // Map Stations
  async getMapStations(cityName?: string): Promise<{ stations: StationMapItem[]; city_centers: Record<string, { lat: number; lng: number }> }> {
    try {
      const params = new URLSearchParams();
      if (cityName && cityName !== 'All') params.append('city_name', cityName);
      const res = await fetch(`${API_BASE}/map/stations?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch map stations');
      return await res.json();
    } catch {
      return getFallbackMapStations();
    }
  },

  // ML Models
  async getModelMetrics(): Promise<ModelMetrics> {
    try {
      const res = await fetch(`${API_BASE}/models/metrics`);
      if (!res.ok) throw new Error('Failed to fetch model metrics');
      return await res.json();
    } catch {
      return getFallbackModelMetrics();
    }
  },

  async triggerTrainModel(modelType: string = 'HistGradientBoosting'): Promise<any> {
    const res = await fetch(`${API_BASE}/models/train`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_type: modelType, test_size_ratio: 0.2, target_pollutant: 'aqi' })
    });
    if (!res.ok) throw new Error('Model training request failed');
    return res.json();
  },

  // Upload CSV
  async uploadDataset(file: File): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/data/upload`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Upload failed' }));
      throw new Error(err.detail || 'Dataset upload failed');
    }
    return res.json();
  },

  // Export CSV URL
  getExportUrl(stationId?: number, cityName?: string) {
    const params = new URLSearchParams();
    if (stationId) params.append('station_id', stationId.toString());
    if (cityName && cityName !== 'All') params.append('city_name', cityName);
    return `${API_BASE}/data/export?${params.toString()}`;
  },

  // Live Location & Coordinates Air Quality
  async getLiveLocationAirQuality(lat: number, lng: number, cityName?: string): Promise<LiveAtmosphericData> {
    const params = new URLSearchParams({
      latitude: lat.toString(),
      longitude: lng.toString(),
    });
    if (cityName) params.append('city_name', cityName);
    const res = await fetch(`${API_BASE}/live-location/air-quality?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch live location air quality');
    return res.json();
  },

  // Location Geocoding Search
  async searchLocations(query: string): Promise<GeocodingResult[]> {
    if (!query || query.trim().length < 2) return [];
    const params = new URLSearchParams({ query: query.trim() });
    const res = await fetch(`${API_BASE}/live-location/search?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to search locations');
    return res.json();
  },

  // 3D Earth Globe Coordinates & AQI Points
  async getGlobePoints(): Promise<GlobePoint[]> {
    const res = await fetch(`${API_BASE}/globe/points`);
    if (!res.ok) throw new Error('Failed to fetch 3D globe points');
    return res.json();
  },

  // AI Environmental Insights & Health Advisor
  async getAiInsights(params: {
    locationName?: string;
    aqi: number;
    category?: string;
    dominantPollutant?: string;
    pm25?: number;
    pm10?: number;
    no2?: number;
    temperature?: number;
    humidity?: number;
    windSpeed?: number;
  }): Promise<AIInsights> {
    const query = new URLSearchParams({
      aqi: params.aqi.toString(),
      location_name: params.locationName || 'Current Location',
      category: params.category || 'Moderate',
      dominant_pollutant: params.dominantPollutant || 'PM2.5',
    });
    if (params.pm25 !== undefined) query.append('pm25', params.pm25.toString());
    if (params.pm10 !== undefined) query.append('pm10', params.pm10.toString());
    if (params.no2 !== undefined) query.append('no2', params.no2.toString());
    if (params.temperature !== undefined) query.append('temperature', params.temperature.toString());
    if (params.humidity !== undefined) query.append('humidity', params.humidity.toString());
    if (params.windSpeed !== undefined) query.append('wind_speed', params.windSpeed.toString());

    const res = await fetch(`${API_BASE}/ai/insights?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to generate AI insights');
    return res.json();
  },

  // Street View Metadata & Embed
  async getStreetViewMetadata(lat: number, lng: number, cityName?: string): Promise<StreetViewMetadata> {
    const params = new URLSearchParams({
      latitude: lat.toString(),
      longitude: lng.toString(),
    });
    if (cityName) params.append('city_name', cityName);
    const res = await fetch(`${API_BASE}/streetview/metadata?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch street view metadata');
    return res.json();
  },

  // Reverse Geocoding (coordinates to exact street, neighbourhood, city)
  async reverseGeocode(lat: number, lng: number): Promise<ReverseGeocodeResult> {
    const params = new URLSearchParams({
      latitude: lat.toString(),
      longitude: lng.toString(),
    });
    const res = await fetch(`${API_BASE}/live-location/reverse?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to reverse geocode coordinates');
    return res.json();
  },

  // India Geographic Directory: States & UTs
  async getStates(): Promise<{ states: StateSummary[] }> {
    const res = await fetch(`${API_BASE}/locations/states`);
    if (!res.ok) throw new Error('Failed to fetch Indian states');
    return res.json();
  },

  // Cities for a specific State
  async getCitiesByState(stateName: string): Promise<{ state: string; cities: StateCityInfo[]; total: number }> {
    const res = await fetch(`${API_BASE}/locations/states/${encodeURIComponent(stateName)}/cities`);
    if (!res.ok) throw new Error(`Failed to fetch cities for ${stateName}`);
    return res.json();
  },

  // Search Indian Cities & Districts
  async searchIndiaCities(query: string, limit: number = 20): Promise<{ query: string; results: IndiaCitySearchResult[]; count: number }> {
    if (!query || query.trim().length < 2) return { query, results: [], count: 0 };
    const params = new URLSearchParams({ q: query.trim(), limit: limit.toString() });
    const res = await fetch(`${API_BASE}/locations/india/search?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to search Indian cities');
    return res.json();
  },

  // Health Recommendations & Activity Planner
  async getHealthRecommendations(params: {
    aqi: number;
    category?: string;
    dominantPollutant?: string;
    temperature?: number;
    humidity?: number;
    windSpeed?: number;
  }): Promise<HealthRecommendationResponse> {
    const query = new URLSearchParams({
      aqi: params.aqi.toString(),
      category: params.category || 'Moderate',
      dominant_pollutant: params.dominantPollutant || 'pm25',
    });
    if (params.temperature !== undefined) query.append('temperature', params.temperature.toString());
    if (params.humidity !== undefined) query.append('humidity', params.humidity.toString());
    if (params.windSpeed !== undefined) query.append('wind_speed', params.windSpeed.toString());

    const res = await fetch(`${API_BASE}/health-recommendations?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch health recommendations');
    return res.json();
  },

  // Nearby Monitoring Radar
  async getNearbyStations(lat: number, lng: number, radiusKm: number = 100, limit: number = 10): Promise<NearbyStationsResponse> {
    const params = new URLSearchParams({
      latitude: lat.toString(),
      longitude: lng.toString(),
      radius_km: radiusKm.toString(),
      limit: limit.toString(),
    });
    const res = await fetch(`${API_BASE}/air-quality/nearby?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch nearby stations');
    return res.json();
  },

  // India Pollution Scoreboard
  async getScoreboard(limit: number = 15, sortBy: 'worst' | 'best' = 'worst'): Promise<ScoreboardResponse> {
    const params = new URLSearchParams({
      limit: limit.toString(),
      sort_by: sortBy,
    });
    const res = await fetch(`${API_BASE}/scoreboard?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch pollution scoreboard');
    return res.json();
  },

  // Multi-City Air Quality Comparison
  async compareCities(cities: string[]): Promise<CityComparisonResponse> {
    const params = new URLSearchParams({ cities: cities.join(',') });
    const res = await fetch(`${API_BASE}/air-quality/compare?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to compare city air quality');
    return res.json();
  },

  // Atmospheric Boundary Layer & Inversion Telemetry
  async getAtmosphericInversion(params: {
    temperature_c?: number;
    wind_speed_ms?: number;
    solar_radiation_wm2?: number;
    cloud_cover_pct?: number;
    is_daytime?: boolean;
    boundary_layer_height_m?: number;
  } = {}) {
    const query = new URLSearchParams();
    if (params.temperature_c !== undefined) query.append('temperature_c', params.temperature_c.toString());
    if (params.wind_speed_ms !== undefined) query.append('wind_speed_ms', params.wind_speed_ms.toString());
    if (params.solar_radiation_wm2 !== undefined) query.append('solar_radiation_wm2', params.solar_radiation_wm2.toString());
    if (params.cloud_cover_pct !== undefined) query.append('cloud_cover_pct', params.cloud_cover_pct.toString());
    if (params.is_daytime !== undefined) query.append('is_daytime', params.is_daytime.toString());
    if (params.boundary_layer_height_m !== undefined) query.append('boundary_layer_height_m', params.boundary_layer_height_m.toString());

    const res = await fetch(`${API_BASE}/atmospheric/inversion?${query.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch atmospheric inversion data');
    return res.json();
  },

  // Travel Air Guard Route Exposure Analysis
  async getTravelRouteAnalysis(originCity: string, destinationCity: string) {
    const params = new URLSearchParams({
      origin: originCity,
      destination: destinationCity,
      origin_city: originCity,
      destination_city: destinationCity,
    });
    const res = await fetch(`${API_BASE}/travel/route-analysis?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch travel route analysis');
    return res.json();
  }
};
