import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import App from '../App';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8'));
const payouts = {
  source: 'hkjc',
  updated: '2026-08-29T14:00:00Z',
  count: 79,
  payouts: [
    { draw: '26/095', date: '29/08/2026', first: 8000000, second: 0, turnover: 18000000, total_fund: 25000000 },
    { draw: '26/094', date: '27/08/2026', first: 18000000, second: 500000, turnover: 22000000, total_fund: 30000000 },
    { draw: '26/093', date: '25/08/2026', first: 8000000, second: 0, turnover: 16000000, total_fund: 20000000 },
  ],
};
beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const data = url.includes('payouts.json') ? payouts : history;
    return { ok: true, json: async () => data } as Response;
  }) as unknown as typeof fetch;
});
afterEach(() => cleanup());
const bodyText = () => document.body.textContent || '';

describe('核心量化工具煙霧測試', () => {
  it('計算 → 縮水輪 渲染冇 NaN', async () => {
    render(<App />);
    await screen.findByText('📊 總覽', {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('🧮 計算'));
    fireEvent.click(screen.getByText('🌀 縮水輪'));
    await screen.findByText(/覆蓋設計/, {}, { timeout: 8000 });
    const b = bodyText();
    expect(b).toContain('縮水輪');
    expect(b).not.toContain('NaN');
    expect(b).not.toContain('Infinity');
  }, 20000);

  it('統計 → 派彩與 EV 渲染', async () => {
    render(<App />);
    await screen.findByText('📊 總覽', {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('📈 統計'));
    fireEvent.click(screen.getByText('💰 派彩與 EV'));
    await screen.findByText(/彩池幾大先值得買/, {}, { timeout: 8000 });
    expect(bodyText()).toContain('臨界彩池');
    expect(bodyText()).not.toContain('NaN');
    expect(bodyText()).not.toContain('Infinity');
  }, 20000);

  it('核對: 獎級機率表渲染', async () => {
    render(<App />);
    await screen.findByText('📊 總覽', {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('🧾 核對'));
    await screen.findByText(/自動核對/, {}, { timeout: 8000 });
    expect(bodyText()).toContain('單注機率');
    expect(bodyText()).toContain('總中獎機率');
    expect(bodyText()).not.toContain('NaN');
  }, 20000);
});
