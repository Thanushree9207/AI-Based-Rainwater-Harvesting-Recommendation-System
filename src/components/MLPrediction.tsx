import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import {
  FEATURE_LABELS,
  MODEL_FEATURES,
  predictWithRandomForest,
  REPORT_METRICS,
  SAMPLE_TEST_CASES,
  TrainedRandomForest,
  validatePredictionInputs,
} from '../ml/randomForest';
import { BuildingRecord, PortfolioSummary, PredictionInputs, PredictionResult } from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface MLPredictionProps {
  forest: TrainedRandomForest | null;
  ensureForestTrained: () => TrainedRandomForest;
  summary: PortfolioSummary;
  initialInputs?: PredictionInputs | null;
  campuses: string[];
  buildingTypes: string[];
  campusZones: string[];
  onAddBuilding: (record: BuildingRecord) => void;
  onInspectBuilding: (buildingId: string) => void;
}

const DEFAULT_INPUTS: PredictionInputs = {
  roof_area_m2: 1200,
  annual_rainfall_mm: 950,
  runoff_coefficient: 0.82,
  collection_efficiency: 0.88,
  storage_capacity_m3: 60,
  daily_nonpotable_demand_m3: 8,
};

const ROOF_MATERIAL_PRESETS = [
  { label: 'Concrete / RCC Roof (0.85)', coeff: 0.85 },
  { label: 'Metal / GI Sheet Roof (0.90)', coeff: 0.9 },
  { label: 'Clay / Ceramic Tile Roof (0.80)', coeff: 0.8 },
  { label: 'Paved / Asphalt Terrace (0.75)', coeff: 0.75 },
];

