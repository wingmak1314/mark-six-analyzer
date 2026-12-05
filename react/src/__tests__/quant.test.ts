// 組合數學與縮水輪測試 — 獎級精確機率 / 覆蓋縮水
import { describe, it, expect } from 'vitest';
import { prizeTiers, totalWinProb, TOTAL_COMBOS } from '../lib/analyzer';
import { coveringWheel } from '../lib/quant';

describe('獎級精確機率 (三變量超幾何)', () => {
  it('七獎組合數同手算一致', () => {
    const tiers = prizeTiers();
    expect(tiers.find(t => t.name === '頭獎')!.combos).toBe(1);
    expect(tiers.find(t => t.name === '二獎')!.combos).toBe(6);
    expect(tiers.find(t => t.name === '三獎')!.combos).toBe(252);
    expect(tiers.find(t => t.name === '四獎')!.combos).toBe(630);
    expect(tiers.find(t => t.name === '五獎')!.combos).toBe(12915);
    expect(tiers.find(t => t.name === '六獎')!.combos).toBe(17220);
    expect(tiers.find(t => t.name === '七獎')!.combos).toBe(229600);
  });

  it('總中獎機率 = 260624 / 13983816 ≈ 1.8637%', () => {
    const tiers = prizeTiers();
    const total = tiers.reduce((s, t) => s + t.combos, 0);
    expect(total).toBe(260624);
    expect(total / TOTAL_COMBOS).toBeCloseTo(0.018637, 5);
    expect(totalWinProb()).toBeCloseTo(0.018637, 5);
  });

  it('七獎機率 = 1/60.91', () => {
    const seven = prizeTiers().find(t => t.name === '七獎')!;
    expect(seven.odds).toBeCloseTo(60.9096, 2);
  });

  it('全部獎級組合數加埋唔超過總組合數', () => {
    const sum = prizeTiers().reduce((s, t) => s + t.combos, 0);
    expect(sum).toBeLessThan(TOTAL_COMBOS);
  });
});

describe('覆蓋縮水輪 (貪婪 Set Cover)', () => {
  it('10 碼 中4保3 縮水後 < 原複式 210 注', () => {
    const pool = Array.from({ length: 10 }, (_, i) => i + 1);
    const r = coveringWheel(pool, 6, 3, 4);
    expect(r.fullCount).toBe(210);
    expect(r.tickets.length).toBeLessThan(210);
    expect(r.tickets.length).toBeGreaterThan(0);
  });

  it('所有縮水注都係 6 個唔重複號碼', () => {
    const pool = Array.from({ length: 10 }, (_, i) => i + 1);
    const r = coveringWheel(pool, 6, 3, 4);
    for (const t of r.tickets) {
      expect(t.length).toBe(6);
      expect(new Set(t).size).toBe(6);
      for (const n of t) expect(pool).toContain(n);
    }
  });

  it('覆蓋驗證: 每個 4 號子集都至少被一注覆蓋 ≥3 個', () => {
    const pool = Array.from({ length: 10 }, (_, i) => i + 1);
    const r = coveringWheel(pool, 6, 3, 4);
    const subsets: number[][] = [];
    const rec = (start: number, cur: number[]) => {
      if (cur.length === 4) { subsets.push([...cur]); return; }
      for (let i = start; i < pool.length; i++) { cur.push(pool[i]); rec(i + 1, cur); cur.pop(); }
    };
    rec(0, []);
    for (const sub of subsets) {
      const covered = r.tickets.some(t => {
        let inter = 0;
        for (const n of sub) if (t.includes(n)) inter++;
        return inter >= 3;
      });
      expect(covered).toBe(true);
    }
  });
});
