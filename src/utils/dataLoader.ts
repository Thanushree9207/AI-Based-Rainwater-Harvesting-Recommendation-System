import {
  BuildingRecord,
  CampusAggregate,
  DatasetQualityReport,
  PortfolioFilterState,
  PortfolioSummary,
  TypeAggregate,
} from '../types/rwh';

export const DATASET_URL = '/assets/aistudio/building_dataset_05c6c093.csv';

const NUMERIC_COLUMNS = new Set<keyof BuildingRecord>([
  'roof_area_m2',
  'annual_rainfall_mm',
  'runoff_coefficient',
  'collection_efficiency',
  'storage_capacity_m3',
  'occupancy_persons',
  'daily_nonpotable_demand_m3',
  'estimated_annual_harvest_m3',
  'estimated_annual_demand_m3',
  'usable_annual_supply_m3',
  'water_demand_gap_m3',
  'demand_coverage_pct',
]);

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseBuildingCsv(csvText: string): {
  records: BuildingRecord[];
  quality: DatasetQualityReport;
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    throw new Error('Dataset CSV is empty or missing data rows.');
  }

  const headers = parseCsvLine(lines[0]);
  const missingValuesByColumn: Record<string, number> = {};
  for (const h of headers) {
    missingValuesByColumn[h] = 0;
  }

  const records: BuildingRecord[] = [];

  for (let rowIdx = 1; rowIdx < lines.length; rowIdx += 1) {
    const cells = parseCsvLine(lines[rowIdx]);
    const raw: Record<string, string | number> = {};

    for (let colIdx = 0; colIdx < headers.length; colIdx += 1) {
      const header = headers[colIdx];
      const cell = cells[colIdx] ?? '';
      if (cell === '' || cell.toLowerCase() === 'nan' || cell.toLowerCase() === 'null') {
        missingValuesByColumn[header] = (missingValuesByColumn[header] ?? 0) + 1;
        raw[header] = NUMERIC_COLUMNS.has(header as keyof BuildingRecord) ? Number.NaN : '';
      } else if (NUMERIC_COLUMNS.has(header as keyof BuildingRecord)) {
        const parsed = Number(cell);
        if (!Number.isFinite(parsed)) {
          missingValuesByColumn[header] = (missingValuesByColumn[header] ?? 0) + 1;
        }
        raw[header] = parsed;
      } else {
        raw[header] = cell;
      }
    }

    records.push(raw as unknown as BuildingRecord);
  }

  const totalMissingCells = Object.values(missingValuesByColumn).reduce((acc, v) => acc + v, 0);

  return {
    records,
    quality: {
      totalRows: records.length,
      totalColumns: headers.length,
      missingValuesByColumn,
      totalMissingCells,
    },
  };
}

