export interface Station {
  id: number;
  city_id: number;
  city_name: string;
  name: string;
  code: string;
  latitude: number;
  longitude: number;
  elevation: number;
  is_active: boolean;
}

export interface City {
  id: number;
  name: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  stations: Station[];
}

export interface AirQualityReading {
  timestamp: string;
  station_id: number;
  station_name: string;
  city_name: string;
  aqi: number;
  aqi_category: string;
  primary_pollutant: string;
  pm25?: number;
  pm10?: number;
  no2?: number;
  so2?: number;
  co?: number;
  o3?: number;
  temperature?: number;
  humidity?: number;
  wind_speed?: number;
  rainfall?: number;
  data_source?: string;
}

export interface CurrentSummary {
  overall_aqi: number;
  overall_category: string;
  highest_polluted_station?: {
    station_name: string;
    city: string;
    aqi: number;
    category: string;
    pollutant: string;
  };
  cleanest_station?: {
    station_name: string;
    city: string;
    aqi: number;
    category: string;
  };
  readings: AirQualityReading[];
  last_updated: string;
  active_alerts_count: number;
}

export interface TrendPoint {
  period: string;
  avg_aqi: number;
  min_aqi: number;
  max_aqi: number;
  avg_pm25?: number;
  avg_pm10?: number;
  avg_no2?: number;
  avg_so2?: number;
  avg_co?: number;
  avg_o3?: number;
  avg_wind?: number;
  sample_count: number;
}

export interface ComplianceSummary {
  total_days: number;
  clean_air_days: number;
  clean_air_percent: number;
  pm25_exceed_days: number;
  pm10_exceed_days: number;
  pm25_ceiling: number;
  pm10_ceiling: number;
}

export interface TrendSummary {
  direction: 'improving' | 'worsening' | 'stable';
  change_percent: number;
  first_half_avg_aqi: number;
  second_half_avg_aqi: number;
  peak_period: string;
  peak_avg_aqi: number;
  cleanest_period: string;
  cleanest_avg_aqi: number;
}

export interface HistoricalAnalytics {
  city?: string;
  station?: string;
  total_records: number;
  start_time?: string;
  end_time?: string;
  summary_statistics: Record<string, { mean: number; min: number; max: number; std: number; median: number }>;
  trend_data: TrendPoint[];
  correlations?: {
    pollutants: string[];
    matrix: Record<string, Record<string, number>>;
  };
  seasonal_highs: Array<{
    timestamp: string;
    aqi: number;
    pm25: number | null;
    pm10: number | null;
    dominant: string;
  }>;
  data_sources?: Record<string, number>;
  compliance_summary?: ComplianceSummary | null;
  trend_summary?: TrendSummary | null;
  weather_scatter?: Array<{
    aqi: number;
    temperature: number;
    humidity: number;
    wind_speed: number;
    rainfall: number;
  }>;
}

export interface ForecastDriver {
  factor: string;
  description: string;
  impact_aqi: number;
  direction: 'increases' | 'decreases' | 'neutral';
  share_percent: number;
}

export interface ForecastPoint {
  target_time: string;
  horizon_hours: number;
  predicted_aqi: number;
  predicted_category: string;
  confidence_lower?: number;
  confidence_upper?: number;
  predicted_pm25?: number;
  predicted_pm10?: number;
  predicted_no2?: number | null;
  predicted_so2?: number | null;
  predicted_co?: number | null;
  predicted_o3?: number | null;
}

export interface ForecastData {
  station_id: number;
  station_name: string;
  city_name: string;
  generated_at: string;
  model_version: string;
  current_aqi: number;
  current_category: string;
  data_source?: string;
  forecasts: ForecastPoint[];
  explainability?: ForecastDriver[];
  model_r2?: number;
  model_mae?: number;
  caveats: string;
}

export interface BacktestResponse {
  station_id: number;
  station_name: string;
  model_version: string;
  matched_count: number;
  metrics: {
    mae: number;
    rmse: number;
    r2: number;
    mape_percent: number;
  } | null;
  points: Array<{
    timestamp: string;
    actual_aqi: number;
    predicted_aqi: number;
    error: number;
    confidence_lower?: number;
    confidence_upper?: number;
  }>;
}

