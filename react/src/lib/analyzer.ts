// 六合彩分析引擎 — 純前端靜態統計工具（只做描述性統計與精確組合機率，唔做虛假預測）
export interface Draw {
  draw: string;
  date: string;
  main: number[];
  special: number;
}

export interface DashboardData {
  total_draws: number;
  first_draw: string;
  last_draw: string;
  last_date: string;
  last_numbers: number[];
  last_special: number;
  freq_top: { num: number; count: number }[];
  freq_bottom: { num: number; count: number }[];
  special_top: { num: number; count: number }[];
  odd_even: [string, number][];
  size: [string, number][];
  tail: [string, number][];
  zones: [string, number][];
  consec_pct: number;
  repeat_avg: number;
  cooccur: { pair: string; count: number }[];
  gaps: { num: number; gap: number }[];
  freq_all?: { num: number; count: number }[];
  days_ago?: { num: number; days: number }[];
  last_seen?: { num: number; date: string }[];
  combo2?: { nums: string; count: number }[];
  combo3?: { nums: string; count: number }[];
  consec2?: { nums: string; count: number }[];
  consec3?: { nums: string; count: number }[];
  recent_freq?: { num: number; count: number }[];
}

// ── 共用機率數學 (ComboCalc / DanTuoCompare / TicketChecker 共用) ──
export function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1);
  return Math.round(r);
}

export const TOTAL_COMBOS = comb(49, 6); // 13,983,816

// 膽拖系統機率: r 膽 + n 拖, P(成個系統至少一注中 target 個主號碼)
export function systemProb(r: number, n: number, target: number): number {
  const slots = 6 - r;
  if (r < 1 || slots < 1 || r + n < 6) return 0;
  let p = 0;
  for (let x = 0; x <= Math.min(r, 6); x++) {
    const z = target - x;
    if (z > slots) continue;
    const pX = comb(r, x) * comb(49 - r, 6 - x) / TOTAL_COMBOS;
    if (pX === 0) continue;
    if (z <= 0) { p += pX; continue; }
    for (let y = 0; y <= Math.min(6 - x, n); y++) {
      const pY = comb(n, y) * comb(49 - r - n, 6 - x - y) / comb(49 - r, 6 - x);
      if (pY === 0) continue;
      if (z >= Math.max(0, slots - (n - y)) && z <= Math.min(slots, y)) p += pX * pY;
    }
  }
  return Math.min(p, 1);
}

// 複式 k 個字: P(至少中 target 個主號碼)
export function systemProbFushi(k: number, target: number): number {
  if (k < 6) return 0;
  let p = 0;
  for (let j = target; j <= Math.min(6, k); j++) {
    p += comb(k, j) * comb(49 - k, 6 - j) / TOTAL_COMBOS;
  }
  return Math.min(p, 1);
}

// 單式一注: P(中 target+ 個主號碼)
export function singleTicketProb(target: number): number {
  let p = 0;
  for (let j = target; j <= 6; j++) p += comb(6, j) * comb(43, 6 - j) / TOTAL_COMBOS;
  return p;
}

// ── 全獎項精確解析解 (三變量超幾何) ──
// P(K=k, S=s) = C(6,k)·C(1,s)·C(42,6-k-s) / C(49,6)
export interface PrizeTier {
  name: string;
  main: number;
  specialNeeded: boolean;
  combos: number;
  prob: number;
  odds: number;
}

export function prizeTiers(): PrizeTier[] {
  const tier = (name: string, k: number, s: number): PrizeTier => {
    const combos = comb(6, k) * comb(1, s) * comb(42, 6 - k - s);
    return { name, main: k, specialNeeded: s === 1, combos, prob: combos / TOTAL_COMBOS, odds: TOTAL_COMBOS / combos };
  };
  return [
    tier('頭獎', 6, 0),
    tier('二獎', 5, 1),
    tier('三獎', 5, 0),
    tier('四獎', 4, 1),
    tier('五獎', 4, 0),
    tier('六獎', 3, 1),
    tier('七獎', 3, 0),
  ];
}

export function totalWinProb(): number {
  const tiers = prizeTiers();
  return tiers.reduce((s, t) => s + t.combos, 0) / TOTAL_COMBOS;
}

export function recentFreq(draws: Draw[], window = 50): { num: number; count: number }[] {
  const f: Record<number, number> = {};
  for (const d of draws.slice(0, window)) {
    for (const n of d.main) f[n] = (f[n] || 0) + 1;
  }
  return Object.entries(f).map(([num, count]) => ({ num: Number(num), count }));
}

export function countConsec(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  let c = 0;
  for (let i = 0; i < s.length - 1; i++) if (s[i + 1] === s[i] + 1) c++;
  return c;
}

