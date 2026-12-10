import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Wrench } from 'lucide-react';
import { predictWithRandomForest, TrainedRandomForest, validatePredictionInputs } from '../ml/randomForest';
import { BuildingRecord, PortfolioSummary, PredictionInputs } from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface RecommendationSystemProps {
  records: BuildingRecord[];
  summary: PortfolioSummary;
  forest: TrainedRandomForest | null;
  ensureForestTrained: () => TrainedRandomForest;
  onInspectBuilding: (buildingId: string) => void;
}

type ScreeningTab = 'maintenance' | 'high_potential' | 'largest_gap' | 'storage_constrained';

export function RecommendationSystem({
  records,
  summary,
  forest,
  ensureForestTrained,
  onInspectBuilding,
}: RecommendationSystemProps) {
  const [mode, setMode] = useState<'existing' | 'custom'>('existing');
  const [selectedId, setSelectedId] = useState<string>(records[0]?.building_id ?? '');

  const [customInputs, setCustomInputs] = useState<
    PredictionInputs & { annual_demand_m3: number; roof_condition: string }
  >({
    roof_area_m2: 1850,
    annual_rainfall_mm: 1180,
    runoff_coefficient: 0.87,
    collection_efficiency: 0.89,
    storage_capacity_m3: 45,
    annual_demand_m3: 4500,
    roof_condition: 'Fair',
  });

  const [activeTab, setActiveTab] = useState<ScreeningTab>('maintenance');

  const selectedBuilding = useMemo(
    () => records.find((r) => r.building_id === selectedId) ?? records[0] ?? null,
    [records, selectedId]
  );

  const customValidationErrors = useMemo(() => {
    const errs = validatePredictionInputs(customInputs);
    if (!Number.isFinite(customInputs.annual_demand_m3) || customInputs.annual_demand_m3 <= 0) {
      errs.push('Annual non-potable demand must be positive.');
    }
    return errs;
  }, [customInputs]);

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
        summary
      );
      return {
        items,
        harvestM3: selectedBuilding.estimated_annual_harvest_m3,
        usableM3: selectedBuilding.usable_annual_supply_m3,
        coveragePct: selectedBuilding.demand_coverage_pct,
      };
    }

    if (customValidationErrors.length > 0) {
      return { items: [], harvestM3: 0, usableM3: 0, coveragePct: 0 };
    }

    const trained = forest ?? ensureForestTrained();
    const pred = predictWithRandomForest(trained, customInputs);
    const usable = Math.min(pred.predictedAnnualHarvestM3, customInputs.storage_capacity_m3 * 12);
    const cov =
      customInputs.annual_demand_m3 > 0 ? (usable / customInputs.annual_demand_m3) * 100 : 0;

    const items = generateBuildingRecommendations(
      {
        roof_area_m2: customInputs.roof_area_m2,
        annual_rainfall_mm: customInputs.annual_rainfall_mm,
        runoff_coefficient: customInputs.runoff_coefficient,
        collection_efficiency: customInputs.collection_efficiency,
        storage_capacity_m3: customInputs.storage_capacity_m3,
        predicted_harvest_m3: pred.predictedAnnualHarvestM3,
        annual_demand_m3: customInputs.annual_demand_m3,
        roof_condition: customInputs.roof_condition,
      },
      summary
    );

    return {
      items,
      harvestM3: pred.predictedAnnualHarvestM3,
      usableM3: usable,
      coveragePct: cov,
    };
  }, [mode, selectedBuilding, customInputs, customValidationErrors, forest, ensureForestTrained, summary]);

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
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#17365D]">
              Interactive Engineering Recommendation Generator
            </h2>
            <p className="text-xs text-[#64748B]">
              Evaluates catchment scale, tank turnover cap, limiting parameters, demand coverage, and roof condition
            </p>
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
              Custom Scenario
            </button>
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
                  {r.building_id} — {r.building_name} ({r.campus_name} · Coverage {r.demand_coverage_pct.toFixed(1)}%)
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SmallNumberInput
              label="Roof Area (m²)"
              value={customInputs.roof_area_m2}
              step="25"
              onChange={(v) => setCustomInputs((p) => ({ ...p, roof_area_m2: v }))}
            />
            <SmallNumberInput
              label="Annual Rainfall (mm)"
              value={customInputs.annual_rainfall_mm}
              step="25"
              onChange={(v) => setCustomInputs((p) => ({ ...p, annual_rainfall_mm: v }))}
            />
            <SmallNumberInput
              label="Runoff Coefficient"
              value={customInputs.runoff_coefficient}
              step="0.01"
              onChange={(v) => setCustomInputs((p) => ({ ...p, runoff_coefficient: v }))}
            />
            <SmallNumberInput
              label="Collection Efficiency"
              value={customInputs.collection_efficiency}
              step="0.01"
              onChange={(v) => setCustomInputs((p) => ({ ...p, collection_efficiency: v }))}
            />
            <SmallNumberInput
              label="Storage Capacity (m³)"
              value={customInputs.storage_capacity_m3}
              step="5"
              onChange={(v) => setCustomInputs((p) => ({ ...p, storage_capacity_m3: v }))}
            />
            <SmallNumberInput
              label="Annual Demand (m³/yr)"
              value={customInputs.annual_demand_m3}
              step="100"
              onChange={(v) => setCustomInputs((p) => ({ ...p, annual_demand_m3: v }))}
            />
            <div>
              <label className="block text-xs font-semibold text-[#475569]">Roof Condition</label>
              <select
                value={customInputs.roof_condition}
                onChange={(e) => setCustomInputs((p) => ({ ...p, roof_condition: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
              >
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="Needs Maintenance">Needs Maintenance</option>
              </select>
            </div>
          </div>
        )}

        {mode === 'custom' && customValidationErrors.length > 0 && (
          <div className="rounded-lg border border-[#C56B43]/40 bg-[#C56B43]/10 p-3 text-xs text-[#8C3F1E]">
            {customValidationErrors.join(' ')}
          </div>
        )}

        {/* Calculated Summary Strip */}
        {activeRecommendations.items.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 text-xs">
            <div>
              <span className="text-[#64748B]">{mode === 'custom' ? 'RF Predicted Harvest:' : 'Estimated Harvest:'}</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-[#0F8B8D]">
                {formatNumber(activeRecommendations.harvestM3, 1)} m³/yr
              </span>
            </div>
            <div>
              <span className="text-[#64748B]">Usable Supply (12× tank):</span>{' '}
              <span className="font-mono font-semibold tabular-nums text-[#17365D]">
                {formatNumber(activeRecommendations.usableM3, 1)} m³/yr
              </span>
            </div>
            <div>
              <span className="text-[#64748B]">Demand Coverage:</span>{' '}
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
                ? 'text-[#0F8B8D]'
                : 'text-[#3A9D5D]';
            return (
              <div key={rec.id} className="py-3.5 first:pt-0 last:pb-0 flex gap-3 text-sm">
                <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${clr}`} />
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#17365D]">{rec.title}</span>
                    <span className="text-xs text-[#64748B]">
                      · {rec.category} · {rec.priority} priority
                    </span>
                  </div>
                  <p className="text-[#334155] leading-relaxed">{rec.rationale}</p>
                  <p className="text-xs font-medium text-[#0F8B8D]">Recommended action: {rec.action}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Campus-Wide Portfolio Screening */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] px-5 py-4">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Portfolio Screening Queues
          </h3>
          <p className="text-xs text-[#64748B]">
            Actionable shortlists derived from the filtered dataset · Click any row to open Building Details
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <TabBtn
              active={activeTab === 'maintenance'}
              onClick={() => setActiveTab('maintenance')}
              label={`Needs Roof Maintenance (${formatNumber(screeningData.maintenance.length)})`}
            />
            <TabBtn
              active={activeTab === 'storage_constrained'}
              onClick={() => setActiveTab('storage_constrained')}
              label={`Storage-Constrained (${formatNumber(screeningData.storageConstrained.length)})`}
            />
            <TabBtn
              active={activeTab === 'high_potential'}
              onClick={() => setActiveTab('high_potential')}
              label="Top 15 High Potential"
            />
            <TabBtn
              active={activeTab === 'largest_gap'}
              onClick={() => setActiveTab('largest_gap')}
              label="Top 15 Largest Demand Gaps"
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
                <th className="px-4 py-3 font-semibold text-right">Roof (m²)</th>
                <th className="px-4 py-3 font-semibold text-right">Tank (m³)</th>
                <th className="px-4 py-3 font-semibold text-right">Harvest (m³)</th>
                <th className="px-4 py-3 font-semibold text-right">Gap (m³)</th>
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
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(b.storage_capacity_m3, 1)}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F8B8D]">
                    {formatNumber(b.estimated_annual_harvest_m3, 1)}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#C56B43]">
                    {formatNumber(b.water_demand_gap_m3, 1)}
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
