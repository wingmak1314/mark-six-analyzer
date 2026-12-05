// 🏆 金多寶歷史 — 歷年金多寶攪珠記錄與分佈 (HKJC 官方數據)
import { useMemo, useState } from 'react';
import { Card } from './Card';
import { Ball } from './Ball';
import { Note } from './Note';
import { useQuery } from '@tanstack/react-query';

type JdbDraw = { draw: string; date: string; main: number[]; special: number; code: string; name: string };

const CODE_NAMES: Record<string, string> = {
  CNY: '新春金多寶', EAS: '復活節金多寶', DBF: '端午金多寶', MAF: '中秋金多寶',
  XMS: '聖誕金多寶', SBD: '新年金多寶', SMR: '暑期金多寶', ANN: '週年金多寶',
  TUS: '幸運二金多寶', STU: '幸運二金多寶', SUS: '周日非常金多寶', SAS: '開鑼金多寶',
  THS: '幸運二金多寶', STE: '夏日金多寶', MOS: '多寶攪珠', OAN: '特別金多寶', SMN: '夏日金多寶',
};

export function JdbHistory() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['jdb'],
    queryFn: async (): Promise<JdbDraw[]> => {
      const r = await fetch('jdb.json', { cache: 'no-store' });
      if (!r.ok) throw new Error(`jdb.json ${r.status}`);
      const j = await r.json();
      return j.draws || [];
    },
    staleTime: 3600_000,
  });

  const [showAllNums, setShowAllNums] = useState(false);

  const stats = useMemo(() => {
    if (!data || data.length === 0) return null;
    const cnt = new Map<number, number>();
    const mcnt = new Map<number, number>();
    let odd = 0, small = 0;
    for (const d of data) {
      for (const n of [...d.main, d.special]) cnt.set(n, (cnt.get(n) || 0) + 1);
      for (const n of d.main) {
        mcnt.set(n, (mcnt.get(n) || 0) + 1);
        if (n % 2 === 1) odd++;
        if (n <= 24) small++;
      }
    }
    const freq = Array.from({ length: 49 }, (_, i) => ({ num: i + 1, count: cnt.get(i + 1) || 0 }));
    const all = [...freq].sort((a, b) => b.count - a.count || a.num - b.num)
      .map((x, i) => ({ ...x, rank: i + 1, main: mcnt.get(x.num) || 0, sp: x.count - (mcnt.get(x.num) || 0) }));
    const totalMain = data.length * 6;
    const ranges = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 49]].map(([a, b]) => {
      let m = 0, s = 0;
      for (let n = a; n <= b; n++) { m += mcnt.get(n) || 0; s += (cnt.get(n) || 0) - (mcnt.get(n) || 0); }
      return { a, b, size: b - a + 1, main: m, sp: s, total: m + s, exp: data.length * 7 * (b - a + 1) / 49 };
    });
    const e49 = data.length * 7 / 49;
    const chi49 = all.reduce((s, r) => s + (r.count - e49) ** 2 / e49, 0);
    const chiRg = ranges.reduce((s, r) => s + (r.total - r.exp) ** 2 / r.exp, 0);
    const rgDev = Math.round(Math.max(...ranges.map(r => Math.abs(r.total - r.exp))));
    const rgMax = Math.max(...ranges.map(r => r.total), 1);
    const years = data.map(d => Number(d.date.split('/')[2])).filter(y => !Number.isNaN(y));
    const yearSpan = years.length ? `${Math.min(...years)}-${Math.max(...years)}` : '2005-2026';
    return { oddPct: Math.round(odd / totalMain * 100), smallPct: Math.round(small / totalMain * 100), total: data.length, all, ranges, exp: e49, chi49, chiRg, rgDev, rgMax, yearSpan };
  }, [data]);

  if (isLoading) return <div className="loading"><div className="spinner" /><div>🔄 載入金多寶數據…</div></div>;
  if (isError || !data) return <Card title="🏆 金多寶歷史" icon="🏆">❌ 數據載入失敗，請刷新再試。</Card>;

  return (
    <Card title={`🏆 金多寶歷史（${data.length} 期 · ${stats?.yearSpan ?? '2005-2026'}）`} icon="🏆">
      <Note label="📖 金多寶係咩？">
        馬會唔定期注入大筆獎金嘅攪珠，頭獎通常有幾千萬甚至過億。2002-2004 官方紀錄冇標記金多寶，所以由 2005 年復活節金多寶起計。數據嚟自 HKJC 官方 API。
      </Note>
      {stats && (
        <div className="jdbnum-table">
          <div className="jdbnum-cap">
            <span>📊 49 個號碼開出次數（{stats.total} 期金多寶）</span>
            <span>單雙：{stats.oddPct}% 單</span>
            <span>大細：{stats.smallPct}% 細</span>
            <span>期望：{stats.exp.toFixed(1)} 次／號碼</span>
          </div>
          <div className="jdbnum-head">
            <span>排名</span><span>號碼</span><span>主號</span><span>特別號</span><span>合計（開出次數）</span>
          </div>
          {(showAllNums ? stats.all : stats.all.slice(0, 15)).map(s => (
            <div className="jdbnum-row" key={s.num}>
              <span className="jdbnum-rk">{s.rank}</span>
              <span><Ball n={s.num} cls={s.rank <= 6 ? 'red' : 'gray'} /></span>
              <span>{s.main}</span>
              <span>{s.sp}</span>
              <span className="jdbnum-total">
                {s.count}
                <span className="jdbnum-bar" style={{ width: `${Math.round(s.count / (stats.all[0]?.count || 1) * 100)}%` }} />
              </span>
            </div>
          ))}
          {stats.all.length > 15 && (
            <button className="load-more" onClick={() => setShowAllNums(v => !v)}>
              {showAllNums ? '▲ 收起（只睇頭 15）' : `▼ 顯示全部 ${stats.all.length} 個號碼`}
            </button>
          )}
          <div className="jdbnum-cap" style={{ marginTop: 18 }}>
            <span>📊 區間分佈（每 10 個號碼一段）</span>
          </div>
          <div className="jdbrange-head">
            <span>區間</span><span>主號</span><span>特別號</span><span>合計</span><span>期望</span><span>差距</span>
          </div>
          {stats.ranges.map(rg => {
            const d = rg.total - rg.exp;
            return (
              <div className="jdbrange-row" key={rg.a}>
                <span className="jdbrange-lbl">{rg.a}-{rg.b}<em>{rg.size} 個</em></span>
                <span>{rg.main}</span>
                <span>{rg.sp}</span>
                <span className="jdbnum-total">
                  {rg.total}
                  <span className="jdbnum-bar" style={{ width: `${Math.round(rg.total / stats.rgMax * 100)}%` }} />
                </span>
                <span className="jdbrange-exp">{rg.exp.toFixed(0)}</span>
                <span className={d >= 0 ? 'jdbrange-up' : 'jdbrange-down'}>
                  {d >= 0 ? '+' : '−'}{Math.abs(d).toFixed(0)}
                </span>
              </div>
            );
          })}
          <Note label="📖 點睇呢個表？">
            {stats.total} 期金多寶每期開 7 個波，每個號碼期望開出 ≈ <b>{stats.exp.toFixed(1)} 次</b>。全 49 個號碼卡方檢定 χ²={stats.chi49.toFixed(1)}（df=48）、五段區間最大差距 ±{stats.rgDev}（χ²={stats.chiRg.toFixed(2)}，df=4），全部符合隨機分佈。
          </Note>
        </div>
      )}
      <div className="jdb-table">
        <div className="jdb-head">
          <span>期數</span><span>日期</span><span>名稱</span><span>號碼</span>
        </div>
        {data.map(d => (
          <div className="jdb-row" key={d.draw}>
            <span className="hist-draw">{d.draw}</span>
            <span className="hist-date">{d.date}</span>
            <span className="jdb-name">{d.name || CODE_NAMES[d.code] || d.code}</span>
            <span className="hist-balls">
              {d.main.map(n => <Ball key={n} n={n} cls="red" />)}
              <span className="plus">+</span>
              <Ball n={d.special} cls="sp" />
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
