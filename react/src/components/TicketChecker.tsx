// 自動核對 — 輸入飛（6 個號碼）→ 對比最新一期（6 主號 + 1 特別號）→ 計中獎
// 依香港賽馬會官方 $10 一注規則：只需揀 6 個號碼；特別號由攪珠開出，你揀嘅 6 個字中咗特別號即計中特別號
// 附全獎項精確機率 (三變量超幾何: P(K=k,S=s) = C(6,k)C(1,s)C(42,6-k-s)/C(49,6))
import { useState } from 'react';
import { Ball } from './Ball';
import { Card } from './Card';
import { prizeTiers, totalWinProb, predictStatic } from '../lib/analyzer';
import type { DashboardData, Draw } from '../lib/analyzer';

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
  dash?: DashboardData;
}

export function TicketChecker({ latestDraw, dash }: Props) {
  const [nums, setNums] = useState<string[]>(['', '', '', '', '', '']);
  const [result, setResult] = useState<string | null>(null);

  const check = () => {
    if (!latestDraw) { setResult('⚠️ 未有最新開獎數據'); return; }
    const myNums = nums.map(n => Number(n.trim()));
    if (myNums.some(n => !Number.isInteger(n) || n < 1 || n > 49)) {
      setResult('⚠️ 請輸入 6 個有效號碼（1-49）');
      return;
    }
    if (new Set(myNums).size !== 6) {
      setResult('⚠️ 6 個號碼唔可以重複');
      return;
    }
    const drawn = new Set(latestDraw.main);
    const hits = myNums.filter(n => drawn.has(n)).length;
    // 官方六合彩規則：你揀嘅 6 個號碼入面，有冇中到開出嘅特別號
    const spHit = myNums.includes(latestDraw.special);

    const tierKey = hits === 6 ? '頭獎'
      : hits === 5 && spHit ? '二獎'
      : hits === 5 ? '三獎'
      : hits === 4 && spHit ? '四獎'
      : hits === 4 ? '五獎'
      : hits === 3 && spHit ? '六獎'
      : hits === 3 ? '七獎'
      : '';
    const tierEmoji: Record<string, string> = { '頭獎': '🎉', '二獎': '🏆', '三獎': '🥈', '四獎': '🥉', '五獎': '💰', '六獎': '💵', '七獎': '💷' };
    const tier = tierKey ? `${tierEmoji[tierKey]} ${tierKey}！` : '😢 冇中獎';

    const amount = tierKey ? PRIZE_AMOUNTS[tierKey] : '';
    setResult(`中 ${hits} 個攪出號碼${spHit ? ' + 特別號' : ''} → ${tier}${amount ? `（${amount}）` : ''}`);
  };

  const handleNum = (i: number, v: string) => {
    const next = [...nums];
    next[i] = v.replace(/[^\d]/g, '').slice(0, 2);
    setNums(next);
  };

  // 一撳代入 AI 推薦頭 6 個主打號碼
  const fillAI = () => {
    if (!dash) return;
    const p = predictStatic(dash, 0);
    const main6 = p.reasons.slice(0, 6).map(r => String(r.num)).sort((a, b) => Number(a) - Number(b));
    setNums(main6);
    setResult(null);
  };

  // 49 波點揀鍵盤: 撳波填入下一個空位 / 撳已揀波移除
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
    if (empty < 0) return;  // 已滿 6 個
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
        {latestDraw ? (
          <>最新一期：<b>{latestDraw.draw}</b>（{latestDraw.date}）開出{' '}
            {latestDraw.main.map(n => <Ball key={n} n={n} cls="red" />)}
            <span className="plus">+</span><Ball n={latestDraw.special} cls="sp" />
          </>
        ) : <span>載入中…</span>}
      </div>

      {/* 快捷操作 */}
      <div className="check-actions">
        <button className="gen-btn" onClick={fillAI} disabled={!dash}>✨ 代入 AI 推薦（6 字主打）</button>
        <button className="note-toggle" onClick={clearAll}>🗑️ 清空</button>
        <span className="check-label">揀 6 個號碼（官方規則唔使另揀特別號，中特別號自動計）：</span>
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

      {result && <div className="check-result">{result}</div>}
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
          📊 單式一注總中獎機率（七獎或以上）：<b className="hitrate-good">{(totalWinProb() * 100).toFixed(4)}%</b>（約每 {(1 / totalWinProb()).toFixed(1)} 注中一注）· 四至七獎為馬會官方固定獎金（半注 $5 獎金減半）
        </div>
      </div>
    </Card>
  );
}
