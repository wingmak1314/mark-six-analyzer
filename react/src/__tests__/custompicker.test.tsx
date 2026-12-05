// 手動自選號碼 + 官方單式/複式即時核對 + 保存心水飛 + 條件選號自定數量測試
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CustomPicker } from '../components/CustomPicker';
import { SmartGenerator } from '../components/SmartGenerator';
import { checkTicketAgainstDraw, comb } from '../lib/analyzer';
import type { Draw } from '../lib/analyzer';

const history = JSON.parse(readFileSync(join(process.cwd(), '..', 'history_full.json'), 'utf8')) as Draw[];

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('checkTicketAgainstDraw（官方 HKJC 單式 / 複式精確核對數學）', () => {
  const draw: Draw = {
    draw: '26/128',
    date: '05/12/2026',
    main: [15, 23, 25, 28, 39, 40],
    special: 29,
  };

  it('7 字複式中 4 主 + 特別號 → 四獎 2 注 + 五獎 1 注 + 六獎 4 注 = 7 注 ($21,120 全注 / $10,560 半注)', () => {
    const picked = [15, 23, 25, 28, 29, 1, 2]; // 4 main + 1 special + 2 miss
    const full = checkTicketAgainstDraw(picked, draw, 10);
    expect(full.mainHits).toBe(4);
    expect(full.specialHit).toBe(true);
    expect(full.totalMatched).toBe(5);
    expect(full.totalTickets).toBe(7);
    expect(full.winningTickets).toBe(7);
    expect(full.highestTier).toBe('四獎');
    expect(full.tiers.find(t => t.name === '四獎')!.notes).toBe(2);
    expect(full.tiers.find(t => t.name === '五獎')!.notes).toBe(1);
    expect(full.tiers.find(t => t.name === '六獎')!.notes).toBe(4);
    expect(full.fixedPrizeTotal).toBe(2 * 9600 + 1 * 640 + 4 * 320); // $21,120

    const half = checkTicketAgainstDraw(picked, draw, 5);
    expect(half.fixedPrizeTotal).toBe(10560);
    expect(half.totalCost).toBe(35);
  });

  it('8 字複式全中 6 主 + 特別號 → 頭獎 1 + 二獎 6 + 三獎 6 + 四獎 15 = C(8,6) = 28 注', () => {
    const picked = [15, 23, 25, 28, 29, 39, 40, 1];
    const res = checkTicketAgainstDraw(picked, draw, 10);
    expect(res.totalTickets).toBe(comb(8, 6));
    expect(res.tiers.find(t => t.name === '頭獎')!.notes).toBe(1);
    expect(res.tiers.find(t => t.name === '二獎')!.notes).toBe(6);
    expect(res.tiers.find(t => t.name === '三獎')!.notes).toBe(6);
    expect(res.tiers.find(t => t.name === '四獎')!.notes).toBe(15);
    expect(res.winningTickets).toBe(28);
    expect(res.hasFloatingPrize).toBe(true);
    expect(res.fixedPrizeTotal).toBe(15 * 9600);
  });

  it('揀少於 6 個號碼（例如 4 個）一樣顯示真實命中幾多粒，但注數為 0', () => {
    const res = checkTicketAgainstDraw([15, 23, 29, 1], draw, 10);
    expect(res.mainHits).toBe(2);
    expect(res.specialHit).toBe(true);
    expect(res.totalMatched).toBe(3);
    expect(res.totalTickets).toBe(0);
    expect(res.winningTickets).toBe(0);
  });
});

describe('CustomPicker（手動自選號碼 + 即時開獎核對 + 保存心水飛）', () => {
  it('支援預設 6 個同自定切換至 8 個號碼，並計算正確複式注數與超幾何理論均值', () => {
    render(<CustomPicker history={history} />);
    expect(screen.getByText('已揀 0 / 6 個')).toBeTruthy();

    fireEvent.click(screen.getByText('8 個'));
    expect(screen.getByText('已揀 0 / 8 個')).toBeTruthy();

    const keypad = document.querySelector('.cp-keypad')!;
    const keys = [...keypad.querySelectorAll<HTMLButtonElement>('button.cp-key')];
    expect(keys.length).toBe(49);
    for (const idx of [0, 6, 13, 20, 27, 34, 41, 48]) {
      fireEvent.click(keys[idx]);
    }
    expect(screen.getByText('已揀 8 / 8 個')).toBeTruthy();

    const body = document.body.textContent || '';
    expect(body).toContain('28 注');
    expect(body).toContain('$280');
    expect(body).toContain('0.980 粒');
    expect(keys[1].disabled).toBe(true);

    fireEvent.click(screen.getByText('6 個（單式）'));
    expect(screen.getByText('已揀 6 / 6 個')).toBeTruthy();
    expect(document.body.textContent || '').toContain('1 注');
  });

  it('揀完即時核對最新一期真實中幾多粒、顯示複式獎金、切換半注、保存心水飛同展開近 20 期明細', () => {
    render(<CustomPicker history={history} />);
    const latest = history[0];
    // 揀 7 字：4 個最新期主號 + 最新期特別號 + 2 個唔中嘅號碼
    fireEvent.click(screen.getByText('7 個'));
    const missPool = Array.from({ length: 49 }, (_, i) => i + 1).filter(n => !latest.main.includes(n) && n !== latest.special);
    const pick7 = [...latest.main.slice(0, 4), latest.special, missPool[0], missPool[1]];
    const keys = [...document.querySelectorAll<HTMLButtonElement>('.cp-keypad button.cp-key')];
    for (const n of pick7) fireEvent.click(keys[n - 1]);

    // 驗證即時核對橫幅同獎金
    expect(document.body.textContent || '').toContain('真實中咗 4 個主號 + 特別號（共 5 粒）');
    expect(document.body.textContent || '').toContain('$21,120');

    // 切換 $5 半注 → 獎金自動減半為 $10,560
    fireEvent.click(screen.getByText('$5 半注'));
    expect(document.body.textContent || '').toContain('$10,560');

    // 保存心水飛
    fireEvent.click(screen.getByText('保存心水飛'));
    expect(document.body.textContent || '').toContain('我的已保存心水飛（1 / 10');
    expect(document.body.textContent || '').toContain('中 4 主+特');

    // 展開近 20 期明細
    fireEvent.click(screen.getByText('睇最近 20 期逐期真實中幾多粒'));
    expect(document.body.textContent || '').toContain(history[5].draw);
  });

  it('支援手動揀 3 個再用「隨機補齊剩餘」補滿自定 10 個，且保留原本 3 個', () => {
    render(<CustomPicker history={history} />);
    fireEvent.click(screen.getByText('10 個'));
    const keys = [...document.querySelectorAll<HTMLButtonElement>('.cp-keypad button.cp-key')];
    fireEvent.click(keys[4]);
    fireEvent.click(keys[14]);
    fireEvent.click(keys[24]);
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

  it('支援 URL ?nums=... 分享連結自動載入號碼，並顯示馬會官方頭／二獎真實派彩金額', () => {
    const latest = history[0];
    window.history.replaceState(null, '', `/?tab=pick&nums=${latest.main.join(',')}`);
    const payouts = [
      { draw: latest.draw, date: latest.date, first: 99_453_020, second: 1_063_250, turnover: 212_335_010, total_fund: 169_583_973 },
    ];
    render(<CustomPicker history={history} payouts={payouts} />);
    expect(screen.getByText('已揀 6 / 6 個')).toBeTruthy();
    const body = document.body.textContent || '';
    expect(body).toContain('真實中咗 6 個主號');
    expect(body).toContain('$99,453,020（官方派彩）');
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
