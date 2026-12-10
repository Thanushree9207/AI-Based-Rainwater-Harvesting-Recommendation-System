import React, { useMemo } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, FileDown, Wrench } from 'lucide-react';
import { predictWithRandomForest, TrainedRandomForest } from '../ml/randomForest';
import { BuildingRecord, PortfolioSummary } from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { exportBuildingPdfReport } from '../utils/pdfReport';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface BuildingDetailsProps {
  records: BuildingRecord[];
  selectedBuildingId: string;
  onSelectBuilding: (buildingId: string) => void;
  summary: PortfolioSummary;
  forest: TrainedRandomForest | null;
  ensureForestTrained: () => TrainedRandomForest;
  onSendToPredictor: (building: BuildingRecord) => void;
}

export function BuildingDetails({
  records,
  selectedBuildingId,
  onSelectBuilding,
  summary,
  forest,
  ensureForestTrained,
  onSendToPredictor,
}: BuildingDetailsProps) {
  const building = useMemo(() => {
    if (records.length === 0) return null;
    return records.find((r) => r.building_id === selectedBuildingId) ?? records[0];
  }, [records, selectedBuildingId]);

  const mlPrediction = useMemo(() => {
    if (!building) return null;
    const trained = forest ?? ensureForestTrained();
    return predictWithRandomForest(trained, {
      roof_area_m2: building.roof_area_m2,
      annual_rainfall_mm: building.annual_rainfall_mm,
      runoff_coefficient: building.runoff_coefficient,
      collection_efficiency: building.collection_efficiency,
      storage_capacity_m3: building.storage_capacity_m3,
      daily_nonpotable_demand_m3: building.daily_nonpotable_demand_m3,
    });
  }, [building, forest, ensureForestTrained]);

  const recommendations = useMemo(() => {
    if (!building) return [];
    return generateBuildingRecommendations(
      {
        roof_area_m2: building.roof_area_m2,
        annual_rainfall_mm: building.annual_rainfall_mm,
        runoff_coefficient: building.runoff_coefficient,
        collection_efficiency: building.collection_efficiency,
        storage_capacity_m3: building.storage_capacity_m3,
        predicted_harvest_m3: building.estimated_annual_harvest_m3,
        annual_demand_m3: building.estimated_annual_demand_m3,
        roof_condition: building.roof_condition,
      },
      summary
    );
  }, [building, summary]);

  if (!building || !mlPrediction) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        No buildings match the current filters. Reset filters to inspect building details.
      </div>
    );
  }

  const storageTurnoverCap = building.storage_capacity_m3 * 12;
  const isStorageConstrained = building.estimated_annual_harvest_m3 > storageTurnoverCap;

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex-1 max-w-2xl">
          <label htmlFor="building-select" className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Select Building Record
          </label>
          <select
            id="building-select"
            value={building.building_id}
            onChange={(e) => onSelectBuilding(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
          >
            {records.slice(0, 1800).map((r) => (
              <option key={r.building_id} value={r.building_id}>
                {r.building_id} — {r.building_name} ({r.campus_name} · {r.building_type})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => exportBuildingPdfReport(building, mlPrediction, recommendations)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" />
            Export to PDF
          </button>
          <button
            type="button"
            onClick={() => onSendToPredictor(building)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#17365D] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
          >
            Test Parameters in ML Predictor
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Identity Header */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="font-mono text-xs text-[#0F8B8D] font-semibold">{building.building_id}</div>
            <h2 className="mt-0.5 font-display text-xl font-bold text-[#17365D]">{building.building_name}</h2>
            <p className="mt-1 text-sm text-[#475569]">
              {building.building_type}
              <span className="mx-2 text-[#CBD5E1]">·</span>
              {building.campus_name}
              <span className="mx-2 text-[#CBD5E1]">·</span>
              {building.campus_zone}
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-[#475569]">
            <div>
              <div className="text-[#64748B]">Roof Condition</div>
              <div
                className={`mt-0.5 font-semibold ${
                  building.roof_condition === 'Good'
                    ? 'text-[#3A9D5D]'
                    : building.roof_condition === 'Needs Maintenance'
                    ? 'text-[#C56B43]'
                    : 'text-[#0F8B8D]'
                }`}
              >
                {building.roof_condition}
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Occupancy</div>
              <div className="mt-0.5 font-mono tabular-nums font-semibold text-[#0F172A]">
                {formatNumber(building.occupancy_persons)} persons
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Daily Non-Potable Demand</div>
              <div className="mt-0.5 font-mono tabular-nums font-semibold text-[#0F172A]">
                {building.daily_nonpotable_demand_m3.toFixed(2)} m³/day
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Random Forest Model Prediction Summary */}
      <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
            Random Forest Model Prediction
          </div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="font-display text-2xl font-bold tabular-nums text-[#17365D]">
              {formatNumber(mlPrediction.predictedAnnualHarvestM3, 2)} m³/year
            </span>
            <span className="font-mono text-xs tabular-nums text-[#475569]">
              Ensemble SD: ±{formatNumber(mlPrediction.treeStdDevM3, 1)} m³/yr
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-6 text-xs">
          <div>
            <div className="text-[#475569]">Dataset Formula Yield</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#0F172A]">
              {formatNumber(building.estimated_annual_harvest_m3, 2)} m³/yr
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Prediction Delta</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#1D4ED8]">
              {mlPrediction.differenceM3 >= 0 ? '+' : ''}
              {formatNumber(mlPrediction.differenceM3, 2)} m³/yr
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Predicted Coverage</div>
            <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#17365D]">
              {(mlPrediction.demandCoveragePct ?? building.demand_coverage_pct).toFixed(1)}%
            </div>
          </div>
        </div>
      </div>

      {/* Physical & Climatic Parameters + Water-Balance Outputs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
            Catchment & System Parameters
          </h3>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <StatCell label="Roof Area" value={`${formatNumber(building.roof_area_m2, 1)} m²`} />
            <StatCell label="Annual Rainfall" value={`${formatNumber(building.annual_rainfall_mm, 1)} mm`} />
            <StatCell label="Runoff Coefficient" value={building.runoff_coefficient.toFixed(3)} />
            <StatCell label="Collection Efficiency" value={building.collection_efficiency.toFixed(3)} />
            <StatCell label="Storage Capacity" value={`${formatNumber(building.storage_capacity_m3, 1)} m³`} />
            <StatCell label="12× Storage Proxy" value={`${formatNumber(storageTurnoverCap, 1)} m³/yr`} />
          </dl>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
            Annual Water-Balance Performance
          </h3>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <StatCell
              label="Est. Annual Harvest"
              value={`${formatNumber(building.estimated_annual_harvest_m3, 2)} m³`}
              accent="teal"
            />
            <StatCell
              label="Usable Annual Supply"
              value={`${formatNumber(building.usable_annual_supply_m3, 2)} m³`}
              accent="green"
            />
            <StatCell
              label="Est. Annual Demand"
              value={`${formatNumber(building.estimated_annual_demand_m3, 2)} m³`}
            />
            <StatCell
              label="Water-Demand Gap"
              value={`${formatNumber(building.water_demand_gap_m3, 2)} m³`}
              accent={building.water_demand_gap_m3 > 0 ? 'amber' : 'green'}
            />
            <StatCell
              label="Demand Coverage"
              value={`${building.demand_coverage_pct.toFixed(2)}%`}
              accent="green"
            />
            <StatCell
              label="Storage Constraint"
              value={isStorageConstrained ? 'Constrained' : 'Within Limit'}
              accent={isStorageConstrained ? 'amber' : 'green'}
            />
          </dl>
        </div>
      </div>

      {/* Explicit Equation Breakdown */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
          Catchment-to-Use Water-Balance Calculation Breakdown
        </h3>
        <div className="mt-3 space-y-2.5 text-xs sm:text-sm text-[#334155]">
          <FormulaRow
            label="1. Estimated Annual Harvesting Potential"
            expression={`${formatNumber(building.roof_area_m2, 2)} × ${formatNumber(building.annual_rainfall_mm, 1)} × ${building.runoff_coefficient.toFixed(3)} × ${building.collection_efficiency.toFixed(3)} ÷ 1,000`}
            result={`${formatNumber(building.estimated_annual_harvest_m3, 2)} m³/year`}
          />
          <FormulaRow
            label="2. Estimated Annual Non-Potable Demand"
            expression={`${building.daily_nonpotable_demand_m3.toFixed(3)} m³/day × 365 days`}
            result={`${formatNumber(building.estimated_annual_demand_m3, 2)} m³/year`}
          />
          <FormulaRow
            label="3. Usable Annual Supply (12× turnover proxy)"
            expression={`min(${formatNumber(building.estimated_annual_harvest_m3, 2)}, ${formatNumber(building.storage_capacity_m3, 2)} × 12)`}
            result={`${formatNumber(building.usable_annual_supply_m3, 2)} m³/year`}
          />
          <FormulaRow
            label="4. Water-Demand Gap"
            expression={`max(${formatNumber(building.estimated_annual_demand_m3, 2)} − ${formatNumber(building.usable_annual_supply_m3, 2)}, 0)`}
            result={`${formatNumber(building.water_demand_gap_m3, 2)} m³/year`}
          />
          <FormulaRow
            label="5. Demand Coverage Percentage"
            expression={`${formatNumber(building.usable_annual_supply_m3, 2)} ÷ ${formatNumber(building.estimated_annual_demand_m3, 2)} × 100`}
            result={`${building.demand_coverage_pct.toFixed(2)}%`}
          />
        </div>
      </div>

      {/* Building-Specific Recommendations */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-display text-base font-semibold text-[#17365D]">
          Building-Specific Engineering Recommendations
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Generated directly from this building’s physical parameters, water-balance results, and dataset quartiles
        </p>

        <div className="mt-4 divide-y divide-[#E2E8F0]">
          {recommendations.map((rec) => {
            const Icon =
              rec.priority === 'High'
                ? AlertTriangle
                : rec.category === 'Maintenance'
                ? Wrench
                : CheckCircle2;
            const iconClr =
              rec.priority === 'High'
                ? 'text-[#C56B43]'
                : rec.priority === 'Medium'
                ? 'text-[#0F8B8D]'
                : 'text-[#3A9D5D]';
            return (
              <div key={rec.id} className="py-3.5 first:pt-0 last:pb-0 flex gap-3">
                <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconClr}`} />
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#17365D]">{rec.title}</span>
                    <span className="text-xs text-[#64748B]">
                      · {rec.category} · {rec.priority} priority
                    </span>
                  </div>
                  <p className="text-[#334155] leading-relaxed">{rec.rationale}</p>
                  <p className="text-xs text-[#0F8B8D] font-medium">Recommended action: {rec.action}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: 'teal' | 'green' | 'amber';
}) {
  const clr =
    accent === 'teal'
      ? 'text-[#0F8B8D]'
      : accent === 'green'
      ? 'text-[#3A9D5D]'
      : accent === 'amber'
      ? 'text-[#C56B43]'
      : 'text-[#0F172A]';
  return (
    <div>
      <dt className="text-xs text-[#64748B]">{label}</dt>
      <dd className={`mt-1 font-mono text-base font-semibold tabular-nums ${clr}`}>{value}</dd>
    </div>
  );
}

function FormulaRow({
  label,
  expression,
  result,
}: {
  label: string;
  expression: string;
  result: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-[#F8FAFC] px-3.5 py-2.5 border border-[#E2E8F0] md:flex-row md:items-center md:justify-between">
      <div>
        <div className="font-medium text-[#17365D]">{label}</div>
        <div className="font-mono text-xs text-[#64748B]">{expression}</div>
      </div>
      <div className="font-mono font-semibold tabular-nums text-[#0F172A] shrink-0">{result}</div>
    </div>
  );
}
