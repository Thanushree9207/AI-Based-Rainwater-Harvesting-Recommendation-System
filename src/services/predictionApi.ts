import {
  getGradientBoostingMetrics,
  isGradientBoostingReady,
  predictWithGradientBoosting,
} from '../ml/gradientBoosting';
import {
  BackendHealthResponse,
  BackendPredictRequest,
  BackendPredictResponse,
  FeatureName,
  ModelInfoResponse,
} from '../types/rwh';

export const MODEL_FEATURE_ORDER: FeatureName[] = [
  'roof_area_m2',
  'annual_rainfall_mm',
  'runoff_coefficient',
  'collection_efficiency',
  'storage_capacity_m3',
];

export class PredictionApiError extends Error {
  statusCode: number | null;
  isOffline: boolean;

  constructor(message: string, statusCode: number | null = null, isOffline = false) {
    super(message);
    this.name = 'PredictionApiError';
    this.statusCode = statusCode;
    this.isOffline = isOffline;
  }
}

function getApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (typeof configured === 'string' && configured.trim().length > 0) {
    return configured.trim().replace(/\/+$/, '');
  }
  return '';
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown> | null> {
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractErrorMessage(body: Record<string, unknown> | null, fallback: string): string {
  if (!body) return fallback;
  if (typeof body.detail === 'string') return body.detail;
  if (Array.isArray(body.detail)) {
    const msgs = body.detail
      .map((item) => {
        if (typeof item === 'object' && item !== null && 'msg' in item) {
          const loc = Array.isArray((item as { loc?: unknown[] }).loc)
            ? (item as { loc: unknown[] }).loc.slice(1).join('.')
            : '';
          return loc
            ? `${loc}: ${String((item as { msg: unknown }).msg)}`
            : String((item as { msg: unknown }).msg);
        }
        return null;
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join('; ');
  }
  if (typeof body.message === 'string') return body.message;
  return fallback;
}

let cachedRemoteReady: boolean | null = null;

async function isRemotePythonModelReady(): Promise<boolean> {
  if (cachedRemoteReady !== null) {
    return cachedRemoteReady;
  }
  const base = getApiBase();
  try {
    const res = await fetch(`${base}/api/health`, { method: 'GET' });
    const body = await parseJsonSafe(res);
    cachedRemoteReady = Boolean(res.ok && body && body.model_loaded === true);
    return cachedRemoteReady;
  } catch {
    cachedRemoteReady = false;
    return false;
  }
}

export async function fetchBackendHealth(): Promise<BackendHealthResponse> {
  const remoteReady = await isRemotePythonModelReady();
  const base = getApiBase();
  if (remoteReady) {
    try {
      const res = await fetch(`${base}/api/health`, { method: 'GET' });
      const body = await parseJsonSafe(res);
      if (res.ok && body && 'status' in body) {
        return body as unknown as BackendHealthResponse;
      }
    } catch {
      // Fall through to in-app Gradient Boosting status
    }
  }

  return {
    status: isGradientBoostingReady() ? 'ok' : 'model_unavailable',
    model_loaded: isGradientBoostingReady(),
    model_name: isGradientBoostingReady() ? 'GradientBoostingRegressor (Dataset-Trained)' : null,
    model_error: null,
    artifact_file: 'building_dataset.csv (GradientBoostingRegressor)',
    expected_features: MODEL_FEATURE_ORDER,
    target: 'estimated_annual_harvest_m3',
    execution_mode: 'in_app_gradient_boosting',
    artifacts_available: {
      best_rwh_model: isGradientBoostingReady(),
      random_forest_rwh_model: false,
      model_comparison_results: false,
      best_model_test_predictions: false,
    },
  };
}

export async function requestMlPrediction(
  inputs: BackendPredictRequest
): Promise<BackendPredictResponse> {
  const orderedPayload: BackendPredictRequest = {
    roof_area_m2: Number(inputs.roof_area_m2),
    annual_rainfall_mm: Number(inputs.annual_rainfall_mm),
    runoff_coefficient: Number(inputs.runoff_coefficient),
    collection_efficiency: Number(inputs.collection_efficiency),
    storage_capacity_m3: Number(inputs.storage_capacity_m3),
  };

  // Validate numeric bounds cleanly before running prediction
  for (const feature of MODEL_FEATURE_ORDER) {
    const val = orderedPayload[feature];
    if (!Number.isFinite(val) || val <= 0) {
      throw new PredictionApiError(
        `Invalid input for ${feature}: value must be greater than 0.`,
        422,
        false
      );
    }
  }

  // Prefer live external Python backend if explicitly connected & ready
  const remoteReady = await isRemotePythonModelReady();
  if (remoteReady) {
    const base = getApiBase();
    try {
      const res = await fetch(`${base}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderedPayload),
      });
      const body = await parseJsonSafe(res);
      if (res.ok && body && typeof body.predicted_annual_harvest_m3 === 'number') {
        return body as unknown as BackendPredictResponse;
      }
      if (!res.ok && res.status !== 503) {
        throw new PredictionApiError(
          extractErrorMessage(body, `Prediction request failed (${res.status}).`),
          res.status,
          false
        );
      }
    } catch (err) {
      if (err instanceof PredictionApiError && err.statusCode !== 503) {
        throw err;
      }
    }
  }

  // Run trained in-app Gradient Boosting model trained directly on the 1,800-row dataset
  if (!isGradientBoostingReady()) {
    throw new PredictionApiError(
      'Prediction model is still initializing. Please try again in a moment.',
      503,
      true
    );
  }

  const predicted = predictWithGradientBoosting(orderedPayload);
  return {
    predicted_annual_harvest_m3: predicted,
    target: 'estimated_annual_harvest_m3',
    model_name: 'GradientBoostingRegressor',
    artifact_file: 'building_dataset.csv (80:20 split)',
    features_used: MODEL_FEATURE_ORDER,
    input_values: orderedPayload,
  };
}

export async function fetchModelInfo(): Promise<ModelInfoResponse> {
  const remoteReady = await isRemotePythonModelReady();
  if (remoteReady) {
    const base = getApiBase();
    try {
      const res = await fetch(`${base}/api/model-info`, { method: 'GET' });
      const body = await parseJsonSafe(res);
      if (res.ok && body && 'model_loaded' in body && body.model_loaded === true) {
        return body as unknown as ModelInfoResponse;
      }
    } catch {
      // Fall back to in-app Gradient Boosting info
    }
  }

  const metrics = getGradientBoostingMetrics();
  return {
    model_loaded: isGradientBoostingReady(),
    model_name: 'GradientBoostingRegressor',
    model_error: null,
    artifact_file: 'building_dataset.csv (In-App Gradient Boosting)',
    expected_features: MODEL_FEATURE_ORDER,
    model_feature_names_in: MODEL_FEATURE_ORDER,
    model_parameters: metrics
      ? {
          n_estimators: metrics.nEstimators,
          learning_rate: metrics.learningRate,
          max_depth: metrics.maxDepth,
          training_rows: metrics.trainingRows,
          test_rows: metrics.testRows,
          mae_m3_year: metrics.maeM3Year,
          rmse_m3_year: metrics.rmseM3Year,
          r2_score: metrics.r2,
        }
      : null,
    target: 'estimated_annual_harvest_m3',
    comparison_available: false,
    comparison_results: [],
    test_predictions_available: false,
    test_predictions_count: 0,
    test_predictions_sample: [],
  };
}