export function analyzeStatic(draws: Draw[]): DashboardData {
  const N = draws.length;
  const full = draws.map(d => d.main);
  const freq: Record<number, number> = {};
  const spFreq: Record<number, number> = {};
  for (const d of draws) {
    for (const n of d.main) freq[n] = (freq[n] || 0) + 1;
    spFreq[d.special] = (spFreq[d.special] || 0) + 1;
  }
  const oe: Record<string, number> = {};
  const sd: Record<string, number> = {};
  const tail: Record<string, number> = {};
  const zones: Record<string, number> = {};
  for (const d of full) {
    const odd = d.filter(n => n % 2 === 1).length;
    oe[`${odd}奇${6 - odd}偶`] = (oe[`${odd}奇${6 - odd}偶`] || 0) + 1;
    const small = d.filter(n => n <= 24).length;
    sd[`${small}細${6 - small}大`] = (sd[`${small}細${6 - small}大`] || 0) + 1;
    for (const n of d) {
      tail[`尾${n % 10}`] = (tail[`尾${n % 10}`] || 0) + 1;
      const z = n <= 10 ? '1-10' : n <= 20 ? '11-20' : n <= 30 ? '21-30' : n <= 40 ? '31-40' : '41-49';
      zones[z] = (zones[z] || 0) + 1;
    }
  }
  let consec = 0;
  for (const d of full) {
    const s = [...d].sort((a, b) => a - b);
    if (s.some((n, i) => i < 5 && s[i + 1] === n + 1)) consec++;
  }
  const co: Record<string, number> = {};
  for (const d of full) {
    const s = [...d].sort((a, b) => a - b);
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 6; j++) {
      co[`${s[i]},${s[j]}`] = (co[`${s[i]},${s[j]}`] || 0) + 1;
    }
  }
  const sorted = (o: Record<string, number>): [string, number][] =>
    Object.entries(o).sort((a, b) => b[1] - a[1]);

  const gaps: Record<number, number> = {};
  const lastSeen: Record<number, string> = {};
  for (let n = 1; n <= 49; n++) {
    gaps[n] = N;
    for (let i = 0; i < N; i++) {
      if (draws[i].main.includes(n) || draws[i].special === n) { gaps[n] = i; lastSeen[n] = draws[i].date; break; }
    }
  }

  const daysAgo: Record<number, number> = {};
  const now = new Date();
  for (let n = 1; n <= 49; n++) {
    if (lastSeen[n]) {
      const [dd, mm, yyyy] = lastSeen[n].split('/').map(Number);
      const d = new Date(yyyy, mm - 1, dd);
      daysAgo[n] = Math.max(0, Math.floor((now.getTime() - d.getTime()) / 86400000));
    } else {
      daysAgo[n] = 9999;
    }
  }

  const combo2: Record<string, number> = {};
  const combo3: Record<string, number> = {};
  const consec2: Record<string, number> = {};
  const consec3: Record<string, number> = {};
  for (const d of full) {
    const s = [...d].sort((a, b) => a - b);
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 6; j++) {
      combo2[`${s[i]},${s[j]}`] = (combo2[`${s[i]},${s[j]}`] || 0) + 1;
    }
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 5; j++) for (let k = j + 1; k < 6; k++) {
      combo3[`${s[i]},${s[j]},${s[k]}`] = (combo3[`${s[i]},${s[j]},${s[k]}`] || 0) + 1;
    }
    for (let i = 0; i < 5; i++) {
      if (s[i + 1] === s[i] + 1) consec2[`${s[i]},${s[i + 1]}`] = (consec2[`${s[i]},${s[i + 1]}`] || 0) + 1;
    }
    for (let i = 0; i < 4; i++) {
      if (s[i + 2] === s[i + 1] + 1 && s[i + 1] === s[i] + 1) {
        consec3[`${s[i]},${s[i + 1]},${s[i + 2]}`] = (consec3[`${s[i]},${s[i + 1]},${s[i + 2]}`] || 0) + 1;
      }
    }
  }
  const toList = (o: Record<string, number>, n: number) =>
    sorted(o).slice(0, n).map(([nums, count]) => ({ nums, count }));

  return {
    total_draws: N,
    first_draw: draws[N - 1].draw,
    last_draw: draws[0].draw,
    last_date: draws[0].date,
    last_numbers: draws[0].main,
    last_special: draws[0].special,
    freq_top: sorted(freq).slice(0, 15).map(([num, count]) => ({ num: Number(num), count })),
    freq_bottom: sorted(freq).slice(-10).map(([num, count]) => ({ num: Number(num), count })),
    freq_all: Object.entries(freq).map(([num, count]) => ({ num: Number(num), count })).sort((a, b) => a.num - b.num),
    special_top: sorted(spFreq).slice(0, 8).map(([num, count]) => ({ num: Number(num), count })),
    odd_even: sorted(oe).slice(0, 6),
    size: sorted(sd).slice(0, 6),
    tail: sorted(tail).slice(0, 10),
    zones: sorted(zones).slice(0, 5),
    consec_pct: Math.round(consec / N * 100),
    repeat_avg: (() => {
      if (N < 2) return 0;
      let sum = 0;
      for (let i = 0; i < N - 1; i++) {
        const cur = new Set(draws[i].main);
        sum += draws[i + 1].main.filter(n => cur.has(n)).length;
      }
      return Math.round(sum / (N - 1) * 100) / 100;
    })(),
    cooccur: sorted(co).slice(0, 15).map(([pair, count]) => ({ pair, count })),
    gaps: Object.entries(gaps).map(([num, gap]) => ({ num: Number(num), gap })),
    combo2: toList(combo2, 15),
    combo3: toList(combo3, 15),
    consec2: toList(consec2, 15),
    consec3: toList(consec3, 15),
    days_ago: Object.entries(daysAgo).map(([num, days]) => ({ num: Number(num), days })),
    last_seen: Object.entries(lastSeen).map(([num, date]) => ({ num: Number(num), date })),
    recent_freq: recentFreq(draws, 50),
  };
}
