// 全站渲染 DOUBLE CHECK — 逐個主分頁與子分頁檢查 crash/NaN/空白/未捕獲錯誤
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import App from '../App';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8'));
const jdb = JSON.parse(readFileSync(join(process.cwd(), '..', 'jdb.json'), 'utf8'));
const backtestReport = JSON.parse(readFileSync(join(process.cwd(), 'public', 'backtest_report.json'), 'utf8'));
const payouts = {
  source: 'hkjc', updated: 'x', count: 5,
  payouts: [
    { draw: '26/095', date: '29/08/2026', first: 4149710, second: 500000, turnover: 20000000, total_fund: 28000000 },
    { draw: '26/094', date: '27/08/2026', first: 8000000, second: 0, turnover: 18000000, total_fund: 25000000 },
    { draw: '26/093', date: '25/08/2026', first: 18000000, second: 300000, turnover: 22000000, total_fund: 30000000 },
    { draw: '26/092', date: '22/08/2026', first: 8000000, second: 0, turnover: 15000000, total_fund: 20000000 },
    { draw: '26/091', date: '20/08/2026', first: 13000000, second: 200000, turnover: 19000000, total_fund: 26000000 },
  ],
};

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const data = url.includes('backtest_report.json')
      ? backtestReport
      : url.includes('payouts.json')
        ? payouts
        : url.includes('jdb.json')
          ? jdb
          : history;
    return { ok: true, json: async () => data } as Response;
  }) as unknown as typeof fetch;
  (globalThis as Record<string, unknown>).__jsErrors = [] as string[];
  window.addEventListener('error', (e) => ((globalThis as Record<string, unknown>).__jsErrors as string[]).push(String(e.message)));
});
afterEach(() => cleanup());

const bodyText = () => document.body.textContent || '';
const jsErrors = () => ((globalThis as Record<string, unknown>).__jsErrors as string[]) || [];
const assertClean = () => {
  expect(jsErrors()).toEqual([]);
  expect(bodyText()).not.toContain('NaN');
  expect(bodyText()).not.toContain('Infinity');
  expect(bodyText()).not.toContain('undefined');
  expect(bodyText().length).toBeGreaterThan(50);
};

async function openTab(mainTab: string, subTab: string | null, expectTitle: RegExp) {
  render(<App />);
  await screen.findByText('總覽', {}, { timeout: 8000 });
  fireEvent.click(screen.getAllByText(mainTab)[0]);
  if (subTab) fireEvent.click(screen.getAllByText(subTab)[0]);
  await screen.findByText(expectTitle, {}, { timeout: 10000 });
  await new Promise(r => setTimeout(r, 200));
  return bodyText();
}

describe('全站渲染檢查 (精簡 6 分頁)', () => {
  it('總覽', async () => {
    render(<App />);
    await screen.findByText(/第 \d+\/\d+ 期/, {}, { timeout: 8000 });
    assertClean();
  }, 20000);

  it('開獎記錄', async () => {
    await openTab('開獎', null, /歷史開獎記錄/);
    assertClean();
  }, 20000);

  it('統計 → 頻率冷熱', async () => {
    await openTab('統計', '頻率冷熱', /主號碼頻率/);
    assertClean();
  }, 20000);

  it('統計 → 波色走勢', async () => {
    await openTab('統計', '波色走勢', /紅・藍・綠波色分析/);
    assertClean();
    expect(bodyText()).toContain('號碼走勢圖');
  }, 20000);

  it('統計 → 派彩與 EV', async () => {
    await openTab('統計', '派彩與 EV', /彩池幾大先值得買/);
    assertClean();
    expect(bodyText()).toContain('臨界彩池');
  }, 20000);

  it('統計 → 金多寶', async () => {
    await openTab('統計', '金多寶', /金多寶歷史/);
    assertClean();
  }, 20000);

  it('回測研究室（兩張科學圖表 + 數據表）', async () => {
    await openTab('回測', null, /可重現選號回測研究室/);
    assertClean();
    expect(bodyText()).toContain('圖 1：0–6 粒主號命中');
    expect(bodyText()).toContain('圖 2：公平開獎全流程模擬分布圖');
    expect(bodyText()).toContain('呢段測試未見優於隨機嘅證據');
  }, 20000);

  it('自選 → 手動自選號碼（自定數量 + 49 球鍵盤）', async () => {
    await openTab('自選', '手動自選', /手動自選號碼/);
    assertClean();
    fireEvent.click(screen.getByText('7 個'));
    fireEvent.click(screen.getByText(/全隨機重抽 7 個/));
    expect(bodyText()).toContain('已揀 7 / 7 個');
    expect(bodyText()).toContain('超幾何理論基準');
    assertClean();
  }, 20000);

  it('自選 → 條件選號 (10組唔重複)', async () => {
    await openTab('自選', '條件選號', /智能隨機選號器/);
    fireEvent.click(screen.getByText('🎯 生成號碼'));
    await new Promise(r => setTimeout(r, 300));
    const rows = [...document.querySelectorAll('.gen-set')];
    const sets = rows.map(r => [...r.querySelectorAll('.ball')].map(b => b.textContent).sort().join(','));
    assertClean();
    if (sets.length > 1) expect(new Set(sets).size).toBe(sets.length);
  }, 20000);

  it('計算 → 複式 / 膽拖比較 / 縮水輪', async () => {
    await openTab('計算', null, /複式注數計算器/);
    assertClean();
    fireEvent.click(screen.getByText('膽拖比較'));
    await screen.findByText(/自由 3\/4\/5 膽/, {}, { timeout: 8000 });
    assertClean();
    fireEvent.click(screen.getByText('縮水輪'));
    await screen.findByText(/注數大減/, {}, { timeout: 8000 });
    assertClean();
  }, 20000);

  it('核對 (官方 6 字 + 獎級機率)', async () => {
    await openTab('核對', null, /自動核對/);
    assertClean();
    expect(bodyText()).toContain('單注機率');
    expect(bodyText()).toContain('總中獎機率');
  }, 20000);

  it('黑夜模式切換', async () => {
    render(<App />);
    await screen.findByText(/第 \d+\/\d+ 期/, {}, { timeout: 8000 });
    const toggle = document.querySelector('.theme-toggle');
    expect(toggle).toBeTruthy();
    fireEvent.click(toggle!);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    assertClean();
    localStorage.clear();
  }, 20000);
});
