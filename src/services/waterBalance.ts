import { GuidedPredictionFormInputs, VolumeUnit, WaterBalanceOutput } from '../types/rwh';

export const LITRES_PER_M3 = 1000;
export const ANNUAL_TURNOVER_PROXY_FACTOR = 12;
export const DAYS_PER_YEAR = 365;

export function litresToM3(litres: number): number {
  if (!Number.isFinite(litres)) return Number.NaN;
  return litres / LITRES_PER_M3;
}

export function m3ToLitres(m3: number): number {
  if (!Number.isFinite(m3)) return Number.NaN;
  return m3 * LITRES_PER_M3;
}

/**
 * Central water-balance calculation service implementing the exact project rules:
 * - Annual demand = daily_nonpotable_demand_m3 * 365
 * - Usable annual supply = min(predicted_harvest_m3, storage_capacity_m3 * 12)
 *   (where storage_capacity_m3 * 12 is an illustrative annual turnover assumption)
 * - Water-demand gap = max(annual_demand_m3 - usable_supply_m3, 0)
 * - Demand coverage = (usable_supply_m3 / annual_demand_m3) * 100
 */
export function calculateWaterBalance(params: {
  predictedHarvestM3: number;
  storageCapacityM3: number;
  dailyDemandM3: number;
}): WaterBalanceOutput {
  const predictedHarvestM3 = Math.max(0, params.predictedHarvestM3);
  const storageCapacityM3 = Math.max(0, params.storageCapacityM3);
  const dailyDemandM3 = Math.max(0, params.dailyDemandM3);

  const annualDemandM3 = dailyDemandM3 * DAYS_PER_YEAR;
  const annualStorageTurnoverLimitM3 = storageCapacityM3 * ANNUAL_TURNOVER_PROXY_FACTOR;
  const usableSupplyM3 = Math.min(predictedHarvestM3, annualStorageTurnoverLimitM3);
  const waterDemandGapM3 = Math.max(annualDemandM3 - usableSupplyM3, 0);
  const demandCoveragePct = annualDemandM3 > 0 ? (usableSupplyM3 / annualDemandM3) * 100 : 0;
  const overflowM3 = Math.max(predictedHarvestM3 - annualStorageTurnoverLimitM3, 0);
  const isStorageConstrained = predictedHarvestM3 > annualStorageTurnoverLimitM3;

  return {
    predictedHarvestM3,
    predictedHarvestLitres: m3ToLitres(predictedHarvestM3),
    annualDemandM3,
    annualDemandLitres: m3ToLitres(annualDemandM3),
    storageCapacityM3,
    storageCapacityLitres: m3ToLitres(storageCapacityM3),
    annualStorageTurnoverLimitM3,
    annualStorageTurnoverLimitLitres: m3ToLitres(annualStorageTurnoverLimitM3),
    usableSupplyM3,
    usableSupplyLitres: m3ToLitres(usableSupplyM3),
    waterDemandGapM3,
    waterDemandGapLitres: m3ToLitres(waterDemandGapM3),
    demandCoveragePct,
    isStorageConstrained,
    overflowM3,
    overflowLitres: m3ToLitres(overflowM3),
  };
}

export function validateGuidedPredictionInputs(form: GuidedPredictionFormInputs): string[] {
  const errors: string[] = [];

  if (!Number.isFinite(form.roofAreaM2) || form.roofAreaM2 <= 0 || form.roofAreaM2 > 200000) {
    errors.push('Size of your rooftop must be between 1 and 200,000 m².');
  }
  if (!Number.isFinite(form.annualRainfallMm) || form.annualRainfallMm <= 0 || form.annualRainfallMm > 15000) {
    errors.push('Average yearly rainfall must be between 1 and 15,000 mm.');
  }
  if (
    !Number.isFinite(form.storageCapacityLitres) ||
    form.storageCapacityLitres < 100 ||
    form.storageCapacityLitres > 100000000
  ) {
    errors.push('Available tank capacity must be between 100 and 100,000,000 litres.');
  }
  if (
    !Number.isFinite(form.dailyDemandLitres) ||
    form.dailyDemandLitres <= 0 ||
    form.dailyDemandLitres > 10000000
  ) {
    errors.push('Daily non-drinking water requirement must be greater than 0 litres/day.');
  }
  if (
    !Number.isFinite(form.runoffCoefficient) ||
    form.runoffCoefficient <= 0 ||
    form.runoffCoefficient > 1.0
  ) {
    errors.push('Roof water runoff factor must be between 0.01 and 1.00.');
  }
  if (
    !Number.isFinite(form.collectionEfficiency) ||
    form.collectionEfficiency <= 0 ||
    form.collectionEfficiency > 1.0
  ) {
    errors.push('Water collection efficiency must be between 0.01 and 1.00.');
  }

  return errors;
}

export function formatVolume(m3: number, unit: VolumeUnit, m3Decimals = 1): string {
  if (!Number.isFinite(m3)) return '—';
  if (unit === 'litres') {
    const litres = m3ToLitres(m3);
    return `${Math.round(litres).toLocaleString('en-US')} L`;
  }
  return `${m3.toLocaleString('en-US', {
    minimumFractionDigits: m3Decimals,
    maximumFractionDigits: m3Decimals,
  })} m³`;
}

export function formatPlainNumber(val: number, decimals = 0): string {
  if (!Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
