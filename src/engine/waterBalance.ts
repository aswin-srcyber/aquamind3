import type {
  BuildingConfig,
  ConsumptionScenario,
  DailySimulationRow,
  HistoricalDayRecord,
  PolicyType,
  RainfallPredictionDay,
  RainfallScenario,
  ScenarioCell,
  SimulationSummary,
  SmartRecommendation,
  SystemAlert,
  WeatherDay,
} from '../types/aquamind';

export const POLICY_LABELS: Record<PolicyType, string> = {
  retention: 'Retention',
  release: 'Release',
  hybrid: 'Hybrid',
};

export const POLICY_DESCRIPTIONS: Record<PolicyType, string> = {
  retention:
    'Keeps storage as full as possible to guard against dry spells and unmet demand. Higher overflow risk during consecutive storms.',
  release:
    'Pre-releases water ahead of heavy rain forecasts to preserve freeboard headroom and minimize overflow losses.',
  hybrid:
    'Balances drought protection and overflow prevention by releasing excess only when high rainfall threatens capacity.',
};

export const RAINFALL_MULTIPLIERS: Record<RainfallScenario, number> = {
  dry: 0.45,
  normal: 1.0,
  heavy: 1.75,
};

export const DEMAND_MULTIPLIERS: Record<ConsumptionScenario, number> = {
  low: 0.75,
  normal: 1.0,
  high: 1.35,
};

export const DEFAULT_BUILDINGS: BuildingConfig[] = [
  {
    id: 'bldg-civic-block-a',
    name: 'Civic Campus — Block A',
    locationName: 'Bengaluru, IN',
    latitude: 12.9716,
    longitude: 77.5946,
    roofAreaM2: 200,
    runoffCoefficient: 0.8,
    tankCapacityL: 10000,
    initialStorageL: 4000,
    dailyDemandL: 2000,
    minimumReserveL: 1000,
    activePolicy: 'hybrid',
    notes: 'Reference blueprint building with sloped RCC catchment roof and underground sump.',
  },
  {
    id: 'bldg-library-annex',
    name: 'University Library Annex',
    locationName: 'Pune, IN',
    latitude: 18.5204,
    longitude: 73.8567,
    roofAreaM2: 460,
    runoffCoefficient: 0.85,
    tankCapacityL: 25000,
    initialStorageL: 14500,
    dailyDemandL: 3400,
    minimumReserveL: 3000,
    activePolicy: 'retention',
    notes: 'High-efficiency metal roof feeding non-potable cooling and landscape cisterns.',
  },
  {
    id: 'bldg-tech-hostel',
    name: 'Innovation Hostel Wing',
    locationName: 'Chennai, IN',
    latitude: 13.0827,
    longitude: 80.2707,
    roofAreaM2: 320,
    runoffCoefficient: 0.78,
    tankCapacityL: 18000,
    initialStorageL: 12800,
    dailyDemandL: 4200,
    minimumReserveL: 2000,
    activePolicy: 'release',
    notes: 'Monsoon-exposed residential wing with high daily flushing demand.',
  },
];

export function computeRainInflowL(
  rainfallMm: number,
  roofAreaM2: number,
  runoffCoefficient: number
): number {
  const safeRain = Math.max(0, rainfallMm);
  const safeArea = Math.max(0, roofAreaM2);
  const safeCoeff = Math.min(1, Math.max(0, runoffCoefficient));
  // Physics: 1 mm rain × 1 m² = 0.001 m³ = 1 Liter
  return safeRain * safeArea * safeCoeff;
}

export function computePreReleaseL(
  policy: PolicyType,
  currentStorageL: number,
  capacityL: number,
  minimumReserveL: number,
  predictedInflowL: number,
  demandL: number
): number {
  const maxSafeRelease = Math.max(0, currentStorageL - minimumReserveL);
  if (policy === 'retention') {
    return 0;
  }

  if (policy === 'release') {
    // Keep at least 35% freeboard before incoming rain; increase release when forecast exceeds headroom
    const targetHeadroom = Math.max(capacityL * 0.35, predictedInflowL * 0.85);
    const desiredStorage = Math.max(minimumReserveL, capacityL - targetHeadroom);
    return Math.min(maxSafeRelease, Math.max(0, currentStorageL - desiredStorage));
  }

  // Hybrid: only pre-release when projected post-inflow storage after demand exceeds 95% of capacity
  const projectedAfterDemand = currentStorageL + predictedInflowL - demandL;
  const excessThreat = projectedAfterDemand - capacityL * 0.95;
  if (excessThreat <= 0) {
    return 0;
  }
  return Math.min(maxSafeRelease, excessThreat * 0.75);
}

