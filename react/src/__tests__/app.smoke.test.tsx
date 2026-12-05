// Smoke test — 驗證精簡 6 大分頁結構、可重現回測研究室與核心功能正常
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import App from '../App';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8'));
const backtestReport = JSON.parse(readFileSync(join(process.cwd(), 'public', 'backtest_report.json'), 'utf8'));

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const data = url.includes('backtest_report.json') ? backtestReport : history;
    return { ok: true, json: async () => data } as Response;
  }) as unknown as typeof fetch;
});
afterEach(() => cleanup());

const bodyText = () => document.body.textContent || '';

describe('六合彩回測研究室 App smoke (精簡 6 分頁版)', () => {
  it('總覽頁渲染 + 數據載入 + 回測結論速覽', async () => {
    render(<App />);
    await screen.findByText(/第 \d+\/\d+ 期/, {}, { timeout: 8000 });
    expect(bodyText()).toMatch(/共\s*\d+\s*期數據/);
    expect(await screen.findByText(/可重現回測結論速覽/, {}, { timeout: 8000 })).toBeTruthy();
    expect(bodyText()).toContain('呢段測試未見優於隨機嘅證據');
  }, 20000);

  it('總覽回測速覽 → 一鍵跳去回測研究室並顯示兩張科學圖表與數據表', async () => {
    render(<App />);
    await screen.findByText(/可重現回測結論速覽/, {}, { timeout: 8000 });
    const goBtn = [...document.querySelectorAll('.gen-btn')].find(b => (b.textContent || '').includes('進入回測研究室'));
    expect(goBtn).toBeTruthy();
    fireEvent.click(goBtn!);
    await screen.findByText(/圖 1：0–6 粒主號命中/, {}, { timeout: 8000 });
    expect(bodyText()).toContain('圖 2：公平開獎全流程模擬分布圖');
    expect(bodyText()).toContain('k = 7 粒（主比較）');
    expect(bodyText()).toContain('k = 10 粒（探索）');
    expect(bodyText()).toContain('k = 15 粒（探索）');
    // 切換探索組 k=10
    fireEvent.click(screen.getByText('k = 10 粒（探索）'));
    await screen.findByText(/探索 \(k=10\)/, {}, { timeout: 8000 });
  }, 20000);

  it('精簡導覽列：7 個清晰主分頁（含專屬自選分頁），無 AI 必中預測', async () => {
    render(<App />);
    await screen.findByText('總覽', {}, { timeout: 8000 });
    const tabs = [...document.querySelectorAll('.nav-btn')].map(b => (b.textContent || '').trim());
    expect(tabs).toEqual(['總覽', '開獎', '統計', '回測', '自選', '計算', '核對']);
    expect(bodyText()).not.toContain('AI 大數據推薦');
    expect(bodyText()).not.toContain('推薦命中率');
  }, 20000);

  it('計算分頁：複式 / 膽拖比較 / 縮水輪 三合一正常切換', async () => {
    render(<App />);
    await screen.findByText('總覽', {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('計算'));
    await screen.findByText(/複式注數計算器/, {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('膽拖比較'));
    await screen.findByText(/自由 3\/4\/5 膽/, {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('縮水輪'));
    await screen.findByText(/注數大減/, {}, { timeout: 8000 });
    expect(bodyText()).toContain('縮水輪');
  }, 20000);
});
