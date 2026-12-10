import React from 'react';
import { Database, Download, FileText, FolderTree } from 'lucide-react';
import { REPORT_METRICS, SAMPLE_TEST_CASES } from '../ml/randomForest';
import { BuildingRecord, DatasetQualityReport } from '../types/rwh';
import { downloadRecordsAsCsv, formatNumber } from '../utils/dataLoader';

interface AboutAndDataProps {
  allRecords: BuildingRecord[];
  quality: DatasetQualityReport;
}

export function AboutAndData({ allRecords, quality }: AboutAndDataProps) {
  return (
    <div className="space-y-6">
      {/* Project Introduction & Objectives */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#17365D]">
            Project Introduction &amp; Objectives
          </h2>
          <p className="mt-2 text-sm text-[#334155] leading-relaxed">
            The <span className="font-semibold text-[#0F172A]">AI-Based Rainwater Harvesting Recommendation System</span>{' '}
            is an engineering decision-support platform built to evaluate building-level rooftop rainwater
            harvesting potential, forecast annual harvest volume using a trained Random Forest Regressor, and
            generate practical engineering recommendations based on catchment scale, storage sizing, demand
            coverage, and roof condition.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 pt-2">
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#17365D]">1. Analysis</div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Analyze rooftop catchment area, annual rainfall, runoff losses, tank storage limits, and
              non-potable water demand across campus buildings.
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">2. Prediction</div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Predict estimated annual harvesting volume (m³/year) from five validated physical and climatic
              features using a Random Forest Regressor.
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#3A9D5D]">3. Recommendation</div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Identify tank-sizing bottlenecks, limiting hydraulic factors, demand-coverage deficits, and roof
              rehabilitation priorities.
            </p>
          </div>
        </div>
      </div>

      {/* Dataset Description */}
      <div className="rounded-xl border border-[#CBD5E1] bg-white p-6 space-y-3">
        <div className="flex items-start gap-3">
          <Database className="h-5 w-5 text-[#1D4ED8] mt-0.5 shrink-0" />
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Dataset Description &amp; Coverage
            </h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              The building dataset encompasses{' '}
              <span className="font-mono font-semibold">{formatNumber(quality.totalRows)}</span> institutional
              building records across <span className="font-semibold">8 university campuses</span> and{' '}
              <span className="font-semibold">12 building categories</span> ({quality.totalColumns} attributes,{' '}
              <span className="font-mono font-semibold">{quality.totalMissingCells}</span> missing cells). Each
              record captures architectural roof geometry, annual precipitation, runoff and collection
              coefficients, storage capacity, occupancy, roof condition, and non-potable water demand metrics.
            </p>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => downloadRecordsAsCsv(allRecords, 'building_dataset.csv')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E40AF] cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Download Dataset CSV ({formatNumber(allRecords.length)} rows)
          </button>
        </div>
      </div>

      {/* Water-Balance Equations */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#17365D]">
          Water-Balance Equations &amp; Column Definitions
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs sm:text-sm">
          <EquationCard
            title="Estimated Annual Harvest (m³/year)"
            formula="roof_area_m2 × annual_rainfall_mm × runoff_coefficient × collection_efficiency ÷ 1,000"
            note="Gross annual rainwater captured from the rooftop after surface runoff and conveyance efficiency losses."
          />
          <EquationCard
            title="Estimated Annual Demand (m³/year)"
            formula="daily_nonpotable_demand_m3 × 365"
            note="Annualized building non-potable water requirement (flushing, landscaping, cooling/utility makeup)."
          />
          <EquationCard
            title="Usable Annual Supply (m³/year)"
            formula="min(estimated_annual_harvest_m3, storage_capacity_m3 × 12)"
            note="Annual storage turnover cap bounding usable harvest at 12 tank turnovers per year."
          />
          <EquationCard
            title="Water-Demand Gap &amp; Coverage (%)"
            formula="Gap = max(demand − usable, 0) · Coverage = (usable ÷ demand) × 100"
            note="Remaining annual deficit and uncapped percentage of non-potable demand satisfied by usable rainwater."
          />
        </div>
      </div>

      {/* ML Model Details & Evaluation Metrics */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#1D4ED8]" />
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Machine Learning Model &amp; Evaluation Report ({REPORT_METRICS.generatedDate})
          </h3>
        </div>
        <p className="text-sm text-[#334155]">
          Algorithm: <span className="font-mono text-xs font-semibold">RandomForestRegressor</span> (
          <span className="font-mono text-xs">
            n_estimators={REPORT_METRICS.nEstimators}, max_depth={REPORT_METRICS.maxDepth}, min_samples_leaf=
            {REPORT_METRICS.minSamplesLeaf}, random_state={REPORT_METRICS.randomState}
          </span>
          ) · 80:20 train-test split ({REPORT_METRICS.trainingRows.toLocaleString()} training rows,{' '}
          {REPORT_METRICS.testRows.toLocaleString()} held-out test rows).
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
            <div className="text-xs text-[#1E40AF]">MAE</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#17365D]">
              {REPORT_METRICS.maeM3Year.toFixed(4)} m³/year
            </div>
          </div>
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
            <div className="text-xs text-[#1E40AF]">RMSE</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#17365D]">
              {REPORT_METRICS.rmseM3Year.toFixed(4)} m³/year
            </div>
          </div>
          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
            <div className="text-xs text-[#1E40AF]">R² Score</div>
            <div className="mt-1 font-mono text-lg font-semibold text-[#1D4ED8]">
              {REPORT_METRICS.r2.toFixed(6)}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Evaluation Sample Case</th>
                <th className="px-3 py-2.5 font-semibold text-right">Roof (m²)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Rain (mm)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Runoff</th>
                <th className="px-3 py-2.5 font-semibold text-right">Efficiency</th>
                <th className="px-3 py-2.5 font-semibold text-right">Storage (m³)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Predicted (m³/yr)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {SAMPLE_TEST_CASES.map((c) => (
                <tr key={c.label}>
                  <td className="px-3 py-2 font-medium text-[#17365D]">{c.label}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.inputs.roof_area_m2}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.inputs.annual_rainfall_mm}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.inputs.runoff_coefficient.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.inputs.collection_efficiency.toFixed(2)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.inputs.storage_capacity_m3}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#1D4ED8]">
                    {c.reportPredictedM3.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Limitations & Local Python/Streamlit Deliverable Info */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
          <h3 className="font-display text-base font-semibold text-[#17365D]">
            Engineering Assumptions &amp; Scope
          </h3>
          <ul className="list-disc pl-5 space-y-2 text-sm text-[#334155] leading-relaxed">
            <li>
              <span className="font-mono text-xs">storage_capacity_m3 × 12</span> represents an annual storage
              turnover proxy rather than a daily rainfall-runoff mass-balance tank simulation.
            </li>
            <li>
              Demand coverage percentage (<span className="font-mono text-xs">usable_annual_supply_m3 ÷ estimated_annual_demand_m3 × 100</span>)
              is reported uncapped to reflect surplus capacity relative to non-potable demand.
            </li>
            <li>
              Detailed engineering implementation requires site-level roof inspections, daily rainfall intensity
              curves, first-flush diverter sizing, and water-quality verification.
            </li>
          </ul>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-3">
          <div className="flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-[#17365D]" />
            <h3 className="font-display text-base font-semibold text-[#17365D]">
              Local Windows / VS Code Streamlit Project
            </h3>
          </div>
          <p className="text-sm text-[#334155] leading-relaxed">
            The complete Python + Streamlit project is organized inside{' '}
            <span className="font-mono text-xs font-semibold">/streamlit_project/</span> with dedicated{' '}
            <span className="font-mono text-xs">data/</span> and <span className="font-mono text-xs">model/</span>{' '}
            directories, <span className="font-mono text-xs">requirements.txt</span>,{' '}
            <span className="font-mono text-xs">run_app.bat</span>, and <span className="font-mono text-xs">README.md</span>.
          </p>
          <p className="text-xs text-[#475569] leading-relaxed">
            Place <span className="font-mono">rainwater_harvesting_rf_model.joblib</span> inside{' '}
            <span className="font-mono">/streamlit_project/model/</span> and launch{' '}
            <span className="font-mono">run_app.bat</span> in Windows / VS Code to run the local Streamlit
            interface.
          </p>
        </div>
      </div>
    </div>
  );
}

function EquationCard({
  title,
  formula,
  note,
}: {
  title: string;
  formula: string;
  note: string;
}) {
  return (
    <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-1.5">
      <div className="font-semibold text-[#17365D]">{title}</div>
      <div className="font-mono text-xs text-[#1D4ED8] break-words">{formula}</div>
      <p className="text-xs text-[#475569] leading-relaxed">{note}</p>
    </div>
  );
}
