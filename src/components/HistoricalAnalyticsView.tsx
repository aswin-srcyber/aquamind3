import { Download, Droplets, CloudRain, AlertTriangle, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatL } from '../engine/waterBalance';
import { exportHistoricalAnalyticsCsv } from '../utils/exportReports';
import type { BuildingConfig, DataSourceMode, HistoricalDayRecord } from '../types/aquamind';

interface HistoricalAnalyticsViewProps {
  building: BuildingConfig;
  records: HistoricalDayRecord[];
  dataSource: DataSourceMode;
}

export function HistoricalAnalyticsView({
  building,
  records,
  dataSource,
}: HistoricalAnalyticsViewProps) {
  const totalRainMm = records.reduce((sum, r) => sum + r.rainfallMm, 0);
  const totalInflowL = records.reduce((sum, r) => sum + r.inflowL, 0);
  const totalUsageL = records.reduce((sum, r) => sum + r.usageL, 0);
  const totalOverflowL = records.reduce((sum, r) => sum + r.overflowL, 0);
  const overflowEvents = records.filter((r) => r.overflowL > 0);
  const avgStorageL =
    records.length > 0
      ? records.reduce((sum, r) => sum + r.storageL, 0) / records.length
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Historical Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Past {records.length} days for {building.name} ·{' '}
            {dataSource === 'open-meteo'
              ? 'Derived from Open-Meteo observed rainfall'
              : 'Derived from illustrative local rainfall history'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => exportHistoricalAnalyticsCsv(building, records)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-800 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          Export History CSV
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Observed Rainfall</span>
            <CloudRain className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalRainMm.toFixed(1)} mm
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {formatL(totalInflowL)} roof inflow
          </div>
        </div>

        <div className="bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Daily Water Usage</span>
            <Droplets className="h-4 w-4 text-teal-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatL(totalUsageL / Math.max(1, records.length))}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {formatL(totalUsageL)} total supplied
          </div>
        </div>

        <div className="bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Average Storage</span>
            <TrendingUp className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatL(avgStorageL)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {((avgStorageL / Math.max(1, building.tankCapacityL)) * 100).toFixed(0)}% of capacity
          </div>
        </div>

        <div className="bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">Overflow Recorded</span>
            <AlertTriangle className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatL(totalOverflowL)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
            {overflowEvents.length} overflow day{overflowEvents.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Rainfall History & Storage Trend Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Rainfall History &amp; Roof Inflow
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Verified calculation: {building.roofAreaM2} m² × {(building.runoffCoefficient * 100).toFixed(0)}% efficiency ={' '}
            <span className="font-mono font-semibold text-slate-700">
              {(building.roofAreaM2 * building.runoffCoefficient).toFixed(0)} L per mm
            </span>
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={records} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="dayLabel" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis yAxisId="rain" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}mm`} />
                <YAxis yAxisId="vol" orientation="right" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar yAxisId="rain" dataKey="rainfallMm" name="Rainfall (mm)" fill="#38bdf8" radius={[3, 3, 0, 0]} maxBarSize={20} />
                <Bar yAxisId="vol" dataKey="overflowL" name="Overflow (L)" fill="#d97706" radius={[3, 3, 0, 0]} maxBarSize={14} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Tank Storage Trend
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Daily ending storage relative to {formatL(building.tankCapacityL)} capacity and {formatL(building.minimumReserveL)} reserve.
          </p>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={records} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="histStorageFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0369a1" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0369a1" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="dayLabel" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                <YAxis domain={[0, building.tankCapacityL]} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                />
                <ReferenceLine y={building.tankCapacityL} stroke="#0f172a" strokeDasharray="4 4" />
                <ReferenceLine y={building.minimumReserveL} stroke="#dc2626" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="storageL" name="Storage (L)" stroke="#0369a1" strokeWidth={2} fill="url(#histStorageFill)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Daily Water Usage Bar Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-slate-900">
          Daily Water Usage vs Baseline Demand
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Dashed line shows configured daily demand ({formatL(building.dailyDemandL)}/day).
        </p>
        <div className="mt-4 h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={records} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="dayLabel" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${Math.round(v / 1000)}k`} />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 12,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
              />
              <ReferenceLine y={building.dailyDemandL} stroke="#0f172a" strokeDasharray="4 4" />
              <Bar dataKey="usageL" name="Water Supplied (L)" fill="#0d9488" radius={[3, 3, 0, 0]} maxBarSize={26} />
              <Bar dataKey="shortageL" name="Unmet Demand (L)" fill="#dc2626" radius={[3, 3, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Overflow Records Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Daily History &amp; Overflow Records
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Rainfall</th>
                <th className="px-4 py-3 text-right">Roof Inflow</th>
                <th className="px-4 py-3 text-right">Water Used</th>
                <th className="px-4 py-3 text-right">Storage</th>
                <th className="px-4 py-3 text-right">Overflow</th>
                <th className="px-4 py-3 text-right">Fill %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {records.map((r) => (
                <tr key={r.date} className={r.overflowL > 0 ? 'bg-amber-50/50' : 'hover:bg-slate-50'}>
                  <td className="px-4 py-2.5 font-medium text-slate-900 whitespace-nowrap">
                    {r.dayLabel} <span className="font-mono text-[11px] text-slate-400">({r.date})</span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {r.rainfallMm.toFixed(1)} mm
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-sky-700">
                    {formatL(r.inflowL)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-800">
                    {formatL(r.usageL)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatL(r.storageL)}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono tabular-nums ${
                      r.overflowL > 0 ? 'font-semibold text-amber-700' : 'text-slate-500'
                    }`}
                  >
                    {r.overflowL > 0 ? formatL(r.overflowL) : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {r.fillPct.toFixed(1)}%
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
