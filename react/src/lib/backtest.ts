// Mark Six Reproducible Backtesting & Full-Pipeline Fair-Draw Simulation Engine
// Pure TypeScript module (browser + Node + Vitest compatible, zero side effects).
// Follows frozen protocol in mark-six-backtesting/SKILL.md (SPEC_VERSION = "1.0.0").
import type { Draw } from './analyzer';

export const SPEC_VERSION = '1.0.0';
export const TOTAL_BALLS = 49;
export const MAIN_DRAWN = 6;
export const SHRUNK_EQUIV_M = 50;
export const TIE_EPS = 1e-12;

export type StrategyId = 'uniform_random' | 'fixed_window_freq' | 'recency_decay';

export interface StrategyConfig {
  key: string;
  id: StrategyId;
  label: string;
  params: Record<string, number>;
  window?: number;
  halfLife?: number;
  rosterOrder: number;
}

// Frozen 8-config parameter grid (small locked set; no sweeping half-life 1..300)
export const LOCKED_STRATEGIES: readonly StrategyConfig[] = [
  { key: 'uniform_random', id: 'uniform_random', label: '均勻隨機基準', params: {}, rosterOrder: 0 },
  { key: 'fixed_w30', id: 'fixed_window_freq', label: '固定視窗頻率（近 30 期）', params: { window: 30 }, window: 30, rosterOrder: 1 },
  { key: 'fixed_w60', id: 'fixed_window_freq', label: '固定視窗頻率（近 60 期）', params: { window: 60 }, window: 60, rosterOrder: 2 },
  { key: 'fixed_w120', id: 'fixed_window_freq', label: '固定視窗頻率（近 120 期）', params: { window: 120 }, window: 120, rosterOrder: 3 },
  { key: 'fixed_w250', id: 'fixed_window_freq', label: '固定視窗頻率（近 250 期）', params: { window: 250 }, window: 250, rosterOrder: 4 },
  { key: 'decay_h30', id: 'recency_decay', label: '近期衰減加權（半衰期 30 期）', params: { halfLife: 30 }, halfLife: 30, rosterOrder: 5 },
  { key: 'decay_h60', id: 'recency_decay', label: '近期衰減加權（半衰期 60 期）', params: { halfLife: 60 }, halfLife: 60, rosterOrder: 6 },
  { key: 'decay_h120', id: 'recency_decay', label: '近期衰減加權（半衰期 120 期）', params: { halfLife: 120 }, halfLife: 120, rosterOrder: 7 },
];

export const PRIMARY_K = 7;
export const EXPLORATORY_KS = [10, 15] as const;

// ── Exact Combinatorics & Hypergeometric Distribution ──

export function combBigInt(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  const r = Math.min(k, n - k);
  let res = 1n;
  for (let i = 1; i <= r; i++) {
    res = (res * BigInt(n - r + i)) / BigInt(i);
  }
  return res;
}

export interface HypergeomBenchmark {
  k: number;
  pmf: number[];          // length 7, index h = 0..6
  pmfSum: number;
  mean: number;           // exact 6k / 49
  variance: number;       // exact k * (6/49) * (43/49) * ((49 - k) / 48)
  std: number;
}

export function hypergeomDistribution(k: number): HypergeomBenchmark {
  if (!Number.isInteger(k) || k < 1 || k > TOTAL_BALLS) {
    throw new Error(`Invalid candidate count k=${k}`);
  }
  const denom = combBigInt(TOTAL_BALLS, k);
  const pmf: number[] = [];
  let sum = 0;
  let mean = 0;
  let secondMoment = 0;
  for (let h = 0; h <= MAIN_DRAWN; h++) {
    const ways = combBigInt(MAIN_DRAWN, h) * combBigInt(TOTAL_BALLS - MAIN_DRAWN, k - h);
    const p = Number(ways) / Number(denom);
    pmf.push(p);
    sum += p;
    mean += h * p;
    secondMoment += h * h * p;
  }
  const variance = Math.max(0, secondMoment - mean * mean);
  return {
    k,
    pmf,
    pmfSum: sum,
    mean,
    variance,
    std: Math.sqrt(variance),
  };
}

// Conservative Empirical-Bayes shrunk frequency: (c + m * 6/49) / (n + m)
// NOTE: With uniform (n, m) across all 49 balls, this transformation is strictly order-preserving
// and does NOT change Top-k ranking. Used solely to display conservative frequency estimates.
export function shrunkFrequency(count: number, n: number, m = SHRUNK_EQUIV_M): number {
  const safeN = Math.max(0, n);
  const safeM = Math.max(0, m);
  if (safeN + safeM === 0) return MAIN_DRAWN / TOTAL_BALLS;
  return (count + safeM * (MAIN_DRAWN / TOTAL_BALLS)) / (safeN + safeM);
}

