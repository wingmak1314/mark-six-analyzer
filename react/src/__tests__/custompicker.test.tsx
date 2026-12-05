// 手動自選號碼 + 條件選號自定數量測試
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CustomPicker } from '../components/CustomPicker';
import { SmartGenerator } from '../components/SmartGenerator';
import type { Draw } from '../lib/analyzer';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8')) as Draw[];

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('CustomPicker（手動自選號碼 + 自定數量）', () => {
  it('支援預設 6 個同自定切換至 8 個 / 10 個號碼，並計算正確複式注數與超幾何理論均值', () => {
    render(<CustomPicker history={history} />);
    expect(screen.getByText('已揀 0 / 6 個')).toBeTruthy();

    // 切換到 8 個號碼
    fireEvent.click(screen.getByText('8 個'));
    expect(screen.getByText('已揀 0 / 8 個')).toBeTruthy();

    // 手動點選 8 個號碼
    const keypad = document.querySelector('.cp-keypad')!;
    const keys = [...keypad.querySelectorAll<HTMLButtonElement>('button.cp-key')];
    expect(keys.length).toBe(49);
    for (const idx of [0, 6, 13, 20, 27, 34, 41, 48]) {
      fireEvent.click(keys[idx]);
    }
    expect(screen.getByText('已揀 8 / 8 個')).toBeTruthy();

    // 8 個字複式 = C(8,6) = 28 注 ($280)，理論均值 = 6*8/49 ≈ 0.980
    const body = document.body.textContent || '';
    expect(body).toContain('28 注');
    expect(body).toContain('$280');
    expect(body).toContain('0.980 粒');

    // 揀滿後未選嘅球應 disabled
    expect(keys[1].disabled).toBe(true);

    // 調低目標數量到 6 個 → 自動截斷到 6 個
    fireEvent.click(screen.getByText('6 個（單式）'));
    expect(screen.getByText('已揀 6 / 6 個')).toBeTruthy();
    expect(document.body.textContent || '').toContain('1 注');
  });

  it('支援手動揀 3 個再用「隨機補齊剩餘」補滿自定 10 個，且保留原本 3 個', () => {
    render(<CustomPicker history={history} />);
    fireEvent.click(screen.getByText('10 個'));
    const keys = [...document.querySelectorAll<HTMLButtonElement>('.cp-keypad button.cp-key')];
    fireEvent.click(keys[4]);  // 5
    fireEvent.click(keys[14]); // 15
    fireEvent.click(keys[24]); // 25
    expect(screen.getByText('已揀 3 / 10 個')).toBeTruthy();

    fireEvent.click(screen.getByText(/隨機補齊剩餘/));
    expect(screen.getByText('已揀 10 / 10 個')).toBeTruthy();
    const trayBalls = [...document.querySelectorAll('.cp-tray-balls .wave-ball')].map(b => Number(b.textContent));
    expect(trayBalls.length).toBe(10);
    expect(new Set(trayBalls).size).toBe(10);
    expect(trayBalls).toContain(5);
    expect(trayBalls).toContain(15);
    expect(trayBalls).toContain(25);
  });

  it('支援自由輸入任意 1–20 數量（例如 9 個）與清空', () => {
    render(<CustomPicker history={history} />);
    const input = screen.getByLabelText('自定號碼數量輸入') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '9' } });
    expect(screen.getByText('已揀 0 / 9 個')).toBeTruthy();

    fireEvent.click(screen.getByText(/全隨機重抽 9 個/));
    expect(screen.getByText('已揀 9 / 9 個')).toBeTruthy();

    fireEvent.click(screen.getByText('清空'));
    expect(screen.getByText('已揀 0 / 9 個')).toBeTruthy();
  });
});

describe('SmartGenerator（條件選號自定每組號碼數）', () => {
  it('可自定每組生成 8 個不重複號碼', () => {
    render(<SmartGenerator lastNumbers={history[0].main} history={history} />);
    fireEvent.click(screen.getByText('8 個'));
    fireEvent.click(screen.getByText('🎯 生成號碼'));
    const rows = [...document.querySelectorAll('.gen-set')];
    expect(rows.length).toBe(5);
    for (const row of rows) {
      const nums = [...row.querySelectorAll('.ball')].map(b => Number(b.textContent));
      expect(nums.length).toBe(8);
      expect(new Set(nums).size).toBe(8);
    }
  });
});
