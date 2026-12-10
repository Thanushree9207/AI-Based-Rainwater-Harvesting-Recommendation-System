export type NavSection =
  | 'overview'
  | 'explorer'
  | 'details'
  | 'analysis'
  | 'prediction'
  | 'recommendations'
  | 'about';

export type VolumeUnit = 'litres' | 'm3';

export type FeatureName =
  | 'roof_area_m2'
  | 'annual_rainfall_mm'
  | 'runoff_coefficient'
  | 'collection_efficiency'
  | 'storage_capacity_m3';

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

export interface GuidedPredictionFormInputs {
  buildingName: string;
  buildingType: string;
  roofAreaM2: number;
  annualRainfallMm: number;
  storageCapacityLitres: number;
  dailyDemandLitres: number;
  runoffCoefficient: number;
  collectionEfficiency: number;
  roofCondition: 'Good' | 'Fair' | 'Needs Maintenance';
}

export interface WaterBalanceOutput {
  predictedHarvestM3: number;
  predictedHarvestLitres: number;
  annualDemandM3: number;
  annualDemandLitres: number;
  storageCapacityM3: number;
  storageCapacityLitres: number;
  annualStorageTurnoverLimitM3: number;
  annualStorageTurnoverLimitLitres: number;
  usableSupplyM3: number;
  usableSupplyLitres: number;
  waterDemandGapM3: number;
  waterDemandGapLitres: number;
  demandCoveragePct: number;
  isStorageConstrained: boolean;
  overflowM3: number;
  overflowLitres: number;
}

export interface BackendPredictRequest {
  roof_area_m2: number;
  annual_rainfall_mm: number;
  runoff_coefficient: number;
  collection_efficiency: number;
  storage_capacity_m3: number;
}

export interface BackendPredictResponse {
  predicted_annual_harvest_m3: number;
  target: string;
  model_name: string;
  artifact_file: string;
  features_used: FeatureName[];
  input_values: Record<FeatureName, number>;
}

export interface BackendHealthDiagnostics {
  runtime: string;
  python_version: string | null;
  python_ml_ready: boolean;
  missing_python_modules: string[];
  model_artifact_present: boolean;
  remote_backend_configured: boolean;
  remote_backend_reachable: boolean;
}

export interface BackendHealthResponse {
  status: 'ok' | 'model_unavailable';
  model_loaded: boolean;
  model_name: string | null;
  model_error: string | null;
  artifact_file: string;
  expected_features: FeatureName[];
  target: string;
  execution_mode?: string;
  artifacts_available: {
    best_rwh_model: boolean;
    random_forest_rwh_model: boolean;
    model_comparison_results: boolean;
    best_model_test_predictions: boolean;
  };
  diagnostics?: BackendHealthDiagnostics;
}

export interface ModelComparisonRow {
  [key: string]: string | number | null;
}

export interface ModelInfoResponse {
  model_loaded: boolean;
  model_name: string | null;
  model_error: string | null;
  artifact_file: string;
  expected_features: FeatureName[];
  model_feature_names_in: string[] | null;
  model_parameters: Record<string, string | number | boolean | null> | null;
  target: string;
  comparison_available: boolean;
  comparison_results: ModelComparisonRow[];
  test_predictions_available: boolean;
  test_predictions_count: number;
  test_predictions_sample: Array<Record<string, string | number | null>>;
}

export interface PredictionResult {
  balance: WaterBalanceOutput;
  modelName: string;
  artifactFile: string;
  featuresUsed: FeatureName[];
  inputsM3: BackendPredictRequest & { daily_nonpotable_demand_m3: number };
}

export interface RecommendationItem {
  id: string;
  priority: 'High' | 'Medium' | 'Low';
  category: 'Catchment Potential' | 'Storage Sizing' | 'Demand & Conservation' | 'Limiting Factors' | 'Maintenance';
  title: string;
  problem: string;
  whyItMatters: string;
  action: string;
}
