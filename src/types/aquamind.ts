export type PolicyType = 'retention' | 'release' | 'hybrid';

export type RainfallScenario = 'dry' | 'normal' | 'heavy';
export type ConsumptionScenario = 'low' | 'normal' | 'high';
export type SimulationInputFormat = 'forecast' | 'single' | 'series';

export interface AuthUser {
  username: string;
  createdAt: string;
}

export interface SavedSimulationRun {
  id: string;
  createdAt: string;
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
}

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type DataSourceMode = 'open-meteo' | 'illustrative';

export type ActiveTab =
  | 'overview'
  | 'sensors'
  | 'assistant'
  | 'buildings'
  | 'rainfall'
  | 'simulation'
  | 'analytics'
  | 'scenarios_opt'
  | 'scenarios'
  | 'optimization'
  | 'alerts'
  | 'vscode';

export type SensorStatus = 'nominal' | 'warning' | 'critical';
export type SensorDataOrigin = 'weather-api' | 'simulated' | 'manual';

export interface VirtualSensorSample {
  id: number;
  simTimeLabel: string;
  updatedAtLabel: string;
  rainfallMmHr: number;
  rainfallStepMm: number;
  inflowLpm: number;
  outflowLpm: number;
  storageL: number;
  fillPct: number;
  overflowStepL: number;
  overflowRiskPct: number;
  origin: SensorDataOrigin;
}

export interface VirtualSensorAlert {
  id: string;
  sensorName: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  timestamp: string;
}

export interface VirtualSensorState {
  tickCount: number;
  simMinutesElapsed: number;
  lastUpdatedAt: string;
  isRunning: boolean;
  speedMultiplier: 1 | 2 | 4;
  rainOverrideEnabled: boolean;
  manualRainMmHr: number;
  demandMultiplier: number;
  currentRainMmHr: number;
  cumulativeRainMm: number;
  rainOrigin: SensorDataOrigin;
  storageL: number;
  inflowLpm: number;
  outflowLpm: number;
  totalInflowL: number;
  totalOutflowL: number;
  totalOverflowL: number;
  lastOverflowStepL: number;
  overflowRiskPct: number;
  timeToFullMin: number | null;
  estimatedDailyDemandL: number;
  next7DaysDemandL: number;
  samples: VirtualSensorSample[];
  alerts: VirtualSensorAlert[];
}

export interface SmartRecommendation {
  id: string;
  severity: AlertSeverity;
  headline: string;
  detail: string;
  suggestedPolicy?: PolicyType;
  actionLabel?: string;
}

export interface HistoricalDayRecord {
  date: string;
  dayLabel: string;
  rainfallMm: number;
  inflowL: number;
  usageL: number;
  storageL: number;
  overflowL: number;
  shortageL: number;
  fillPct: number;
  source: 'historical' | 'illustrative';
}

export interface AIBriefingResponse {
  headline: string;
  weatherPlainEnglish: string;
  whatToDoToday: string;
  watchOutFor: string;
  checklist: string[];
  waterSavingTip: string;
}

export interface AIHomeEstimate {
  name: string;
  locationName: string;
  latitude: number;
  longitude: number;
  roofAreaM2: number;
  runoffCoefficient: number;
  tankCapacityL: number;
  initialStorageL: number;
  dailyDemandL: number;
  minimumReserveL: number;
  activePolicy: PolicyType;
  explanation: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  hasPhoto?: boolean;
  timestamp: string;
}

export interface BuildingConfig {
  id: string;
  name: string;
  locationName: string;
  latitude: number;
  longitude: number;
  roofAreaM2: number;
  runoffCoefficient: number;
  tankCapacityL: number;
  initialStorageL: number;
  dailyDemandL: number;
  minimumReserveL: number;
  activePolicy: PolicyType;
  notes?: string;
}

export interface WeatherDay {
  date: string;
  rainfallMm: number;
  tempMaxC: number;
  tempMinC: number;
  humidityPct: number;
  windSpeedKmh: number;
  source: 'historical' | 'forecast' | 'illustrative';
}

export interface RainfallPredictionDay {
  date: string;
  dayLabel: string;
  forecastMm: number;
  predictedMm: number;
  lowerBoundMm: number;
  upperBoundMm: number;
  tempMeanC: number;
  humidityPct: number;
  windSpeedKmh: number;
  prevDayRainMm: number;
  rolling3DayMm: number;
  source: DataSourceMode;
}

export interface ModelMetric {
  model: string;
  family: string;
  maeMm: number;
  rmseMm: number;
  r2Score: number;
  notes: string;
  isSelected: boolean;
}

export interface DailySimulationRow {
  dayIndex: number;
  date: string;
  dayLabel: string;
  rainfallMm: number;
  inflowL: number;
  demandL: number;
  preReleaseL: number;
  startingStorageL: number;
  availableL: number;
  overflowL: number;
  suppliedL: number;
  shortageL: number;
  endingStorageL: number;
  reserveProtectedL: number;
  fillPct: number;
  reserveBreachRisk: boolean;
}

export interface SimulationSummary {
  policy: PolicyType;
  days: DailySimulationRow[];
  totalRainfallMm: number;
  totalInflowL: number;
  totalDemandL: number;
  totalSuppliedL: number;
  totalOverflowL: number;
  totalShortageL: number;
  totalPreReleaseL: number;
  finalStorageL: number;
  minStorageL: number;
  maxStorageL: number;
  avgFillPct: number;
  efficiencyPct: number;
  demandCoveragePct: number;
  overflowDays: number;
  shortageDays: number;
  waterSavedL: number;
  objectiveScore: number;
}

export interface ScenarioCell {
  rainfallScenario: RainfallScenario;
  consumptionScenario: ConsumptionScenario;
  rainfallMultiplier: number;
  demandMultiplier: number;
  totalInflowL: number;
  totalDemandL: number;
  totalOverflowL: number;
  totalShortageL: number;
  finalStorageL: number;
  efficiencyPct: number;
  recommendedPolicy: PolicyType;
  riskLevel: AlertSeverity;
}

export interface SystemAlert {
  id: string;
  severity: AlertSeverity;
  category:
    | 'overflow'
    | 'tank_full'
    | 'low_storage'
    | 'reserve_risk'
    | 'shortage'
    | 'heavy_rain'
    | 'high_demand';
  title: string;
  message: string;
  date: string;
  valueLabel: string;
  recommendedAction: string;
}

export interface UserProfile {
  name: string;
  email: string;
  role: string;
  organization: string;
}
