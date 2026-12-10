import React, { useMemo, useState } from 'react';
import { Building2, CloudRain, Droplets, Gauge, Layers, TrendingUp } from 'lucide-react';
import { formatVolume } from '../services/waterBalance';
import { BuildingRecord, CampusAggregate, PortfolioSummary, TypeAggregate, VolumeUnit } from '../types/rwh';
import { formatNumber } from '../utils/dataLoader';
import { GroupedBarChart, VerticalBarChart } from './Charts';

interface OverviewDashboardProps {
  records: BuildingRecord[];
  allRecordsCount: number;
  summary: PortfolioSummary;
  campusAggregates: CampusAggregate[];
  typeAggregates: TypeAggregate[];
  onInspectBuilding: (buildingId: string) => void;
  onNavigate: (section: 'explorer' | 'analysis' | 'prediction') => void;
  onOpenAddBuilding: () => void;
}

export function OverviewDashboard({
  records,
  allRecordsCount,
  summary,
  campusAggregates,
  typeAggregates,
  onInspectBuilding,
  onNavigate,
  onOpenAddBuilding,
}: OverviewDashboardProps) {
  const [unit, setUnit] = useState<VolumeUnit>('m3');

  const insights = useMemo(() => {
    const storageConstrained = records.filter(
      (r) => r.usable_annual_supply_m3 < r.estimated_annual_harvest_m3
    );
    const needsMaint = records.filter((r) => r.roof_condition === 'Needs Maintenance');
    const uncapturedM3 = summary.totalAnnualHarvestM3 - summary.totalUsableSupplyM3;
    const topType = typeAggregates[0];
    const topCampus = campusAggregates[0];
    return {
      storageConstrainedCount: storageConstrained.length,
      storageConstrainedPct:
        records.length > 0 ? (storageConstrained.length / records.length) * 100 : 0,
      needsMaintCount: needsMaint.length,
      uncapturedM3,
      topType,
      topCampus,
    };
  }, [records, summary, typeAggregates, campusAggregates]);

  const top10Buildings = useMemo(
    () =>
      [...records]
        .sort((a, b) => b.estimated_annual_harvest_m3 - a.estimated_annual_harvest_m3)
        .slice(0, 10),
    [records]
  );

  const isFiltered = records.length !== allRecordsCount;

  return (
    <div className="space-y-6">
      {/* Scope context banner */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#CBD5E1] bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs sm:text-sm text-[#334155]">
          <span className="font-semibold text-[#17365D]">Campus Building Overview</span>
          <span className="mx-2 text-[#94A3B8]">·</span>
          <span className="tabular-nums">
            Showing {formatNumber(summary.totalBuildings)} of {formatNumber(allRecordsCount)} buildings
          </span>
          <span className="mx-2 text-[#94A3B8]">·</span>
          <span>
            {summary.campusesCount} campuses · {summary.buildingTypesCount} building types
          </span>
          {isFiltered && (
            <span className="ml-2 font-medium text-[#0F8B8D]">(Filtered view)</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
            <button
              type="button"
              onClick={() => setUnit('litres')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                unit === 'litres' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
              }`}
            >
              Litres
            </button>
            <button
              type="button"
              onClick={() => setUnit('m3')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                unit === 'm3' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
              }`}
            >
              m³
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenAddBuilding}
            className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            + Add Building
          </button>
          <button
            type="button"
            onClick={() => onNavigate('prediction')}
            className="rounded-lg bg-[#17365D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E4474] transition-colors cursor-pointer"
          >
            Calculate My Building
          </button>
          <button
            type="button"
            onClick={() => onNavigate('explorer')}
            className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#17365D] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          >
            Browse All Buildings
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Total Buildings"
          value={formatNumber(summary.totalBuildings)}
          subtext={`${summary.campusesCount} campuses · ${summary.buildingTypesCount} types`}
          icon={<Building2 className="h-4 w-4 text-[#17365D]" />}
        />
        <KpiCard
          label="Rainwater Collectable / Year"
          value={formatVolume(summary.totalAnnualHarvestM3, unit, 0)}
          subtext={`Available for use: ${formatVolume(summary.totalUsableSupplyM3, unit, 0)}/yr`}
          icon={<Droplets className="h-4 w-4 text-[#0F8B8D]" />}
          accent="teal"
        />
        <KpiCard
          label="Average Yearly Rainfall"
          value={`${formatNumber(summary.avgAnnualRainfallMm, 1)} mm`}
          subtext={`Typical building: ${formatNumber(summary.rainfallQuartiles.q50, 0)} mm/yr`}
          icon={<CloudRain className="h-4 w-4 text-[#0F8B8D]" />}
        />
        <KpiCard
          label="Average Rooftop Size"
          value={`${formatNumber(summary.avgRoofAreaM2, 1)} m²`}
          subtext={`Total rooftop area: ${formatNumber(summary.totalRoofAreaM2, 0)} m²`}
          icon={<Layers className="h-4 w-4 text-[#17365D]" />}
        />
        <KpiCard
          label="Total Yearly Water Need"
          value={formatVolume(summary.totalAnnualDemandM3, unit, 0)}
          subtext="Non-drinking water (daily × 365)"
          icon={<Gauge className="h-4 w-4 text-[#17365D]" />}
        />
        <KpiCard
          label="Percentage of Water Needs Met"
          value={`${summary.aggregateDemandCoveragePct.toFixed(1)}%`}
          subtext={`Average building: ${summary.meanBuildingCoveragePct.toFixed(1)}%`}
          icon={<TrendingUp className="h-4 w-4 text-[#3A9D5D]" />}
          accent="green"
        />
        <KpiCard
          label="Total Water Available for Use"
          value={formatVolume(summary.totalUsableSupplyM3, unit, 0)}
          subtext="Based on tank size (12× yearly cycles)"
          icon={<Droplets className="h-4 w-4 text-[#3A9D5D]" />}
        />
        <KpiCard
          label="Additional Water Required"
          value={formatVolume(summary.totalWaterDemandGapM3, unit, 0)}
          subtext="Remaining non-drinking water shortfall"
          icon={<Gauge className="h-4 w-4 text-[#C56B43]" />}
        />
      </div>

      {/* Key Insights derived directly from current dataset records */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
          Key Findings Across Your Buildings
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3 text-sm text-[#334155]">
          <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
            <div className="text-xs font-semibold text-[#0F8B8D]">Tank Size Bottleneck</div>
            <p className="mt-1 leading-relaxed">
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(insights.storageConstrainedCount)} of {formatNumber(records.length)}
              </span>{' '}
              buildings ({insights.storageConstrainedPct.toFixed(1)}%) collect more rainwater than their current
              tanks can store across 12 annual cycles, leaving{' '}
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatVolume(insights.uncapturedM3, unit, 0)}/yr
              </span>{' '}
              unused.
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
            <div className="text-xs font-semibold text-[#17365D]">Highest Rainwater Potential</div>
            <p className="mt-1 leading-relaxed">
              {insights.topType ? (
                <>
                  <span className="font-semibold text-[#0F172A]">{insights.topType.building_type}</span>{' '}
                  buildings lead overall collection ({formatVolume(insights.topType.totalHarvestM3, unit, 0)}/yr), while{' '}
                  <span className="font-semibold text-[#0F172A]">
                    {insights.topCampus?.campus_name ?? '—'}
                  </span>{' '}
                  collects the most across campuses.
                </>
              ) : (
                'No matching records in current filter.'
              )}
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
            <div className="text-xs font-semibold text-[#C56B43]">Roof Care Priorities</div>
            <p className="mt-1 leading-relaxed">
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatNumber(insights.needsMaintCount)}
              </span>{' '}
              buildings are marked <span className="font-medium">Needs Maintenance</span> and should have
              gutters cleaned and waterproofing repaired before collecting rainwater.
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3">
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Yearly Rainwater Collection by Building Type
            </h3>
            <p className="text-xs text-[#64748B]">
              Total rainwater you could collect per year (m³/year) across {typeAggregates.length} building types
            </p>
          </div>
          <VerticalBarChart
            color="#0F8B8D"
            unit="m³/yr"
            data={typeAggregates.map((t) => ({
              label: t.building_type,
              value: t.totalHarvestM3,
              sublabel: `${t.buildingCount} buildings · Avg rooftop ${formatNumber(t.avgRoofAreaM2, 0)} m²`,
            }))}
          />
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3">
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Water Available for Use vs. Additional Water Required
            </h3>
            <p className="text-xs text-[#64748B]">
              Campus comparison of usable rainwater supply against remaining non-drinking water shortfall
            </p>
          </div>
          <GroupedBarChart
            labelA="Water Available for Use"
            labelB="Additional Water Required"
            colorA="#3A9D5D"
            colorB="#17365D"
            data={campusAggregates.map((c) => ({
              label: c.campus_name,
              seriesA: c.totalUsableSupplyM3,
              seriesB: c.totalGapM3,
              extra: `Water needs met: ${c.aggregateCoveragePct.toFixed(1)}% · ${c.buildingCount} buildings`,
            }))}
          />
        </div>
      </div>

      {/* Top 10 Buildings Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-[#E2E8F0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Top 10 Buildings by Yearly Rainwater Collection
            </h3>
            <p className="text-xs text-[#64748B]">Click any building row to view full details and practical advice</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('analysis')}
            className="self-start rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs font-medium text-[#17365D] hover:bg-[#F8FAFC] cursor-pointer"
          >
            Compare All Campuses
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Building</th>
                <th className="px-4 py-3 font-semibold">Campus</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold text-right">Rooftop (m²)</th>
                <th className="px-4 py-3 font-semibold text-right">Yearly Rain (mm)</th>
                <th className="px-4 py-3 font-semibold text-right">Rainwater/Yr</th>
                <th className="px-4 py-3 font-semibold text-right">Usable Supply</th>
                <th className="px-4 py-3 font-semibold text-right">Needs Met</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {top10Buildings.map((b) => (
                <tr
                  key={b.building_id}
                  onClick={() => onInspectBuilding(b.building_id)}
                  className="hover:bg-[#F1F5F9]/70 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-3 font-mono text-xs text-[#475569]">{b.building_id}</td>
                  <td className="px-4 py-3 font-medium text-[#17365D]">{b.building_name}</td>
                  <td className="px-4 py-3 text-[#475569]">{b.campus_name}</td>
                  <td className="px-4 py-3 text-[#475569]">{b.building_type}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(b.roof_area_m2, 1)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(b.annual_rainfall_mm, 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F8B8D]">
                    {formatVolume(b.estimated_annual_harvest_m3, unit, 1)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {formatVolume(b.usable_annual_supply_m3, unit, 1)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#3A9D5D] font-medium">
                    {b.demand_coverage_pct.toFixed(1)}%
                  </td>
                </tr>
              ))}
              {top10Buildings.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-[#64748B]">
                    No buildings match the active filters.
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

function KpiCard({
  label,
  value,
  subtext,
  icon,
  accent,
}: {
  label: string;
  value: string;
  subtext: string;
  icon: React.ReactNode;
  accent?: 'teal' | 'green';
}) {
  const valueColor =
    accent === 'teal'
      ? 'text-[#0F8B8D]'
      : accent === 'green'
      ? 'text-[#3A9D5D]'
      : 'text-[#17365D]';

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#64748B]">{label}</span>
        <span className="rounded-lg bg-[#F8FAFC] p-1.5 border border-[#E2E8F0]">{icon}</span>
      </div>
      <div className={`mt-2 font-display text-xl sm:text-2xl font-bold tabular-nums tracking-tight ${valueColor}`}>
        {value}
      </div>
      <div className="mt-1 text-xs text-[#64748B] truncate">{subtext}</div>
    </div>
  );
}