export interface AnomalyItem {
  timestamp: string;
  station_id: number;
  station_name: string;
  city_name: string;
  aqi: number;
  baseline_aqi: number;
  z_score: number;
  hourly_delta: number;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  wind_speed: number | null;
  anomaly_type: string;
  severity: 'Critical' | 'High' | 'Moderate';
  reason: string;
}

export interface AnomalyResponse {
  city: string;
  station_id: number | null;
  total_analyzed: number;
  anomaly_count: number;
  spike_count: number;
  multivariate_count: number;
  anomaly_rate_percent: number;
  z_threshold: number;
  anomalies: AnomalyItem[];
  timeline: Array<{
    date: string;
    avg_aqi: number;
    max_aqi: number;
    anomalies: number;
  }>;
}

export interface ZoneInsightItem {
  zone_type: string;
  station_count: number;
  avg_aqi: number;
  category: string;
  avg_pm25: number | null;
  avg_pm10: number | null;
  avg_no2: number | null;
  avg_so2: number | null;
  avg_co: number | null;
  pm25_pm10_ratio: number | null;
}

export interface ZoneInsightsResponse {
  city: string;
  total_stations: number;
  zones: ZoneInsightItem[];
  station_classifications: Array<{
    station_id: number;
    station_name: string;
    city_name: string;
    zone_type: string;
    latest_aqi: number | null;
    no2: number | null;
    so2: number | null;
    co: number | null;
  }>;
  insights: string[];
}

export interface AlertItem {
  id: number;
  station_id: number;
  city_name: string;
  station_name: string;
  severity: "Info" | "Warning" | "Danger" | "Critical";
  alert_type: string;
  pollutant: string;
  measured_value: number;
  threshold_value: number;
  message: string;
  health_recommendation?: string | null;
  triggered_at: string;
  is_read?: boolean;
  read_at?: string | null;
  is_dismissed?: boolean;
  dismissed_at?: string | null;
  is_acknowledged: boolean;
  acknowledged_at?: string;
}

export interface NotificationStatus {
  email_configured: boolean;
  smtp_host?: string | null;
  smtp_port?: number | null;
  from_email?: string | null;
  default_recipients_count: number;
  note: string;
}

export interface AlertSummary {
  total_unread: number;
  critical_count: number;
  warning_count: number;
  recent_alerts: AlertItem[];
}

export interface AlertRule {
  id: number;
  name: string;
  city_name?: string | null;
  pollutant: string;
  threshold: number;
  severity: "Info" | "Warning" | "Danger" | "Critical";
  is_active: boolean;
  created_at: string;
}

export interface StationMapItem {
  id: number;
  name: string;
  code: string;
  city: string;
  latitude: number;
  longitude: number;
  latest_aqi: number;
  category: string;
  dominant_pollutant: string;
  pm25?: number;
  pm10?: number;
  no2?: number;
  temperature?: number;
  last_updated: string;
}

