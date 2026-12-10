import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Droplets,
  HelpCircle,
  Loader2,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  MODEL_FEATURE_ORDER,
  PredictionApiError,
  requestMlPrediction,
} from '../services/predictionApi';
import {
  calculateWaterBalance,
  formatPlainNumber,
  formatVolume,
  litresToM3,
  m3ToLitres,
  validateGuidedPredictionInputs,
} from '../services/waterBalance';
import {
  BuildingRecord,
  GuidedPredictionFormInputs,
  PortfolioSummary,
  PredictionInputs,
  PredictionResult,
  VolumeUnit,
} from '../types/rwh';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface MLPredictionProps {
  summary: PortfolioSummary;
  initialInputs?: PredictionInputs | null;
  campuses: string[];
  buildingTypes: string[];
  campusZones: string[];
  onAddBuilding: (record: BuildingRecord) => void;
  onInspectBuilding: (buildingId: string) => void;
}

const DEFAULT_FORM: GuidedPredictionFormInputs = {
  buildingName: '',
  buildingType: 'Academic Block',
  roofAreaM2: 1200,
  annualRainfallMm: 950,
  storageCapacityLitres: 60000,
  dailyDemandLitres: 8000,
  runoffCoefficient: 0.85,
  collectionEfficiency: 0.88,
  roofCondition: 'Good',
};

const ROOF_MATERIAL_PRESETS = [
  { label: 'Concrete / RCC Roof (0.85)', value: 0.85 },
  { label: 'Metal / Sheet Roof (0.90)', value: 0.9 },
  { label: 'Clay / Ceramic Tile Roof (0.80)', value: 0.8 },
  { label: 'Paved Terrace (0.75)', value: 0.75 },
];

