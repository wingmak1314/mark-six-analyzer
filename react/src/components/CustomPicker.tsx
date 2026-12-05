// 手動自選號碼 — 自由設定號碼數量 (1-20 個)、49 球波色鍵盤、隨機補齊、注數成本及超幾何歷史對照
import { useEffect, useMemo, useState } from 'react';
import {
  Hand, Shuffle, RefreshCw, Copy, Check, Trash2, Minus, Plus, BarChart3, Info,
} from 'lucide-react';
import { Card } from './Card';
import { WaveBall } from './WaveBall';
import { comb, countConsec, systemProbFushi } from '../lib/analyzer';
import type { Draw } from '../lib/analyzer';
import { waveColor, waveCombo } from '../lib/colors';
import { hypergeomDistribution, sampleWithoutReplacement } from '../lib/backtest';

interface Props {
  history: Draw[];
}

const PRESET_COUNTS = [6, 7, 8, 10, 12, 15] as const;
const MIN_COUNT = 1;
const MAX_COUNT = 20;
const STORAGE_KEY = 'ms-custom-pick-v1';

type HistoryScope = 'recent100' | 'recent402' | 'all';

function fmtOdds(p: number): string {
  if (p <= 0) return '—';
  const o = 1 / p;
  if (o >= 1_000_000) return `1/${(o / 1_000_000).toFixed(1)}M`;
  if (o >= 10_000) return `1/${Math.round(o / 1000)}K`;
  return `1/${Math.round(o).toLocaleString()}`;
}

function loadSaved(): { targetCount: number; selected: number[] } {
  try {
    if (typeof localStorage === 'undefined') return { targetCount: 6, selected: [] };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { targetCount: 6, selected: [] };
    const parsed = JSON.parse(raw) as { targetCount?: number; selected?: number[] };
    const count = Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.floor(Number(parsed.targetCount) || 6)));
    const sel = Array.isArray(parsed.selected)
      ? [...new Set(parsed.selected.filter(n => Number.isInteger(n) && n >= 1 && n <= 49))].slice(0, count).sort((a, b) => a - b)
      : [];
    return { targetCount: count, selected: sel };
  } catch {
    return { targetCount: 6, selected: [] };
  }
}