// Proper probability-forecast verification (only if a strategy outputs explicit probabilities)
export interface BrierEvaluation {
  valid: boolean;
  sumCheck: number;
  score: number;
  fairBaseline: number;
  skillVsFair: number; // positive = better (lower Brier) than constant 6/49
}

export function evaluateBrierScore(probs49: number[], actualMain: number[]): BrierEvaluation {
  const fairP = MAIN_DRAWN / TOTAL_BALLS;
  const fairBaseline = fairP * (1 - fairP); // ≈ 0.107455
  if (probs49.length !== TOTAL_BALLS) {
    return { valid: false, sumCheck: NaN, score: NaN, fairBaseline, skillVsFair: NaN };
  }
  let sumCheck = 0;
  let allBounded = true;
  for (let i = 0; i < TOTAL_BALLS; i++) {
    const p = probs49[i];
    if (!Number.isFinite(p) || p < 0 || p > 1) allBounded = false;
    sumCheck += p;
  }
  const valid = allBounded && Math.abs(sumCheck - MAIN_DRAWN) < 1e-6;
  const hitSet = new Set(actualMain);
  let sse = 0;
  for (let i = 0; i < TOTAL_BALLS; i++) {
    const y = hitSet.has(i + 1) ? 1 : 0;
    const diff = probs49[i] - y;
    sse += diff * diff;
  }
  const score = sse / TOTAL_BALLS;
  return { valid, sumCheck, score, fairBaseline, skillVsFair: fairBaseline - score };
}

// ── Deterministic Seeded PRNG & Data Fingerprinting ──

export function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sampleWithoutReplacement(k: number, rng: () => number, poolSize = TOTAL_BALLS): number[] {
  const arr = Array.from({ length: poolSize }, (_, i) => i + 1);
  for (let i = 0; i < k; i++) {
    const j = i + Math.floor(rng() * (poolSize - i));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr.slice(0, k);
}

// Fair HKJC draw: 6 unique main numbers without replacement from 1..49,
// plus 1 special ball sampled uniformly from the remaining 43 balls.
export function sampleFairDraw(drawId: string, date: string, rng: () => number): Draw {
  const seven = sampleWithoutReplacement(MAIN_DRAWN + 1, rng, TOTAL_BALLS);
  const main = seven.slice(0, MAIN_DRAWN).sort((a, b) => a - b);
  const special = seven[MAIN_DRAWN];
  return { draw: drawId, date, main, special };
}

export function computeDataVersion(chronologicalDraws: readonly Draw[]): string {
  const parts = chronologicalDraws.map(d => `${d.draw}:${d.date}:${d.main.join(',')}+${d.special}`).join('|');
  const h1 = fnv1a32(parts).toString(16).padStart(8, '0');
  const h2 = fnv1a32(`${chronologicalDraws.length}:${parts}`).toString(16).padStart(8, '0');
  const first = chronologicalDraws[0]?.draw ?? 'none';
  const last = chronologicalDraws[chronologicalDraws.length - 1]?.draw ?? 'none';
  return `v1-${chronologicalDraws.length}-${first}_${last}-${h1}${h2.slice(0, 4)}`;
}

// ── Data Validation, Chronological Normalization & 3-Way Split ──

export function parseDateDMY(dateStr: string): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateStr.trim());
  if (!m) return null;
  const dd = Number(m[1]);
  const mm = Number(m[2]);
  const yyyy = Number(m[3]);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
  return Date.UTC(yyyy, mm - 1, dd);
}

export function isValidDraw(d: Draw): boolean {
  if (!d || typeof d.draw !== 'string' || typeof d.date !== 'string') return false;
  if (parseDateDMY(d.date) === null) return false;
  if (!Array.isArray(d.main) || d.main.length !== MAIN_DRAWN) return false;
  const seen = new Set<number>();
  for (const n of d.main) {
    if (!Number.isInteger(n) || n < 1 || n > TOTAL_BALLS || seen.has(n)) return false;
    seen.add(n);
  }
  if (!Number.isInteger(d.special) || d.special < 1 || d.special > TOTAL_BALLS || seen.has(d.special)) return false;
  return true;
}

export interface NormalizedDataset {
  draws: Draw[]; // strictly ascending chronological (oldest -> newest)
  totalRaw: number;
  malformedCount: number;
  dataVersion: string;
}

export function normalizeChronological(rawDraws: readonly Draw[]): NormalizedDataset {
  const valid: { d: Draw; ts: number; idx: number }[] = [];
  let malformedCount = 0;
  for (let i = 0; i < rawDraws.length; i++) {
    const d = rawDraws[i];
    if (!isValidDraw(d)) {
      malformedCount++;
      continue;
    }
    const ts = parseDateDMY(d.date)!;
    valid.push({
      d: { draw: d.draw, date: d.date, main: [...d.main].sort((a, b) => a - b), special: d.special },
      ts,
      idx: i,
    });
  }
  valid.sort((a, b) => {
    if (a.ts !== b.ts) return a.ts - b.ts;
    if (a.d.draw !== b.d.draw) return a.d.draw.localeCompare(b.d.draw);
    return b.idx - a.idx;
  });
  const draws = valid.map(x => x.d);
  return {
    draws,
    totalRaw: rawDraws.length,
    malformedCount,
    dataVersion: computeDataVersion(draws),
  };
}

