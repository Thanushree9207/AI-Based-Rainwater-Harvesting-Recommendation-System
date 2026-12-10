import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Building2,
  Compass,
  Cpu,
  Droplets,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import { AboutAndData } from './components/AboutAndData';
import { AddBuildingModal } from './components/AddBuildingModal';
import { BuildingDetails } from './components/BuildingDetails';
import { BuildingExplorer } from './components/BuildingExplorer';
import { MLPrediction } from './components/MLPrediction';
import { OverviewDashboard } from './components/OverviewDashboard';
import { PotentialAnalysis } from './components/PotentialAnalysis';
import { RecommendationSystem } from './components/RecommendationSystem';
import { trainInBrowserRandomForest, TrainedRandomForest } from './ml/randomForest';
import {
  BuildingRecord,
  DatasetQualityReport,
  NavSection,
  PortfolioFilterState,
  PredictionInputs,
} from './types/rwh';
import {
  computeCampusAggregates,
  computePortfolioSummary,
  computeTypeAggregates,
  filterBuildings,
  formatNumber,
  loadBuildingDataset,
} from './utils/dataLoader';

const CUSTOM_BUILDINGS_STORAGE_KEY = 'rwh_custom_buildings_v1';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'overview',
    label: 'Overview Dashboard',
    subtitle: 'Portfolio KPIs, water-balance summary, and key engineering insights',
    icon: LayoutDashboard,
  },
  {
    id: 'explorer',
    label: 'Building Explorer',
    subtitle: 'Search, filter, sort, add, and export campus building records',
    icon: Compass,
  },
  {
    id: 'details',
    label: 'Building Details',
    subtitle: 'Single-building hydraulic specifications, calculations, and advice',
    icon: Building2,
  },
  {
    id: 'analysis',
    label: 'Potential Analysis',
    subtitle: 'High/low harvesting rankings, campus benchmarks, and rainfall spread',
    icon: BarChart3,
  },
  {
    id: 'prediction',
    label: 'ML Prediction',
    subtitle: 'Random Forest annual rainwater harvesting potential predictor',
    icon: Cpu,
  },
  {
    id: 'recommendations',
    label: 'Recommendation System',
    subtitle: 'Rule-based engineering interventions and portfolio screening queues',
    icon: Lightbulb,
  },
  {
    id: 'about',
    label: 'About and Data',
    subtitle: 'Methodology, dataset specifications, model metrics, and local setup',
    icon: BookOpen,
  },
];

