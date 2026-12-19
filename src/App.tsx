import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  CloudRain,
  Download,
  Droplets,
  FolderArchive,
  Grid3x3,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { AlertsReportsView } from './components/AlertsReportsView';
import { BuildingsView } from './components/BuildingsView';
import { EverydayAIView } from './components/EverydayAIView';
import { HistoricalAnalyticsView } from './components/HistoricalAnalyticsView';
import { OverviewView } from './components/OverviewView';
import { RainfallView } from './components/RainfallView';
import { ScenariosOptimizationView } from './components/ScenariosOptimizationView';
import { SignInPage } from './components/SignInPage';
import { SimulationView } from './components/SimulationView';
import { VirtualSensorsView } from './components/VirtualSensorsView';
import { VSCodePackageView } from './components/VSCodePackageView';
import {
  buildIllustrativeForecast,
  fetchOpenMeteoForecast,
  type ForecastBundle,
} from './engine/rainfallModel';
import {
  DEFAULT_BUILDINGS,
  buildHistoricalAnalytics,
  buildScenarioMatrix,
  comparePolicies,
  generateAlerts,
} from './engine/waterBalance';
import {
  createInitialVirtualSensorState,
  stepVirtualSensors,
} from './engine/virtualSensors';
import {
  EMPTY_WORKFLOW_DRAFT,
  type WorkflowDraftValues,
  type WorkflowSubmitPayload,
} from './components/OverviewWorkflowPanel';
import type {
  AIBriefingResponse,
  ActiveTab,
  AuthUser,
  BuildingConfig,
  PolicyType,
  RainfallPredictionDay,
  SavedSimulationRun,
  SimulationInputFormat,
  VirtualSensorState,
} from './types/aquamind';
import { buildEverydayWaterContext } from './utils/aiContext';

const STORAGE_KEY_BUILDINGS = 'aquamind.buildings.v1';
const STORAGE_KEY_ACTIVE = 'aquamind.activeBuilding.v1';

interface NavItem {
  id: ActiveTab;
  label: string;
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'sensors', label: 'Virtual Sensors', icon: Radio },
  { id: 'buildings', label: 'Buildings', icon: Building2 },
  { id: 'rainfall', label: 'Rainfall Forecast', icon: CloudRain },
  { id: 'simulation', label: 'Simulation', icon: SlidersHorizontal },
  { id: 'analytics', label: 'Historical Analytics', icon: History },
  { id: 'scenarios_opt', label: 'Scenarios & Optimization', icon: Grid3x3 },
  { id: 'alerts', label: 'Alerts & Reports', icon: Bell },
  { id: 'assistant', label: 'AquaMind AI', icon: Sparkles },
];

function loadSavedBuildings(): BuildingConfig[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_BUILDINGS);
    if (!raw) return DEFAULT_BUILDINGS;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as BuildingConfig[];
    }
  } catch {
    // Ignore storage parse failures and use defaults
  }
  return DEFAULT_BUILDINGS;
}

