import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, Sparkles, Wrench } from 'lucide-react';
import { PredictionApiError, requestMlPrediction } from '../services/predictionApi';
import {
  calculateWaterBalance,
  formatVolume,
  litresToM3,
  validateGuidedPredictionInputs,
} from '../services/waterBalance';
import { BuildingRecord, PortfolioSummary, PredictionResult, VolumeUnit } from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface RecommendationSystemProps {
  records: BuildingRecord[];
  summary: PortfolioSummary;
  onInspectBuilding: (buildingId: string) => void;
}

type ScreeningTab = 'maintenance' | 'high_potential' | 'largest_gap' | 'storage_constrained';

export function RecommendationSystem({
  records,
  summary,
  onInspectBuilding,
}: RecommendationSystemProps) {
  const [mode, setMode] = useState<'existing' | 'custom'>('existing');
  const [unit, setUnit] = useState<VolumeUnit>('litres');
  const [selectedId, setSelectedId] = useState<string>(records[0]?.building_id ?? '');

  const [roofAreaM2, setRoofAreaM2] = useState<number>(1850);
  const [annualRainfallMm, setAnnualRainfallMm] = useState<number>(1180);
  const [storageCapacityLitres, setStorageCapacityLitres] = useState<number>(45000);
  const [dailyDemandLitres, setDailyDemandLitres] = useState<number>(12000);
  const [runoffCoefficient, setRunoffCoefficient] = useState<number>(0.85);
  const [collectionEfficiency, setCollectionEfficiency] = useState<number>(0.88);
  const [roofCondition, setRoofCondition] = useState<'Good' | 'Fair' | 'Needs Maintenance'>('Fair');

  const [customValidationErrors, setCustomValidationErrors] = useState<string[]>([]);
  const [customApiError, setCustomApiError] = useState<string | null>(null);
  const [customLoading, setCustomLoading] = useState<boolean>(false);
  const [customResult, setCustomResult] = useState<PredictionResult | null>(null);

  const [activeTab, setActiveTab] = useState<ScreeningTab>('maintenance');

  const selectedBuilding = useMemo(
    () => records.find((r) => r.building_id === selectedId) ?? records[0] ?? null,
    [records, selectedId]
  );

  const handleCalculateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomApiError(null);
    const errs = validateGuidedPredictionInputs({
      buildingName: 'Custom Building',
      buildingType: 'Academic Block',
      roofAreaM2,
      annualRainfallMm,
      storageCapacityLitres,
      dailyDemandLitres,
      runoffCoefficient,
      collectionEfficiency,
      roofCondition,
    });
    setCustomValidationErrors(errs);
    if (errs.length > 0) {
      setCustomResult(null);
      return;
    }

    const storageM3 = litresToM3(storageCapacityLitres);
    const dailyDemandM3 = litresToM3(dailyDemandLitres);

    setCustomLoading(true);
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
      setCustomResult({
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
      });
    } catch (err) {
      setCustomResult(null);
      setCustomApiError(
        err instanceof PredictionApiError
          ? err.message
          : 'Prediction backend is unavailable.'
      );
    } finally {
      setCustomLoading(false);
    }
  };

  const activeRecommendations = useMemo(() => {
    if (mode === 'existing') {
      if (!selectedBuilding) return { items: [], harvestM3: 0, usableM3: 0, coveragePct: 0 };
      const items = generateBuildingRecommendations(
        {
          roof_area_m2: selectedBuilding.roof_area_m2,
          annual_rainfall_mm: selectedBuilding.annual_rainfall_mm,
          runoff_coefficient: selectedBuilding.runoff_coefficient,
          collection_efficiency: selectedBuilding.collection_efficiency,
          storage_capacity_m3: selectedBuilding.storage_capacity_m3,
          predicted_harvest_m3: selectedBuilding.estimated_annual_harvest_m3,
          annual_demand_m3: selectedBuilding.estimated_annual_demand_m3,
          roof_condition: selectedBuilding.roof_condition,
        },
        summary,
        unit
      );
      return {
        items,
        harvestM3: selectedBuilding.estimated_annual_harvest_m3,
        usableM3: selectedBuilding.usable_annual_supply_m3,
        coveragePct: selectedBuilding.demand_coverage_pct,
      };
    }

    if (!customResult) return { items: [], harvestM3: 0, usableM3: 0, coveragePct: 0 };
    const items = generateBuildingRecommendations(
      {
        roof_area_m2: customResult.inputsM3.roof_area_m2,
        annual_rainfall_mm: customResult.inputsM3.annual_rainfall_mm,
        runoff_coefficient: customResult.inputsM3.runoff_coefficient,
        collection_efficiency: customResult.inputsM3.collection_efficiency,
        storage_capacity_m3: customResult.inputsM3.storage_capacity_m3,
        predicted_harvest_m3: customResult.balance.predictedHarvestM3,
        annual_demand_m3: customResult.balance.annualDemandM3,
        roof_condition: roofCondition,
      },
      summary,
      unit
    );
    return {
      items,
      harvestM3: customResult.balance.predictedHarvestM3,
      usableM3: customResult.balance.usableSupplyM3,
      coveragePct: customResult.balance.demandCoveragePct,
    };
  }, [mode, selectedBuilding, customResult, roofCondition, summary, unit]);

  const screeningData = useMemo(() => {
    const maintenance = records
      .filter((r) => r.roof_condition === 'Needs Maintenance')
      .sort((a, b) => b.roof_area_m2 - a.roof_area_m2);
    const highPotential = [...records]
      .sort((a, b) => b.estimated_annual_harvest_m3 - a.estimated_annual_harvest_m3)
      .slice(0, 15);
    const largestGap = [...records]
      .sort((a, b) => b.water_demand_gap_m3 - a.water_demand_gap_m3)
      .slice(0, 15);
    const storageConstrained = records
      .filter((r) => r.storage_capacity_m3 * 12 < r.estimated_annual_harvest_m3)
      .sort((a, b) => b.estimated_annual_harvest_m3 - a.estimated_annual_harvest_m3);

    return { maintenance, highPotential, largestGap, storageConstrained };
  }, [records]);

  const activeRows = useMemo(() => {
    switch (activeTab) {
      case 'maintenance':
        return screeningData.maintenance.slice(0, 25);
      case 'high_potential':
        return screeningData.highPotential;
      case 'largest_gap':
        return screeningData.largestGap;
      case 'storage_constrained':
        return screeningData.storageConstrained.slice(0, 25);
    }
  }, [activeTab, screeningData]);

  return (
    <div className="space-y-6">
      {/* Interactive Recommender */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white p-5 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#17365D]">
              Practical Rainwater Advice Generator
            </h2>
            <p className="text-xs text-[#64748B]">
              Checks rooftop size, tank capacity, daily water needs, and roof condition to suggest next steps
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#CBD5E1] p-0.5 bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setUnit('litres')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  unit === 'litres' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                }`}
              >
                Litres
              </button>
              <button
                type="button"
                onClick={() => setUnit('m3')}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  unit === 'm3' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                }`}
              >
                m³
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-[#CBD5E1] p-0.5 bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  mode === 'existing' ? 'bg-[#17365D] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Existing Building
              </button>
              <button
                type="button"
                onClick={() => setMode('custom')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  mode === 'custom' ? 'bg-[#17365D] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Custom Building
              </button>
            </div>
          </div>
        </div>

        {mode === 'existing' ? (
          <div>
            <label htmlFor="rec-building-select" className="block text-xs font-semibold text-[#475569]">
              Choose a Building Record
            </label>
            <select
              id="rec-building-select"
              value={selectedBuilding?.building_id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="mt-1.5 w-full max-w-2xl rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
            >
              {records.map((r) => (
                <option key={r.building_id} value={r.building_id}>
                  {r.building_id} — {r.building_name} ({r.campus_name} · Water needs met:{' '}
                  {r.demand_coverage_pct.toFixed(1)}%)
                </option>
              ))}
            </select>
          </div>
        ) : (
          <form onSubmit={handleCalculateCustom} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SmallNumberInput
                label="Size of your rooftop (m²)"
                value={roofAreaM2}
                step="25"
                onChange={(v) => {
                  setRoofAreaM2(v);
                  setCustomResult(null);
                }}
              />
              <SmallNumberInput
                label="Average yearly rainfall (mm)"
                value={annualRainfallMm}
                step="25"
                onChange={(v) => {
                  setAnnualRainfallMm(v);
                  setCustomResult(null);
                }}
              />
              <SmallNumberInput
                label="Available tank capacity (litres)"
                value={storageCapacityLitres}
                step="1000"
                onChange={(v) => {
                  setStorageCapacityLitres(v);
                  setCustomResult(null);
                }}
              />
              <SmallNumberInput
                label="Daily water need (litres/day)"
                value={dailyDemandLitres}
                step="500"
                onChange={(v) => {
                  setDailyDemandLitres(v);
                  setCustomResult(null);
                }}
              />
              <SmallNumberInput
                label="Roof water runoff factor"
                value={runoffCoefficient}
                step="0.01"
                onChange={(v) => {
                  setRunoffCoefficient(v);
                  setCustomResult(null);
                }}
              />
              <SmallNumberInput
                label="Water collection efficiency"
                value={collectionEfficiency}
                step="0.01"
                onChange={(v) => {
                  setCollectionEfficiency(v);
                  setCustomResult(null);
                }}
              />
              <div>
                <label className="block text-xs font-semibold text-[#475569]">Roof Condition</label>
                <select
                  value={roofCondition}
                  onChange={(e) =>
                    setRoofCondition(e.target.value as 'Good' | 'Fair' | 'Needs Maintenance')
                  }
                  className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
                >
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Needs Maintenance">Needs Maintenance</option>
                </select>
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={customLoading}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
                >
                  {customLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  Get Recommendations
                </button>
              </div>
            </div>

            {customValidationErrors.length > 0 && (
              <div className="rounded-lg border border-[#C56B43]/40 bg-[#FFF7ED] p-3 text-xs text-[#8C3F1E]">
                {customValidationErrors.join(' ')}
              </div>
            )}

            {customApiError && (
              <div className="rounded-lg border border-[#C56B43]/50 bg-[#FFF7ED] p-3.5 text-xs text-[#7C2D12] flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-[#C56B43] shrink-0 mt-0.5" />
                <span>{customApiError}</span>
              </div>
            )}
          </form>
        )}

        {/* Calculated Summary Strip */}
        {activeRecommendations.items.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 text-xs">
            <div>
              <span className="text-[#475569]">Rainwater you could collect/yr:</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-[#1D4ED8]">
                {formatVolume(activeRecommendations.harvestM3, unit, 1)}
              </span>
            </div>
            <div>
              <span className="text-[#475569]">Water available for use/yr:</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-[#0F8B8D]">
                {formatVolume(activeRecommendations.usableM3, unit, 1)}
              </span>
            </div>
            <div>
              <span className="text-[#475569]">Percentage of water needs met:</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-[#3A9D5D]">
                {activeRecommendations.coveragePct.toFixed(1)}%
              </span>
            </div>
          </div>
        )}

        {/* Recommendations List */}
        <div className="divide-y divide-[#E2E8F0]">
          {activeRecommendations.items.map((rec) => {
            const Icon =
              rec.priority === 'High'
                ? AlertTriangle
                : rec.category === 'Maintenance'
                ? Wrench
                : CheckCircle2;
            const clr =
              rec.priority === 'High'
                ? 'text-[#C56B43]'
                : rec.priority === 'Medium'
                ? 'text-[#1D4ED8]'
                : 'text-[#3A9D5D]';
            return (
              <div key={rec.id} className="py-4 first:pt-0 last:pb-0 flex gap-3 text-sm">
                <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${clr}`} />
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#17365D]">{rec.title}</span>
                    <span className="text-xs text-[#64748B]">· {rec.priority} priority</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                    <span className="font-semibold text-[#0F172A]">What is happening:</span> {rec.problem}
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    <span className="font-semibold text-[#0F172A]">Why it matters:</span> {rec.whyItMatters}
                  </p>
                  <p className="text-xs font-medium text-[#0F8B8D]">
                    <span className="font-semibold text-[#17365D]">Action you can take:</span> {rec.action}
                  </p>
                </div>
              </div>
            );
          })}
          {mode === 'custom' && activeRecommendations.items.length === 0 && !customApiError && (
            <div className="py-4 text-xs text-[#64748B]">
              Enter your building details above and click <span className="font-semibold">Get Recommendations</span> to
              calculate rainwater potential using the connected trained model and view tailored advice.
            </div>
          )}
        </div>
      </div>

      {/* Portfolio Priority Lists */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] px-5 py-4">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Priority Building Lists
          </h3>
          <p className="text-xs text-[#64748B]">
            Quick lists to help spot repairs, small tanks, and top savings opportunities · Click any row for details
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <TabBtn
              active={activeTab === 'maintenance'}
              onClick={() => setActiveTab('maintenance')}
              label={`Needs Roof Repairs (${formatNumber(screeningData.maintenance.length)})`}
            />
            <TabBtn
              active={activeTab === 'storage_constrained'}
              onClick={() => setActiveTab('storage_constrained')}
              label={`Tank Too Small (${formatNumber(screeningData.storageConstrained.length)})`}
            />
            <TabBtn
              active={activeTab === 'high_potential'}
              onClick={() => setActiveTab('high_potential')}
              label="Top 15 Highest Savings"
            />
            <TabBtn
              active={activeTab === 'largest_gap'}
              onClick={() => setActiveTab('largest_gap')}
              label="Top 15 Largest Water Shortfalls"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Building</th>
                <th className="px-4 py-3 font-semibold">Campus</th>
                <th className="px-4 py-3 font-semibold">Roof Condition</th>
                <th className="px-4 py-3 font-semibold text-right">Rooftop (m²)</th>
                <th className="px-4 py-3 font-semibold text-right">Tank Size</th>
                <th className="px-4 py-3 font-semibold text-right">Rainwater/Yr</th>
                <th className="px-4 py-3 font-semibold text-right">Shortfall/Yr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {activeRows.map((b) => (
                <tr
                  key={b.building_id}
                  onClick={() => onInspectBuilding(b.building_id)}
                  className="hover:bg-[#F1F5F9]/80 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-2.5 font-mono text-xs text-[#64748B]">{b.building_id}</td>
                  <td className="px-4 py-2.5 font-medium text-[#17365D]">{b.building_name}</td>
                  <td className="px-4 py-2.5 text-[#475569]">{b.campus_name}</td>
                  <td className="px-4 py-2.5 text-[#475569]">{b.roof_condition}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(b.roof_area_m2, 1)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                    {formatVolume(b.storage_capacity_m3, unit, 1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F8B8D]">
                    {formatVolume(b.estimated_annual_harvest_m3, unit, 1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#C56B43]">
                    {formatVolume(b.water_demand_gap_m3, unit, 1)}
                  </td>
                </tr>
              ))}
              {activeRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#64748B]">
                    No buildings match this queue under current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SmallNumberInput({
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
      <label className="block text-xs font-semibold text-[#475569]">{label}</label>
      <input
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value === '' ? Number.NaN : Number(e.target.value))}
        className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 font-mono text-xs tabular-nums text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
      />
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
        active
          ? 'bg-[#17365D] text-white'
          : 'border border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
      }`}
    >
      {label}
    </button>
  );
}
