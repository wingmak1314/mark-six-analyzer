// 可重現回測引擎 — 三類合成數據測試 + 精確超幾何基準 + 防偷睇未來不變量
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Draw } from '../lib/analyzer';
import {
  LOCKED_STRATEGIES,
  hypergeomDistribution,
  shrunkFrequency,
  evaluateBrierScore,
  mulberry32,
  sampleFairDraw,
  normalizeChronological,
  computeSplits,
  generateCandidate,
  scorePrediction,
  runWalkForwardPipeline,
  buildBacktestReport,
} from '../lib/backtest';

const realRawHistory = JSON.parse(
  readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8'),
) as Draw[];

function makeSyntheticDate(index: number): string {
  const base = Date.UTC(2018, 0, 2) + index * 2 * 86400 * 1000;
  const dt = new Date(base);
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = dt.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function generateFairSyntheticHistory(count: number, seed: number): Draw[] {
  const rng = mulberry32(seed);
  const draws: Draw[] = [];
  for (let i = 0; i < count; i++) {
    const drawId = `S${Math.floor(i / 150)}/${String((i % 150) + 1).padStart(3, '0')}`;
    draws.push(sampleFairDraw(drawId, makeSyntheticDate(i), rng));
  }
  return draws;
}

// Weighted sampling without replacement to inject a known ground-truth bias on hotSet
function generateBiasedSyntheticHistory(count: number, hotSet: number[], hotWeight: number, seed: number): Draw[] {
  const rng = mulberry32(seed);
  const hot = new Set(hotSet);
  const draws: Draw[] = [];
  for (let i = 0; i < count; i++) {
    const pool = Array.from({ length: 49 }, (_, idx) => idx + 1);
    const weights = pool.map(n => (hot.has(n) ? hotWeight : 1));
    const chosen: number[] = [];
    for (let pick = 0; pick < 7; pick++) {
      let totalW = 0;
      for (const w of weights) totalW += w;
      let r = rng() * totalW;
      let idx = 0;
      for (let j = 0; j < weights.length; j++) {
        r -= weights[j];
        if (r <= 0) {
          idx = j;
          break;
        }
      }
      chosen.push(pool[idx]);
      pool.splice(idx, 1);
      weights.splice(idx, 1);
    }
    const main = chosen.slice(0, 6).sort((a, b) => a - b);
    const special = chosen[6];
    const drawId = `B${Math.floor(i / 150)}/${String((i % 150) + 1).padStart(3, '0')}`;
    draws.push({ draw: drawId, date: makeSyntheticDate(i), main, special });
  }
  return draws;
}

describe('精確超幾何基準與統計輔助函式', () => {
  it('k = 7, 10, 15 精確超幾何分布：機率總和 = 1，平均值 = 6k/49', () => {
    for (const k of [7, 10, 15]) {
      const dist = hypergeomDistribution(k);
      expect(dist.pmf.length).toBe(7);
      expect(dist.pmfSum).toBeCloseTo(1, 12);
      expect(dist.mean).toBeCloseTo((6 * k) / 49, 12);
      for (const p of dist.pmf) {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
      }
    }
    const d7 = hypergeomDistribution(7);
    expect(d7.mean).toBeCloseTo(42 / 49, 12);
  });

  it('收縮頻率 (c + m·6/49)/(n + m) 在統一 (n, m) 下保序，唔會改變 Top-k 排名', () => {
    const counts = Array.from({ length: 49 }, (_, i) => ((i * 17 + 5) % 41) + 10);
    const rawOrder = counts.map((c, i) => ({ n: i + 1, c })).sort((a, b) => (b.c - a.c) || (a.n - b.n)).map(x => x.n);
    const shrunkOrder = counts
      .map((c, i) => ({ n: i + 1, s: shrunkFrequency(c, 400, 50) }))
      .sort((a, b) => (b.s - a.s) || (a.n - b.n))
      .map(x => x.n);
    expect(shrunkOrder).toEqual(rawOrder);
  });

  it('Brier score 驗證機率總和為 6 且常數 6/49 基準技巧差為 0', () => {
    const fairProbs = Array.from({ length: 49 }, () => 6 / 49);
    const ev = evaluateBrierScore(fairProbs, [1, 2, 3, 4, 5, 6]);
    expect(ev.valid).toBe(true);
    expect(ev.sumCheck).toBeCloseTo(6, 10);
    expect(ev.skillVsFair).toBeCloseTo(0, 10);

    const invalidProbs = Array.from({ length: 49 }, () => 0.2);
    expect(evaluateBrierScore(invalidProbs, [1, 2, 3, 4, 5, 6]).valid).toBe(false);
  });
});

describe('測試類 1：公平合成資料（唔應該長期跑出異常優勢）', () => {
  it('每期公平抽樣產生 6 個不重複主號 + 1 個餘下 43 粒特別號', () => {
    const draws = generateFairSyntheticHistory(100, 12345);
    for (const d of draws) {
      expect(d.main.length).toBe(6);
      expect(new Set(d.main).size).toBe(6);
      expect(d.main.includes(d.special)).toBe(false);
      expect(d.special).toBeGreaterThanOrEqual(1);
      expect(d.special).toBeLessThanOrEqual(49);
    }
  });

  it('快跑 walk-forward 引擎與逐期純函式 generateCandidate + scorePrediction 完全一致', () => {
    const draws = generateFairSyntheticHistory(140, 999);
    const norm = normalizeChronological(draws);
    const splits = computeSplits(norm.draws);
    const seed = 777;
    const fast = runWalkForwardPipeline(norm.draws, splits, 7, seed);

    for (const ev of fast.strategies) {
      let valSum = 0;
      for (let t = splits.val.startIdx; t < splits.test.startIdx; t++) {
        const cand = generateCandidate(norm.draws.slice(0, t), norm.draws[t], ev.config, 7, seed, norm.dataVersion);
        const sc = scorePrediction(cand, norm.draws[t]);
        valSum += sc.mainHits;
      }
      expect(valSum / splits.val.count).toBeCloseTo(ev.val.meanMainHits, 12);

      let testSum = 0;
      for (let t = splits.test.startIdx; t < norm.draws.length; t++) {
        const cand = generateCandidate(norm.draws.slice(0, t), norm.draws[t], ev.config, 7, seed, norm.dataVersion);
        const sc = scorePrediction(cand, norm.draws[t]);
        testSum += sc.mainHits;
      }
      expect(testSum / splits.test.count).toBeCloseTo(ev.test.meanMainHits, 12);
    }
  });

  it('公平合成歷史經全流程模擬後，模擬均值貼近 6k/49 且唔會長期跑出異常優勢', () => {
    const fairDraws = generateFairSyntheticHistory(500, 202601);
    const report = buildBacktestReport(fairDraws, { seed: 202601, simulations: 40, exploratorySimulations: 10 });
    const p = report.primary;
    expect(p.nullSimulation.mean).toBeCloseTo(42 / 49, 1);
    expect(Math.abs(p.winner.test.diffVsTheory)).toBeLessThan(0.25);
    expect(p.nullSimulation.empiricalPValue).toBeGreaterThanOrEqual(0.05);
    expect(p.conclusion.headline).toBe('呢段測試未見優於隨機嘅證據');
  }, 20000);
});

describe('測試類 2：刻意加入已知偏差嘅合成資料（驗證識別能力）', () => {
  it('將 7 粒號碼加權 8 倍後，引擎能明確揀出頻率／衰減策略並顯著超越隨機基準', () => {
    const hotBalls = [7, 14, 21, 28, 35, 42, 49];
    const biasedDraws = generateBiasedSyntheticHistory(450, hotBalls, 8.0, 202602);
    const report = buildBacktestReport(biasedDraws, { seed: 202602, simulations: 40, exploratorySimulations: 10 });
    const p = report.primary;

    // Must select a non-random frequency/decay strategy on validation
    expect(p.winner.config.id).not.toBe('uniform_random');
    // Holdout hits must massively exceed fair baseline 0.857
    expect(p.winner.test.meanMainHits).toBeGreaterThan(2.0);
    // Empirical p-value under full-pipeline fair null must be strictly significant
    expect(p.nullSimulation.empiricalPValue).toBeLessThan(0.05);
    // Even with strong signal, conclusion strictly warns not to claim guaranteed future wins
    expect(p.conclusion.verdictCode).toBe('apparent_deviation_needs_prospective');
    expect(p.conclusion.headline).toContain('切勿宣稱下期更容易中');
  }, 20000);
});

describe('測試類 3：防偷睇未來不變量（改目標期或未來結果，當期候選名單必須完全一樣）', () => {
  it('改動目標期及所有未來期開獎結果，只影響評分，唔會改動任何策略嘅候選名單', () => {
    const norm = normalizeChronological(realRawHistory);
    const draws = norm.draws;
    const t = draws.length - 5; // holdout target draw with 4 future draws after it
    const targetMeta = { draw: draws[t].draw, date: draws[t].date };
    const seed = 20261206;

    // Mutate target draw and all subsequent draws completely
    const mutatedDraws: Draw[] = draws.map((d, idx) => {
      if (idx < t) return d;
      const altMain = [1, 2, 3, 4, 5, 6].map(n => ((n + idx) % 49) + 1).sort((a, b) => a - b);
      const altSp = altMain.includes(49) ? 48 : 49;
      return { ...d, main: altMain, special: altSp };
    });

    for (const cfg of LOCKED_STRATEGIES) {
      const candOrig = generateCandidate(draws.slice(0, t), targetMeta, cfg, 7, seed, norm.dataVersion);
      const candMut = generateCandidate(mutatedDraws.slice(0, t), targetMeta, cfg, 7, seed, norm.dataVersion);

      // Strict bit-for-bit equality on candidate output
      expect(candMut).toEqual(candOrig);
      // Cutoff draw is strictly earlier than target draw
      expect(candOrig.cutoffDraw).toBe(draws[t - 1].draw);
      expect(candOrig.cutoffDraw).not.toBe(targetMeta.draw);

      // Scoring reflects the mutated actual draw
      const scoreOrig = scorePrediction(candOrig, draws[t]);
      const scoreMut = scorePrediction(candMut, mutatedDraws[t]);
      expect(scoreOrig.actualMain).toEqual(draws[t].main);
      expect(scoreMut.actualMain).toEqual(mutatedDraws[t].main);
    }
  });

  it('改動全部鎖定測試期開獎結果，唔會影響驗證期成績同勝出策略選擇', () => {
    const norm = normalizeChronological(realRawHistory);
    const splits = computeSplits(norm.draws);
    const origRun = runWalkForwardPipeline(norm.draws, splits, 7, 20261206);

    const mutatedTestDraws = norm.draws.map((d, idx) =>
      idx >= splits.test.startIdx
        ? { ...d, main: [1, 2, 3, 4, 5, 6], special: 7 }
        : d,
    );
    const mutRun = runWalkForwardPipeline(mutatedTestDraws, splits, 7, 20261206);

    expect(mutRun.winner.config.key).toBe(origRun.winner.config.key);
    for (let i = 0; i < origRun.strategies.length; i++) {
      expect(mutRun.strategies[i].val.meanMainHits).toBe(origRun.strategies[i].val.meanMainHits);
    }
  });
});
