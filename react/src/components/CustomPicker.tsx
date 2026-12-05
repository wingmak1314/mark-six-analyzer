// 手動自選號碼 — 自由設定號碼數量 (1-20 個)、49 球波色鍵盤、即時開獎核對（真實中幾多粒 + 單式/複式獎金）、保存心水飛與超幾何歷史對照
import { useEffect, useMemo, useState } from 'react';
import {
  Hand, Shuffle, RefreshCw, Copy, Check, Trash2, Minus, Plus, BarChart3,
  Info, CheckCircle2, Bookmark, ChevronDown, ChevronUp, Share2,
} from 'lucide-react';
import { Card } from './Card';
import { WaveBall } from './WaveBall';
import { checkTicketAgainstDraw, comb, countConsec, systemProbFushi } from '../lib/analyzer';
import type { Draw } from '../lib/analyzer';
import type { PayoutRecord } from '../hooks/useMarksix';
import { waveColor, waveCombo } from '../lib/colors';
import { hypergeomDistribution, sampleWithoutReplacement } from '../lib/backtest';

interface Props {
  history: Draw[];
  payouts?: readonly PayoutRecord[];
}

interface SavedTicket {
  id: string;
  nums: number[];
  savedAt: string;
}

const PRESET_COUNTS = [6, 7, 8, 10, 12, 15] as const;
const MIN_COUNT = 1;
const MAX_COUNT = 20;
const MAX_SAVED = 10;
const STORAGE_KEY = 'ms-custom-pick-v1';
const SAVED_KEY = 'ms-saved-tickets-v1';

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
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const numsParam = params.get('nums');
      if (numsParam) {
        const fromUrl = [...new Set(
          numsParam.split(/[\s,]+/).map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n >= 1 && n <= 49),
        )].slice(0, MAX_COUNT).sort((a, b) => a - b);
        if (fromUrl.length > 0) {
          return { targetCount: Math.max(6, fromUrl.length), selected: fromUrl };
        }
      }
    }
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

