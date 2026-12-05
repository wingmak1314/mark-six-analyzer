import { Suspense, lazy, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  LayoutGrid, CalendarDays, BarChart3, FlaskConical, Hand, Calculator, CheckCircle2,
  Sun, Moon, Flame, Star, Clock, Snowflake, Users, Link2, Layers, Hash,
  Palette, Coins, Trophy, Shuffle, Grid3X3, ArrowRight, ShieldCheck, AlertTriangle,
} from 'lucide-react';
import { useDashboard, useHistory, useBacktestReport, usePayouts } from './hooks/useMarksix';
import type { Draw } from './lib/analyzer';
import type { BacktestReport } from './lib/backtest';
import { WaveBall } from './components/WaveBall';
import { Ball } from './components/Ball';
import { Card } from './components/Card';
import { Hero } from './components/Hero';
import { Heatmap } from './components/Heatmap';
import { SmartGenerator } from './components/SmartGenerator';
import { TicketChecker } from './components/TicketChecker';
import { Countdown } from './components/Countdown';
import { BetCalc } from './components/BetCalc';
import { CustomPicker } from './components/CustomPicker';
import { ErrorBoundary } from './components/ErrorBoundary';
import './App.css';

// Lazy-load heavy secondary tab views to shrink initial homepage JS bundle (vercel-react-best-practices: bundle-dynamic-imports)
const HistoryTable = lazy(() => import('./components/HistoryTable').then(m => ({ default: m.HistoryTable })));
const ColorAnalysis = lazy(() => import('./components/ColorAnalysis').then(m => ({ default: m.ColorAnalysis })));
const TrendChart = lazy(() => import('./components/TrendChart').then(m => ({ default: m.TrendChart })));
const PayoutTrend = lazy(() => import('./components/PayoutTrend').then(m => ({ default: m.PayoutTrend })));
const JdbHistory = lazy(() => import('./components/JdbHistory').then(m => ({ default: m.JdbHistory })));
const BacktestLab = lazy(() => import('./components/BacktestLab').then(m => ({ default: m.BacktestLab })));

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
});

type Tab = 'dashboard' | 'history' | 'stats' | 'backtest' | 'pick' | 'calc' | 'checker';
type StatsSub = 'freq' | 'color' | 'payout' | 'jdb';
type PickSub = 'manual' | 'gen';

const VALID_TABS = new Set<Tab>(['dashboard', 'history', 'stats', 'backtest', 'pick', 'calc', 'checker']);

function readInitialTab(): Tab {
  try {
    if (typeof window === 'undefined') return 'dashboard';
    const params = new URLSearchParams(window.location.search);
    if (params.get('nums')) return 'pick';
    const t = params.get('tab') as Tab | null;
    if (t && VALID_TABS.has(t)) return t;
  } catch {}
  return 'dashboard';
}

function TabFallback() {
  return (
    <div className="loading" style={{ minHeight: 180 }}>
      <div className="spinner" />
      <div>載入分頁模組…</div>
    </div>
  );
}

// ── 頻率與冷熱統計 ──
function StatsTable({ title, icon, headers, rows, renderRow }: {
  title: string; icon: ReactNode; headers: string[];
  rows: unknown[]; renderRow: (r: any) => ReactNode;
}) {
  return (
    <Card title={title} icon={icon}>
      <div className="tongji-table">
        <div className="tongji-head" data-cols={headers.length}>{headers.map(h => <span key={h}>{h}</span>)}</div>
        {rows.map((r, i) => <div className="tongji-row" data-cols={headers.length} key={i}>{renderRow(r)}</div>)}
      </div>
    </Card>
  );
}

function ComboBalls({ nums }: { nums: string }) {
  const parts = nums.split(',').map(Number);
  return <span className="hist-balls">{parts.map(n => <WaveBall key={n} n={n} />)}</span>;
}

