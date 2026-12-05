// 覆蓋設計縮水工具 — 貪婪 Set Cover 縮水輪
// 誠實立場: 呢個係「覆蓋結構與注數成本」工具, 唔提高單注中獎機率
import { comb } from './analyzer';

// ── 覆蓋設計 C(v,k,t,m) — 貪婪 Set Cover 縮水輪 ──
// 問題: 揀 v 個號碼, 買 k 碼注, 保證「任何 m 個中獎號碼都至少有一注中 ≥t 個」
// 貪婪解法 (啟發式, 唔係最優; v≥14 NP-Hard)
export interface WheelResult {
  tickets: number[][];
  fullCount: number;      // 原複式注數
  guarantee: string;      // e.g. "中4保3"
  tooBig?: boolean;
}

function combinations<T>(arr: T[], k: number): T[][] {
  const out: T[][] = [];
  const rec = (start: number, cur: T[]) => {
    if (cur.length === k) { out.push([...cur]); return; }
    for (let i = start; i < arr.length; i++) {
      cur.push(arr[i]);
      rec(i + 1, cur);
      cur.pop();
    }
  };
  rec(0, []);
  return out;
}

export function coveringWheel(pool: number[], k = 6, t = 3, m = 4): WheelResult {
  const fullCount = comb(pool.length, k);
  const targets = combinations(pool, m);
  const candidates = combinations(pool, k);
  // 防爆: candidates × targets > 約 4M 就唔計 (v=13 上限)
  if (targets.length * candidates.length > 4_000_000) {
    return { tickets: [], fullCount, guarantee: `${m}保${t}`, tooBig: true };
  }
  const coverage: boolean[][] = candidates.map(c => {
    const cs = new Set(c);
    return targets.map(s => {
      let inter = 0;
      for (const x of s) if (cs.has(x)) inter++;
      return inter >= t;
    });
  });
  const uncovered = new Set<number>(targets.map((_, i) => i));
  const chosen: number[][] = [];
  let guard = 0;
  while (uncovered.size > 0 && guard++ < 5000) {
    let best = -1, bestScore = -1;
    for (let i = 0; i < coverage.length; i++) {
      let cnt = 0;
      for (const u of uncovered) if (coverage[i][u]) cnt++;
      if (cnt > bestScore) { bestScore = cnt; best = i; }
    }
    if (best < 0 || bestScore === 0) break;
    chosen.push([...candidates[best]].sort((a, b) => a - b));
    for (const u of uncovered) if (coverage[best][u]) uncovered.delete(u);
  }
  return { tickets: chosen, fullCount, guarantee: `${m}保${t}` };
}