export function MLPrediction({
  summary,
  initialInputs,
  campuses,
  buildingTypes,
  campusZones,
  onAddBuilding,
  onInspectBuilding,
}: MLPredictionProps) {
  const [form, setForm] = useState<GuidedPredictionFormInputs>(() => ({
    ...DEFAULT_FORM,
    buildingType: buildingTypes[0] ?? 'Academic Block',
  }));
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [advancedInfoOpen, setAdvancedInfoOpen] = useState<boolean>(false);
  const [displayUnit, setDisplayUnit] = useState<VolumeUnit>('litres');

  const [isPredicting, setIsPredicting] = useState<boolean>(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [savedBuildingId, setSavedBuildingId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialInputs) return;
    setForm((prev) => ({
      ...prev,
      roofAreaM2: initialInputs.roof_area_m2,
      annualRainfallMm: initialInputs.annual_rainfall_mm,
      storageCapacityLitres: Math.round(m3ToLitres(initialInputs.storage_capacity_m3)),
      dailyDemandLitres:
        initialInputs.daily_nonpotable_demand_m3 && initialInputs.daily_nonpotable_demand_m3 > 0
          ? Math.round(m3ToLitres(initialInputs.daily_nonpotable_demand_m3))
          : prev.dailyDemandLitres,
      runoffCoefficient: initialInputs.runoff_coefficient,
      collectionEfficiency: initialInputs.collection_efficiency,
    }));
    setResult(null);
    setApiError(null);
    setValidationErrors([]);
    setSavedBuildingId(null);
  }, [initialInputs]);

  const updateField = <K extends keyof GuidedPredictionFormInputs>(
    field: K,
    value: GuidedPredictionFormInputs[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSavedBuildingId(null);
  };

  const handleReset = () => {
    setForm({
      ...DEFAULT_FORM,
      buildingType: buildingTypes[0] ?? 'Academic Block',
    });
    setValidationErrors([]);
    setApiError(null);
    setResult(null);
    setSavedBuildingId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setSavedBuildingId(null);

    const errs = validateGuidedPredictionInputs(form);
    setValidationErrors(errs);
    if (errs.length > 0) {
      setResult(null);
      return;
    }

    const storageCapacityM3 = litresToM3(form.storageCapacityLitres);
    const dailyDemandM3 = litresToM3(form.dailyDemandLitres);

    setIsPredicting(true);
    try {
      const response = await requestMlPrediction({
        roof_area_m2: form.roofAreaM2,
        annual_rainfall_mm: form.annualRainfallMm,
        runoff_coefficient: form.runoffCoefficient,
        collection_efficiency: form.collectionEfficiency,
        storage_capacity_m3: storageCapacityM3,
      });

      const balance = calculateWaterBalance({
        predictedHarvestM3: response.predicted_annual_harvest_m3,
        storageCapacityM3,
        dailyDemandM3,
      });

      setResult({
        balance,
        modelName: response.model_name,
        artifactFile: response.artifact_file,
        featuresUsed: response.features_used,
        inputsM3: {
          roof_area_m2: form.roofAreaM2,
          annual_rainfall_mm: form.annualRainfallMm,
          runoff_coefficient: form.runoffCoefficient,
          collection_efficiency: form.collectionEfficiency,
          storage_capacity_m3: storageCapacityM3,
          daily_nonpotable_demand_m3: dailyDemandM3,
        },
      });
    } catch (err) {
      setResult(null);
      if (err instanceof PredictionApiError) {
        setApiError(err.message);
      } else {
        setApiError('Unable to run the trained Python model in this environment.');
      }
    } finally {
      setIsPredicting(false);
    }
  };

  const recommendations = useMemo(() => {
    if (!result) return [];
    return generateBuildingRecommendations(
      {
        roof_area_m2: result.inputsM3.roof_area_m2,
        annual_rainfall_mm: result.inputsM3.annual_rainfall_mm,
        runoff_coefficient: result.inputsM3.runoff_coefficient,
        collection_efficiency: result.inputsM3.collection_efficiency,
        storage_capacity_m3: result.inputsM3.storage_capacity_m3,
        predicted_harvest_m3: result.balance.predictedHarvestM3,
        annual_demand_m3: result.balance.annualDemandM3,
        roof_condition: form.roofCondition,
      },
      summary,
      displayUnit
    );
  }, [result, form.roofCondition, summary, displayUnit]);

  const handleSaveBuilding = () => {
    if (!result) return;
    const id = `USR-${String(Date.now()).slice(-5)}`;
    const resolvedName =
      form.buildingName.trim() || `${form.buildingType} (${Math.round(form.roofAreaM2)} m²)`;

    const newRecord: BuildingRecord = {
      building_id: id,
      building_name: resolvedName,
      building_type: form.buildingType,
      campus_name: campuses[0] ?? 'Main Campus',
      campus_zone: campusZones[0] ?? 'Academic Core',
      roof_area_m2: Number(result.inputsM3.roof_area_m2.toFixed(2)),
      annual_rainfall_mm: Number(result.inputsM3.annual_rainfall_mm.toFixed(1)),
      runoff_coefficient: Number(result.inputsM3.runoff_coefficient.toFixed(3)),
      collection_efficiency: Number(result.inputsM3.collection_efficiency.toFixed(3)),
      storage_capacity_m3: Number(result.inputsM3.storage_capacity_m3.toFixed(3)),
      occupancy_persons: 250,
      daily_nonpotable_demand_m3: Number(result.inputsM3.daily_nonpotable_demand_m3.toFixed(3)),
      roof_condition: form.roofCondition,
      estimated_annual_harvest_m3: Number(result.balance.predictedHarvestM3.toFixed(2)),
      estimated_annual_demand_m3: Number(result.balance.annualDemandM3.toFixed(2)),
      usable_annual_supply_m3: Number(result.balance.usableSupplyM3.toFixed(2)),
      water_demand_gap_m3: Number(result.balance.waterDemandGapM3.toFixed(2)),
      demand_coverage_pct: Number(result.balance.demandCoveragePct.toFixed(2)),
    };

    onAddBuilding(newRecord);
    setSavedBuildingId(id);
  };

  return (
    <div className="space-y-6">
      {/* Clean User-Friendly Header */}
      <div className="rounded-xl bg-gradient-to-r from-[#17365D] via-[#1B4A7A] to-[#0F8B8D] p-6 text-white">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#A5F3FC]">
            <Droplets className="h-4 w-4" />
            Guided Rainwater Calculator
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            Estimate Your Building’s Rainwater Savings
          </h2>
          <p className="text-xs sm:text-sm text-[#E0F2FE] leading-relaxed">
            Enter basic details about your rooftop, local rainfall, tank size, and daily non-drinking water
            needs to estimate yearly rainwater collection and water savings.
          </p>
        </div>
      </div>

      {/* Guided Input Form */}
      <form onSubmit={handleSubmit} className="rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-6">
        {/* Section A: Building Information */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
            <div>
              <h3 className="font-display text-base font-semibold text-[#17365D]">
                Section A: Building Information
              </h3>
              <p className="text-xs text-[#64748B]">
                Basic building details in everyday units (square metres, millimetres, and litres)
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Defaults
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="guided-bldg-name" className="block text-xs font-semibold text-[#17365D]">
                Building name (optional)
              </label>
              <input
                id="guided-bldg-name"
                type="text"
                value={form.buildingName}
                onChange={(e) => updateField('buildingName', e.target.value)}
                placeholder="e.g., Main Science Block"
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">Used if you save this building to your list</p>
            </div>

            <div>
              <label htmlFor="guided-bldg-type" className="block text-xs font-semibold text-[#17365D]">
                Building type
              </label>
              <select
                id="guided-bldg-type"
                value={form.buildingType}
                onChange={(e) => updateField('buildingType', e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              >
                {buildingTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-[#64748B]">Primary use of the building</p>
            </div>

            <div>
              <label htmlFor="guided-roof-cond" className="block text-xs font-semibold text-[#17365D]">
                Current roof condition
              </label>
              <select
                id="guided-roof-cond"
                value={form.roofCondition}
                onChange={(e) =>
                  updateField('roofCondition', e.target.value as 'Good' | 'Fair' | 'Needs Maintenance')
                }
                className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
              >
                <option value="Good">Good (Clean &amp; watertight)</option>
                <option value="Fair">Fair (Minor wear)</option>
                <option value="Needs Maintenance">Needs Maintenance (Repairs needed)</option>
              </select>
              <p className="mt-1 text-[11px] text-[#64748B]">Helps tailor roof care recommendations</p>
            </div>

            <NumberInput
              id="guided-roof-area"
              label="Size of your rooftop (m²)"
              tooltip="Flat or projected roof area that catches rainfall"
              hint="Typical campus building: 300 – 4,000 m²"
              value={form.roofAreaM2}
              step="10"
              onChange={(v) => updateField('roofAreaM2', v)}
            />

            <NumberInput
              id="guided-rainfall"
              label="Average yearly rainfall (mm)"
              tooltip="Total rainfall your area receives over a typical year"
              hint="Typical range: 500 – 2,000 mm per year"
              value={form.annualRainfallMm}
              step="10"
              onChange={(v) => updateField('annualRainfallMm', v)}
            />

            <NumberInput
              id="guided-storage-litres"
              label="Available tank capacity (litres)"
              tooltip="Total rainwater storage tank volume in litres (1,000 L = 1 m³)"
              hint={`Equals ${formatPlainNumber(litresToM3(form.storageCapacityLitres), 1)} cubic metres (m³)`}
              value={form.storageCapacityLitres}
              step="1000"
              onChange={(v) => updateField('storageCapacityLitres', v)}
            />

            <NumberInput
              id="guided-demand-litres"
              label="Daily non-drinking water requirement (litres/day)"
              tooltip="Daily water used for toilets, cleaning, gardens, or cooling"
              hint={`Equals ${formatPlainNumber(litresToM3(form.dailyDemandLitres), 2)} m³/day (${formatPlainNumber(
                form.dailyDemandLitres * 365,
                0
              )} L/year)`}
              value={form.dailyDemandLitres}
              step="500"
              onChange={(v) => updateField('dailyDemandLitres', v)}
            />
          </div>
        </div>

        {/* Section B: Expandable Advanced Settings */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
          <button
            type="button"
            onClick={() => setAdvancedOpen((o) => !o)}
            className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-[#0F8B8D]" />
              <div>
                <div className="text-sm font-semibold text-[#17365D]">
                  Section B: Advanced Settings
                </div>
                <div className="text-xs text-[#64748B]">
                  Roof water runoff factor ({form.runoffCoefficient.toFixed(2)}) · Water collection efficiency (
                  {(form.collectionEfficiency * 100).toFixed(0)}%)
                </div>
              </div>
            </div>
            {advancedOpen ? (
              <ChevronUp className="h-4 w-4 text-[#475569]" />
            ) : (
              <ChevronDown className="h-4 w-4 text-[#475569]" />
            )}
          </button>

          {advancedOpen && (
            <div className="border-t border-[#E2E8F0] bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#475569]">
                  Sensible defaults are pre-filled for standard roofs. Adjust them if you know your roof surface
                  or gutter system details.
                </p>
                <select
                  aria-label="Roof surface preset"
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    updateField('runoffCoefficient', Number(e.target.value));
                  }}
                  className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-medium text-[#1E40AF] focus:outline-none"
                >
                  <option value="">Choose roof surface preset...</option>
                  {ROOF_MATERIAL_PRESETS.map((p) => (
                    <option key={p.label} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="guided-runoff" className="block text-xs font-semibold text-[#17365D]">
                    Roof water runoff factor (0.01 – 1.00)
                  </label>
                  <input
                    id="guided-runoff"
                    type="number"
                    step="0.01"
                    value={Number.isFinite(form.runoffCoefficient) ? form.runoffCoefficient : ''}
                    onChange={(e) =>
                      updateField(
                        'runoffCoefficient',
                        e.target.value === '' ? Number.NaN : Number(e.target.value)
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-[#64748B]">
                    Shows how much rain flows off your roof surface instead of evaporating or soaking in (for
                    example, 0.85 means 85% runs off cleanly).
                  </p>
                </div>

                <div>
                  <label htmlFor="guided-efficiency" className="block text-xs font-semibold text-[#17365D]">
                    Water collection efficiency (0.01 – 1.00)
                  </label>
                  <input
                    id="guided-efficiency"
                    type="number"
                    step="0.01"
                    value={Number.isFinite(form.collectionEfficiency) ? form.collectionEfficiency : ''}
                    onChange={(e) =>
                      updateField(
                        'collectionEfficiency',
                        e.target.value === '' ? Number.NaN : Number(e.target.value)
                      )
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-[#64748B]">
                    Accounts for minor losses in gutters, leaf screens, and first-flush diverters before water
                    reaches your tank (for example, 0.88 means 88% reaches the tank).
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Validation & API Errors */}
        {validationErrors.length > 0 && (
          <div className="rounded-lg border border-[#C56B43]/40 bg-[#FFF7ED] p-3.5 text-xs text-[#9A3412] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Please check your entries:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validationErrors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {apiError && (
          <div className="rounded-lg border border-[#C56B43]/50 bg-[#FFF7ED] p-4 text-xs sm:text-sm text-[#7C2D12] space-y-1">
            <div className="flex items-center gap-2 font-semibold text-[#9A3412]">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Trained Model Unavailable
            </div>
            <p className="leading-relaxed">{apiError}</p>
          </div>
        )}

        {/* Section C: Primary Action Button */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#E2E8F0] pt-4">
          <span className="text-xs text-[#64748B]">
            Conversions to cubic metres happen automatically before prediction and water-balance math.
          </span>
          <button
            type="submit"
            disabled={isPredicting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {isPredicting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Calculating...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Calculate My Rainwater Potential
              </>
            )}
          </button>
        </div>
      </form>

      {/* Redesigned Results Section (Only shown when real model prediction succeeded) */}
      {result && (
        <div className="space-y-6">
          {/* Unit Switcher Header */}
          <div className="flex flex-col gap-3 rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-[#17365D]">
                Your Rainwater Assessment Results
              </h3>
              <p className="text-xs text-[#334155]">
                Calculated from the trained prediction model and your building’s storage and water needs
              </p>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-white p-1 self-start">
              <button
                type="button"
                onClick={() => setDisplayUnit('litres')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  displayUnit === 'litres'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#475569] hover:text-[#17365D]'
                }`}
              >
                Litres (L)
              </button>
              <button
                type="button"
                onClick={() => setDisplayUnit('m3')}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  displayUnit === 'm3'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-[#475569] hover:text-[#17365D]'
                }`}
              >
                Cubic Metres (m³)
              </button>
            </div>
          </div>

          {/* 5 Prioritized Output Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <ResultMetricCard
              label="Rainwater you could collect per year"
              primaryValue={formatVolume(result.balance.predictedHarvestM3, displayUnit)}
              secondaryValue={
                displayUnit === 'litres'
                  ? `${formatPlainNumber(result.balance.predictedHarvestM3, 1)} m³/year`
                  : `${formatPlainNumber(result.balance.predictedHarvestLitres, 0)} litres/year`
              }
              accent="blue"
            />
            <ResultMetricCard
              label="Water available for use"
              primaryValue={formatVolume(result.balance.usableSupplyM3, displayUnit)}
              secondaryValue={
                result.balance.isStorageConstrained
                  ? 'Limited by tank size'
                  : 'Fits within tank turnover'
              }
              accent="teal"
            />
            <ResultMetricCard
              label="Estimated yearly water requirement"
              primaryValue={formatVolume(result.balance.annualDemandM3, displayUnit)}
              secondaryValue="Daily need × 365 days"
              accent="navy"
            />
            <ResultMetricCard
              label="Additional water required"
              primaryValue={formatVolume(result.balance.waterDemandGapM3, displayUnit)}
              secondaryValue={
                result.balance.waterDemandGapM3 > 0
                  ? 'Still needed from other sources'
                  : 'No shortfall projected'
              }
              accent="amber"
            />
            <ResultMetricCard
              label="Percentage of water needs met"
              primaryValue={`${result.balance.demandCoveragePct.toFixed(1)}%`}
              secondaryValue="Of yearly non-drinking needs"
              accent="green"
            />
          </div>

          {/* Visual Coverage Progress Bar & Demand vs Supply Comparison */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4">
              <h4 className="font-display text-base font-semibold text-[#17365D]">
                Percentage of Water Needs Met
              </h4>
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-[#475569]">Yearly non-drinking water covered</span>
                  <span className="font-display text-xl font-bold tabular-nums text-[#0F8B8D]">
                    {result.balance.demandCoveragePct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-4 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#0F8B8D] transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(2, result.balance.demandCoveragePct))}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[#64748B]">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Demand vs Usable Supply visual comparison */}
              <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Yearly Water Requirement vs. Water Available for Use
                </div>
                <ComparisonRow
                  label="Yearly water requirement"
                  valueText={formatVolume(result.balance.annualDemandM3, displayUnit)}
                  pct={
                    (result.balance.annualDemandM3 /
                      Math.max(result.balance.annualDemandM3, result.balance.usableSupplyM3, 1)) *
                    100
                  }
                  color="#17365D"
                />
                <ComparisonRow
                  label="Water available for use"
                  valueText={formatVolume(result.balance.usableSupplyM3, displayUnit)}
                  pct={
                    (result.balance.usableSupplyM3 /
                      Math.max(result.balance.annualDemandM3, result.balance.usableSupplyM3, 1)) *
                    100
                  }
                  color="#0F8B8D"
                />
              </div>
            </div>

            {/* Plain-English Explanation */}
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <h4 className="font-display text-base font-semibold text-[#17365D]">
                  What These Results Mean
                </h4>
                <p className="text-sm text-[#334155] leading-relaxed">
                  Your rooftop could potentially collect approximately{' '}
                  <span className="font-semibold text-[#17365D] tabular-nums">
                    {formatVolume(result.balance.predictedHarvestM3, displayUnit)}
                  </span>{' '}
                  of rainwater annually. Based on your available tank capacity (
                  <span className="font-semibold tabular-nums">
                    {formatVolume(result.balance.storageCapacityM3, displayUnit)}
                  </span>
                  ), around{' '}
                  <span className="font-semibold text-[#0F8B8D] tabular-nums">
                    {result.balance.demandCoveragePct.toFixed(1)}%
                  </span>{' '}
                  of your yearly non-drinking water requirement could be met, leaving{' '}
                  <span className="font-semibold tabular-nums">
                    {formatVolume(result.balance.waterDemandGapM3, displayUnit)}
                  </span>{' '}
                  to be supplied from municipal or other water sources.
                </p>
                <p className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-[#475569] leading-relaxed">
                  Note: Water available for use assumes your tank fills and empties about 12 times per year (
                  <span className="font-mono">tank capacity × 12</span>). This is a simplified yearly estimate,
                  not a detailed daily or monthly rainfall-runoff tank simulation.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                {savedBuildingId ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F8B8D]">
                      <CheckCircle2 className="h-4 w-4 text-[#3A9D5D]" />
                      Saved to Building Explorer ({savedBuildingId})
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectBuilding(savedBuildingId)}
                      className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      View Building Details &amp; Export PDF →
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-xs text-[#64748B]">Save this assessment to your building list</span>
                    <button
                      type="button"
                      onClick={handleSaveBuilding}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#17365D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4474] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Save Building to Explorer
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Practical Recommendations */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-4">
            <div>
              <h4 className="font-display text-base font-semibold text-[#17365D]">
                Practical Recommendations for Your Building
              </h4>
              <p className="text-xs text-[#64748B]">
                Rule-based engineering suggestions generated from your calculated results and building inputs
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {recommendations.map((rec) => {
                const Icon =
                  rec.priority === 'High'
                    ? AlertCircle
                    : rec.category === 'Maintenance'
                    ? Wrench
                    : CheckCircle2;
                const badgeColor =
                  rec.priority === 'High'
                    ? 'text-[#C56B43]'
                    : rec.priority === 'Medium'
                    ? 'text-[#1D4ED8]'
                    : 'text-[#0F8B8D]';

                return (
                  <div
                    key={rec.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2 text-xs sm:text-sm"
                  >
                    <div className="flex items-start gap-2">
                      <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${badgeColor}`} />
                      <div>
                        <div className="font-semibold text-[#17365D]">{rec.title}</div>
                        <div className="text-[11px] text-[#64748B]">{rec.priority} priority</div>
                      </div>
                    </div>
                    <div className="space-y-1.5 text-xs text-[#334155] leading-relaxed pl-6">
                      <p>
                        <span className="font-semibold text-[#0F172A]">What is happening:</span> {rec.problem}
                      </p>
                      <p>
                        <span className="font-semibold text-[#0F172A]">Why it matters:</span> {rec.whyItMatters}
                      </p>
                      <p className="text-[#0F8B8D] font-medium">
                        <span className="font-semibold text-[#17365D]">Action you can take:</span> {rec.action}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Expandable Advanced Technical Details */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setAdvancedInfoOpen((o) => !o)}
              className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[#F8FAFC] cursor-pointer"
            >
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                Advanced Information (Model Artifact &amp; Feature Order)
              </span>
              {advancedInfoOpen ? (
                <ChevronUp className="h-4 w-4 text-[#64748B]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#64748B]" />
              )}
            </button>
            {advancedInfoOpen && (
              <div className="border-t border-[#E2E8F0] px-5 py-4 text-xs text-[#334155] space-y-2">
                <div>
                  <span className="font-semibold text-[#17365D]">Loaded Artifact:</span>{' '}
                  <span className="font-mono">{result.artifactFile}</span> ({result.modelName})
                </div>
                <div>
                  <span className="font-semibold text-[#17365D]">Features Passed in Order:</span>{' '}
                  <span className="font-mono">{MODEL_FEATURE_ORDER.join(' → ')}</span>
                </div>
                <div>
                  <span className="font-semibold text-[#17365D]">Converted Model Input Values:</span>{' '}
                  <span className="font-mono tabular-nums">
                    [{result.inputsM3.roof_area_m2}, {result.inputsM3.annual_rainfall_mm},{' '}
                    {result.inputsM3.runoff_coefficient}, {result.inputsM3.collection_efficiency},{' '}
                    {result.inputsM3.storage_capacity_m3.toFixed(3)}]
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function NumberInput({
  id,
  label,
  tooltip,
  hint,
  value,
  step,
  onChange,
}: {
  id: string;
  label: string;
  tooltip: string;
  hint: string;
  value: number;
  step: string;
  onChange: (val: number) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-semibold text-[#17365D]">
        <span>{label}</span>
        <span title={tooltip} className="text-[#64748B] cursor-help">
          <HelpCircle className="h-3.5 w-3.5" />
        </span>
      </label>
      <input
        id={id}
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
        className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#0F8B8D] focus:bg-white focus:outline-none"
      />
      <p className="mt-1 text-[11px] text-[#64748B]">{hint}</p>
    </div>
  );
}

function ResultMetricCard({
  label,
  primaryValue,
  secondaryValue,
  accent,
}: {
  label: string;
  primaryValue: string;
  secondaryValue: string;
  accent: 'blue' | 'teal' | 'navy' | 'amber' | 'green';
}) {
  const valueColors = {
    blue: 'text-[#1D4ED8]',
    teal: 'text-[#0F8B8D]',
    navy: 'text-[#17365D]',
    amber: 'text-[#C56B43]',
    green: 'text-[#3A9D5D]',
  };
  return (
    <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 flex flex-col justify-between">
      <div className="text-xs font-medium text-[#475569] leading-snug">{label}</div>
      <div className={`mt-2 font-display text-xl sm:text-2xl font-bold tabular-nums ${valueColors[accent]}`}>
        {primaryValue}
      </div>
      <div className="mt-1 text-[11px] text-[#64748B] tabular-nums">{secondaryValue}</div>
    </div>
  );
}

function ComparisonRow({
  label,
  valueText,
  pct,
  color,
}: {
  label: string;
  valueText: string;
  pct: number;
  color: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-[#334155] font-medium">{label}</span>
        <span className="font-mono font-semibold tabular-nums text-[#17365D]">{valueText}</span>
      </div>
      <div className="h-3 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${Math.min(100, Math.max(2, pct))}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}
