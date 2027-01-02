import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Sidebar, NavTab } from './components/Sidebar';
import { AtmosphericCanvas } from './components/AtmosphericCanvas';
import { EcoAIAssistant } from './components/EcoAIAssistant';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SkeletonCard, SkeletonChart } from './components/SkeletonLoader';

import { City, CurrentSummary } from './types';
import { api } from './services/api';
import { AuthProvider } from './context/AuthContext';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AuthModal } from './components/AuthModal';

// Route-level code splitting for faster initial load
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const CurrentAirQualityPage = lazy(() => import('./pages/CurrentAirQualityPage').then((m) => ({ default: m.CurrentAirQualityPage })));
const HistoricalAnalyticsPage = lazy(() => import('./pages/HistoricalAnalyticsPage').then((m) => ({ default: m.HistoricalAnalyticsPage })));
const ForecastPage = lazy(() => import('./pages/ForecastPage').then((m) => ({ default: m.ForecastPage })));
const MapPage = lazy(() => import('./pages/MapPage').then((m) => ({ default: m.MapPage })));
const AlertsPage = lazy(() => import('./pages/AlertsPage').then((m) => ({ default: m.AlertsPage })));
const DatasetUploadPage = lazy(() => import('./pages/DatasetUploadPage').then((m) => ({ default: m.DatasetUploadPage })));
const ModelPerformancePage = lazy(() => import('./pages/ModelPerformancePage').then((m) => ({ default: m.ModelPerformancePage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then((m) => ({ default: m.AboutPage })));
const Earth3DPage = lazy(() => import('./pages/Earth3DPage').then((m) => ({ default: m.Earth3DPage })));
const StreetViewPage = lazy(() => import('./pages/StreetViewPage').then((m) => ({ default: m.StreetViewPage })));
const ScenarioStudioPage = lazy(() => import('./pages/ScenarioStudioPage').then((m) => ({ default: m.ScenarioStudioPage })));
const CityExplorerPage = lazy(() => import('./pages/CityExplorerPage').then((m) => ({ default: m.CityExplorerPage })));
const PollutantAnalyticsPage = lazy(() => import('./pages/PollutantAnalyticsPage').then((m) => ({ default: m.PollutantAnalyticsPage })));
const HealthRecommendationsPage = lazy(() => import('./pages/HealthRecommendationsPage').then((m) => ({ default: m.HealthRecommendationsPage })));
const NearbyAirQualityPage = lazy(() => import('./pages/NearbyAirQualityPage').then((m) => ({ default: m.NearbyAirQualityPage })));
const ScoreboardPage = lazy(() => import('./pages/ScoreboardPage').then((m) => ({ default: m.ScoreboardPage })));
const TravelAirCheckPage = lazy(() => import('./pages/TravelAirCheckPage').then((m) => ({ default: m.TravelAirCheckPage })));
const PlumeSimulatorPage = lazy(() => import('./pages/PlumeSimulatorPage').then((m) => ({ default: m.PlumeSimulatorPage })));
const EcoShieldPage = lazy(() => import('./pages/EcoShieldPage').then((m) => ({ default: m.EcoShieldPage })));
const LandingShowcasePage = lazy(() => import('./pages/LandingShowcasePage').then((m) => ({ default: m.LandingShowcasePage })));
const PollutionHotspotsPage = lazy(() => import('./pages/PollutionHotspotsPage').then((m) => ({ default: m.PollutionHotspotsPage })));
const CityComparisonPage = lazy(() => import('./pages/CityComparisonPage').then((m) => ({ default: m.CityComparisonPage })));
const EnvironmentalAnalyticsPage = lazy(() => import('./pages/EnvironmentalAnalyticsPage').then((m) => ({ default: m.EnvironmentalAnalyticsPage })));
const EcoAIPage = lazy(() => import('./pages/EcoAIPage').then((m) => ({ default: m.EcoAIPage })));
const AdminPanelPage = lazy(() => import('./pages/AdminPanelPage').then((m) => ({ default: m.AdminPanelPage })));
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));

const PageFallback: React.FC = () => (
  <div className="space-y-5">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
      <SkeletonCard />
    </div>
    <SkeletonChart />
  </div>
);

const AppContent: React.FC = () => {
  const { prefs, setTheme, toggleColorMode } = usePreferences();
  const toast = useToast();
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [cities, setCities] = useState<City[]>([]);
  const [selectedCity, setSelectedCity] = useState<string>(prefs.defaultCity || 'All');
  const [summary, setSummary] = useState<CurrentSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [forecastStationId, setForecastStationId] = useState<number | undefined>(undefined);
  const [mapFocusCoord, setMapFocusCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  const [streetViewTarget, setStreetViewTarget] = useState<{
    lat: number;
    lng: number;
    name: string;
  }>({
    lat: 28.6129,
    lng: 77.2295,
    name: 'India Gate, New Delhi',
  });
  const [streetViewAutoLocate, setStreetViewAutoLocate] = useState<boolean>(false);

  const loadInitialData = useCallback(async () => {
    try {
      setLoading(true);
      setApiError(null);
      const [locs, sum] = await Promise.all([
        api.getLocations(),
        api.getCurrentAirQuality(selectedCity !== 'All' ? selectedCity : undefined),
      ]);
      setCities(locs);
      setSummary(sum);
    } catch (err: any) {
      setApiError(err.message || 'Unable to connect to the backend API.');
    } finally {
      setLoading(false);
    }
  }, [selectedCity]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  const handleRefresh = useCallback(async (silent: boolean = false) => {
    try {
      setIsRefreshing(true);
      setApiError(null);
      const sum = await api.getCurrentAirQuality(
        selectedCity !== 'All' ? selectedCity : undefined
      );
      setSummary(sum);
      if (!silent) {
        toast.success('Telemetry synced', `Updated readings for ${selectedCity === 'All' ? 'all monitored stations' : selectedCity}.`);
      }
    } catch (err: any) {
      setApiError(err.message || 'Refresh failed.');
      if (!silent) {
        toast.error('Refresh failed', err.message || 'Unable to reach backend API.');
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedCity, toast]);

  // Real auto-refresh strictly driven by user preference (0 = manual only)
  useEffect(() => {
    if (!prefs.autoRefreshMinutes || prefs.autoRefreshMinutes <= 0) return;
    const ms = prefs.autoRefreshMinutes * 60 * 1000;
    const id = setInterval(() => handleRefresh(true), ms);
    return () => clearInterval(id);
  }, [prefs.autoRefreshMinutes, handleRefresh]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSelectStationForForecast = (stationId: number) => {
    setForecastStationId(stationId);
    setCurrentTab('forecast');
  };

  const handleNavigateToStreetView = (lat: number, lng: number, name: string) => {
    setStreetViewAutoLocate(false);
    setStreetViewTarget({ lat, lng, name });
    setCurrentTab('streetview');
  };

  const handleNavigateToCurrentLocationStreetView = () => {
    setStreetViewAutoLocate(true);
    setCurrentTab('streetview');
  };

  const handleNavigateToMap = (lat: number, lng: number) => {
    setMapFocusCoord({ lat, lng });
    setCurrentTab('map');
  };

  const handleToggleTheme = () => {
    toggleColorMode();
  };

  const primaryReading = summary?.readings[0];

  return (
    <div className="min-h-screen flex flex-col font-sans theme-root selection:bg-emerald-600 selection:text-white relative overflow-x-hidden">
      {prefs.colorMode === 'dark' && prefs.themeId !== 'high-contrast' && (
        <AtmosphericCanvas aqi={summary ? summary.overall_aqi : 100} />
      )}

      <GlobalSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        cities={cities}
        onSelectCity={(city) => {
          setSelectedCity(city);
          setCurrentTab('dashboard');
        }}
        onNavigateTab={(tab) => setCurrentTab(tab)}
      />

      {summary && (
        <EcoAIAssistant
          selectedCity={selectedCity === 'All' ? 'All Monitored Cities' : selectedCity}
          currentAqi={Math.round(summary.overall_aqi)}
          currentCategory={summary.overall_category}
          pm25={primaryReading?.pm25}
          pm10={primaryReading?.pm10}
          temperature={primaryReading?.temperature}
          humidity={primaryReading?.humidity}
          windSpeed={primaryReading?.wind_speed}
        />
      )}

      <Navbar
        cities={cities}
        selectedCity={selectedCity}
        onSelectCity={setSelectedCity}
        unreadAlertsCount={summary?.active_alerts_count || 0}
        onOpenAlerts={() => setCurrentTab('alerts')}
        onRefresh={() => handleRefresh(false)}
        isRefreshing={isRefreshing}
        onOpenGlobalSearch={() => setIsSearchOpen(true)}
        onNavigateToShowcase={() => setCurrentTab('showcase')}
        onNavigateToEarth3D={() => setCurrentTab('earth3d')}
        onNavigateToStreetView={handleNavigateToCurrentLocationStreetView}
        theme={prefs.colorMode}
        themeId={prefs.themeId}
        onSelectTheme={setTheme}
        onToggleTheme={handleToggleTheme}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
      />

      <div className="flex flex-1 relative z-10">
        <Sidebar
          currentTab={currentTab}
          onTabChange={(tab) => {
            setCurrentTab(tab);
            setIsMobileMenuOpen(false);
          }}
          unreadAlertsCount={summary?.active_alerts_count || 0}
          mobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl mx-auto w-full space-y-4">
          {apiError && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {apiError}
              </span>
              <button
                onClick={loadInitialData}
                className="px-3 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 font-semibold flex items-center gap-1 shrink-0"
              >
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}

          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <div key={currentTab} className="animate-card-expand">
                {currentTab === 'showcase' && (
                  <LandingShowcasePage
                    onNavigateToApp={(tab) => {
                      if (tab === 'streetview') handleNavigateToCurrentLocationStreetView();
                      else setCurrentTab(tab as NavTab);
                    }}
                  />
                )}

                {currentTab === 'dashboard' && (
                  <DashboardPage
                    summary={summary}
                    loading={loading}
                    selectedCity={selectedCity}
                    cities={cities}
                    onSelectCity={setSelectedCity}
                    onNavigate={(tab) => {
                      if (tab === 'streetview') handleNavigateToCurrentLocationStreetView();
                      else setCurrentTab(tab);
                    }}
                    onSelectStationForForecast={handleSelectStationForForecast}
                  />
                )}

                {currentTab === 'live' && (
                  <CurrentAirQualityPage
                    summary={summary}
                    loading={loading}
                    onSelectStationForForecast={handleSelectStationForForecast}
                  />
                )}

                {currentTab === 'forecast' && (
                  <ForecastPage cities={cities} defaultStationId={forecastStationId} />
                )}

                {currentTab === 'map' && (
                  <MapPage
                    cities={cities}
                    selectedCity={selectedCity}
                    focusCoord={mapFocusCoord}
                    onSelectStationForForecast={handleSelectStationForForecast}
                    onNavigateToStreetView={handleNavigateToStreetView}
                  />
                )}

                {currentTab === 'hotspots' && (
                  <PollutionHotspotsPage
                    onNavigateToMap={handleNavigateToMap}
                    onSelectCity={(city) => {
                      setSelectedCity(city);
                      setCurrentTab('dashboard');
                    }}
                  />
                )}

                {currentTab === 'comparison' && (
                  <CityComparisonPage
                    cities={cities}
                    onSelectCityForDashboard={(city) => {
                      setSelectedCity(city);
                      setCurrentTab('dashboard');
                    }}
                  />
                )}

                {currentTab === 'analytics' && (
                  <EnvironmentalAnalyticsPage selectedCity={selectedCity} />
                )}

                {currentTab === 'assistant' && (
                  <EcoAIPage
                    selectedCity={selectedCity === 'All' ? 'All Monitored Cities' : selectedCity}
                    currentAqi={summary ? Math.round(summary.overall_aqi) : 0}
                  />
                )}

                {currentTab === 'alerts' && (
                  <AlertsPage cities={cities} onAlertsChanged={handleRefresh} />
                )}

                {currentTab === 'reports' && (
                  <ReportsPage cities={cities} selectedCity={selectedCity} />
                )}

                {currentTab === 'admin' && <AdminPanelPage cities={cities} />}

                {currentTab === 'explorer' && (
                  <CityExplorerPage
                    onSelectCity={(city) => {
                      setSelectedCity(city);
                      setCurrentTab('dashboard');
                    }}
                    onNavigateToMap={handleNavigateToMap}
                    onNavigateToStreetView={handleNavigateToStreetView}
                  />
                )}

                {currentTab === 'travel' && (
                  <TravelAirCheckPage
                    cities={cities}
                    onSelectCity={(city: string) => {
                      setSelectedCity(city);
                      setCurrentTab('dashboard');
                    }}
                  />
                )}

                {currentTab === 'ecoshield' && <EcoShieldPage />}
                {currentTab === 'plume' && <PlumeSimulatorPage />}

                {currentTab === 'nearby' && (
                  <NearbyAirQualityPage
                    onNavigateToStreetView={handleNavigateToStreetView}
                    onNavigateToMap={handleNavigateToMap}
                    onSelectStationForForecast={handleSelectStationForForecast}
                  />
                )}

                {currentTab === 'pollutants' && (
                  <PollutantAnalyticsPage summary={summary} selectedCity={selectedCity} />
                )}

                {currentTab === 'health' && (
                  <HealthRecommendationsPage summary={summary} selectedCity={selectedCity} />
                )}

                {currentTab === 'scoreboard' && (
                  <ScoreboardPage
                    onSelectCity={(city) => {
                      setSelectedCity(city);
                      setCurrentTab('dashboard');
                    }}
                    onNavigateToMap={handleNavigateToMap}
                  />
                )}

                {currentTab === 'earth3d' && (
                  <Earth3DPage
                    onNavigateToStreetView={handleNavigateToStreetView}
                    onNavigateToMap={handleNavigateToMap}
                  />
                )}

                {currentTab === 'streetview' && (
                  <StreetViewPage
                    initialLat={streetViewTarget.lat}
                    initialLng={streetViewTarget.lng}
                    initialName={streetViewTarget.name}
                    autoLocate={streetViewAutoLocate}
                  />
                )}

                {currentTab === 'scenario' && (
                  <ScenarioStudioPage cities={cities} selectedCity={selectedCity} />
                )}

                {currentTab === 'historical' && (
                  <HistoricalAnalyticsPage cities={cities} selectedCity={selectedCity} />
                )}

                {currentTab === 'upload' && <DatasetUploadPage />}
                {currentTab === 'model' && <ModelPerformancePage />}
                {currentTab === 'settings' && <SettingsPage cities={cities} />}
                {currentTab === 'about' && <AboutPage />}
              </div>
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <AuthModal cities={cities} />
    </div>
  );
};

export const App: React.FC = () => (
  <AuthProvider>
    <PreferencesProvider>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </PreferencesProvider>
  </AuthProvider>
);

export default App;
