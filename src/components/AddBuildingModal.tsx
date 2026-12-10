import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Cpu, Plus, X } from 'lucide-react';
import { predictWithRandomForest, TrainedRandomForest, validatePredictionInputs } from '../ml/randomForest';
import { BuildingRecord, PortfolioSummary, PredictionInputs, PredictionResult } from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface AddBuildingModalProps {
  isOpen: boolean;
  onClose: () => void;
  campuses: string[];
  buildingTypes: string[];
  campusZones: string[];
  forest: TrainedRandomForest | null;
  ensureForestTrained: () => TrainedRandomForest;
  summary: PortfolioSummary;
  onAddBuilding: (record: BuildingRecord) => void;
  onInspectBuilding: (buildingId: string) => void;
}

const ROOF_MATERIALS: Array<{ label: string; coeff: number }> = [
  { label: 'Concrete / RCC Roof (0.85)', coeff: 0.85 },
  { label: 'Metal / GI Sheet Roof (0.90)', coeff: 0.9 },
  { label: 'Clay / Ceramic Tile Roof (0.80)', coeff: 0.8 },
  { label: 'Paved / Asphalt Terrace (0.75)', coeff: 0.75 },
];

export function AddBuildingModal({
  isOpen,
  onClose,
  campuses,
  buildingTypes,
  campusZones,
  forest,
  ensureForestTrained,
  summary,
  onAddBuilding,
  onInspectBuilding,
}: AddBuildingModalProps) {
  const [buildingName, setBuildingName] = useState<string>('');
  const [campusName, setCampusName] = useState<string>(campuses[0] ?? 'Main Campus');
  const [customCampus, setCustomCampus] = useState<string>('');
  const [buildingType, setBuildingType] = useState<string>(buildingTypes[0] ?? 'Academic Block');
  const [campusZone, setCampusZone] = useState<string>(campusZones[0] ?? 'Academic Core');
  const [roofCondition, setRoofCondition] = useState<'Good' | 'Fair' | 'Needs Maintenance'>('Good');
  const [occupancy, setOccupancy] = useState<number>(350);

  const [inputs, setInputs] = useState<PredictionInputs>({
    roof_area_m2: 1400,
    annual_rainfall_mm: 1050,
    runoff_coefficient: 0.85,
    collection_efficiency: 0.88,
    storage_capacity_m3: 80,
    daily_nonpotable_demand_m3: 10,
  });

  const [errors, setErrors] = useState<string[]>([]);
  const [previewResult, setPreviewResult] = useState<PredictionResult | null>(null);
  const [savedBuildingId, setSavedBuildingId] = useState<string | null>(null);

  const previewRecs = useMemo(() => {
    if (!previewResult) return [];
    return generateBuildingRecommendations(
      {
        roof_area_m2: inputs.roof_area_m2,
        annual_rainfall_mm: inputs.annual_rainfall_mm,
        runoff_coefficient: inputs.runoff_coefficient,
        collection_efficiency: inputs.collection_efficiency,
        storage_capacity_m3: inputs.storage_capacity_m3,
        predicted_harvest_m3: previewResult.predictedAnnualHarvestM3,
        annual_demand_m3: previewResult.estimatedAnnualDemandM3,
        roof_condition: roofCondition,
      },
      summary
    );
  }, [previewResult, inputs, roofCondition, summary]);

  if (!isOpen) return null;

  const updateNum = (field: keyof PredictionInputs, raw: string) => {
    setInputs((prev) => ({
      ...prev,
      [field]: raw === '' ? Number.NaN : Number(raw),
    }));
    setSavedBuildingId(null);
  };

  const validateAll = (): string[] => {
    const errs = validatePredictionInputs(inputs);
    if (!buildingName.trim()) {
      errs.unshift('Please enter a building name.');
    }
    if (campusName === '__custom__' && !customCampus.trim()) {
      errs.unshift('Please enter a campus name.');
    }
    if (!Number.isFinite(occupancy) || occupancy < 1 || occupancy > 50000) {
      errs.push('Occupancy must be between 1 and 50,000 persons.');
    }
    if (!Number.isFinite(inputs.daily_nonpotable_demand_m3 ?? 0) || (inputs.daily_nonpotable_demand_m3 ?? 0) <= 0) {
      errs.push('Daily non-potable demand must be greater than 0 m³/day.');
    }
    return errs;
  };

  const handlePredict = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validateAll();
    setErrors(errs);
    if (errs.length > 0) {
      setPreviewResult(null);
      return;
    }
    const trained = forest ?? ensureForestTrained();
    const res = predictWithRandomForest(trained, inputs);
    setPreviewResult(res);
    setSavedBuildingId(null);
  };

  const handleSaveToPortfolio = () => {
    const errs = validateAll();
    setErrors(errs);
    if (errs.length > 0) return;

    const trained = forest ?? ensureForestTrained();
    const res = previewResult ?? predictWithRandomForest(trained, inputs);
    setPreviewResult(res);

    const dailyDemand = inputs.daily_nonpotable_demand_m3 ?? 0;
    const annualDemand = dailyDemand * 365;
    const predictedHarvest = Number(res.predictedAnnualHarvestM3.toFixed(2));
    const usableSupply = Number(Math.min(predictedHarvest, inputs.storage_capacity_m3 * 12).toFixed(2));
    const gap = Number(Math.max(annualDemand - usableSupply, 0).toFixed(2));
    const coveragePct = annualDemand > 0 ? Number(((usableSupply / annualDemand) * 100).toFixed(2)) : 0;

    const id = `USR-${String(Date.now()).slice(-5)}`;
    const resolvedCampus = campusName === '__custom__' ? customCampus.trim() : campusName;

    const newRecord: BuildingRecord = {
      building_id: id,
      building_name: buildingName.trim(),
      building_type: buildingType,
      campus_name: resolvedCampus,
      campus_zone: campusZone,
      roof_area_m2: Number(inputs.roof_area_m2.toFixed(2)),
      annual_rainfall_mm: Number(inputs.annual_rainfall_mm.toFixed(1)),
      runoff_coefficient: Number(inputs.runoff_coefficient.toFixed(3)),
      collection_efficiency: Number(inputs.collection_efficiency.toFixed(3)),
      storage_capacity_m3: Number(inputs.storage_capacity_m3.toFixed(2)),
      occupancy_persons: Math.round(occupancy),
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 overflow-y-auto">
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-[#CBD5E1] bg-white shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-[#17365D] to-[#1D4ED8] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-5 w-5 text-[#93C5FD]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold">
                Add Building Parameters &amp; Run ML Prediction
              </h2>
              <p className="text-xs text-[#DBEAFE]">
                Enter your building specifications to predict annual harvest using the Random Forest model
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handlePredict} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Building Identity */}
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#17365D] mb-3">
              1. Building Profile
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label className="block text-xs font-semibold text-[#334155]">Building Name *</label>
                <input
                  type="text"
                  value={buildingName}
                  onChange={(e) => {
                    setBuildingName(e.target.value);
                    setSavedBuildingId(null);
                  }}
                  placeholder="e.g., New Engineering Block"
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">Campus</label>
                <select
                  value={campusName}
                  onChange={(e) => setCampusName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                >
                  {campuses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Enter Custom Campus</option>
                </select>
              </div>

              {campusName === '__custom__' && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155]">Custom Campus Name *</label>
                  <input
                    type="text"
                    value={customCampus}
                    onChange={(e) => setCustomCampus(e.target.value)}
                    placeholder="Enter campus name"
                    className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#334155]">Building Type</label>
                <select
                  value={buildingType}
                  onChange={(e) => setBuildingType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                >
                  {buildingTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">Campus Zone</label>
                <select
                  value={campusZone}
                  onChange={(e) => setCampusZone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                >
                  {campusZones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">Roof Condition</label>
                <select
                  value={roofCondition}
                  onChange={(e) => setRoofCondition(e.target.value as 'Good' | 'Fair' | 'Needs Maintenance')}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                >
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Needs Maintenance">Needs Maintenance</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155]">Occupancy (persons)</label>
                <input
                  type="number"
                  min={1}
                  step={10}
                  value={Number.isFinite(occupancy) ? occupancy : ''}
                  onChange={(e) => setOccupancy(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs tabular-nums text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Catchment & Hydraulic Parameters */}
          <div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#17365D]">
                2. Catchment &amp; ML Model Input Parameters
              </div>
              <select
                aria-label="Apply roof material runoff preset"
                defaultValue=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  updateNum('runoff_coefficient', e.target.value);
                }}
                className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-medium text-[#1E40AF] focus:outline-none"
              >
                <option value="">Roof Material Preset (optional)</option>
                {ROOF_MATERIALS.map((m) => (
                  <option key={m.label} value={m.coeff}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <ModalNumInput
                label="Roof Area (m²)"
                value={inputs.roof_area_m2}
                step="10"
                onChange={(v) => updateNum('roof_area_m2', v)}
              />
              <ModalNumInput
                label="Annual Rainfall (mm)"
                value={inputs.annual_rainfall_mm}
                step="10"
                onChange={(v) => updateNum('annual_rainfall_mm', v)}
              />
              <ModalNumInput
                label="Runoff Coefficient (0.05–1.0)"
                value={inputs.runoff_coefficient}
                step="0.01"
                onChange={(v) => updateNum('runoff_coefficient', v)}
              />
              <ModalNumInput
                label="Collection Efficiency (0.05–1.0)"
                value={inputs.collection_efficiency}
                step="0.01"
                onChange={(v) => updateNum('collection_efficiency', v)}
              />
              <ModalNumInput
                label="Storage Capacity (m³)"
                value={inputs.storage_capacity_m3}
                step="5"
                onChange={(v) => updateNum('storage_capacity_m3', v)}
              />
              <ModalNumInput
                label="Daily Non-Potable Demand (m³/day)"
                value={inputs.daily_nonpotable_demand_m3 ?? 0}
                step="0.5"
                onChange={(v) => updateNum('daily_nonpotable_demand_m3', v)}
              />
            </div>
          </div>

          {errors.length > 0 && (
            <div className="rounded-lg border border-[#C56B43]/40 bg-[#C56B43]/10 p-3 text-xs text-[#8C3F1E] space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                Please fix the following before running prediction:
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E2E8F0] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#17365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E4474] cursor-pointer"
            >
              <Cpu className="h-3.5 w-3.5" />
              Get ML Prediction
            </button>
            <button
              type="button"
              onClick={handleSaveToPortfolio}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Predict &amp; Add to Explorer
            </button>
          </div>

          {/* Live Prediction Preview */}
          {previewResult && (
            <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                    Random Forest Prediction Result
                  </div>
                  <div className="mt-1 font-display text-2xl font-bold tabular-nums text-[#17365D]">
                    {formatNumber(previewResult.predictedAnnualHarvestM3, 2)} m³/year
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <div className="text-[#475569]">Usable Supply</div>
                    <div className="font-mono font-semibold tabular-nums text-[#17365D]">
                      {formatNumber(previewResult.usableAnnualSupplyM3, 1)} m³
                    </div>
                  </div>
                  <div>
                    <div className="text-[#475569]">Coverage</div>
                    <div className="font-mono font-semibold tabular-nums text-[#1D4ED8]">
                      {(previewResult.demandCoveragePct ?? 0).toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[#475569]">Demand Gap</div>
                    <div className="font-mono font-semibold tabular-nums text-[#0F172A]">
                      {formatNumber(previewResult.waterDemandGapM3 ?? 0, 1)} m³
                    </div>
                  </div>
                </div>
              </div>

              {previewRecs.length > 0 && (
                <div className="border-t border-[#BFDBFE] pt-2.5 text-xs text-[#334155]">
                  <span className="font-semibold text-[#17365D]">Key Recommendation:</span>{' '}
                  {previewRecs[0].title} — {previewRecs[0].action}
                </div>
              )}

              {savedBuildingId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-[#93C5FD] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#1D4ED8]">
                    <CheckCircle2 className="h-4 w-4 text-[#3A9D5D]" />
                    Added {buildingName.trim()} ({savedBuildingId}) to Building Explorer!
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onInspectBuilding(savedBuildingId);
                      onClose();
                    }}
                    className="font-semibold text-[#17365D] hover:underline cursor-pointer"
                  >
                    Open in Building Details &amp; Export PDF →
                  </button>
                </div>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}

function ModalNumInput({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: string;
  onChange: (raw: string) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[#334155]">{label}</label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs tabular-nums text-[#0F172A] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
      />
    </div>
  );
}