function loadSavedCustomBuildings(): BuildingRecord[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_BUILDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BuildingRecord[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [baseRecords, setBaseRecords] = useState<BuildingRecord[]>([]);
  const [customBuildings, setCustomBuildings] = useState<BuildingRecord[]>(() =>
    typeof window !== 'undefined' ? loadSavedCustomBuildings() : []
  );
  const [quality, setQuality] = useState<DatasetQualityReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [section, setSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);

  const [filters, setFilters] = useState<PortfolioFilterState>({
    campuses: [],
    buildingTypes: [],
    campusZones: [],
    roofConditions: [],
  });
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [predictorSeedInputs, setPredictorSeedInputs] = useState<PredictionInputs | null>(null);

  const [forest, setForest] = useState<TrainedRandomForest | null>(null);
  const forestRef = useRef<TrainedRandomForest | null>(null);

  useEffect(() => {
    let active = true;
    loadBuildingDataset()
      .then(({ records: loaded, quality: q }) => {
        if (!active) return;
        setBaseRecords(loaded);
        setQuality(q);
        if (loaded.length > 0) {
          setSelectedBuildingId((prev) => prev || loaded[0].building_id);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load building dataset.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_BUILDINGS_STORAGE_KEY, JSON.stringify(customBuildings));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [customBuildings]);

  // Keep ML training strictly on the unmodified base dataset records
  const ensureForestTrained = useCallback((): TrainedRandomForest => {
    if (forestRef.current) return forestRef.current;
    const trained = trainInBrowserRandomForest(baseRecords, {
      nEstimators: 80,
      maxDepth: 16,
      minSamplesLeaf: 1,
      seed: 42,
    });
    forestRef.current = trained;
    setForest(trained);
    return trained;
  }, [baseRecords]);

  useEffect(() => {
    if (baseRecords.length === 0 || forestRef.current) return;
    const timer = window.setTimeout(() => {
      ensureForestTrained();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [baseRecords, ensureForestTrained]);

  const records = useMemo(
    () => [...customBuildings, ...baseRecords],
    [customBuildings, baseRecords]
  );

  const customBuildingIds = useMemo(
    () => new Set(customBuildings.map((b) => b.building_id)),
    [customBuildings]
  );

  const filteredRecords = useMemo(
    () => filterBuildings(records, filters, searchQuery),
    [records, filters, searchQuery]
  );

  const fullSummary = useMemo(() => computePortfolioSummary(records), [records]);
  const filteredSummary = useMemo(
    () => computePortfolioSummary(filteredRecords),
    [filteredRecords]
  );
  const campusAggregates = useMemo(
    () => computeCampusAggregates(filteredRecords),
    [filteredRecords]
  );
  const typeAggregates = useMemo(
    () => computeTypeAggregates(filteredRecords),
    [filteredRecords]
  );

  const campusOptions = useMemo(
    () => Array.from(new Set(records.map((r) => r.campus_name))).sort(),
    [records]
  );
  const typeOptions = useMemo(
    () => Array.from(new Set(records.map((r) => r.building_type))).sort(),
    [records]
  );
  const zoneOptions = useMemo(
    () => Array.from(new Set(records.map((r) => r.campus_zone))).sort(),
    [records]
  );

  const activeFilterCount =
    filters.campuses.length +
    filters.buildingTypes.length +
    filters.campusZones.length +
    filters.roofConditions.length +
    (searchQuery.trim() ? 1 : 0);

  const clearFilters = () => {
    setFilters({ campuses: [], buildingTypes: [], campusZones: [], roofConditions: [] });
    setSearchQuery('');
  };

  const handleInspectBuilding = (buildingId: string) => {
    setSelectedBuildingId(buildingId);
    setSection('details');
    setMobileMenuOpen(false);
  };

  const handleSendToPredictor = (building: BuildingRecord) => {
    setPredictorSeedInputs({
      roof_area_m2: building.roof_area_m2,
      annual_rainfall_mm: building.annual_rainfall_mm,
      runoff_coefficient: building.runoff_coefficient,
      collection_efficiency: building.collection_efficiency,
      storage_capacity_m3: building.storage_capacity_m3,
      daily_nonpotable_demand_m3: building.daily_nonpotable_demand_m3,
    });
    setSection('prediction');
  };

  const handleAddCustomBuilding = (record: BuildingRecord) => {
    setCustomBuildings((prev) => [record, ...prev]);
    setSelectedBuildingId(record.building_id);
  };

  const handleRemoveCustomBuilding = (buildingId: string) => {
    setCustomBuildings((prev) => prev.filter((b) => b.building_id !== buildingId));
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === section) ?? NAV_ITEMS[0];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-5 text-center space-y-2 max-w-sm w-full">
          <Droplets className="h-6 w-6 text-[#0F8B8D] mx-auto" />
          <div className="font-display text-sm font-semibold text-[#17365D]">
            Loading Building Dataset
          </div>
          <p className="text-xs text-[#64748B]">
            Reading building records and verifying dataset integrity...
          </p>
        </div>
      </div>
    );
  }

  if (loadError || !quality) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="rounded-xl border border-[#C56B43]/40 bg-white px-6 py-5 space-y-2 max-w-md w-full">
          <div className="font-display text-base font-semibold text-[#C56B43]">
            Dataset Load Error
          </div>
          <p className="text-sm text-[#334155]">
            {loadError ?? 'Dataset could not be initialized.'}
          </p>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#17365D] text-white">
            <Droplets className="h-5 w-5 text-[#6ED3CF]" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-bold leading-tight text-[#17365D]">
              RWH Intelligence
            </div>
            <div className="text-[11px] text-[#64748B] truncate">
              Harvesting &amp; Recommendation
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#17365D] font-medium text-white'
                    : 'text-[#334155] hover:bg-[#E2E8F0]/60 hover:text-[#17365D]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#6ED3CF]' : 'text-[#64748B]'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quick Campus Filter */}
        <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Quick Campus Scope
            </span>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-medium text-[#1D4ED8] hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          <select
            aria-label="Global campus filter"
            value={filters.campuses[0] ?? ''}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                campuses: e.target.value ? [e.target.value] : [],
              }))
            }
            className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-2 text-xs text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
          >
            <option value="">All {campusOptions.length} Campuses</option>
            {campusOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setAddModalOpen(true);
              setMobileMenuOpen(false);
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Building &amp; Predict
          </button>
        </div>
      </div>

      {/* Dataset Summary Footer */}
      <div className="mt-6 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#475569] space-y-1">
        <div className="font-semibold text-[#17365D]">Institutional Dataset</div>
        <div className="tabular-nums">
          {formatNumber(records.length)} buildings · {quality.totalMissingCells} missing cells
          {customBuildings.length > 0 && ` · ${customBuildings.length} added`}
        </div>
        <div className="text-[#64748B]">Annual estimates · Metric units (m², mm, m³)</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-[264px] shrink-0 border-r border-[#E2E8F0] bg-white p-4 sticky top-0 h-screen overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[272px] max-w-[85vw] bg-white p-4 h-full overflow-y-auto border-r border-[#E2E8F0]">
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F1F5F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-lg border border-[#CBD5E1] p-2 text-[#17365D] hover:bg-[#F1F5F9]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-xl font-bold text-[#17365D] truncate">
                  {currentNav.label}
                </h1>
                <p className="text-xs text-[#64748B] truncate">{currentNav.subtitle}</p>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-3 text-xs text-[#475569] shrink-0">
              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg border border-[#1D4ED8]/40 bg-[#EFF6FF] px-2.5 py-1 font-medium text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                >
                  {formatNumber(filteredRecords.length)} / {formatNumber(records.length)} filtered · Clear
                </button>
              ) : (
                <span className="font-mono tabular-nums text-[#64748B]">
                  {formatNumber(records.length)} buildings loaded
                </span>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1440px] w-full mx-auto">
          {section === 'overview' && (
            <OverviewDashboard
              records={filteredRecords}
              allRecordsCount={records.length}
              summary={filteredSummary}
              campusAggregates={campusAggregates}
              typeAggregates={typeAggregates}
              onInspectBuilding={handleInspectBuilding}
              onNavigate={(target) => setSection(target)}
              onOpenAddBuilding={() => setAddModalOpen(true)}
            />
          )}

          {section === 'explorer' && (
            <BuildingExplorer
              allRecords={records}
              filteredRecords={filteredRecords}
              customBuildingIds={customBuildingIds}
              filters={filters}
              onFiltersChange={setFilters}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onInspectBuilding={handleInspectBuilding}
              onOpenAddBuilding={() => setAddModalOpen(true)}
              onRemoveCustomBuilding={handleRemoveCustomBuilding}
            />
          )}

          {section === 'details' && (
            <BuildingDetails
              records={filteredRecords}
              selectedBuildingId={selectedBuildingId}
              onSelectBuilding={setSelectedBuildingId}
              summary={fullSummary}
              forest={forest}
              ensureForestTrained={ensureForestTrained}
              onSendToPredictor={handleSendToPredictor}
            />
          )}

          {section === 'analysis' && (
            <PotentialAnalysis
              records={filteredRecords}
              campusAggregates={campusAggregates}
              onInspectBuilding={handleInspectBuilding}
            />
          )}

          {section === 'prediction' && (
            <MLPrediction
              forest={forest}
              ensureForestTrained={ensureForestTrained}
              summary={fullSummary}
              initialInputs={predictorSeedInputs}
              campuses={campusOptions}
              buildingTypes={typeOptions}
              campusZones={zoneOptions}
              onAddBuilding={handleAddCustomBuilding}
              onInspectBuilding={handleInspectBuilding}
            />
          )}

          {section === 'recommendations' && (
            <RecommendationSystem
              records={filteredRecords}
              summary={fullSummary}
              forest={forest}
              ensureForestTrained={ensureForestTrained}
              onInspectBuilding={handleInspectBuilding}
            />
          )}

          {section === 'about' && <AboutAndData allRecords={records} quality={quality} />}
        </main>
      </div>

      <AddBuildingModal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        campuses={campusOptions}
        buildingTypes={typeOptions}
        campusZones={zoneOptions}
        forest={forest}
        ensureForestTrained={ensureForestTrained}
        summary={fullSummary}
        onAddBuilding={handleAddCustomBuilding}
        onInspectBuilding={handleInspectBuilding}
      />
    </div>
  );
}
