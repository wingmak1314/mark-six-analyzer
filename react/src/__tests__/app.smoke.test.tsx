// Smoke test — 驗證精簡 6 大分頁結構、零重複與核心功能正常
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import App from '../App';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8'));

beforeAll(() => {
  globalThis.fetch = (async () => ({
    ok: true,
    json: async () => history,
  })) as unknown as typeof fetch;
});
afterEach(() => cleanup());

const bodyText = () => document.body.textContent || '';

describe('六合彩 App smoke (精簡 6 分頁版)', () => {
  it('總覽頁渲染 + 數據載入 + AI 7 字主打速覽', async () => {
    render(<App />);
    await screen.findByText(/第 \d+\/\d+ 期/, {}, { timeout: 8000 });
    expect(screen.getByText(/共 \d+ 期數據/)).toBeTruthy();
    expect(screen.getByText(/AI 7 字主打/)).toBeTruthy();
    expect(document.querySelectorAll('.dashboard-7balls .wave-ball').length).toBe(7);
    expect(document.querySelectorAll('.dashboard-7balls .wave-special').length).toBe(1);
  }, 20000);

  it('總覽 AI 7 字主打 → 一鍵跳去選號分頁', async () => {
    render(<App />);
    await screen.findByText(/AI 7 字主打/, {}, { timeout: 8000 });
    const goBtn = [...document.querySelectorAll('.gen-btn')].find(b => (b.textContent || '').includes('查看推薦理由'));
    expect(goBtn).toBeTruthy();
    fireEvent.click(goBtn!);
    await screen.findByText('🎯 AI 大數據推薦', {}, { timeout: 8000 });
  }, 20000);

  it('精簡導覽列：只有 6 個主分頁，無重複頁面', async () => {
    render(<App />);
    await screen.findByText('📊 總覽', {}, { timeout: 8000 });
    const tabs = [...document.querySelectorAll('.nav-btn')].map(b => b.textContent || '');
    expect(tabs).toEqual(['📊 總覽', '📅 開獎', '📈 統計', '🎯 選號', '🧮 計算', '🧾 核對']);
    expect(bodyText()).not.toContain('預測實驗室');
    expect(bodyText()).not.toContain('統計預測');
  }, 20000);

  it('計算分頁：複式 / 膽拖比較 / 縮水輪 三合一正常切換', async () => {
    render(<App />);
    await screen.findByText('📊 總覽', {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('🧮 計算'));
    await screen.findByText(/複式注數計算器/, {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('🎯 膽拖比較'));
    await screen.findByText(/自由 3\/4\/5 膽/, {}, { timeout: 8000 });
    fireEvent.click(screen.getByText('🌀 縮水輪'));
    await screen.findByText(/注數大減/, {}, { timeout: 8000 });
    expect(bodyText()).toContain('縮水輪');
  }, 20000);
});