export interface SplitSpan {
  startIdx: number;
  endIdx: number; // exclusive
  count: number;
  startDraw: string;
  endDraw: string;
  startDate: string;
  endDate: string;
}

export interface ChronologicalSplits {
  mode: 'calendar_locked' | 'proportional_synthetic';
  dev: SplitSpan;
  val: SplitSpan;
  test: SplitSpan;
}

function makeSpan(draws: readonly Draw[], startIdx: number, endIdx: number): SplitSpan {
  const count = Math.max(0, endIdx - startIdx);
  return {
    startIdx,
    endIdx,
    count,
    startDraw: count > 0 ? draws[startIdx].draw : '—',
    endDraw: count > 0 ? draws[endIdx - 1].draw : '—',
    startDate: count > 0 ? draws[startIdx].date : '—',
    endDate: count > 0 ? draws[endIdx - 1].date : '—',
  };
}

// Calendar-locked split for real HKJC history (2002-2019 dev / 2020-2023 val / 2024+ test);
// deterministic proportional split (60% dev / 20% val / 20% test) for shorter synthetic datasets.
export function computeSplits(draws: readonly Draw[]): ChronologicalSplits {
  const n = draws.length;
  const valCutoffTs = Date.UTC(2020, 0, 1);
  const testCutoffTs = Date.UTC(2024, 0, 1);

  const valIdx = draws.findIndex(d => (parseDateDMY(d.date) ?? 0) >= valCutoffTs);
  const testIdx = draws.findIndex(d => (parseDateDMY(d.date) ?? 0) >= testCutoffTs);

  if (valIdx >= 250 && testIdx > valIdx + 50 && n - testIdx >= 50) {
    return {
      mode: 'calendar_locked',
      dev: makeSpan(draws, 0, valIdx),
      val: makeSpan(draws, valIdx, testIdx),
      test: makeSpan(draws, testIdx, n),
    };
  }

  const devEnd = Math.max(30, Math.floor(n * 0.6));
  const valEnd = Math.max(devEnd + 1, Math.floor(n * 0.8));
  return {
    mode: 'proportional_synthetic',
    dev: makeSpan(draws, 0, Math.min(devEnd, n)),
    val: makeSpan(draws, Math.min(devEnd, n), Math.min(valEnd, n)),
    test: makeSpan(draws, Math.min(valEnd, n), n),
  };
}

// ── Auditable Pure Functions: Candidate Generation & Scoring ──

export interface TargetDrawMeta {
  draw: string;
  date: string;
}

export interface CandidateRecord {
  targetDraw: string;
  targetDate: string;
  cutoffDraw: string | null;
  cutoffDate: string | null;
  strategyId: StrategyId;
  strategyKey: string;
  strategyLabel: string;
  strategyParams: Record<string, number>;
  k: number;
  candidates: number[];               // sorted ascending (length k)
  rankedOrder: number[];              // priority order before sorting (length k)
  shrunkRates: Record<number, number>; // conservative shrunk frequency (m=50) for reference
  dataVersion: string;
  seed: number;
}

export interface ScoreRecord {
  targetDraw: string;
  targetDate: string;
  actualMain: number[];
  actualSpecial: number;
  mainHits: number;
  matchedMain: number[];
  specialHit: boolean;
}

export interface AuditPair {
  candidate: CandidateRecord;
  score: ScoreRecord;
}

function rankTopK(scores: Float64Array, lastSeenIdx: Int32Array, k: number): number[] {
  const nums = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
  nums.sort((a, b) => {
    const diff = scores[b] - scores[a];
    if (Math.abs(diff) > TIE_EPS) return diff > 0 ? 1 : -1;
    // Tie-break 1: more recently drawn in main (larger lastSeenIdx)
    const recDiff = lastSeenIdx[b] - lastSeenIdx[a];
    if (recDiff !== 0) return recDiff;
    // Tie-break 2: smaller ball number
    return a - b;
  });
  return nums.slice(0, k);
}

