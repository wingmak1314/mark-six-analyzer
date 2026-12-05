// 下次開獎倒數 — 依馬會官方二四六時間表（21:15 截止售票 · 21:30 攪珠）及農曆新年休市窗口計算
import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

const DAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
const DRAW_DAYS = [2, 4, 6];

// 農曆新年休市窗口 (與 scripts/marksix_data_watchdog.py 同步)
const CNY_PAUSE_RANGES: readonly [string, string][] = [
  ['2026-02-14', '2026-02-24'],
  ['2027-02-03', '2027-02-13'],
  ['2028-01-22', '2028-02-01'],
];

function isInCnyPause(yyyy: number, mm: number, dd: number): boolean {
  const iso = `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  return CNY_PAUSE_RANGES.some(([start, end]) => iso >= start && iso <= end);
}

function nextDrawInfo(nowMs: number) {
  const hk = new Date(nowMs + 8 * 3600 * 1000);
  const nowMin = hk.getUTCHours() * 60 + hk.getUTCMinutes();

  let offset = 0;
  while (offset < 21) {
    const cand = new Date(hk);
    cand.setUTCDate(cand.getUTCDate() + offset);
    const dow = cand.getUTCDay();
    const yyyy = cand.getUTCFullYear();
    const mm = cand.getUTCMonth() + 1;
    const dd = cand.getUTCDate();
    const isPastDrawToday = offset === 0 && nowMin >= 21 * 60 + 30;
    if (DRAW_DAYS.includes(dow) && !isPastDrawToday && !isInCnyPause(yyyy, mm, dd)) {
      cand.setUTCHours(21, 30, 0, 0);
      const salesClosed = offset === 0 && nowMin >= 21 * 60 + 15;
      return {
        day: DAYS[dow],
        date: `${dd}/${mm}/${yyyy}`,
        isToday: offset === 0,
        salesClosed,
        diff: cand.getTime() - hk.getTime(),
      };
    }
    offset++;
  }

  return { day: '—', date: '—', isToday: false, salesClosed: false, diff: 0 };
}

export function Countdown() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const nxt = nextDrawInfo(now);
  const diff = Math.max(0, nxt.diff);
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);

  return (
    <div className="countdown">
      <div className="countdown-inner">
        <span className="cd-label">
          <Clock size={14} aria-hidden="true" />
          下次開獎（{nxt.day} {nxt.date}）
        </span>
        <span className="cd-time">
          {d > 0 ? `${d}日 ` : ''}{String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
        </span>
        {nxt.isToday && (
          <span className="cd-today">
            <i className="cd-dot" aria-hidden="true" />
            {nxt.salesClosed ? '已截止售票 · 21:30 攪珠' : '今日 21:15 截售 · 21:30 攪珠'}
          </span>
        )}
      </div>
    </div>
  );
}
