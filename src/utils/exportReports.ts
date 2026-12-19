import type {
  BuildingConfig,
  HistoricalDayRecord,
  RainfallPredictionDay,
  ScenarioCell,
  SimulationSummary,
} from '../types/aquamind';

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'building';
}

export function exportDailyWaterReportCsv(
  building: BuildingConfig,
  sim: SimulationSummary
): void {
  const headers = [
    'Day',
    'Date',
    'Rainfall (mm)',
    'Inflow (L)',
    'Starting Storage (L)',
    'Pre-Release (L)',
    'Available (L)',
    'Overflow (L)',
    'Demand (L)',
    'Supplied (L)',
    'Shortage (L)',
    'Ending Storage (L)',
    'Fill (%)',
    'Reserve Protected (L)',
  ];
  const rows = sim.days.map((d) => [
    d.dayIndex,
    d.date,
    d.rainfallMm,
    d.inflowL,
    d.startingStorageL,
    d.preReleaseL,
    d.availableL,
    d.overflowL,
    d.demandL,
    d.suppliedL,
    d.shortageL,
    d.endingStorageL,
    d.fillPct,
    d.reserveProtectedL,
  ]);
  const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(csv, `aquamind-daily-water-${slug(building.name)}-${sim.policy}.csv`, 'text/csv;charset=utf-8');
}

export function exportRainfallPredictionCsv(
  building: BuildingConfig,
  predictions: RainfallPredictionDay[]
): void {
  const headers = [
    'Date',
    'Source',
    'Raw Forecast (mm)',
    'ML Predicted (mm)',
    'Lower Bound (mm)',
    'Upper Bound (mm)',
    'Humidity (%)',
    'Wind (km/h)',
    'Mean Temp (C)',
    'Prev Day Rain (mm)',
    '3-Day Rolling Avg (mm)',
  ];
  const rows = predictions.map((p) => [
    p.date,
    p.source,
    p.forecastMm,
    p.predictedMm,
    p.lowerBoundMm,
    p.upperBoundMm,
    p.humidityPct,
    p.windSpeedKmh,
    p.tempMeanC,
    p.prevDayRainMm,
    p.rolling3DayMm,
  ]);
  const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(csv, `aquamind-rainfall-prediction-${slug(building.name)}.csv`, 'text/csv;charset=utf-8');
}

export function exportScenarioComparisonCsv(
  building: BuildingConfig,
  matrix: ScenarioCell[]
): void {
  const headers = [
    'Rainfall Scenario',
    'Consumption Scenario',
    'Rain Multiplier',
    'Demand Multiplier',
    'Total Inflow (L)',
    'Total Demand (L)',
    'Total Overflow (L)',
    'Total Shortage (L)',
    'Final Storage (L)',
    'Efficiency (%)',
    'Recommended Policy',
    'Risk Level',
  ];
  const rows = matrix.map((c) => [
    c.rainfallScenario,
    c.consumptionScenario,
    c.rainfallMultiplier,
    c.demandMultiplier,
    c.totalInflowL,
    c.totalDemandL,
    c.totalOverflowL,
    c.totalShortageL,
    c.finalStorageL,
    c.efficiencyPct,
    c.recommendedPolicy,
    c.riskLevel,
  ]);
  const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(csv, `aquamind-scenario-matrix-${slug(building.name)}.csv`, 'text/csv;charset=utf-8');
}

export function exportWaterSavingsJson(
  building: BuildingConfig,
  sim: SimulationSummary,
  matrix: ScenarioCell[],
  predictions: RainfallPredictionDay[]
): void {
  const payload = {
    generatedAt: new Date().toISOString(),
    building,
    activePolicy: sim.policy,
    summary: {
      totalRainfallMm: sim.totalRainfallMm,
      totalInflowL: sim.totalInflowL,
      totalSuppliedL: sim.totalSuppliedL,
      totalOverflowL: sim.totalOverflowL,
      totalShortageL: sim.totalShortageL,
      efficiencyPct: sim.efficiencyPct,
      demandCoveragePct: sim.demandCoveragePct,
      waterSavedL: sim.waterSavedL,
      objectiveScore: sim.objectiveScore,
    },
    predictions,
    dailySimulation: sim.days,
    scenarioMatrix: matrix,
  };
  downloadBlob(
    JSON.stringify(payload, null, 2),
    `aquamind-report-${slug(building.name)}.json`,
    'application/json;charset=utf-8'
  );
}

export function exportHistoricalAnalyticsCsv(
  building: BuildingConfig,
  records: HistoricalDayRecord[]
): void {
  const headers = [
    'Date',
    'Source',
    'Rainfall (mm)',
    'Roof Inflow (L)',
    'Water Usage (L)',
    'Ending Storage (L)',
    'Overflow Loss (L)',
    'Shortage (L)',
    'Fill (%)',
  ];
  const rows = records.map((r) => [
    r.date,
    r.source,
    r.rainfallMm,
    r.inflowL,
    r.usageL,
    r.storageL,
    r.overflowL,
    r.shortageL,
    r.fillPct,
  ]);
  const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  downloadBlob(
    csv,
    `aquamind-historical-analytics-${slug(building.name)}.csv`,
    'text/csv;charset=utf-8'
  );
}
