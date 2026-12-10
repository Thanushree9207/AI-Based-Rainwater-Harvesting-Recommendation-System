import { BackendPredictRequest, BuildingRecord, FeatureName } from '../types/rwh';

export const MODEL_FEATURES: FeatureName[] = [
  'roof_area_m2',
  'annual_rainfall_mm',
  'runoff_coefficient',
  'collection_efficiency',
  'storage_capacity_m3',
];

export const FEATURE_LABELS: Record<FeatureName, string> = {
  roof_area_m2: 'Size of your rooftop (m²)',
  annual_rainfall_mm: 'Average yearly rainfall (mm)',
  runoff_coefficient: 'Roof water runoff factor',
  collection_efficiency: 'Water collection efficiency',
  storage_capacity_m3: 'Available tank capacity (m³)',
};

export const TECHNICAL_FEATURE_LABELS: Record<FeatureName, string> = {
  roof_area_m2: 'roof_area_m2',
  annual_rainfall_mm: 'annual_rainfall_mm',
  runoff_coefficient: 'runoff_coefficient',
  collection_efficiency: 'collection_efficiency',
  storage_capacity_m3: 'storage_capacity_m3',
};

// Reference metrics preserved verbatim from uploaded model_evaluation_report_f89fd310.txt
export const REFERENCE_REPORT_METRICS = {
  sourceFile: 'model_evaluation_report_f89fd310.txt',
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

interface TreeNode {
  leafValue?: number;
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
}

export interface TrainedRandomForestMetrics {
  algorithm: string;
  nEstimators: number;
  maxDepth: number;
  trainingRows: number;
  testRows: number;
  maeM3Year: number;
  rmseM3Year: number;
  r2: number;
  trainedAtMs: number;
}

interface SamplePoint {
  features: [number, number, number, number, number];
  target: number;
}

// Deterministic Mulberry32 PRNG (seed = 42)
function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildDecisionTree(
  samples: SamplePoint[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  maxFeatures: number,
  rng: () => number
): TreeNode {
  const n = indices.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += samples[indices[i]].target;
  }
  const mean = sum / n;

  if (depth >= maxDepth || n < minSamplesLeaf * 2) {
    return { leafValue: mean };
  }

  // Check if all targets are virtually identical
  let allSame = true;
  const firstTarget = samples[indices[0]].target;
  for (let i = 1; i < n; i += 1) {
    if (Math.abs(samples[indices[i]].target - firstTarget) > 1e-6) {
      allSame = false;
      break;
    }
  }
  if (allSame) {
    return { leafValue: mean };
  }

  // Sample candidate feature indices without replacement
  const featureOrder = [0, 1, 2, 3, 4];
  for (let i = featureOrder.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = featureOrder[i];
    featureOrder[i] = featureOrder[j];
    featureOrder[j] = tmp;
  }
  const candidateFeatures = featureOrder.slice(0, maxFeatures);

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestScore = -Infinity; // Maximizing (leftSum^2 / leftN + rightSum^2 / rightN)

  const totalSum = sum;
  const baseScore = (totalSum * totalSum) / n;

  // Use sorted threshold scanning (fast quantile-sampled splits for large nodes, exact for small nodes)
  for (let fIdx = 0; fIdx < candidateFeatures.length; fIdx += 1) {
    const f = candidateFeatures[fIdx];
    const sorted = [...indices].sort(
      (a, b) => samples[a].features[f] - samples[b].features[f]
    );

    let leftSum = 0;
    const step = n > 90 ? Math.max(1, Math.floor(n / 24)) : 1;

    if (step === 1) {
      for (let i = 0; i < n - 1; i += 1) {
        const idx = sorted[i];
        leftSum += samples[idx].target;
        const leftCount = i + 1;
        const rightCount = n - leftCount;
        if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;

        const val = samples[idx].features[f];
        const nextVal = samples[sorted[i + 1]].features[f];
        if (val === nextVal) continue;

        const rightSum = totalSum - leftSum;
        const score = (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount;
        if (score > bestScore) {
          bestScore = score;
          bestFeature = f;
          bestThreshold = (val + nextVal) * 0.5;
        }
      }
    } else {
      // Prefix sums for O(1) evaluation at candidate split points
      const prefix = new Float64Array(n);
      let acc = 0;
      for (let i = 0; i < n; i += 1) {
        acc += samples[sorted[i]].target;
        prefix[i] = acc;
      }
      for (let i = minSamplesLeaf - 1; i < n - minSamplesLeaf; i += step) {
        const val = samples[sorted[i]].features[f];
        const nextVal = samples[sorted[i + 1]].features[f];
        if (val === nextVal) continue;

        const leftCount = i + 1;
        const rightCount = n - leftCount;
        const lSum = prefix[i];
        const rSum = totalSum - lSum;
        const score = (lSum * lSum) / leftCount + (rSum * rSum) / rightCount;
        if (score > bestScore) {
          bestScore = score;
          bestFeature = f;
          bestThreshold = (val + nextVal) * 0.5;
        }
      }
    }
  }

  if (bestFeature === -1 || bestScore <= baseScore + 1e-9) {
    return { leafValue: mean };
  }

  const leftIndices: number[] = [];
  const rightIndices: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const idx = indices[i];
    if (samples[idx].features[bestFeature] <= bestThreshold) {
      leftIndices.push(idx);
    } else {
      rightIndices.push(idx);
    }
  }

  if (leftIndices.length < minSamplesLeaf || rightIndices.length < minSamplesLeaf) {
    return { leafValue: mean };
  }

  return {
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildDecisionTree(samples, leftIndices, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rng),
    right: buildDecisionTree(samples, rightIndices, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rng),
  };
}

function predictTree(node: TreeNode, features: [number, number, number, number, number]): number {
  let curr: TreeNode | undefined = node;
  while (curr) {
    if (curr.leafValue !== undefined) {
      return curr.leafValue;
    }
    if (curr.featureIndex === undefined || curr.threshold === undefined) {
      return 0;
    }
    curr = features[curr.featureIndex] <= curr.threshold ? curr.left : curr.right;
  }
  return 0;
}

class BrowserRandomForestRegressor {
  private trees: TreeNode[] = [];
  public metrics: TrainedRandomForestMetrics | null = null;

  public train(records: BuildingRecord[]): TrainedRandomForestMetrics {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const validSamples: SamplePoint[] = [];

    for (const r of records) {
      const f0 = r.roof_area_m2;
      const f1 = r.annual_rainfall_mm;
      const f2 = r.runoff_coefficient;
      const f3 = r.collection_efficiency;
      const f4 = r.storage_capacity_m3;
      const target = r.estimated_annual_harvest_m3;
      if (
        Number.isFinite(f0) &&
        Number.isFinite(f1) &&
        Number.isFinite(f2) &&
        Number.isFinite(f3) &&
        Number.isFinite(f4) &&
        Number.isFinite(target)
      ) {
        validSamples.push({
          features: [f0, f1, f2, f3, f4],
          target,
        });
      }
    }

    if (validSamples.length < 10) {
      throw new Error('Not enough valid dataset records to train Random Forest model.');
    }

    const rng = createSeededRng(42);
    const shuffled = Array.from({ length: validSamples.length }, (_, i) => i);
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = shuffled[i];
      shuffled[i] = shuffled[j];
      shuffled[j] = tmp;
    }

    const splitIdx = Math.floor(shuffled.length * 0.8);
    const trainIndices = shuffled.slice(0, splitIdx);
    const testIndices = shuffled.slice(splitIdx);

    const nEstimators = 45;
    const maxDepth = 12;
    const minSamplesLeaf = 2;
    const maxFeatures = 4;

    const trees: TreeNode[] = [];
    for (let t = 0; t < nEstimators; t += 1) {
      const bootstrapIndices: number[] = new Array(trainIndices.length);
      for (let i = 0; i < trainIndices.length; i += 1) {
        bootstrapIndices[i] = trainIndices[Math.floor(rng() * trainIndices.length)];
      }
      trees.push(
        buildDecisionTree(
          validSamples,
          bootstrapIndices,
          0,
          maxDepth,
          minSamplesLeaf,
          maxFeatures,
          rng
        )
      );
    }
    this.trees = trees;

    // Evaluate held-out 20% test set
    let absErrSum = 0;
    let sqErrSum = 0;
    let targetSum = 0;
    for (const idx of testIndices) {
      targetSum += validSamples[idx].target;
    }
    const targetMean = testIndices.length > 0 ? targetSum / testIndices.length : 0;
    let totalVarianceSum = 0;

    for (const idx of testIndices) {
      const sample = validSamples[idx];
      const pred = this.predictTuple(sample.features);
      const err = pred - sample.target;
      absErrSum += Math.abs(err);
      sqErrSum += err * err;
      const diff = sample.target - targetMean;
      totalVarianceSum += diff * diff;
    }

    const nTest = Math.max(1, testIndices.length);
    const mae = absErrSum / nTest;
    const rmse = Math.sqrt(sqErrSum / nTest);
    const r2 = totalVarianceSum > 0 ? 1 - sqErrSum / totalVarianceSum : 0;
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    this.metrics = {
      algorithm: 'RandomForestRegressor',
      nEstimators,
      maxDepth,
      trainingRows: trainIndices.length,
      testRows: testIndices.length,
      maeM3Year: Number(mae.toFixed(4)),
      rmseM3Year: Number(rmse.toFixed(4)),
      r2: Number(r2.toFixed(6)),
      trainedAtMs: Math.round(t1 - t0),
    };

    return this.metrics;
  }

  public isReady(): boolean {
    return this.trees.length > 0;
  }

  public predictTuple(features: [number, number, number, number, number]): number {
    if (this.trees.length === 0) {
      throw new Error('Random Forest model has not been initialized yet.');
    }
    let sum = 0;
    for (let i = 0; i < this.trees.length; i += 1) {
      sum += predictTree(this.trees[i], features);
    }
    return Math.max(0, sum / this.trees.length);
  }
}

const forestInstance = new BrowserRandomForestRegressor();

export function initRandomForestModel(records: BuildingRecord[]): TrainedRandomForestMetrics | null {
  if (records.length < 10) return null;
  if (forestInstance.isReady()) return forestInstance.metrics;
  return forestInstance.train(records);
}

export function isRandomForestReady(): boolean {
  return forestInstance.isReady();
}

export function getRandomForestMetrics(): TrainedRandomForestMetrics | null {
  return forestInstance.metrics;
}

export function predictWithRandomForest(inputs: BackendPredictRequest): number {
  const features: [number, number, number, number, number] = [
    Number(inputs.roof_area_m2),
    Number(inputs.annual_rainfall_mm),
    Number(inputs.runoff_coefficient),
    Number(inputs.collection_efficiency),
    Number(inputs.storage_capacity_m3),
  ];
  return Number(forestInstance.predictTuple(features).toFixed(2));
}