export interface ModelMetrics {
  model_name: string;
  version: string;
  trained_at: string;
  target_variable: string;
  train_samples: number;
  test_samples: number;
  metrics: {
    mae: number;
    rmse: number;
    r2: number;
    mape_percent: number;
    baseline_mae?: number;
    baseline_rmse?: number;
    mae_improvement_percent?: number;
    persistence_lag1_mae?: number;
    persistence_lag1_rmse?: number;
    persistence_lag1_r2?: number;
    vs_lag1_improvement_percent?: number;
    persistence_lag24_mae?: number;
    persistence_lag24_rmse?: number;
    vs_lag24_improvement_percent?: number;
    cv_mae_mean?: number;
    cv_mae_std?: number;
    cv_rmse_mean?: number;
    cv_r2_mean?: number;
    pm25_mae?: number;
    pm25_r2?: number;
    pm10_mae?: number;
    pm10_r2?: number;
    no2_mae?: number;
    no2_r2?: number;
    so2_mae?: number;
    so2_r2?: number;
    co_mae?: number;
    co_r2?: number;
    o3_mae?: number;
    o3_r2?: number;
  };
  cv_metrics?: {
    n_splits: number;
    cv_mae_mean: number;
    cv_mae_std: number;
    cv_rmse_mean: number;
    cv_r2_mean: number;
  } | null;
  model_comparison?: Array<{
    model_name: string;
    mae: number;
    rmse: number;
    r2: number;
    mape_percent: number;
    fit_time_sec: number;
    train_rows_used: number;
  }>;
  pollutant_metrics?: Record<string, {
    mae: number;
    rmse: number;
    r2: number;
    mape_percent: number;
    algorithm?: string;
  }> | null;
  pm25_metrics?: {
    mae: number;
    rmse: number;
    r2: number;
    mape_percent: number;
  } | null;
  pm10_metrics?: {
    mae: number;
    rmse: number;
    r2: number;
    mape_percent: number;
  } | null;
  features_used: string[];
  feature_importances?: Array<{ feature: string; importance: number }>;
  residuals_summary?: {
    mean_bias: number;
    std_error: number;
    p50_abs_error: number;
    p90_abs_error: number;
    p95_abs_error: number;
  } | null;
  residual_histogram?: Array<{
    bucket: string;
    count: number;
    min_err: number;
    max_err: number;
  }>;
  data_quality?: Record<string, any> | null;
  actual_vs_predicted_sample: Array<{
    timestamp: string;
    actual: number;
    predicted: number;
    lower: number;
    upper: number;
  }>;
  is_active: boolean;
}

export interface ModelVersionItem {
  id: number;
  model_name: string;
  version: string;
  target_variable: string;
  trained_at: string | null;
  train_samples: number;
  test_samples: number;
  metrics: Record<string, number>;
  file_exists: boolean;
  is_active: boolean;
}

export interface PredictionAuditResponse {
  station_id: number;
  matched_count: number;
  metrics: { mae: number; rmse: number; mean_bias: number } | null;
  points: Array<{
    timestamp: string;
    horizon_hours: number;
    actual_aqi: number;
    predicted_aqi: number;
    error: number;
    abs_error: number;
    confidence_lower?: number;
    confidence_upper?: number;
    model_version: string;
  }>;
}

export interface HotspotItem {
  station_id: number;
  station_name: string;
  station_code: string;
  city_name: string;
  state: string;
  latitude: number;
  longitude: number;
  aqi: number;
  aqi_category: string;
  primary_pollutant: string;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  severity_score: number;
  timestamp: string;
}

export interface StateAnalyticsItem {
  state: string;
  city_count: number;
  cities: string[];
  station_count: number;
  avg_aqi: number;
  min_aqi: number;
  max_aqi: number;
  avg_pm25: number | null;
  avg_pm10: number | null;
  avg_no2: number | null;
  category: string;
  last_updated: string;
}

export interface CityComparisonHistoryResponse {
  cities: string[];
  aggregation: string;
  periods_count: number;
  timeline: Array<Record<string, string | number | null>>;
}

export interface LiveAtmosphericData {
  location: {
    city: string;
    latitude: number;
    longitude: number;
  };
  air_quality: {
    aqi: number;
    category: string;
    dominant_pollutant: string;
    pm25?: number;
    pm10?: number;
    no2?: number;
    so2?: number;
    co?: number;
    o3?: number;
    european_aqi?: number;
    us_aqi?: number;
    data_source: string;
    last_updated: string;
  };
  weather: {
    temperature: number;
    apparent_temperature: number;
    humidity: number;
    wind_speed: number;
    wind_direction: number;
    precipitation: number;
    weather_code: number;
  };
  forecast_24h: Array<{
    time: string;
    predicted_aqi: number;
    category: string;
    pm25: number;
    pm10: number;
  }>;
  is_modeled: boolean;
}

export interface GeocodingResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  admin1?: string;
  timezone?: string;
}

export interface GlobePoint {
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  position_3d: { x: number; y: number; z: number };
  aqi: number;
  category: string;
}

