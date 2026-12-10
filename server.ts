import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const MODEL_FEATURES = [
  'roof_area_m2',
  'annual_rainfall_mm',
  'runoff_coefficient',
  'collection_efficiency',
  'storage_capacity_m3',
] as const;

const TARGET_NAME = 'estimated_annual_harvest_m3';

const ARTIFACTS_DIR = path.resolve(__dirname, 'backend', 'artifacts');
const BEST_MODEL_PATH = path.resolve(ARTIFACTS_DIR, 'best_rwh_model.joblib');
const RF_MODEL_PATH = path.resolve(ARTIFACTS_DIR, 'random_forest_rwh_model.joblib');
const COMPARISON_CSV_PATH = path.resolve(ARTIFACTS_DIR, 'model_comparison_results.csv');
const TEST_PREDICTIONS_CSV_PATH = path.resolve(ARTIFACTS_DIR, 'best_model_test_predictions.csv');
const PREDICT_CLI_PATH = path.resolve(__dirname, 'backend', 'app', 'predict_cli.py');

interface PythonProbeResult {
  pythonVersion: string | null;
  pythonMlReady: boolean;
  missingModules: string[];
}

interface PredictPayload {
  roof_area_m2: number;
  annual_rainfall_mm: number;
  runoff_coefficient: number;
  collection_efficiency: number;
  storage_capacity_m3: number;
}

let cachedPythonProbe: { checkedAt: number; data: PythonProbeResult } | null = null;
const PROBE_TTL_MS = 30_000;

function getConfiguredRemoteBackendUrl(): string | null {
  const raw = process.env.PYTHON_BACKEND_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
}

async function probeLocalPythonMl(): Promise<PythonProbeResult> {
  const now = Date.now();
  if (cachedPythonProbe && now - cachedPythonProbe.checkedAt < PROBE_TTL_MS) {
    return cachedPythonProbe.data;
  }

  const requiredModules = ['joblib', 'sklearn', 'pandas', 'numpy'];
  try {
    const { stdout } = await execFileAsync(
      'python3',
      [
        '-c',
        [
          'import importlib.util, json, platform',
          `mods = ${JSON.stringify(requiredModules)}`,
          'missing = [m for m in mods if importlib.util.find_spec(m) is None]',
          'print(json.dumps({"version": platform.python_version(), "missing": missing}))',
        ].join('; '),
      ],
      { timeout: 3000 }
    );
    const parsed = JSON.parse(stdout.trim()) as { version?: string; missing?: string[] };
    const missing = Array.isArray(parsed.missing) ? parsed.missing : requiredModules;
    const data: PythonProbeResult = {
      pythonVersion: parsed.version ?? null,
      pythonMlReady: missing.length === 0,
      missingModules: missing,
    };
    cachedPythonProbe = { checkedAt: now, data };
    return data;
  } catch {
    const data: PythonProbeResult = {
      pythonVersion: null,
      pythonMlReady: false,
      missingModules: requiredModules,
    };
    cachedPythonProbe = { checkedAt: now, data };
    return data;
  }
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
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
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

function readCsvFile(
  filePath: string,
  limit?: number
): { rows: Array<Record<string, string | number | null>>; totalCount: number } {
  if (!fs.existsSync(filePath)) {
    return { rows: [], totalCount: 0 };
  }
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) {
    return { rows: [], totalCount: 0 };
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const dataLines = lines.slice(1);
  const sliced = typeof limit === 'number' ? dataLines.slice(0, limit) : dataLines;
  const rows = sliced.map((line) => {
    const vals = parseCsvLine(line);
    const obj: Record<string, string | number | null> = {};
    headers.forEach((header, idx) => {
      const val = (vals[idx] ?? '').trim();
      if (val === '') {
        obj[header] = null;
        return;
      }
      const num = Number(val);
      obj[header] = Number.isFinite(num) ? num : val;
    });
    return obj;
  });
  return { rows, totalCount: dataLines.length };
}

function validatePredictPayload(body: unknown): { ok: true; data: PredictPayload } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const record = body as Record<string, unknown>;
  const check = (
    key: keyof PredictPayload,
    minExclusive: number,
    maxInclusive: number,
    label: string
  ): number | string => {
    const num = Number(record[key]);
    if (!Number.isFinite(num) || num <= minExclusive || num > maxInclusive) {
      return `${label} (${key}) must be a finite number > ${minExclusive} and <= ${maxInclusive}.`;
    }
    return num;
  };

  const roofArea = check('roof_area_m2', 0, 200000, 'Size of rooftop');
  if (typeof roofArea === 'string') return { ok: false, error: roofArea };

  const rainfall = check('annual_rainfall_mm', 0, 15000, 'Average yearly rainfall');
  if (typeof rainfall === 'string') return { ok: false, error: rainfall };

  const runoff = check('runoff_coefficient', 0, 1.0, 'Roof water runoff factor');
  if (typeof runoff === 'string') return { ok: false, error: runoff };

  const efficiency = check('collection_efficiency', 0, 1.0, 'Water collection efficiency');
  if (typeof efficiency === 'string') return { ok: false, error: efficiency };

  const storage = check('storage_capacity_m3', 0, 100000, 'Available tank capacity');
  if (typeof storage === 'string') return { ok: false, error: storage };

  return {
    ok: true,
    data: {
      roof_area_m2: roofArea,
      annual_rainfall_mm: rainfall,
      runoff_coefficient: runoff,
      collection_efficiency: efficiency,
      storage_capacity_m3: storage,
    },
  };
}