// PURE FUNCTION 1: Generates candidates for targetMeta using ONLY historyBefore (chronological ascending).
// Never sees actualDraw or any future draw -> mathematically immune to look-ahead leakage.
export function generateCandidate(
  historyBefore: readonly Draw[],
  targetMeta: TargetDrawMeta,
  config: StrategyConfig,
  k: number,
  seed: number,
  dataVersion: string,
): CandidateRecord {
  const nBefore = historyBefore.length;
  const cutoff = nBefore > 0 ? historyBefore[nBefore - 1] : null;
  const lastSeenIdx = new Int32Array(TOTAL_BALLS + 1).fill(-1);
  const fullCounts = new Int32Array(TOTAL_BALLS + 1);
  for (let i = 0; i < nBefore; i++) {
    const main = historyBefore[i].main;
    for (let j = 0; j < main.length; j++) {
      const b = main[j];
      fullCounts[b]++;
      lastSeenIdx[b] = i;
    }
  }

  let rankedOrder: number[];
  let rateCountSource = fullCounts;
  let rateDenom = nBefore;

  if (config.id === 'uniform_random') {
    const drawSeed = fnv1a32(`${seed}|${config.key}|${k}|${targetMeta.draw}|${targetMeta.date}`);
    rankedOrder = sampleWithoutReplacement(k, mulberry32(drawSeed), TOTAL_BALLS);
  } else if (config.id === 'fixed_window_freq') {
    const w = config.window ?? 60;
    const start = Math.max(0, nBefore - w);
    const scores = new Float64Array(TOTAL_BALLS + 1);
    const winCounts = new Int32Array(TOTAL_BALLS + 1);
    for (let i = start; i < nBefore; i++) {
      const main = historyBefore[i].main;
      for (let j = 0; j < main.length; j++) {
        const b = main[j];
        scores[b] += 1;
        winCounts[b]++;
      }
    }
    rankedOrder = rankTopK(scores, lastSeenIdx, k);
    rateCountSource = winCounts;
    rateDenom = nBefore - start;
  } else {
    // Exponential recency decay: w(age) = 2^(-age / H), age = 0 at nBefore - 1
    const halfLife = config.halfLife ?? 60;
    const decay = Math.pow(0.5, 1 / halfLife);
    const scores = new Float64Array(TOTAL_BALLS + 1);
    for (let i = 0; i < nBefore; i++) {
      for (let b = 1; b <= TOTAL_BALLS; b++) scores[b] *= decay;
      const main = historyBefore[i].main;
      for (let j = 0; j < main.length; j++) {
        scores[main[j]] += 1;
      }
    }
    rankedOrder = rankTopK(scores, lastSeenIdx, k);
  }

  const candidates = [...rankedOrder].sort((a, b) => a - b);
  const shrunkRates: Record<number, number> = {};
  for (const b of candidates) {
    shrunkRates[b] = Number(shrunkFrequency(rateCountSource[b], rateDenom, SHRUNK_EQUIV_M).toFixed(5));
  }

  return {
    targetDraw: targetMeta.draw,
    targetDate: targetMeta.date,
    cutoffDraw: cutoff ? cutoff.draw : null,
    cutoffDate: cutoff ? cutoff.date : null,
    strategyId: config.id,
    strategyKey: config.key,
    strategyLabel: config.label,
    strategyParams: { ...config.params },
    k,
    candidates,
    rankedOrder,
    shrunkRates,
    dataVersion,
    seed,
  };
}

// PURE FUNCTION 2: Scores a pre-generated CandidateRecord against actualDraw.
export function scorePrediction(record: CandidateRecord, actualDraw: Draw): ScoreRecord {
  const actualMain = [...actualDraw.main].sort((a, b) => a - b);
  const actualSet = new Set(actualMain);
  const matchedMain = record.candidates.filter(n => actualSet.has(n));
  return {
    targetDraw: actualDraw.draw,
    targetDate: actualDraw.date,
    actualMain,
    actualSpecial: actualDraw.special,
    mainHits: matchedMain.length,
    matchedMain,
    specialHit: record.candidates.includes(actualDraw.special),
  };
}

// ── Fast Walk-Forward Evaluator (Mathematically Equivalent to Per-Draw generateCandidate) ──

export interface SegmentMetrics {
  draws: number;
  meanMainHits: number;
  variance: number;
  std: number;
  diffVsTheory: number;
  totalExtraHits: number;
  hitCounts: number[];        // length 7 (0..6)
  hitProportions: number[];   // length 7 (0..6)
  specialHits: number;
  specialHitRate: number;
}

export interface StrategyEvaluation {
  config: StrategyConfig;
  val: SegmentMetrics;
  test: SegmentMetrics;
  singleStrategyZ: number;
  singleStrategyUpperP: number;
}

export interface PipelineRunResult {
  k: number;
  theory: HypergeomBenchmark;
  strategies: StrategyEvaluation[];
  winner: StrategyEvaluation;
}

function normalUpperTailP(z: number): number {
  // Abramowitz-Stegun 7.1.26 erfc approximation
  const x = z / Math.SQRT2;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erfcAbs = poly * Math.exp(-ax * ax);
  return x >= 0 ? 0.5 * erfcAbs : 1 - 0.5 * erfcAbs;
}

interface RawAccumulator {
  count: number;
  sum: number;
  sumSq: number;
  hitCounts: number[];
  specialHits: number;
}

function newAcc(): RawAccumulator {
  return { count: 0, sum: 0, sumSq: 0, hitCounts: [0, 0, 0, 0, 0, 0, 0], specialHits: 0 };
}

