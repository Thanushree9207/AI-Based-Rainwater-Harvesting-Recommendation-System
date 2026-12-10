import { BuildingRecord, FeatureName, PredictionInputs, PredictionResult } from '../types/rwh';

export const MODEL_FEATURES: FeatureName[] = [
  'roof_area_m2',
  'annual_rainfall_mm',
  'runoff_coefficient',
  'collection_efficiency',
  'storage_capacity_m3',
];

export const FEATURE_LABELS: Record<FeatureName, string> = {
  roof_area_m2: 'Roof Area (m²)',
  annual_rainfall_mm: 'Annual Rainfall (mm)',
  runoff_coefficient: 'Runoff Coefficient',
  collection_efficiency: 'Collection Efficiency',
  storage_capacity_m3: 'Storage Capacity (m³)',
};

export const REPORT_METRICS = {
  algorithm: 'RandomForestRegressor',
  nEstimators: 400,
  maxDepth: 16,
  minSamplesLeaf: 1,
  randomState: 42,
  trainingRows: 1440,
  testRows: 360,
  splitRatio: '80:20',
  maeM3Year: 70.887,
  rmseM3Year: 115.2649,
  r2: 0.974502,
  generatedDate: '08 December 2026',
};

export interface SamplePredictionCase {
  label: string;
  inputs: PredictionInputs;
  reportPredictedM3: number;
}

export const SAMPLE_TEST_CASES: SamplePredictionCase[] = [
  {
    label: 'Case 1 · Standard Academic Roof',
    inputs: {
      roof_area_m2: 1200,
      annual_rainfall_mm: 950,
      runoff_coefficient: 0.82,
      collection_efficiency: 0.88,
      storage_capacity_m3: 60,
      daily_nonpotable_demand_m3: 8,
    },
    reportPredictedM3: 841.44,
  },
  {
    label: 'Case 2 · Large Auditorium / Lab',
    inputs: {
      roof_area_m2: 2800,
      annual_rainfall_mm: 1050,
      runoff_coefficient: 0.86,
      collection_efficiency: 0.91,
      storage_capacity_m3: 150,
      daily_nonpotable_demand_m3: 18,
    },
    reportPredictedM3: 2159.71,
  },
  {
    label: 'Case 3 · Compact Utility Block',
    inputs: {
      roof_area_m2: 650,
      annual_rainfall_mm: 820,
      runoff_coefficient: 0.78,
      collection_efficiency: 0.80,
      storage_capacity_m3: 25,
      daily_nonpotable_demand_m3: 4,
    },
    reportPredictedM3: 327.98,
  },
  {
    label: 'Case 4 · High-Catchment Hostel',
    inputs: {
      roof_area_m2: 1850,
      annual_rainfall_mm: 1180,
      runoff_coefficient: 0.87,
      collection_efficiency: 0.89,
      storage_capacity_m3: 110,
      daily_nonpotable_demand_m3: 14,
    },
    reportPredictedM3: 1638.79,
  },
  {
    label: 'Case 5 · High-Rainfall Innovation Hub',
    inputs: {
      roof_area_m2: 950,
      annual_rainfall_mm: 1420,
      runoff_coefficient: 0.91,
      collection_efficiency: 0.92,
      storage_capacity_m3: 75,
      daily_nonpotable_demand_m3: 9,
    },
    reportPredictedM3: 1010.0,
  },
];

interface TreeNode {
  isLeaf: boolean;
  value: number;
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

export interface TrainedRandomForest {
  trees: TreeNode[];
  featureImportances: Record<FeatureName, number>;
  trainingTimeMs: number;
  trainingRows: number;
  testRows: number;
  inBrowserTestMetrics: {
    mae: number;
    rmse: number;
    r2: number;
  };
}

// Deterministic Mulberry32 PRNG (seeded with 42 to match report reproducibility)
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCartTree(
  X: Float64Array[],
  y: Float64Array,
  indices: Int32Array,
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  importances: Float64Array
): TreeNode {
  const n = indices.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += y[indices[i]];
  }
  const mean = sum / n;

  if (depth >= maxDepth || n <= minSamplesLeaf * 2) {
    return { isLeaf: true, value: mean };
  }

