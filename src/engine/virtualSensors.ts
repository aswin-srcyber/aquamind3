import { computeRainInflowL, formatL } from './waterBalance';
import type {
  BuildingConfig,
  DataSourceMode,
  RainfallPredictionDay,
  SensorDataOrigin,
  SensorStatus,
  VirtualSensorAlert,
  VirtualSensorSample,
  VirtualSensorState,
} from '../types/aquamind';

export const SIM_MINUTES_PER_TICK = 15;
const MAX_SENSOR_HISTORY = 28;

function formatSimClock(totalMinutes: number): string {
  const days = Math.floor(totalMinutes / 1440);
  const rem = totalMinutes % 1440;
  const hh = String(Math.floor(rem / 60)).padStart(2, '0');
  const mm = String(rem % 60).padStart(2, '0');
  return days > 0 ? `D${days + 1} ${hh}:${mm}` : `${hh}:${mm}`;
}

function nowClock(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getBaselineRainMmHr(
  predictions: RainfallPredictionDay[],
  tickIndex: number,
  dataSource: DataSourceMode
): { rainMmHr: number; origin: SensorDataOrigin } {
  const day = predictions[tickIndex % Math.max(1, predictions.length)];
  const dailyMm = day?.predictedMm ?? 0;
  // Convert daily rainfall into a natural diurnal shower pulse (concentrated over ~6 wet hours)
  const wave = 0.55 + 0.45 * Math.sin((tickIndex / 5) * Math.PI);
  const hourly = Math.max(0, (dailyMm / 6) * wave);
  return {
    rainMmHr: round2(hourly),
    origin: dataSource === 'open-meteo' ? 'weather-api' : 'simulated',
  };
}

function evaluateOverflowRiskPct(
  storageL: number,
  capacityL: number,
  netLpm: number,
  lastOverflowStepL: number
): { riskPct: number; timeToFullMin: number | null } {
  if (lastOverflowStepL > 0 || storageL >= capacityL) {
    return { riskPct: 100, timeToFullMin: 0 };
  }
  const fillPct = (storageL / Math.max(1, capacityL)) * 100;
  const remainingL = Math.max(0, capacityL - storageL);
  const timeToFullMin = netLpm > 0.05 ? Math.round(remainingL / netLpm) : null;

  let risk = fillPct * 0.72;
  if (timeToFullMin !== null) {
    if (timeToFullMin <= 60) risk += 38;
    else if (timeToFullMin <= 180) risk += 24;
    else if (timeToFullMin <= 480) risk += 12;
  }
  return {
    riskPct: Math.min(100, Math.max(0, Math.round(risk))),
    timeToFullMin,
  };
}

function buildAlerts(
  building: BuildingConfig,
  state: {
    storageL: number;
    currentRainMmHr: number;
    demandMultiplier: number;
    lastOverflowStepL: number;
    overflowRiskPct: number;
    timeToFullMin: number | null;
    estimatedDailyDemandL: number;
  },
  timestamp: string
): VirtualSensorAlert[] {
  const alerts: VirtualSensorAlert[] = [];
  const cap = Math.max(1, building.tankCapacityL);
  const fillPct = (state.storageL / cap) * 100;

  if (state.lastOverflowStepL > 0) {
    alerts.push({
      id: 'vs-overflow-active',
      sensorName: 'Virtual Overflow Sensor',
      severity: 'critical',
      title: 'Overflow spillway active',
      message: `Tank is at 100% (${formatL(cap)}) and discharging ${formatL(state.lastOverflowStepL)} excess water during the latest ${SIM_MINUTES_PER_TICK}-min interval.`,
      timestamp,
    });
  } else if (fillPct >= 90 || state.overflowRiskPct >= 82) {
    alerts.push({
      id: 'vs-overflow-risk',
      sensorName: 'Virtual Overflow Sensor',
      severity: 'warning',
      title: 'Approaching full tank capacity',
      message: `Tank is ${fillPct.toFixed(1)}% full with ${formatL(cap - state.storageL)} remaining.${
        state.timeToFullMin !== null
          ? ` Estimated ${state.timeToFullMin} min to full at current inflow rate.`
          : ''
      }`,
      timestamp,
    });
  }

  if (state.storageL <= building.minimumReserveL) {
    alerts.push({
      id: 'vs-reserve-breach',
      sensorName: 'Virtual Water-Level Sensor',
      severity: 'critical',
      title: 'Tank at protected minimum reserve',
      message: `Stored water (${formatL(state.storageL)}) has reached the protected reserve (${formatL(building.minimumReserveL)}). Non-essential draw is restricted.`,
      timestamp,
    });
  } else if (fillPct <= 22) {
    alerts.push({
      id: 'vs-low-level',
      sensorName: 'Virtual Water-Level Sensor',
      severity: 'warning',
      title: 'Low tank water level',
      message: `Only ${fillPct.toFixed(1)}% (${formatL(state.storageL)}) remains in the tank.`,
      timestamp,
    });
  }

  if (state.currentRainMmHr >= 12) {
    alerts.push({
      id: 'vs-heavy-rain',
      sensorName: 'Virtual Rainfall Sensor',
      severity: state.currentRainMmHr >= 25 ? 'critical' : 'warning',
      title: 'Heavy rainfall rate detected',
      message: `Current rainfall rate is ${state.currentRainMmHr.toFixed(1)} mm/hr (${formatL(
        computeRainInflowL(state.currentRainMmHr, building.roofAreaM2, building.runoffCoefficient)
      )}/hr potential roof inflow).`,
      timestamp,
    });
  }

  if (state.demandMultiplier >= 1.45) {
    alerts.push({
      id: 'vs-demand-spike',
      sensorName: 'Virtual Water-Demand Sensor',
      severity: 'warning',
      title: 'Unusual water demand spike',
      message: `Estimated demand is ${(state.demandMultiplier * 100).toFixed(0)}% of baseline (${formatL(state.estimatedDailyDemandL)}/day).`,
      timestamp,
    });
  }

  return alerts;
}

export function stepVirtualSensors(
  prev: VirtualSensorState,
  building: BuildingConfig,
  predictions: RainfallPredictionDay[],
  dataSource: DataSourceMode
): VirtualSensorState {
  const nextTick = prev.tickCount + 1;
  const nextSimMinutes = prev.simMinutesElapsed + SIM_MINUTES_PER_TICK;
  const cap = Math.max(100, building.tankCapacityL);
  const reserve = Math.min(cap * 0.9, Math.max(0, building.minimumReserveL));

  const baseRain = getBaselineRainMmHr(predictions, Math.floor(nextTick / 6), dataSource);
  const currentRainMmHr = prev.rainOverrideEnabled
    ? Math.max(0, prev.manualRainMmHr)
    : baseRain.rainMmHr;
  const origin: SensorDataOrigin = prev.rainOverrideEnabled ? 'manual' : baseRain.origin;

  const rainStepMm = (currentRainMmHr / 60) * SIM_MINUTES_PER_TICK;
  // Uses corrected AquaMind physics: 1 mm rain × 1 m² = 1 Liter
  const inflowStepL = computeRainInflowL(
    rainStepMm,
    building.roofAreaM2,
    building.runoffCoefficient
  );
  const inflowLpm = inflowStepL / SIM_MINUTES_PER_TICK;

  const estimatedDailyDemandL = Math.max(0, building.dailyDemandL * prev.demandMultiplier);
  const targetOutflowStepL = (estimatedDailyDemandL / 1440) * SIM_MINUTES_PER_TICK;

  const availableBeforeDemand = prev.storageL + inflowStepL;
  const overflowStepL = Math.max(0, availableBeforeDemand - cap);
  const afterOverflow = availableBeforeDemand - overflowStepL;
  const usable = Math.max(0, afterOverflow - reserve);
  const actualOutflowStepL = Math.min(targetOutflowStepL, usable);
  const outflowLpm = actualOutflowStepL / SIM_MINUTES_PER_TICK;

  const nextStorageL = Math.min(cap, Math.max(0, afterOverflow - actualOutflowStepL));
  const fillPct = (nextStorageL / cap) * 100;
  const netLpm = inflowLpm - outflowLpm;
  const { riskPct, timeToFullMin } = evaluateOverflowRiskPct(
    nextStorageL,
    cap,
    netLpm,
    overflowStepL
  );

  const updatedAt = nowClock();
  const sample: VirtualSensorSample = {
    id: nextTick,
    simTimeLabel: formatSimClock(nextSimMinutes),
    updatedAtLabel: updatedAt,
    rainfallMmHr: round2(currentRainMmHr),
    rainfallStepMm: round2(rainStepMm),
    inflowLpm: round2(inflowLpm),
    outflowLpm: round2(outflowLpm),
    storageL: round1(nextStorageL),
    fillPct: round1(fillPct),
    overflowStepL: round1(overflowStepL),
    overflowRiskPct: riskPct,
    origin,
  };

  const alerts = buildAlerts(
    building,
    {
      storageL: nextStorageL,
      currentRainMmHr,
      demandMultiplier: prev.demandMultiplier,
      lastOverflowStepL: overflowStepL,
      overflowRiskPct: riskPct,
      timeToFullMin,
      estimatedDailyDemandL,
    },
    updatedAt
  );

  return {
    ...prev,
    tickCount: nextTick,
    simMinutesElapsed: nextSimMinutes,
    lastUpdatedAt: updatedAt,
    currentRainMmHr: round2(currentRainMmHr),
    cumulativeRainMm: round2(prev.cumulativeRainMm + rainStepMm),
    rainOrigin: origin,
    storageL: round1(nextStorageL),
    inflowLpm: round2(inflowLpm),
    outflowLpm: round2(outflowLpm),
    totalInflowL: round1(prev.totalInflowL + inflowStepL),
    totalOutflowL: round1(prev.totalOutflowL + actualOutflowStepL),
    totalOverflowL: round1(prev.totalOverflowL + overflowStepL),
    lastOverflowStepL: round1(overflowStepL),
    overflowRiskPct: riskPct,
    timeToFullMin,
    estimatedDailyDemandL: round1(estimatedDailyDemandL),
    next7DaysDemandL: round1(estimatedDailyDemandL * 7),
    samples: [...prev.samples.slice(-(MAX_SENSOR_HISTORY - 1)), sample],
    alerts,
  };
}

export function createInitialVirtualSensorState(
  building: BuildingConfig,
  predictions: RainfallPredictionDay[],
  dataSource: DataSourceMode
): VirtualSensorState {
  const startStorage = Math.min(building.tankCapacityL, Math.max(0, building.initialStorageL));
  const baseRain = getBaselineRainMmHr(predictions, 0, dataSource);
  const initialOutflowLpm = building.dailyDemandL / 1440;
  const updatedAt = nowClock();

  const initial: VirtualSensorState = {
    tickCount: 0,
    simMinutesElapsed: 0,
    lastUpdatedAt: updatedAt,
    isRunning: false,
    speedMultiplier: 1,
    rainOverrideEnabled: false,
    manualRainMmHr: Math.max(2, round1(baseRain.rainMmHr)),
    demandMultiplier: 1,
    currentRainMmHr: baseRain.rainMmHr,
    cumulativeRainMm: 0,
    rainOrigin: baseRain.origin,
    storageL: round1(startStorage),
    inflowLpm: 0,
    outflowLpm: round2(initialOutflowLpm),
    totalInflowL: 0,
    totalOutflowL: 0,
    totalOverflowL: 0,
    lastOverflowStepL: 0,
    overflowRiskPct: Math.round((startStorage / Math.max(1, building.tankCapacityL)) * 72),
    timeToFullMin: null,
    estimatedDailyDemandL: building.dailyDemandL,
    next7DaysDemandL: building.dailyDemandL * 7,
    samples: [
      {
        id: 0,
        simTimeLabel: '00:00',
        updatedAtLabel: updatedAt,
        rainfallMmHr: round2(baseRain.rainMmHr),
        rainfallStepMm: 0,
        inflowLpm: 0,
        outflowLpm: round2(initialOutflowLpm),
        storageL: round1(startStorage),
        fillPct: round1((startStorage / Math.max(1, building.tankCapacityL)) * 100),
        overflowStepL: 0,
        overflowRiskPct: Math.round((startStorage / Math.max(1, building.tankCapacityL)) * 72),
        origin: baseRain.origin,
      },
    ],
    alerts: [],
  };

  initial.alerts = buildAlerts(
    building,
    {
      storageL: startStorage,
      currentRainMmHr: baseRain.rainMmHr,
      demandMultiplier: 1,
      lastOverflowStepL: 0,
      overflowRiskPct: initial.overflowRiskPct,
      timeToFullMin: null,
      estimatedDailyDemandL: building.dailyDemandL,
    },
    updatedAt
  );

  return initial;
}

export function getSensorStatusLabel(status: SensorStatus): string {
  if (status === 'critical') return 'Critical';
  if (status === 'warning') return 'Warning';
  return 'Active';
}

export function getOriginLabel(origin: SensorDataOrigin): string {
  if (origin === 'weather-api') return 'Weather API (Open-Meteo)';
  if (origin === 'manual') return 'Manual Override';
  return 'Simulated Data';
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
