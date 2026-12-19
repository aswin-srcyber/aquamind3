import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Droplets,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  StepForward,
  Waves,
} from 'lucide-react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatL } from '../engine/waterBalance';
import { SIM_MINUTES_PER_TICK, getOriginLabel } from '../engine/virtualSensors';
import type {
  BuildingConfig,
  SensorStatus,
  SimulationSummary,
  VirtualSensorState,
} from '../types/aquamind';
import { TankDigitalTwin } from './TankDigitalTwin';

interface VirtualSensorsViewProps {
  building: BuildingConfig;
  simulation: SimulationSummary;
  sensorState: VirtualSensorState;
  onToggleRun: () => void;
  onStepOnce: () => void;
  onReset: () => void;
  onChangeSpeed: (speed: 1 | 2 | 4) => void;
  onToggleRainOverride: (enabled: boolean) => void;
  onChangeManualRain: (rainMmHr: number) => void;
  onChangeDemandMultiplier: (multiplier: number) => void;
  onOverrideStorage: (storageL: number) => void;
}

interface SensorCardMeta {
  id: string;
  name: string;
  reading: string;
  unit: string;
  sub: string;
  source: string;
  status: SensorStatus;
  icon: typeof CloudRain;
}

export function VirtualSensorsView({
  building,
  simulation,
  sensorState,
  onToggleRun,
  onStepOnce,
  onReset,
  onChangeSpeed,
  onToggleRainOverride,
  onChangeManualRain,
  onChangeDemandMultiplier,
  onOverrideStorage,
}: VirtualSensorsViewProps) {
  const cap = Math.max(1, building.tankCapacityL);
  const fillPct = (sensorState.storageL / cap) * 100;
  const remainingCapL = Math.max(0, cap - sensorState.storageL);
  const daysSupply =
    sensorState.estimatedDailyDemandL > 0
      ? sensorState.storageL / sensorState.estimatedDailyDemandL
      : 0;
  const demandBalanceL = sensorState.storageL - sensorState.estimatedDailyDemandL;

  const rainStatus: SensorStatus =
    sensorState.currentRainMmHr >= 25
      ? 'critical'
      : sensorState.currentRainMmHr >= 12
        ? 'warning'
        : 'nominal';

  const levelStatus: SensorStatus =
    sensorState.storageL <= building.minimumReserveL
      ? 'critical'
      : fillPct <= 22 || fillPct >= 92
        ? 'warning'
        : 'nominal';

  const flowStatus: SensorStatus =
    sensorState.inflowLpm > sensorState.outflowLpm * 4 && sensorState.inflowLpm > 10
      ? 'warning'
      : 'nominal';

  const demandStatus: SensorStatus =
    sensorState.demandMultiplier >= 1.45 || demandBalanceL < 0 ? 'warning' : 'nominal';

  const overflowStatus: SensorStatus =
    sensorState.lastOverflowStepL > 0
      ? 'critical'
      : sensorState.overflowRiskPct >= 75
        ? 'warning'
        : 'nominal';

  const sensors: SensorCardMeta[] = [
    {
      id: 'V-RAIN-01',
      name: 'Virtual Rainfall Sensor',
      reading: sensorState.currentRainMmHr.toFixed(1),
      unit: 'mm/hr',
      sub: `${sensorState.cumulativeRainMm.toFixed(2)} mm total logged`,
      source: getOriginLabel(sensorState.rainOrigin),
      status: rainStatus,
      icon: CloudRain,
    },
    {
      id: 'V-LVL-01',
      name: 'Virtual Water-Level Sensor',
      reading: Math.round(sensorState.storageL).toLocaleString(),
      unit: `L (${fillPct.toFixed(1)}%)`,
      sub: `${daysSupply.toFixed(1)} days of current demand`,
      source: 'Calculated (Water Balance)',
      status: levelStatus,
      icon: Droplets,
    },
    {
      id: 'V-FLOW-01',
      name: 'Virtual Water-Flow Sensor',
      reading: `+${sensorState.inflowLpm.toFixed(1)} / −${sensorState.outflowLpm.toFixed(1)}`,
      unit: 'L/min',
      sub: `In ${formatL(sensorState.totalInflowL)} · Out ${formatL(sensorState.totalOutflowL)}`,
      source: 'Derived (Roof & Demand)',
      status: flowStatus,
      icon: Waves,
    },
    {
      id: 'V-DEM-01',
      name: 'Virtual Water-Demand Sensor',
      reading: Math.round(sensorState.estimatedDailyDemandL).toLocaleString(),
      unit: 'L/day',
      sub: `7d req: ${formatL(sensorState.next7DaysDemandL)} (${demandBalanceL >= 0 ? '+' : '−'}${formatL(Math.abs(demandBalanceL))} vs today)`,
      source: sensorState.demandMultiplier === 1 ? 'Building Baseline' : 'Adjusted Estimate',
      status: demandStatus,
      icon: Gauge,
    },
    {
      id: 'V-OVF-01',
      name: 'Virtual Overflow Sensor',
      reading: `${sensorState.overflowRiskPct}`,
      unit: '% risk',
      sub:
        sensorState.lastOverflowStepL > 0
          ? `Spilling ${formatL(sensorState.lastOverflowStepL)} now`
          : `${formatL(remainingCapL)} headroom left`,
      source: 'Threshold Monitor',
      status: overflowStatus,
      icon: AlertTriangle,
    },
  ];

  const recentRows = [...sensorState.samples].reverse().slice(0, 12);
  const nextStepInflowL = sensorState.inflowLpm * SIM_MINUTES_PER_TICK;

  return (
    <div className="space-y-6">
      {/* Header & Simulation Controls */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Virtual Sensor Monitoring System
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Software-only virtual sensors synchronized with {building.name} ·{' '}
            <span>{getOriginLabel(sensorState.rainOrigin)}</span> · Last update{' '}
            <span className="font-mono text-slate-800">{sensorState.lastUpdatedAt}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold">
            <Activity
              className={`h-3.5 w-3.5 ${
                sensorState.isRunning ? 'text-emerald-600' : 'text-slate-400'
              }`}
            />
            <span className={sensorState.isRunning ? 'text-emerald-700' : 'text-slate-600'}>
              {sensorState.isRunning ? 'Live Simulation Running' : 'Simulation Paused'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleRun}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 whitespace-nowrap"
          >
            {sensorState.isRunning ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Start
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStepOnce}
            title={`Advance ${SIM_MINUTES_PER_TICK} simulated minutes`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <StepForward className="h-3.5 w-3.5" />
            +{SIM_MINUTES_PER_TICK}m
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onChangeSpeed(spd)}
                className={`rounded-md px-2.5 py-1 font-mono font-semibold transition ${
                  sensorState.speedMultiplier === spd
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 5 Virtual Sensor Readout Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
        {sensors.map((s) => {
          const Icon = s.icon;
          const StatusIcon =
            s.status === 'critical'
              ? ShieldAlert
              : s.status === 'warning'
                ? AlertTriangle
                : CheckCircle2;
          const statusColor =
            s.status === 'critical'
              ? 'text-red-700'
              : s.status === 'warning'
                ? 'text-amber-700'
                : 'text-emerald-700';
          const statusText =
            s.status === 'critical'
              ? 'Critical'
              : s.status === 'warning'
                ? 'Warning'
                : 'Normal';

          return (
            <div
              key={s.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-sky-700">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="font-mono text-[10px] font-semibold text-slate-500">
                      {s.id}
                    </span>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${statusColor}`}>
                    <StatusIcon className="h-3.5 w-3.5" />
                    {statusText}
                  </span>
                </div>

                <h2 className="mt-2 text-xs font-semibold text-slate-900">{s.name}</h2>

                <div className="mt-2 flex flex-wrap items-baseline gap-1.5">
                  <span className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {s.reading}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">{s.unit}</span>
                </div>

                <p className="mt-1 font-mono text-[11px] text-slate-600 tabular-nums">{s.sub}</p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-500">
                <span className="truncate">{s.source}</span>
                <span className="shrink-0 font-mono tabular-nums">{sensorState.lastUpdatedAt}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Synced Digital Twin + Manual Virtual Sensor Controls */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-5">
          <TankDigitalTwin
            currentStorageL={sensorState.storageL}
            capacityL={building.tankCapacityL}
            dailyDemandL={sensorState.estimatedDailyDemandL}
            minimumReserveL={building.minimumReserveL}
            nextDayInflowL={Math.round(nextStepInflowL)}
            nextDayRainMm={sensorState.currentRainMmHr}
            projectedEndStorageL={simulation.finalStorageL}
            projectedOverflowL={
              sensorState.lastOverflowStepL > 0
                ? sensorState.lastOverflowStepL
                : sensorState.totalOverflowL
            }
            overflowDays={simulation.overflowDays}
            buildingName={`${building.name} (Synced)`}
          />
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 xl:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Manual Virtual Sensor Controls
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Override virtual readings anytime to test heavy storms, dry spells, or high household usage.
                </p>
              </div>
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                Tick #{sensorState.tickCount} · {SIM_MINUTES_PER_TICK} sim min/step
              </span>
            </div>

            <div className="mt-5 space-y-5">
              {/* Rainfall Source & Slider */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={sensorState.rainOverrideEnabled}
                      onChange={(e) => onToggleRainOverride(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 accent-sky-700"
                    />
                    Manual rainfall sensor override
                  </label>
                  <span className="font-mono font-semibold text-sky-700 tabular-nums">
                    {sensorState.rainOverrideEnabled
                      ? `${sensorState.manualRainMmHr.toFixed(1)} mm/hr (Manual)`
                      : `${sensorState.currentRainMmHr.toFixed(1)} mm/hr (${getOriginLabel(sensorState.rainOrigin)})`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={45}
                  step={0.5}
                  value={
                    sensorState.rainOverrideEnabled
                      ? sensorState.manualRainMmHr
                      : sensorState.currentRainMmHr
                  }
                  onChange={(e) => {
                    if (!sensorState.rainOverrideEnabled) onToggleRainOverride(true);
                    onChangeManualRain(Number(e.target.value));
                  }}
                  className="w-full accent-sky-700"
                />
                <div className="flex justify-between font-mono text-[10px] text-slate-400">
                  <span>0 mm/hr (Dry)</span>
                  <span>15 mm/hr (Heavy)</span>
                  <span>30 mm/hr (Storm)</span>
                  <span>45 mm/hr (Extreme)</span>
                </div>
              </div>

              {/* Water Demand Multiplier */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800">Virtual water demand rate</span>
                  <span className="font-mono font-semibold text-teal-700 tabular-nums">
                    {(sensorState.demandMultiplier * 100).toFixed(0)}% ({formatL(sensorState.estimatedDailyDemandL)}/day)
                  </span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  value={sensorState.demandMultiplier}
                  onChange={(e) => onChangeDemandMultiplier(Number(e.target.value))}
                  className="w-full accent-teal-700"
                />
              </div>

              {/* Direct Tank Water Level Set */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800">Set current water level</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatL(sensorState.storageL)} ({fillPct.toFixed(1)}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={building.tankCapacityL}
                  step={100}
                  value={Math.round(sensorState.storageL)}
                  onChange={(e) => onOverrideStorage(Number(e.target.value))}
                  className="w-full accent-slate-800"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 px-3.5 py-2.5 font-mono text-[11px] text-slate-600 tabular-nums">
            <span>
              Total Inflow: <strong className="text-sky-700">{formatL(sensorState.totalInflowL)}</strong>
            </span>
            <span>
              Total Used: <strong className="text-teal-700">{formatL(sensorState.totalOutflowL)}</strong>
            </span>
            <span>
              Overflow: <strong className={sensorState.totalOverflowL > 0 ? 'text-amber-700' : 'text-emerald-700'}>{formatL(sensorState.totalOverflowL)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Real-Time Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Real-Time Flow &amp; Rainfall Rate
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Incoming rainwater (L/min), outgoing demand (L/min), and rainfall intensity (mm/hr).
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={sensorState.samples} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="simTimeLabel" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis yAxisId="flow" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v} L/m`} />
                <YAxis yAxisId="rain" orientation="right" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v} mm`} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="rain" dataKey="rainfallMmHr" name="Rain (mm/hr)" fill="#bae6fd" radius={[3, 3, 0, 0]} maxBarSize={16} />
                <Line yAxisId="flow" type="monotone" dataKey="inflowLpm" name="Inflow (L/min)" stroke="#0369a1" strokeWidth={2} dot={false} isAnimationActive={false} />
                <Line yAxisId="flow" type="monotone" dataKey="outflowLpm" name="Outflow (L/min)" stroke="#0d9488" strokeWidth={2} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Real-Time Tank Level &amp; Overflow Events
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Dynamic water level (L) with capacity limit, protected reserve, and spill discharge.
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={sensorState.samples} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="liveSensorLevelFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.04} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="simTimeLabel" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis domain={[0, building.tankCapacityL]} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={building.tankCapacityL} stroke="#0f172a" strokeDasharray="4 4" />
                <ReferenceLine y={building.minimumReserveL} stroke="#dc2626" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="storageL" name="Storage (L)" stroke="#0369a1" strokeWidth={2} fill="url(#liveSensorLevelFill)" isAnimationActive={false} />
                <Bar dataKey="overflowStepL" name="Overflow (L)" fill="#d97706" radius={[3, 3, 0, 0]} maxBarSize={14} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Sensor Alerts */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Virtual Sensor Alerts ({sensorState.alerts.length})
        </h2>
        {sensorState.alerts.length === 0 ? (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            All five virtual sensors report normal operating readings.
          </div>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {sensorState.alerts.map((a) => {
              const Icon = a.severity === 'critical' ? ShieldAlert : AlertTriangle;
              const tone = a.severity === 'critical' ? 'text-red-700' : 'text-amber-700';
              return (
                <div key={a.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="flex items-start gap-2.5">
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} />
                    <div>
                      <div className="text-xs font-semibold text-slate-900">
                        {a.title} · <span className="font-normal text-slate-500">{a.sensorName}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{a.message}</p>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {a.timestamp}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Historical Virtual Sensor Readings Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Recent Virtual Sensor Readings (Latest {recentRows.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Sim Time</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3">Data Source</th>
                <th className="px-4 py-3 text-right">Rain Rate</th>
                <th className="px-4 py-3 text-right">Inflow</th>
                <th className="px-4 py-3 text-right">Outflow</th>
                <th className="px-4 py-3 text-right">Storage</th>
                <th className="px-4 py-3 text-right">Overflow</th>
                <th className="px-4 py-3 text-right">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentRows.map((row) => (
                <tr
                  key={row.id}
                  className={row.overflowStepL > 0 ? 'bg-amber-50/50' : 'hover:bg-slate-50'}
                >
                  <td className="px-4 py-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                    {row.simTimeLabel}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">
                    {row.updatedAtLabel}
                  </td>
                  <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                    {getOriginLabel(row.origin)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-sky-700">
                    {row.rainfallMmHr.toFixed(1)} mm/hr
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-sky-700">
                    +{row.inflowLpm.toFixed(1)} L/m
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-teal-700">
                    −{row.outflowLpm.toFixed(1)} L/m
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatL(row.storageL)} ({row.fillPct.toFixed(1)}%)
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                      row.overflowStepL > 0 ? 'font-semibold text-amber-700' : 'text-slate-400'
                    }`}
                  >
                    {row.overflowStepL > 0 ? formatL(row.overflowStepL) : '—'}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                      row.overflowRiskPct >= 85
                        ? 'text-red-700'
                        : row.overflowRiskPct >= 65
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {row.overflowRiskPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
