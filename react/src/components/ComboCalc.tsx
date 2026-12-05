// 複式注數計算器 — 揀 N 個號碼, 即時計注數同成本
import { useMemo, useState } from 'react';
import { Ball } from './Ball';
import { Card } from './Card';
import { comb, TOTAL_COMBOS } from '../lib/analyzer';

const PRICE = 10; // 全注 $10 / 半注 $5
const QUICK_COUNTS = [6, 7, 8, 9, 10, 12, 15, 16] as const;

export function ComboCalc() {
  const [selected, setSelected] = useState<number[]>([]);

  const toggle = (n: number) => {
    setSelected(prev =>
      prev.includes(n) ? prev.filter(x => x !== n) : [...prev, n].sort((a, b) => a - b)
    );
  };

  const quickSetCount = (k: number) => {
    setSelected(Array.from({ length: k }, (_, i) => i + 1));
  };

  const result = useMemo(() => {
    const k = selected.length;
    const tickets = comb(k, 6);
    const cost = tickets * PRICE;
    const costHalf = tickets * 5;
    const T = TOTAL_COMBOS;
    const jackpot = tickets / T;
    const p5 = (comb(k, 5) * (49 - k) + comb(k, 6)) / T;
    const p4 = (comb(k, 4) * comb(49 - k, 2) + comb(k, 5) * (49 - k) + comb(k, 6)) / T;
    const p3 = (comb(k, 3) * comb(49 - k, 3) + comb(k, 4) * comb(49 - k, 2) + comb(k, 5) * (49 - k) + comb(k, 6)) / T;
    return { k, tickets, cost, costHalf, jackpot, p5, p4, p3 };
  }, [selected]);

  return (
    <Card title="🧮 複式注數計算器" icon="🧮">
      <div className="cp-count-bar" style={{ marginBottom: 10 }}>
        <span className="check-label">快捷試算字數：</span>
        <div className="cp-presets">
          {QUICK_COUNTS.map(k => (
            <button
              key={k}
              type="button"
              className={selected.length === k ? 'dim-btn active' : 'dim-btn'}
              onClick={() => quickSetCount(k)}
            >
              {k} 個字
            </button>
          ))}
        </div>
      </div>
      <div className="comboselect">
        <span className="check-label">或手動點選號碼（最少 6 個，最多 16 個）：</span>
        <div className="combo-grid">
          {Array.from({ length: 49 }, (_, i) => i + 1).map(n => (
            <button
              key={n}
              className={`combo-cell ${selected.includes(n) ? 'combo-on' : ''}`}
              onClick={() => toggle(n)}
              disabled={selected.length >= 16 && !selected.includes(n)}
            >
              <Ball n={n} cls={selected.includes(n) ? 'red' : 'gray'} />
            </button>
          ))}
        </div>
      </div>
      {result.k >= 6 && (
        <div className="combo-result">
          <div className="combo-row"><span>📝 複式 {result.k} 個字</span><b>{result.tickets.toLocaleString()} 注</b></div>
          <div className="combo-row"><span>💰 成本（全注 $10 / 半注 $5）</span><b>${result.cost.toLocaleString()} / ${result.costHalf.toLocaleString()}</b></div>
          <div className="combo-row"><span>🎯 頭獎機率（中6）</span><b>1 / {Math.round(1 / result.jackpot).toLocaleString()}</b></div>
          <div className="combo-row"><span>🥈 中 5+ 個字</span><b>1 / {Math.round(1 / result.p5).toLocaleString()}</b></div>
          <div className="combo-row"><span>🥉 中 4+ 個字</span><b>1 / {Math.round(1 / result.p4).toLocaleString()}</b></div>
          <div className="combo-row"><span>⚖️ 中 3+ 個字機率</span><b>{(100 * result.p3).toFixed(2)}%</b></div>
        </div>
      )}
      {result.k < 6 && <div className="check-note">仲要揀多 {6 - result.k} 個號碼先計到（最少 6 個先係一注）</div>}
      <div className="gen-note">
        💡 複式 = 買晒所有包含你揀嘅號碼嘅組合。例如 8 個字 = C(8,6) = 28 注 = $280（半注 $140）。
      </div>
    </Card>
  );
}
