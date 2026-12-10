import { BackendPredictRequest, BuildingRecord, FeatureName } from '../types/rwh';

export const GBR_MODEL_FEATURES: FeatureName[] = [
  'roof_area_m2',
  'annual_rainfall_mm',
  'runoff_coefficient',
  'collection_efficiency',
  'storage_capacity_m3',
];

interface GbrTreeNode {
  leafValue?: number;
  featureIndex?: number;
  threshold?: number;
  left?: GbrTreeNode;
  right?: GbrTreeNode;
}

export interface TrainedGradientBoostingMetrics {
  algorithm: string;
  nEstimators: number;
  learningRate: number;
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

// Deterministic Mulberry32 PRNG (seed = 42 for identical 80:20 train/test split)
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

function buildResidualTree(
  samples: SamplePoint[],
  residuals: Float64Array,
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number
): GbrTreeNode {
  const n = indices.length;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    sum += residuals[indices[i]];
  }
  const mean = sum / n;

  if (depth >= maxDepth || n < minSamplesLeaf * 2) {
    return { leafValue: mean };
  }

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestScore = -Infinity;
  const totalSum = sum;
  const baseScore = (totalSum * totalSum) / n;

  // Evaluate all 5 features at each node (standard GradientBoostingRegressor split search)
  for (let f = 0; f < 5; f += 1) {
    const sorted = [...indices].sort(
      (a, b) => samples[a].features[f] - samples[b].features[f]
    );

    const step = n > 120 ? Math.max(1, Math.floor(n / 48)) : 1;

    if (step === 1) {
      let leftSum = 0;
      for (let i = 0; i < n - 1; i += 1) {
        const idx = sorted[i];
        leftSum += residuals[idx];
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
      const prefix = new Float64Array(n);
      let acc = 0;
      for (let i = 0; i < n; i += 1) {
        acc += residuals[sorted[i]];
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
    left: buildResidualTree(samples, residuals, leftIndices, depth + 1, maxDepth, minSamplesLeaf),
    right: buildResidualTree(samples, residuals, rightIndices, depth + 1, maxDepth, minSamplesLeaf),
  };
}

function predictResidualTree(
  node: GbrTreeNode,
  features: [number, number, number, number, number]
): number {
  let curr: GbrTreeNode | undefined = node;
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

class BrowserGradientBoostingRegressor {
  private initPrediction = 0;
  private learningRate = 0.08;
  private trees: GbrTreeNode[] = [];
  public metrics: TrainedGradientBoostingMetrics | null = null;

  public train(records: BuildingRecord[]): TrainedGradientBoostingMetrics {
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
      throw new Error('Not enough valid dataset records to train Gradient Boosting model.');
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

    const nEstimators = 120;
    const learningRate = 0.08;
    const maxDepth = 4;
    const minSamplesLeaf = 3;

    // Initial prediction F_0 = mean of training targets
    let trainSum = 0;
    for (const idx of trainIndices) {
      trainSum += validSamples[idx].target;
    }
    const f0 = trainSum / trainIndices.length;
    this.initPrediction = f0;
    this.learningRate = learningRate;

    const currentPreds = new Float64Array(validSamples.length);
    const residuals = new Float64Array(validSamples.length);
    for (const idx of trainIndices) {
      currentPreds[idx] = f0;
    }

    const trees: GbrTreeNode[] = [];
    for (let m = 0; m < nEstimators; m += 1) {
      for (let i = 0; i < trainIndices.length; i += 1) {
        const idx = trainIndices[i];
        residuals[idx] = validSamples[idx].target - currentPreds[idx];
      }

      const tree = buildResidualTree(
        validSamples,
        residuals,
        trainIndices,
        0,
        maxDepth,
        minSamplesLeaf
      );
      trees.push(tree);

      for (let i = 0; i < trainIndices.length; i += 1) {
        const idx = trainIndices[i];
        currentPreds[idx] += learningRate * predictResidualTree(tree, validSamples[idx].features);
      }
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
      algorithm: 'GradientBoostingRegressor',
      nEstimators,
      learningRate,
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
      throw new Error('Gradient Boosting model has not been initialized yet.');
    }
    let total = this.initPrediction;
    for (let i = 0; i < this.trees.length; i += 1) {
      total += this.learningRate * predictResidualTree(this.trees[i], features);
    }
    return Math.max(0, total);
  }
}

const gbrInstance = new BrowserGradientBoostingRegressor();

export function initGradientBoostingModel(
  records: BuildingRecord[]
): TrainedGradientBoostingMetrics | null {
  if (records.length < 10) return null;
  if (gbrInstance.isReady()) return gbrInstance.metrics;
  return gbrInstance.train(records);
}

export function isGradientBoostingReady(): boolean {
  return gbrInstance.isReady();
}

export function getGradientBoostingMetrics(): TrainedGradientBoostingMetrics | null {
  return gbrInstance.metrics;
}

export function predictWithGradientBoosting(inputs: BackendPredictRequest): number {
  const features: [number, number, number, number, number] = [
    Number(inputs.roof_area_m2),
    Number(inputs.annual_rainfall_mm),
    Number(inputs.runoff_coefficient),
    Number(inputs.collection_efficiency),
    Number(inputs.storage_capacity_m3),
  ];
  return Number(gbrInstance.predictTuple(features).toFixed(2));
}
