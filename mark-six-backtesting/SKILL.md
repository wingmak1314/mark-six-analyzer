---
name: mark-six-backtesting
description: Project-specific scientific methodology, frozen experimental specification, anti-leakage contract, statistical guardrails, and visualization standards for reproducible Mark Six selection backtesting in wingmak1314/mark-six-analyzer.
---

# Mark Six Reproducible Backtesting Lab — Skill & Frozen Protocol

> Informed by `hypothesis-generation`, `statistical-analysis`, and `scientific-visualization` standards (K-Dense-AI `scientific-agent-skills`), `scikit-learn` common pitfalls, and exact hypergeometric theory.

## 1. Scientific Purpose & Epistemic Guardrails

This project treats lottery number-selection rules as **testable hypotheses**, never as guaranteed predictors. Every claim displayed in the UI or reports must answer two distinct questions:

1. **Layer 1 — Single-Strategy Exact Benchmark**: Given a pre-locked strategy evaluated on untouched chronological holdout draws, how far do its main-number hits depart from exact fair sampling (hypergeometric distribution)?
2. **Layer 2 — Full-Pipeline Fair-Draw Null Simulation**: When an entire search pipeline (feature computation, candidate strategy grid, parameter selection on validation, winner selection, and holdout scoring) is executed on completely fair simulated histories, *how good does the winning strategy look by chance alone?*

### Non-Negotiable Epistemic Rules
- **No HARKing / Post-hoc tuning**: Experimental protocol (candidate count `k`, strategy roster, parameter grid, split boundaries, primary metric, tie-breaking) MUST be frozen before inspecting holdout outcomes.
- **Zero look-ahead leakage**: Candidate generation for draw `t` may read **only** draws strictly preceding `t` (`cutoffDraw < targetDraw`). Mutating draw `t` or any future draw `> t` MUST leave `generateCandidate()` bit-for-bit identical and affect only `scorePrediction()`.
- **Evidence-bounded conclusions only**:
  - When holdout evidence does not reliably exceed the full-pipeline fair-draw null distribution (e.g., empirical `p >= 0.05`), the conclusion MUST explicitly state: **「呢段測試未見優於隨機嘅證據」**.
  - Even if an apparent deviation (`p < 0.05`) occurs, NEVER claim the next draw is easier to win; state that replication on unseen future draws is required before drawing any conclusion.
- **No fake probability inflation**: Ranking strategies output ranking scores only (never fabricated "win percentages"). If probability forecasts are ever introduced, enforce `0 <= p_i <= 1` for all `i ∈ 1..49`, `sum(p_i) === 6`, and evaluate via **Brier score** against the constant fair baseline `p_i = 6/49` (`Brier_fair = (6/49) * (43/49) ≈ 0.107455`).
- **Order-preserving shrinkage warning**: Empirical-Bayes shrunk frequency `(c + m · 6/49) / (n + m)` with uniform `(n, m)` across all 49 balls is strictly monotonic in raw count `c` and **does not change Top-k rankings**. Display shrunk rates as conservative estimates only; never package shrinkage as an independent Top-k strategy.
- **Pair-anomaly multiple testing**: There are `C(49, 2) = 1,176` unordered pairs. Never present the single hottest historical pair without comparing the **maximum deviation across all 1,176 pairs** against fair-draw simulations.

---

## 2. Frozen Experimental Specification (`SPEC_VERSION = "1.0.0"`)

### 2.1 Candidate Counts (`k`)
- **Primary comparison (主比較)**: `k = 7`
  - Exact fair expectation: `E[H] = 6k / 49 = 42 / 49 ≈ 0.857143` main hits/draw.
- **Exploratory only (探索)**: `k = 10` (`E[H] = 60/49 ≈ 1.224490`) and `k = 15` (`E[H] = 90/49 ≈ 1.836735`). Always separated visually and labelled **「探索（非主比較）」**.

### 2.2 Locked Strategy Roster & Parameter Grid (8 Configs)
No brute-force sweeping (e.g., half-life `1..300`) is permitted. Only these 8 pre-registered configurations enter the pipeline:

| Family (`strategyId`) | Locked Parameters | Description |
|---|---|---|
| `uniform_random` | `seed` (deterministic per draw) | Fair uniform sample of `k` distinct numbers from `1..49` without replacement |
| `fixed_window_freq` | `window ∈ {30, 60, 120, 250}` | Rolling main-number count over the immediately preceding `W` valid draws |
| `recency_decay` | `halfLife ∈ {30, 60, 120}` | Exponential decay weight `w(age) = 2^(-age / H)` over all prior draws (`age = 0` at `t - 1`) |

### 2.3 Chronological Split & Missing-Draw Handling
- Normalize `history_full.json` into strictly **ascending chronological order** (oldest → newest).
- **Malformed/missing draw rule**: Every draw must have 6 distinct integers in `1..49` for `main` and 1 integer in `1..49` not in `main` for `special`. Malformed entries are flagged and excluded; holiday/suspension gaps (e.g., CNY, 2020 COVID-19 hiatus) are preserved without imputing fake draws. Rolling windows count valid prior draws.
- **Chronological 3-way split** (applied to `history_full.json`, `2002–2026`):
  1. **Development / Warmup (`dev`)**: Draws before `2020-01-01` (`2002–2019`, 2,645 draws) — initializes rolling windows & historical context.
  2. **Validation / Strategy Selection (`val`)**: Draws from `2020-01-01` through `2023-12-31` (`2020–2023`, 410 draws) — all 8 configs run walk-forward; winner chosen solely on `val`.
  3. **Locked Holdout Test (`test`)**: Draws from `2024-01-01` onward (`2024–2026`, 402 draws) — frozen during selection; rolling counts update strictly from past draws `< t`, with zero post-hoc changes to strategy, parameters, weights, or metrics.
  - For synthetic datasets without real calendar spans, fall back deterministically to `dev: 75% / val: 12.5% / test: 12.5%` (with minimum warmup ≥ `max(window)` when length permits).

