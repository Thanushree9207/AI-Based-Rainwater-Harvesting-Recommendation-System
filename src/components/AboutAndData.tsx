import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Download,
  FileText,
  FolderTree,
  RefreshCw,
} from 'lucide-react';
import {
  MODEL_FEATURES,
  REFERENCE_REPORT_METRICS,
  TECHNICAL_FEATURE_LABELS,
} from '../ml/randomForest';
import { fetchModelInfo } from '../services/predictionApi';
import { BuildingRecord, DatasetQualityReport, ModelInfoResponse } from '../types/rwh';
import { downloadRecordsAsCsv, formatNumber } from '../utils/dataLoader';

interface AboutAndDataProps {
  allRecords: BuildingRecord[];
  quality: DatasetQualityReport;
}

const SEVEN_PIPELINE_MODELS = [
  'Linear Regression',
  'Ridge Regression',
  'Decision Tree Regressor',
  'Random Forest Regressor',
  'Extra Trees Regressor',
  'Gradient Boosting Regressor',
  'Hist Gradient Boosting Regressor',
];

export function AboutAndData({ allRecords, quality }: AboutAndDataProps) {
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [modelInfo, setModelInfo] = useState<ModelInfoResponse | null>(null);
  const [modelInfoError, setModelInfoError] = useState<string | null>(null);
  const [loadingModelInfo, setLoadingModelInfo] = useState<boolean>(false);

  const loadModelInfo = () => {
    setLoadingModelInfo(true);
    setModelInfoError(null);
    fetchModelInfo()
      .then((info) => {
        setModelInfo(info);
      })
      .catch((err) => {
        setModelInfo(null);
        setModelInfoError(
          err instanceof Error ? err.message : 'Unable to fetch backend model information.'
        );
      })
      .finally(() => {
        setLoadingModelInfo(false);
      });
  };

  useEffect(() => {
    loadModelInfo();
  }, []);

  const comparisonColumns =
    modelInfo && modelInfo.comparison_results.length > 0
      ? Object.keys(modelInfo.comparison_results[0])
      : [];

  return (
    <div className="space-y-6">
      {/* Project Introduction & Objectives */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#17365D]">
            About the Rainwater Harvesting System
          </h2>
          <p className="mt-2 text-sm text-[#334155] leading-relaxed">
            The <span className="font-semibold text-[#0F172A]">AI-Based Rainwater Harvesting Recommendation System</span>{' '}
            helps building owners, facility teams, and campus planners understand how much rainwater a rooftop
            can collect each year, how much of their daily non-drinking water requirement it can cover, and what
            practical upgrades will improve water savings.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 pt-2">
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#17365D]">1. Analyze</div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Review rooftop size, local yearly rainfall, storage tank capacity, roof condition, and daily
              non-drinking water demand across buildings.
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">2. Estimate</div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Calculate rainwater you could collect per year using the trained Random Forest regression model.
            </p>
          </div>
          <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#3A9D5D]">3. Recommend</div>
            <p className="mt-1.5 text-xs sm:text-sm text-[#334155] leading-relaxed">
              Turn numbers into plain-English guidance highlighting tank sizing limits, water conservation steps,
              and roof maintenance priorities.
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
              Building Dataset Summary
            </h3>
            <p className="text-sm text-[#334155] leading-relaxed">
              The included dataset contains{' '}
              <span className="font-mono font-semibold">{formatNumber(quality.totalRows)}</span> building
              records spanning <span className="font-semibold">8 campuses</span> and{' '}
              <span className="font-semibold">12 building categories</span> ({quality.totalColumns} recorded
              fields, <span className="font-mono font-semibold">{quality.totalMissingCells}</span> missing cells).
              Each entry records rooftop area, annual rainfall, runoff factor, collection efficiency, tank
              capacity, occupancy, roof care status, and non-drinking water demand.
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
            Download Building Dataset CSV ({formatNumber(allRecords.length)} rows)
          </button>
        </div>
      </div>

      {/* Plain-English How Savings Are Calculated */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#17365D]">
          How Water Savings &amp; Tank Limits Are Calculated
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs sm:text-sm">
          <EquationCard
            title="Rainwater You Could Collect Per Year"
            formula="Predicted by Random Forest Regressor (m³/year → Litres/year)"
            note="Estimated from rooftop size, yearly rainfall, roof runoff factor, collection efficiency, and available tank capacity."
          />
          <EquationCard
            title="Yearly Non-Drinking Water Requirement"
            formula="Daily non-drinking water need × 365 days"
            note="Covers daily flushing, cleaning, gardening, and cooling needs over a full year."
          />
          <EquationCard
            title="Water Available for Use"
            formula="min(Rainwater collected per year, Tank capacity × 12)"
            note="Uses a simplified estimate assuming your tank fills and drains about 12 times per year—not a daily rainfall simulation."
          />
          <EquationCard
            title="Additional Water Required & Needs Met (%)"
            formula="Shortfall = max(Requirement − Available, 0) · Needs Met = (Available ÷ Requirement) × 100"
            note="Shows how much backup municipal or other water is still needed and what share rainwater can cover."
          />
        </div>
      </div>

      {/* Expandable Advanced Information Section */}
      <div className="rounded-xl border border-[#93C5FD] bg-white overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((o) => !o)}
          className="w-full flex items-center justify-between bg-[#EFF6FF] px-6 py-4 text-left hover:bg-[#DBEAFE]/60 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <Cpu className="h-5 w-5 text-[#1D4ED8] shrink-0" />
            <div>
              <div className="font-display text-base font-bold text-[#17365D]">
                Advanced Information (Model Details, Comparison &amp; Local Setup)
              </div>
              <div className="text-xs text-[#475569]">
                Model performance details, 7-algorithm comparison results, feature schema, limitations, and FastAPI setup
              </div>
            </div>
          </div>
          {advancedOpen ? (
            <ChevronUp className="h-5 w-5 text-[#17365D] shrink-0" />
          ) : (
            <ChevronDown className="h-5 w-5 text-[#17365D] shrink-0" />
          )}
        </button>

        {advancedOpen && (
          <div className="border-t border-[#BFDBFE] p-6 space-y-6">
            {/* Live Backend Artifact & Model Status */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
                  Active Random Forest Model Status
                </h4>
                <button
                  type="button"
                  onClick={loadModelInfo}
                  disabled={loadingModelInfo}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#17365D] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingModelInfo ? 'animate-spin' : ''}`} />
                  Refresh Model Info
                </button>
              </div>

              {modelInfoError ? (
                <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] p-3.5 text-xs text-[#1E293B] flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-[#1D4ED8] mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <div className="font-semibold text-[#17365D]">Model Info Notice</div>
                    <p className="text-[#334155]">{modelInfoError}</p>
                  </div>
                </div>
              ) : modelInfo ? (
                <div className="space-y-3 text-xs text-[#334155]">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                      <div className="text-[#64748B]">Selected Model</div>
                      <div className="mt-1 font-mono font-semibold text-[#17365D]">
                        {modelInfo.model_loaded ? modelInfo.model_name : 'Initializing...'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                      <div className="text-[#64748B]">Training Source</div>
                      <div className="mt-1 font-mono font-semibold text-[#1D4ED8]">{modelInfo.artifact_file}</div>
                    </div>
                    <div className="rounded-lg border border-[#E2E8F0] bg-white p-3">
                      <div className="text-[#64748B]">Target Variable</div>
                      <div className="mt-1 font-mono font-semibold text-[#0F8B8D]">{modelInfo.target}</div>
                    </div>
                  </div>
                  {modelInfo.model_parameters && (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {modelInfo.model_parameters.r2_score !== undefined && (
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                          <div className="text-[#64748B]">Live Held-Out R²</div>
                          <div className="mt-0.5 font-mono font-semibold text-[#1D4ED8]">
                            {String(modelInfo.model_parameters.r2_score)}
                          </div>
                        </div>
                      )}
                      {modelInfo.model_parameters.mae_m3_year !== undefined && (
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                          <div className="text-[#64748B]">Live MAE</div>
                          <div className="mt-0.5 font-mono font-semibold text-[#17365D]">
                            {String(modelInfo.model_parameters.mae_m3_year)} m³/yr
                          </div>
                        </div>
                      )}
                      {modelInfo.model_parameters.rmse_m3_year !== undefined && (
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                          <div className="text-[#64748B]">Live RMSE</div>
                          <div className="mt-0.5 font-mono font-semibold text-[#17365D]">
                            {String(modelInfo.model_parameters.rmse_m3_year)} m³/yr
                          </div>
                        </div>
                      )}
                      {modelInfo.model_parameters.n_estimators !== undefined && (
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5">
                          <div className="text-[#64748B]">Ensemble Trees</div>
                          <div className="mt-0.5 font-mono font-semibold text-[#17365D]">
                            {String(modelInfo.model_parameters.n_estimators)} trees
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {modelInfo.model_feature_names_in && (
                    <div>
                      <span className="font-semibold text-[#17365D]">Model Feature Order:</span>{' '}
                      <span className="font-mono">{modelInfo.model_feature_names_in.join(', ')}</span>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {/* 7-Model Comparison Results (strictly from model_comparison_results.csv) */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#1D4ED8]" />
                <h4 className="font-display text-base font-semibold text-[#17365D]">
                  Model Comparison Results (7 Regression Algorithms)
                </h4>
              </div>

              {modelInfo?.comparison_available && modelInfo.comparison_results.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                      <tr>
                        {comparisonColumns.map((col) => (
                          <th key={col} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {modelInfo.comparison_results.map((row, idx) => (
                        <tr key={idx} className="hover:bg-[#F8FAFC]">
                          {comparisonColumns.map((col) => (
                            <td key={col} className="px-3 py-2 font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                              {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2 text-xs text-[#334155]">
                  <p className="leading-relaxed">
                    The training pipeline compares these seven regression algorithms and exports actual evaluation
                    metrics to <span className="font-mono font-semibold">model_comparison_results.csv</span>:
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 md:grid-cols-4 font-mono text-[11px] text-[#17365D]">
                    {SEVEN_PIPELINE_MODELS.map((name, i) => (
                      <div key={name} className="rounded border border-[#E2E8F0] bg-white px-2.5 py-1.5">
                        {i + 1}. {name}
                      </div>
                    ))}
                  </div>
                  <p className="text-[#64748B]">
                    When connected to an external Python FastAPI service with{' '}
                    <span className="font-mono font-semibold">model_comparison_results.csv</span>, full 7-model
                    benchmark metrics appear automatically above.
                  </p>
                </div>
              )}
            </div>

            {/* Preserved Random Forest Reference Report (verbatim from model_evaluation_report_f89fd310.txt) */}
            <div className="space-y-3">
              <h4 className="font-display text-sm font-semibold uppercase tracking-wider text-[#17365D]">
                Reference Model Evaluation Report ({REFERENCE_REPORT_METRICS.sourceFile})
              </h4>
              <p className="text-xs text-[#475569]">
                Preserved verbatim from <span className="font-mono">{REFERENCE_REPORT_METRICS.sourceFile}</span> (
                {REFERENCE_REPORT_METRICS.generatedDate}):{' '}
                <span className="font-mono font-semibold">{REFERENCE_REPORT_METRICS.algorithm}</span> ·{' '}
                {REFERENCE_REPORT_METRICS.splitRatio} split ({REFERENCE_REPORT_METRICS.trainingRows.toLocaleString()}{' '}
                train / {REFERENCE_REPORT_METRICS.testRows.toLocaleString()} test rows).
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
                  <div className="text-xs text-[#1E40AF]">MAE</div>
                  <div className="mt-1 font-mono text-base font-semibold text-[#17365D]">
                    {REFERENCE_REPORT_METRICS.maeM3Year.toFixed(4)} m³/year
                  </div>
                </div>
                <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
                  <div className="text-xs text-[#1E40AF]">RMSE</div>
                  <div className="mt-1 font-mono text-base font-semibold text-[#17365D]">
                    {REFERENCE_REPORT_METRICS.rmseM3Year.toFixed(4)} m³/year
                  </div>
                </div>
                <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-3.5">
                  <div className="text-xs text-[#1E40AF]">R² Score</div>
                  <div className="mt-1 font-mono text-base font-semibold text-[#1D4ED8]">
                    {REFERENCE_REPORT_METRICS.r2.toFixed(6)}
                  </div>
                </div>
              </div>
            </div>

            {/* Exact Feature Schema & Methodology / Limitations */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-xs text-[#334155]">
                <div className="font-semibold text-[#17365D] text-sm">
                  Exact Model Input Order &amp; Methodology
                </div>
                <ol className="list-decimal pl-5 space-y-1 font-mono text-[#0F172A]">
                  {MODEL_FEATURES.map((f) => (
                    <li key={f}>{TECHNICAL_FEATURE_LABELS[f]}</li>
                  ))}
                </ol>
                <p className="pt-1 leading-relaxed text-[#475569]">
                  Target variable: <span className="font-mono font-semibold text-[#0F8B8D]">estimated_annual_harvest_m3</span>.
                  Frontend inputs entered in litres are divided by 1,000 before sending cubic-metre values to{' '}
                  <span className="font-mono">POST /api/predict</span>.
                </p>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-xs text-[#334155]">
                <div className="font-semibold text-[#17365D] text-sm">
                  Assumptions &amp; Modeling Limitations
                </div>
                <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
                  <li>
                    <span className="font-mono">storage_capacity_m3 × 12</span> is a simplified annual storage
                    turnover estimate rather than a daily rainfall-runoff mass-balance tank simulation.
                  </li>
                  <li>
                    Model predictions apply to feature ranges represented in the training dataset; extreme custom
                    inputs should be verified by civil/hydraulic engineers.
                  </li>
                  <li>
                    Detailed site installation requires gutter sizing, first-flush diverter design, and water
                    quality testing.
                  </li>
                </ul>
              </div>
            </div>

            {/* Google AI Studio Cloud Run Deployment Architecture */}
            <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-5 space-y-3 text-xs text-[#334155]">
              <div className="flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-[#17365D]" />
                <h4 className="font-display text-sm font-semibold text-[#17365D]">
                  Google AI Studio + Cloud Run Deployment Architecture
                </h4>
              </div>
              <p className="leading-relaxed">
                Google AI Studio hosts this web app in a Node.js + Express container (<span className="font-mono">server.ts</span>)
                and does not install Python ML packages (<span className="font-mono">joblib</span>,{' '}
                <span className="font-mono">scikit-learn</span>) during builds. To execute{' '}
                <span className="font-mono font-semibold">best_rwh_model.joblib</span> cleanly for both AI Studio Dev
                and Shared App URLs:
              </p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-1.5">
                  <div className="font-semibold text-[#17365D]">1. Deploy Python Backend to Google Cloud Run</div>
                  <pre className="overflow-x-auto font-mono text-[11px] text-[#0F172A] leading-relaxed">
{`# Copy best_rwh_model.joblib & CSVs into backend/artifacts/
gcloud run deploy rwh-python-api \\
  --source backend \\
  --region asia-southeast1 \\
  --allow-unauthenticated`}
                  </pre>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-1.5">
                  <div className="font-semibold text-[#17365D]">2. Connect via AI Studio Secrets</div>
                  <pre className="overflow-x-auto font-mono text-[11px] text-[#0F172A] leading-relaxed">
{`# Google AI Studio -> Settings -> Secrets
PYTHON_BACKEND_URL=https://your-service-url.run.app

# server.ts automatically bridges /api/health,
# /api/predict, and /api/model-info to Cloud Run.`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}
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
