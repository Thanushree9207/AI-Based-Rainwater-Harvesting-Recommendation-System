import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  FileDown,
  Loader2,
  Wrench,
} from 'lucide-react';
import {
  fetchBackendHealth,
  PredictionApiError,
  requestMlPrediction,
} from '../services/predictionApi';
import { calculateWaterBalance, formatVolume } from '../services/waterBalance';
import {
  BackendHealthResponse,
  BuildingRecord,
  PortfolioSummary,
  PredictionResult,
  VolumeUnit,
} from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { exportBuildingPdfReport } from '../utils/pdfReport';
import { generateBuildingRecommendations } from '../utils/recommendations';

interface BuildingDetailsProps {
  records: BuildingRecord[];
  selectedBuildingId: string;
  onSelectBuilding: (buildingId: string) => void;
  summary: PortfolioSummary;
  onSendToPredictor: (building: BuildingRecord) => void;
}

export function BuildingDetails({
  records,
  selectedBuildingId,
  onSelectBuilding,
  summary,
  onSendToPredictor,
}: BuildingDetailsProps) {
  const [unit, setUnit] = useState<VolumeUnit>('litres');
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(true);
  const [livePrediction, setLivePrediction] = useState<PredictionResult | null>(null);
  const [liveLoading, setLiveLoading] = useState<boolean>(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchBackendHealth()
      .then((h) => {
        if (active) setHealth(h);
      })
      .finally(() => {
        if (active) setCheckingHealth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const building = useMemo(() => {
    if (records.length === 0) return null;
    return records.find((r) => r.building_id === selectedBuildingId) ?? records[0];
  }, [records, selectedBuildingId]);

  useEffect(() => {
    setLivePrediction(null);
    setLiveError(null);
  }, [building?.building_id]);

  const recommendations = useMemo(() => {
    if (!building) return [];
    return generateBuildingRecommendations(
      {
        roof_area_m2: building.roof_area_m2,
        annual_rainfall_mm: building.annual_rainfall_mm,
        runoff_coefficient: building.runoff_coefficient,
        collection_efficiency: building.collection_efficiency,
        storage_capacity_m3: building.storage_capacity_m3,
        predicted_harvest_m3: livePrediction
          ? livePrediction.balance.predictedHarvestM3
          : building.estimated_annual_harvest_m3,
        annual_demand_m3: building.estimated_annual_demand_m3,
        roof_condition: building.roof_condition,
      },
      summary,
      unit
    );
  }, [building, summary, unit, livePrediction]);

  if (!building) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        No buildings match the current filters. Reset filters to inspect building details.
      </div>
    );
  }

  const handleRunLiveModelCheck = async () => {
    setLiveError(null);
    setLiveLoading(true);
    try {
      const response = await requestMlPrediction({
        roof_area_m2: building.roof_area_m2,
        annual_rainfall_mm: building.annual_rainfall_mm,
        runoff_coefficient: building.runoff_coefficient,
        collection_efficiency: building.collection_efficiency,
        storage_capacity_m3: building.storage_capacity_m3,
      });
      const balance = calculateWaterBalance({
        predictedHarvestM3: response.predicted_annual_harvest_m3,
        storageCapacityM3: building.storage_capacity_m3,
        dailyDemandM3: building.daily_nonpotable_demand_m3,
      });
      setLivePrediction({
        balance,
        modelName: response.model_name,
        artifactFile: response.artifact_file,
        featuresUsed: response.features_used,
        inputsM3: {
          roof_area_m2: building.roof_area_m2,
          annual_rainfall_mm: building.annual_rainfall_mm,
          runoff_coefficient: building.runoff_coefficient,
          collection_efficiency: building.collection_efficiency,
          storage_capacity_m3: building.storage_capacity_m3,
          daily_nonpotable_demand_m3: building.daily_nonpotable_demand_m3,
        },
      });
    } catch (err) {
      setLivePrediction(null);
      setLiveError(
        err instanceof PredictionApiError
          ? err.message
          : 'Unable to generate a live model prediction because the trained Python model service is not connected.'
      );
    } finally {
      setLiveLoading(false);
    }
  };

  const storageTurnoverCapM3 = building.storage_capacity_m3 * 12;
  const activeHarvestM3 = livePrediction
    ? livePrediction.balance.predictedHarvestM3
    : building.estimated_annual_harvest_m3;
  const activeUsableM3 = livePrediction
    ? livePrediction.balance.usableSupplyM3
    : building.usable_annual_supply_m3;
  const activeDemandM3 = livePrediction
    ? livePrediction.balance.annualDemandM3
    : building.estimated_annual_demand_m3;
  const activeGapM3 = livePrediction
    ? livePrediction.balance.waterDemandGapM3
    : building.water_demand_gap_m3;
  const activeCoveragePct = livePrediction
    ? livePrediction.balance.demandCoveragePct
    : building.demand_coverage_pct;
  const isStorageConstrained = activeHarvestM3 > storageTurnoverCapM3;

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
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
          <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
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

          <button
            type="button"
            onClick={() => exportBuildingPdfReport(building, livePrediction, recommendations, unit)}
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
            Open in Calculator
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
                {formatNumber(building.occupancy_persons)} people
              </div>
            </div>
            <div>
              <div className="text-[#64748B]">Daily Non-Drinking Water Need</div>
              <div className="mt-0.5 font-mono tabular-nums font-semibold text-[#0F172A]">
                {formatVolume(building.daily_nonpotable_demand_m3, unit, 2)}/day
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Dataset Rainwater Summary & ML Model Verification */}
      <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF] p-5 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              {livePrediction ? 'ML Model Prediction' : 'Building Dataset Rainwater Summary'}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-3">
              <span className="font-display text-2xl font-bold tabular-nums text-[#17365D]">
                {formatVolume(activeHarvestM3, unit, 1)} / year
              </span>
              <span className="text-xs text-[#475569]">
                {livePrediction
                  ? `Predicted by ${livePrediction.modelName} (${livePrediction.artifactFile})`
                  : 'Recorded building estimate · Click to verify with the Gradient Boosting model'}
              </span>
            </div>
          </div>

          {!checkingHealth && health?.model_loaded && (
            <button
              type="button"
              disabled={liveLoading}
              onClick={handleRunLiveModelCheck}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#17365D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E4474] disabled:opacity-60 cursor-pointer self-start shrink-0"
            >
              {liveLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Cpu className="h-3.5 w-3.5 text-[#6ED3CF]" />
              )}
              {livePrediction ? 'Re-run ML Prediction' : 'Verify with ML Model'}
            </button>
          )}
        </div>

        {liveError && (
          <div className="rounded-lg border border-[#C56B43]/40 bg-[#FFF7ED] p-3 text-xs text-[#7C2D12] flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-[#C56B43] shrink-0 mt-0.5" />
            <span>{liveError}</span>
          </div>
        )}
      </div>

      {/* Physical Parameters + Water-Balance Outputs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
            Building &amp; Rooftop Details
          </h3>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <StatCell label="Size of your rooftop" value={`${formatNumber(building.roof_area_m2, 1)} m²`} />
            <StatCell label="Average yearly rainfall" value={`${formatNumber(building.annual_rainfall_mm, 1)} mm`} />
            <StatCell label="Roof water runoff factor" value={building.runoff_coefficient.toFixed(2)} />
            <StatCell
              label="Water collection efficiency"
              value={`${(building.collection_efficiency * 100).toFixed(0)}%`}
            />
            <StatCell
              label="Available tank capacity"
              value={formatVolume(building.storage_capacity_m3, unit, 1)}
            />
            <StatCell
              label="Estimated yearly tank limit (12×)"
              value={formatVolume(storageTurnoverCapM3, unit, 1)}
            />
          </dl>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
            Yearly Water Savings &amp; Balance
          </h3>
          <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
            <StatCell
              label="Rainwater you could collect/yr"
              value={formatVolume(activeHarvestM3, unit, 1)}
              accent="teal"
            />
            <StatCell
              label="Water available for use"
              value={formatVolume(activeUsableM3, unit, 1)}
              accent="green"
            />
            <StatCell
              label="Yearly water requirement"
              value={formatVolume(activeDemandM3, unit, 1)}
            />
            <StatCell
              label="Additional water required"
              value={formatVolume(activeGapM3, unit, 1)}
              accent={activeGapM3 > 0 ? 'amber' : 'green'}
            />
            <StatCell
              label="Percentage of water needs met"
              value={`${activeCoveragePct.toFixed(1)}%`}
              accent="green"
            />
            <StatCell
              label="Tank capacity status"
              value={isStorageConstrained ? 'Tank limits capture' : 'Tank size sufficient'}
              accent={isStorageConstrained ? 'amber' : 'green'}
            />
          </dl>
        </div>
      </div>

      {/* Building-Specific Recommendations */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h3 className="font-display text-base font-semibold text-[#17365D]">
          Practical Recommendations for This Building
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Clear steps based on this building’s roof size, tank capacity, water demand, and roof condition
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
                ? 'text-[#1D4ED8]'
                : 'text-[#3A9D5D]';
            return (
              <div key={rec.id} className="py-4 first:pt-0 last:pb-0 flex gap-3">
                <Icon className={`h-4 w-4 mt-0.5 shrink-0 ${iconClr}`} />
                <div className="space-y-1.5 text-sm">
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
                  <p className="text-xs text-[#0F8B8D] font-medium">
                    <span className="font-semibold text-[#17365D]">Action you can take:</span> {rec.action}
                  </p>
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
      <dd className={`mt-1 font-mono text-sm sm:text-base font-semibold tabular-nums ${clr}`}>{value}</dd>
    </div>
  );
}