function finalizeAcc(acc: RawAccumulator, theoryMean: number): SegmentMetrics {
  const n = acc.count;
  const mean = n > 0 ? acc.sum / n : 0;
  const variance = n > 1 ? Math.max(0, (acc.sumSq - (acc.sum * acc.sum) / n) / (n - 1)) : 0;
  const diff = mean - theoryMean;
  return {
    draws: n,
    meanMainHits: mean,
    variance,
    std: Math.sqrt(variance),
    diffVsTheory: diff,
    totalExtraHits: diff * n,
    hitCounts: [...acc.hitCounts],
    hitProportions: acc.hitCounts.map(c => (n > 0 ? c / n : 0)),
    specialHits: acc.specialHits,
    specialHitRate: n > 0 ? acc.specialHits / n : 0,
  };
}

function pickWinnerIndex(valStats: { mean: number; variance: number; rosterOrder: number }[]): number {
  let bestIdx = 0;
  for (let i = 1; i < valStats.length; i++) {
    const a = valStats[i];
    const b = valStats[bestIdx];
    const meanDiff = a.mean - b.mean;
    if (Math.abs(meanDiff) > TIE_EPS) {
      if (meanDiff > 0) bestIdx = i;
      continue;
    }
    const varDiff = b.variance - a.variance; // lower variance wins
    if (Math.abs(varDiff) > TIE_EPS) {
      if (varDiff > 0) bestIdx = i;
      continue;
    }
    if (a.rosterOrder < b.rosterOrder) bestIdx = i;
  }
  return bestIdx;
}

// Fast O(N) walk-forward runner over all 8 locked configs simultaneously.
// Strictly updates rolling state AFTER scoring draw t, guaranteeing zero look-ahead.
export function runWalkForwardPipeline(
  chronologicalDraws: readonly Draw[],
  splits: ChronologicalSplits,
  k: number,
  seed: number,
  strategies: readonly StrategyConfig[] = LOCKED_STRATEGIES,
): PipelineRunResult {
  const theory = hypergeomDistribution(k);
  const n = chronologicalDraws.length;
  const valStart = splits.val.startIdx;
  const testStart = splits.test.startIdx;

  // Rolling state per strategy
  const lastSeenIdx = new Int32Array(TOTAL_BALLS + 1).fill(-1);
  const winStates = new Map<number, Int32Array>();
  const decayStates = new Map<number, { scores: Float64Array; factor: number }>();

  for (const cfg of strategies) {
    if (cfg.id === 'fixed_window_freq' && cfg.window && !winStates.has(cfg.window)) {
      winStates.set(cfg.window, new Int32Array(TOTAL_BALLS + 1));
    }
    if (cfg.id === 'recency_decay' && cfg.halfLife && !decayStates.has(cfg.halfLife)) {
      decayStates.set(cfg.halfLife, {
        scores: new Float64Array(TOTAL_BALLS + 1),
        factor: Math.pow(0.5, 1 / cfg.halfLife),
      });
    }
  }

  const valAccs = strategies.map(() => newAcc());
  const testAccs = strategies.map(() => newAcc());
  const scoreScratch = new Float64Array(TOTAL_BALLS + 1);
  const hitMask = new Uint8Array(TOTAL_BALLS + 1);

  for (let t = 0; t < n; t++) {
    const cur = chronologicalDraws[t];

    // 1) Score draw t using ONLY state accumulated from draws 0 .. t-1
    if (t >= valStart) {
      const targetAccs = t < testStart ? valAccs : testAccs;
      hitMask.fill(0);
      for (let j = 0; j < MAIN_DRAWN; j++) hitMask[cur.main[j]] = 1;

      for (let sIdx = 0; sIdx < strategies.length; sIdx++) {
        const cfg = strategies[sIdx];
        let picked: number[];
        if (cfg.id === 'uniform_random') {
          const drawSeed = fnv1a32(`${seed}|${cfg.key}|${k}|${cur.draw}|${cur.date}`);
          picked = sampleWithoutReplacement(k, mulberry32(drawSeed), TOTAL_BALLS);
        } else if (cfg.id === 'fixed_window_freq') {
          const counts = winStates.get(cfg.window!)!;
          for (let b = 1; b <= TOTAL_BALLS; b++) scoreScratch[b] = counts[b];
          picked = rankTopK(scoreScratch, lastSeenIdx, k);
        } else {
          const st = decayStates.get(cfg.halfLife!)!;
          picked = rankTopK(st.scores, lastSeenIdx, k);
        }

        let hits = 0;
        let spHit = false;
        for (let j = 0; j < k; j++) {
          const b = picked[j];
          if (hitMask[b]) hits++;
          if (b === cur.special) spHit = true;
        }
        const acc = targetAccs[sIdx];
        acc.count++;
        acc.sum += hits;
        acc.sumSq += hits * hits;
        acc.hitCounts[hits]++;
        if (spHit) acc.specialHits++;
      }
    }

    // 2) Update rolling state with draw t (now strictly in the past for t+1)
    for (const [w, counts] of winStates.entries()) {
      for (let j = 0; j < MAIN_DRAWN; j++) counts[cur.main[j]]++;
      if (t >= w) {
        const expired = chronologicalDraws[t - w].main;
        for (let j = 0; j < MAIN_DRAWN; j++) counts[expired[j]]--;
      }
    }
    for (const st of decayStates.values()) {
      const f = st.factor;
      const sc = st.scores;
      for (let b = 1; b <= TOTAL_BALLS; b++) sc[b] *= f;
      for (let j = 0; j < MAIN_DRAWN; j++) sc[cur.main[j]] += 1;
    }
    for (let j = 0; j < MAIN_DRAWN; j++) lastSeenIdx[cur.main[j]] = t;
  }

  const evaluations: StrategyEvaluation[] = strategies.map((cfg, i) => {
    const val = finalizeAcc(valAccs[i], theory.mean);
    const test = finalizeAcc(testAccs[i], theory.mean);
    const se = test.draws > 0 ? theory.std / Math.sqrt(test.draws) : 1;
    const z = se > 0 ? (test.meanMainHits - theory.mean) / se : 0;
    return {
      config: cfg,
      val,
      test,
      singleStrategyZ: z,
      singleStrategyUpperP: normalUpperTailP(z),
    };
  });

  const winnerIdx = pickWinnerIndex(
    evaluations.map(e => ({
      mean: e.val.meanMainHits,
      variance: e.val.variance,
      rosterOrder: e.config.rosterOrder,
    })),
  );

  return {
    k,
    theory,
    strategies: evaluations,
    winner: evaluations[winnerIdx],
  };
}

