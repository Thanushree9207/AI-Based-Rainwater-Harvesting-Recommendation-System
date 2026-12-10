import { calculateWaterBalance, formatVolume } from '../services/waterBalance';
import { PortfolioSummary, RecommendationItem, VolumeUnit } from '../types/rwh';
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
  summary: PortfolioSummary,
  unit: VolumeUnit = 'litres'
): RecommendationItem[] {
  const recs: RecommendationItem[] = [];
  const dailyDemandM3 =
    ctx.annual_demand_m3 !== undefined && ctx.annual_demand_m3 > 0
      ? ctx.annual_demand_m3 / 365
      : 0;

  const balance = calculateWaterBalance({
    predictedHarvestM3: ctx.predicted_harvest_m3,
    storageCapacityM3: ctx.storage_capacity_m3,
    dailyDemandM3,
  });

  const medianRoof = summary.roofAreaQuartiles.q50;
  const p75Roof = summary.roofAreaQuartiles.q75;
  const medianRain = summary.rainfallQuartiles.q50;
  const p75Rain = summary.rainfallQuartiles.q75;
  const medianStorage = summary.storageQuartiles.q50;
  const p25Harvest = summary.harvestQuartiles.q25;

  // 1. Storage capacity limiting usable supply
  if (balance.isStorageConstrained) {
    const recommendedTankM3 = balance.predictedHarvestM3 / 12;
    recs.push({
      id: 'storage-constrained',
      priority: 'High',
      category: 'Storage Sizing',
      title: 'Increase Available Tank Capacity',
      problem: `Your rooftop could collect ${formatVolume(balance.predictedHarvestM3, unit)} per year, which is ${formatVolume(balance.overflowM3, unit)} more than your current tank can hold across an estimated 12 annual fill-and-use cycles (${formatVolume(balance.annualStorageTurnoverLimitM3, unit)}).`,
      whyItMatters:
        'When your storage tank fills up during heavy rain, extra rainwater overflows to the drain and cannot be saved for dry days.',
      action: `Consider adding extra storage capacity toward about ${formatVolume(recommendedTankM3, unit)} (note: the 12× figure is a simplified yearly estimate—check local seasonal rainfall before final tank sizing).`,
    });
  } else if (ctx.annual_rainfall_mm >= p75Rain && ctx.storage_capacity_m3 < medianStorage) {
    recs.push({
      id: 'high-rain-compact-tank',
      priority: 'Medium',
      category: 'Storage Sizing',
      title: 'Check Tank Size for Heavy Rainy Months',
      problem: `Your average yearly rainfall (${formatNumber(ctx.annual_rainfall_mm, 0)} mm) is high compared to similar buildings, while your tank size (${formatVolume(ctx.storage_capacity_m3, unit)}) is relatively small.`,
      whyItMatters:
        'Even if yearly totals look balanced, intense monsoon or storm periods can fill a small tank quickly and cause short-term overflow.',
      action:
        'Verify how much rain falls in your wettest month and consider adding buffer storage or connecting overflow to a recharge pit.',
    });
  } else {
    recs.push({
      id: 'storage-balanced',
      priority: 'Low',
      category: 'Storage Sizing',
      title: 'Tank Capacity Matches Expected Rainwater',
      problem: `Under the simplified 12-cycle yearly turnover estimate (${formatVolume(balance.annualStorageTurnoverLimitM3, unit)}), your current tank (${formatVolume(ctx.storage_capacity_m3, unit)}) can store the rainwater you could collect (${formatVolume(balance.predictedHarvestM3, unit)}).`,
      whyItMatters:
        'Well-matched storage prevents wasted investment in oversized tanks while keeping captured rainwater ready for daily use.',
      action:
        'Keep your existing tank capacity and schedule routine yearly tank cleaning and float-valve checks.',
    });
  }

  // 2. Water-demand coverage assessment
  if (ctx.annual_demand_m3 !== undefined && ctx.annual_demand_m3 > 0) {
    if (balance.demandCoveragePct < 25) {
      recs.push({
        id: 'coverage-low',
        priority: 'High',
        category: 'Demand & Conservation',
        title: 'Reduce Non-Drinking Water Waste & Add Backup Supply',
        problem: `Water available for use (${formatVolume(balance.usableSupplyM3, unit)}) meets only ${balance.demandCoveragePct.toFixed(1)}% of your yearly non-drinking water requirement (${formatVolume(balance.annualDemandM3, unit)}), leaving ${formatVolume(balance.waterDemandGapM3, unit)} still needed.`,
        whyItMatters:
          'Rainwater alone will not cover most of your building’s daily flushing, cleaning, or garden needs.',
        action:
          'Install water-saving tap aerators and dual-flush toilets, reuse treated greywater for landscaping, and expand tank storage if rainwater is currently overflowing.',
      });
    } else if (balance.demandCoveragePct < 75) {
      recs.push({
        id: 'coverage-partial',
        priority: 'Medium',
        category: 'Demand & Conservation',
        title: 'Prioritize Rainwater for Steady Daily Uses',
        problem: `Harvested rainwater can cover ${balance.demandCoveragePct.toFixed(1)}% of your yearly water needs, leaving an additional water requirement of ${formatVolume(balance.waterDemandGapM3, unit)}.`,
        whyItMatters:
          'Connecting rainwater first to reliable daily loads maximizes municipal water bill savings throughout the year.',
        action:
          'Route stored rainwater to toilet flushing and outdoor irrigation while keeping a municipal or borewell backup top-up line.',
      });
    } else {
      recs.push({
        id: 'coverage-high',
        priority: 'Low',
        category: 'Demand & Conservation',
        title: 'Strong Rainwater Self-Sufficiency Potential',
        problem: `Your available rainwater supply (${formatVolume(balance.usableSupplyM3, unit)}) can meet ${balance.demandCoveragePct.toFixed(1)}% of your yearly non-drinking water requirement.`,
        whyItMatters:
          'High coverage significantly lowers dependence on external water supplies and reduces annual utility costs.',
        action:
          'Proceed with dedicated non-drinking plumbing lines and add a simple flow meter to track real monthly savings.',
      });
    }
  }

  // 3. Collection efficiency / runoff / limiting factors
  const lowCollection = ctx.collection_efficiency < 0.8;
  const lowRunoff = ctx.runoff_coefficient < 0.78;
  if (lowCollection || lowRunoff || ctx.predicted_harvest_m3 < p25Harvest) {
    const reasons: string[] = [];
    if (ctx.roof_area_m2 < medianRoof) {
      reasons.push(`a smaller rooftop size (${formatNumber(ctx.roof_area_m2, 0)} m²)`);
    }
    if (ctx.annual_rainfall_mm < medianRain) {
      reasons.push(`lower yearly rainfall (${formatNumber(ctx.annual_rainfall_mm, 0)} mm)`);
    }
    if (lowRunoff) {
      reasons.push(`a lower roof runoff factor (${ctx.runoff_coefficient.toFixed(2)})`);
    }
    if (lowCollection) {
      reasons.push(`lower water collection efficiency (${(ctx.collection_efficiency * 100).toFixed(0)}%)`);
    }

    recs.push({
      id: 'efficiency-or-limiting',
      priority: lowCollection || ctx.predicted_harvest_m3 < p25Harvest ? 'High' : 'Medium',
      category: 'Limiting Factors',
      title: 'Improve Gutters, Filters & Roof Collection Setup',
      problem:
        reasons.length > 0
          ? `Rainwater collection (${formatVolume(balance.predictedHarvestM3, unit)}/year) is currently limited by ${reasons.join(', ')}.`
          : `Collected rainwater volume (${formatVolume(balance.predictedHarvestM3, unit)}/year) is modest relative to similar buildings.`,
      whyItMatters:
        'Leaky gutters, clogged downspouts, and porous roof surfaces waste clean rainwater before it ever reaches your storage tank.',
      action:
        'Seal gutter joints, fit properly sized leaf screens and first-flush diverters, and clean roof drains before the rainy season.',
    });
  }

  // 4. Rooftop size context
  if (ctx.roof_area_m2 >= p75Roof) {
    recs.push({
      id: 'roof-scale-high',
      priority: 'Low',
      category: 'Catchment Potential',
      title: 'Large Rooftop Catchment Advantage',
      problem: `Your rooftop area (${formatNumber(ctx.roof_area_m2, 0)} m²) is larger than 75% of buildings in the dataset, giving high collection potential.`,
      whyItMatters:
        'Large roofs generate heavy water flow during storms, which can overwhelm single small drainpipes.',
      action:
        'Use multiple downspouts linked into a properly sloped main header pipe with dual first-flush diverters.',
    });
  }

  // 5. Roof condition maintenance
  if (ctx.roof_condition === 'Needs Maintenance') {
    recs.push({
      id: 'roof-maint-urgent',
      priority: 'High',
      category: 'Maintenance',
      title: 'Repair & Clean Roof Before Collecting Water',
      problem: 'The roof condition is marked as "Needs Maintenance".',
      whyItMatters:
        'Cracked waterproofing, standing dirt, and damaged gutters reduce water yield and introduce debris and contamination into your tank.',
      action:
        'Complete roof waterproofing repairs, clear blocked gutters, and install leaf guards and first-flush diverters before starting collection.',
    });
  } else if (ctx.roof_condition === 'Fair') {
    recs.push({
      id: 'roof-maint-fair',
      priority: 'Low',
      category: 'Maintenance',
      title: 'Schedule Routine Pre-Monsoon Roof Cleaning',
      problem: 'The roof condition is marked as "Fair", indicating minor surface wear.',
      whyItMatters:
        'Dust, leaves, and minor gutter sagging gradually lower collection efficiency over time.',
      action:
        'Sweep the rooftop, flush gutters, and inspect filter meshes twice a year before peak rains.',
    });
  }

  return recs;
}
