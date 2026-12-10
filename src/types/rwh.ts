export type NavSection =
  | 'overview'
  | 'explorer'
  | 'details'
  | 'analysis'
  | 'prediction'
  | 'recommendations'
  | 'about';

export interface BuildingRecord {
  building_id: string;
  building_name: string;
  building_type: string;
  campus_name: string;
  campus_zone: string;
  roof_area_m2: number;
  annual_rainfall_mm: number;
  runoff_coefficient: number;
  collection_efficiency: number;
  storage_capacity_m3: number;
  occupancy_persons: number;
  daily_nonpotable_demand_m3: number;
  roof_condition: 'Good' | 'Fair' | 'Needs Maintenance' | string;
  estimated_annual_harvest_m3: number;
  estimated_annual_demand_m3: number;
  usable_annual_supply_m3: number;
  water_demand_gap_m3: number;
  demand_coverage_pct: number;
}

export interface DatasetQualityReport {
  totalRows: number;
  totalColumns: number;
  missingValuesByColumn: Record<string, number>;
  totalMissingCells: number;
}

export interface PortfolioSummary {
  totalBuildings: number;
  campusesCount: number;
  buildingTypesCount: number;
  totalRoofAreaM2: number;
  avgRoofAreaM2: number;
  avgAnnualRainfallMm: number;
  totalAnnualHarvestM3: number;
  totalAnnualDemandM3: number;
  totalUsableSupplyM3: number;
  totalWaterDemandGapM3: number;
  aggregateDemandCoveragePct: number;
  meanBuildingCoveragePct: number;
  medianBuildingCoveragePct: number;
  roofAreaQuartiles: { q25: number; q50: number; q75: number };
  rainfallQuartiles: { q25: number; q50: number; q75: number };
  storageQuartiles: { q25: number; q50: number; q75: number };
  harvestQuartiles: { q25: number; q50: number; q75: number };
}

export interface CampusAggregate {
  campus_name: string;
  buildingCount: number;
  totalRoofAreaM2: number;
  avgRainfallMm: number;
  totalHarvestM3: number;
  totalDemandM3: number;
  totalUsableSupplyM3: number;
  totalGapM3: number;
  aggregateCoveragePct: number;
  meanCoveragePct: number;
}

export interface TypeAggregate {
  building_type: string;
  buildingCount: number;
  avgRoofAreaM2: number;
  totalHarvestM3: number;
  avgHarvestM3: number;
  totalDemandM3: number;
  totalUsableSupplyM3: number;
  aggregateCoveragePct: number;
}

export interface PortfolioFilterState {
  campuses: string[];
  buildingTypes: string[];
  campusZones: string[];
  roofConditions: string[];
}

export interface PredictionInputs {
  roof_area_m2: number;
  annual_rainfall_mm: number;
  runoff_coefficient: number;
  collection_efficiency: number;
  storage_capacity_m3: number;
  daily_nonpotable_demand_m3?: number;
}

export interface PredictionResult {
  predictedAnnualHarvestM3: number;
  formulaAnnualHarvestM3: number;
  differenceM3: number;
  differencePct: number;
  annualStorageTurnoverLimitM3: number;
  usableAnnualSupplyM3: number;
  unusableOverflowM3: number;
  storageUtilizationRatio: number;
  estimatedAnnualDemandM3?: number;
  waterDemandGapM3?: number;
  demandCoveragePct?: number;
  treeStdDevM3: number;
  featureImportances: Record<FeatureName, number>;
  trainingTimeMs: number;
}

export type FeatureName =
  | 'roof_area_m2'
  | 'annual_rainfall_mm'
  | 'runoff_coefficient'
  | 'collection_efficiency'
  | 'storage_capacity_m3';

export interface RecommendationItem {
  id: string;
  priority: 'High' | 'Medium' | 'Low';
  category: 'Catchment Potential' | 'Storage Sizing' | 'Demand & Conservation' | 'Limiting Factors' | 'Maintenance';
  title: string;
  rationale: string;
  action: string;
}