export function MLPrediction({
  forest,
  ensureForestTrained,
  summary,
  initialInputs,
  campuses,
  buildingTypes,
  campusZones,
  onAddBuilding,
  onInspectBuilding,
}: MLPredictionProps) {
  const [inputs, setInputs] = useState<PredictionInputs>(initialInputs ?? DEFAULT_INPUTS);
  const [buildingName, setBuildingName] = useState<string>('');
  const [campusName, setCampusName] = useState<string>(campuses[0] ?? 'Main Campus');
  const [buildingType, setBuildingType] = useState<string>(buildingTypes[0] ?? 'Academic Block');
  const [campusZone, setCampusZone] = useState<string>(campusZones[0] ?? 'Academic Core');
  const [roofCondition, setRoofCondition] = useState<'Good' | 'Fair' | 'Needs Maintenance'>('Good');
  const [occupancy, setOccupancy] = useState<number>(300);

  const [result, setResult] = useState<PredictionResult | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [savedBuildingId, setSavedBuildingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialInputs) {
      setInputs(initialInputs);
      setSavedBuildingId(null);
      const trained = forest ?? ensureForestTrained();
      const errs = validatePredictionInputs(initialInputs);
      setErrors(errs);
      if (errs.length === 0) {
        setResult(predictWithRandomForest(trained, initialInputs));
      }
    }
  }, [initialInputs, forest, ensureForestTrained]);

  useEffect(() => {
    if (!result && errors.length === 0) {
      const trained = forest ?? ensureForestTrained();
      setResult(predictWithRandomForest(trained, inputs));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFieldChange = (field: keyof PredictionInputs, rawValue: string) => {
    const parsed = rawValue === '' ? Number.NaN : Number(rawValue);
    setInputs((prev) => ({ ...prev, [field]: parsed }));
    setSavedBuildingId(null);
  };

  const handleClear = () => {
    setBuildingName('');
    setInputs({
      roof_area_m2: Number.NaN,
      annual_rainfall_mm: Number.NaN,
      runoff_coefficient: Number.NaN,
      collection_efficiency: Number.NaN,
      storage_capacity_m3: Number.NaN,
      daily_nonpotable_demand_m3: 0,
    });
    setResult(null);
    setErrors([]);
    setSavedBuildingId(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validatePredictionInputs(inputs);
    setErrors(validationErrors);
    if (validationErrors.length > 0) {
      setResult(null);
      return;
    }
    const trained = forest ?? ensureForestTrained();
    setResult(predictWithRandomForest(trained, inputs));
    setSavedBuildingId(null);
  };

  const applySample = (sampleInputs: PredictionInputs, label: string) => {
    setInputs(sampleInputs);
    setBuildingName(label.split('·')[1]?.trim() ?? '');
    setErrors([]);
    setSavedBuildingId(null);
    const trained = forest ?? ensureForestTrained();
    setResult(predictWithRandomForest(trained, sampleInputs));
  };

  const handleSaveBuilding = () => {
    if (!result) return;
    const validationErrors = validatePredictionInputs(inputs);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    const dailyDemand = inputs.daily_nonpotable_demand_m3 && inputs.daily_nonpotable_demand_m3 > 0
      ? inputs.daily_nonpotable_demand_m3
      : 5;
    const annualDemand = dailyDemand * 365;
    const predictedHarvest = Number(result.predictedAnnualHarvestM3.toFixed(2));
    const usableSupply = Number(Math.min(predictedHarvest, inputs.storage_capacity_m3 * 12).toFixed(2));
    const gap = Number(Math.max(annualDemand - usableSupply, 0).toFixed(2));
    const coveragePct = annualDemand > 0 ? Number(((usableSupply / annualDemand) * 100).toFixed(2)) : 0;

    const id = `USR-${String(Date.now()).slice(-5)}`;
    const resolvedName = buildingName.trim() || `Custom ${buildingType} (${Math.round(inputs.roof_area_m2)} m²)`;

    const newRecord: BuildingRecord = {
      building_id: id,
      building_name: resolvedName,
      building_type: buildingType,
      campus_name: campusName,
      campus_zone: campusZone,
      roof_area_m2: Number(inputs.roof_area_m2.toFixed(2)),
      annual_rainfall_mm: Number(inputs.annual_rainfall_mm.toFixed(1)),
      runoff_coefficient: Number(inputs.runoff_coefficient.toFixed(3)),
      collection_efficiency: Number(inputs.collection_efficiency.toFixed(3)),
      storage_capacity_m3: Number(inputs.storage_capacity_m3.toFixed(2)),
      occupancy_persons: Number.isFinite(occupancy) && occupancy > 0 ? Math.round(occupancy) : 250,
      daily_nonpotable_demand_m3: Number(dailyDemand.toFixed(3)),
      roof_condition: roofCondition,
      estimated_annual_harvest_m3: predictedHarvest,
      estimated_annual_demand_m3: Number(annualDemand.toFixed(2)),
      usable_annual_supply_m3: usableSupply,
      water_demand_gap_m3: gap,
      demand_coverage_pct: coveragePct,
    };

    onAddBuilding(newRecord);
    setSavedBuildingId(id);
  };

  const recommendations = useMemo(() => {
    if (!result) return [];
    return generateBuildingRecommendations(
      {
        roof_area_m2: inputs.roof_area_m2,
        annual_rainfall_mm: inputs.annual_rainfall_mm,
        runoff_coefficient: inputs.runoff_coefficient,
        collection_efficiency: inputs.collection_efficiency,
        storage_capacity_m3: inputs.storage_capacity_m3,
        predicted_harvest_m3: result.predictedAnnualHarvestM3,
        annual_demand_m3: result.estimatedAnnualDemandM3,
        roof_condition: roofCondition,
      },
      summary
    );
  }, [result, inputs, roofCondition, summary]);

  const maxComparisonScale = useMemo(() => {
    if (!result) return 1;
    return Math.max(
      result.predictedAnnualHarvestM3,
      result.formulaAnnualHarvestM3,
      result.annualStorageTurnoverLimitM3,
      result.estimatedAnnualDemandM3 ?? 0,
      1
    );
  }, [result]);

  return (
    <div className="space-y-6">
      {/* Blue Executive Header Banner */}
      <div className="rounded-xl bg-gradient-to-r from-[#0F294A] via-[#17365D] to-[#1D4ED8] p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#93C5FD]">
              <Cpu className="h-4 w-4" />
              Random Forest Regression Engine
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Add Building Parameters &amp; Predict Annual Harvest
            </h2>
            <p className="text-xs sm:text-sm text-[#DBEAFE] leading-relaxed">
              Enter your building’s roof geometry, rainfall, hydraulic coefficients, and tank capacity to
              compute a real-time ML prediction, review tailored recommendations, and save the building to your
              portfolio.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-center backdrop-blur-sm shrink-0">
            <div>
              <div className="text-[11px] text-[#BFDBFE]">Model R²</div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-white">
                {REPORT_METRICS.r2.toFixed(4)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#BFDBFE]">Test MAE</div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-white">
                {REPORT_METRICS.maeM3Year.toFixed(1)} m³
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#BFDBFE]">Estimators</div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-white">
                {REPORT_METRICS.nEstimators}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Benchmark Profiles */}
      <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-[#1E40AF]">
          Benchmark Building Profiles (Quick Fill)
        </div>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {SAMPLE_TEST_CASES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => applySample(sample.inputs, sample.label)}
              className="rounded-lg border border-[#93C5FD] bg-white px-3 py-1.5 text-xs font-medium text-[#17365D] hover:bg-[#1D4ED8] hover:text-white hover:border-[#1D4ED8] transition-colors cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Input & Prediction Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Parameter Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-5 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-[#1D4ED8]" />
              <div>
                <h3 className="font-display text-base font-semibold text-[#17365D]">
                  Your Building Parameters
                </h3>
                <p className="text-xs text-[#64748B]">
                  All five physical inputs are validated prior to Random Forest inference
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear Form
            </button>
          </div>

          {/* Optional Building Metadata */}
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Building Identification (used when saving to Explorer)
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-[#334155]">Building Name</label>
                <input
                  type="text"
                  value={buildingName}
                  onChange={(e) => {
                    setBuildingName(e.target.value);
                    setSavedBuildingId(null);
                  }}
                  placeholder="e.g., West Science Wing"
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155]">Campus</label>
                <select
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                >
                  {campuses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155]">Building Type</label>
                <select
                  value={buildingType}
                  onChange={(e) => setBuildingType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                >
                  {buildingTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155]">Campus Zone</label>
                <select
                  value={campusZone}
                  onChange={(e) => setCampusZone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                >
                  {campusZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155]">Roof Condition</label>
                <select
                  value={roofCondition}
                  onChange={(e) =>
                    setRoofCondition(e.target.value as 'Good' | 'Fair' | 'Needs Maintenance')
                  }
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Needs Maintenance">Needs Maintenance</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#334155]">Occupancy (persons)</label>
                <input
                  type="number"
                  min={1}
                  step={10}
                  value={Number.isFinite(occupancy) ? occupancy : ''}
                  onChange={(e) =>
                    setOccupancy(e.target.value === '' ? Number.NaN : Number(e.target.value))
                  }
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#17365D]">
              ML Model Physical Inputs
            </span>
            <select
              aria-label="Apply roof material runoff coefficient"
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                handleFieldChange('runoff_coefficient', e.target.value);
              }}
              className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] focus:outline-none"
            >
              <option value="">Roof Material Preset (Runoff)</option>
              {ROOF_MATERIAL_PRESETS.map((m) => (
                <option key={m.label} value={m.coeff}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="roof_area_m2"
              label="Roof Area (m²)"
              hint="Range: 1 – 100,000 m²"
              value={inputs.roof_area_m2}
              step="10"
              onChange={(v) => handleFieldChange('roof_area_m2', v)}
            />
            <InputField
              id="annual_rainfall_mm"
              label="Annual Rainfall (mm)"
              hint="Range: 1 – 10,000 mm/year"
              value={inputs.annual_rainfall_mm}
              step="10"
              onChange={(v) => handleFieldChange('annual_rainfall_mm', v)}
            />
            <InputField
              id="runoff_coefficient"
              label="Runoff Coefficient"
              hint="Range: 0.05 – 1.00 (surface yield)"
              value={inputs.runoff_coefficient}
              step="0.01"
              onChange={(v) => handleFieldChange('runoff_coefficient', v)}
            />
            <InputField
              id="collection_efficiency"
              label="Collection Efficiency"
              hint="Range: 0.05 – 1.00 (system capture)"
              value={inputs.collection_efficiency}
              step="0.01"
              onChange={(v) => handleFieldChange('collection_efficiency', v)}
            />
            <InputField
              id="storage_capacity_m3"
              label="Storage Capacity (m³)"
              hint="Range: 0.1 – 50,000 m³ tank"
              value={inputs.storage_capacity_m3}
              step="5"
              onChange={(v) => handleFieldChange('storage_capacity_m3', v)}
            />
            <InputField
              id="daily_nonpotable_demand_m3"
              label="Daily Non-Potable Demand (m³/day)"
              hint="Optional · Enter 0 to skip coverage check"
              value={inputs.daily_nonpotable_demand_m3 ?? 0}
              step="0.5"
              onChange={(v) => handleFieldChange('daily_nonpotable_demand_m3', v)}
            />
          </div>

          {errors.length > 0 && (
            <div className="rounded-lg border border-[#C56B43]/40 bg-[#C56B43]/10 p-3.5 text-xs text-[#8C3F1E] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                Please correct the following input errors:
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <span className="font-mono text-[11px] text-[#64748B]">
              Features: {MODEL_FEATURES.join(' · ')}
            </span>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors cursor-pointer shadow-xs"
            >
              <TrendingUp className="h-4 w-4" />
              Predict Annual Harvest
            </button>
          </div>
        </form>

        {/* Right: Primary Blue Prediction Output Card */}
        <div className="xl:col-span-5 space-y-4">
          {result ? (
            <>
              <div className="rounded-xl border border-[#93C5FD] bg-gradient-to-br from-[#EFF6FF] to-white p-6 space-y-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                      Predicted Annual Rainwater Harvest
                    </div>
                    <div className="mt-2 font-display text-4xl font-extrabold tabular-nums text-[#0F294A]">
                      {formatNumber(result.predictedAnnualHarvestM3, 2)}{' '}
                      <span className="text-lg font-semibold text-[#1D4ED8]">m³/yr</span>
                    </div>
                    <div className="mt-1.5 font-mono text-xs tabular-nums text-[#475569]">
                      Ensemble spread: ±{formatNumber(result.treeStdDevM3, 1)} m³/yr · Delta vs. formula:{' '}
                      {result.differenceM3 >= 0 ? '+' : ''}
                      {formatNumber(result.differenceM3, 2)} m³/yr
                    </div>
                  </div>
                </div>

                {/* Blue Comparison Bars */}
                <div className="space-y-3 pt-2 border-t border-[#BFDBFE]">
                  <ComparisonBar
                    label="Random Forest Prediction"
                    value={result.predictedAnnualHarvestM3}
                    max={maxComparisonScale}
                    color="#1D4ED8"
                  />
                  <ComparisonBar
                    label="Analytical Formula Reference"
                    value={result.formulaAnnualHarvestM3}
                    max={maxComparisonScale}
                    color="#0284C7"
                  />
                  <ComparisonBar
                    label="Indicative Usable Supply (min with 12× tank)"
                    value={result.usableAnnualSupplyM3}
                    max={maxComparisonScale}
                    color="#17365D"
                  />
                  {result.estimatedAnnualDemandM3 !== undefined && (
                    <ComparisonBar
                      label="Estimated Annual Non-Potable Demand"
                      value={result.estimatedAnnualDemandM3}
                      max={maxComparisonScale}
                      color="#64748B"
                    />
                  )}
                </div>

                {result.estimatedAnnualDemandM3 !== undefined && (
                  <div className="grid grid-cols-3 gap-3 rounded-lg bg-white border border-[#BFDBFE] p-3.5 text-xs">
                    <div>
                      <div className="text-[#64748B]">Annual Demand</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#17365D]">
                        {formatNumber(result.estimatedAnnualDemandM3, 0)} m³
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Coverage</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#1D4ED8]">
                        {result.demandCoveragePct?.toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Demand Gap</div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
                        {formatNumber(result.waterDemandGapM3 ?? 0, 0)} m³
                      </div>
                    </div>
                  </div>
                )}

                {/* Save to Portfolio Action */}
                <div className="border-t border-[#BFDBFE] pt-3.5 flex flex-wrap items-center justify-between gap-2">
                  {savedBuildingId ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8]">
                        <CheckCircle2 className="h-4 w-4 text-[#3A9D5D]" />
                        Saved as {savedBuildingId} in Building Explorer
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectBuilding(savedBuildingId)}
                        className="text-xs font-semibold text-[#17365D] hover:underline cursor-pointer"
                      >
                        Open Building Details &amp; Export PDF →
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="text-xs text-[#475569]">
                        Add this building &amp; prediction to your portfolio
                      </span>
                      <button
                        type="button"
                        onClick={handleSaveBuilding}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#17365D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4474] cursor-pointer transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Save Building to Explorer
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Feature Importance Card */}
              <div className="rounded-xl border border-[#CBD5E1] bg-white p-5">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#17365D] mb-3">
                  Model Feature Importance
                </div>
                <div className="space-y-2.5">
                  {MODEL_FEATURES.map((feat) => {
                    const pct = (result.featureImportances[feat] ?? 0) * 100;
                    return (
                      <div key={feat} className="grid grid-cols-[160px_1fr_50px] items-center gap-3 text-xs">
                        <span className="text-[#334155] font-medium truncate">{FEATURE_LABELS[feat]}</span>
                        <div className="h-2 rounded-full bg-[#EFF6FF] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#1D4ED8]"
                            style={{ width: `${Math.max(2, pct)}%` }}
                          />
                        </div>
                        <span className="text-right font-mono tabular-nums text-[#17365D] font-medium">
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-8 text-center text-sm text-[#64748B]">
              Enter your building parameters on the left and click Predict Annual Harvest to view model output.
            </div>
          )}
        </div>
      </div>

      {/* Explanation & Recommendations */}
      {result && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-3">
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Prediction Explanation &amp; Water-Balance Summary
            </h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              For a rooftop area of{' '}
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(inputs.roof_area_m2, 1)} m²
              </span>{' '}
              receiving{' '}
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(inputs.annual_rainfall_mm, 1)} mm/year
              </span>{' '}
              with runoff coefficient{' '}
              <span className="font-mono font-semibold text-[#1D4ED8]">{inputs.runoff_coefficient.toFixed(2)}</span>,
              collection efficiency{' '}
              <span className="font-mono font-semibold text-[#1D4ED8]">{inputs.collection_efficiency.toFixed(2)}</span>,
              and tank storage{' '}
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(inputs.storage_capacity_m3, 1)} m³
              </span>
              , the trained Random Forest forecasts{' '}
              <span className="font-semibold text-[#1D4ED8] tabular-nums">
                {formatNumber(result.predictedAnnualHarvestM3, 2)} m³/year
              </span>
              . Under the 12× annual storage turnover limit (
              <span className="font-mono tabular-nums">
                {formatNumber(result.annualStorageTurnoverLimitM3, 0)} m³/year
              </span>
              ), indicative usable supply is{' '}
              <span className="font-semibold text-[#17365D] tabular-nums">
                {formatNumber(result.usableAnnualSupplyM3, 2)} m³/year
              </span>
              {result.unusableOverflowM3 > 0
                ? ` (${formatNumber(result.unusableOverflowM3, 1)} m³/year constrained by tank capacity).`
                : ' with no annual turnover overflow.'}
            </p>
          </div>

          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5">
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Engineering Recommendations
            </h3>
            <div className="mt-3 divide-y divide-[#E2E8F0]">
              {recommendations.map((rec) => (
                <div key={rec.id} className="py-3 first:pt-0 last:pb-0 flex gap-3 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <div className="font-semibold text-[#17365D]">
                      {rec.title}{' '}
                      <span className="text-xs font-normal text-[#64748B]">· {rec.priority} priority</span>
                    </div>
                    <p className="text-xs sm:text-sm text-[#334155]">{rec.rationale}</p>
                    <p className="text-xs font-medium text-[#1D4ED8]">Action: {rec.action}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Evaluation Metrics Card */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white p-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Model Evaluation Metrics
          </h3>
          <span className="text-xs text-[#64748B] font-mono">
            {REPORT_METRICS.algorithm} · {REPORT_METRICS.splitRatio} split ({REPORT_METRICS.trainingRows.toLocaleString()} train /{' '}
            {REPORT_METRICS.testRows.toLocaleString()} test)
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
            <div className="text-xs text-[#1E40AF]">Held-out Test MAE</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#17365D]">
              {REPORT_METRICS.maeM3Year.toFixed(4)} m³/year
            </div>
          </div>
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
            <div className="text-xs text-[#1E40AF]">Held-out Test RMSE</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#17365D]">
              {REPORT_METRICS.rmseM3Year.toFixed(4)} m³/year
            </div>
          </div>
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
            <div className="text-xs text-[#1E40AF]">Held-out Test R²</div>
            <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#1D4ED8]">
              {REPORT_METRICS.r2.toFixed(6)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ComparisonBar({
  label,
  value,
  max,
  color,
}: {
  label: string;
  value: number;
  max: number;
  color: string;
}) {
  const pct = Math.min(100, Math.max(2, (value / max) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-[#334155] font-medium">{label}</span>
        <span className="font-mono font-semibold tabular-nums text-[#17365D]">
          {formatNumber(value, 1)} m³/yr
        </span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-white border border-[#DBEAFE] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

function InputField({
  id,
  label,
  hint,
  value,
  step,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  value: number;
  step: string;
  onChange: (val: string) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-[#17365D]">
        {label}
      </label>
      <input
        id={id}
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
      />
      <p className="mt-1 text-[11px] text-[#64748B]">{hint}</p>
    </div>
  );
}
