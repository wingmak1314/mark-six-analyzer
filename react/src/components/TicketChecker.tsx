// 自動核對 — 輸入飛（6 個號碼）→ 可選最新或過往期數（6 主號 + 1 特別號）→ 計中獎與獎金
// 依香港賽馬會官方 $10 一注規則：只需揀 6 個號碼；特別號由攪珠開出，你揀嘅 6 個字中咗特別號即計中特別號
import { useMemo, useState } from 'react';
import { Card } from './Card';
import { WaveBall } from './WaveBall';
import { checkTicketAgainstDraw, prizeTiers, totalWinProb } from '../lib/analyzer';
import type { Draw } from '../lib/analyzer';
import { sampleWithoutReplacement } from '../lib/backtest';

const PRIZE_AMOUNTS: Record<string, string> = {
  '頭獎': '最低 $800萬（彩池分派）',
  '二獎': '彩池分派（浮動）',
  '三獎': '彩池分派（浮動）',
  '四獎': '固定 $9,600',
  '五獎': '固定 $640',
  '六獎': '固定 $320',
  '七獎': '固定 $40',
};

function fmtOdds(odds: number): string {
  return odds >= 1_000_000 ? `1/${Math.round(odds / 1_000_000)}M` : `1/${Math.round(odds).toLocaleString()}`;
}

interface Props {
  latestDraw?: Draw;
  draws?: Draw[];
}

