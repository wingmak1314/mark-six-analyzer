// Offline reproducible backtest & full-pipeline fair-draw null simulator runner.
// Usage (Node 22.6+ / Node 26 native TypeScript): npm run backtest
// Outputs static JSON artifact into react/public/backtest_report.json so homepage loading is never blocked.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Draw } from '../src/lib/analyzer.ts';
import { buildBacktestReport } from '../src/lib/backtest.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const reactDir = resolve(__dirname, '..');
const repoRoot = resolve(reactDir, '..');
const historyPath = resolve(repoRoot, 'history_full.json');
const outPath = resolve(reactDir, 'public', 'backtest_report.json');

const seed = Number(process.env.BACKTEST_SEED ?? 20261206);
const simulations = Number(process.env.BACKTEST_SIMS ?? 500);
const exploratorySimulations = Number(process.env.BACKTEST_EXPLORATORY_SIMS ?? 200);

const t0 = performance.now();
const rawDraws = JSON.parse(readFileSync(historyPath, 'utf8')) as Draw[];
const report = buildBacktestReport(rawDraws, {
  seed,
  simulations,
  exploratorySimulations,
  auditSampleCount: 12,
});

writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
const elapsedMs = Math.round(performance.now() - t0);

const p = report.primary;
console.log(`✅ Backtest report written to ${outPath} in ${elapsedMs}ms`);
console.log(`   Data version: ${report.dataVersion}`);
console.log(`   Splits: dev=${report.dataset.splits.dev.count} (${report.dataset.splits.dev.startDate}..${report.dataset.splits.dev.endDate}) | val=${report.dataset.splits.val.count} (${report.dataset.splits.val.startDate}..${report.dataset.splits.val.endDate}) | test=${report.dataset.splits.test.count} (${report.dataset.splits.test.startDate}..${report.dataset.splits.test.endDate})`);
console.log(`   Primary k=${p.k} winner on val: ${p.winner.config.label} (val=${p.winner.val.meanMainHits.toFixed(4)}, test=${p.winner.test.meanMainHits.toFixed(4)} vs theory=${p.theory.mean.toFixed(4)})`);
console.log(`   Full-pipeline null (S=${p.nullSimulation.simulations}, seed=${p.nullSimulation.seed}): mean=${p.nullSimulation.mean.toFixed(4)}, p95=${p.nullSimulation.p95.toFixed(4)}, empirical p=${p.nullSimulation.empiricalPValue.toFixed(4)}`);
console.log(`   Verdict: ${p.conclusion.headline}`);
console.log(`   Pair max-deviation (1,176 pairs): observed ${report.pairExploration.observedMaxPair}=${report.pairExploration.observedMaxCount} (exp ${report.pairExploration.expectedPerPair.toFixed(1)}), null max p50=${report.pairExploration.nullMaxP50.toFixed(1)}, p95=${report.pairExploration.nullMaxP95.toFixed(1)}, p=${report.pairExploration.empiricalPValue.toFixed(4)}`);