// ── Layer 2: Full-Pipeline Fair-Draw Null Simulation ──

export interface HistogramBin {
  from: number;
  to: number;
  mid: number;
  count: number;
  proportion: number;
}

export interface NullSimulationSummary {
  simulations: number;
  seed: number;
  mean: number;
  std: number;
  min: number;
  p05: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  max: number;
  realValue: number;
  empiricalPValue: number; // (1 + count(sim >= real)) / (S + 1)
  percentileRank: number;  // 0..100
  histogramBins: HistogramBin[];
  strategyWinCounts: Record<string, number>;
}

function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

function buildHistogram(values: number[], binCount = 24): HistogramBin[] {
  if (!values.length) return [];
  let min = values[0];
  let max = values[0];
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const pad = Math.max(1e-6, (max - min) * 0.02);
  const lo = min - pad;
  const hi = max + pad;
  const width = (hi - lo) / binCount;
  const counts = Array.from({ length: binCount }, () => 0);
  for (const v of values) {
    const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - lo) / width)));
    counts[idx]++;
  }
  return counts.map((c, i) => ({
    from: lo + i * width,
    to: lo + (i + 1) * width,
    mid: lo + (i + 0.5) * width,
    count: c,
    proportion: c / values.length,
  }));
}

export interface PairExplorationSummary {
  totalPairs: number;
  drawsEvaluated: number;
  expectedPerPair: number;
  observedMaxPair: string;
  observedMaxCount: number;
  observedMaxZ: number;
  nullMaxP50: number;
  nullMaxP95: number;
  nullMaxMax: number;
  empiricalPValue: number;
}

export function computeMaxPairStats(draws: readonly Draw[]): { pair: string; count: number; expected: number; z: number } {
  const n = draws.length;
  const counts = new Int32Array(TOTAL_BALLS * TOTAL_BALLS);
  for (let i = 0; i < n; i++) {
    const m = draws[i].main;
    for (let a = 0; a < MAIN_DRAWN - 1; a++) {
      for (let b = a + 1; b < MAIN_DRAWN; b++) {
        const u = m[a] < m[b] ? m[a] : m[b];
        const v = m[a] < m[b] ? m[b] : m[a];
        counts[(u - 1) * TOTAL_BALLS + (v - 1)]++;
      }
    }
  }
  let bestCount = -1;
  let bestU = 1;
  let bestV = 2;
  for (let u = 1; u <= TOTAL_BALLS; u++) {
    for (let v = u + 1; v <= TOTAL_BALLS; v++) {
      const c = counts[(u - 1) * TOTAL_BALLS + (v - 1)];
      if (c > bestCount) {
        bestCount = c;
        bestU = u;
        bestV = v;
      }
    }
  }
  const pPair = (MAIN_DRAWN * (MAIN_DRAWN - 1)) / (TOTAL_BALLS * (TOTAL_BALLS - 1)); // 15 / 1176
  const expected = n * pPair;
  const std = Math.sqrt(n * pPair * (1 - pPair)) || 1;
  return { pair: `${bestU}-${bestV}`, count: bestCount, expected, z: (bestCount - expected) / std };
}