function loadSavedTickets(): SavedTicket[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedTicket[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(t => t && typeof t.id === 'string' && Array.isArray(t.nums) && t.nums.length >= 1)
      .slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

export function CustomPicker({ history, payouts = [] }: Props) {
  const initial = useMemo(() => loadSaved(), []);
  const [targetCount, setTargetCount] = useState<number>(initial.targetCount);
  const [selected, setSelected] = useState<number[]>(initial.selected);
  const [savedTickets, setSavedTickets] = useState<SavedTicket[]>(() => loadSavedTickets());
  const [selectedDrawId, setSelectedDrawId] = useState<string>('');
  const [drawSearch, setDrawSearch] = useState<string>('');
  const [unitPrice, setUnitPrice] = useState<10 | 5>(10);
  const [showRecent20, setShowRecent20] = useState<boolean>(false);
  const [scope, setScope] = useState<HistoryScope>('recent402');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const payoutMap = useMemo(() => {
    const m = new Map<string, PayoutRecord>();
    for (const p of payouts) m.set(p.draw, p);
    return m;
  }, [payouts]);

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ targetCount, selected }));
      }
    } catch {}
  }, [targetCount, selected]);

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SAVED_KEY, JSON.stringify(savedTickets));
      }
    } catch {}
  }, [savedTickets]);

  // 決定對邊一期：有搜尋就匹配搜尋期號，否則用下拉揀選期，預設最新一期
  const activeDraw: Draw | null = useMemo(() => {
    if (!history.length) return null;
    const q = drawSearch.trim().toLowerCase();
    if (q) {
      const hit = history.find(d => d.draw.toLowerCase().includes(q) || d.date.includes(q));
      if (hit) return hit;
    }
    if (selectedDrawId) {
      const hit = history.find(d => d.draw === selectedDrawId);
      if (hit) return hit;
    }
    return history[0];
  }, [history, selectedDrawId, drawSearch]);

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

  const copyShareLink = async () => {
    if (!selected.length || typeof window === 'undefined') return;
    const url = `${window.location.origin}${window.location.pathname}?tab=pick&nums=${selected.join(',')}`;
    try {
      await navigator.clipboard?.writeText(url);
    } catch {}
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  };

  const saveCurrentTicket = () => {
    if (!selected.length) return;
    const sig = selected.join(',');
    if (savedTickets.some(t => t.nums.join(',') === sig)) return;
    const item: SavedTicket = {
      id: `${Date.now()}-${sig}`,
      nums: [...selected],
      savedAt: new Date().toLocaleDateString('zh-HK'),
    };
    setSavedTickets(prev => [item, ...prev].slice(0, MAX_SAVED));
  };

  const loadTicket = (nums: number[]) => {
    setTargetCount(Math.min(MAX_COUNT, Math.max(MIN_COUNT, nums.length)));
    setSelected([...nums].sort((a, b) => a - b));
  };

  const removeTicket = (id: string) => {
    setSavedTickets(prev => prev.filter(t => t.id !== id));
  };

  const pickedSet = useMemo(() => new Set(selected), [selected]);
  const isFull = selected.length >= targetCount;
  const remaining = Math.max(0, targetCount - selected.length);
  const alreadySaved = selected.length > 0 && savedTickets.some(t => t.nums.join(',') === selected.join(','));

  // 即時真實核對結果（對 activeDraw）
  const liveCheck = useMemo(() => {
    if (!activeDraw || selected.length === 0) return null;
    return checkTicketAgainstDraw(selected, activeDraw, unitPrice);
  }, [selected, activeDraw, unitPrice]);

  // 最近 20 期逐期命中明細
  const recent20Checks = useMemo(() => {
    if (!showRecent20 || selected.length === 0 || !history.length) return [];
    return history.slice(0, 20).map(d => checkTicketAgainstDraw(selected, d, unitPrice));
  }, [showRecent20, selected, history, unitPrice]);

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
            <span>你已揀嘅號碼（撳波可取消{activeDraw ? ` · 亮圈 = 中咗 ${activeDraw.draw} 期` : ''}）</span>
            <span className="cp-tray-status">
              {remaining > 0 ? `仲可以揀多 ${remaining} 個` : `已揀滿 ${targetCount} 個`}
            </span>
          </div>
          <div className="cp-tray-balls">
            {selected.map(n => {
              const hitMain = activeDraw ? activeDraw.main.includes(n) : false;
              const hitSp = activeDraw ? activeDraw.special === n : false;
              return (
                <button
                  key={n}
                  type="button"
                  className={`cp-tray-ball-btn${hitMain ? ' cp-hit-main' : ''}${hitSp ? ' cp-hit-sp' : ''}`}
                  onClick={() => toggleBall(n)}
                  title={hitMain ? `號碼 ${n}（中主號！點擊取消）` : hitSp ? `號碼 ${n}（中特別號！點擊取消）` : `取消號碼 ${n}`}
                  aria-label={`取消號碼 ${n}`}
                >
                  <WaveBall n={n} size="md" special={hitSp} />
                </button>
              );
            })}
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
          <button
            type="button"
            className="dim-btn"
            onClick={saveCurrentTicket}
            disabled={selected.length === 0 || alreadySaved}
          >
            <Bookmark size={14} aria-hidden="true" /> {alreadySaved ? '已保存心水' : '保存心水飛'}
          </button>
          <button type="button" className="dim-btn" onClick={copyNumbers} disabled={selected.length === 0}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span aria-live="polite">{copied ? '已複製' : '複製號碼'}</span>
          </button>
          <button type="button" className="dim-btn" onClick={copyShareLink} disabled={selected.length === 0}>
            {linkCopied ? <Check size={14} aria-hidden="true" /> : <Share2 size={14} aria-hidden="true" />}
            <span aria-live="polite">{linkCopied ? '已複製連結' : '分享連結'}</span>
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

      {/* 即時核對開獎結果 — 真實中咗幾多個 number + 官方單式／複式獎金結算 */}
      {activeDraw && (
        <Card
          title="即時核對開獎結果（真實中咗幾多個號碼）"
          icon={<CheckCircle2 size={16} />}
          action={
            liveCheck && (
              <span className={`bt-badge ${liveCheck.winningTickets > 0 ? 'bt-badge-primary' : 'bt-badge-neutral'}`}>
                {liveCheck.highestTier ? `最高：${liveCheck.highestTier}` : `中 ${liveCheck.mainHits} 粒主號`}
              </span>
            )
          }
        >
          {/* 期數選擇 + 全注/半注切換 */}
          <div className="cp-check-controls">
            <label className="cp-check-field">
              <span className="check-label">核對期數：</span>
              <select
                value={activeDraw.draw}
                aria-label="選擇核對期數"
                onChange={e => {
                  setDrawSearch('');
                  setSelectedDrawId(e.target.value);
                }}
              >
                {history.slice(0, 60).map((d, idx) => (
                  <option key={d.draw} value={d.draw}>
                    {idx === 0 ? `最新 ${d.draw}（${d.date}）` : `${d.draw}（${d.date}）`}
                  </option>
                ))}
              </select>
            </label>

            <input
              type="text"
              className="cp-draw-search"
              placeholder="搜尋任意期號（如 25/100）"
              aria-label="搜尋任意期號"
              value={drawSearch}
              onChange={e => setDrawSearch(e.target.value)}
            />

            <div className="dim-tabs" role="group" aria-label="投注單位">
              <button
                type="button"
                className={unitPrice === 10 ? 'dim-btn active' : 'dim-btn'}
                onClick={() => setUnitPrice(10)}
              >
                $10 全注
              </button>
              <button
                type="button"
                className={unitPrice === 5 ? 'dim-btn active' : 'dim-btn'}
                onClick={() => setUnitPrice(5)}
              >
                $5 半注
              </button>
            </div>
          </div>

          {/* 該期開獎波波逐粒亮燈對照 */}
          <div className="cp-draw-compare">
            <div className="cp-draw-compare-head">
              <b>第 {activeDraw.draw} 期</b>
              <span>{activeDraw.date}</span>
              <span className="cp-legend-inline">
                <i className="cp-ring-dot main" />中主號
                <i className="cp-ring-dot sp" />中特別號
              </span>
            </div>
            <div className="cp-draw-balls">
              {activeDraw.main.map(n => {
                const hit = pickedSet.has(n);
                return (
                  <span key={n} className={hit ? 'cp-hit-main' : 'cp-ball-dim'}>
                    <WaveBall n={n} size="md" />
                  </span>
                );
              })}
              <span className="plus" aria-hidden="true">+</span>
              <span className={pickedSet.has(activeDraw.special) ? 'cp-hit-sp' : 'cp-ball-dim'}>
                <WaveBall n={activeDraw.special} size="md" special />
              </span>
            </div>
          </div>

          {!liveCheck ? (
            <div className="bt-note">
              <Info size={14} aria-hidden="true" />
              <span>請先喺上面 49 球鍵盤揀號碼（任意 1–20 個），呢度就會即時核對你真實中咗幾多粒波同埋獎金。</span>
            </div>
          ) : (
            <>
              {/* 核心核對結果橫幅 */}
              <div className={`cp-check-banner ${liveCheck.winningTickets > 0 ? 'win' : 'miss'}`}>
                <div className="cp-check-headline">
                  <strong>
                    真實中咗 {liveCheck.mainHits} 個主號{liveCheck.specialHit ? ' + 特別號' : ''}
                    （共 {liveCheck.totalMatched} 粒）
                  </strong>
                  {liveCheck.k >= 6 && (
                    <span className="cp-check-tier-tag">
                      {liveCheck.winningTickets > 0
                        ? `${liveCheck.highestTier} · 共中 ${liveCheck.winningTickets.toLocaleString()} 注`
                        : '今期未中獎'}
                    </span>
                  )}
                </div>
                <div className="cp-check-sub">
                  {liveCheck.totalMatched > 0 ? (
                    <>
                      命中號碼：
                      <b>
                        {liveCheck.matchedMain.length > 0 ? liveCheck.matchedMain.join('、') : '無主號'}
                        {liveCheck.specialHit ? ` + 特別號 ${activeDraw.special}` : ''}
                      </b>
                    </>
                  ) : (
                    <span>今期開出嘅 6 個主號同特別號均未命中。</span>
                  )}
                </div>
              </div>

              {/* k >= 6 顯示官方單式 / 複式獎金結算 */}
              {liveCheck.k >= 6 ? (
                <>
                  <div className="bt-kpi-grid" style={{ marginBottom: 12 }}>
                    <div className="bt-kpi">
                      <span className="bt-kpi-label">{liveCheck.k === 6 ? '單式投注成本' : `${liveCheck.k} 字複式成本`}</span>
                      <b className="bt-kpi-val">${liveCheck.totalCost.toLocaleString()}</b>
                      <small>{liveCheck.totalTickets.toLocaleString()} 注 × ${unitPrice}</small>
                    </div>
                    <div className="bt-kpi">
                      <span className="bt-kpi-label">中獎注數 / 固定獎金合計</span>
                      <b className={`bt-kpi-val ${liveCheck.fixedPrizeTotal > 0 || liveCheck.hasFloatingPrize ? 'bt-pos' : ''}`}>
                        ${liveCheck.fixedPrizeTotal.toLocaleString()}
                        {liveCheck.hasFloatingPrize ? ' + 彩池獎金' : ''}
                      </b>
                      <small>共中 {liveCheck.winningTickets.toLocaleString()} / {liveCheck.totalTickets.toLocaleString()} 注</small>
                    </div>
                    <div className="bt-kpi">
                      <span className="bt-kpi-label">淨盈虧（以固定獎計）</span>
                      <b className={`bt-kpi-val ${liveCheck.netFixedProfit >= 0 ? 'bt-pos' : 'bt-neg'}`}>
                        {liveCheck.netFixedProfit >= 0 ? '+' : '-'}${Math.abs(liveCheck.netFixedProfit).toLocaleString()}
                      </b>
                      <small>{liveCheck.hasFloatingPrize ? '未計頭／二／三獎浮動彩池' : '固定獎金 − 投注成本'}</small>
                    </div>
                  </div>

                  {liveCheck.winningTickets > 0 && (
                    <div className="bt-table-scroll" style={{ marginBottom: 12 }}>
                      <table className="bt-table">
                        <thead>
                          <tr>
                            <th>中獎獎級</th>
                            <th>條件</th>
                            <th>中獎注數</th>
                            <th>每注獎金（${unitPrice}）</th>
                            <th>固定獎小計</th>
                          </tr>
                        </thead>
                        <tbody>
                          {liveCheck.tiers.filter(t => t.notes > 0).map(t => {
                            const drawPayout = activeDraw ? payoutMap.get(activeDraw.draw) : undefined;
                            const scale = unitPrice / 10;
                            const realDiv = t.name === '頭獎' && drawPayout?.first
                              ? Math.round(drawPayout.first * scale)
                              : t.name === '二獎' && drawPayout?.second
                                ? Math.round(drawPayout.second * scale)
                                : t.name === '三獎' && drawPayout?.third
                                  ? Math.round(drawPayout.third * scale)
                                  : null;
                            const unitStr = t.fixedUnitPrize !== null
                              ? `$${t.fixedUnitPrize.toLocaleString()}`
                              : realDiv
                                ? `$${realDiv.toLocaleString()}（官方派彩）`
                                : '彩池浮動';
                            const subStr = t.fixedUnitPrize !== null
                              ? `$${t.fixedSubtotal.toLocaleString()}`
                              : realDiv
                                ? `$${(realDiv * t.notes).toLocaleString()}`
                                : '依該期派彩';
                            return (
                              <tr key={t.name} className="bt-row-winner">
                                <td><b>{t.name}</b></td>
                                <td>{t.reqMain} 主號{t.reqSpecial ? ' + 特別號' : ''}</td>
                                <td className="mono"><b>{t.notes.toLocaleString()} 注</b></td>
                                <td className="mono">{unitStr}</td>
                                <td className="mono"><b>{subStr}</b></td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : (
                <div className="bt-note" style={{ marginTop: 8 }}>
                  <Info size={14} aria-hidden="true" />
                  <span>目前已揀 {liveCheck.k} 個號碼（已即時顯示中幾多粒）；揀滿 6 個或以上會自動計算單式／複式各獎級注數同獎金。</span>
                </div>
              )}

              {/* 最近 20 期逐期真實命中展開按鈕 */}
              <div className="cp-recent-toggle-row">
                <button
                  type="button"
                  className="dim-btn"
                  onClick={() => setShowRecent20(v => !v)}
                >
                  {showRecent20 ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                  {showRecent20 ? '收起最近 20 期逐期命中明細' : '睇最近 20 期逐期真實中幾多粒'}
                </button>
              </div>

              {showRecent20 && recent20Checks.length > 0 && (
                <div className="bt-table-scroll" style={{ marginTop: 10 }}>
                  <table className="bt-table">
                    <thead>
                      <tr>
                        <th>期號</th>
                        <th>開獎號碼（亮圈 = 命中）</th>
                        <th>真實命中</th>
                        {selected.length >= 6 && <th>獎級 / 固定獎</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {recent20Checks.map(r => (
                        <tr key={r.draw.draw} className={r.winningTickets > 0 ? 'bt-row-winner' : ''}>
                          <td className="mono">
                            <b>{r.draw.draw}</b>
                            <div className="bt-subcell">{r.draw.date}</div>
                          </td>
                          <td>
                            <div className="bt-balls-inline">
                              {r.draw.main.map(n => (
                                <span key={n} className={pickedSet.has(n) ? 'bt-ball-hit' : 'bt-ball-miss'}>
                                  <WaveBall n={n} />
                                </span>
                              ))}
                              <span className="plus" aria-hidden="true">+</span>
                              <span className={pickedSet.has(r.draw.special) ? 'bt-ball-hit' : 'bt-ball-miss'}>
                                <WaveBall n={r.draw.special} special />
                              </span>
                            </div>
                          </td>
                          <td className="mono">
                            <b className={r.mainHits >= 3 ? 'bt-pos' : ''}>
                              中 {r.mainHits} 主{r.specialHit ? '+特' : ''}
                            </b>
                          </td>
                          {selected.length >= 6 && (
                            <td className="mono">
                              {r.winningTickets > 0
                                ? `${r.highestTier}（${r.hasFloatingPrize ? '彩池+' : ''}$${r.fixedPrizeTotal.toLocaleString()}）`
                                : '—'}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      {/* 已保存嘅心水飛（自動對照當前所選期數，一目了然中幾多粒） */}
      {savedTickets.length > 0 && activeDraw && (
        <Card
          title={`我的已保存心水飛（${savedTickets.length} / ${MAX_SAVED} · 對照第 ${activeDraw.draw} 期）`}
          icon={<Bookmark size={16} />}
        >
          <div className="cp-saved-list">
            {savedTickets.map(t => {
              const chk = checkTicketAgainstDraw(t.nums, activeDraw, unitPrice);
              return (
                <div key={t.id} className={`cp-saved-row${chk.winningTickets > 0 ? ' win' : ''}`}>
                  <div className="cp-saved-balls">
                    <span className="bt-badge bt-badge-neutral">{t.nums.length} 字</span>
                    {t.nums.map(n => {
                      const hitMain = activeDraw.main.includes(n);
                      const hitSp = activeDraw.special === n;
                      return (
                        <span key={n} className={hitMain ? 'bt-ball-hit' : hitSp ? 'cp-hit-sp-sm' : 'bt-ball-miss'}>
                          <WaveBall n={n} special={hitSp} />
                        </span>
                      );
                    })}
                  </div>
                  <div className="cp-saved-meta">
                    <span className={`mono ${chk.winningTickets > 0 ? 'bt-pos' : ''}`}>
                      <b>中 {chk.mainHits} 主{chk.specialHit ? '+特' : ''}</b>
                      {chk.winningTickets > 0
                        ? ` · ${chk.highestTier}（${chk.hasFloatingPrize ? '彩池+' : ''}$${chk.fixedPrizeTotal.toLocaleString()}）`
                        : ''}
                    </span>
                    <div className="cp-saved-btns">
                      <button type="button" className="dim-btn" onClick={() => loadTicket(t.nums)}>載入</button>
                      <button type="button" className="dim-btn" onClick={() => removeTicket(t.id)} aria-label="刪除心水飛">
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* 即時歷史回顧 + 精確超幾何基準對照 */}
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
