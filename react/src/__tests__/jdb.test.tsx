// 金多寶子分頁測試（位於「📈 統計 → 🏆 金多寶」）
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import App from '../App';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8'));
const jdb = JSON.parse(readFileSync(join(process.cwd(), '..', 'jdb.json'), 'utf8'));
const jdbDraws: { draw: string }[] = jdb.draws ?? jdb;
const N = jdbDraws.length;

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    const payload = url.includes('jdb.json') ? jdb : history;
    return { ok: true, json: async () => payload };
  }) as unknown as typeof fetch;
});
afterEach(() => cleanup());

async function openJdb() {
  render(<App />);
  fireEvent.click(await screen.findByText('📈 統計', {}, { timeout: 10000 }));
  fireEvent.click(await screen.findByText('🏆 金多寶', {}, { timeout: 10000 }));
}

describe('金多寶分頁', () => {
  it('切到金多寶頁, 見到全部金多寶記錄 + 2005 最舊期', async () => {
    await openJdb();
    const heading = await screen.findByText(new RegExp(`金多寶歷史（${N} 期`), {}, { timeout: 10000 });
    expect(heading).toBeTruthy();
    expect(screen.getByText('05/032')).toBeTruthy();
    expect(screen.getAllByText('復活節金多寶').length).toBeGreaterThan(0);
  }, 30000);

  it('49 號碼開出次數表 + 區間分佈總和正確', async () => {
    await openJdb();
    expect(await screen.findByText('合計（開出次數）', {}, { timeout: 10000 })).toBeTruthy();

    let rows = document.querySelectorAll('.jdbnum-row');
    expect(rows.length).toBe(15);

    const more = await screen.findByText(/顯示全部 49 個號碼/, {}, { timeout: 10000 });
    fireEvent.click(more);
    rows = document.querySelectorAll('.jdbnum-row');
    expect(rows.length).toBe(49);

    const num = (r: Element) => Number((r.querySelector('.jdbnum-total')?.textContent || '').match(/^\d+/)?.[0] || 0);
    const totals = [...rows].map(num);
    expect(totals[0]).toBe(Math.max(...totals));
    expect(totals[48]).toBe(Math.min(...totals));
    expect(totals.reduce((a, b) => a + b, 0)).toBe(N * 7);
    expect([...totals].sort((a, b) => b - a)).toEqual(totals);

    const cell = (r: Element, i: number) => Number(r.children[i].textContent?.match(/^\d+/)?.[0] || 0);
    const mains = [...rows].map(r => cell(r, 2));
    const sps = [...rows].map(r => cell(r, 3));
    expect(mains.reduce((a, b) => a + b, 0)).toBe(N * 6);
    expect(sps.reduce((a, b) => a + b, 0)).toBe(N);
    rows.forEach((r, i) => expect(mains[i] + sps[i]).toBe(totals[i]));

    const rgs = document.querySelectorAll('.jdbrange-row');
    expect(rgs.length).toBe(5);
    const m = (r: Element, i: number) => Number(r.children[i].textContent?.match(/^\d+/)?.[0] || 0);
    const rMain = [...rgs].map(r => m(r, 1));
    const rSp = [...rgs].map(r => m(r, 2));
    const rTot = [...rgs].map(r => m(r, 3));
    expect(rMain.reduce((a, b) => a + b, 0)).toBe(N * 6);
    expect(rSp.reduce((a, b) => a + b, 0)).toBe(N);
    expect(rTot).toEqual(rMain.map((v, i) => v + rSp[i]));
    expect([...rgs].map(r => m(r, 4))).toEqual([10, 10, 10, 10, 9].map(sz => Math.round(N * 7 * sz / 49)));

    const body = document.body.textContent || '';
    expect(body).toContain(`金多寶歷史（${N} 期 · 2005-2026）`);
    expect(body).toContain(`49 個號碼開出次數（${N} 期金多寶）`);
  }, 30000);
});