### 2.4 Primary Metric & Deterministic Tie-Breaking
- **Primary metric**: Mean main-number hits per draw (`meanMainHits`) on `test`, reported with exact delta (`meanMainHits - 6k/49`), full `0..6` hit distribution, draw count, and date range.
- **Candidate tie-breaking** (ranking 1..49 to pick Top-k):
  1. Higher score (differences `<= 1e-12` treated as tied).
  2. More recently drawn in `main` prior to `targetDraw` (smaller `drawsSinceLastMain`).
  3. Smaller ball number (`1 < 2 < ... < 49`).
- **Validation winner tie-breaking** (picking 1 winner among the 8 configs):
  1. Higher validation `meanMainHits` (differences `<= 1e-12` treated as tied).
  2. Lower validation per-draw hit variance.
  3. Pre-registered roster simplicity order: `uniform_random` → `fixed_window_freq` (`30, 60, 120, 250`) → `recency_decay` (`30, 60, 120`).

---

## 3. Pure-Function Audit Contract

All backtesting logic lives in pure TypeScript modules (`react/src/lib/backtest.ts`):

1. **`generateCandidate(historyBefore, targetMeta, config, k, seed, dataVersion)`**
   - Reads ONLY `historyBefore` (all draws strictly before `targetMeta`).
   - Emits: `targetDraw`, `targetDate`, `cutoffDraw`, `cutoffDate`, `strategyId`, `strategyParams`, `k`, `candidates`, `shrunkRates`, `dataVersion`, `seed`.
2. **`scorePrediction(candidateRecord, actualDraw)`**
   - Computes: `targetDraw`, `targetDate`, `actualMain`, `actualSpecial`, `mainHits`, `matchedMain`, `specialHit`.
3. **`hypergeomDistribution(k)`**
   - Exact PMF `P(H = h) = C(6, h) · C(43, k - h) / C(49, k)` for `h = 0..6`.
   - Verified invariants: `|sum(pmf) - 1| < 1e-12` and `|E[H] - 6k/49| < 1e-12`.
4. **`runFullPipelineSimulation(...)`**
   - Offline execution via `react/scripts/run-backtest.ts` (`npm run backtest`), writing static `react/public/backtest_report.json` so homepage loading is never blocked.
   - Each fair draw samples 6 unique main numbers without replacement from `1..49`, and 1 special number uniformly from the remaining 43 numbers.
   - Re-runs the **entire** validation search, winner selection, and holdout scoring in every simulation; records `seed`, `simulations`, null distribution quantiles (`p50`, `p90`, `p95`, `p99`), histogram bins, strategy win frequencies under fairness, and empirical upper-tail p-value `(1 + count(sim >= real)) / (S + 1)`.

---

## 4. Scientific Visualization Standards

The web UI (`BacktestLab.tsx`) MUST render two truthful, accessible, publication-grade SVG charts backed by raw numeric tables:

1. **Chart 1 — Hit Distribution (`0–6 粒主號命中：實測比例 vs 超幾何理論比例`)**
   - Shows observed holdout proportions vs exact hypergeometric theoretical probabilities for `h = 0..6` (zero-based y-axis, no truncated scale exaggerations).
   - Displays date range, sample size `N`, mean hit difference vs `6k/49`, and a complete accessible data table.
   - Defaults to `k = 7` (Primary); `k = 10` and `k = 15` switchers are clearly badged **探索**.
2. **Chart 2 — Full-Pipeline Fair-Draw Null Distribution (`公平開獎全流程模擬分布圖`)**
   - Plots the histogram of holdout mean main hits produced by running the entire strategy-selection pipeline on `S` fair simulated histories.
   - Marks both the exact fair mean (`6k/49`), the 95th-percentile threshold, and a bold vertical reference line for the **real observed holdout result** (`真實結果位置`) with its empirical p-value.
   - Displays date range, sample size `N`, simulation count `S`, PRNG seed, data version hash, and a full strategy comparison + null quantile data table.

---

## 5. Verification & Deployment Discipline

- **Three required synthetic test suites** (`react/src/__tests__/backtest.test.ts`):
  1. *Fair synthetic data*: verifies exact hypergeometric invariants and confirms fair draws do not produce systematic sustained advantage over `6k/49`.
  2. *Known injected bias*: deliberately boosts a subset of numbers in synthetic draws and verifies the engine detects the signal (`meanMainHits >> 6k/49`, low empirical p-value).
  3. *Anti-leakage invariant*: mutating the target draw or any future draw leaves `generateCandidate()` bit-for-bit identical while changing only `scorePrediction()`.
- **Mandatory build checks**: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` inside `react/`, plus narrow-viewport interactive visual verification.
- **Root-artifact protection**: Do NOT manually edit generated build artifacts in the repo root (`index.html`, `assets/*`, `sw.js`) and do NOT auto-deploy unless explicitly requested.
