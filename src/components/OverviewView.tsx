import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  CloudRain,
  Droplets,
  Gauge,
  Info,
  Loader2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { POLICY_LABELS, formatL } from '../engine/waterBalance';
import { getOriginLabel } from '../engine/virtualSensors';
import type {
  AIBriefingResponse,
  ActiveTab,
  AuthUser,
  BuildingConfig,
  DataSourceMode,
  PolicyType,
  RainfallPredictionDay,
  SavedSimulationRun,
  SimulationInputFormat,
  SimulationSummary,
  SystemAlert,
  VirtualSensorState,
} from '../types/aquamind';
import {
  OverviewWorkflowPanel,
  type WorkflowDraftValues,
  type WorkflowSubmitPayload,
} from './OverviewWorkflowPanel';
import { RainfallConfidenceChart } from './RainfallConfidenceChart';
import { TankDigitalTwin } from './TankDigitalTwin';

interface OverviewViewProps {
  building: BuildingConfig;
  simulation: SimulationSummary;
  predictions: RainfallPredictionDay[];
  alerts: SystemAlert[];
  dataSource: DataSourceMode;
  briefing: AIBriefingResponse | null;
  briefingLoading: boolean;
  briefingError: string | null;
  sensorState: VirtualSensorState;
  hasRunSimulation: boolean;
  draft: WorkflowDraftValues;
  onChangeDraft: (next: WorkflowDraftValues) => void;
  activeFormatLabel: string;
  activeRunLabel: string;
  activeRunFormat: SimulationInputFormat;
  activeRainfallInput: string;
  authUser: AuthUser | null;
  savedRuns: SavedSimulationRun[];
  saveRunMessage: string | null;
  authError: string | null;
  onLogout: () => Promise<void>;
  onRunWorkflow: (payload: WorkflowSubmitPayload) => void;
  onEditInputs: () => void;
  onNewBlankPrediction: () => void;
  onSaveRun: (payload: {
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
  }) => Promise<void>;
  onToggleSensors: () => void;
  onGenerateBriefing: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function OverviewView({
  building,
  simulation,
  predictions,
  alerts,
  dataSource,
  briefing,
  briefingLoading,
  briefingError,
  sensorState,
  hasRunSimulation,
  draft,
  onChangeDraft,
  activeFormatLabel,
  activeRunLabel,
  activeRunFormat,
  activeRainfallInput,
  authUser,
  savedRuns,
  saveRunMessage,
  authError,
  onLogout,
  onRunWorkflow,
  onEditInputs,
  onNewBlankPrediction,
  onSaveRun,
  onToggleSensors,
  onGenerateBriefing,
  onNavigate,
}: OverviewViewProps) {
  const activeStorageL = sensorState.storageL;
  const activeDemandL = sensorState.estimatedDailyDemandL;
  const fillPct = (activeStorageL / Math.max(1, building.tankCapacityL)) * 100;
  const endFillPct = (simulation.finalStorageL / Math.max(1, building.tankCapacityL)) * 100;
  const totalDaysSupply = activeDemandL > 0 ? activeStorageL / activeDemandL : 0;

  const firstDay = simulation.days[0];
  const chartData = simulation.days.map((d) => ({
    label: d.dayLabel.split(',')[0],
    storage: d.endingStorageL,
    inflow: d.inflowL,
    overflow: d.overflowL,
    reserve: d.reserveProtectedL,
  }));

  const kpis = [
    {
      label: 'Current Tank Storage',
      value: formatL(activeStorageL),
      sub: `${fillPct.toFixed(0)}% of ${formatL(building.tankCapacityL)}`,
      icon: Droplets,
    },
    {
      label: `${simulation.days.length}-Day Total Rainfall`,
      value: `${simulation.totalRainfallMm.toFixed(1)} mm`,
      sub: `${formatL(simulation.totalInflowL)} roof inflow`,
      icon: CloudRain,
    },
    {
      label: 'Daily Water Demand',
      value: formatL(activeDemandL),
      sub: `≈ ${totalDaysSupply.toFixed(1)} days stored`,
      icon: Gauge,
    },
    {
      label: 'Capture Efficiency',
      value: `${simulation.efficiencyPct.toFixed(1)}%`,
      sub: `${formatL(simulation.totalOverflowL)} overflow loss`,
      icon: TrendingUp,
    },
  ];

  const topAlerts = alerts.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Workflow Page Stepper Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Water Storage Prediction
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {hasRunSimulation
              ? `${activeRunLabel} · ${activeFormatLabel}`
              : 'Enter your own tank and rainfall values to generate your prediction, simulation, and graphs.'}
          </p>
        </div>

        {/* 2-Step Separate-Page Workflow Switcher */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-1 text-xs">
          <button
            type="button"
            onClick={onEditInputs}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition whitespace-nowrap ${
              !hasRunSimulation
                ? 'bg-sky-700 text-white'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="font-mono text-[11px]">1</span>
            Enter Values
          </button>
          <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
          <button
            type="button"
            disabled={!hasRunSimulation}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition whitespace-nowrap ${
              hasRunSimulation
                ? 'bg-sky-700 text-white'
                : 'cursor-not-allowed text-slate-400'
            }`}
          >
            <span className="font-mono text-[11px]">2</span>
            Simulation &amp; Graphs
          </button>
        </div>
      </div>

      {/* Step 1: Clean Empty-by-Default Input Form */}
      {!hasRunSimulation && (
        <div key="overview-step-input" className="aqua-step-enter space-y-6">
          <OverviewWorkflowPanel
            draft={draft}
            onChangeDraft={onChangeDraft}
            authUser={authUser}
            savedRuns={savedRuns}
            onLogout={onLogout}
            onRunWorkflow={onRunWorkflow}
            onClearAll={onNewBlankPrediction}
          />
        </div>
      )}

      {/* Step 2: Prediction, Simulation & Graphs (only after user enters values) */}
      {hasRunSimulation && (
        <div key="overview-step-results" className="aqua-step-enter space-y-6">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">
                Policy: {POLICY_LABELS[simulation.policy]}
              </span>
              <span className="text-slate-300">·</span>
              <span>
                {dataSource === 'open-meteo' && activeRunFormat === 'forecast'
                  ? 'Live Open-Meteo Rainfall'
                  : activeFormatLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onEditInputs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Edit Values
              </button>
              <button
                type="button"
                onClick={onNewBlankPrediction}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                New Blank Prediction
              </button>
              <button
                type="button"
                onClick={() =>
                  void onSaveRun({
                    label: activeRunLabel,
                    format: activeRunFormat,
                    policy: simulation.policy,
                    daysCount: simulation.days.length,
                    roofAreaM2: building.roofAreaM2,
                    runoffCoefficient: building.runoffCoefficient,
                    tankCapacityL: building.tankCapacityL,
                    initialStorageL: building.initialStorageL,
                    dailyDemandL: building.dailyDemandL,
                    minimumReserveL: building.minimumReserveL,
                    rainfallInput: activeRainfallInput,
                    totalRainfallMm: simulation.totalRainfallMm,
                    totalInflowL: simulation.totalInflowL,
                    totalOverflowL: simulation.totalOverflowL,
                    totalShortageL: simulation.totalShortageL,
                    finalStorageL: simulation.finalStorageL,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-800 whitespace-nowrap"
              >
                <Bookmark className="h-3.5 w-3.5" />
                Save Run
              </button>
            </div>
          </div>

          {saveRunMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {saveRunMessage}
            </div>
          )}
          {authError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              {authError}
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {kpis.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">{item.label}</span>
                    <Icon className="h-4 w-4 text-sky-700" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                    {item.value}
                  </div>
                  <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                    {item.sub}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Light 4-Step Prediction Flow Summary */}
          <div className="grid grid-cols-1 items-stretch gap-2 md:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-semibold text-sky-800">1. Your Inputs</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatL(building.tankCapacityL)} tank
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                Start {formatL(building.initialStorageL)} · Use {formatL(building.dailyDemandL)}/day
              </div>
            </div>
            <div className="hidden items-center justify-center text-slate-400 md:flex">
              <ArrowRight className="h-4 w-4" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-semibold text-sky-800">2. Rain Inflow</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatL(simulation.totalInflowL)}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                {simulation.totalRainfallMm.toFixed(1)} mm × {building.roofAreaM2} m² ×{' '}
                {building.runoffCoefficient.toFixed(2)}
              </div>
            </div>
            <div className="hidden items-center justify-center text-slate-400 md:flex">
              <ArrowRight className="h-4 w-4" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-semibold text-sky-800">3. Storage Balance</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatL(simulation.totalSuppliedL)} used
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                Overflow {formatL(simulation.totalOverflowL)} · Shortage {formatL(simulation.totalShortageL)}
              </div>
            </div>
            <div className="hidden items-center justify-center text-slate-400 md:flex">
              <ArrowRight className="h-4 w-4" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-[11px] font-semibold text-sky-800">4. Predicted End Level</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                {formatL(simulation.finalStorageL)} ({endFillPct.toFixed(0)}%)
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-slate-500 tabular-nums">
                Demand met: {simulation.demandCoveragePct.toFixed(1)}%
              </div>
            </div>
          </div>

          {/* Synchronized Virtual Sensors Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Radio
                  className={`h-4 w-4 ${
                    sensorState.isRunning ? 'text-emerald-600' : 'text-slate-400'
                  }`}
                />
                <span className="font-semibold text-slate-900">Virtual Sensors</span>
                <span className="text-slate-300">·</span>
                <span
                  className={`font-semibold ${
                    sensorState.isRunning ? 'text-emerald-700' : 'text-slate-600'
                  }`}
                >
                  {sensorState.isRunning ? 'Live' : 'Paused'}
                </span>
                <span className="text-slate-300">·</span>
                <span className="text-slate-500">{getOriginLabel(sensorState.rainOrigin)}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleSensors}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {sensorState.isRunning ? (
                    <>
                      <Pause className="h-3 w-3" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3" />
                      Start
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('sensors')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 whitespace-nowrap"
                >
                  Open Panel
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-4 text-xs sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <div className="text-[11px] text-slate-500">Rainfall Sensor</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {sensorState.currentRainMmHr.toFixed(1)} mm/hr
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Water-Level Sensor</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatL(sensorState.storageL)} ({fillPct.toFixed(0)}%)
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Flow In / Out</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  +{sensorState.inflowLpm.toFixed(1)} / −{sensorState.outflowLpm.toFixed(1)} L/m
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Demand Sensor</div>
                <div className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums">
                  {formatL(sensorState.estimatedDailyDemandL)}/day
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Overflow Risk</div>
                <div
                  className={`mt-0.5 font-mono font-semibold tabular-nums ${
                    sensorState.overflowRiskPct >= 85
                      ? 'text-red-700'
                      : sensorState.overflowRiskPct >= 65
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {sensorState.overflowRiskPct}%
                </div>
              </div>
            </div>
          </div>

          {/* Tank Digital Twin + Rainfall Prediction Graph */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-5">
              <TankDigitalTwin
                currentStorageL={activeStorageL}
                capacityL={building.tankCapacityL}
                dailyDemandL={activeDemandL}
                minimumReserveL={building.minimumReserveL}
                nextDayInflowL={
                  sensorState.isRunning || sensorState.tickCount > 0
                    ? Math.round(sensorState.inflowLpm * 60 * 24)
                    : (firstDay?.inflowL ?? 0)
                }
                nextDayRainMm={
                  sensorState.isRunning || sensorState.tickCount > 0
                    ? sensorState.currentRainMmHr
                    : (firstDay?.rainfallMm ?? 0)
                }
                projectedEndStorageL={simulation.finalStorageL}
                projectedOverflowL={
                  sensorState.lastOverflowStepL > 0
                    ? sensorState.lastOverflowStepL
                    : simulation.totalOverflowL
                }
                overflowDays={simulation.overflowDays}
                buildingName={activeRunLabel}
              />
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {simulation.days.length}-Day Rainfall Prediction &amp; Confidence Range
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Daily predicted rainfall millimeters with lower–upper uncertainty bounds.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('rainfall')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
                >
                  Full Forecast
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4">
                <RainfallConfidenceChart
                  predictions={predictions}
                  building={building}
                  showForecastBars
                  heightClass="h-64"
                />
              </div>
            </div>
          </div>

          {/* Projected Tank Storage Graph & Alerts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {simulation.days.length}-Day Projected Tank Storage &amp; Overflow
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Capacity {formatL(building.tankCapacityL)} · Safety reserve{' '}
                    {formatL(building.minimumReserveL)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('simulation')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
                >
                  Detailed Table
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-4 h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="storageAreaFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0284c7" stopOpacity={0.26} />
                        <stop offset="95%" stopColor="#0284c7" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#64748b', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid #cbd5e1',
                        fontSize: 12,
                        fontFamily: 'JetBrains Mono, monospace',
                      }}
                      formatter={(value: unknown, name: unknown) => [
                        `${Math.round(Number(value)).toLocaleString()} L`,
                        String(name),
                      ]}
                    />
                    <ReferenceLine
                      y={building.minimumReserveL}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: 'Reserve', position: 'insideTopRight', fill: '#dc2626', fontSize: 10 }}
                    />
                    <Bar dataKey="inflow" name="Roof Inflow" fill="#7dd3fc" radius={[3, 3, 0, 0]} maxBarSize={20} />
                    <Bar dataKey="overflow" name="Overflow Loss" fill="#d97706" radius={[3, 3, 0, 0]} maxBarSize={20} />
                    <Area
                      type="monotone"
                      dataKey="storage"
                      name="Ending Storage"
                      stroke="#0369a1"
                      strokeWidth={2}
                      fill="url(#storageAreaFill)"
                    />
                    <Line
                      type="monotone"
                      dataKey="storage"
                      stroke="#0369a1"
                      strokeWidth={2}
                      dot={{ r: 2.5, fill: '#0369a1' }}
                      legendType="none"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Prediction Alerts ({alerts.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('alerts')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
                >
                  View All
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {topAlerts.length === 0 ? (
                <div className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  No overflow, shortage, or reserve risks detected across your entered values.
                </div>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {topAlerts.map((alert) => {
                    const Icon =
                      alert.severity === 'critical'
                        ? ShieldAlert
                        : alert.severity === 'warning'
                          ? AlertTriangle
                          : Info;
                    const color =
                      alert.severity === 'critical'
                        ? 'text-red-700'
                        : alert.severity === 'warning'
                          ? 'text-amber-700'
                          : 'text-sky-700';
                    return (
                      <div key={alert.id} className="flex items-start justify-between gap-3 py-3">
                        <div className="flex items-start gap-2">
                          <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} />
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {alert.title}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600">
                              {alert.message}
                            </p>
                          </div>
                        </div>
                        <div className={`shrink-0 font-mono text-[11px] font-semibold tabular-nums ${color}`}>
                          {alert.valueLabel}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Plain-English AquaMind AI Briefing Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {briefing ? briefing.headline : 'AquaMind AI Summary'}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {briefing
                      ? briefing.weatherPlainEnglish
                      : 'Ask AquaMind AI to explain your simulation in plain English or use voice chat.'}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onGenerateBriefing}
                  disabled={briefingLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {briefingLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  {briefingLoading ? 'Summarizing…' : briefing ? 'Refresh Summary' : 'Explain Simply'}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('assistant')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 whitespace-nowrap"
                >
                  Open AquaMind AI
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {briefingError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                {briefingError}
              </div>
            )}

            {briefing && (
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs md:grid-cols-3">
                <div>
                  <div className="font-semibold text-slate-500">What to do today</div>
                  <p className="mt-1 leading-relaxed text-slate-800">{briefing.whatToDoToday}</p>
                </div>
                <div>
                  <div className="font-semibold text-slate-500">Watch out for</div>
                  <p className="mt-1 leading-relaxed text-slate-800">{briefing.watchOutFor}</p>
                </div>
                <div>
                  <div className="font-semibold text-emerald-700">Water-saving tip</div>
                  <p className="mt-1 leading-relaxed text-slate-800">{briefing.waterSavingTip}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