export interface RunSimulationOptions {
  rainfallMultiplier?: number;
  demandMultiplier?: number;
  protectReserve?: boolean;
  overrideDailyRainMm?: number;
  overrideDailyDemandL?: number;
}

export function runWaterBalanceSimulation(
  building: BuildingConfig,
  predictions: RainfallPredictionDay[],
  policy: PolicyType,
  options: RunSimulationOptions = {}
): SimulationSummary {
  const {
    rainfallMultiplier = 1,
    demandMultiplier = 1,
    protectReserve = true,
    overrideDailyRainMm,
    overrideDailyDemandL,
  } = options;

  const capacity = Math.max(100, building.tankCapacityL);
  const reserve = protectReserve
    ? Math.min(capacity * 0.9, Math.max(0, building.minimumReserveL))
    : 0;

  let storage = Math.min(capacity, Math.max(0, building.initialStorageL));
  const rows: DailySimulationRow[] = [];

  let totalRainfallMm = 0;
  let totalInflowL = 0;
  let totalDemandL = 0;
  let totalSuppliedL = 0;
  let totalOverflowL = 0;
  let totalShortageL = 0;
  let totalPreReleaseL = 0;
  let overflowDays = 0;
  let shortageDays = 0;
  let minStorageL = storage;
  let maxStorageL = storage;
  let fillPctSum = 0;

  for (let i = 0; i < predictions.length; i++) {
    const day = predictions[i];
    const rainfallMm =
      overrideDailyRainMm !== undefined
        ? Math.max(0, overrideDailyRainMm)
        : Math.max(0, day.predictedMm * rainfallMultiplier);
    const demandL =
      overrideDailyDemandL !== undefined
        ? Math.max(0, overrideDailyDemandL)
        : Math.max(0, building.dailyDemandL * demandMultiplier);

    const inflowL = computeRainInflowL(
      rainfallMm,
      building.roofAreaM2,
      building.runoffCoefficient
    );

    const preReleaseL = computePreReleaseL(
      policy,
      storage,
      capacity,
      reserve,
      inflowL,
      demandL
    );

    const afterPreRelease = Math.max(0, storage - preReleaseL);
    const availableL = afterPreRelease + inflowL;
    const overflowL = Math.max(0, availableL - capacity);
    const storedAfterOverflow = availableL - overflowL;
    const usableL = Math.max(0, storedAfterOverflow - reserve);
    const suppliedL = Math.min(demandL, usableL);
    const shortageL = Math.max(0, demandL - suppliedL);
    const endingStorageL = Math.min(
      capacity,
      Math.max(0, storedAfterOverflow - suppliedL)
    );
    const fillPct = (endingStorageL / capacity) * 100;
    const reserveBreachRisk = endingStorageL <= reserve + capacity * 0.05;

    rows.push({
      dayIndex: i + 1,
      date: day.date,
      dayLabel: day.dayLabel,
      rainfallMm: round2(rainfallMm),
      inflowL: round1(inflowL),
      demandL: round1(demandL),
      preReleaseL: round1(preReleaseL),
      startingStorageL: round1(storage),
      availableL: round1(availableL),
      overflowL: round1(overflowL),
      suppliedL: round1(suppliedL),
      shortageL: round1(shortageL),
      endingStorageL: round1(endingStorageL),
      reserveProtectedL: round1(reserve),
      fillPct: round1(fillPct),
      reserveBreachRisk,
    });

    totalRainfallMm += rainfallMm;
    totalInflowL += inflowL;
    totalDemandL += demandL;
    totalSuppliedL += suppliedL;
    totalOverflowL += overflowL;
    totalShortageL += shortageL;
    totalPreReleaseL += preReleaseL;

    if (overflowL > 0.5) overflowDays += 1;
    if (shortageL > 0.5) shortageDays += 1;
    if (endingStorageL < minStorageL) minStorageL = endingStorageL;
    if (endingStorageL > maxStorageL) maxStorageL = endingStorageL;
    fillPctSum += fillPct;

    storage = endingStorageL;
  }

  const count = Math.max(1, rows.length);
  const efficiencyPct =
    totalInflowL > 0
      ? Math.min(100, Math.max(0, ((totalInflowL - totalOverflowL) / totalInflowL) * 100))
      : 100;
  const demandCoveragePct =
    totalDemandL > 0 ? Math.min(100, (totalSuppliedL / totalDemandL) * 100) : 100;

  // Weighted cost objective (lower is better): penalizes shortage heavily, then overflow, then pre-release waste, rewards healthy ending storage
  const shortagePenalty = totalShortageL * 1.65;
  const overflowPenalty = totalOverflowL * 1.1;
  const releasePenalty = totalPreReleaseL * 0.25;
  const reserveBonus = storage >= reserve ? 0 : (reserve - storage) * 2.0;
  const objectiveScore = round1(
    shortagePenalty + overflowPenalty + releasePenalty + reserveBonus
  );

  return {
    policy,
    days: rows,
    totalRainfallMm: round1(totalRainfallMm),
    totalInflowL: round1(totalInflowL),
    totalDemandL: round1(totalDemandL),
    totalSuppliedL: round1(totalSuppliedL),
    totalOverflowL: round1(totalOverflowL),
    totalShortageL: round1(totalShortageL),
    totalPreReleaseL: round1(totalPreReleaseL),
    finalStorageL: round1(storage),
    minStorageL: round1(minStorageL),
    maxStorageL: round1(maxStorageL),
    avgFillPct: round1(fillPctSum / count),
    efficiencyPct: round1(efficiencyPct),
    demandCoveragePct: round1(demandCoveragePct),
    overflowDays,
    shortageDays,
    waterSavedL: round1(totalSuppliedL),
    objectiveScore,
  };
}

