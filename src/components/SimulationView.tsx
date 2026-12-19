import { useMemo, useState } from 'react';
import { Download, RotateCcw } from 'lucide-react';
import {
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
import {
  POLICY_LABELS,
  formatL,
  runWaterBalanceSimulation,
} from '../engine/waterBalance';
import { exportDailyWaterReportCsv } from '../utils/exportReports';
import type {
  BuildingConfig,
  PolicyType,
  RainfallPredictionDay,
} from '../types/aquamind';

interface SimulationViewProps {
  building: BuildingConfig;
  predictions: RainfallPredictionDay[];
}

export function SimulationView({ building, predictions }: SimulationViewProps) {
  const [policy, setPolicy] = useState<PolicyType>(building.activePolicy);
  const [rainMultiplier, setRainMultiplier] = useState<number>(1);
  const [demandMultiplier, setDemandMultiplier] = useState<number>(1);
  const [runoffOverride, setRunoffOverride] = useState<number>(building.runoffCoefficient);
  const [protectReserve, setProtectReserve] = useState<boolean>(true);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(0);

  const simBuilding = useMemo(
    () => ({ ...building, runoffCoefficient: runoffOverride }),
    [building, runoffOverride]
  );

  const sim = useMemo(
    () =>
      runWaterBalanceSimulation(simBuilding, predictions, policy, {
        rainfallMultiplier: rainMultiplier,
        demandMultiplier,
        protectReserve,
      }),
    [simBuilding, predictions, policy, rainMultiplier, demandMultiplier, protectReserve]
  );

  const selectedDay = sim.days[Math.min(selectedDayIdx, Math.max(0, sim.days.length - 1))];

  const chartData = sim.days.map((d) => ({
    label: d.dayLabel.split(',')[0],
    inflow: d.inflowL,
    supplied: d.suppliedL,
    overflow: d.overflowL,
    preRelease: d.preReleaseL,
    storage: d.endingStorageL,
  }));

  function resetControls() {
    setPolicy(building.activePolicy);
    setRainMultiplier(1);
    setDemandMultiplier(1);
    setRunoffOverride(building.runoffCoefficient);
    setProtectReserve(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Water Balance Simulation Engine
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Adjust rainfall, demand, runoff efficiency, and policy to inspect daily storage, overflow, and protected reserve.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetControls}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => exportDailyWaterReportCsv(simBuilding, sim)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export Daily CSV
          </button>
        </div>
      </div>

      {/* Controls + Live Formula Panel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Simulation Inputs</h2>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              {(['retention', 'release', 'hybrid'] as PolicyType[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPolicy(p)}
                  className={`rounded-md px-3 py-1.5 font-semibold transition ${
                    policy === p
                      ? 'bg-white text-sky-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {POLICY_LABELS[p]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <label className="block text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700">Rainfall Scale</span>
                <span className="font-mono font-semibold text-sky-700 tabular-nums">
                  {(rainMultiplier * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.2}
                step={0.05}
                value={rainMultiplier}
                onChange={(e) => setRainMultiplier(Number(e.target.value))}
                className="mt-2 w-full accent-sky-700"
              />
            </label>

            <label className="block text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700">Demand Scale</span>
                <span className="font-mono font-semibold text-sky-700 tabular-nums">
                  {(demandMultiplier * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1.8}
                step={0.05}
                value={demandMultiplier}
                onChange={(e) => setDemandMultiplier(Number(e.target.value))}
                className="mt-2 w-full accent-sky-700"
              />
            </label>

            <label className="block text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-slate-700">Runoff Coeff. (C)</span>
                <span className="font-mono font-semibold text-sky-700 tabular-nums">
                  {runoffOverride.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={0.98}
                step={0.01}
                value={runoffOverride}
                onChange={(e) => setRunoffOverride(Number(e.target.value))}
                className="mt-2 w-full accent-sky-700"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={protectReserve}
                onChange={(e) => setProtectReserve(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-sky-700"
              />
              Protect minimum reserve ({formatL(building.minimumReserveL)})
            </label>

            <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs tabular-nums">
              <span className="text-slate-600">
                Inflow <strong className="text-slate-900">{formatL(sim.totalInflowL)}</strong>
              </span>
              <span className="text-slate-600">
                Overflow{' '}
                <strong className={sim.totalOverflowL > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                  {formatL(sim.totalOverflowL)}
                </strong>
              </span>
              <span className="text-slate-600">
                Shortage{' '}
                <strong className={sim.totalShortageL > 0 ? 'text-red-700' : 'text-emerald-700'}>
                  {formatL(sim.totalShortageL)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Formula Verification Card */}
        {selectedDay && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Step-by-Step Balance · Day {selectedDay.dayIndex}
              </h2>
              <span className="font-mono text-xs text-slate-500">{selectedDay.date}</span>
            </div>

            <div className="mt-3 space-y-2 font-mono text-xs tabular-nums">
              <div className="flex items-center justify-between gap-2 rounded bg-slate-50 px-3 py-2">
                <span className="text-slate-600">
                  I = {selectedDay.rainfallMm.toFixed(1)} mm × {simBuilding.roofAreaM2} m² ×{' '}
                  {simBuilding.runoffCoefficient.toFixed(2)}
                </span>
                <strong className="shrink-0 text-sky-700">
                  {formatL(selectedDay.inflowL)} ({(selectedDay.inflowL / 1000).toFixed(2)} m³)
                </strong>
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                <span className="text-slate-600">
                  Available = {formatL(selectedDay.startingStorageL)} − {formatL(selectedDay.preReleaseL)} + {formatL(selectedDay.inflowL)}
                </span>
                <strong className="text-slate-900">{formatL(selectedDay.availableL)}</strong>
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                <span className="text-slate-600">
                  Overflow = max(0, {formatL(selectedDay.availableL)} − {formatL(building.tankCapacityL)})
                </span>
                <strong className={selectedDay.overflowL > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                  {formatL(selectedDay.overflowL)}
                </strong>
              </div>
              <div className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                <span className="text-slate-600">
                  Supplied (reserve {formatL(selectedDay.reserveProtectedL)})
                </span>
                <strong className="text-slate-900">{formatL(selectedDay.suppliedL)}</strong>
              </div>
              <div className="flex items-center justify-between rounded border border-sky-200 bg-sky-50 px-3 py-2">
                <span className="font-semibold text-sky-900">S_new = Ending Storage</span>
                <strong className="text-sky-900">{formatL(selectedDay.endingStorageL)}</strong>
              </div>
            </div>
            <p className="mt-2.5 text-[11px] text-slate-500">
              Click any row in the daily ledger below to inspect that day&apos;s exact water balance equation.
            </p>
          </div>
        )}
      </div>

      {/* Simulation Trajectory Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Daily Water Flows &amp; Storage Level ({POLICY_LABELS[policy]})
        </h2>
        <div className="mt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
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
              />
              <ReferenceLine
                y={building.tankCapacityL}
                stroke="#0f172a"
                strokeDasharray="4 4"
                label={{ value: 'Capacity', position: 'insideTopRight', fill: '#0f172a', fontSize: 10 }}
              />
              <ReferenceLine
                y={protectReserve ? building.minimumReserveL : 0}
                stroke="#dc2626"
                strokeDasharray="3 3"
              />
              <Bar dataKey="inflow" name="Inflow (L)" fill="#38bdf8" radius={[3, 3, 0, 0]} maxBarSize={20} />
              <Bar dataKey="supplied" name="Supplied (L)" fill="#0d9488" radius={[3, 3, 0, 0]} maxBarSize={20} />
              <Bar dataKey="overflow" name="Overflow (L)" fill="#d97706" radius={[3, 3, 0, 0]} maxBarSize={20} />
              <Line
                type="monotone"
                dataKey="storage"
                name="Ending Storage (L)"
                stroke="#0f172a"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#0f172a' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Daily Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3 text-right">Rain (mm)</th>
                <th className="px-4 py-3 text-right">Inflow</th>
                <th className="px-4 py-3 text-right">Pre-Release</th>
                <th className="px-4 py-3 text-right">Overflow</th>
                <th className="px-4 py-3 text-right">Supplied</th>
                <th className="px-4 py-3 text-right">Shortage</th>
                <th className="px-4 py-3 text-right">Ending Storage</th>
                <th className="px-4 py-3 text-right">Fill %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sim.days.map((row, idx) => (
                <tr
                  key={row.date}
                  onClick={() => setSelectedDayIdx(idx)}
                  className={`cursor-pointer transition hover:bg-slate-50 ${
                    idx === selectedDayIdx ? 'bg-sky-50/70' : ''
                  }`}
                >
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    Day {row.dayIndex} · {row.dayLabel.split(',')[0]}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {row.rainfallMm.toFixed(1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-sky-700">
                    {formatL(row.inflowL)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                    {formatL(row.preReleaseL)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                      row.overflowL > 0 ? 'font-semibold text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {formatL(row.overflowL)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {formatL(row.suppliedL)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                      row.shortageL > 0 ? 'font-semibold text-red-700' : 'text-slate-500'
                    }`}
                  >
                    {formatL(row.shortageL)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatL(row.endingStorageL)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {row.fillPct.toFixed(1)}%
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
