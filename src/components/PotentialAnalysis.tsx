import React, { useMemo, useState } from 'react';
import { BuildingRecord, CampusAggregate } from '../types/rwh';
import { formatNumber, quantile } from '../utils/dataLoader';
import {
  BoxSummary,
  CampusBoxPlotChart,
  HorizontalBarList,
  ScatterPlotChart,
  VerticalBarChart,
} from './Charts';

interface PotentialAnalysisProps {
  records: BuildingRecord[];
  campusAggregates: CampusAggregate[];
  onInspectBuilding: (buildingId: string) => void;
}

export function PotentialAnalysis({
  records,
  campusAggregates,
  onInspectBuilding,
}: PotentialAnalysisProps) {
  const [topN, setTopN] = useState<number>(10);

  const { topBuildings, lowBuildings } = useMemo(() => {
    const sortedDesc = [...records].sort(
      (a, b) => b.estimated_annual_harvest_m3 - a.estimated_annual_harvest_m3
    );
    const sortedAsc = [...records].sort(
      (a, b) => a.estimated_annual_harvest_m3 - b.estimated_annual_harvest_m3
    );
    return {
      topBuildings: sortedDesc.slice(0, topN),
      lowBuildings: sortedAsc.slice(0, topN),
    };
  }, [records, topN]);

  const campusRainfallBoxes: BoxSummary[] = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const r of records) {
      if (!Number.isFinite(r.annual_rainfall_mm)) continue;
      const arr = map.get(r.campus_name) ?? [];
      arr.push(r.annual_rainfall_mm);
      map.set(r.campus_name, arr);
    }
    return Array.from(map.entries())
      .map(([label, vals]) => {
        const sorted = [...vals].sort((a, b) => a - b);
        return {
          label,
          min: sorted[0] ?? 0,
          q25: quantile(sorted, 0.25),
          median: quantile(sorted, 0.5),
          q75: quantile(sorted, 0.75),
          max: sorted[sorted.length - 1] ?? 0,
          count: sorted.length,
        };
      })
      .sort((a, b) => b.median - a.median);
  }, [records]);

  const scatterPoints = useMemo(
    () =>
      records.map((r) => ({
        id: r.building_id,
        name: r.building_name,
        campus: r.campus_name,
        type: r.building_type,
        x: r.roof_area_m2,
        y: r.estimated_annual_harvest_m3,
        coverage: r.demand_coverage_pct,
        roofCondition: r.roof_condition,
      })),
    [records]
  );

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#64748B]">
        No buildings match the active filters.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* High vs Low Potential Buildings */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-base font-semibold text-[#17365D]">
            Highest vs. Lowest Rainwater Collection Comparison
          </h2>
          <p className="text-xs text-[#64748B]">
            Spot buildings with the largest rainwater savings and lowest output across {formatNumber(records.length)} buildings
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <label htmlFor="top-n-slider" className="font-medium text-[#475569] whitespace-nowrap">
            Show top/bottom: <span className="font-mono font-semibold text-[#17365D]">{topN}</span>
          </label>
          <input
            id="top-n-slider"
            type="range"
            min={5}
            max={25}
            step={5}
            value={topN}
            onChange={(e) => setTopN(Number(e.target.value))}
            className="w-32 accent-[#0F8B8D] cursor-pointer"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3">
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#0F8B8D]">
              Top {topN} Highest-Yield Buildings
            </h3>
            <p className="text-xs text-[#64748B]">Click any building to view full details and savings</p>
          </div>
          <HorizontalBarList
            color="#0F8B8D"
            unit="m³/yr"
            items={topBuildings.map((b) => ({
              id: b.building_id,
              label: `${b.building_name} (${b.building_id})`,
              sublabel: `${b.campus_name} · Rooftop ${formatNumber(b.roof_area_m2, 0)} m² · Rain ${formatNumber(b.annual_rainfall_mm, 0)} mm`,
              value: b.estimated_annual_harvest_m3,
            }))}
            onSelect={onInspectBuilding}
          />
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3">
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#C56B43]">
              Bottom {topN} Lowest-Yield Buildings
            </h3>
            <p className="text-xs text-[#64748B]">Smallest yearly rainwater potential (compact rooftops or lower rainfall)</p>
          </div>
          <HorizontalBarList
            color="#C56B43"
            unit="m³/yr"
            items={lowBuildings.map((b) => ({
              id: b.building_id,
              label: `${b.building_name} (${b.building_id})`,
              sublabel: `${b.campus_name} · Rooftop ${formatNumber(b.roof_area_m2, 0)} m² · Rain ${formatNumber(b.annual_rainfall_mm, 0)} mm`,
              value: b.estimated_annual_harvest_m3,
            }))}
            onSelect={onInspectBuilding}
          />
        </div>
      </div>

      {/* Campus-wise Comparisons */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Rainwater Collectable per Year by Campus
          </h3>
          <p className="mb-3 text-xs text-[#64748B]">Total estimated rooftop rainwater collection (m³/year) per campus</p>
          <VerticalBarChart
            color="#17365D"
            unit="m³/yr"
            data={campusAggregates.map((c) => ({
              label: c.campus_name,
              value: c.totalHarvestM3,
              sublabel: `${c.buildingCount} buildings · Total rooftop ${formatNumber(c.totalRoofAreaM2, 0)} m²`,
            }))}
          />
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Average Percentage of Water Needs Met by Campus
          </h3>
          <p className="mb-3 text-xs text-[#64748B]">
            Average share of non-drinking water needs covered (%) by campus
          </p>
          <VerticalBarChart
            color="#3A9D5D"
            unit="%"
            decimals={1}
            data={[...campusAggregates]
              .sort((a, b) => b.meanCoveragePct - a.meanCoveragePct)
              .map((c) => ({
                label: c.campus_name,
                value: c.meanCoveragePct,
                sublabel: `Overall campus coverage: ${c.aggregateCoveragePct.toFixed(1)}%`,
              }))}
          />
        </div>
      </div>

      {/* Rainfall Distribution & Roof Area vs Harvest Scatter */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Yearly Rainfall Range by Campus (mm)
          </h3>
          <p className="mb-3 text-xs text-[#64748B]">
            Minimum, typical, and peak yearly rainfall across campuses
          </p>
          <CampusBoxPlotChart data={campusRainfallBoxes} />
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Rooftop Size vs. Yearly Rainwater Collection
          </h3>
          <p className="mb-2 text-xs text-[#64748B]">
            All {formatNumber(records.length)} buildings plotted by rooftop size and yearly rainwater potential
          </p>
          <ScatterPlotChart points={scatterPoints} onSelectBuilding={onInspectBuilding} />
        </div>
      </div>

      {/* Campus Comparison Summary Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="border-b border-[#E2E8F0] px-5 py-4">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Campus-by-Campus Water Comparison
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-4 py-3 font-semibold">Campus</th>
                <th className="px-4 py-3 font-semibold text-right">Buildings</th>
                <th className="px-4 py-3 font-semibold text-right">Total Rooftop (m²)</th>
                <th className="px-4 py-3 font-semibold text-right">Avg Yearly Rain (mm)</th>
                <th className="px-4 py-3 font-semibold text-right">Rainwater/Yr (m³)</th>
                <th className="px-4 py-3 font-semibold text-right">Usable Supply (m³)</th>
                <th className="px-4 py-3 font-semibold text-right">Total Needs Met</th>
                <th className="px-4 py-3 font-semibold text-right">Avg Bldg Needs Met</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {campusAggregates.map((c) => (
                <tr key={c.campus_name} className="hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 font-medium text-[#17365D]">{c.campus_name}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(c.buildingCount)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(c.totalRoofAreaM2, 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(c.avgRainfallMm, 1)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#0F8B8D]">
                    {formatNumber(c.totalHarvestM3, 0)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatNumber(c.totalUsableSupplyM3, 0)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{c.aggregateCoveragePct.toFixed(1)}%</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#3A9D5D] font-medium">
                    {c.meanCoveragePct.toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
