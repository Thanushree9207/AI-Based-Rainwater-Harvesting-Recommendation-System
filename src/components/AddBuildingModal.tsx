import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Droplets, Loader2, Plus, X } from 'lucide-react';
import { PredictionApiError, requestMlPrediction } from '../services/predictionApi';
import {
  calculateWaterBalance,
  formatVolume,
  litresToM3,
  validateGuidedPredictionInputs,
} from '../services/waterBalance';
import { BuildingRecord, PortfolioSummary, PredictionResult } from '../types/rwh';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface AddBuildingModalProps {
  isOpen: boolean;
  onClose: () => void;
  campuses: string[];
  buildingTypes: string[];
  campusZones: string[];
  summary: PortfolioSummary;
  onAddBuilding: (record: BuildingRecord) => void;
  onInspectBuilding: (buildingId: string) => void;
}

export function AddBuildingModal({
  isOpen,
  onClose,
  campuses,
  buildingTypes,
  campusZones,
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

  const [roofAreaM2, setRoofAreaM2] = useState<number>(1400);
  const [annualRainfallMm, setAnnualRainfallMm] = useState<number>(1050);
  const [storageCapacityLitres, setStorageCapacityLitres] = useState<number>(80000);
  const [dailyDemandLitres, setDailyDemandLitres] = useState<number>(10000);
  const [runoffCoefficient, setRunoffCoefficient] = useState<number>(0.85);
  const [collectionEfficiency, setCollectionEfficiency] = useState<number>(0.88);

  const [errors, setErrors] = useState<string[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [isPredicting, setIsPredicting] = useState<boolean>(false);
  const [previewResult, setPreviewResult] = useState<PredictionResult | null>(null);
  const [savedBuildingId, setSavedBuildingId] = useState<string | null>(null);

  const previewRecs = useMemo(() => {
    if (!previewResult) return [];
    return generateBuildingRecommendations(
      {
        roof_area_m2: previewResult.inputsM3.roof_area_m2,
        annual_rainfall_mm: previewResult.inputsM3.annual_rainfall_mm,
        runoff_coefficient: previewResult.inputsM3.runoff_coefficient,
        collection_efficiency: previewResult.inputsM3.collection_efficiency,
        storage_capacity_m3: previewResult.inputsM3.storage_capacity_m3,
        predicted_harvest_m3: previewResult.balance.predictedHarvestM3,
        annual_demand_m3: previewResult.balance.annualDemandM3,
        roof_condition: roofCondition,
      },
      summary,
      'litres'
    );
  }, [previewResult, roofCondition, summary]);

  if (!isOpen) return null;

  const validateAll = (): string[] => {
    const errs = validateGuidedPredictionInputs({
      buildingName,
      buildingType,
      roofAreaM2,
      annualRainfallMm,
      storageCapacityLitres,
      dailyDemandLitres,
      runoffCoefficient,
      collectionEfficiency,
      roofCondition,
    });
    if (!buildingName.trim()) {
      errs.unshift('Please enter a building name.');
    }
    if (campusName === '__custom__' && !customCampus.trim()) {
      errs.unshift('Please enter a campus name.');
    }
    if (!Number.isFinite(occupancy) || occupancy < 1 || occupancy > 50000) {
      errs.push('Occupancy must be between 1 and 50,000 persons.');
    }
    return errs;
  };

  const runBackendPrediction = async (): Promise<PredictionResult | null> => {
    setApiError(null);
    const errs = validateAll();
    setErrors(errs);
    if (errs.length > 0) {
      setPreviewResult(null);
      return null;
    }

    const storageM3 = litresToM3(storageCapacityLitres);
    const dailyDemandM3 = litresToM3(dailyDemandLitres);
    setIsPredicting(true);
    try {
      const response = await requestMlPrediction({
        roof_area_m2: roofAreaM2,
        annual_rainfall_mm: annualRainfallMm,
        runoff_coefficient: runoffCoefficient,
        collection_efficiency: collectionEfficiency,
        storage_capacity_m3: storageM3,
      });

      const balance = calculateWaterBalance({
        predictedHarvestM3: response.predicted_annual_harvest_m3,
        storageCapacityM3: storageM3,
        dailyDemandM3,
      });

      const next: PredictionResult = {
        balance,
        modelName: response.model_name,
        artifactFile: response.artifact_file,
        featuresUsed: response.features_used,
        inputsM3: {
          roof_area_m2: roofAreaM2,
          annual_rainfall_mm: annualRainfallMm,
          runoff_coefficient: runoffCoefficient,
          collection_efficiency: collectionEfficiency,
          storage_capacity_m3: storageM3,
          daily_nonpotable_demand_m3: dailyDemandM3,
        },
      };
      setPreviewResult(next);
      return next;
    } catch (err) {
      setPreviewResult(null);
      setApiError(
        err instanceof PredictionApiError
          ? err.message
          : 'Trained prediction model is not connected.'
      );
      return null;
    } finally {
      setIsPredicting(false);
    }
  };

  const handlePredictSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedBuildingId(null);
    await runBackendPrediction();
  };

  const handleSaveToPortfolio = async () => {
    const computed = previewResult ?? (await runBackendPrediction());
    if (!computed) return;

    const id = `USR-${String(Date.now()).slice(-5)}`;
    const resolvedCampus = campusName === '__custom__' ? customCampus.trim() : campusName;

    const newRecord: BuildingRecord = {
      building_id: id,
      building_name: buildingName.trim(),
      building_type: buildingType,
      campus_name: resolvedCampus,
      campus_zone: campusZone,
      roof_area_m2: Number(computed.inputsM3.roof_area_m2.toFixed(2)),
      annual_rainfall_mm: Number(computed.inputsM3.annual_rainfall_mm.toFixed(1)),
      runoff_coefficient: Number(computed.inputsM3.runoff_coefficient.toFixed(3)),
      collection_efficiency: Number(computed.inputsM3.collection_efficiency.toFixed(3)),
      storage_capacity_m3: Number(computed.inputsM3.storage_capacity_m3.toFixed(3)),
      occupancy_persons: Math.round(occupancy),
      daily_nonpotable_demand_m3: Number(computed.inputsM3.daily_nonpotable_demand_m3.toFixed(3)),
      roof_condition: roofCondition,
      estimated_annual_harvest_m3: Number(computed.balance.predictedHarvestM3.toFixed(2)),
      estimated_annual_demand_m3: Number(computed.balance.annualDemandM3.toFixed(2)),
      usable_annual_supply_m3: Number(computed.balance.usableSupplyM3.toFixed(2)),
      water_demand_gap_m3: Number(computed.balance.waterDemandGapM3.toFixed(2)),
      demand_coverage_pct: Number(computed.balance.demandCoveragePct.toFixed(2)),
    };

    onAddBuilding(newRecord);
    setSavedBuildingId(id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 overflow-y-auto">
      <div className="my-8 w-full max-w-3xl rounded-2xl border border-[#CBD5E1] bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between bg-gradient-to-r from-[#17365D] to-[#0F8B8D] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Droplets className="h-5 w-5 text-[#A5F3FC]" />
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold">
                Add Your Building &amp; Calculate Rainwater Potential
              </h2>
              <p className="text-xs text-[#E0F2FE]">
                Powered by the trained Gradient Boosting regression model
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

        <form onSubmit={handlePredictSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-[#334155]">Building name *</label>
              <input
                type="text"
                value={buildingName}
                onChange={(e) => {
                  setBuildingName(e.target.value);
                  setSavedBuildingId(null);
                }}
                placeholder="e.g., New Library Wing"
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155]">Campus</label>
              <select
                value={campusName}
                onChange={(e) => setCampusName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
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
                <label className="block text-xs font-semibold text-[#334155]">Custom campus name *</label>
                <input
                  type="text"
                  value={customCampus}
                  onChange={(e) => setCustomCampus(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#334155]">Building type</label>
              <select
                value={buildingType}
                onChange={(e) => setBuildingType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              >
                {buildingTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155]">Campus zone</label>
              <select
                value={campusZone}
                onChange={(e) => setCampusZone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              >
                {campusZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155]">Roof condition</label>
              <select
                value={roofCondition}
                onChange={(e) =>
                  setRoofCondition(e.target.value as 'Good' | 'Fair' | 'Needs Maintenance')
                }
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              >
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="Needs Maintenance">Needs Maintenance</option>
              </select>
            </div>

            <ModalNumInput
              label="Occupancy (people)"
              value={occupancy}
              step="10"
              onChange={(v) => setOccupancy(v)}
            />
            <ModalNumInput
              label="Size of your rooftop (m²)"
              value={roofAreaM2}
              step="10"
              onChange={(v) => {
                setRoofAreaM2(v);
                setPreviewResult(null);
              }}
            />
            <ModalNumInput
              label="Average yearly rainfall (mm)"
              value={annualRainfallMm}
              step="10"
              onChange={(v) => {
                setAnnualRainfallMm(v);
                setPreviewResult(null);
              }}
            />
            <ModalNumInput
              label="Available tank capacity (litres)"
              value={storageCapacityLitres}
              step="1000"
              onChange={(v) => {
                setStorageCapacityLitres(v);
                setPreviewResult(null);
              }}
            />
            <ModalNumInput
              label="Daily water requirement (litres/day)"
              value={dailyDemandLitres}
              step="500"
              onChange={(v) => {
                setDailyDemandLitres(v);
                setPreviewResult(null);
              }}
            />
            <ModalNumInput
              label="Roof water runoff factor (0.01–1.0)"
              value={runoffCoefficient}
              step="0.01"
              onChange={(v) => {
                setRunoffCoefficient(v);
                setPreviewResult(null);
              }}
            />
            <ModalNumInput
              label="Water collection efficiency (0.01–1.0)"
              value={collectionEfficiency}
              step="0.01"
              onChange={(v) => {
                setCollectionEfficiency(v);
                setPreviewResult(null);
              }}
            />
          </div>

          {errors.length > 0 && (
            <div className="rounded-lg border border-[#C56B43]/40 bg-[#FFF7ED] p-3 text-xs text-[#9A3412] space-y-1">
              <div className="font-semibold">Please fix the following:</div>
              <ul className="list-disc pl-5 space-y-0.5">
                {errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {apiError && (
            <div className="rounded-lg border border-[#C56B43]/50 bg-[#FFF7ED] p-3 text-xs text-[#7C2D12] flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-[#C56B43] shrink-0 mt-0.5" />
              <span>{apiError}</span>
            </div>
          )}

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
              disabled={isPredicting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#17365D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E4474] disabled:opacity-60 cursor-pointer"
            >
              {isPredicting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Calculate Rainwater Potential
            </button>
            <button
              type="button"
              disabled={isPredicting}
              onClick={handleSaveToPortfolio}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Calculate &amp; Save to Explorer
            </button>
          </div>

          {previewResult && (
            <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                <div>
                  <div className="text-[#475569]">Rainwater you could collect/yr</div>
                  <div className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#1D4ED8]">
                    {formatVolume(previewResult.balance.predictedHarvestM3, 'litres')}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Water available for use/yr</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#0F8B8D]">
                    {formatVolume(previewResult.balance.usableSupplyM3, 'litres')}
                  </div>
                </div>
                <div>
                  <div className="text-[#475569]">Percentage of water needs met</div>
                  <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[#3A9D5D]">
                    {previewResult.balance.demandCoveragePct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {previewRecs.length > 0 && (
                <div className="border-t border-[#BFDBFE] pt-2.5 text-xs text-[#334155]">
                  <span className="font-semibold text-[#17365D]">Top Recommendation:</span>{' '}
                  {previewRecs[0].title} — {previewRecs[0].action}
                </div>
              )}

              {savedBuildingId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-[#93C5FD] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#0F8B8D]">
                    <CheckCircle2 className="h-4 w-4 text-[#3A9D5D]" />
                    Saved {buildingName.trim()} ({savedBuildingId}) to Building Explorer!
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onInspectBuilding(savedBuildingId);
                      onClose();
                    }}
                    className="font-semibold text-[#17365D] hover:underline cursor-pointer"
                  >
                    View Building Details &amp; Export PDF →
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
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[#334155]">{label}</label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
        className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-xs tabular-nums text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
      />
    </div>
  );
}