export function comparePolicies(
  building: BuildingConfig,
  predictions: RainfallPredictionDay[],
  options: RunSimulationOptions = {}
): {
  results: Record<PolicyType, SimulationSummary>;
  recommended: PolicyType;
  reason: string;
} {
  const retention = runWaterBalanceSimulation(building, predictions, 'retention', options);
  const release = runWaterBalanceSimulation(building, predictions, 'release', options);
  const hybrid = runWaterBalanceSimulation(building, predictions, 'hybrid', options);

  const list = [hybrid, retention, release];
  list.sort((a, b) => a.objectiveScore - b.objectiveScore);
  const best = list[0];

  let reason = '';
  if (best.policy === 'hybrid') {
    reason = `Hybrid minimizes combined risk across the ${predictions.length}-day window (${formatL(
      hybrid.totalOverflowL
    )} overflow and ${formatL(hybrid.totalShortageL)} shortage).`;
  } else if (best.policy === 'release') {
    reason = `Release best limits peak overflow (${formatL(
      release.totalOverflowL
    )}) ahead of heavy inflow while retaining ${formatL(release.finalStorageL)} at period end.`;
  } else {
    reason = `Retention preserves maximum storage (${formatL(
      retention.finalStorageL
    )}) and reduces unmet demand to ${formatL(retention.totalShortageL)}.`;
  }

  return {
    results: { retention, release, hybrid },
    recommended: best.policy,
    reason,
  };
}

export function buildScenarioMatrix(
  building: BuildingConfig,
  predictions: RainfallPredictionDay[]
): ScenarioCell[] {
  const rainKeys: RainfallScenario[] = ['dry', 'normal', 'heavy'];
  const demandKeys: ConsumptionScenario[] = ['low', 'normal', 'high'];
  const cells: ScenarioCell[] = [];

  for (const r of rainKeys) {
    for (const d of demandKeys) {
      const comparison = comparePolicies(building, predictions, {
        rainfallMultiplier: RAINFALL_MULTIPLIERS[r],
        demandMultiplier: DEMAND_MULTIPLIERS[d],
      });
      const sim = comparison.results[comparison.recommended];

      let riskLevel: 'info' | 'warning' | 'critical' = 'info';
      if (sim.totalOverflowL > building.tankCapacityL * 0.2 || sim.totalShortageL > building.dailyDemandL * 2) {
        riskLevel = 'critical';
      } else if (sim.totalOverflowL > 0 || sim.totalShortageL > 0) {
        riskLevel = 'warning';
      }

      cells.push({
        rainfallScenario: r,
        consumptionScenario: d,
        rainfallMultiplier: RAINFALL_MULTIPLIERS[r],
        demandMultiplier: DEMAND_MULTIPLIERS[d],
        totalInflowL: sim.totalInflowL,
        totalDemandL: sim.totalDemandL,
        totalOverflowL: sim.totalOverflowL,
        totalShortageL: sim.totalShortageL,
        finalStorageL: sim.finalStorageL,
        efficiencyPct: sim.efficiencyPct,
        recommendedPolicy: comparison.recommended,
        riskLevel,
      });
    }
  }

  return cells;
}

