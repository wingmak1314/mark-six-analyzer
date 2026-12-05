// 官方 HKJC 六合彩 6 字核對規則 + 固定獎金測試
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TicketChecker } from '../components/TicketChecker';
import type { Draw } from '../lib/analyzer';

const sampleDraw: Draw = {
  draw: '26/128',
  date: '05/12/2026',
  main: [15, 23, 25, 28, 39, 40],
  special: 29,
};

afterEach(() => cleanup());

function enterAndCheck(picked: number[]) {
  render(<TicketChecker latestDraw={sampleDraw} />);
  const inputs = document.querySelectorAll<HTMLInputElement>('input.check-num');
  expect(inputs.length).toBe(6);
  picked.forEach((n, i) => fireEvent.change(inputs[i], { target: { value: String(n) } }));
  fireEvent.click(screen.getByText('🔍 核對'));
  return document.querySelector('.check-result')?.textContent || '';
}

describe('TicketChecker (HKJC 官方 6 字規則)', () => {
  it('6 個全中攪出號碼 → 頭獎', () => {
    expect(enterAndCheck([15, 23, 25, 28, 39, 40])).toContain('頭獎');
  });

  it('5 個攪出號碼 + 1 個係開出嘅特別號 → 二獎 (唔使另揀第 7 個字)', () => {
    const res = enterAndCheck([15, 23, 25, 28, 39, 29]);
    expect(res).toContain('中 5 個攪出號碼 + 特別號');
    expect(res).toContain('二獎');
  });

  it('4 個攪出號碼 + 特別號 → 四獎 ($9,600)', () => {
    const res = enterAndCheck([15, 23, 25, 28, 29, 1]);
    expect(res).toContain('四獎');
    expect(res).toContain('$9,600');
  });

  it('4 個攪出號碼 → 五獎 ($640)', () => {
    const res = enterAndCheck([15, 23, 25, 28, 1, 2]);
    expect(res).toContain('五獎');
    expect(res).toContain('$640');
  });

  it('3 個攪出號碼 + 特別號 → 六獎 ($320)', () => {
    const res = enterAndCheck([15, 23, 25, 29, 1, 2]);
    expect(res).toContain('六獎');
    expect(res).toContain('$320');
  });

  it('3 個攪出號碼 → 七獎 ($40)', () => {
    const res = enterAndCheck([15, 23, 25, 1, 2, 3]);
    expect(res).toContain('七獎');
    expect(res).toContain('$40');
  });

  it('重複號碼顯示警告', () => {
    expect(enterAndCheck([15, 15, 25, 1, 2, 3])).toContain('重複');
  });
});