  // Check if all targets are virtually identical
  let sumSq = 0;
  for (let i = 0; i < n; i += 1) {
    const diff = y[indices[i]] - mean;
    sumSq += diff * diff;
  }
  if (sumSq < 1e-7) {
    return { isLeaf: true, value: mean };
  }

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestScore = -Infinity; // Maximize (leftSum^2 / leftCount + rightSum^2 / rightCount)
  let bestImpurityDecrease = 0;

  const numFeatures = X.length;
  const maxBins = 48;

  for (let f = 0; f < numFeatures; f += 1) {
    const col = X[f];
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < n; i += 1) {
      const v = col[indices[i]];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    if (maxVal - minVal <= 1e-12) continue;

    if (n <= 64) {
      // Exact split search on small nodes
      const pairs = new Array<{ x: number; y: number }>(n);
      for (let i = 0; i < n; i += 1) {
        const idx = indices[i];
        pairs[i] = { x: col[idx], y: y[idx] };
      }
      pairs.sort((a, b) => a.x - b.x);

      let leftSum = 0;
      for (let i = 0; i < n - 1; i += 1) {
        leftSum += pairs[i].y;
        const leftCount = i + 1;
        const rightCount = n - leftCount;
        if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;
        if (pairs[i + 1].x - pairs[i].x <= 1e-12) continue;

        const rightSum = sum - leftSum;
        const score = (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount;
        if (score > bestScore) {
          bestScore = score;
          bestFeature = f;
          bestThreshold = 0.5 * (pairs[i].x + pairs[i + 1].x);
          bestImpurityDecrease = score - (sum * sum) / n;
        }
      }
    } else {
      // Fast histogram split approximation for large nodes
      const binCounts = new Int32Array(maxBins);
      const binSums = new Float64Array(maxBins);
      const scale = (maxBins - 1) / (maxVal - minVal);

      for (let i = 0; i < n; i += 1) {
        const idx = indices[i];
        const b = Math.min(maxBins - 1, Math.max(0, Math.floor((col[idx] - minVal) * scale)));
        binCounts[b] += 1;
        binSums[b] += y[idx];
      }

      let leftCount = 0;
      let leftSum = 0;
      const step = (maxVal - minVal) / (maxBins - 1);

      for (let b = 0; b < maxBins - 1; b += 1) {
        leftCount += binCounts[b];
        leftSum += binSums[b];
        const rightCount = n - leftCount;
        if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;
        const rightSum = sum - leftSum;
        const score = (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount;
        if (score > bestScore) {
          bestScore = score;
          bestFeature = f;
          bestThreshold = minVal + (b + 1) * step;
          bestImpurityDecrease = score - (sum * sum) / n;
        }
      }
    }
  }

  if (bestFeature === -1 || bestImpurityDecrease <= 1e-9) {
    return { isLeaf: true, value: mean };
  }

  const col = X[bestFeature];
  let leftLen = 0;
  for (let i = 0; i < n; i += 1) {
    if (col[indices[i]] <= bestThreshold) leftLen += 1;
  }

  if (leftLen < minSamplesLeaf || n - leftLen < minSamplesLeaf) {
    return { isLeaf: true, value: mean };
  }

  const leftIndices = new Int32Array(leftLen);
  const rightIndices = new Int32Array(n - leftLen);
  let li = 0;
  let ri = 0;
  for (let i = 0; i < n; i += 1) {
    const idx = indices[i];
    if (col[idx] <= bestThreshold) {
      leftIndices[li++] = idx;
    } else {
      rightIndices[ri++] = idx;
    }
  }

  importances[bestFeature] += bestImpurityDecrease;

  return {
    isLeaf: false,
    value: mean,
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildCartTree(X, y, leftIndices, depth + 1, maxDepth, minSamplesLeaf, importances),
    right: buildCartTree(X, y, rightIndices, depth + 1, maxDepth, minSamplesLeaf, importances),
  };
}

function predictSingleTree(node: TreeNode, features: number[]): number {
  let curr = node;
  while (!curr.isLeaf) {
    const idx = curr.featureIndex!;
    const thresh = curr.threshold!;
    curr = features[idx] <= thresh ? curr.left! : curr.right!;
  }
  return curr.value;
}

export function trainInBrowserRandomForest(
  records: BuildingRecord[],
  options: { nEstimators?: number; maxDepth?: number; minSamplesLeaf?: number; seed?: number } = {}
): TrainedRandomForest {
  const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const nEstimators = options.nEstimators ?? 80;
  const maxDepth = options.maxDepth ?? 16;
  const minSamplesLeaf = options.minSamplesLeaf ?? 1;
  const rng = createSeededRng(options.seed ?? 42);

  // Filter complete rows for training without mutating original records
  const validRows = records.filter(
    (r) =>
      Number.isFinite(r.roof_area_m2) &&
      Number.isFinite(r.annual_rainfall_mm) &&
      Number.isFinite(r.runoff_coefficient) &&
      Number.isFinite(r.collection_efficiency) &&
      Number.isFinite(r.storage_capacity_m3) &&
      Number.isFinite(r.estimated_annual_harvest_m3)
  );

  // Deterministic 80:20 shuffle split
  const shuffledIndices = Array.from({ length: validRows.length }, (_, i) => i);
  for (let i = shuffledIndices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffledIndices[i];
    shuffledIndices[i] = shuffledIndices[j];
    shuffledIndices[j] = tmp;
  }

  const trainCount = Math.round(validRows.length * 0.8);
  const trainRows = shuffledIndices.slice(0, trainCount).map((i) => validRows[i]);
  const testRows = shuffledIndices.slice(trainCount).map((i) => validRows[i]);

  const X: Float64Array[] = MODEL_FEATURES.map(() => new Float64Array(trainRows.length));
  const y = new Float64Array(trainRows.length);

  for (let i = 0; i < trainRows.length; i += 1) {
    const row = trainRows[i];
    X[0][i] = row.roof_area_m2;
    X[1][i] = row.annual_rainfall_mm;
    X[2][i] = row.runoff_coefficient;
    X[3][i] = row.collection_efficiency;
    X[4][i] = row.storage_capacity_m3;
    y[i] = row.estimated_annual_harvest_m3;
  }

  const trees: TreeNode[] = [];
  const rawImportances = new Float64Array(MODEL_FEATURES.length);

  for (let t = 0; t < nEstimators; t += 1) {
    const bootstrapIndices = new Int32Array(trainRows.length);
    for (let i = 0; i < trainRows.length; i += 1) {
      bootstrapIndices[i] = Math.floor(rng() * trainRows.length);
    }
    const tree = buildCartTree(X, y, bootstrapIndices, 0, maxDepth, minSamplesLeaf, rawImportances);
    trees.push(tree);
  }

  // Evaluate on held-out 20% test split
  let absErrSum = 0;
  let sqErrSum = 0;
  let yMean = 0;
  for (const r of testRows) yMean += r.estimated_annual_harvest_m3;
  yMean /= Math.max(1, testRows.length);
  let totalVar = 0;

  for (const r of testRows) {
    const feats = [
      r.roof_area_m2,
      r.annual_rainfall_mm,
      r.runoff_coefficient,
      r.collection_efficiency,
      r.storage_capacity_m3,
    ];
    let predSum = 0;
    for (let t = 0; t < trees.length; t += 1) {
      predSum += predictSingleTree(trees[t], feats);
    }
    const pred = predSum / trees.length;
    const err = pred - r.estimated_annual_harvest_m3;
    absErrSum += Math.abs(err);
    sqErrSum += err * err;
    const dev = r.estimated_annual_harvest_m3 - yMean;
    totalVar += dev * dev;
  }

  const totalImp = rawImportances.reduce((acc, v) => acc + v, 0) || 1;
  const featureImportances = {
    roof_area_m2: rawImportances[0] / totalImp,
    annual_rainfall_mm: rawImportances[1] / totalImp,
    runoff_coefficient: rawImportances[2] / totalImp,
    collection_efficiency: rawImportances[3] / totalImp,
    storage_capacity_m3: rawImportances[4] / totalImp,
  };

  const end = typeof performance !== 'undefined' ? performance.now() : Date.now();

  return {
    trees,
    featureImportances,
    trainingTimeMs: Math.round(end - start),
    trainingRows: trainRows.length,
    testRows: testRows.length,
    inBrowserTestMetrics: {
      mae: absErrSum / Math.max(1, testRows.length),
      rmse: Math.sqrt(sqErrSum / Math.max(1, testRows.length)),
      r2: totalVar > 0 ? 1 - sqErrSum / totalVar : 0,
    },
  };
}

export function validatePredictionInputs(inputs: PredictionInputs): string[] {
  const errors: string[] = [];
  if (!Number.isFinite(inputs.roof_area_m2) || inputs.roof_area_m2 <= 0 || inputs.roof_area_m2 > 100000) {
    errors.push('Roof area must be a finite number between 1 and 100,000 m².');
  }
  if (!Number.isFinite(inputs.annual_rainfall_mm) || inputs.annual_rainfall_mm <= 0 || inputs.annual_rainfall_mm > 10000) {
    errors.push('Annual rainfall must be a finite number between 1 and 10,000 mm.');
  }
  if (!Number.isFinite(inputs.runoff_coefficient) || inputs.runoff_coefficient < 0.05 || inputs.runoff_coefficient > 1.0) {
    errors.push('Runoff coefficient must be between 0.05 and 1.00.');
  }
  if (!Number.isFinite(inputs.collection_efficiency) || inputs.collection_efficiency < 0.05 || inputs.collection_efficiency > 1.0) {
    errors.push('Collection efficiency must be between 0.05 and 1.00.');
  }
  if (!Number.isFinite(inputs.storage_capacity_m3) || inputs.storage_capacity_m3 <= 0 || inputs.storage_capacity_m3 > 50000) {
    errors.push('Storage capacity must be a finite number between 0.1 and 50,000 m³.');
  }
  if (
    inputs.daily_nonpotable_demand_m3 !== undefined &&
    (!Number.isFinite(inputs.daily_nonpotable_demand_m3) || inputs.daily_nonpotable_demand_m3 < 0 || inputs.daily_nonpotable_demand_m3 > 5000)
  ) {
    errors.push('Daily non-potable demand must be between 0 and 5,000 m³/day.');
  }
  return errors;
}

export function predictWithRandomForest(
  forest: TrainedRandomForest,
  inputs: PredictionInputs
): PredictionResult {
  const feats = [
    inputs.roof_area_m2,
    inputs.annual_rainfall_mm,
    inputs.runoff_coefficient,
    inputs.collection_efficiency,
    inputs.storage_capacity_m3,
  ];

  const treePreds = forest.trees.map((tree) => predictSingleTree(tree, feats));
  const meanPred = treePreds.reduce((a, b) => a + b, 0) / treePreds.length;
  const variance =
    treePreds.reduce((acc, p) => acc + (p - meanPred) * (p - meanPred), 0) / treePreds.length;
  const treeStdDevM3 = Math.sqrt(variance);

  const formulaAnnualHarvestM3 =
    (inputs.roof_area_m2 *
      inputs.annual_rainfall_mm *
      inputs.runoff_coefficient *
      inputs.collection_efficiency) /
    1000;

  const differenceM3 = meanPred - formulaAnnualHarvestM3;
  const differencePct = formulaAnnualHarvestM3 > 0 ? (differenceM3 / formulaAnnualHarvestM3) * 100 : 0;

  const annualStorageTurnoverLimitM3 = inputs.storage_capacity_m3 * 12;
  const usableAnnualSupplyM3 = Math.min(meanPred, annualStorageTurnoverLimitM3);
  const unusableOverflowM3 = Math.max(meanPred - annualStorageTurnoverLimitM3, 0);
  const storageUtilizationRatio =
    annualStorageTurnoverLimitM3 > 0 ? meanPred / annualStorageTurnoverLimitM3 : 0;

  let estimatedAnnualDemandM3: number | undefined;
  let waterDemandGapM3: number | undefined;
  let demandCoveragePct: number | undefined;

  if (inputs.daily_nonpotable_demand_m3 !== undefined && inputs.daily_nonpotable_demand_m3 > 0) {
    estimatedAnnualDemandM3 = inputs.daily_nonpotable_demand_m3 * 365;
    waterDemandGapM3 = Math.max(estimatedAnnualDemandM3 - usableAnnualSupplyM3, 0);
    demandCoveragePct = (usableAnnualSupplyM3 / estimatedAnnualDemandM3) * 100;
  }

  return {
    predictedAnnualHarvestM3: meanPred,
    formulaAnnualHarvestM3,
    differenceM3,
    differencePct,
    annualStorageTurnoverLimitM3,
    usableAnnualSupplyM3,
    unusableOverflowM3,
    storageUtilizationRatio,
    estimatedAnnualDemandM3,
    waterDemandGapM3,
    demandCoveragePct,
    treeStdDevM3,
    featureImportances: forest.featureImportances,
    trainingTimeMs: forest.trainingTimeMs,
  };
}