export function runFullPipelineSimulation(
  templateDraws: readonly Draw[],
  splits: ChronologicalSplits,
  k: number,
  realTestMeanHits: number,
  simulations: number,
  seed: number,
  strategies: readonly StrategyConfig[] = LOCKED_STRATEGIES,
  collectPairNull = false,
): { nullSummary: NullSimulationSummary; pairNullMaxCounts?: number[] } {
  const rng = mulberry32(fnv1a32(`full_pipeline_null|${seed}|k=${k}`));
  const n = templateDraws.length;
  const drawMeta = templateDraws.map(d => ({ draw: d.draw, date: d.date }));
  const simValues: number[] = [];
  const winCounts: Record<string, number> = {};
  for (const s of strategies) winCounts[s.key] = 0;
  const pairNullMaxCounts: number[] = [];

  for (let sim = 0; sim < simulations; sim++) {
    const simDraws: Draw[] = [];
    for (let t = 0; t < n; t++) {
      simDraws.push(sampleFairDraw(drawMeta[t].draw, drawMeta[t].date, rng));
    }
    const res = runWalkForwardPipeline(simDraws, splits, k, seed + sim + 1, strategies);
    simValues.push(res.winner.test.meanMainHits);
    winCounts[res.winner.config.key] = (winCounts[res.winner.config.key] || 0) + 1;
    if (collectPairNull) {
      pairNullMaxCounts.push(computeMaxPairStats(simDraws).count);
    }
  }

  const sorted = [...simValues].sort((a, b) => a - b);
  let sum = 0;
  let geReal = 0;
  let ltReal = 0;
  for (const v of simValues) {
    sum += v;
    if (v >= realTestMeanHits - TIE_EPS) geReal++;
    if (v < realTestMeanHits - TIE_EPS) ltReal++;
  }
  const mean = sum / simulations;
  let ss = 0;
  for (const v of simValues) ss += (v - mean) * (v - mean);
  const std = simulations > 1 ? Math.sqrt(ss / (simulations - 1)) : 0;

  return {
    nullSummary: {
      simulations,
      seed,
      mean,
      std,
      min: sorted[0] ?? 0,
      p05: quantile(sorted, 0.05),
      p50: quantile(sorted, 0.5),
      p90: quantile(sorted, 0.9),
      p95: quantile(sorted, 0.95),
      p99: quantile(sorted, 0.99),
      max: sorted[sorted.length - 1] ?? 0,
      realValue: realTestMeanHits,
      empiricalPValue: (1 + geReal) / (simulations + 1),
      percentileRank: (ltReal / simulations) * 100,
      histogramBins: buildHistogram(simValues, 22),
      strategyWinCounts: winCounts,
    },
    pairNullMaxCounts: collectPairNull ? pairNullMaxCounts : undefined,
  };
}

// ── Complete Report Builder (Offline Script / CI Output) ──

export interface EvidenceConclusion {
  verdictCode: 'no_evidence' | 'apparent_deviation_needs_prospective';
  headline: string;
  detail: string;
}

export interface BacktestKReport {
  k: number;
  role: 'primary' | 'exploratory';
  theory: HypergeomBenchmark;
  winner: StrategyEvaluation;
  strategies: StrategyEvaluation[];
  nullSimulation: NullSimulationSummary;
  conclusion: EvidenceConclusion;
  auditSamples: AuditPair[];
}

export interface BacktestReport {
  specVersion: string;
  generatedAt: string;
  dataVersion: string;
  seed: number;
  simulations: number;
  dataset: {
    totalRaw: number;
    totalValid: number;
    malformedCount: number;
    firstDraw: string;
    firstDate: string;
    lastDraw: string;
    lastDate: string;
    splits: ChronologicalSplits;
  };
  primary: BacktestKReport;
  exploratory: BacktestKReport[];
  pairExploration: PairExplorationSummary;
}

export function buildEvidenceConclusion(k: number, winner: StrategyEvaluation, nullSim: NullSimulationSummary): EvidenceConclusion {
  const diff = winner.test.diffVsTheory;
  const sign = diff >= 0 ? '+' : '';
  const extra = winner.test.totalExtraHits;
  const extraSign = extra >= 0 ? '+' : '';
  if (nullSim.empiricalPValue >= 0.05) {
    return {
      verdictCode: 'no_evidence',
      headline: '呢段測試未見優於隨機嘅證據',
      detail: `以 k=${k} 候選評估 ${winner.test.draws} 期鎖定測試期，驗證勝出策略「${winner.config.label}」平均每期命中 ${winner.test.meanMainHits.toFixed(3)} 粒主號（較公平基準 ${(6 * k / 49).toFixed(3)} 差 ${sign}${diff.toFixed(3)} 粒／期，合共約 ${extraSign}${extra.toFixed(1)} 粒命中）。喺 ${nullSim.simulations} 次公平開獎全流程模擬入面，經驗 p 值為 ${nullSim.empiricalPValue.toFixed(3)}（≥ 0.05），屬於公平抽樣加上策略揀選嘅正常波動範圍。`,
    };
  }
  return {
    verdictCode: 'apparent_deviation_needs_prospective',
    headline: '測試段出現表面偏離，但切勿宣稱下期更容易中',
    detail: `以 k=${k} 候選評估 ${winner.test.draws} 期鎖定測試期，「${winner.config.label}」平均每期命中 ${winner.test.meanMainHits.toFixed(3)} 粒主號（較公平基準 ${(6 * k / 49).toFixed(3)} 差 ${sign}${diff.toFixed(3)} 粒／期，經驗 p=${nullSim.empiricalPValue.toFixed(4)}）。但歷史樣本偶然偏離絕唔代表未來更易中獎，必須先凍結參數並等待未參與過今次分析嘅全新期數前瞻驗證。`,
  };
}

