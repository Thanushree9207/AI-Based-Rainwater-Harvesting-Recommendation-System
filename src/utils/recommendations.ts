import { PortfolioSummary, RecommendationItem } from '../types/rwh';
import { formatNumber } from './dataLoader';

export interface RecommendationContext {
  roof_area_m2: number;
  annual_rainfall_mm: number;
  runoff_coefficient: number;
  collection_efficiency: number;
  storage_capacity_m3: number;
  predicted_harvest_m3: number;
  annual_demand_m3?: number;
  roof_condition?: string;
}

export function generateBuildingRecommendations(
  ctx: RecommendationContext,
  summary: PortfolioSummary
): RecommendationItem[] {
  const recs: RecommendationItem[] = [];
  const storageProxyM3 = ctx.storage_capacity_m3 * 12;
  const usableSupplyM3 = Math.min(ctx.predicted_harvest_m3, storageProxyM3);

  const medianRoof = summary.roofAreaQuartiles.q50;
  const p75Roof = summary.roofAreaQuartiles.q75;
  const medianRain = summary.rainfallQuartiles.q50;
  const p75Rain = summary.rainfallQuartiles.q75;
  const medianStorage = summary.storageQuartiles.q50;
  const p25Harvest = summary.harvestQuartiles.q25;

  // 1. Catchment / Roof area evaluation
  if (ctx.roof_area_m2 >= p75Roof) {
    recs.push({
      id: 'roof-scale-high',
      priority: 'High',
      category: 'Catchment Potential',
      title: 'High Catchment Area Advantage',
      rationale: `Roof area of ${formatNumber(ctx.roof_area_m2, 1)} m² sits in the top quartile of the dataset (above ${formatNumber(p75Roof, 0)} m²), supporting an estimated yield of ${formatNumber(ctx.predicted_harvest_m3, 1)} m³/year.`,
      action: 'Prioritize multi-downspout header piping and dual-stage first-flush diverters to capture peak storm events without bypassing.',
    });
  } else if (ctx.roof_area_m2 >= medianRoof) {
    recs.push({
      id: 'roof-scale-mod',
      priority: 'Medium',
      category: 'Catchment Potential',
      title: 'Moderate-to-Strong Catchment Area',
      rationale: `Roof area (${formatNumber(ctx.roof_area_m2, 1)} m²) exceeds the dataset median (${formatNumber(medianRoof, 0)} m²), providing viable institutional rooftop harvesting potential.`,
      action: 'Verify gutter slope and screen sizing so conveyance losses do not erode effective collection efficiency.',
    });
  } else {
    recs.push({
      id: 'roof-scale-low',
      priority: 'Medium',
      category: 'Catchment Potential',
      title: 'Catchment-Area Constraint',
      rationale: `Roof area (${formatNumber(ctx.roof_area_m2, 1)} m²) is below the dataset median (${formatNumber(medianRoof, 0)} m²), naturally bounding total collectible volume (${formatNumber(ctx.predicted_harvest_m3, 1)} m³/year).`,
      action: 'Consider linking adjacent small rooftops into a shared cistern rather than deploying an isolated large tank.',
    });
  }

  // 2. Storage capacity vs. rainfall & predicted harvest
  if (ctx.predicted_harvest_m3 > storageProxyM3) {
    const overflowM3 = ctx.predicted_harvest_m3 - storageProxyM3;
    const indicativeTankM3 = ctx.predicted_harvest_m3 / 12;
    recs.push({
      id: 'storage-constrained',
      priority: 'High',
      category: 'Storage Sizing',
      title: 'Review Storage Capacity (Storage-Constrained)',
      rationale: `Predicted harvest (${formatNumber(ctx.predicted_harvest_m3, 1)} m³/year) exceeds the 12× annual tank turnover proxy (${formatNumber(ctx.storage_capacity_m3, 1)} × 12 = ${formatNumber(storageProxyM3, 1)} m³/year) by ${formatNumber(overflowM3, 1)} m³/year.`,
      action: `Evaluate increasing storage toward ~${formatNumber(indicativeTankM3, 1)} m³ (or run a daily rainfall-drawdown tank simulation) to reduce monsoon spill losses.`,
    });
  } else if (ctx.annual_rainfall_mm >= p75Rain && ctx.storage_capacity_m3 < medianStorage) {
    recs.push({
      id: 'high-rain-compact-tank',
      priority: 'Medium',
      category: 'Storage Sizing',
      title: 'High Rainfall paired with Compact Storage',
      rationale: `Annual rainfall (${formatNumber(ctx.annual_rainfall_mm, 0)} mm) is in the top quartile (≥ ${formatNumber(p75Rain, 0)} mm) while storage capacity (${formatNumber(ctx.storage_capacity_m3, 1)} m³) is below the dataset median (${formatNumber(medianStorage, 0)} m³).`,
      action: 'Check seasonal monsoon distribution; concentrated wet-season storms may still cause short-term overflow despite annual turnover balance.',
    });
  } else {
    recs.push({
      id: 'storage-balanced',
      priority: 'Low',
      category: 'Storage Sizing',
      title: 'Adequate Indicative Storage Ratio',
      rationale: `Under the 12× annual turnover proxy (${formatNumber(storageProxyM3, 1)} m³/year), current tank volume (${formatNumber(ctx.storage_capacity_m3, 1)} m³) accommodates estimated harvest (${formatNumber(ctx.predicted_harvest_m3, 1)} m³/year).`,
      action: 'Maintain scheduled tank desilting and float-valve inspection without immediate tank expansion.',
    });
  }

  // 3. Demand coverage evaluation
  if (ctx.annual_demand_m3 !== undefined && ctx.annual_demand_m3 > 0) {
    const gapM3 = Math.max(ctx.annual_demand_m3 - usableSupplyM3, 0);
    const coveragePct = (usableSupplyM3 / ctx.annual_demand_m3) * 100;

    if (coveragePct < 25) {
      recs.push({
        id: 'coverage-low',
        priority: 'High',
        category: 'Demand & Conservation',
        title: 'Low Demand Coverage — Conservation & Supplementary Supply Needed',
        rationale: `Usable supply (${formatNumber(usableSupplyM3, 1)} m³/year) covers only ${coveragePct.toFixed(1)}% of annual non-potable demand (${formatNumber(ctx.annual_demand_m3, 1)} m³/year), leaving a ${formatNumber(gapM3, 1)} m³/year deficit.`,
        action: 'Pair rainwater harvesting with low-flow flushing fixtures, greywater recycling, and increased tank capacity if harvest exceeds turnover.',
      });
    } else if (coveragePct < 75) {
      recs.push({
        id: 'coverage-partial',
        priority: 'Medium',
        category: 'Demand & Conservation',
        title: 'Partial Demand Coverage',
        rationale: `Usable supply satisfies ${coveragePct.toFixed(1)}% of annual non-potable demand, leaving a ${formatNumber(gapM3, 1)} m³/year water-demand gap.`,
        action: 'Dedicate stored rainwater to high-certainty loads (toilet flushing and landscape irrigation) with municipal backup top-up.',
      });
    } else {
      recs.push({
        id: 'coverage-high',
        priority: 'Low',
        category: 'Demand & Conservation',
        title: 'Strong Non-Potable Demand Coverage',
        rationale: `Usable supply (${formatNumber(usableSupplyM3, 1)} m³/year) reaches ${coveragePct.toFixed(1)}% of estimated annual non-potable demand (${formatNumber(ctx.annual_demand_m3, 1)} m³/year).`,
        action: 'Prioritize this profile for phase-1 institutional implementation and sub-meter non-potable savings.',
      });
    }
  }

  // 4. Limiting factor diagnosis
  const limitingFactors: string[] = [];
  if (ctx.roof_area_m2 < medianRoof) {
    limitingFactors.push(`below-median roof area (${formatNumber(ctx.roof_area_m2, 0)} m²)`);
  }
  if (ctx.annual_rainfall_mm < medianRain) {
    limitingFactors.push(`below-median rainfall (${formatNumber(ctx.annual_rainfall_mm, 0)} mm)`);
  }
  if (ctx.runoff_coefficient < 0.78) {
    limitingFactors.push(`low runoff coefficient (${ctx.runoff_coefficient.toFixed(2)})`);
  }
  if (ctx.collection_efficiency < 0.78) {
    limitingFactors.push(`low collection efficiency (${ctx.collection_efficiency.toFixed(2)})`);
  }

  if (ctx.predicted_harvest_m3 < p25Harvest || limitingFactors.length >= 2) {
    const detail =
      limitingFactors.length > 0
        ? limitingFactors.join(', ')
        : 'moderate combined catchment and climatic inputs';
    recs.push({
      id: 'limiting-factors',
      priority: ctx.predicted_harvest_m3 < p25Harvest ? 'High' : 'Medium',
      category: 'Limiting Factors',
      title: 'Limiting Input Factors Identified',
      rationale: `Annual harvest (${formatNumber(ctx.predicted_harvest_m3, 1)} m³/year) is held back primarily by ${detail}.`,
      action: 'Target controllable hydraulic losses first—resurface porous roof membranes, clear clogged gutters, and upgrade conveyance screening.',
    });
  }

  // 5. Roof condition inspection
  if (ctx.roof_condition === 'Needs Maintenance') {
    recs.push({
      id: 'roof-maint-urgent',
      priority: 'High',
      category: 'Maintenance',
      title: 'Priority Roof Inspection & Rehabilitation',
      rationale: 'Roof condition is recorded as "Needs Maintenance", which increases turbidity, biological debris, and conveyance leakage.',
      action: 'Complete waterproofing repairs, gutter realignment, leaf-guard installation, and first-flush commissioning before relying on harvest projections.',
    });
  } else if (ctx.roof_condition === 'Fair') {
    recs.push({
      id: 'roof-maint-fair',
      priority: 'Low',
      category: 'Maintenance',
      title: 'Scheduled Pre-Monsoon Preventive Maintenance',
      rationale: 'Roof condition is recorded as "Fair", indicating minor wear that can gradually degrade collection efficiency.',
      action: 'Schedule biannual gutter flushing and downspout filter cleaning ahead of peak rainfall months.',
    });
  }

  return recs;
}
