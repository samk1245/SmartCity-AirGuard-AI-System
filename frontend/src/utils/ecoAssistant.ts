import { api } from '../services/api';

export async function queryRealEnvironmentalAssistant(
  userQuery: string,
  selectedCity: string,
  currentAqi: number
): Promise<string> {
  const q = userQuery.toLowerCase();
  const cityScope = selectedCity && selectedCity !== 'All Monitored Cities' ? selectedCity : 'Delhi';

  const currentSummary = await api.getCurrentAirQuality(cityScope).catch(() => null);
  const reading = currentSummary?.readings?.[0];
  const liveAqi = reading?.aqi ?? currentAqi;
  const liveCategory = reading?.aqi_category ?? (liveAqi > 200 ? 'Poor' : 'Moderate');

  if (q.includes('why') || q.includes('spike') || q.includes('high') || q.includes('increasing')) {
    const [insights, anom] = await Promise.all([
      api.getAiInsights({
        locationName: cityScope,
        aqi: liveAqi,
        category: liveCategory,
        dominantPollutant: reading?.primary_pollutant || 'PM2.5',
        pm25: reading?.pm25,
        pm10: reading?.pm10,
        no2: reading?.no2,
        temperature: reading?.temperature,
        humidity: reading?.humidity,
        windSpeed: reading?.wind_speed,
      }).catch(() => null),
      api.getAnomalies({ cityName: cityScope, limit: 3 }).catch(() => null),
    ]);
    const spikeNote = anom && anom.anomalies.length > 0
      ? `\n\nRecent Detected Anomaly (${anom.anomalies[0].station_name}): ${anom.anomalies[0].reason} (AQI ${anom.anomalies[0].aqi}).`
      : '';
    if (insights) {
      return `${insights.executive_summary}\n\n• Pollutant Driver: ${insights.pollutant_assessment}\n• Meteorology: ${insights.meteorological_context}${spikeNote}`;
    }
  }

  if (q.includes('cleanest') || q.includes('best') || q.includes('worst') || q.includes('hotspot')) {
    const [bestSb, worstSb] = await Promise.all([
      api.getScoreboard(3, 'best').catch(() => null),
      api.getScoreboard(3, 'worst').catch(() => null),
    ]);
    const cleanest = bestSb?.scoreboard?.[0];
    const polluted = worstSb?.scoreboard?.[0];
    if (cleanest || polluted) {
      return `Database Scoreboard Summary (${bestSb?.scoreboard?.[0]?.data_coverage || 'Monitored Stations'}):\n` +
        (cleanest ? `• Cleanest City: ${cleanest.city} (${cleanest.state}) — AQI ${cleanest.average_aqi} (${cleanest.category})\n` : '') +
        (polluted ? `• Highest Polluted City: ${polluted.city} (${polluted.state}) — AQI ${polluted.average_aqi} (${polluted.category})` : '');
    }
  }

  if (q.includes('tomorrow') || q.includes('forecast') || q.includes('predict') || q.includes('24') || q.includes('72')) {
    if (reading?.station_id) {
      const fc = await api.getForecast(reading.station_id, 24).catch(() => null);
      if (fc && fc.forecasts.length > 0) {
        const peak = fc.forecasts.reduce((a, b) => (b.predicted_aqi > a.predicted_aqi ? b : a), fc.forecasts[0]);
        const low = fc.forecasts.reduce((a, b) => (b.predicted_aqi < a.predicted_aqi ? b : a), fc.forecasts[0]);
        const topDriver = fc.explainability?.[0];
        return `24h ML Forecast for ${fc.station_name} (${fc.city_name}) using ${fc.model_version}:\n` +
          `• Current Baseline: ${Math.round(fc.current_aqi)} AQI (${fc.current_category})\n` +
          `• Peak Next 24h: ${Math.round(peak.predicted_aqi)} AQI (${peak.predicted_category}) at +${peak.horizon_hours}h [${Math.round(peak.confidence_lower ?? peak.predicted_aqi)}–${Math.round(peak.confidence_upper ?? peak.predicted_aqi)}]\n` +
          `• Cleanest Window: ${Math.round(low.predicted_aqi)} AQI at +${low.horizon_hours}h\n` +
          (topDriver ? `• Primary Explainable AI Driver: ${topDriver.factor} (${topDriver.impact_aqi > 0 ? '+' : ''}${topDriver.impact_aqi} AQI)` : '');
      }
    }
  }

  if (q.includes('exercise') || q.includes('safe') || q.includes('run') || q.includes('health') || q.includes('mask')) {
    const h = await api.getHealthRecommendations({
      aqi: liveAqi,
      category: liveCategory,
      dominantPollutant: reading?.primary_pollutant || 'pm25',
      stationId: reading?.station_id,
    }).catch(() => null);
    if (h) {
      const bestWin = h.best_outdoor_windows?.[0];
      return `CPCB Health Guidance for ${cityScope} (AQI ${Math.round(liveAqi)} • ${liveCategory}):\n` +
        `• Exercise: ${h.exercise_guidance}\n` +
        `• Mask: ${h.mask_recommendation}\n` +
        `• Ventilation: ${h.window_guidance}` +
        (bestWin ? `\n• Best Upcoming 24h Outdoor Window: +${bestWin.horizon_hours}h (Predicted AQI ${bestWin.predicted_aqi})` : '');
    }
  }

  if (q.includes('source') || q.includes('traffic') || q.includes('industrial') || q.includes('zone')) {
    const zones = await api.getZoneInsights(cityScope).catch(() => null);
    if (zones && zones.zones.length > 0) {
      const lines = zones.zones.map(
        (z) => `• ${z.zone_type} (${z.station_count} stns): Avg AQI ${z.avg_aqi} (${z.category}), NO₂ ${z.avg_no2 ?? '—'} µg/m³, SO₂ ${z.avg_so2 ?? '—'} µg/m³`
      );
      return `Zone-Wise Telemetry Breakdown for ${zones.city}:\n${lines.join('\n')}` +
        (zones.insights.length > 0 ? `\n\nKey Finding: ${zones.insights[0]}` : '');
    }
  }

  return `Telemetry Snapshot for ${cityScope}: Latest observed AQI is ${Math.round(liveAqi)} (${liveCategory})` +
    (reading?.pm25 != null ? `, PM2.5 ${reading.pm25} µg/m³, PM10 ${reading.pm10 ?? '—'} µg/m³, Wind ${reading.wind_speed ?? '—'} km/h.` : '.') +
    ` Ask about forecasts, anomalies, cleanest cities, industrial vs traffic zones, or outdoor exercise safety.`;
}
