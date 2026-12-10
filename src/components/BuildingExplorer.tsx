import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Plus, Search, Trash2, X } from 'lucide-react';
import { formatVolume } from '../services/waterBalance';
import { BuildingRecord, PortfolioFilterState, VolumeUnit } from '../types/rwh';
import { downloadRecordsAsCsv, formatNumber } from '../utils/dataLoader';

interface BuildingExplorerProps {
  allRecords: BuildingRecord[];
  filteredRecords: BuildingRecord[];
  customBuildingIds: Set<string>;
  filters: PortfolioFilterState;
  onFiltersChange: (next: PortfolioFilterState) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onInspectBuilding: (buildingId: string) => void;
  onOpenAddBuilding: () => void;
  onRemoveCustomBuilding: (buildingId: string) => void;
}

type SortKey =
  | 'building_id'
  | 'building_name'
  | 'campus_name'
  | 'building_type'
  | 'roof_area_m2'
  | 'annual_rainfall_mm'
  | 'storage_capacity_m3'
  | 'estimated_annual_harvest_m3'
  | 'usable_annual_supply_m3'
  | 'estimated_annual_demand_m3'
  | 'water_demand_gap_m3'
  | 'demand_coverage_pct';

export function BuildingExplorer({
  allRecords,
  filteredRecords,
  customBuildingIds,
  filters,
  onFiltersChange,
  searchQuery,
  onSearchChange,
  onInspectBuilding,
  onOpenAddBuilding,
  onRemoveCustomBuilding,
}: BuildingExplorerProps) {
  const [sortKey, setSortKey] = useState<SortKey>('estimated_annual_harvest_m3');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [pageSize, setPageSize] = useState<number>(25);
  const [page, setPage] = useState<number>(1);
  const [unit, setUnit] = useState<VolumeUnit>('m3');

  const options = useMemo(() => {
    const uniq = (arr: string[]) => Array.from(new Set(arr)).sort();
    return {
      campuses: uniq(allRecords.map((r) => r.campus_name)),
      types: uniq(allRecords.map((r) => r.building_type)),
      zones: uniq(allRecords.map((r) => r.campus_zone)),
      conditions: uniq(allRecords.map((r) => r.roof_condition)),
    };
  }, [allRecords]);

  const sortedRecords = useMemo(() => {
    const copy = [...filteredRecords];
    copy.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === 'number' && typeof vb === 'number') {
        return sortAsc ? va - vb : vb - va;
      }
      return sortAsc
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return copy;
  }, [filteredRecords, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRecords = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return sortedRecords.slice(start, start + pageSize);
  }, [sortedRecords, safePage, pageSize]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(
        key === 'building_name' ||
          key === 'building_id' ||
          key === 'campus_name' ||
          key === 'building_type'
      );
    }
    setPage(1);
  };

  const toggleFilter = (field: keyof PortfolioFilterState, value: string) => {
    const prev = filters[field];
    const next = prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value];
    onFiltersChange({ ...filters, [field]: next });
    setPage(1);
  };

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    filters.campuses.length > 0 ||
    filters.buildingTypes.length > 0 ||
    filters.campusZones.length > 0 ||
    filters.roofConditions.length > 0;

  const clearAll = () => {
    onSearchChange('');
    onFiltersChange({ campuses: [], buildingTypes: [], campusZones: [], roofConditions: [] });
    setPage(1);
  };

  return (
    <div className="space-y-5">
      {/* Search and inline filter controls */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                onSearchChange(e.target.value);
                setPage(1);
              }}
              placeholder="Search by building name, ID, campus, or type..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F8B8D] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by campus"
              value={filters.campuses[0] ?? ''}
              onChange={(e) => {
                onFiltersChange({ ...filters, campuses: e.target.value ? [e.target.value] : [] });
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
            >
              <option value="">All Campuses ({options.campuses.length})</option>
              {options.campuses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by building type"
              value={filters.buildingTypes[0] ?? ''}
              onChange={(e) => {
                onFiltersChange({
                  ...filters,
                  buildingTypes: e.target.value ? [e.target.value] : [],
                });
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
            >
              <option value="">All Building Types ({options.types.length})</option>
              {options.types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by campus zone"
              value={filters.campusZones[0] ?? ''}
              onChange={(e) => {
                onFiltersChange({
                  ...filters,
                  campusZones: e.target.value ? [e.target.value] : [],
                });
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
            >
              <option value="">All Campus Zones ({options.zones.length})</option>
              {options.zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by roof condition"
              value={filters.roofConditions[0] ?? ''}
              onChange={(e) => {
                onFiltersChange({
                  ...filters,
                  roofConditions: e.target.value ? [e.target.value] : [],
                });
                setPage(1);
              }}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0F8B8D] focus:outline-none"
            >
              <option value="">All Roof Conditions</option>
              {options.conditions.map((cond) => (
                <option key={cond} value={cond}>
                  {cond}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] px-2.5 py-2 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Multi-condition quick checkboxes + record summary */}
        <div className="flex flex-col gap-2 border-t border-[#E2E8F0] pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#475569]">
            <span className="font-medium text-[#17365D]">Roof condition:</span>
            {options.conditions.map((cond) => {
              const checked = filters.roofConditions.includes(cond);
              return (
                <label key={cond} className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleFilter('roofConditions', cond)}
                    className="rounded border-[#CBD5E1] text-[#0F8B8D] focus:ring-[#0F8B8D]"
                  />
                  <span>{cond}</span>
                </label>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-[#64748B] tabular-nums mr-1">
              {formatNumber(sortedRecords.length)} matching buildings
            </span>
            <div className="inline-flex rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-0.5">
              <button
                type="button"
                onClick={() => setUnit('litres')}
                className={`rounded-md px-2 py-1 text-xs font-medium cursor-pointer ${
                  unit === 'litres' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                }`}
              >
                Litres
              </button>
              <button
                type="button"
                onClick={() => setUnit('m3')}
                className={`rounded-md px-2 py-1 text-xs font-medium cursor-pointer ${
                  unit === 'm3' ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                }`}
              >
                m³
              </button>
            </div>
            <button
              type="button"
              onClick={onOpenAddBuilding}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#17365D] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E4474] cursor-pointer transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Building &amp; Predict
            </button>
            <button
              type="button"
              onClick={() =>
                downloadRecordsAsCsv(
                  sortedRecords,
                  hasActiveFilters ? 'filtered_building_dataset.csv' : 'building_dataset.csv'
                )
              }
              disabled={sortedRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1E40AF] disabled:opacity-40 cursor-pointer transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              Download Dataset
            </button>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <SortableTh label="ID" col="building_id" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Building Name" col="building_name" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Campus" col="campus_name" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Type" col="building_type" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <th className="px-3 py-3 font-semibold">Roof Care</th>
                <SortableTh label="Rooftop (m²)" col="roof_area_m2" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Rain (mm)" col="annual_rainfall_mm" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Tank Size" col="storage_capacity_m3" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Rainwater/Yr" col="estimated_annual_harvest_m3" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Usable Supply" col="usable_annual_supply_m3" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Shortfall" col="water_demand_gap_m3" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
                <SortableTh label="Needs Met" col="demand_coverage_pct" align="right" sortKey={sortKey} sortAsc={sortAsc} onSort={handleSort} />
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {pagedRecords.map((b) => {
                const isCustom = customBuildingIds.has(b.building_id);
                const condColor =
                  b.roof_condition === 'Good'
                    ? 'text-[#3A9D5D]'
                    : b.roof_condition === 'Needs Maintenance'
                    ? 'text-[#C56B43]'
                    : 'text-[#0F8B8D]';
                return (
                  <tr
                    key={b.building_id}
                    onClick={() => onInspectBuilding(b.building_id)}
                    className={`hover:bg-[#F1F5F9]/80 transition-colors cursor-pointer ${
                      isCustom ? 'bg-[#EFF6FF]/60' : ''
                    }`}
                  >
                    <td className="px-3 py-2.5 font-mono text-[#64748B] whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span>{b.building_id}</span>
                        {isCustom && (
                          <button
                            type="button"
                            title="Remove custom building"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveCustomBuilding(b.building_id);
                            }}
                            className="text-[#94A3B8] hover:text-[#C56B43] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#17365D] whitespace-nowrap">
                      {b.building_name}
                      {isCustom && (
                        <span className="ml-2 text-[10px] font-semibold uppercase tracking-wide text-[#1D4ED8]">
                          · Added
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[#475569] whitespace-nowrap">{b.campus_name}</td>
                    <td className="px-3 py-2.5 text-[#475569] whitespace-nowrap">{b.building_type}</td>
                    <td className={`px-3 py-2.5 font-medium whitespace-nowrap ${condColor}`}>
                      {b.roof_condition}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(b.roof_area_m2, 1)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatNumber(b.annual_rainfall_mm, 0)}</td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatVolume(b.storage_capacity_m3, unit, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0F8B8D]">
                      {formatVolume(b.estimated_annual_harvest_m3, unit, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatVolume(b.usable_annual_supply_m3, unit, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#475569]">
                      {formatVolume(b.water_demand_gap_m3, unit, 1)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#3A9D5D]">
                      {b.demand_coverage_pct.toFixed(1)}%
                    </td>
                  </tr>
                );
              })}
              {pagedRecords.length === 0 && (
                <tr>
                  <td colSpan={12} className="px-4 py-10 text-center text-sm text-[#64748B]">
                    No building records match your search or filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-xs text-[#475569] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="rounded border border-[#CBD5E1] bg-white px-2 py-1 text-xs"
            >
              {[10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span className="ml-2 tabular-nums">
              Page {safePage} of {totalPages}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
            >
              First
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
              className="rounded border border-[#CBD5E1] bg-white px-2.5 py-1 hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer"
            >
              Last
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SortableTh({
  label,
  col,
  sortKey,
  sortAsc,
  onSort,
  align = 'left',
}: {
  label: string;
  col: SortKey;
  sortKey: SortKey;
  sortAsc: boolean;
  onSort: (key: SortKey) => void;
  align?: 'left' | 'right';
}) {
  const active = sortKey === col;
  return (
    <th
      onClick={() => onSort(col)}
      className={`px-3 py-3 font-semibold cursor-pointer select-none whitespace-nowrap hover:text-[#17365D] ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {active &&
          (sortAsc ? (
            <ArrowUp className="h-3 w-3 text-[#0F8B8D]" />
          ) : (
            <ArrowDown className="h-3 w-3 text-[#0F8B8D]" />
          ))}
      </span>
    </th>
  );
}
