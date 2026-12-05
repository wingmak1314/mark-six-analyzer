import { useMemo, useState } from 'react';
import { WaveBall } from './WaveBall';
import { countConsec } from '../lib/analyzer';
import type { Draw } from '../lib/analyzer';

export function HistoryTable({ draws }: { draws: Draw[] }) {
  const [year, setYear] = useState('all');
  const [month, setMonth] = useState('all');
  const [drawNo, setDrawNo] = useState('');
  const [dateQ, setDateQ] = useState('');
  const [numQ, setNumQ] = useState('');
  const [showAll, setShowAll] = useState(false);

  const years = useMemo(() => {
    const s = new Set<string>();
    for (const d of draws) s.add('20' + d.draw.split('/')[0]);
    return [...s].sort((a, b) => b.localeCompare(a));
  }, [draws]);

  const months = useMemo(() => ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'], []);

  const parsedNumQuery = useMemo(() => {
    const tokens = numQ.split(/[\s,、]+/).map(s => Number(s.trim())).filter(n => Number.isInteger(n) && n >= 1 && n <= 49);
    return [...new Set(tokens)];
  }, [numQ]);

  const filtered = useMemo(() => {
    let list = draws;
    if (year !== 'all') list = list.filter(d => '20' + d.draw.split('/')[0] === year);
    if (month !== 'all') {
      const mm = (d: Draw) => d.date.split('/')[1];
      list = list.filter(d => mm(d) === month);
    }
    if (drawNo.trim()) {
      const q = drawNo.trim().toLowerCase();
      list = list.filter(d => {
        const [, no] = d.draw.split('/');
        return d.draw.toLowerCase().includes(q) || no.toLowerCase().includes(q) || no.replace(/^0+/, '').includes(q);
      });
    }
    if (dateQ.trim()) {
      const q = dateQ.trim();
      list = list.filter(d => d.date.includes(q) || d.date.replace(/^0/, '').includes(q) || d.date.split('/')[1].includes(q));
    }
    if (parsedNumQuery.length > 0) {
      list = list.filter(d => parsedNumQuery.every(n => d.main.includes(n) || d.special === n));
    }
    return list;
  }, [draws, year, month, drawNo, dateQ, parsedNumQuery]);

  const visible = showAll ? filtered : filtered.slice(0, 100);
  const total = draws.length;
  const querySet = useMemo(() => new Set(parsedNumQuery), [parsedNumQuery]);

  return (
    <>
      <div className="filter-bar">
        <select value={year} aria-label="篩選年份" onChange={e => setYear(e.target.value)}>
          <option value="all">全部年份</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={month} aria-label="篩選月份" onChange={e => setMonth(e.target.value)}>
          <option value="all">全部月份</option>
          {months.map(m => <option key={m} value={m}>{Number(m)}月</option>)}
        </select>
        <input
          type="text"
          aria-label="搜尋期號"
          autoComplete="off"
          spellCheck={false}
          placeholder="期號搜尋 (如: 26/128)…"
          value={drawNo}
          onChange={e => setDrawNo(e.target.value)}
        />
        <input
          type="text"
          aria-label="搜尋日期"
          autoComplete="off"
          spellCheck={false}
          placeholder="日期 (如: 05/12)…"
          value={dateQ}
          onChange={e => setDateQ(e.target.value)}
          className="date-search"
        />
        <input
          type="text"
          aria-label="搜尋包含號碼"
          autoComplete="off"
          spellCheck={false}
          placeholder="含號碼 (如: 30 或 15,28)…"
          value={numQ}
          onChange={e => setNumQ(e.target.value)}
          className="date-search"
        />
        <span className="filter-count">
          {year !== 'all' || month !== 'all' || drawNo || dateQ || numQ ? `搵到 ${filtered.length} 期` : `共 ${total} 期`}
        </span>
      </div>

      <div className="history-table">
        {visible.map(d => {
          const sorted = [...d.main].sort((a, b) => a - b);
          const cons = countConsec(sorted);
          return (
            <div className="hist-row" key={d.draw}>
              <span className="hist-draw">{d.draw}</span>
              <span className="hist-date">{d.date}</span>
              <span className="hist-balls">
                {d.main.map(n => (
                  <span key={n} className={querySet.has(n) ? 'bt-ball-hit' : ''}>
                    <WaveBall n={n} />
                  </span>
                ))}
                <span className="plus">+</span>
                <span className={querySet.has(d.special) ? 'cp-hit-sp-sm' : ''}>
                  <WaveBall n={d.special} special />
                </span>
              </span>
              {cons > 0 && <span className="hist-tag">連號×{cons}</span>}
            </div>
          );
        })}
        {visible.length === 0 && <div className="no-result">冇搵到符合嘅期數</div>}
      </div>

      {!showAll && filtered.length > 100 && (
        <button className="load-more" onClick={() => setShowAll(true)}>
          顯示全部 {filtered.length} 期
        </button>
      )}
    </>
  );
}