function buildUnavailableReason(params: {
  remoteUrl: string | null;
  remoteError?: string | null;
  pythonProbe: PythonProbeResult;
  modelArtifactPresent: boolean;
}): string {
  if (params.remoteUrl && params.remoteError) {
    return `Configured remote Python backend (PYTHON_BACKEND_URL) returned an error: ${params.remoteError}`;
  }
  const reasons: string[] = [];
  if (!params.pythonProbe.pythonMlReady) {
    reasons.push(
      `the Google AI Studio container runs Node.js and does not include Python ML packages (${params.pythonProbe.missingModules.join(', ')})`
    );
  }
  if (!params.modelArtifactPresent) {
    reasons.push(`trained model file 'best_rwh_model.joblib' is not present in 'backend/artifacts/'`);
  }
  if (!params.remoteUrl) {
    reasons.push(`no external Cloud Run Python backend URL is configured in PYTHON_BACKEND_URL`);
  }
  return `Trained Python model cannot run directly inside this environment because ${reasons.join('; ')}. Deploy the backend/ FastAPI service with best_rwh_model.joblib (for example on Google Cloud Run) and set PYTHON_BACKEND_URL in AI Studio Settings -> Secrets.`;
}

async function proxyRemoteJson(
  remoteUrl: string,
  endpointPath: string,
  init?: RequestInit
): Promise<{ status: number; body: Record<string, unknown> }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(`${remoteUrl}${endpointPath}`, {
      ...init,
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = { detail: `Remote backend returned non-JSON response (${res.status}).` };
    }
    return { status: res.status, body: parsed };
  } finally {
    clearTimeout(timer);
  }
}

