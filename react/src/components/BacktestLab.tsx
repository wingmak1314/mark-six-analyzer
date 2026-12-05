// 可重現選號回測研究室 — 兩層隨機基準（精確超幾何 + 全流程公平模擬）與可審計數據表
import { useState } from 'react';
import {
  FlaskConical, BarChart3, Activity, ShieldCheck, AlertTriangle,
  FileCheck2, GitCompare, Info,
} from 'lucide-react';
import { Card } from './Card';
import { WaveBall } from './WaveBall';
import { useBacktestReport } from '../hooks/useMarksix';
import type { BacktestKReport, BacktestReport } from '../lib/backtest';

function fmtPct(v: number, digits = 2): string {
  return `${(v * 100).toFixed(digits)}%`;
}

function fmtSigned(v: number, digits = 3): string {
  return `${v >= 0 ? '+' : ''}${v.toFixed(digits)}`;
}

// ── 圖表 1：0–6 粒主號命中「實測比例 vs 超幾何理論比例」──
function HitDistributionChart({
  kReport,
  dateRange,
}: {
  kReport: BacktestKReport;
  dateRange: string;
}) {
  const [activeH, setActiveH] = useState<number | null>(null);
  const obsProps = kReport.winner.test.hitProportions;
  const obsCounts = kReport.winner.test.hitCounts;
  const theoryPmf = kReport.theory.pmf;
  const nDraws = kReport.winner.test.draws;

  const maxProp = Math.max(0.05, ...obsProps, ...theoryPmf);
  const yCeiling = Math.ceil((maxProp * 1.15) * 10) / 10; // e.g. 0.5, 0.6

  const W = 680;
  const H = 250;
  const padL = 48;
  const padR = 18;
  const padT = 20;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const groupW = plotW / 7;
  const barW = Math.min(26, groupW * 0.32);

  const yPos = (p: number) => padT + plotH - (p / yCeiling) * plotH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => f * yCeiling);

  const inspH = activeH ?? 1;
  const inspDiffPp = (obsProps[inspH] - theoryPmf[inspH]) * 100;

  return (
    <Card
      title={`圖 1：0–6 粒主號命中 — 實測比例 vs 超幾何理論比例（k=${kReport.k}）`}
      icon={<BarChart3 size={16} />}
      action={
        <span className={kReport.role === 'primary' ? 'bt-badge bt-badge-primary' : 'bt-badge bt-badge-explore'}>
          {kReport.role === 'primary' ? '主比較 (k=7)' : `探索 (k=${kReport.k})`}
        </span>
      }
    >
      <div className="bt-chart-meta">
        <span>測試期範圍：<b>{dateRange}</b>（<b>{nDraws}</b> 期）</span>
        <span>評估策略：<b>{kReport.winner.config.label}</b></span>
        <span>理論均值：<b>{kReport.theory.mean.toFixed(3)}</b> 粒／期（6×{kReport.k}/49）</span>
      </div>

      <div className="bt-legend-bar">
        <div className="bt-legend-items">
          <span className="bt-legend-item"><i className="bt-swatch bt-swatch-obs" />實測比例（鎖定測試期）</span>
          <span className="bt-legend-item"><i className="bt-swatch bt-swatch-theory" />超幾何理論比例</span>
        </div>
        <div className="bt-hover-chip">
          命中 <b>{inspH}</b> 粒：實測 <b>{obsCounts[inspH]}</b> 期（{fmtPct(obsProps[inspH], 1)}）vs 理論 <b>{fmtPct(theoryPmf[inspH], 1)}</b>（{inspDiffPp >= 0 ? '+' : ''}{inspDiffPp.toFixed(1)} pp）
        </div>
      </div>

      <div className="bt-svg-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="bt-svg"
          role="img"
          aria-label={`0至6粒主號命中實測與超幾何理論比例對比圖，k=${kReport.k}，共${nDraws}期`}
        >
          {yTicks.map((val, idx) => {
            const y = yPos(val);
            return (
              <g key={idx}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} className="bt-grid-line" />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="bt-axis-text">
                  {Math.round(val * 100)}%
                </text>
              </g>
            );
          })}

          {Array.from({ length: 7 }, (_, h) => {
            const cx = padL + groupW * (h + 0.5);
            const obsH = Math.max(0, (obsProps[h] / yCeiling) * plotH);
            const thH = Math.max(0, (theoryPmf[h] / yCeiling) * plotH);
            const isSel = activeH === h;
            return (
              <g
                key={h}
                className="bt-bar-group"
                onMouseEnter={() => setActiveH(h)}
                onClick={() => setActiveH(h)}
              >
                <rect
                  x={padL + groupW * h + 2}
                  y={padT}
                  width={groupW - 4}
                  height={plotH}
                  className={isSel ? 'bt-hit-bg active' : 'bt-hit-bg'}
                  rx="6"
                />
                {/* Observed bar */}
                <rect
                  x={cx - barW - 2}
                  y={padT + plotH - obsH}
                  width={barW}
                  height={Math.max(1.5, obsH)}
                  rx="4"
                  className="bt-bar-obs"
                />
                {/* Exact Hypergeometric theory bar (dashed stroke + top marker so non-color cue works in grayscale) */}
                <rect
                  x={cx + 2}
                  y={padT + plotH - thH}
                  width={barW}
                  height={Math.max(1.5, thH)}
                  rx="4"
                  className="bt-bar-theory"
                />
                <line
                  x1={cx + 2}
                  y1={padT + plotH - thH}
                  x2={cx + 2 + barW}
                  y2={padT + plotH - thH}
                  className="bt-bar-theory-cap"
                />
                {obsProps[h] >= 0.015 && (
                  <text x={cx - barW / 2 - 2} y={padT + plotH - obsH - 5} textAnchor="middle" className="bt-bar-val">
                    {(obsProps[h] * 100).toFixed(1)}%
                  </text>
                )}
                <text x={cx} y={H - 12} textAnchor="middle" className="bt-axis-label">
                  中 {h} 粒
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="bt-table-scroll">
        <table className="bt-table">
          <thead>
            <tr>
              <th>命中主號</th>
              <th>實測期數</th>
              <th>實測比例</th>
              <th>超幾何理論比例</th>
              <th>差距（百分點）</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 7 }, (_, h) => {
              const diffPp = (obsProps[h] - theoryPmf[h]) * 100;
              return (
                <tr
                  key={h}
                  className={activeH === h ? 'bt-row-active' : ''}
                  onMouseEnter={() => setActiveH(h)}
                >
                  <td><b>{h} 粒</b></td>
                  <td className="mono">{obsCounts[h]} / {nDraws}</td>
                  <td className="mono">{fmtPct(obsProps[h], 2)}</td>
                  <td className="mono">{fmtPct(theoryPmf[h], 2)}</td>
                  <td className={`mono ${diffPp > 0 ? 'bt-pos' : diffPp < 0 ? 'bt-neg' : ''}`}>
                    {diffPp >= 0 ? '+' : ''}{diffPp.toFixed(2)} pp
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── 圖表 2：公平開獎全流程模擬分布圖（Null Distribution）+ 真實結果標線 ──
function NullDistributionChart({
  kReport,
  dateRange,
  valRange,
  valCount,
}: {
  kReport: BacktestKReport;
  dateRange: string;
  valRange: string;
  valCount: number;
}) {
  const sim = kReport.nullSimulation;
  const bins = sim.histogramBins;
  const [activeBin, setActiveBin] = useState<number | null>(null);

  const W = 680;
  const H = 265;
  const padL = 44;
  const padR = 20;
  const padT = 36;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const dataMin = Math.min(bins[0]?.from ?? sim.min, sim.realValue, kReport.theory.mean);
  const dataMax = Math.max(bins[bins.length - 1]?.to ?? sim.max, sim.realValue, sim.p95);
  const span = Math.max(0.01, dataMax - dataMin);
  const xMin = dataMin - span * 0.04;
  const xMax = dataMax + span * 0.04;

  const maxCount = Math.max(1, ...bins.map(b => b.count));
  const xPos = (v: number) => padL + ((v - xMin) / (xMax - xMin)) * plotW;
  const yPos = (c: number) => padT + plotH - (c / maxCount) * plotH;

  const realX = xPos(sim.realValue);
  const theoryX = xPos(kReport.theory.mean);
  const p95X = xPos(sim.p95);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => xMin + f * (xMax - xMin));

  // Keep top callout label inside SVG bounds
  const labelAnchor = realX < padL + 115 ? 'start' : realX > W - padR - 115 ? 'end' : 'middle';
  const labelX = labelAnchor === 'start' ? realX + 6 : labelAnchor === 'end' ? realX - 6 : realX;

  const hoverBin = activeBin !== null ? bins[activeBin] : null;

  return (
    <Card
      title={`圖 2：公平開獎全流程模擬分布圖（Null Distribution · k=${kReport.k}）`}
      icon={<Activity size={16} />}
      action={
        <span className="bt-badge bt-badge-neutral">
          S = {sim.simulations} 次全流程模擬
        </span>
      }
    >
      <div className="bt-chart-meta">
        <span>驗證揀策略：<b>{valRange}</b>（{valCount} 期）</span>
        <span>鎖定測試：<b>{dateRange}</b>（<b>{kReport.winner.test.draws}</b> 期）</span>
        <span>種子：<code>{sim.seed}</code></span>
      </div>

      <div className="bt-legend-bar">
        <div className="bt-legend-items">
          <span className="bt-legend-item"><i className="bt-swatch bt-swatch-null" />公平模擬分布（前 95%）</span>
          <span className="bt-legend-item"><i className="bt-swatch bt-swatch-tail" />最幸運前 5%（≥ P95）</span>
          <span className="bt-legend-item"><i className="bt-swatch bt-swatch-real" />真實結果位置</span>
        </div>
        <div className="bt-hover-chip">
          {hoverBin
            ? `區間 ${hoverBin.from.toFixed(3)}–${hoverBin.to.toFixed(3)}：${hoverBin.count} 次（${fmtPct(hoverBin.proportion, 1)}）`
            : `真實測試均值 ${sim.realValue.toFixed(3)} · 經驗 p = ${sim.empiricalPValue.toFixed(3)}`}
        </div>
      </div>

      <div className="bt-svg-wrap">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="bt-svg"
          role="img"
          aria-label={`公平開獎全流程模擬分布圖，共${sim.simulations}次模擬，真實結果${sim.realValue.toFixed(3)}，經驗p值${sim.empiricalPValue.toFixed(3)}`}
        >
          {/* Y grid */}
          {[0, 0.5, 1].map((f, idx) => {
            const c = Math.round(maxCount * f);
            const y = yPos(c);
            return (
              <g key={idx}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} className="bt-grid-line" />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="bt-axis-text">{c}</text>
              </g>
            );
          })}

          {/* Histogram bars */}
          {bins.map((b, i) => {
            const bx = xPos(b.from);
            const bw = Math.max(2, xPos(b.to) - bx - 1.5);
            const bh = (b.count / maxCount) * plotH;
            const isTail = b.mid >= sim.p95;
            return (
              <rect
                key={i}
                x={bx}
                y={padT + plotH - bh}
                width={bw}
                height={Math.max(1, bh)}
                rx="3"
                className={
                  activeBin === i
                    ? 'bt-hist-bar active'
                    : isTail
                      ? 'bt-hist-bar tail'
                      : 'bt-hist-bar'
                }
                onMouseEnter={() => setActiveBin(i)}
                onMouseLeave={() => setActiveBin(null)}
                onClick={() => setActiveBin(i)}
              />
            );
          })}

          {/* Exact fair theory vertical reference */}
          <line x1={theoryX} y1={padT} x2={theoryX} y2={padT + plotH} className="bt-ref-theory" />
          <text x={theoryX} y={padT - 6} textAnchor="middle" className="bt-ref-label-muted">
            理論 {kReport.theory.mean.toFixed(3)}
          </text>

          {/* P95 threshold reference */}
          <line x1={p95X} y1={padT + 10} x2={p95X} y2={padT + plotH} className="bt-ref-p95" />
          <text x={Math.min(W - padR - 24, p95X + 4)} y={padT + 20} textAnchor="start" className="bt-ref-label-amber">
            P95 {sim.p95.toFixed(3)}
          </text>

          {/* Real observed holdout result line */}
          <line x1={realX} y1={padT - 2} x2={realX} y2={padT + plotH} className="bt-ref-real" />
          <circle cx={realX} cy={padT - 2} r="4.5" className="bt-ref-real-dot" />
          <text x={labelX} y={padT - 14} textAnchor={labelAnchor} className="bt-ref-label-real">
            真實結果 {sim.realValue.toFixed(3)}（p={sim.empiricalPValue.toFixed(3)}）
          </text>

          {/* X ticks */}
          {xTicks.map((v, idx) => (
            <text key={idx} x={xPos(v)} y={H - 18} textAnchor="middle" className="bt-axis-text">
              {v.toFixed(3)}
            </text>
          ))}
          <text x={padL + plotW / 2} y={H - 3} textAnchor="middle" className="bt-axis-caption">
            鎖定測試期每期平均命中主號數（全流程揀選勝出策略）
          </text>
        </svg>
      </div>

      {/* Null quantiles table */}
      <div className="bt-table-scroll">
        <table className="bt-table">
          <thead>
            <tr>
              <th>理論均值 6k/49</th>
              <th>公平模擬均值</th>
              <th>模擬中位數 P50</th>
              <th>P90</th>
              <th>P95（前 5%）</th>
              <th>P99</th>
              <th>模擬最大值</th>
              <th>真實結果</th>
              <th>經驗 p 值</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="mono">{kReport.theory.mean.toFixed(4)}</td>
              <td className="mono">{sim.mean.toFixed(4)}</td>
              <td className="mono">{sim.p50.toFixed(4)}</td>
              <td className="mono">{sim.p90.toFixed(4)}</td>
              <td className="mono"><b>{sim.p95.toFixed(4)}</b></td>
              <td className="mono">{sim.p99.toFixed(4)}</td>
              <td className="mono">{sim.max.toFixed(4)}</td>
              <td className="mono"><b>{sim.realValue.toFixed(4)}</b></td>
              <td className="mono"><b>{sim.empiricalPValue.toFixed(4)}</b></td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* All 8 locked strategies table (zero cherry-picking) */}
      <div className="bt-subhead">
        全部 8 組鎖定策略成績對照（無篩選報告 · 驗證期揀贏家，測試期只作驗收）
      </div>
      <div className="bt-table-scroll">
        <table className="bt-table">
          <thead>
            <tr>
              <th>策略配置</th>
              <th>驗證期均值（{valCount}期）</th>
              <th>測試期均值（{kReport.winner.test.draws}期）</th>
              <th>測試期較理論差</th>
              <th>合共多／少命中</th>
              <th>公平模擬勝出驗證率</th>
            </tr>
          </thead>
          <tbody>
            {kReport.strategies.map(s => {
              const isWin = s.config.key === kReport.winner.config.key;
              const winCnt = sim.strategyWinCounts[s.config.key] ?? 0;
              return (
                <tr key={s.config.key} className={isWin ? 'bt-row-winner' : ''}>
                  <td>
                    <b>{s.config.label}</b>
                    {isWin && <span className="bt-win-pill">驗證勝出</span>}
                  </td>
                  <td className="mono">{s.val.meanMainHits.toFixed(4)}</td>
                  <td className="mono"><b>{s.test.meanMainHits.toFixed(4)}</b></td>
                  <td className={`mono ${s.test.diffVsTheory > 0 ? 'bt-pos' : s.test.diffVsTheory < 0 ? 'bt-neg' : ''}`}>
                    {fmtSigned(s.test.diffVsTheory, 4)}
                  </td>
                  <td className="mono">{fmtSigned(s.test.totalExtraHits, 1)} 粒</td>
                  <td className="mono">{winCnt}/{sim.simulations}（{fmtPct(winCnt / sim.simulations, 1)}）</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ── 主頁面：可重現選號回測研究室 ──
export function BacktestLab() {
  const { data: report, isLoading, isError } = useBacktestReport();
  const [selectedK, setSelectedK] = useState<7 | 10 | 15>(7);

  if (isLoading) {
    return (
      <Card title="可重現選號回測研究室" icon={<FlaskConical size={16} />}>
        <div className="loading" style={{ minHeight: 160 }}>
          <div className="spinner" />
          <div>載入離線回測與公平模擬報告…</div>
        </div>
      </Card>
    );
  }

  if (isError || !report) {
    return (
      <Card title="可重現選號回測研究室" icon={<FlaskConical size={16} />}>
        <div className="gen-note">
          未搵到離線回測報告 <code>backtest_report.json</code>。請喺專案 <code>react/</code> 目錄執行 <code>npm run backtest</code> 生成。
        </div>
      </Card>
    );
  }

  const activeReport: BacktestKReport =
    selectedK === 7
      ? report.primary
      : report.exploratory.find(e => e.k === selectedK) ?? report.primary;

  const { splits } = report.dataset;
  const testRange = `${splits.test.startDate} – ${splits.test.endDate}`;
  const valRange = `${splits.val.startDate} – ${splits.val.endDate}`;
  const devRange = `${splits.dev.startDate} – ${splits.dev.endDate}`;
  const isNoEvidence = activeReport.conclusion.verdictCode === 'no_evidence';

  return (
    <div className="section-stack bt-lab">
      {/* Protocol & k selector header */}
      <Card
        title="可重現選號回測研究室（凍結規格 v1.0.0）"
        icon={<FlaskConical size={16} />}
        action={
          <span className="bt-badge bt-badge-neutral">
            數據指紋 <code>{report.dataVersion.slice(-12)}</code>
          </span>
        }
      >
        <div className="bt-k-bar" role="tablist" aria-label="候選數量選擇">
          <button
            type="button"
            className={selectedK === 7 ? 'dim-btn active' : 'dim-btn'}
            onClick={() => setSelectedK(7)}
          >
            k = 7 粒（主比較）
          </button>
          <button
            type="button"
            className={selectedK === 10 ? 'dim-btn active' : 'dim-btn'}
            onClick={() => setSelectedK(10)}
          >
            k = 10 粒（探索）
          </button>
          <button
            type="button"
            className={selectedK === 15 ? 'dim-btn active' : 'dim-btn'}
            onClick={() => setSelectedK(15)}
          >
            k = 15 粒（探索）
          </button>
        </div>

        {/* Chronological 3-way split bar */}
        <div className="bt-splits">
          <div className="bt-split-item">
            <span className="bt-split-tag">1. 開發／暖身</span>
            <b>{splits.dev.count.toLocaleString()} 期</b>
            <small>{devRange}（{splits.dev.startDraw}–{splits.dev.endDraw}）</small>
          </div>
          <div className="bt-split-item">
            <span className="bt-split-tag">2. 驗證揀策略</span>
            <b>{splits.val.count.toLocaleString()} 期</b>
            <small>{valRange}（{splits.val.startDraw}–{splits.val.endDraw}）</small>
          </div>
          <div className="bt-split-item bt-split-locked">
            <span className="bt-split-tag">3. 鎖定測試驗收</span>
            <b>{splits.test.count.toLocaleString()} 期</b>
            <small>{testRange}（{splits.test.startDraw}–{splits.test.endDraw}）</small>
          </div>
        </div>

        {/* Strict evidence-bounded verdict */}
        <div className={`bt-verdict ${isNoEvidence ? 'bt-verdict-neutral' : 'bt-verdict-warn'}`}>
          <div className="bt-verdict-head">
            {isNoEvidence ? <ShieldCheck size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
            <strong>{activeReport.conclusion.headline}</strong>
            {activeReport.role === 'exploratory' && <span className="bt-badge bt-badge-explore">探索組 · 非主比較</span>}
          </div>
          <p>{activeReport.conclusion.detail}</p>
        </div>

        {/* 4 Summary KPIs */}
        <div className="bt-kpi-grid">
          <div className="bt-kpi">
            <span className="bt-kpi-label">鎖定測試期平均命中</span>
            <b className="bt-kpi-val">{activeReport.winner.test.meanMainHits.toFixed(3)} 粒</b>
            <small>
              較基準 {fmtSigned(activeReport.winner.test.diffVsTheory, 3)}（±{(1.96 * activeReport.theory.std / Math.sqrt(Math.max(1, activeReport.winner.test.draws))).toFixed(3)} 95% 誤差）
            </small>
          </div>
          <div className="bt-kpi">
            <span className="bt-kpi-label">精確超幾何理論基準</span>
            <b className="bt-kpi-val">{activeReport.theory.mean.toFixed(3)} 粒</b>
            <small>6 × {activeReport.k} / 49 · 單期標準差 {activeReport.theory.std.toFixed(3)}</small>
          </div>
          <div className="bt-kpi">
            <span className="bt-kpi-label">全流程公平模擬經驗 p 值</span>
            <b className="bt-kpi-val">p = {activeReport.nullSimulation.empiricalPValue.toFixed(3)}</b>
            <small>S = {activeReport.nullSimulation.simulations} 次 · 95% 門檻 {activeReport.nullSimulation.p95.toFixed(3)}</small>
          </div>
          <div className="bt-kpi">
            <span className="bt-kpi-label">驗證期勝出策略</span>
            <b className="bt-kpi-val bt-kpi-text">{activeReport.winner.config.label}</b>
            <small>驗證 {activeReport.winner.val.meanMainHits.toFixed(3)} → 測試 {activeReport.winner.test.meanMainHits.toFixed(3)}</small>
          </div>
        </div>
      </Card>

      {/* Required Chart 1 + Raw Data Table */}
      <HitDistributionChart kReport={activeReport} dateRange={testRange} />

      {/* Required Chart 2 + Null Quantiles + Full 8-Strategy Comparison Table */}
      <NullDistributionChart
        kReport={activeReport}
        dateRange={testRange}
        valRange={valRange}
        valCount={splits.val.count}
      />

      {/* Section 3.3: 1,176 Pairs Multiple-Comparison Exploration */}
      <Card
        title={`歷史配對多重比較探索（全部 ${report.pairExploration.totalPairs.toLocaleString()} 組雙號最大偏差）`}
        icon={<GitCompare size={16} />}
      >
        <div className="bt-kpi-grid">
          <div className="bt-kpi">
            <span className="bt-kpi-label">真實史上最多共現雙號</span>
            <b className="bt-kpi-val">{report.pairExploration.observedMaxPair}（{report.pairExploration.observedMaxCount} 次）</b>
            <small>單一配對期望 {report.pairExploration.expectedPerPair.toFixed(1)} 次（{report.pairExploration.drawsEvaluated.toLocaleString()} 期）</small>
          </div>
          <div className="bt-kpi">
            <span className="bt-kpi-label">公平模擬最大偏差中位數</span>
            <b className="bt-kpi-val">{report.pairExploration.nullMaxP50.toFixed(1)} 次</b>
            <small>喺 1,176 組入面「最極端一對」平時就係咁高</small>
          </div>
          <div className="bt-kpi">
            <span className="bt-kpi-label">公平模擬 95% 門檻 / 上限</span>
            <b className="bt-kpi-val">{report.pairExploration.nullMaxP95.toFixed(1)} / {report.pairExploration.nullMaxMax} 次</b>
            <small>經驗 p = {report.pairExploration.empiricalPValue.toFixed(3)}（多重比較後無異常）</small>
          </div>
        </div>
        <div className="bt-note">
          <Info size={14} aria-hidden="true" />
          <span>
            49 個號碼共有 <b>1,176</b> 對組合。只抽史上最極端嗰對出嚟同單組期望（{report.pairExploration.expectedPerPair.toFixed(1)} 次）對比好易產生錯覺；放返入公平模擬嘅「1,176 對最大值分布」，{report.pairExploration.observedMaxCount} 次正正處於正常中位數水平。
          </span>
        </div>
      </Card>

      {/* Auditable per-draw separation: Candidate output vs Post-draw score */}
      <Card
        title={`逐期可審計紀錄樣本（最新 ${activeReport.auditSamples.length} 期測試期 · 選號與評分分離）`}
        icon={<FileCheck2 size={16} />}
      >
        <div className="bt-table-scroll">
          <table className="bt-table">
            <thead>
              <tr>
                <th>目標期</th>
                <th>可用資料截止期</th>
                <th>候選名單（{activeReport.k} 粒）</th>
                <th>實際開獎主號</th>
                <th>主號命中</th>
              </tr>
            </thead>
            <tbody>
              {activeReport.auditSamples.map(({ candidate, score }) => {
                const matchedSet = new Set(score.matchedMain);
                return (
                  <tr key={candidate.targetDraw}>
                    <td className="mono">
                      <b>{candidate.targetDraw}</b>
                      <div className="bt-subcell">{candidate.targetDate}</div>
                    </td>
                    <td className="mono">
                      {candidate.cutoffDraw ?? '—'}
                      <div className="bt-subcell">{candidate.cutoffDate ?? '—'}</div>
                    </td>
                    <td>
                      <div className="bt-balls-inline">
                        {candidate.candidates.map(n => (
                          <span key={n} className={matchedSet.has(n) ? 'bt-ball-hit' : 'bt-ball-miss'}>
                            <WaveBall n={n} />
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="bt-balls-inline">
                        {score.actualMain.map(n => <WaveBall key={n} n={n} />)}
                        <span className="plus" aria-hidden="true">+</span>
                        <WaveBall n={score.actualSpecial} special />
                      </div>
                    </td>
                    <td className="mono">
                      <b className={score.mainHits >= 2 ? 'bt-pos' : ''}>{score.mainHits} 粒</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="bt-note">
          <Info size={14} aria-hidden="true" />
          <span>
            <b>防偷睇保證與規則透明：</b>每期選號只讀取嚴格早於目標期嘅歷史（<code>cutoffDraw &lt; targetDraw</code>），由純函式 <code>generateCandidate</code> 同 <code>scorePrediction</code> 分開計算；打和時按「最近期出現 → 號碼細優先」決定性排序。經驗貝葉斯收縮頻率 <code>(c + 50×6/49)/(n + 50)</code> 在相同 <code>(n, m)</code> 下唔會改變 Top-k 排名，因此只作保守估計參考，唔會包裝成額外策略。
          </span>
        </div>
      </Card>
    </div>
  );
}

export type { BacktestReport };