export function generateAlerts(
  building: BuildingConfig,
  simulation: SimulationSummary,
  predictions: RainfallPredictionDay[]
): SystemAlert[] {
  const alerts: SystemAlert[] = [];
  const cap = building.tankCapacityL;
  const reserve = building.minimumReserveL;

  const peakOverflowDay = simulation.days.reduce<DailySimulationRow | null>(
    (acc, row) => (!acc || row.overflowL > acc.overflowL ? row : acc),
    null
  );
  if (peakOverflowDay && peakOverflowDay.overflowL > 0) {
    alerts.push({
      id: `overflow-${peakOverflowDay.date}`,
      severity: peakOverflowDay.overflowL > cap * 0.1 ? 'critical' : 'warning',
      category: 'overflow',
      title: 'Overflow predicted during forecast window',
      message: `Storage exceeds ${formatL(cap)} tank capacity on ${peakOverflowDay.dayLabel} (${peakOverflowDay.date}). Total projected overflow is ${formatL(simulation.totalOverflowL)}.`,
      date: peakOverflowDay.date,
      valueLabel: `${formatL(peakOverflowDay.overflowL)} overflow`,
      recommendedAction:
        simulation.policy === 'retention'
          ? 'Switch active policy to Hybrid or Release to create pre-storm headroom.'
          : 'Inspect diversion valve and schedule non-potable draw ahead of peak rain.',
    });
  }

  const nearFullDay = simulation.days.find((d) => d.fillPct >= 92);
  if (nearFullDay) {
    alerts.push({
      id: `near-full-${nearFullDay.date}`,
      severity: 'warning',
      category: 'tank_full',
      title: 'Tank approaching full capacity',
      message: `Tank fill reaches ${nearFullDay.fillPct.toFixed(0)}% on ${nearFullDay.dayLabel}, leaving limited buffer for forecast error.`,
      date: nearFullDay.date,
      valueLabel: `${nearFullDay.fillPct.toFixed(0)}% full`,
      recommendedAction: 'Prioritize garden/cooling draw or allow controlled pre-release.',
    });
  }

  const heavyRainDay = predictions.reduce<RainfallPredictionDay | null>(
    (acc, day) => (!acc || day.predictedMm > acc.predictedMm ? day : acc),
    null
  );
  if (heavyRainDay && heavyRainDay.predictedMm >= 25) {
    alerts.push({
      id: `heavy-rain-${heavyRainDay.date}`,
      severity: heavyRainDay.predictedMm >= 45 ? 'critical' : 'warning',
      category: 'heavy_rain',
      title: 'Heavy rainfall approaching',
      message: `Predicted peak rainfall of ${heavyRainDay.predictedMm.toFixed(1)} mm (range ${heavyRainDay.lowerBoundMm.toFixed(1)}–${heavyRainDay.upperBoundMm.toFixed(1)} mm) on ${heavyRainDay.dayLabel}.`,
      date: heavyRainDay.date,
      valueLabel: `${heavyRainDay.predictedMm.toFixed(1)} mm/day`,
      recommendedAction: 'Clear roof gutters and first-flush diverters before incoming storm.',
    });
  }

  const firstReserveRisk = simulation.days.find((d) => d.reserveBreachRisk);
  if (firstReserveRisk) {
    alerts.push({
      id: `reserve-${firstReserveRisk.date}`,
      severity: firstReserveRisk.endingStorageL <= reserve ? 'critical' : 'warning',
      category: 'reserve_risk',
      title: 'Protected minimum reserve threshold reached',
      message: `Storage drops to ${formatL(firstReserveRisk.endingStorageL)} on ${firstReserveRisk.dayLabel} against a protected reserve of ${formatL(reserve)}.`,
      date: firstReserveRisk.date,
      valueLabel: `${formatL(firstReserveRisk.endingStorageL)} left`,
      recommendedAction: 'Switch to Retention mode or supplement supply from municipal backup.',
    });
  }

  const firstShortageDay = simulation.days.find((d) => d.shortageL > 0);
  if (firstShortageDay) {
    alerts.push({
      id: `shortage-${firstShortageDay.date}`,
      severity: simulation.totalShortageL > building.dailyDemandL ? 'critical' : 'warning',
      category: 'shortage',
      title: 'Expected water demand shortage',
      message: `Unmet demand starts on ${firstShortageDay.dayLabel}. Cumulative shortage over the window is ${formatL(simulation.totalShortageL)}.`,
      date: firstShortageDay.date,
      valueLabel: `${formatL(simulation.totalShortageL)} short`,
      recommendedAction: 'Reduce discretionary irrigation demand or increase catchment/tank sizing.',
    });
  }

  if (building.initialStorageL < cap * 0.25) {
    alerts.push({
      id: 'low-initial-storage',
      severity: 'info',
      category: 'low_storage',
      title: 'Low starting tank storage',
      message: `Current starting level (${formatL(building.initialStorageL)}) is below 25% of capacity.`,
      date: predictions[0]?.date ?? new Date().toISOString().slice(0, 10),
      valueLabel: `${((building.initialStorageL / cap) * 100).toFixed(0)}% start`,
      recommendedAction: 'Keep Retention active until storage recovers above 50%.',
    });
  }

  if (building.dailyDemandL > cap * 0.35) {
    alerts.push({
      id: 'high-demand-ratio',
      severity: 'info',
      category: 'high_demand',
      title: 'High daily demand relative to capacity',
      message: `Daily demand (${formatL(building.dailyDemandL)}/day) exceeds 35% of tank volume (${formatL(cap)}), reducing drought buffer below 3 days.`,
      date: predictions[0]?.date ?? new Date().toISOString().slice(0, 10),
      valueLabel: `${(cap / Math.max(1, building.dailyDemandL)).toFixed(1)} days buffer`,
      recommendedAction: 'Evaluate expanding tank capacity in the Buildings tab.',
    });
  }

  return alerts;
}