export async function loadBuildingDataset(): Promise<{
  records: BuildingRecord[];
  quality: DatasetQualityReport;
  rawCsv: string;
}> {
  const res = await fetch(DATASET_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch dataset (${res.status} ${res.statusText})`);
  }
  const rawCsv = await res.text();
  const { records, quality } = parseBuildingCsv(rawCsv);
  return { records, quality, rawCsv };
}

export function quantile(values: number[], q: number): number {
  const finite = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (finite.length === 0) return 0;
  if (finite.length === 1) return finite[0];
  const pos = (finite.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (finite[base + 1] !== undefined) {
    return finite[base] + rest * (finite[base + 1] - finite[base]);
  }
  return finite[base];
}

export function filterBuildings(
  records: BuildingRecord[],
  filters: PortfolioFilterState,
  searchQuery = ''
): BuildingRecord[] {
  const q = searchQuery.trim().toLowerCase();
  return records.filter((r) => {
    if (filters.campuses.length > 0 && !filters.campuses.includes(r.campus_name)) return false;
    if (filters.buildingTypes.length > 0 && !filters.buildingTypes.includes(r.building_type)) return false;
    if (filters.campusZones.length > 0 && !filters.campusZones.includes(r.campus_zone)) return false;
    if (filters.roofConditions.length > 0 && !filters.roofConditions.includes(r.roof_condition)) return false;
    if (q.length > 0) {
      const matchName = r.building_name.toLowerCase().includes(q);
      const matchId = r.building_id.toLowerCase().includes(q);
      const matchCampus = r.campus_name.toLowerCase().includes(q);
      const matchType = r.building_type.toLowerCase().includes(q);
      if (!matchName && !matchId && !matchCampus && !matchType) return false;
    }
    return true;
  });
}

function sumFinite(arr: number[]): number {
  let s = 0;
  for (const v of arr) {
    if (Number.isFinite(v)) s += v;
  }
  return s;
}

function meanFinite(arr: number[]): number {
  let s = 0;
  let c = 0;
  for (const v of arr) {
    if (Number.isFinite(v)) {
      s += v;
      c += 1;
    }
  }
  return c > 0 ? s / c : 0;
}

export function computePortfolioSummary(records: BuildingRecord[]): PortfolioSummary {
  const roofs = records.map((r) => r.roof_area_m2);
  const rains = records.map((r) => r.annual_rainfall_mm);
  const storages = records.map((r) => r.storage_capacity_m3);
  const harvests = records.map((r) => r.estimated_annual_harvest_m3);
  const demands = records.map((r) => r.estimated_annual_demand_m3);
  const usables = records.map((r) => r.usable_annual_supply_m3);
  const gaps = records.map((r) => r.water_demand_gap_m3);
  const coverages = records.map((r) => r.demand_coverage_pct);

  const totalRoofAreaM2 = sumFinite(roofs);
  const totalAnnualHarvestM3 = sumFinite(harvests);
  const totalAnnualDemandM3 = sumFinite(demands);
  const totalUsableSupplyM3 = sumFinite(usables);
  const totalWaterDemandGapM3 = sumFinite(gaps);

  const aggregateDemandCoveragePct =
    totalAnnualDemandM3 > 0 ? (totalUsableSupplyM3 / totalAnnualDemandM3) * 100 : 0;

  return {
    totalBuildings: records.length,
    campusesCount: new Set(records.map((r) => r.campus_name)).size,
    buildingTypesCount: new Set(records.map((r) => r.building_type)).size,
    totalRoofAreaM2,
    avgRoofAreaM2: meanFinite(roofs),
    avgAnnualRainfallMm: meanFinite(rains),
    totalAnnualHarvestM3,
    totalAnnualDemandM3,
    totalUsableSupplyM3,
    totalWaterDemandGapM3,
    aggregateDemandCoveragePct,
    meanBuildingCoveragePct: meanFinite(coverages),
    medianBuildingCoveragePct: quantile(coverages, 0.5),
    roofAreaQuartiles: {
      q25: quantile(roofs, 0.25),
      q50: quantile(roofs, 0.5),
      q75: quantile(roofs, 0.75),
    },
    rainfallQuartiles: {
      q25: quantile(rains, 0.25),
      q50: quantile(rains, 0.5),
      q75: quantile(rains, 0.75),
    },
    storageQuartiles: {
      q25: quantile(storages, 0.25),
      q50: quantile(storages, 0.5),
      q75: quantile(storages, 0.75),
    },
    harvestQuartiles: {
      q25: quantile(harvests, 0.25),
      q50: quantile(harvests, 0.5),
      q75: quantile(harvests, 0.75),
    },
  };
}

export function computeCampusAggregates(records: BuildingRecord[]): CampusAggregate[] {
  const byCampus = new Map<string, BuildingRecord[]>();
  for (const r of records) {
    const list = byCampus.get(r.campus_name) ?? [];
    list.push(r);
    byCampus.set(r.campus_name, list);
  }

  const out: CampusAggregate[] = [];
  for (const [campus_name, rows] of byCampus.entries()) {
    const totalRoofAreaM2 = sumFinite(rows.map((r) => r.roof_area_m2));
    const avgRainfallMm = meanFinite(rows.map((r) => r.annual_rainfall_mm));
    const totalHarvestM3 = sumFinite(rows.map((r) => r.estimated_annual_harvest_m3));
    const totalDemandM3 = sumFinite(rows.map((r) => r.estimated_annual_demand_m3));
    const totalUsableSupplyM3 = sumFinite(rows.map((r) => r.usable_annual_supply_m3));
    const totalGapM3 = sumFinite(rows.map((r) => r.water_demand_gap_m3));
    const aggregateCoveragePct = totalDemandM3 > 0 ? (totalUsableSupplyM3 / totalDemandM3) * 100 : 0;
    const meanCoveragePct = meanFinite(rows.map((r) => r.demand_coverage_pct));

    out.push({
      campus_name,
      buildingCount: rows.length,
      totalRoofAreaM2,
      avgRainfallMm,
      totalHarvestM3,
      totalDemandM3,
      totalUsableSupplyM3,
      totalGapM3,
      aggregateCoveragePct,
      meanCoveragePct,
    });
  }

  return out.sort((a, b) => b.totalHarvestM3 - a.totalHarvestM3);
}

export function computeTypeAggregates(records: BuildingRecord[]): TypeAggregate[] {
  const byType = new Map<string, BuildingRecord[]>();
  for (const r of records) {
    const list = byType.get(r.building_type) ?? [];
    list.push(r);
    byType.set(r.building_type, list);
  }

  const out: TypeAggregate[] = [];
  for (const [building_type, rows] of byType.entries()) {
    const avgRoofAreaM2 = meanFinite(rows.map((r) => r.roof_area_m2));
    const totalHarvestM3 = sumFinite(rows.map((r) => r.estimated_annual_harvest_m3));
    const avgHarvestM3 = meanFinite(rows.map((r) => r.estimated_annual_harvest_m3));
    const totalDemandM3 = sumFinite(rows.map((r) => r.estimated_annual_demand_m3));
    const totalUsableSupplyM3 = sumFinite(rows.map((r) => r.usable_annual_supply_m3));
    const aggregateCoveragePct = totalDemandM3 > 0 ? (totalUsableSupplyM3 / totalDemandM3) * 100 : 0;

    out.push({
      building_type,
      buildingCount: rows.length,
      avgRoofAreaM2,
      totalHarvestM3,
      avgHarvestM3,
      totalDemandM3,
      totalUsableSupplyM3,
      aggregateCoveragePct,
    });
  }

  return out.sort((a, b) => b.totalHarvestM3 - a.totalHarvestM3);
}

export function downloadRecordsAsCsv(records: BuildingRecord[], filename: string): void {
  if (records.length === 0) return;
  const headers = Object.keys(records[0]) as Array<keyof BuildingRecord>;
  const escapeCell = (val: unknown) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csvRows = [
    headers.join(','),
    ...records.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatNumber(val: number, decimals = 0): string {
  if (!Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}