export function CustomPicker({ history }: Props) {
  const initial = useMemo(() => loadSaved(), []);
  const [targetCount, setTargetCount] = useState<number>(initial.targetCount);
  const [selected, setSelected] = useState<number[]>(initial.selected);
  const [scope, setScope] = useState<HistoryScope>('recent402');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ targetCount, selected }));
      }
    } catch {}
  }, [targetCount, selected]);

  const updateTargetCount = (nextRaw: number) => {
    const next = Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.floor(nextRaw)));
    setTargetCount(next);
    setSelected(prev => (prev.length > next ? prev.slice(0, next) : prev));
  };

  const toggleBall = (n: number) => {
    setSelected(prev => {
      if (prev.includes(n)) return prev.filter(x => x !== n);
      if (prev.length >= targetCount) return prev;
      return [...prev, n].sort((a, b) => a - b);
    });
  };

  // 隨機補齊剩餘空位，保留用戶手動揀好嘅號碼
  const fillRemaining = () => {
    setSelected(prev => {
      const need = targetCount - prev.length;
      if (need <= 0) return prev;
      const used = new Set(prev);
      const pool: number[] = [];
      for (let i = 1; i <= 49; i++) if (!used.has(i)) pool.push(i);
      const pickedIdxs = sampleWithoutReplacement(need, Math.random, pool.length);
      const added = pickedIdxs.map(idx => pool[idx - 1]);
      return [...prev, ...added].sort((a, b) => a - b);
    });
  };

  // 全隨機重抽 targetCount 個號碼
  const rerollAll = () => {
    const next = sampleWithoutReplacement(targetCount, Math.random, 49).sort((a, b) => a - b);
    setSelected(next);
  };

  const clearAll = () => {
    setSelected([]);
    setCopied(false);
  };

  const copyNumbers = async () => {
    if (!selected.length) return;
    const text = selected.map(n => String(n).padStart(2, '0')).join(', ');
    try {
      await navigator.clipboard?.writeText(text);
    } catch {}
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const pickedSet = useMemo(() => new Set(selected), [selected]);
  const isFull = selected.length >= targetCount;
  const remaining = Math.max(0, targetCount - selected.length);

  // 結構摘要 + 複式注數
  const structure = useMemo(() => {
    const k = selected.length;
    const odd = selected.filter(n => n % 2 === 1).length;
    const small = selected.filter(n => n <= 24).length;
    const consec = countConsec(selected);
    const tickets = k >= 6 ? comb(k, 6) : 0;
    return {
      k,
      odd,
      even: k - odd,
      small,
      big: k - small,
      consec,
      wave: k > 0 ? waveCombo(selected) : '—',
      tickets,
      costFull: tickets * 10,
      costHalf: tickets * 5,
      p3: k >= 6 ? systemProbFushi(k, 3) : 0,
      p4: k >= 6 ? systemProbFushi(k, 4) : 0,
      p5: k >= 6 ? systemProbFushi(k, 5) : 0,
      p6: k >= 6 ? systemProbFushi(k, 6) : 0,
    };
  }, [selected]);

  // 即時歷史回顧 + 精確超幾何基準對照 (O(N), <2ms)
  const historyEval = useMemo(() => {
    const k = selected.length;
    if (k === 0 || !history.length) return null;
    const slice = scope === 'recent100'
      ? history.slice(0, 100)
      : scope === 'recent402'
        ? history.slice(0, 402)
        : history;
    const nDraws = slice.length;
    const hitCounts = [0, 0, 0, 0, 0, 0, 0];
    let totalHits = 0;
    let specialHits = 0;
    for (const d of slice) {
      let h = 0;
      for (const m of d.main) if (pickedSet.has(m)) h++;
      hitCounts[h]++;
      totalHits += h;
      if (pickedSet.has(d.special)) specialHits++;
    }
    const latest = history[0];
    const latestMatched = latest.main.filter(n => pickedSet.has(n));
    const latestSpecialHit = pickedSet.has(latest.special);
    const theory = hypergeomDistribution(k);
    const meanHits = totalHits / nDraws;
    return {
      nDraws,
      startDate: slice[slice.length - 1]?.date ?? '—',
      endDate: slice[0]?.date ?? '—',
      hitCounts,
      meanHits,
      diffVsTheory: meanHits - theory.mean,
      specialHits,
      theory,
      latest,
      latestMatched,
      latestSpecialHit,
    };
  }, [selected, pickedSet, history, scope]);

  return (
    <div className="section-stack">
      <Card
        title="手動自選號碼（自由設定數量 · 1–20 個）"
        icon={<Hand size={16} />}
        action={
          <span className="bt-badge bt-badge-primary">
            已揀 {selected.length} / {targetCount} 個
          </span>
        }
      >
        {/* Step 1: Customize number count k */}
        <div className="cp-count-bar">
          <div className="cp-count-label">
            <span className="check-label">要揀幾多個號碼：</span>
            <div className="cp-stepper" role="group" aria-label="自定號碼數量">
              <button
                type="button"
                className="cp-step-btn"
                onClick={() => updateTargetCount(targetCount - 1)}
                disabled={targetCount <= MIN_COUNT}
                aria-label="減少 1 個號碼"
              >
                <Minus size={14} aria-hidden="true" />
              </button>
              <input
                type="number"
                className="cp-count-input"
                min={MIN_COUNT}
                max={MAX_COUNT}
                value={targetCount}
                aria-label="自定號碼數量輸入"
                onChange={e => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v) && v >= MIN_COUNT && v <= MAX_COUNT) updateTargetCount(v);
                }}
              />
              <button
                type="button"
                className="cp-step-btn"
                onClick={() => updateTargetCount(targetCount + 1)}
                disabled={targetCount >= MAX_COUNT}
                aria-label="增加 1 個號碼"
              >
                <Plus size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="cp-presets">
            {PRESET_COUNTS.map(n => (
              <button
                key={n}
                type="button"
                className={targetCount === n ? 'dim-btn active' : 'dim-btn'}
                onClick={() => updateTargetCount(n)}
              >
                {n === 6 ? '6 個（單式）' : `${n} 個`}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Selected balls tray */}
        <div className="cp-tray">
          <div className="cp-tray-head">
            <span>你已揀嘅號碼（撳波可取消）</span>
            <span className="cp-tray-status">
              {remaining > 0 ? `仲可以揀多 ${remaining} 個` : `已揀滿 ${targetCount} 個`}
            </span>
          </div>
          <div className="cp-tray-balls">
            {selected.map(n => (
              <button
                key={n}
                type="button"
                className="cp-tray-ball-btn"
                onClick={() => toggleBall(n)}
                title={`取消號碼 ${n}`}
                aria-label={`取消號碼 ${n}`}
              >
                <WaveBall n={n} size="md" />
              </button>
            ))}
            {Array.from({ length: Math.min(remaining, 12) }, (_, i) => (
              <span key={`empty-${i}`} className="cp-slot-empty" aria-hidden="true">?</span>
            ))}
            {remaining > 12 && <span className="cp-slot-more">+{remaining - 12}</span>}
          </div>
        </div>

        {/* Action buttons */}
        <div className="cp-actions">
          <button type="button" className="gen-btn" onClick={fillRemaining} disabled={isFull}>
            <Shuffle size={14} aria-hidden="true" /> 隨機補齊剩餘（{remaining}）
          </button>
          <button type="button" className="dim-btn" onClick={rerollAll}>
            <RefreshCw size={14} aria-hidden="true" /> 全隨機重抽 {targetCount} 個
          </button>
          <button type="button" className="dim-btn" onClick={copyNumbers} disabled={selected.length === 0}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied ? '已複製' : '複製號碼'}
          </button>
          <button type="button" className="dim-btn" onClick={clearAll} disabled={selected.length === 0}>
            <Trash2 size={14} aria-hidden="true" /> 清空
          </button>
        </div>

        {/* Step 3: Interactive 49-ball official wave-color keypad */}
        <div className="cp-keypad" role="group" aria-label="1至49號碼自選鍵盤">
          {Array.from({ length: 49 }, (_, i) => i + 1).map(n => {
            const active = pickedSet.has(n);
            const wc = waveColor(n);
            return (
              <button
                key={n}
                type="button"
                className={`cp-key cp-key-${wc}${active ? ' picked' : ''}`}
                disabled={!active && isFull}
                aria-pressed={active}
                onClick={() => toggleBall(n)}
              >
                <span className={`cp-key-dot heat-wave-${wc}`} aria-hidden="true" />
                <span>{n}</span>
              </button>
            );
          })}
        </div>

        {/* Structure & Bet Summary */}
        {selected.length > 0 && (
          <div className="cp-summary-wrap">
            <div className="pill-row" style={{ justifyContent: 'flex-start', marginBottom: 10 }}>
              <span className="meta-pill">波色：{structure.wave}</span>
              <span className="meta-pill">{structure.odd}奇 {structure.even}偶</span>
              <span className="meta-pill">{structure.small}細 {structure.big}大</span>
              <span className="meta-pill">連號 {structure.consec} 對</span>
            </div>

            {structure.k >= 6 && (
              <div className="bt-kpi-grid">
                <div className="bt-kpi">
                  <span className="bt-kpi-label">{structure.k} 個字複式注數</span>
                  <b className="bt-kpi-val">{structure.tickets.toLocaleString()} 注</b>
                  <small>全注 ${structure.costFull.toLocaleString()} · 半注 ${structure.costHalf.toLocaleString()}</small>
                </div>
                <div className="bt-kpi">
                  <span className="bt-kpi-label">中 3+ 粒機率（至少七獎）</span>
                  <b className="bt-kpi-val">{(structure.p3 * 100).toFixed(2)}%</b>
                  <small>中 4+ 粒：{fmtOdds(structure.p4)}</small>
                </div>
                <div className="bt-kpi">
                  <span className="bt-kpi-label">中 5+ / 頭獎機率</span>
                  <b className="bt-kpi-val">{fmtOdds(structure.p5)}</b>
                  <small>頭獎（中 6 粒）：{fmtOdds(structure.p6)}</small>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Instant Historical & Hypergeometric Benchmark Check for User's Custom Pick */}
      {historyEval && (
        <Card
          title={`你自選 ${selected.length} 粒號碼 — 歷史回顧 vs 超幾何理論基準`}
          icon={<BarChart3 size={16} />}
        >
          <div className="cp-scope-bar">
            <span className="check-label">回顧範圍：</span>
            <div className="dim-tabs">
              <button
                type="button"
                className={scope === 'recent402' ? 'dim-btn active' : 'dim-btn'}
                onClick={() => setScope('recent402')}
              >
                最近 402 期
              </button>
              <button
                type="button"
                className={scope === 'recent100' ? 'dim-btn active' : 'dim-btn'}
                onClick={() => setScope('recent100')}
              >
                最近 100 期
              </button>
              <button
                type="button"
                className={scope === 'all' ? 'dim-btn active' : 'dim-btn'}
                onClick={() => setScope('all')}
              >
                全部 {history.length} 期
              </button>
            </div>
          </div>

          <div className="bt-chart-meta">
            <span>範圍：<b>{historyEval.startDate} – {historyEval.endDate}</b>（<b>{historyEval.nDraws}</b> 期）</span>
            <span>
              對照最新一期（<b>{historyEval.latest.draw}</b>）：中 <b>{historyEval.latestMatched.length}</b> 粒主號
              {historyEval.latestSpecialHit ? ' + 特別號' : ''}
            </span>
          </div>

          <div className="bt-kpi-grid" style={{ marginBottom: 14 }}>
            <div className="bt-kpi">
              <span className="bt-kpi-label">歷史平均每期命中</span>
              <b className="bt-kpi-val">{historyEval.meanHits.toFixed(3)} 粒</b>
              <small>較理論基準 {historyEval.diffVsTheory >= 0 ? '+' : ''}{historyEval.diffVsTheory.toFixed(3)} 粒／期</small>
            </div>
            <div className="bt-kpi">
              <span className="bt-kpi-label">精確超幾何理論均值</span>
              <b className="bt-kpi-val">{historyEval.theory.mean.toFixed(3)} 粒</b>
              <small>6 × {selected.length} / 49（單期標準差 {historyEval.theory.std.toFixed(3)}）</small>
            </div>
            <div className="bt-kpi">
              <span className="bt-kpi-label">特別號命中次數</span>
              <b className="bt-kpi-val">{historyEval.specialHits} / {historyEval.nDraws}</b>
              <small>實測 {(historyEval.specialHits / historyEval.nDraws * 100).toFixed(1)}% vs 理論 {(selected.length / 49 * 100).toFixed(1)}%</small>
            </div>
          </div>

          <div className="bt-table-scroll">
            <table className="bt-table">
              <thead>
                <tr>
                  <th>命中主號</th>
                  <th>歷史出現期數</th>
                  <th>實測比例</th>
                  <th>超幾何理論比例</th>
                  <th>差距（百分點）</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 7 }, (_, h) => {
                  const obsP = historyEval.hitCounts[h] / historyEval.nDraws;
                  const thP = historyEval.theory.pmf[h];
                  const diffPp = (obsP - thP) * 100;
                  return (
                    <tr key={h}>
                      <td><b>{h} 粒</b></td>
                      <td className="mono">{historyEval.hitCounts[h]} / {historyEval.nDraws}</td>
                      <td className="mono">{(obsP * 100).toFixed(2)}%</td>
                      <td className="mono">{(thP * 100).toFixed(2)}%</td>
                      <td className={`mono ${diffPp > 0 ? 'bt-pos' : diffPp < 0 ? 'bt-neg' : ''}`}>
                        {diffPp >= 0 ? '+' : ''}{diffPp.toFixed(2)} pp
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
              此表為你自選 {selected.length} 粒固定號碼嘅歷史回顧統計。六合彩每期獨立攪珠，任何自選組合未來每期嘅主號期望命中數均為精確超幾何均值 {historyEval.theory.mean.toFixed(3)} 粒。
            </span>
          </div>
        </Card>
      )}
    </div>
  );
}
