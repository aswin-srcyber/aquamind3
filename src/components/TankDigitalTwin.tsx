import { AlertTriangle, CheckCircle2, Droplets, ShieldAlert } from 'lucide-react';
import { formatL } from '../engine/waterBalance';

interface TankDigitalTwinProps {
  currentStorageL: number;
  capacityL: number;
  dailyDemandL: number;
  minimumReserveL: number;
  nextDayInflowL: number;
  nextDayRainMm: number;
  projectedEndStorageL: number;
  projectedOverflowL: number;
  overflowDays: number;
  buildingName: string;
}

export function TankDigitalTwin({
  currentStorageL,
  capacityL,
  dailyDemandL,
  minimumReserveL,
  nextDayInflowL,
  nextDayRainMm,
  projectedEndStorageL,
  projectedOverflowL,
  overflowDays,
  buildingName,
}: TankDigitalTwinProps) {
  const safeCap = Math.max(1, capacityL);
  const fillPct = Math.min(100, Math.max(0, (currentStorageL / safeCap) * 100));
  const reservePct = Math.min(90, Math.max(0, (minimumReserveL / safeCap) * 100));
  const projectedPct = Math.min(100, Math.max(0, (projectedEndStorageL / safeCap) * 100));

  const totalDaysSupply = dailyDemandL > 0 ? currentStorageL / dailyDemandL : 0;
  const usableDaysAboveReserve =
    dailyDemandL > 0 ? Math.max(0, currentStorageL - minimumReserveL) / dailyDemandL : 0;

  const isOverflowActive = currentStorageL + nextDayInflowL > capacityL || projectedOverflowL > 0;
  const hasIncomingWater = nextDayInflowL > 0;

  const status = isOverflowActive
    ? {
        label: overflowDays > 0 ? `Overflow Risk (${overflowDays}d)` : 'Overflow Risk',
        color: 'text-amber-700',
        icon: AlertTriangle,
        waterGrad: 'from-sky-600 via-sky-500 to-cyan-400',
      }
    : fillPct <= reservePct + 5
      ? {
          label: 'Near Reserve Limit',
          color: 'text-red-700',
          icon: ShieldAlert,
          waterGrad: 'from-amber-600 via-amber-500 to-sky-400',
        }
      : {
          label: 'Nominal Level',
          color: 'text-emerald-700',
          icon: CheckCircle2,
          waterGrad: 'from-sky-700 via-sky-600 to-sky-400',
        };

  const StatusIcon = status.icon;
  const streamWidthPx = hasIncomingWater
    ? Math.min(12, Math.max(4, Math.round(nextDayRainMm / 4) + 3))
    : 0;

  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Tank Digital Twin</h2>
          <p className="mt-0.5 text-xs text-slate-500">{buildingName}</p>
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-semibold ${status.color}`}>
          <StatusIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{status.label}</span>
        </div>
      </div>

      <div className="my-4 flex flex-col items-center gap-5 sm:flex-row sm:items-center">
        {/* Physical tank assembly with incoming roof pipe & overflow spillway */}
        <div className="relative flex w-48 shrink-0 flex-col items-center pt-5">
          {/* Incoming roof water pipe */}
          <div className="absolute left-12 top-0 flex flex-col items-center">
            <div className="flex items-center gap-1.5">
              <div className="h-3 w-12 rounded-l-full border border-slate-400 bg-slate-200" />
              <div className="flex items-center gap-1 text-[10px] font-mono font-semibold text-sky-700 tabular-nums whitespace-nowrap">
                <Droplets className="h-3 w-3 shrink-0" />
                <span>+{formatL(nextDayInflowL)}/d</span>
              </div>
            </div>
          </div>

          <div className="relative flex items-stretch">
            {/* Tank cutaway container */}
            <div className="relative h-60 w-36 overflow-hidden rounded-lg border-2 border-slate-300 bg-slate-100">
              {/* Animated incoming water stream inside tank */}
              {hasIncomingWater && (
                <div
                  className="aqua-flow-stream pointer-events-none absolute left-10 top-0 z-20 rounded-b opacity-85"
                  style={{
                    width: `${streamWidthPx}px`,
                    height: `${Math.max(12, 100 - fillPct)}%`,
                  }}
                  title={`Incoming rain inflow: ${formatL(nextDayInflowL)}`}
                />
              )}

              {/* Graduated percentage & liter ticks */}
              <div className="pointer-events-none absolute inset-y-0 left-0 z-30 flex flex-col justify-between py-2 pl-1.5 text-[9px] font-mono text-slate-600 tabular-nums">
                <span>100%</span>
                <span>75%</span>
                <span>50%</span>
                <span>25%</span>
                <span>0%</span>
              </div>

              {/* Dual-layer animated water body */}
              <div
                className="absolute inset-x-0 bottom-0 z-10 transition-all duration-700 ease-out"
                style={{ height: `${fillPct}%` }}
              >
                <div className="relative -top-2.5 h-3.5 w-full overflow-hidden">
                  <svg
                    className="aqua-wave-track-slow absolute inset-0 h-3.5 w-[200%] text-sky-300/70"
                    viewBox="0 0 240 16"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M0 9 Q 30 15, 60 9 T 120 9 T 180 9 T 240 9 L 240 16 L 0 16 Z"
                      fill="currentColor"
                    />
                  </svg>
                  <svg
                    className="aqua-wave-track absolute inset-0 h-3.5 w-[200%] text-sky-400"
                    viewBox="0 0 240 16"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M0 8 Q 30 0, 60 8 T 120 8 T 180 8 T 240 8 L 240 16 L 0 16 Z"
                      fill="currentColor"
                    />
                  </svg>
                </div>
                <div className={`h-full w-full bg-gradient-to-t ${status.waterGrad} opacity-95`} />
              </div>

              {/* Projected day-10 marker */}
              <div
                className="pointer-events-none absolute inset-x-0 z-30 border-t-2 border-dashed border-slate-800/80 transition-all duration-500"
                style={{ bottom: `${projectedPct}%` }}
              >
                <span className="absolute right-1 -top-4 rounded bg-slate-900 px-1 py-0.5 font-mono text-[9px] font-medium text-white tabular-nums">
                  10d {projectedPct.toFixed(0)}%
                </span>
              </div>

              {/* Protected minimum reserve line */}
              <div
                className="pointer-events-none absolute inset-x-0 z-30 border-t-2 border-red-600/85"
                style={{ bottom: `${reservePct}%` }}
              >
                <span className="absolute bottom-0.5 right-1 font-mono text-[9px] font-semibold text-red-700 tabular-nums">
                  Reserve
                </span>
              </div>
            </div>

            {/* External overflow spillway spout & animated overflow stream */}
            <div className="relative w-8 shrink-0">
              <div
                className={`absolute left-0 top-3 h-2.5 w-6 rounded-r border border-l-0 ${
                  isOverflowActive
                    ? 'border-amber-500 bg-amber-100'
                    : 'border-slate-300 bg-slate-200'
                }`}
                title="Overflow spillway"
              />
              {isOverflowActive && (
                <>
                  <div className="aqua-overflow-stream pointer-events-none absolute left-5 top-4 h-44 w-1.5 rounded-b opacity-90" />
                  <span className="absolute left-1 top-8 font-mono text-[8px] font-bold uppercase text-amber-700">
                    Spill
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Overflow caption below pipe */}
          <div className="mt-2 flex w-full items-center justify-between px-1 text-[10px] font-mono tabular-nums">
            <span className="text-slate-500">Cap: {formatL(capacityL)}</span>
            <span className={isOverflowActive ? 'font-semibold text-amber-700' : 'text-emerald-700'}>
              {isOverflowActive ? 'Overflow expected' : 'No spill'}
            </span>
          </div>
        </div>

        {/* Numeric summary with consistency verification */}
        <div className="flex w-full flex-1 flex-col gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500">Current Level</div>
            <div className="mt-0.5 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {fillPct.toFixed(1)}%
            </div>
            <div className="font-mono text-xs text-slate-500 tabular-nums">
              {formatL(currentStorageL)} / {formatL(capacityL)}
            </div>
          </div>

          <div className="h-px bg-slate-100" />

          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Days of demand stored</dt>
              <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                {totalDaysSupply.toFixed(1)} days
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Usable above reserve</dt>
              <dd className="font-mono font-medium text-slate-700 tabular-nums">
                {usableDaysAboveReserve.toFixed(1)} days
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Freeboard headroom</dt>
              <dd className="font-mono font-medium text-slate-900 tabular-nums">
                {formatL(Math.max(0, capacityL - currentStorageL))}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Day-1 incoming rain</dt>
              <dd className="font-mono font-medium text-sky-700 tabular-nums">
                {formatL(nextDayInflowL)} ({nextDayRainMm.toFixed(1)} mm)
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Protected reserve</dt>
              <dd className="font-mono font-medium text-red-700 tabular-nums">
                {formatL(minimumReserveL)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">10-day overflow loss</dt>
              <dd
                className={`font-mono font-semibold tabular-nums ${
                  projectedOverflowL > 0 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {formatL(projectedOverflowL)}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-500">
        Animated pipe shows Day-1 incoming roof water; amber spillway activates whenever forecast inflow exceeds tank capacity.
      </p>
    </div>
  );
}
