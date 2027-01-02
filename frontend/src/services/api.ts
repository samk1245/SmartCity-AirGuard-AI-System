import {
  City,
  CurrentSummary,
  HistoricalAnalytics,
  ForecastData,
  AlertSummary,
  AlertItem,
  AlertRule,
  NotificationStatus,
  StationMapItem,
  ModelMetrics,
  ModelVersionItem,
  PredictionAuditResponse,
  HotspotItem,
  StateAnalyticsItem,
  CityComparisonHistoryResponse,
  BacktestResponse,
  AnomalyResponse,
  ZoneInsightsResponse,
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

const API_BASE = '/api';

const TOKEN_STORAGE_KEY = 'airguard_access_token';

export const getStoredToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
};

export const setStoredToken = (token: string | null): void => {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
};

const authHeaders = (): HeadersInit => {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const api = {
  // Health
  async getHealth() {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) throw new Error(`Health check failed (${res.status})`);
    return await res.json();
  },

  // Locations
  async getLocations(): Promise<City[]> {
    const res = await fetch(`${API_BASE}/locations`);
    if (!res.ok) throw new Error(`Failed to load locations (${res.status})`);
    return await res.json();
  },

  // Current Air Quality
  async getCurrentAirQuality(cityName?: string, stationId?: number): Promise<CurrentSummary> {
    const params = new URLSearchParams();
    if (cityName && cityName !== 'All') params.append('city_name', cityName);
    if (stationId) params.append('station_id', stationId.toString());
    const res = await fetch(`${API_BASE}/air-quality/current?${params.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to fetch current air quality' }));
      throw new Error(err.detail || `Request failed (${res.status})`);
    }
    return await res.json();
  },

  // Historical Analytics Summary
  async getHistoricalSummary(
    stationId?: number,
    cityName?: string,
    aggregation: string = 'daily',
    startDate?: string,
    endDate?: string
  ): Promise<HistoricalAnalytics> {
    const params = new URLSearchParams({ aggregation });
    if (stationId) params.append('station_id', stationId.toString());
    if (cityName && cityName !== 'All') params.append('city_name', cityName);
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);

    const res = await fetch(`${API_BASE}/air-quality/summary?${params.toString()}`);
    if (!res.ok) throw new Error(`Failed to fetch historical analytics (${res.status})`);
    return await res.json();
  },

  // Forecast
  async getForecast(stationId: number, horizonHours: number = 24): Promise<ForecastData> {
    const res = await fetch(
      `${API_BASE}/predictions/forecast?station_id=${stationId}&horizon_hours=${horizonHours}`,
      { method: 'POST' }
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to generate forecast' }));
      throw new Error(err.detail || `Failed to generate forecast (${res.status})`);
    }
    return await res.json();
  },

  // Forecast Audit & Station Backtest (Actual vs Predicted)
  async getPredictionAudit(stationId: number, limit: number = 48): Promise<PredictionAuditResponse> {
    const res = await fetch(`${API_BASE}/predictions/audit?station_id=${stationId}&limit=${limit}`);
    if (!res.ok) throw new Error(`Failed to audit predictions (${res.status})`);
    return await res.json();
  },

  async getPredictionBacktest(stationId: number, hours: number = 72): Promise<BacktestResponse> {
    const res = await fetch(`${API_BASE}/predictions/backtest?station_id=${stationId}&hours=${hours}`);
    if (!res.ok) throw new Error(`Failed to run station backtest (${res.status})`);
    return await res.json();
  },

  async getModelComparison(): Promise<{
    active_version: string;
    active_model: string;
    cv_metrics: any;
    models: Array<{
      model_name: string;
      mae: number;
      rmse: number;
      r2: number;
      mape_percent: number;
      fit_time_sec: number;
      train_rows_used: number;
    }>;
    pollutant_metrics: Record<string, any>;
  }> {
    const res = await fetch(`${API_BASE}/models/comparison`);
    if (!res.ok) throw new Error(`Failed to fetch model comparison (${res.status})`);
    return await res.json();
  },

  async getAnomalies(params?: {
    cityName?: string;
    stationId?: number;
    startDate?: string;
    endDate?: string;
    zThreshold?: number;
    limit?: number;
  }): Promise<AnomalyResponse> {
    const q = new URLSearchParams();
    if (params?.cityName && params.cityName !== 'All') q.append('city_name', params.cityName);
    if (params?.stationId) q.append('station_id', params.stationId.toString());
    if (params?.startDate) q.append('start_date', params.startDate);
    if (params?.endDate) q.append('end_date', params.endDate);
    if (params?.zThreshold) q.append('z_threshold', params.zThreshold.toString());
    if (params?.limit) q.append('limit', params.limit.toString());
    const res = await fetch(`${API_BASE}/analytics/anomalies?${q.toString()}`);
    if (!res.ok) throw new Error(`Failed to detect pollution anomalies (${res.status})`);
    return await res.json();
  },

  async getZoneInsights(cityName?: string): Promise<ZoneInsightsResponse> {
    const q = new URLSearchParams();
    if (cityName && cityName !== 'All') q.append('city_name', cityName);
    const res = await fetch(`${API_BASE}/analytics/zone-insights?${q.toString()}`);
    if (!res.ok) throw new Error(`Failed to fetch zone insights (${res.status})`);
    return await res.json();
  },

  async getLiveCityAtmospheric(cityName: string): Promise<LiveAtmosphericData> {
    const q = new URLSearchParams({ city_name: cityName });
    const res = await fetch(`${API_BASE}/air-quality/live-city?${q.toString()}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Live API sync failed' }));
      throw new Error(err.detail || `Live API sync failed (${res.status})`);
    }
    return await res.json();
  },

  // Alerts
  async getAlerts(
    severity?: string,
    isAcknowledged?: boolean,
    isRead?: boolean,
    includeDismissed: boolean = false
  ): Promise<AlertSummary> {
    const params = new URLSearchParams();
    if (severity && severity !== 'All') params.append('severity', severity);
    if (isAcknowledged !== undefined) params.append('is_acknowledged', isAcknowledged.toString());
    if (isRead !== undefined) params.append('is_read', isRead.toString());
    if (includeDismissed) params.append('include_dismissed', 'true');
    const res = await fetch(`${API_BASE}/alerts?${params.toString()}`);
    if (!res.ok) throw new Error(`Failed to fetch alerts (${res.status})`);
    return await res.json();
  },

  async acknowledgeAlert(alertId: number): Promise<AlertItem> {
    const res = await fetch(`${API_BASE}/alerts/${alertId}/acknowledge`, { method: 'PATCH' });
    if (!res.ok) throw new Error(`Failed to acknowledge alert (${res.status})`);
    return await res.json();
  },

  async markAlertRead(alertId: number): Promise<AlertItem> {
    const res = await fetch(`${API_BASE}/alerts/${alertId}/read`, { method: 'PATCH' });
    if (!res.ok) throw new Error(`Failed to mark alert read (${res.status})`);
    return await res.json();
  },

  async dismissAlert(alertId: number): Promise<AlertItem> {
    const res = await fetch(`${API_BASE}/alerts/${alertId}/dismiss`, { method: 'PATCH' });
    if (!res.ok) throw new Error(`Failed to dismiss alert (${res.status})`);
    return await res.json();
  },

  async markAllAlertsRead(): Promise<{ marked_read: number }> {
    const res = await fetch(`${API_BASE}/alerts/mark-all-read`, { method: 'POST' });
    if (!res.ok) throw new Error(`Failed to mark all alerts read (${res.status})`);
    return await res.json();
  },

  async getNotificationStatus(): Promise<NotificationStatus> {
    const res = await fetch(`${API_BASE}/alerts/notification-status`);
    if (!res.ok) throw new Error(`Failed to fetch notification status (${res.status})`);
    return await res.json();
  },

  async getAlertRules(): Promise<AlertRule[]> {
    const res = await fetch(`${API_BASE}/alerts/rules`);
    if (!res.ok) throw new Error(`Failed to load alert rules (${res.status})`);
    return await res.json();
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
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to create alert rule' }));
      throw new Error(err.detail || 'Failed to create alert rule');
    }
    return await res.json();
  },

  async deleteAlertRule(ruleId: number): Promise<void> {
    const res = await fetch(`${API_BASE}/alerts/rules/${ruleId}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Failed to delete alert rule');
  },

  async evaluateAlertRules(): Promise<{ evaluated_rules: number; triggered_alerts: number; emails_sent?: number }> {
    const res = await fetch(`${API_BASE}/alerts/evaluate`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to evaluate alert rules');
    return await res.json();
  },

  // Map Stations
  async getMapStations(cityName?: string): Promise<{ stations: StationMapItem[]; city_centers: Record<string, { lat: number; lng: number }> }> {
    const params = new URLSearchParams();
    if (cityName && cityName !== 'All') params.append('city_name', cityName);
    const res = await fetch(`${API_BASE}/map/stations?${params.toString()}`);
    if (!res.ok) throw new Error(`Failed to fetch map stations (${res.status})`);
    return await res.json();
  },

  // ML Models
  async getModelMetrics(): Promise<ModelMetrics> {
    const res = await fetch(`${API_BASE}/models/metrics`);
    if (!res.ok) throw new Error(`Failed to fetch model metrics (${res.status})`);
    return await res.json();
  },

  async getModelVersions(): Promise<{ total: number; versions: ModelVersionItem[] }> {
    const res = await fetch(`${API_BASE}/models/versions`);
    if (!res.ok) throw new Error(`Failed to fetch model versions (${res.status})`);
    return await res.json();
  },

  async activateModelVersion(version: string): Promise<{ activated_version: string; model_name: string }> {
    const res = await fetch(`${API_BASE}/models/activate/${encodeURIComponent(version)}`, { method: 'POST' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to activate version' }));
      throw new Error(err.detail || 'Failed to activate version');
    }
    return await res.json();
  },

  async triggerTrainModel(modelType: string = 'HistGradientBoosting', testSizeRatio: number = 0.2): Promise<any> {
    const res = await fetch(`${API_BASE}/models/train`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_type: modelType, test_size_ratio: testSizeRatio, target_pollutant: 'aqi' })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Model training request failed' }));
      throw new Error(err.detail || 'Model training request failed');
    }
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
    stationId?: number;
  }): Promise<HealthRecommendationResponse> {
    const query = new URLSearchParams({
      aqi: params.aqi.toString(),
      category: params.category || 'Moderate',
      dominant_pollutant: params.dominantPollutant || 'pm25',
    });
    if (params.temperature !== undefined) query.append('temperature', params.temperature.toString());
    if (params.humidity !== undefined) query.append('humidity', params.humidity.toString());
    if (params.windSpeed !== undefined) query.append('wind_speed', params.windSpeed.toString());
    if (params.stationId !== undefined) query.append('station_id', params.stationId.toString());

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

  async compareCitiesHistory(
    cities: string[],
    aggregation: string = 'daily',
    startDate?: string,
    endDate?: string
  ): Promise<CityComparisonHistoryResponse> {
    const params = new URLSearchParams({
      cities: cities.join(','),
      aggregation,
    });
    if (startDate) params.append('start_date', startDate);
    if (endDate) params.append('end_date', endDate);
    const res = await fetch(`${API_BASE}/air-quality/compare/history?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to compare city historical trends');
    return res.json();
  },

  // Atmospheric Boundary Layer & Inversion Telemetry (matches backend parameter names)
  async getAtmosphericInversion(params: {
    temperature?: number;
    humidity?: number;
    wind_speed?: number;
    hour?: number;
  } = {}) {
    const query = new URLSearchParams();
    if (params.temperature !== undefined) query.append('temperature', params.temperature.toString());
    if (params.humidity !== undefined) query.append('humidity', params.humidity.toString());
    if (params.wind_speed !== undefined) query.append('wind_speed', params.wind_speed.toString());
    if (params.hour !== undefined) query.append('hour', params.hour.toString());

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
  },

  // --- Prediction History, Hotspots, Seasonal & Reports ---
  async getPredictionHistory(stationId: number, limit: number = 48) {
    const res = await fetch(`${API_BASE}/predictions/history?station_id=${stationId}&limit=${limit}`);
    if (!res.ok) throw new Error('Failed to fetch prediction history');
    return res.json();
  },

  async getHotspots(thresholdAqi: number = 150, limit: number = 15): Promise<{ threshold_aqi: number; total_hotspots: number; hotspots: HotspotItem[] }> {
    const res = await fetch(`${API_BASE}/analytics/hotspots?threshold_aqi=${thresholdAqi}&limit=${limit}`);
    if (!res.ok) throw new Error('Failed to fetch pollution hotspots');
    return res.json();
  },

  async getStateAnalytics(): Promise<{ total_states: number; states: StateAnalyticsItem[] }> {
    const res = await fetch(`${API_BASE}/analytics/states`);
    if (!res.ok) throw new Error('Failed to fetch state analytics');
    return res.json();
  },

  async getSeasonalComparison(cityName?: string) {
    const params = new URLSearchParams();
    if (cityName && cityName !== 'All') params.append('city_name', cityName);
    const res = await fetch(`${API_BASE}/analytics/seasonal?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch seasonal comparison');
    return res.json();
  },

  getReportExportUrl(
    cityName: string,
    reportType: string,
    format: 'csv' | 'pdf',
    options?: { startDate?: string; endDate?: string; cities?: string[] }
  ) {
    const params = new URLSearchParams({
      city_name: cityName,
      report_type: reportType,
      format,
    });
    if (options?.startDate) params.append('start_date', options.startDate);
    if (options?.endDate) params.append('end_date', options.endDate);
    if (options?.cities && options.cities.length > 0) params.append('cities', options.cities.join(','));
    return `${API_BASE}/reports/export?${params.toString()}`;
  },

  // --- Multi-User Authentication & Personalization ---
  async register(payload: { email: string; full_name: string; password: string; preferred_city?: string }) {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Registration failed');
    setStoredToken(data.access_token);
    return data;
  },

  async login(payload: { email: string; password: string }) {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Login failed');
    setStoredToken(data.access_token);
    return data;
  },

  async logout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: authHeaders(),
      });
    } finally {
      setStoredToken(null);
    }
  },

  async getMe() {
    const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Not authenticated');
    return res.json();
  },

  async updateMe(payload: { full_name?: string; preferred_city?: string; alert_aqi_threshold?: number; email_alerts_enabled?: boolean }) {
    const res = await fetch(`${API_BASE}/auth/me`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Failed to update profile');
    return data;
  },

  async getUserFavorites() {
    const res = await fetch(`${API_BASE}/user/favorites`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to load favorites');
    return res.json();
  },

  async addUserFavorite(cityName: string) {
    const res = await fetch(`${API_BASE}/user/favorites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ city_name: cityName }),
    });
    if (!res.ok) throw new Error('Failed to save favorite city');
    return res.json();
  },

  async removeUserFavorite(cityName: string) {
    const res = await fetch(`${API_BASE}/user/favorites/${encodeURIComponent(cityName)}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error('Failed to remove favorite city');
    return res.json();
  },

  async getUserHistory() {
    const res = await fetch(`${API_BASE}/user/history`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to load search history');
    return res.json();
  },

  async recordUserSearch(query: string, cityName?: string) {
    const res = await fetch(`${API_BASE}/user/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ query, city_name: cityName }),
    });
    if (!res.ok) return null;
    return res.json();
  },

  async getUserAlertPreferences() {
    const res = await fetch(`${API_BASE}/user/alert-preferences`, { headers: authHeaders() });
    if (!res.ok) throw new Error('Failed to load alert preferences');
    return res.json();
  },

  async createUserAlertPreference(payload: { city_name: string; pollutant: string; threshold: number; severity: string }) {
    const res = await fetch(`${API_BASE}/user/alert-preferences`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to save alert preference');
    return res.json();
  },

  async deleteUserAlertPreference(prefId: number) {
    const res = await fetch(`${API_BASE}/user/alert-preferences/${prefId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error('Failed to delete alert preference');
    return res.json();
  },

  // --- Admin Console (RBAC Protected) ---
  async getAdminOverview() {
    const res = await fetch(`${API_BASE}/admin/overview`, { headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Admin access required');
    return data;
  },

  async getAdminUsers() {
    const res = await fetch(`${API_BASE}/admin/users`, { headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Failed to load users');
    return data;
  },

  async updateAdminUser(userId: number, payload: { role?: string; is_active?: boolean }) {
    const res = await fetch(`${API_BASE}/admin/users/${userId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Failed to update user');
    return data;
  },

  async createAdminStation(payload: { city_id: number; name: string; code: string; latitude: number; longitude: number; elevation?: number }) {
    const res = await fetch(`${API_BASE}/admin/stations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Failed to create station');
    return data;
  },

  async updateAdminStation(stationId: number, payload: { is_active?: boolean; name?: string }) {
    const res = await fetch(`${API_BASE}/admin/stations/${stationId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Failed to update station');
    return data;
  },

  async getAdminLogs(level?: string, limit: number = 50) {
    const params = new URLSearchParams({ limit: limit.toString() });
    if (level) params.append('level', level);
    const res = await fetch(`${API_BASE}/admin/logs?${params.toString()}`, { headers: authHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'Failed to load logs');
    return data;
  },
};