export function TicketChecker({ latestDraw, draws }: Props) {
  const [nums, setNums] = useState<string[]>(['', '', '', '', '', '']);
  const [selectedDrawId, setSelectedDrawId] = useState<string>('');
  const [result, setResult] = useState<string | null>(null);

  const availableDraws = useMemo(() => {
    if (draws && draws.length > 0) return draws.slice(0, 60);
    return latestDraw ? [latestDraw] : [];
  }, [draws, latestDraw]);

  const activeDraw = useMemo(() => {
    if (selectedDrawId) {
      const hit = availableDraws.find(d => d.draw === selectedDrawId);
      if (hit) return hit;
    }
    return latestDraw || availableDraws[0];
  }, [availableDraws, latestDraw, selectedDrawId]);

  const check = () => {
    if (!activeDraw) { setResult('⚠️ 未有最新開獎數據'); return; }
    const myNums = nums.map(n => Number(n.trim()));
    if (myNums.some(n => !Number.isInteger(n) || n < 1 || n > 49)) {
      setResult('⚠️ 請輸入 6 個有效號碼（1-49）');
      return;
    }
    if (new Set(myNums).size !== 6) {
      setResult('⚠️ 6 個號碼唔可以重複');
      return;
    }
    const res = checkTicketAgainstDraw(myNums, activeDraw, 10);
    const tierKey = res.highestTier ?? '';
    const tierEmoji: Record<string, string> = { '頭獎': '🎉', '二獎': '🏆', '三獎': '🥈', '四獎': '🥉', '五獎': '💰', '六獎': '💵', '七獎': '💷' };
    const tier = tierKey ? `${tierEmoji[tierKey]} ${tierKey}！` : '😢 冇中獎';
    const amount = tierKey ? PRIZE_AMOUNTS[tierKey] : '';
    const hitList = res.matchedMain.length > 0 ? `（命中：${res.matchedMain.join('、')}${res.specialHit ? ` + 特 ${activeDraw.special}` : ''}）` : '';
    setResult(`第 ${activeDraw.draw} 期：中 ${res.mainHits} 個攪出號碼${res.specialHit ? ' + 特別號' : ''} → ${tier}${amount ? `（${amount}）` : ''}${hitList}`);
  };

  const handleNum = (i: number, v: string) => {
    const next = [...nums];
    next[i] = v.replace(/[^\d]/g, '').slice(0, 2);
    setNums(next);
  };

  const fillRandom = () => {
    const picked = sampleWithoutReplacement(6, Math.random, 49).sort((a, b) => a - b).map(String);
    setNums(picked);
    setResult(null);
  };

  // 從「自選」載入已保存嘅 6 個號碼（如自選咗超過 6 個則取頭 6 個並提示複式可喺自選頁直接核對）
  const loadFromCustomPick = () => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('ms-custom-pick-v1') : null;
      if (!raw) { setResult('⚠️ 你未喺「自選」頁揀過號碼'); return; }
      const parsed = JSON.parse(raw) as { selected?: number[] };
      const sel = Array.isArray(parsed.selected) ? parsed.selected.filter(n => Number.isInteger(n) && n >= 1 && n <= 49) : [];
      if (sel.length < 6) { setResult(`⚠️ 你喺「自選」頁暫時只揀咗 ${sel.length} 個號碼（單式核對需要 6 個）`); return; }
      setNums(sel.slice(0, 6).map(String));
      setResult(sel.length > 6 ? `已載入前 6 個號碼；你嘅 ${sel.length} 字複式可直接喺「自選」頁即時核對全部注數。` : null);
    } catch {
      setResult('⚠️ 未能讀取自選號碼');
    }
  };

  const pickMain = (n: number) => {
    const s = String(n);
    const idx = nums.indexOf(s);
    if (idx >= 0) {
      const next = [...nums];
      next[idx] = '';
      setNums(next);
      return;
    }
    const empty = nums.indexOf('');
    if (empty < 0) return;
    const next = [...nums];
    next[empty] = s;
    setNums(next);
  };
  const clearAll = () => { setNums(['', '', '', '', '', '']); setResult(null); };

  const pickedSet = new Set(nums.filter(Boolean).map(Number));
  const tiers = prizeTiers();

  return (
    <Card title="🧾 自動核對 — 你買咗嘅飛中咗未？" icon="🧾">
      <div className="check-draw">
        {activeDraw ? (
          <>
            {availableDraws.length > 1 ? (
              <select
                value={activeDraw.draw}
                aria-label="選擇核對期數"
                onChange={e => { setSelectedDrawId(e.target.value); setResult(null); }}
                style={{ width: 'auto' }}
              >
                {availableDraws.map((d, idx) => (
                  <option key={d.draw} value={d.draw}>
                    {idx === 0 ? `最新 ${d.draw}（${d.date}）` : `${d.draw}（${d.date}）`}
                  </option>
                ))}
              </select>
            ) : (
              <span>最新一期：<b>{activeDraw.draw}</b>（{activeDraw.date}）開出</span>
            )}
            <span className="hist-balls">
              {activeDraw.main.map(n => (
                <span key={n} className={pickedSet.has(n) ? 'bt-ball-hit' : ''}>
                  <WaveBall n={n} />
                </span>
              ))}
              <span className="plus">+</span>
              <span className={pickedSet.has(activeDraw.special) ? 'cp-hit-sp-sm' : ''}>
                <WaveBall n={activeDraw.special} special />
              </span>
            </span>
          </>
        ) : <span>載入中…</span>}
      </div>

      {/* 快捷操作 */}
      <div className="check-actions">
        <button className="gen-btn" onClick={fillRandom}>隨機填入 6 字</button>
        <button className="dim-btn" onClick={loadFromCustomPick}>載入自選號碼</button>
        <button className="note-toggle" onClick={clearAll}>清空</button>
        <span className="check-label">單式揀 6 個號碼（7 字以上複式可直接喺「自選」頁即核對全部注數）：</span>
      </div>

      {/* 6 個號碼輸入 + 核對 */}
      <div className="check-inputs">
        <span className="check-label">你嘅 6 個號碼：</span>
        {nums.map((v, i) => (
          <input key={i} className="check-num" value={v} placeholder="1-49"
            onChange={e => handleNum(i, e.target.value)} inputMode="numeric" />
        ))}
        <button className="gen-btn" onClick={check}>🔍 核對</button>
      </div>
      <div className="keypad">
        {Array.from({ length: 49 }, (_, i) => i + 1).map(n => (
          <button
            key={n}
            className={pickedSet.has(n) ? 'keypad-ball picked' : 'keypad-ball'}
            onClick={() => pickMain(n)}
            type="button"
          >{n}</button>
        ))}
      </div>

      {result && <div className="check-result" role="status" aria-live="polite">{result}</div>}
      <div className="check-prizes">
        <table>
          <thead><tr><th>中獎條件</th><th>$10 一注獎金</th><th>單注機率</th></tr></thead>
          <tbody>
            {tiers.map(t => (
              <tr key={t.name}>
                <td>{t.name} — {t.main} 個攪出號碼{t.specialNeeded ? ' + 特別號' : ''}</td>
                <td>{PRIZE_AMOUNTS[t.name]}</td>
                <td>{fmtOdds(t.odds)}（{(t.prob * 100).toFixed(6)}%）</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="check-note">
          單式一注總中獎機率（七獎或以上）：<b className="hitrate-good">{(totalWinProb() * 100).toFixed(4)}%</b>（約每 {(1 / totalWinProb()).toFixed(1)} 注中一注）· 四至七獎為馬會官方固定獎金（半注 $5 獎金減半）
        </div>
      </div>
    </Card>
  );
}