export function generateSmartRecommendations(
  building: BuildingConfig,
  simulation: SimulationSummary,
  predictions: RainfallPredictionDay[],
  recommendedPolicy: PolicyType
): SmartRecommendation[] {
  const recs: SmartRecommendation[] = [];
  const cap = Math.max(1, building.tankCapacityL);
  const fillPct = (building.initialStorageL / cap) * 100;
  const totalDaysSupply =
    building.dailyDemandL > 0 ? building.initialStorageL / building.dailyDemandL : 0;

  const heavyDay = predictions.reduce<RainfallPredictionDay | null>(
    (best, d) => (!best || d.predictedMm > best.predictedMm ? d : best),
    null
  );
  const maxDailyInflowL = heavyDay
    ? computeRainInflowL(heavyDay.predictedMm, building.roofAreaM2, building.runoffCoefficient)
    : 0;
  const freeboardL = Math.max(0, cap - building.initialStorageL);

  if (heavyDay && heavyDay.predictedMm >= 25) {
    if (freeboardL < maxDailyInflowL) {
      recs.push({
        id: 'heavy-rain-headroom',
        severity: 'warning',
        headline: 'Heavy rainfall expected. Create storage headroom before the storm arrives.',
        detail: `${heavyDay.dayLabel} forecasts ${heavyDay.predictedMm.toFixed(1)} mm of rain (~${formatL(maxDailyInflowL)} roof inflow), which exceeds your current ${formatL(freeboardL)} of empty tank space.`,
        suggestedPolicy: recommendedPolicy === 'retention' ? 'hybrid' : recommendedPolicy,
        actionLabel: `Use ${POLICY_LABELS[recommendedPolicy === 'retention' ? 'hybrid' : recommendedPolicy]}`,
      });
    } else {
      recs.push({
        id: 'heavy-rain-retain',
        severity: 'info',
        headline: 'Heavy rainfall expected. Retain available storage capacity to prepare for incoming rain.',
        detail: `${heavyDay.dayLabel} forecasts ${heavyDay.predictedMm.toFixed(1)} mm (~${formatL(maxDailyInflowL)} inflow). Keep gutters clear so your tank captures the full storm.`,
        suggestedPolicy: 'hybrid',
        actionLabel: 'Set Hybrid Policy',
      });
    }
  }

  if (simulation.totalOverflowL > 0) {
    recs.push({
      id: 'overflow-action',
      severity: simulation.totalOverflowL > cap * 0.25 ? 'critical' : 'warning',
      headline: `Overflow of ${formatL(simulation.totalOverflowL)} projected across ${simulation.overflowDays} day${simulation.overflowDays === 1 ? '' : 's'}.`,
      detail: `Roof inflow (${formatL(simulation.totalInflowL)}) exceeds your ${formatL(cap)} tank plus daily use. Schedule garden watering or cleaning ahead of peak rain.`,
      suggestedPolicy: 'release',
      actionLabel: 'Switch to Release',
    });
  }

  if (simulation.totalShortageL > 0 || totalDaysSupply < 2.2) {
    recs.push({
      id: 'drought-protection',
      severity: simulation.totalShortageL > building.dailyDemandL ? 'critical' : 'warning',
      headline: `Low dry-spell buffer (~${totalDaysSupply.toFixed(1)} days of demand currently stored).`,
      detail:
        simulation.totalShortageL > 0
          ? `Expected unmet demand is ${formatL(simulation.totalShortageL)} over the next 10 days. Cut back discretionary outdoor water use.`
          : `Your current ${formatL(building.initialStorageL)} covers about ${totalDaysSupply.toFixed(1)} days at ${formatL(building.dailyDemandL)}/day. Protect your minimum reserve.`,
      suggestedPolicy: 'retention',
      actionLabel: 'Switch to Retention',
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: 'nominal-balance',
      severity: 'info',
      headline: 'Storage and upcoming rainfall are well balanced.',
      detail: `Your tank starts at ${fillPct.toFixed(0)}% capacity (${totalDaysSupply.toFixed(1)} days of demand) with zero projected overflow or shortage across the next 10 days.`,
      suggestedPolicy: recommendedPolicy,
      actionLabel: `Keep ${POLICY_LABELS[recommendedPolicy]}`,
    });
  }

  return recs;
}

