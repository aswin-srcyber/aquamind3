import { POLICY_LABELS, formatL } from '../engine/waterBalance';
import type {
  BuildingConfig,
  DataSourceMode,
  RainfallPredictionDay,
  SimulationSummary,
  SystemAlert,
} from '../types/aquamind';

export function buildEverydayWaterContext(
  building: BuildingConfig,
  simulation: SimulationSummary,
  predictions: RainfallPredictionDay[],
  alerts: SystemAlert[],
  dataSource: DataSourceMode
): string {
  const fillPct = (
    (building.initialStorageL / Math.max(1, building.tankCapacityL)) *
    100
  ).toFixed(1);
  const totalDaysSupply = (
    building.initialStorageL / Math.max(1, building.dailyDemandL)
  ).toFixed(1);
  const usableDaysAboveReserve = (
    Math.max(0, building.initialStorageL - building.minimumReserveL) /
    Math.max(1, building.dailyDemandL)
  ).toFixed(1);
  const inflowCheck = `${simulation.totalRainfallMm.toFixed(1)} mm × ${building.roofAreaM2} m² × ${building.runoffCoefficient.toFixed(2)} = ${formatL(simulation.totalInflowL)} (${(simulation.totalInflowL / 1000).toFixed(2)} m³)`;

  const upcomingDays = predictions
    .slice(0, 10)
    .map(
      (d) =>
        `${d.dayLabel}: ${d.predictedMm.toFixed(1)} mm rain (range ${d.lowerBoundMm.toFixed(
          1
        )}-${d.upperBoundMm.toFixed(1)} mm)`
    )
    .join('; ');

  const alertLines =
    alerts.length > 0
      ? alerts.slice(0, 5).map((a) => `- [${a.severity}] ${a.title}: ${a.valueLabel}`).join('\n')
      : '- None (no overflow or shortage risk detected)';

  return [
    `Place: ${building.name} (${building.locationName})`,
    `Data source: ${dataSource === 'open-meteo' ? 'Live Open-Meteo weather forecast' : 'Sample local weather profile'}`,
    `Roof size: ${building.roofAreaM2} m² (collection efficiency ${Math.round(building.runoffCoefficient * 100)}%)`,
    `Tank: ${formatL(building.initialStorageL)} stored right now out of ${formatL(building.tankCapacityL)} capacity (${fillPct}% full)`,
    `Emergency minimum reserve: ${formatL(building.minimumReserveL)}`,
    `Daily water use: ${formatL(building.dailyDemandL)}/day (total stored supply ≈ ${totalDaysSupply} days; usable above reserve ≈ ${usableDaysAboveReserve} days)`,
    `Current tank strategy: ${POLICY_LABELS[building.activePolicy]}`,
    `10-day rainfall & inflow verification: ${inflowCheck}`,
    `10-day outlook: ${formatL(simulation.totalOverflowL)} overflow lost, ${formatL(simulation.totalShortageL)} shortfall, ${formatL(simulation.finalStorageL)} left on day 10.`,
    `Daily rain forecast: ${upcomingDays}`,
    `Active alerts:\n${alertLines}`,
  ].join('\n');
}
