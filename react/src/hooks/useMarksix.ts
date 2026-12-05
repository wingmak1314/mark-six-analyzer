// 數據 hooks — 純靜態載入 history_full.json 及離線回測報告 backtest_report.json
import { useQuery } from '@tanstack/react-query';
import { analyzeStatic } from '../lib/analyzer';
import type { DashboardData, Draw } from '../lib/analyzer';
import type { BacktestReport } from '../lib/backtest';

// module-level memo: dashboard 與 history 共用同一份 raw fetch
let rawCache: Promise<Draw[]> | null = null;

async function loadRaw(): Promise<Draw[]> {
  if (!rawCache) {
    rawCache = fetch('history_full.json', { cache: 'no-store' })
      .then(async r => {
        if (!r.ok) throw new Error(`history_full.json ${r.status}`);
        return await r.json() as Draw[];
      })
      .catch(e => { rawCache = null; throw e; });
  }
  return rawCache;
}

async function loadDashboard(): Promise<DashboardData> {
  return analyzeStatic(await loadRaw());
}

async function loadBacktestReport(): Promise<BacktestReport> {
  const r = await fetch('backtest_report.json', { cache: 'no-store' });
  if (!r.ok) throw new Error(`backtest_report.json ${r.status}`);
  return await r.json() as BacktestReport;
}

export function useDashboard() {
  return useQuery({ queryKey: ['dashboard'], queryFn: loadDashboard, staleTime: 60_000, retry: 1 });
}

export function useHistory() {
  return useQuery({ queryKey: ['history', 'all'], queryFn: loadRaw, staleTime: 60_000, retry: 1 });
}

export function useBacktestReport() {
  return useQuery({ queryKey: ['backtest-report'], queryFn: loadBacktestReport, staleTime: 300_000, retry: 1 });
}