function TongjiView({ data }: { data: NonNullable<ReturnType<typeof useDashboard>['data']> }) {
  const daysMap = new Map((data.days_ago || []).map(x => [x.num, x.days]));
  const seenMap = new Map((data.last_seen || []).map(x => [x.num, x.date]));
  const allFreq = [...data.freq_top, ...data.freq_bottom].filter((x, i, a) => a.findIndex(y => y.num === x.num) === i);
  const overdue = [...(data.days_ago || [])].sort((a, b) => b.days - a.days).slice(0, 10);
  const rare = [...data.freq_bottom].sort((a, b) => a.count - b.count).slice(0, 10);

  return (
    <div className="grid tongji-grid">
      <StatsTable title="主號碼頻率" icon={<Flame size={16} />} headers={['號碼', '頻率', '天前', '最後攪珠']}
        rows={allFreq.slice(0, 10)}
        renderRow={r => (<>
          <span className="tongji-num"><WaveBall n={r.num} /></span>
          <span className="tongji-count">{r.count}</span>
          <span className="tongji-extra">{daysMap.get(r.num) ?? '—'}</span>
          <span className="tongji-date">{seenMap.get(r.num) || '—'}</span>
        </>)} />

      <StatsTable title="特別號碼頻率" icon={<Star size={16} />} headers={['號碼', '頻率', '天前', '最後攪珠']}
        rows={data.special_top.slice(0, 10)}
        renderRow={r => (<>
          <span className="tongji-num"><Ball n={r.num} cls="sp" /></span>
          <span className="tongji-count">{r.count}</span>
          <span className="tongji-extra">{daysMap.get(r.num) ?? '—'}</span>
          <span className="tongji-date">{seenMap.get(r.num) || '—'}</span>
        </>)} />

      <StatsTable title="最長時間未攪出" icon={<Clock size={16} />} headers={['號碼', '天前', '最後攪珠']}
        rows={overdue}
        renderRow={r => (<>
          <span className="tongji-num"><WaveBall n={r.num} /></span>
          <span className="tongji-count">{r.days >= 9999 ? '從未出過' : `${r.days}日前`}</span>
          <span className="tongji-date">{seenMap.get(r.num) || '—'}</span>
        </>)} />

      <StatsTable title="最不常見的號碼" icon={<Snowflake size={16} />} headers={['號碼', '頻率']}
        rows={rare}
        renderRow={r => (<>
          <span className="tongji-num"><WaveBall n={r.num} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="最常見的兩個號碼" icon={<Users size={16} />} headers={['號碼', '頻率']}
        rows={data.combo2 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="最多的二連號" icon={<Link2 size={16} />} headers={['號碼', '頻率']}
        rows={data.consec2 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="最常見的三個號碼" icon={<Layers size={16} />} headers={['號碼', '頻率']}
        rows={data.combo3 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="最常見的三連號" icon={<Hash size={16} />} headers={['號碼', '頻率']}
        rows={data.consec3 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />
    </div>
  );
}

// ── 2026 Bento 首頁總覽 ──
function DashboardView({ data, history, report, onGoBacktest, onGoPick, onGoHistory }: {
  data: ReturnType<typeof useDashboard>['data'];
  history: Draw[];
  report?: BacktestReport;
  onGoBacktest: () => void;
  onGoPick: () => void;
  onGoHistory: () => void;
}) {
  if (!data) return null;
  const primary = report?.primary;
  const isNoEvidence = !primary || primary.conclusion.verdictCode === 'no_evidence';

  return (
    <div className="page-shell">
      <Hero data={data} />

      <div className="bento-grid">
        <div className="bento-stack">
          <Card title="可重現回測結論速覽（主比較 k=7）" icon={<FlaskConical size={16} />}>
            {primary ? (
              <div className="dash-bt-body">
                <div className={`dash-bt-verdict ${isNoEvidence ? 'neutral' : 'warn'}`}>
                  {isNoEvidence ? <ShieldCheck size={15} aria-hidden="true" /> : <AlertTriangle size={15} aria-hidden="true" />}
                  <span>{primary.conclusion.headline}</span>
                </div>
                <div className="dash-bt-metrics">
                  <div className="dash-bt-metric">
                    <span>測試期實測（{primary.winner.test.draws}期）</span>
                    <b>{primary.winner.test.meanMainHits.toFixed(3)} 粒</b>
                  </div>
                  <div className="dash-bt-metric">
                    <span>超幾何基準（6×7/49）</span>
                    <b>{primary.theory.mean.toFixed(3)} 粒</b>
                  </div>
                  <div className="dash-bt-metric">
                    <span>全流程公平模擬</span>
                    <b>p = {primary.nullSimulation.empiricalPValue.toFixed(3)}</b>
                  </div>
                </div>
                <div className="dash-bt-caption">
                  離線預先執行 S={primary.nullSimulation.simulations} 次公平開獎全流程模擬，唔阻住首頁載入。
                </div>
              </div>
            ) : (
              <div className="dash-bt-caption">
                點擊下方進入回測研究室，查看兩層隨機基準（超幾何分布 + 全流程公平模擬）。
              </div>
            )}
            <div className="dash-cta-row">
              <button type="button" className="gen-btn" onClick={onGoBacktest}>
                <FlaskConical size={15} aria-hidden="true" /> 進入回測研究室
              </button>
              <button type="button" className="dim-btn dash-pick-btn" onClick={onGoPick}>
                <Hand size={15} aria-hidden="true" /> 手動自選號碼
              </button>
            </div>
          </Card>

          <Card
            title="最近 5 期開獎"
            icon={<CalendarDays size={16} />}
            action={
              <button type="button" className="inline-link-btn" onClick={onGoHistory}>
                全部 {data.total_draws} 期 <ArrowRight size={14} aria-hidden="true" />
              </button>
            }
          >
            <div className="recent-list">
              {history.slice(0, 5).map(d => (
                <div className="recent-row" key={d.draw}>
                  <span className="hist-draw">{d.draw}</span>
                  <span className="hist-date">{d.date}</span>
                  <span className="hist-balls">
                    {d.main.map(n => <WaveBall key={n} n={n} />)}
                    <span className="plus" aria-hidden="true">+</span>
                    <WaveBall n={d.special} special />
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card title={`49 號碼互動熱力圖（全部 ${data.total_draws} 期）`} icon={<Grid3X3 size={16} />}>
          <Heatmap data={data.freq_all || data.freq_top} />
        </Card>
      </div>
    </div>
  );
}

function MainApp() {
  const [tab, setTab] = useState<Tab>(() => readInitialTab());
  const [statsSub, setStatsSub] = useState<StatsSub>('freq');
  const [pickSub, setPickSub] = useState<PickSub>('manual');
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ms-theme') : null;
      if (saved) return saved === 'dark';
    } catch {}
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const dashboard = useDashboard();
  const history = useHistory();
  const backtestReport = useBacktestReport();
  const payouts = usePayouts();

  const selectTab = (next: Tab) => {
    setTab(next);
    try {
      const url = new URL(window.location.href);
      if (next === 'dashboard') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', next);
      }
      if (next !== 'pick') url.searchParams.delete('nums');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {}
  };

  useEffect(() => {
    const onPop = () => setTab(readInitialTab());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = document.getElementById('theme-meta');
    if (meta) meta.setAttribute('content', dark ? '#090d16' : '#f4f5f7');
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ms-theme', dark ? 'dark' : 'light');
    } catch {}
  }, [dark]);

  if (dashboard.isLoading) return (
    <div className="loading">
      <div className="spinner" />
      <div>載入六合彩大數據…</div>
    </div>
  );
  if (dashboard.isError) return <div className="loading">數據載入失敗，請刷新重試</div>;
  const data = dashboard.data!;
  const latestDraw = history.data?.[0];

  const navItems: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: 'dashboard', label: '總覽', icon: <LayoutGrid size={15} aria-hidden="true" /> },
    { id: 'history',   label: '開獎', icon: <CalendarDays size={15} aria-hidden="true" /> },
    { id: 'stats',     label: '統計', icon: <BarChart3 size={15} aria-hidden="true" /> },
    { id: 'backtest',  label: '回測', icon: <FlaskConical size={15} aria-hidden="true" /> },
    { id: 'pick',      label: '自選', icon: <Hand size={15} aria-hidden="true" /> },
    { id: 'calc',      label: '計算', icon: <Calculator size={15} aria-hidden="true" /> },
    { id: 'checker',   label: '核對', icon: <CheckCircle2 size={15} aria-hidden="true" /> },
  ];

  return (
    <div className="app">
      <a href="#main-content" className="skip-link">跳至主內容</a>
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="logo" onClick={() => selectTab('dashboard')}>
            <span className="logo-mark" aria-hidden="true">6</span>
            <span className="logo-text">六合彩回測研究室</span>
          </button>

          <nav className="nav" aria-label="主導覽">
            {navItems.map(item => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'nav-btn active' : 'nav-btn'}
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => selectTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            className="theme-toggle"
            onClick={() => setDark(d => !d)}
            aria-label="切換深色模式"
            title={dark ? '切換日間模式' : '切換深色模式'}
          >
            {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
        </div>
      </header>

      <Countdown />

      <main id="main-content" className="main-content">
        {tab === 'dashboard' && (
          <DashboardView
            data={data}
            history={history.data || []}
            report={backtestReport.data}
            onGoBacktest={() => selectTab('backtest')}
            onGoPick={() => { setPickSub('manual'); selectTab('pick'); }}
            onGoHistory={() => selectTab('history')}
          />
        )}

        {tab === 'history' && (
          <div className="page-shell">
            <Suspense fallback={<TabFallback />}>
              <Card title="歷史開獎記錄" icon={<CalendarDays size={16} />}>
                <HistoryTable draws={history.data || []} />
              </Card>
            </Suspense>
          </div>
        )}

        {tab === 'stats' && (
          <div className="page-shell">
            <div className="subnav-wrap">
              <div className="dim-tabs" role="tablist" aria-label="統計子分頁">
                <button type="button" className={statsSub === 'freq' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('freq')}>
                  <Flame size={14} aria-hidden="true" /> 頻率冷熱
                </button>
                <button type="button" className={statsSub === 'color' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('color')}>
                  <Palette size={14} aria-hidden="true" /> 波色走勢
                </button>
                <button type="button" className={statsSub === 'payout' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('payout')}>
                  <Coins size={14} aria-hidden="true" /> 派彩與 EV
                </button>
                <button type="button" className={statsSub === 'jdb' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('jdb')}>
                  <Trophy size={14} aria-hidden="true" /> 金多寶
                </button>
              </div>
            </div>
            {statsSub === 'freq' && <TongjiView data={data} />}
            {statsSub === 'color' && (
              <Suspense fallback={<TabFallback />}>
                <div className="section-stack">
                  <ColorAnalysis history={history.data || []} />
                  <TrendChart history={history.data || []} />
                </div>
              </Suspense>
            )}
            {statsSub === 'payout' && (
              <Suspense fallback={<TabFallback />}>
                <PayoutTrend />
              </Suspense>
            )}
            {statsSub === 'jdb' && (
              <Suspense fallback={<TabFallback />}>
                <JdbHistory />
              </Suspense>
            )}
          </div>
        )}

        {tab === 'backtest' && (
          <div className="page-shell">
            <Suspense fallback={<TabFallback />}>
              <BacktestLab />
            </Suspense>
          </div>
        )}

        {tab === 'pick' && (
          <div className="page-shell">
            <div className="subnav-wrap">
              <div className="dim-tabs" role="tablist" aria-label="選號子分頁">
                <button type="button" className={pickSub === 'manual' ? 'dim-btn active' : 'dim-btn'} onClick={() => setPickSub('manual')}>
                  <Hand size={14} aria-hidden="true" /> 手動自選
                </button>
                <button type="button" className={pickSub === 'gen' ? 'dim-btn active' : 'dim-btn'} onClick={() => setPickSub('gen')}>
                  <Shuffle size={14} aria-hidden="true" /> 條件選號
                </button>
              </div>
            </div>
            {pickSub === 'manual' && <CustomPicker history={history.data || []} payouts={payouts.data || []} />}
            {pickSub === 'gen' && (
              <SmartGenerator lastNumbers={data.last_numbers} history={history.data || []} />
            )}
          </div>
        )}

        {tab === 'calc' && (
          <div className="page-shell">
            <BetCalc data={data} />
          </div>
        )}

        {tab === 'checker' && (
          <div className="page-shell">
            <TicketChecker latestDraw={latestDraw} draws={history.data || []} />
          </div>
        )}
      </main>

      <footer>
        <p>數據來源 HKJC 官方 API / lottery.hk · 截至 {data.last_draw}（{data.last_date}）· 可重現回測規格 v1.0.0</p>
        <p className="disclaimer">本站為統計回測與隨機性驗證工具，每期開獎獨立隨機，任何選號規則均絕不保證中獎。博彩有風險，切勿沉迷賭博。未滿18歲人士不得參與博彩（平和基金熱線 1834 633）。</p>
      </footer>
    </div>
  );
}

export default function App() {
  useEffect(() => {
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }, []);
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <MainApp />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