async function runLocalPythonCli(
  action: 'health' | 'predict' | 'model-info',
  payload?: PredictPayload
): Promise<Record<string, unknown>> {
  const args = [PREDICT_CLI_PATH, action];
  if (action === 'predict' && payload) {
    args.push(JSON.stringify(payload));
  }
  const { stdout } = await execFileAsync('python3', args, {
    timeout: 10_000,
    env: {
      ...process.env,
      RWH_ARTIFACTS_DIR: ARTIFACTS_DIR,
      RWH_MODEL_PATH: BEST_MODEL_PATH,
    },
  });
  return JSON.parse(stdout.trim()) as Record<string, unknown>;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const remoteUrl = getConfiguredRemoteBackendUrl();
    const modelArtifactPresent = fs.existsSync(BEST_MODEL_PATH);
    const rfModelPresent = fs.existsSync(RF_MODEL_PATH);
    const comparisonCsvPresent = fs.existsSync(COMPARISON_CSV_PATH);
    const testPredCsvPresent = fs.existsSync(TEST_PREDICTIONS_CSV_PATH);

    if (remoteUrl) {
      try {
        const remote = await proxyRemoteJson(remoteUrl, '/api/health', { method: 'GET' });
        res.status(remote.status).json({
          ...remote.body,
          execution_mode: 'remote_python_fastapi',
          diagnostics: {
            runtime: 'google_ai_studio_nodejs',
            python_version: null,
            python_ml_ready: Boolean(remote.body.model_loaded),
            missing_python_modules: [],
            model_artifact_present: Boolean(remote.body.model_loaded),
            remote_backend_configured: true,
            remote_backend_reachable: true,
          },
        });
        return;
      } catch (err) {
        const pythonProbe = await probeLocalPythonMl();
        const remoteError = err instanceof Error ? err.message : 'Connection failed.';
        res.status(200).json({
          status: 'model_unavailable',
          model_loaded: false,
          model_name: null,
          model_error: buildUnavailableReason({
            remoteUrl,
            remoteError,
            pythonProbe,
            modelArtifactPresent,
          }),
          artifact_file: 'best_rwh_model.joblib',
          expected_features: MODEL_FEATURES,
          target: TARGET_NAME,
          execution_mode: 'remote_python_unreachable',
          artifacts_available: {
            best_rwh_model: modelArtifactPresent,
            random_forest_rwh_model: rfModelPresent,
            model_comparison_results: comparisonCsvPresent,
            best_model_test_predictions: testPredCsvPresent,
          },
          diagnostics: {
            runtime: 'google_ai_studio_nodejs',
            python_version: pythonProbe.pythonVersion,
            python_ml_ready: pythonProbe.pythonMlReady,
            missing_python_modules: pythonProbe.missingModules,
            model_artifact_present: modelArtifactPresent,
            remote_backend_configured: true,
            remote_backend_reachable: false,
          },
        });
        return;
      }
    }

    const pythonProbe = await probeLocalPythonMl();

    if (pythonProbe.pythonMlReady && modelArtifactPresent && fs.existsSync(PREDICT_CLI_PATH)) {
      try {
        const cliHealth = await runLocalPythonCli('health');
        res.status(200).json({
          ...cliHealth,
          execution_mode: 'local_python_bridge',
          diagnostics: {
            runtime: 'nodejs_with_local_python_ml',
            python_version: pythonProbe.pythonVersion,
            python_ml_ready: true,
            missing_python_modules: [],
            model_artifact_present: true,
            remote_backend_configured: false,
            remote_backend_reachable: false,
          },
        });
        return;
      } catch {
        // Fall through to honest unavailable report below
      }
    }

    res.status(200).json({
      status: 'model_unavailable',
      model_loaded: false,
      model_name: null,
      model_error: buildUnavailableReason({
        remoteUrl: null,
        pythonProbe,
        modelArtifactPresent,
      }),
      artifact_file: 'best_rwh_model.joblib',
      expected_features: MODEL_FEATURES,
      target: TARGET_NAME,
      execution_mode: 'unavailable_in_nodejs_runtime',
      artifacts_available: {
        best_rwh_model: modelArtifactPresent,
        random_forest_rwh_model: rfModelPresent,
        model_comparison_results: comparisonCsvPresent,
        best_model_test_predictions: testPredCsvPresent,
      },
      diagnostics: {
        runtime: 'google_ai_studio_nodejs',
        python_version: pythonProbe.pythonVersion,
        python_ml_ready: pythonProbe.pythonMlReady,
        missing_python_modules: pythonProbe.missingModules,
        model_artifact_present: modelArtifactPresent,
        remote_backend_configured: false,
        remote_backend_reachable: false,
      },
    });
  });

  app.post('/api/predict', async (req: Request, res: Response) => {
    const validated = validatePredictPayload(req.body);
    if (!validated.ok) {
      res.status(422).json({ detail: validated.error });
      return;
    }

    const remoteUrl = getConfiguredRemoteBackendUrl();
    if (remoteUrl) {
      try {
        const remote = await proxyRemoteJson(remoteUrl, '/api/predict', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(validated.data),
        });
        res.status(remote.status).json(remote.body);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach remote Python backend.';
        res.status(503).json({
          detail: `Remote Python prediction backend (PYTHON_BACKEND_URL) could not be reached: ${msg}`,
        });
        return;
      }
    }

    const pythonProbe = await probeLocalPythonMl();
    const modelArtifactPresent = fs.existsSync(BEST_MODEL_PATH);

    if (pythonProbe.pythonMlReady && modelArtifactPresent && fs.existsSync(PREDICT_CLI_PATH)) {
      try {
        const prediction = await runLocalPythonCli('predict', validated.data);
        if (typeof prediction.error === 'string') {
          res.status(500).json({ detail: prediction.error });
          return;
        }
        res.status(200).json(prediction);
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Local Python execution failed.';
        res.status(500).json({ detail: `Model execution error: ${msg}` });
        return;
      }
    }

    res.status(503).json({
      detail: buildUnavailableReason({
        remoteUrl: null,
        pythonProbe,
        modelArtifactPresent,
      }),
    });
  });

  app.get('/api/model-info', async (_req: Request, res: Response) => {
    const remoteUrl = getConfiguredRemoteBackendUrl();
    if (remoteUrl) {
      try {
        const remote = await proxyRemoteJson(remoteUrl, '/api/model-info', { method: 'GET' });
        res.status(remote.status).json(remote.body);
        return;
      } catch {
        // Fall through to local artifact inspection if remote unreachable
      }
    }

    const pythonProbe = await probeLocalPythonMl();
    const modelArtifactPresent = fs.existsSync(BEST_MODEL_PATH);

    if (pythonProbe.pythonMlReady && modelArtifactPresent && fs.existsSync(PREDICT_CLI_PATH)) {
      try {
        const cliInfo = await runLocalPythonCli('model-info');
        res.status(200).json(cliInfo);
        return;
      } catch {
        // Fall through
      }
    }

    const comparison = readCsvFile(COMPARISON_CSV_PATH);
    const testPreds = readCsvFile(TEST_PREDICTIONS_CSV_PATH, 20);

    res.status(200).json({
      model_loaded: false,
      model_name: null,
      model_error: buildUnavailableReason({
        remoteUrl,
        remoteError: remoteUrl ? 'Remote Python backend did not respond.' : null,
        pythonProbe,
        modelArtifactPresent,
      }),
      artifact_file: 'best_rwh_model.joblib',
      expected_features: MODEL_FEATURES,
      model_feature_names_in: null,
      model_parameters: null,
      target: TARGET_NAME,
      comparison_available: comparison.rows.length > 0,
      comparison_results: comparison.rows,
      test_predictions_available: testPreds.totalCount > 0,
      test_predictions_count: testPreds.totalCount,
      test_predictions_sample: testPreds.rows,
    });
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
