// 2026 互動式 7×7 號碼熱力矩陣 — 柔和專業色階 + 波色標記 + 點選詳情與篩選
import { useMemo, useState } from 'react';
import { waveColor, waveLabel } from '../lib/colors';
import { WaveBall } from './WaveBall';

type FilterMode = 'all' | 'hot' | 'cold' | 'red' | 'blue' | 'green';

// 5-stop perceptually balanced thermal palette (deep slate → ocean → emerald → amber → crimson)
function thermalBg(ratio: number): string {
  const stops: [number, number, number][] = [
    [30, 58, 138],   // cold deep indigo
    [14, 116, 144],  // cool cyan-teal
    [4, 120, 87],    // balanced emerald
    [217, 119, 6],   // warm amber
    [190, 18, 60],   // hot crimson
  ];
  const scaled = Math.max(0, Math.min(1, ratio)) * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const t = scaled - idx;
  const a = stops[idx], b = stops[idx + 1];
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

export function Heatmap({ data }: { data: { num: number; count: number }[] }) {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [focused, setFocused] = useState<number | null>(null);

  const meta = useMemo(() => {
    const freqMap = new Map(data.map(d => [d.num, d.count]));
    const counts = Array.from({ length: 49 }, (_, i) => freqMap.get(i + 1) || 0);
    const max = Math.max(...counts);
    const min = Math.min(...counts);
    const avg = counts.reduce((s, c) => s + c, 0) / 49;
    const sorted = Array.from({ length: 49 }, (_, i) => ({ num: i + 1, count: counts[i] }))
      .sort((a, b) => b.count - a.count || a.num - b.num);
    const rankMap = new Map(sorted.map((x, idx) => [x.num, idx + 1]));
    const hotSet = new Set(sorted.slice(0, 10).map(x => x.num));
    const coldSet = new Set(sorted.slice(-10).map(x => x.num));
    return { freqMap, max, min, range: max - min || 1, avg, rankMap, hotSet, coldSet, topNum: sorted[0]?.num ?? 1 };
  }, [data]);

  const activeNum = focused ?? meta.topNum;
  const activeCount = meta.freqMap.get(activeNum) || 0;
  const activeRank = meta.rankMap.get(activeNum) || 1;
  const activeDiffPct = meta.avg > 0 ? ((activeCount - meta.avg) / meta.avg) * 100 : 0;

  const isMatch = (num: number) => {
    if (filter === 'all') return true;
    if (filter === 'hot') return meta.hotSet.has(num);
    if (filter === 'cold') return meta.coldSet.has(num);
    return waveColor(num) === filter;
  };

  const rows = [];
  for (let row = 0; row < 7; row++) {
    const rowCells = [];
    for (let col = 0; col < 7; col++) {
      const num = row * 7 + col + 1;
      const count = meta.freqMap.get(num) || 0;
      const ratio = (count - meta.min) / meta.range;
      const wc = waveColor(num);
      const dimmed = !isMatch(num);
      const isSelected = activeNum === num;

      rowCells.push(
        <button
          type="button"
          className={`heat-cell${dimmed ? ' heat-dim' : ''}${isSelected ? ' heat-active' : ''}`}
          key={num}
          style={{ background: thermalBg(ratio) }}
          title={`號碼 ${num}（${waveLabel(wc)}波）：${count} 次 · 第 ${meta.rankMap.get(num)} 名`}
          onMouseEnter={() => setFocused(num)}
          onFocus={() => setFocused(num)}
          onClick={() => setFocused(num)}
        >
          <span className={`heat-wave-dot heat-wave-${wc}`} aria-hidden="true" />
          <span className="heat-num">{num}</span>
          <span className="heat-count">{count}</span>
        </button>
      );
    }
    rows.push(<div className="heat-row" key={row}>{rowCells}</div>);
  }

  return (
    <div className="heatmap">
      <div className="heat-toolbar">
        <div className="heat-inspector">
          <WaveBall n={activeNum} />
          <div className="heat-inspector-text">
            <b>{activeCount} 次</b>
            <span>第 {activeRank}/49 名 · {waveLabel(waveColor(activeNum))}波 · {activeDiffPct >= 0 ? '+' : ''}{activeDiffPct.toFixed(1)}% 較平均</span>
          </div>
        </div>
        <div className="heat-filters" role="group" aria-label="篩選號碼">
          {([
            ['all', '全部'],
            ['hot', '最熱10'],
            ['cold', '最冷10'],
            ['red', '紅波'],
            ['blue', '藍波'],
            ['green', '綠波'],
          ] as [FilterMode, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={filter === id ? 'heat-pill active' : 'heat-pill'}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="heat-grid">{rows}</div>

      <div className="heat-legend">
        <span>冷（{meta.min}次）</span>
        <div className="heat-gradient" />
        <span>熱（{meta.max}次）</span>
      </div>
    </div>
  );
}