export function buildHistoricalAnalytics(
  building: BuildingConfig,
  historicalWeather: WeatherDay[]
): HistoricalDayRecord[] {
  const cap = Math.max(100, building.tankCapacityL);
  const reserve = Math.min(cap * 0.9, Math.max(0, building.minimumReserveL));
  let storage = Math.min(cap, Math.max(reserve, Math.round(cap * 0.45)));

  // Use real historical weather when available; expand gracefully if fewer than 14 days
  const days = historicalWeather.length > 0 ? historicalWeather : [];
  const records: HistoricalDayRecord[] = [];

  for (let i = 0; i < days.length; i++) {
    const w = days[i];
    // Mild realistic daily usage variation around building's baseline daily demand (+/- 12%)
    const usageFactor = 0.88 + (((i * 7 + Math.round(building.latitude)) % 9) * 0.03);
    const usageTargetL = Math.round(building.dailyDemandL * usageFactor);

    const inflowL = computeRainInflowL(
      w.rainfallMm,
      building.roofAreaM2,
      building.runoffCoefficient
    );
    const availableL = storage + inflowL;
    const overflowL = Math.max(0, availableL - cap);
    const afterOverflow = availableL - overflowL;
    const usableL = Math.max(0, afterOverflow - reserve);
    const suppliedL = Math.min(usageTargetL, usableL);
    const shortageL = Math.max(0, usageTargetL - suppliedL);
    const endingStorageL = Math.min(cap, Math.max(0, afterOverflow - suppliedL));
    const fillPct = (endingStorageL / cap) * 100;

    const dateObj = new Date(`${w.date}T00:00:00`);
    const dayLabel = dateObj.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    records.push({
      date: w.date,
      dayLabel,
      rainfallMm: round1(w.rainfallMm),
      inflowL: round1(inflowL),
      usageL: round1(suppliedL),
      storageL: round1(endingStorageL),
      overflowL: round1(overflowL),
      shortageL: round1(shortageL),
      fillPct: round1(fillPct),
      source: w.source === 'historical' ? 'historical' : 'illustrative',
    });

    storage = endingStorageL;
  }

  return records;
}

export function formatL(value: number): string {
  return `${Math.round(value).toLocaleString()} L`;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}