function loadSavedActiveId(buildings: BuildingConfig[]): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY_ACTIVE);
    if (saved && buildings.some((b) => b.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return buildings[0].id;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);

  const [buildings, setBuildings] = useState<BuildingConfig[]>(loadSavedBuildings);
  const [activeBuildingId, setActiveBuildingId] = useState<string>(() =>
    loadSavedActiveId(loadSavedBuildings())
  );

  const activeBuilding = useMemo(
    () => buildings.find((b) => b.id === activeBuildingId) ?? buildings[0],
    [buildings, activeBuildingId]
  );

  const [forecast, setForecast] = useState<ForecastBundle>(() =>
    buildIllustrativeForecast(
      activeBuilding.locationName,
      activeBuilding.latitude,
      activeBuilding.longitude
    )
  );
  const [isFetchingWeather, setIsFetchingWeather] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [isDownloadingZip, setIsDownloadingZip] = useState<boolean>(false);
  const [zipError, setZipError] = useState<string | null>(null);
  const [zipNotice, setZipNotice] = useState<string | null>(null);

  const [assistantInitialMode, setAssistantInitialMode] = useState<'ask' | 'briefing' | 'home'>('ask');
  const [briefing, setBriefing] = useState<AIBriefingResponse | null>(null);
  const [briefingLoading, setBriefingLoading] = useState<boolean>(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const [sensorState, setSensorState] = useState<VirtualSensorState>(() =>
    createInitialVirtualSensorState(activeBuilding, forecast.days, forecast.source)
  );

  // First homepage shows Sign-In before revealing Overview
  const [hasEnteredApp, setHasEnteredApp] = useState<boolean>(false);
  const [scenariosInitialSection, setScenariosInitialSection] = useState<'scenarios' | 'optimization'>('scenarios');

  // Username/password authentication state — session token stays strictly in React memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [savedRuns, setSavedRuns] = useState<SavedSimulationRun[]>([]);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [saveRunMessage, setSaveRunMessage] = useState<string | null>(null);

  // Overview blank-first 2-step workflow state (no preset values shown before user enters them)
  const [hasRunSimulation, setHasRunSimulation] = useState<boolean>(false);
  const [workflowDraft, setWorkflowDraft] = useState<WorkflowDraftValues>(EMPTY_WORKFLOW_DRAFT);
  const [customWorkflowPredictions, setCustomWorkflowPredictions] = useState<
    RainfallPredictionDay[] | null
  >(null);
  const [activeFormatLabel, setActiveFormatLabel] = useState<string>('Custom Values');
  const [activeRunLabel, setActiveRunLabel] = useState<string>('Water Storage Prediction');
  const [activeRunFormat, setActiveRunFormat] = useState<SimulationInputFormat>('single');
  const [activeRainfallInput, setActiveRainfallInput] = useState<string>('');

  const activePredictions = useMemo(
    () => customWorkflowPredictions ?? forecast.days,
    [customWorkflowPredictions, forecast.days]
  );

  // Automatic virtual sensor simulation timer (paused/started cleanly by user controls)
  useEffect(() => {
    if (!sensorState.isRunning) return;
    const intervalMs =
      sensorState.speedMultiplier === 4 ? 750 : sensorState.speedMultiplier === 2 ? 1500 : 2500;
    const timer = window.setInterval(() => {
      setSensorState((prev) =>
        stepVirtualSensors(prev, activeBuilding, activePredictions, forecast.source)
      );
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [sensorState.isRunning, sensorState.speedMultiplier, activeBuilding, activePredictions, forecast.source]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_BUILDINGS, JSON.stringify(buildings));
    } catch {
      // Ignore quota errors
    }
  }, [buildings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY_ACTIVE, activeBuildingId);
    } catch {
      // Ignore quota errors
    }
  }, [activeBuildingId]);

  const handleSelectBuilding = useCallback(
    (id: string) => {
      setActiveBuildingId(id);
      const next = buildings.find((b) => b.id === id);
      if (next) {
        setWeatherError(null);
        setBriefing(null);
        setBriefingError(null);
        const nextForecast = buildIllustrativeForecast(
          next.locationName,
          next.latitude,
          next.longitude
        );
        setForecast(nextForecast);
        setCustomWorkflowPredictions(null);
        setActiveFormatLabel('Active Forecast');
        setSensorState(
          createInitialVirtualSensorState(next, nextForecast.days, nextForecast.source)
        );
      }
    },
    [buildings]
  );

  const handleSaveBuilding = useCallback((saved: BuildingConfig) => {
    setBuildings((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      return exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [...prev, saved];
    });
  }, []);

  const handleDeleteBuilding = useCallback(
    (id: string) => {
      setBuildings((prev) => {
        if (prev.length <= 1) return prev;
        const remaining = prev.filter((b) => b.id !== id);
        if (activeBuildingId === id) {
          setActiveBuildingId(remaining[0].id);
        }
        return remaining;
      });
    },
    [activeBuildingId]
  );

  const handleApplyPolicy = useCallback(
    (policy: PolicyType) => {
      setBuildings((prev) =>
        prev.map((b) => (b.id === activeBuilding.id ? { ...b, activePolicy: policy } : b))
      );
    },
    [activeBuilding.id]
  );

  const handleFetchLiveWeather = useCallback(async () => {
    setIsFetchingWeather(true);
    setWeatherError(null);
    try {
      const live = await fetchOpenMeteoForecast(
        activeBuilding.locationName,
        activeBuilding.latitude,
        activeBuilding.longitude
      );
      setForecast(live);
      setCustomWorkflowPredictions(null);
      setActiveFormatLabel('Active Forecast');
      setSensorState(createInitialVirtualSensorState(activeBuilding, live.days, live.source));
    } catch (err) {
      setWeatherError(
        err instanceof Error ? err.message : 'Unable to reach live Open-Meteo weather API.'
      );
      const fallback = buildIllustrativeForecast(
        activeBuilding.locationName,
        activeBuilding.latitude,
        activeBuilding.longitude
      );
      setForecast(fallback);
      setCustomWorkflowPredictions(null);
      setActiveFormatLabel('Active Forecast');
      setSensorState(
        createInitialVirtualSensorState(activeBuilding, fallback.days, fallback.source)
      );
    } finally {
      setIsFetchingWeather(false);
    }
  }, [activeBuilding]);

  const handleUseIllustrative = useCallback(() => {
    setWeatherError(null);
    const fallback = buildIllustrativeForecast(
      activeBuilding.locationName,
      activeBuilding.latitude,
      activeBuilding.longitude
    );
    setForecast(fallback);
    setCustomWorkflowPredictions(null);
    setActiveFormatLabel('Active Forecast');
    setSensorState(
      createInitialVirtualSensorState(activeBuilding, fallback.days, fallback.source)
    );
  }, [activeBuilding]);

  const handleDownloadZip = useCallback(async () => {
    setIsDownloadingZip(true);
    setZipError(null);
    setZipNotice(null);
    try {
      const res = await fetch('/AquaMind-VSCode-Project.zip');
      if (!res.ok) {
        throw new Error(`Server returned status ${res.status} while building ZIP.`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'AquaMind-VSCode-Project.zip';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      setZipNotice('Downloaded AquaMind-VSCode-Project.zip');
      setTimeout(() => setZipNotice(null), 4000);
    } catch (err) {
      setZipError(
        err instanceof Error ? err.message : 'Could not download VS Code ZIP archive.'
      );
    } finally {
      setIsDownloadingZip(false);
    }
  }, []);

  const policyComparison = useMemo(
    () => comparePolicies(activeBuilding, activePredictions),
    [activeBuilding, activePredictions]
  );

  const activeSimulation = policyComparison.results[activeBuilding.activePolicy];

  const scenarioMatrix = useMemo(
    () => buildScenarioMatrix(activeBuilding, activePredictions),
    [activeBuilding, activePredictions]
  );

  const alerts = useMemo(
    () => generateAlerts(activeBuilding, activeSimulation, activePredictions),
    [activeBuilding, activeSimulation, activePredictions]
  );

  const historicalRecords = useMemo(
    () => buildHistoricalAnalytics(activeBuilding, forecast.historical),
    [activeBuilding, forecast.historical]
  );

  const handleAuthRequest = useCallback(
    async (endpoint: '/api/auth/login' | '/api/auth/register', username: string, password: string) => {
      setAuthBusy(true);
      setAuthError(null);
      setSaveRunMessage(null);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });
        const payload = (await res.json()) as {
          token?: string;
          user?: AuthUser;
          runs?: SavedSimulationRun[];
          error?: string;
        };
        if (!res.ok || !payload.token || !payload.user) {
          setAuthError(payload.error || 'Authentication failed.');
          return false;
        }
        setAuthToken(payload.token);
        setAuthUser(payload.user);
        setSavedRuns(Array.isArray(payload.runs) ? payload.runs : []);
        setActiveTab('overview');
        setHasEnteredApp(true);
        return true;
      } catch {
        setAuthError('Unable to reach authentication server.');
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const handleLogin = useCallback(
    (username: string, password: string) =>
      handleAuthRequest('/api/auth/login', username, password),
    [handleAuthRequest]
  );

  const handleRegister = useCallback(
    (username: string, password: string) =>
      handleAuthRequest('/api/auth/register', username, password),
    [handleAuthRequest]
  );

  const handleLogout = useCallback(async () => {
    const token = authToken;
    setAuthToken(null);
    setAuthUser(null);
    setSavedRuns([]);
    setAuthError(null);
    setSaveRunMessage(null);
    setHasEnteredApp(false);
    setActiveTab('overview');
    if (token) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Ignore network issues during logout
      }
    }
  }, [authToken]);

  const handleSaveRun = useCallback(
    async (runPayload: {
      label: string;
      format: SimulationInputFormat;
      policy: PolicyType;
      daysCount: number;
      roofAreaM2: number;
      runoffCoefficient: number;
      tankCapacityL: number;
      initialStorageL: number;
      dailyDemandL: number;
      minimumReserveL: number;
      rainfallInput: string;
      totalRainfallMm: number;
      totalInflowL: number;
      totalOverflowL: number;
      totalShortageL: number;
      finalStorageL: number;
    }) => {
      if (!authToken) {
        setAuthError('Please sign in with your username and password to save runs.');
        return;
      }
      setAuthError(null);
      setSaveRunMessage(null);
      try {
        const res = await fetch('/api/auth/runs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(runPayload),
        });
        const data = (await res.json()) as {
          runs?: SavedSimulationRun[];
          error?: string;
        };
        if (!res.ok) {
          if (res.status === 401) {
            setAuthToken(null);
            setAuthUser(null);
            setSavedRuns([]);
          }
          setAuthError(data.error || 'Could not save simulation run.');
          return;
        }
        if (Array.isArray(data.runs)) {
          setSavedRuns(data.runs);
        }
        setSaveRunMessage(`Saved run "${runPayload.label}" to your account.`);
        window.setTimeout(() => setSaveRunMessage(null), 4000);
      } catch {
        setAuthError('Unable to reach server while saving run.');
      }
    },
    [authToken]
  );

  const handleRunWorkflow = useCallback(
    (payload: WorkflowSubmitPayload) => {
      const updatedBuilding: BuildingConfig = {
        ...activeBuilding,
        roofAreaM2: payload.roofAreaM2,
        runoffCoefficient: payload.runoffCoefficient,
        tankCapacityL: payload.tankCapacityL,
        initialStorageL: payload.initialStorageL,
        dailyDemandL: payload.dailyDemandL,
        minimumReserveL: payload.minimumReserveL,
        activePolicy: payload.policy,
      };
      setBuildings((prev) =>
        prev.map((b) => (b.id === updatedBuilding.id ? updatedBuilding : b))
      );

      let nextPreds: RainfallPredictionDay[] = forecast.days.slice(0, payload.daysCount);
      if (payload.format === 'forecast') {
        setCustomWorkflowPredictions(nextPreds);
        setActiveFormatLabel(`Live Forecast (${nextPreds.length} days)`);
      } else if (payload.parsedDailyRainMm && payload.parsedDailyRainMm.length > 0) {
        const baseDate = new Date();
        let rollingSum = 0;
        let prevRain = 0;
        const customSeries: RainfallPredictionDay[] = payload.parsedDailyRainMm.map(
          (rainMm, idx) => {
            const d = new Date(baseDate);
            d.setDate(baseDate.getDate() + idx);
            const dateStr = d.toISOString().slice(0, 10);
            const dayLabel = d.toLocaleDateString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            });
            rollingSum = prevRain + rainMm;
            const item: RainfallPredictionDay = {
              date: dateStr,
              dayLabel,
              forecastMm: rainMm,
              predictedMm: rainMm,
              lowerBoundMm: Math.max(0, Number((rainMm * 0.85).toFixed(1))),
              upperBoundMm: Number((rainMm * 1.15).toFixed(1)),
              tempMeanC: 24,
              humidityPct: rainMm > 0 ? 78 : 55,
              windSpeedKmh: 10,
              prevDayRainMm: prevRain,
              rolling3DayMm: Number((rollingSum / Math.min(3, idx + 1)).toFixed(1)),
              source: 'illustrative',
            };
            prevRain = rainMm;
            return item;
          }
        );
        nextPreds = customSeries;
        setCustomWorkflowPredictions(customSeries);
        setActiveFormatLabel(
          payload.format === 'single'
            ? `Daily Fixed (${payload.parsedDailyRainMm[0]} mm/day × ${payload.parsedDailyRainMm.length}d)`
            : `Custom Series (${payload.parsedDailyRainMm.length} days)`
        );
      }

      setActiveRunLabel(payload.label);
      setActiveRunFormat(payload.format);
      setActiveRainfallInput(payload.rainfallInput);
      setSaveRunMessage(null);
      setAuthError(null);
      setHasRunSimulation(true);
      setSensorState(
        createInitialVirtualSensorState(
          updatedBuilding,
          nextPreds,
          payload.format === 'forecast' ? forecast.source : 'illustrative'
        )
      );
    },
    [activeBuilding, forecast.days, forecast.source]
  );

  const handleNewBlankPrediction = useCallback(() => {
    setWorkflowDraft(EMPTY_WORKFLOW_DRAFT);
    setCustomWorkflowPredictions(null);
    setSaveRunMessage(null);
    setAuthError(null);
    setHasRunSimulation(false);
  }, []);

  const handleGenerateBriefing = useCallback(async () => {
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const context = buildEverydayWaterContext(
        activeBuilding,
        activeSimulation,
        activePredictions,
        alerts,
        forecast.source
      );
      const res = await fetch('/api/ai/briefing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context }),
      });
      const payload = (await res.json()) as Partial<AIBriefingResponse> & { error?: string };
      if (!res.ok || !payload.headline) {
        throw new Error(payload.error || 'Unable to generate your briefing right now.');
      }
      setBriefing(payload as AIBriefingResponse);
    } catch (err) {
      setBriefingError(
        err instanceof Error ? err.message : 'Unable to generate your briefing right now.'
      );
    } finally {
      setBriefingLoading(false);
    }
  }, [activeBuilding, activeSimulation, activePredictions, forecast.source, alerts]);

  const handleAddEstimatedBuilding = useCallback(
    (created: BuildingConfig) => {
      handleSaveBuilding(created);
      setActiveBuildingId(created.id);
      setBriefing(null);
      setBriefingError(null);
      const nextForecast = buildIllustrativeForecast(
        created.locationName,
        created.latitude,
        created.longitude
      );
      setForecast(nextForecast);
      setCustomWorkflowPredictions(null);
      setActiveFormatLabel('Active Forecast');
      setSensorState(
        createInitialVirtualSensorState(created, nextForecast.days, nextForecast.source)
      );
    },
    [handleSaveBuilding]
  );

  const activeNavLabel =
    activeTab === 'vscode'
      ? 'VS Code Package'
      : activeTab === 'scenarios' || activeTab === 'optimization'
        ? 'Scenarios & Optimization'
        : (NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview');

  function navigateTo(tab: ActiveTab) {
    if (tab === 'scenarios') {
      setScenariosInitialSection('scenarios');
      setActiveTab('scenarios_opt');
    } else if (tab === 'optimization') {
      setScenariosInitialSection('optimization');
      setActiveTab('scenarios_opt');
    } else {
      setActiveTab(tab);
    }
    setMobileNavOpen(false);
  }

  if (!hasEnteredApp) {
    return (
      <div key="page-signin" className="aqua-page-enter">
        <SignInPage
          authBusy={authBusy}
          authError={authError}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onClearAuthError={() => setAuthError(null)}
          onContinueAsGuest={() => {
            setAuthError(null);
            setActiveTab('overview');
            setHasEnteredApp(true);
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-5">
          <button
            type="button"
            onClick={() => navigateTo('overview')}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-700 text-white">
              <Droplets className="h-4 w-4" />
            </span>
            <span className="text-base font-extrabold tracking-tight text-slate-900">
              AquaMind
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                  isActive
                    ? 'bg-sky-50 text-sky-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 whitespace-nowrap">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-sky-700' : 'text-slate-400'
                    }`}
                  />
                  {item.label}
                </span>
                {item.id === 'alerts' && alerts.length > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums">
                    {alerts.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => navigateTo('vscode')}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
                activeTab === 'vscode'
                  ? 'bg-sky-50 text-sky-800'
                  : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <FolderArchive className="h-3.5 w-3.5" />
              VS Code Package
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out ({authUser.username})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setHasEnteredApp(false)}
                className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-semibold text-sky-700 transition hover:bg-sky-50"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Sign In Page
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: single row, contextual breadcrumb + 1 primary action */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
              <span className="hidden font-semibold text-slate-800 sm:inline">AquaMind</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <span className="truncate font-semibold text-slate-900">{activeNavLabel}</span>
              {(activeTab !== 'overview' || hasRunSimulation) && (
                <>
                  <span className="hidden text-slate-300 md:inline">·</span>
                  <span className="hidden truncate text-slate-600 md:inline">
                    {activeTab === 'overview' ? activeRunLabel : activeBuilding.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {authUser ? (
              <span className="hidden items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 sm:inline-flex">
                <UserCheck className="h-3.5 w-3.5" />
                {authUser.username}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setHasEnteredApp(false)}
                className="hidden rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:inline-flex"
              >
                Sign In
              </button>
            )}
            {zipNotice && (
              <span className="hidden text-xs font-medium text-emerald-700 sm:inline">
                {zipNotice}
              </span>
            )}
            <button
              type="button"
              onClick={handleDownloadZip}
              disabled={isDownloadingZip}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              {isDownloadingZip ? 'Building ZIP…' : 'Download ZIP'}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
          {zipError && activeTab !== 'vscode' && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              {zipError}
            </div>
          )}

          <div key={activeTab} className="aqua-page-enter">
          {activeTab === 'overview' && (
            <OverviewView
              building={activeBuilding}
              simulation={activeSimulation}
              predictions={activePredictions}
              alerts={alerts}
              dataSource={forecast.source}
              briefing={briefing}
              briefingLoading={briefingLoading}
              briefingError={briefingError}
              sensorState={sensorState}
              hasRunSimulation={hasRunSimulation}
              draft={workflowDraft}
              onChangeDraft={setWorkflowDraft}
              activeFormatLabel={activeFormatLabel}
              activeRunLabel={activeRunLabel}
              activeRunFormat={activeRunFormat}
              activeRainfallInput={activeRainfallInput}
              authUser={authUser}
              savedRuns={savedRuns}
              saveRunMessage={saveRunMessage}
              authError={authError}
              onLogout={handleLogout}
              onRunWorkflow={handleRunWorkflow}
              onEditInputs={() => setHasRunSimulation(false)}
              onNewBlankPrediction={handleNewBlankPrediction}
              onSaveRun={handleSaveRun}
              onToggleSensors={() =>
                setSensorState((prev) => ({ ...prev, isRunning: !prev.isRunning }))
              }
              onGenerateBriefing={handleGenerateBriefing}
              onNavigate={(tab) => {
                if (tab === 'assistant') setAssistantInitialMode('ask');
                navigateTo(tab);
              }}
            />
          )}

          {activeTab === 'sensors' && (
            <VirtualSensorsView
              building={activeBuilding}
              simulation={activeSimulation}
              sensorState={sensorState}
              onToggleRun={() =>
                setSensorState((prev) => ({ ...prev, isRunning: !prev.isRunning }))
              }
              onStepOnce={() =>
                setSensorState((prev) =>
                  stepVirtualSensors(prev, activeBuilding, activePredictions, forecast.source)
                )
              }
              onReset={() =>
                setSensorState(
                  createInitialVirtualSensorState(
                    activeBuilding,
                    activePredictions,
                    forecast.source
                  )
                )
              }
              onChangeSpeed={(speed) =>
                setSensorState((prev) => ({ ...prev, speedMultiplier: speed }))
              }
              onToggleRainOverride={(enabled) =>
                setSensorState((prev) => ({
                  ...prev,
                  rainOverrideEnabled: enabled,
                  rainOrigin: enabled
                    ? 'manual'
                    : forecast.source === 'open-meteo'
                      ? 'weather-api'
                      : 'simulated',
                  currentRainMmHr: enabled ? prev.manualRainMmHr : prev.currentRainMmHr,
                }))
              }
              onChangeManualRain={(rainMmHr) =>
                setSensorState((prev) => ({
                  ...prev,
                  manualRainMmHr: rainMmHr,
                  currentRainMmHr: prev.rainOverrideEnabled ? rainMmHr : prev.currentRainMmHr,
                  rainOrigin: prev.rainOverrideEnabled ? 'manual' : prev.rainOrigin,
                }))
              }
              onChangeDemandMultiplier={(demandMultiplier) =>
                setSensorState((prev) => ({
                  ...prev,
                  demandMultiplier,
                  estimatedDailyDemandL: Math.round(activeBuilding.dailyDemandL * demandMultiplier),
                  next7DaysDemandL: Math.round(activeBuilding.dailyDemandL * demandMultiplier * 7),
                  outflowLpm: Number(
                    ((activeBuilding.dailyDemandL * demandMultiplier) / 1440).toFixed(2)
                  ),
                }))
              }
              onOverrideStorage={(storageL) =>
                setSensorState((prev) => {
                  const clamped = Math.min(activeBuilding.tankCapacityL, Math.max(0, storageL));
                  const riskPct = Math.round(
                    (clamped / Math.max(1, activeBuilding.tankCapacityL)) * 72
                  );
                  return {
                    ...prev,
                    storageL: clamped,
                    overflowRiskPct: clamped >= activeBuilding.tankCapacityL ? 100 : riskPct,
                  };
                })
              }
            />
          )}

          {activeTab === 'assistant' && (
            <EverydayAIView
              key={`${activeBuilding.id}-${assistantInitialMode}`}
              building={activeBuilding}
              simulation={activeSimulation}
              predictions={forecast.days}
              alerts={alerts}
              dataSource={forecast.source}
              briefing={briefing}
              briefingLoading={briefingLoading}
              briefingError={briefingError}
              onGenerateBriefing={handleGenerateBriefing}
              onAddEstimatedBuilding={handleAddEstimatedBuilding}
              initialMode={assistantInitialMode}
            />
          )}

          {activeTab === 'buildings' && (
            <BuildingsView
              buildings={buildings}
              activeBuildingId={activeBuilding.id}
              onSelectBuilding={handleSelectBuilding}
              onSaveBuilding={handleSaveBuilding}
              onDeleteBuilding={handleDeleteBuilding}
              onOpenEasySetup={() => {
                setAssistantInitialMode('home');
                navigateTo('assistant');
              }}
            />
          )}

          {activeTab === 'rainfall' && (
            <RainfallView
              building={activeBuilding}
              forecast={forecast}
              isFetching={isFetchingWeather}
              fetchError={weatherError}
              onFetchLive={handleFetchLiveWeather}
              onUseIllustrative={handleUseIllustrative}
            />
          )}

          {activeTab === 'simulation' && (
            <SimulationView
              building={activeBuilding}
              predictions={forecast.days}
            />
          )}

          {activeTab === 'analytics' && (
            <HistoricalAnalyticsView
              building={activeBuilding}
              records={historicalRecords}
              dataSource={forecast.source}
            />
          )}

          {(activeTab === 'scenarios_opt' ||
            activeTab === 'scenarios' ||
            activeTab === 'optimization') && (
            <ScenariosOptimizationView
              key={scenariosInitialSection}
              building={activeBuilding}
              matrix={scenarioMatrix}
              results={policyComparison.results}
              recommended={policyComparison.recommended}
              reason={policyComparison.reason}
              onApplyPolicy={handleApplyPolicy}
              initialSection={scenariosInitialSection}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsReportsView
              building={activeBuilding}
              alerts={alerts}
              simulation={activeSimulation}
              predictions={forecast.days}
              matrix={scenarioMatrix}
              onDownloadZip={handleDownloadZip}
            />
          )}

          {activeTab === 'vscode' && (
            <VSCodePackageView
              onDownloadZip={handleDownloadZip}
              isDownloading={isDownloadingZip}
              downloadError={zipError}
            />
          )}
          </div>
        </main>
      </div>
    </div>
  );
}