export interface AIInsights {
  location: string;
  aqi: number;
  category: string;
  generated_at: string;
  executive_summary: string;
  pollutant_assessment: string;
  meteorological_context: string;
  spike_risk: string;
  short_term_outlook: string;
  citizen_precautions: string[];
  confidence_score: number;
  source: string;
}

export interface StreetViewMetadata {
  latitude: number;
  longitude: number;
  city_name: string;
  has_custom_key: boolean;
  embed_url: string;
  external_link: string;
}

export interface ReverseGeocodeResult {
  display_name: string;
  short_name: string;
  road?: string;
  suburb?: string;
  city: string;
  state?: string;
  country: string;
  latitude: number;
  longitude: number;
}

// ── India Geographic Directory Types ──
export interface StateSummary {
  state: string;
  capital: string;
  type: string;
  total_cities: number;
  monitored_cities: number;
  coverage_percentage: number;
  latitude: number;
  longitude: number;
}

export interface StateCityInfo {
  name: string;
  state: string;
  has_monitoring_station: boolean;
  latitude: number;
  longitude: number;
}

export interface IndiaCitySearchResult {
  name: string;
  state: string;
  capital: string;
  has_monitoring_station: boolean;
  latitude: number;
  longitude: number;
}

// ── Health Recommendations & Outdoor Activity Types ──
export interface ActivityItem {
  activity: string;
  status: string;
  allowed: boolean;
  icon: string;
  notes: string;
}

export interface VulnerableGroupItem {
  group: string;
  risk_level: string;
  guidance: string;
  action: string;
}

export interface ThresholdReferenceItem {
  range: string;
  category: string;
  color: string;
  badge: string;
}

export interface BestOutdoorWindow {
  target_time: string;
  horizon_hours: number;
  predicted_aqi: number;
  predicted_category: string;
  suitability: string;
}

export interface HealthRecommendationResponse {
  aqi: number;
  category: string;
  dominant_pollutant: string;
  outdoor_activity_status: string;
  mask_required: boolean;
  mask_recommendation: string;
  exercise_guidance: string;
  window_guidance: string;
  general_advice: string;
  school_sports_guidance: string;
  travel_advisory: string;
  pollutant_specific_note: string;
  activity_recommendations: ActivityItem[];
  vulnerable_groups: VulnerableGroupItem[];
  best_outdoor_windows?: BestOutdoorWindow[];
  threshold_reference: ThresholdReferenceItem[];
  disclaimer: string;
  source: string;
}

// ── Nearby Monitoring Radar Types ──
export interface NearbyStationItem {
  station_id: number;
  station_name: string;
  city: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  aqi: number | null;
  category: string | null;
  pm25: number | null;
  pm10: number | null;
  timestamp: string | null;
}

export interface NearbyStationsResponse {
  latitude: number;
  longitude: number;
  radius_km: number;
  stations: NearbyStationItem[];
  total_found: number;
}

// ── India Pollution Scoreboard Types ──
export interface ScoreboardItem {
  city: string;
  state: string;
  average_aqi: number;
  category: string;
  station_count: number;
  latitude: number;
  longitude: number;
  data_coverage: string;
}

export interface ScoreboardResponse {
  scoreboard: ScoreboardItem[];
  sort_by: string;
  timestamp: string;
  methodology: string;
  note: string;
}

// ── Multi-City Air Quality Comparison Types ──
export interface CityComparisonStation {
  station: string;
  aqi: number;
  pm25: number;
  pm10: number;
  category: string;
  timestamp: string | null;
}

export interface CityComparisonItem {
  city: string;
  available: boolean;
  station_count?: number;
  average_aqi?: number;
  avg_pm25?: number | null;
  avg_pm10?: number | null;
  avg_no2?: number | null;
  avg_so2?: number | null;
  avg_co?: number | null;
  avg_o3?: number | null;
  avg_temperature?: number | null;
  avg_humidity?: number | null;
  category?: string;
  stations?: CityComparisonStation[];
  error?: string;
}

export interface CityComparisonResponse {
  comparison: CityComparisonItem[];
  timestamp: string;
}
