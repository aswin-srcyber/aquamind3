import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeRainInflowL, formatL } from '../engine/waterBalance';
import type { BuildingConfig, RainfallPredictionDay } from '../types/aquamind';

interface RainfallConfidenceChartProps {
  predictions: RainfallPredictionDay[];
  building: BuildingConfig;
  showForecastBars?: boolean;
  heightClass?: string;
}

interface ChartPoint {
  label: string;
  date: string;
  forecast: number;
  predicted: number;
  lower: number;
  spread: number;
  upper: number;
  inflowL: number;
}

export function RainfallConfidenceChart({
  predictions,
  building,
  showForecastBars = true,
  heightClass = 'h-64',
}: RainfallConfidenceChartProps) {
  const data: ChartPoint[] = predictions.map((d) => ({
    label: d.dayLabel.split(',')[0],
    date: d.date,
    forecast: d.forecastMm,
    predicted: d.predictedMm,
    lower: d.lowerBoundMm,
    spread: Math.max(0, Number((d.upperBoundMm - d.lowerBoundMm).toFixed(1))),
    upper: d.upperBoundMm,
    inflowL: Math.round(
      computeRainInflowL(d.predictedMm, building.roofAreaM2, building.runoffCoefficient)
    ),
  }));

  return (
    <div>
      <div className={`${heightClass} w-full`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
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
              tickFormatter={(v) => `${v} mm`}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const pt = payload[0]?.payload as ChartPoint | undefined;
                if (!pt) return null;
                return (
                  <div className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs shadow-sm">
                    <div className="font-semibold text-slate-900">
                      {pt.label} · <span className="font-mono text-slate-500">{pt.date}</span>
                    </div>
                    <dl className="mt-1.5 space-y-1 font-mono text-[11px] tabular-nums">
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-600">Predicted</dt>
                        <dd className="font-semibold text-sky-700">{pt.predicted.toFixed(1)} mm</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-600">Confidence range</dt>
                        <dd className="text-slate-900">
                          {pt.lower.toFixed(1)}–{pt.upper.toFixed(1)} mm
                        </dd>
                      </div>
                      {showForecastBars && (
                        <div className="flex justify-between gap-4">
                          <dt className="text-slate-600">Raw forecast</dt>
                          <dd className="text-slate-700">{pt.forecast.toFixed(1)} mm</dd>
                        </div>
                      )}
                      <div className="flex justify-between gap-4 border-t border-slate-100 pt-1">
                        <dt className="text-slate-600">Expected inflow</dt>
                        <dd className="font-semibold text-slate-900">{formatL(pt.inflowL)}</dd>
                      </div>
                    </dl>
                  </div>
                );
              }}
            />
            {/* True floating confidence band: transparent lower + shaded spread */}
            <Area
              type="monotone"
              dataKey="lower"
              stackId="ci"
              stroke="none"
              fill="transparent"
              isAnimationActive={false}
              legendType="none"
            />
            <Area
              type="monotone"
              dataKey="spread"
              stackId="ci"
              name="Confidence range"
              stroke="#38bdf8"
              strokeWidth={1}
              strokeDasharray="3 3"
              fill="#7dd3fc"
              fillOpacity={0.35}
            />
            {showForecastBars && (
              <Bar
                dataKey="forecast"
                name="External forecast"
                fill="#cbd5e1"
                radius={[3, 3, 0, 0]}
                maxBarSize={20}
              />
            )}
            <Line
              type="monotone"
              dataKey="predicted"
              name="Predicted rainfall (mm)"
              stroke="#0369a1"
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: '#0369a1', stroke: '#ffffff', strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: '#0369a1' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 bg-sky-700" />
          Daily Predicted Rainfall (mm)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-3 rounded-xs border border-dashed border-sky-400 bg-sky-200/70" />
          Confidence Range (Lower–Upper)
        </span>
        {showForecastBars && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-300" />
            Raw External Forecast
          </span>
        )}
      </div>
    </div>
  );
}