export function buildBacktestReport(
  rawDraws: readonly Draw[],
  opts: { seed?: number; simulations?: number; exploratorySimulations?: number; auditSampleCount?: number } = {},
): BacktestReport {
  const seed = opts.seed ?? 20261206;
  const simulations = opts.simulations ?? 500;
  const exploratorySimulations = opts.exploratorySimulations ?? Math.min(200, simulations);
  const auditSampleCount = opts.auditSampleCount ?? 10;

  const norm = normalizeChronological(rawDraws);
  const draws = norm.draws;
  const splits = computeSplits(draws);

  const buildForK = (k: number, role: 'primary' | 'exploratory', sims: number, collectPairNull: boolean) => {
    const run = runWalkForwardPipeline(draws, splits, k, seed);
    const { nullSummary, pairNullMaxCounts } = runFullPipelineSimulation(
      draws,
      splits,
      k,
      run.winner.test.meanMainHits,
      sims,
      seed,
      LOCKED_STRATEGIES,
      collectPairNull,
    );
    const conclusion = buildEvidenceConclusion(k, run.winner, nullSummary);

    // Auditable per-draw outputs for the latest holdout draws using pure generateCandidate + scorePrediction
    const auditSamples: AuditPair[] = [];
    const sampleStart = Math.max(splits.test.startIdx, draws.length - auditSampleCount);
    for (let t = draws.length - 1; t >= sampleStart; t--) {
      const historyBefore = draws.slice(0, t);
      const actual = draws[t];
      const candidate = generateCandidate(
        historyBefore,
        { draw: actual.draw, date: actual.date },
        run.winner.config,
        k,
        seed,
        norm.dataVersion,
      );
      const score = scorePrediction(candidate, actual);
      auditSamples.push({ candidate, score });
    }

    return {
      kReport: {
        k,
        role,
        theory: run.theory,
        winner: run.winner,
        strategies: run.strategies,
        nullSimulation: nullSummary,
        conclusion,
        auditSamples,
      } satisfies BacktestKReport,
      pairNullMaxCounts,
    };
  };

  const primaryRes = buildForK(PRIMARY_K, 'primary', simulations, true);
  const exploratory = EXPLORATORY_KS.map(k => buildForK(k, 'exploratory', exploratorySimulations, false).kReport);

  // Pair multiple-comparison exploration (1,176 pairs)
  const obsPair = computeMaxPairStats(draws);
  const nullPairSorted = [...(primaryRes.pairNullMaxCounts ?? [])].sort((a, b) => a - b);
  const pairGe = nullPairSorted.filter(c => c >= obsPair.count).length;
  const pairExploration: PairExplorationSummary = {
    totalPairs: (TOTAL_BALLS * (TOTAL_BALLS - 1)) / 2,
    drawsEvaluated: draws.length,
    expectedPerPair: obsPair.expected,
    observedMaxPair: obsPair.pair,
    observedMaxCount: obsPair.count,
    observedMaxZ: obsPair.z,
    nullMaxP50: quantile(nullPairSorted, 0.5),
    nullMaxP95: quantile(nullPairSorted, 0.95),
    nullMaxMax: nullPairSorted[nullPairSorted.length - 1] ?? 0,
    empiricalPValue: (1 + pairGe) / (nullPairSorted.length + 1),
  };

  return {
    specVersion: SPEC_VERSION,
    generatedAt: new Date().toISOString(),
    dataVersion: norm.dataVersion,
    seed,
    simulations,
    dataset: {
      totalRaw: norm.totalRaw,
      totalValid: draws.length,
      malformedCount: norm.malformedCount,
      firstDraw: draws[0]?.draw ?? '—',
      firstDate: draws[0]?.date ?? '—',
      lastDraw: draws[draws.length - 1]?.draw ?? '—',
      lastDate: draws[draws.length - 1]?.date ?? '—',
      splits,
    },
    primary: primaryRes.kReport,
    exploratory,
    pairExploration,
  };
}
