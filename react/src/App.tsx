import { useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useDashboard, usePrediction, useHistory } from './hooks/useMarksix';
import { predictStatic, countConsec } from './lib/analyzer';
import type { Draw } from './lib/analyzer';
import { waveColor, waveLabel, waveCombo } from './lib/colors';
import { WaveBall } from './components/WaveBall';
import { Ball } from './components/Ball';
import { Card } from './components/Card';
import { Hero } from './components/Hero';
import { HistoryTable } from './components/HistoryTable';
import { Heatmap } from './components/Heatmap';
import { SmartGenerator } from './components/SmartGenerator';
import { TicketChecker } from './components/TicketChecker';
import { Countdown } from './components/Countdown';
import { HitRate } from './components/HitRate';
import { PayoutTrend } from './components/PayoutTrend';
import { TrendChart } from './components/TrendChart';
import { BetCalc } from './components/BetCalc';
import { ColorAnalysis } from './components/ColorAnalysis';
import { Note } from './components/Note';
import { JdbHistory } from './components/JdbHistory';
import './App.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
});

type Tab = 'dashboard' | 'history' | 'stats' | 'pick' | 'calc' | 'checker';
type StatsSub = 'freq' | 'color' | 'payout' | 'jdb';
type PickSub = 'ai' | 'gen';

// ── 頻率與冷熱統計 ──
function StatsTable({ title, icon, headers, rows, renderRow }: {
  title: string; icon: string; headers: string[];
  rows: unknown[]; renderRow: (r: any) => React.ReactNode;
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
  return <span className="hist-balls">{parts.map(n => <Ball key={n} n={n} cls="red" />)}</span>;
}

function TongjiView({ data }: { data: NonNullable<ReturnType<typeof useDashboard>['data']> }) {
  const daysMap = new Map((data.days_ago || []).map(x => [x.num, x.days]));
  const seenMap = new Map((data.last_seen || []).map(x => [x.num, x.date]));
  const allFreq = [...data.freq_top, ...data.freq_bottom].filter((x, i, a) => a.findIndex(y => y.num === x.num) === i);
  const overdue = [...(data.days_ago || [])].sort((a, b) => b.days - a.days).slice(0, 10);
  const rare = [...data.freq_bottom].sort((a, b) => a.count - b.count).slice(0, 10);

  return (
    <div className="grid tongji-grid">
      <StatsTable title="🔥 主號碼頻率" icon="🔥" headers={['號碼', '頻率', '天前', '最後攪珠']}
        rows={allFreq.slice(0, 10)}
        renderRow={r => (<>
          <span className="tongji-num"><Ball n={r.num} cls="red" /></span>
          <span className="tongji-count">{r.count}</span>
          <span className="tongji-extra">{daysMap.get(r.num) ?? '—'}</span>
          <span className="tongji-date">{seenMap.get(r.num) || '—'}</span>
        </>)} />

      <StatsTable title="⭐ 特別號碼頻率" icon="⭐" headers={['號碼', '頻率', '天前', '最後攪珠']}
        rows={data.special_top.slice(0, 10)}
        renderRow={r => (<>
          <span className="tongji-num"><Ball n={r.num} cls="sp" /></span>
          <span className="tongji-count">{r.count}</span>
          <span className="tongji-extra">{daysMap.get(r.num) ?? '—'}</span>
          <span className="tongji-date">{seenMap.get(r.num) || '—'}</span>
        </>)} />

      <StatsTable title="⏳ 最長時間未攪出" icon="⏳" headers={['號碼', '天前', '最後攪珠']}
        rows={overdue}
        renderRow={r => (<>
          <span className="tongji-num"><Ball n={r.num} cls="blue" /></span>
          <span className="tongji-count">{r.days >= 9999 ? '從未出過' : `${r.days}日前`}</span>
          <span className="tongji-date">{seenMap.get(r.num) || '—'}</span>
        </>)} />

      <StatsTable title="🧊 最不常見的號碼" icon="🧊" headers={['號碼', '頻率']}
        rows={rare}
        renderRow={r => (<>
          <span className="tongji-num"><Ball n={r.num} cls="blue" /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="🤝 最常見的兩個號碼" icon="🤝" headers={['號碼', '頻率']}
        rows={data.combo2 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="🔗 最多的二連號" icon="🔗" headers={['號碼', '頻率']}
        rows={data.consec2 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="🎯 最常見的三個號碼" icon="🎯" headers={['號碼', '頻率']}
        rows={data.combo3 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />

      <StatsTable title="📶 最常見的三連號" icon="📶" headers={['號碼', '頻率']}
        rows={data.consec3 || []}
        renderRow={r => (<>
          <span className="tongji-num"><ComboBalls nums={r.nums} /></span>
          <span className="tongji-count">{r.count}</span>
        </>)} />
    </div>
  );
}

// ── 簡潔首頁總覽（只留最核心：最新開獎 + AI 主打速覽 + 最近 5 期 + 49 號熱力圖）──
function DashboardView({ data, history, onGoPick, onGoHistory }: {
  data: ReturnType<typeof useDashboard>['data'];
  history: Draw[];
  onGoPick: () => void;
  onGoHistory: () => void;
}) {
  const top7 = useMemo(() => {
    if (!data) return null;
    const p = predictStatic(data, 0);
    const main6 = p.reasons.slice(0, 6).map(r => r.num).sort((a, b) => a - b);
    return { main6, special: p.special, target: p.target_draw };
  }, [data]);
  if (!data || !top7) return null;

  return (
    <>
      <Hero data={data} />
      <div className="grid">
        <Card title={`🎯 AI 7 字主打（目標 ${top7.target}）`} icon="🎯">
          <div className="hero-balls dashboard-7balls">
            {top7.main6.map(n => <WaveBall key={n} n={n} />)}
            <span className="plus">+</span>
            <WaveBall n={top7.special} special />
          </div>
          <div className="hero-meta">
            <span>🎨 波色：{waveCombo(top7.main6)} · 特別號 {waveLabel(waveColor(top7.special))}波</span>
          </div>
          <button className="gen-btn" style={{ marginTop: 12 }} onClick={onGoPick}>🎯 查看推薦理由與條件選號 →</button>
        </Card>

        <Card title="📅 最近 5 期" icon="📅">
          <div className="recent-list">
            {history.slice(0, 5).map(d => (
              <div className="recent-row" key={d.draw}>
                <span className="hist-draw">{d.draw}</span>
                <span className="hist-date">{d.date}</span>
                <span className="hist-balls">
                  {d.main.map(n => <Ball key={n} n={n} cls="red" />)}
                  <span className="plus">+</span>
                  <Ball n={d.special} cls="sp" />
                </span>
              </div>
            ))}
          </div>
          <button className="load-more" onClick={onGoHistory}>查看全部 {data.total_draws} 期 →</button>
        </Card>

        <div style={{ gridColumn: '1 / -1' }}>
          <Card title={`🗺️ 49 號碼熱力圖（全部 ${data.total_draws} 期）`} icon="🗺️">
            <Heatmap data={data.freq_all || data.freq_top} />
          </Card>
        </div>
      </div>
    </>
  );
}

function PredictView({ data, dash, reroll, onReroll, excludeWeeks, onExcludeWeeks }: {
  data: ReturnType<typeof usePrediction>['data'];
  dash: ReturnType<typeof useDashboard>['data'];
  reroll: number;
  onReroll: () => void;
  excludeWeeks: number;
  onExcludeWeeks: (n: number) => void;
}) {
  const [count, setCount] = useState<10 | 15>(10);
  const gen = useMemo(() => {
    if (!dash) return data;
    return predictStatic(dash, 12, reroll, excludeWeeks);
  }, [dash, data, reroll, excludeWeeks]);
  const shown = gen || data;
  const tickets = count === 15 ? 5005 : 210;
  const cost = tickets * 10;

  const main6 = useMemo(() => {
    if (!shown) return [];
    const top = shown.reasons.slice(0, 6).map(r => r.num);
    return top.sort((a, b) => a - b);
  }, [shown]);

  if (!shown) return null;

  return (
    <>
      <section className="hero predict-hero">
        <div className="hero-draw">🎯 AI 大數據推薦</div>
        <div className="hero-date">目標: {shown.target_draw} · 基於 {shown.based_on} · 🎨 波色平衡</div>
        <div className="hero-balls">
          {main6.map(n => <WaveBall key={n} n={n} size="lg" />)}
          <span className="plus">+</span>
          <WaveBall n={shown.special} size="lg" special />
        </div>
        <div className="hero-meta">
          <span>🎨 波色：{waveCombo(main6)} · 特別號 {waveLabel(waveColor(shown.special))}波</span>
          <span>⭐ 特別號建議：{shown.special_reason}</span>
        </div>
        <div className="hero-meta">
          <span>💡 進階：{count} 個字複式 = {tickets.toLocaleString()}注 = ${cost.toLocaleString()}</span>
          {(() => {
            const sorted = [...main6].sort((a, b) => a - b);
            const odd = main6.filter(n => n % 2 === 1).length;
            const small = main6.filter(n => n <= 24).length;
            const cons = countConsec(sorted);
            return <span>⚖️ 結構：{odd}奇{6 - odd}偶 · {small}細{6 - small}大 · 連號{cons}對</span>;
          })()}
        </div>
      </section>

      <div className="stats-actions" style={{ margin: '-8px auto 8px', justifyContent: 'center' }}>
        <button className="gen-btn" onClick={() => onReroll()}>🎲 重新生成</button>
        <span className="stats-hint">第 {reroll + 1} 次</span>
        <div className="dim-tabs" style={{ marginLeft: 8 }}>
          <button className={count === 10 ? 'dim-btn active' : 'dim-btn'} onClick={() => setCount(10)}>10 個字</button>
          <button className={count === 15 ? 'dim-btn active' : 'dim-btn'} onClick={() => setCount(15)}>15 個字</button>
        </div>
        <div className="dim-tabs" style={{ marginLeft: 8 }}>
          <span className="check-label" style={{ marginRight: 4 }}>🚫 排除過去：</span>
          {[1, 3, 5, 10].map(w => (
            <button key={w} className={excludeWeeks === w ? 'dim-btn active' : 'dim-btn'} onClick={() => onExcludeWeeks(w)}>{w} 期</button>
          ))}
        </div>
      </div>

      {excludeWeeks > 1 && shown?.excluded?.length ? (
        <Note label="🚫 已排除號碼">
          已排除過去 {shown.excludeWeeksUsed ?? excludeWeeks} 期開過嘅 {shown.excluded.length} 個號碼（{shown.excluded.join('、')}）{excludeWeeks !== (shown.excludeWeeksUsed ?? excludeWeeks) ? `（候選池唔夠，自動收縮到 ${shown.excludeWeeksUsed} 期）` : ''}。
        </Note>
      ) : null}

      <Card title={`🧠 推薦理由（頭 6 個為 7 字主打主號，共 ${count} 個）`} icon="🧠">
        <div className="reason-list">
          {shown.reasons.slice(0, count).map(r => (
            <div className="reason-item" key={r.num}>
              <WaveBall n={r.num} />
              <span className="reason-why"><b className="reason-wave">{waveLabel(waveColor(r.num))}</b> · {r.why}</span>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}

function MainApp() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [statsSub, setStatsSub] = useState<StatsSub>('freq');
  const [pickSub, setPickSub] = useState<PickSub>('ai');
  const [predictReroll, setPredictReroll] = useState(0);
  const [predictExcludeWeeks, setPredictExcludeWeeks] = useState(1);
  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ms-theme') : null;
      if (saved) return saved === 'dark';
    } catch {}
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });
  const dashboard = useDashboard();
  const prediction = usePrediction();
  const history = useHistory();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const meta = document.getElementById('theme-meta');
    if (meta) meta.setAttribute('content', dark ? '#000000' : '#f5f5f7');
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('ms-theme', dark ? 'dark' : 'light');
    } catch {}
  }, [dark]);

  if (dashboard.isLoading) return (
    <div className="loading">
      <div className="spinner" />
      <div>🔄 載入大數據…</div>
    </div>
  );
  if (dashboard.isError) return <div className="loading">❌ 數據載入失敗</div>;
  const data = dashboard.data!;
  const latestDraw = history.data?.[0];

  const nav = (id: Tab, label: string) => (
    <button className={tab === id ? 'nav-btn active' : 'nav-btn'} onClick={() => setTab(id)}>{label}</button>
  );

  return (
    <div className="app">
      <header className="topbar">
        <div className="logo">🎱 <span>六合彩大數據分析</span></div>
        <nav className="nav">
          {nav('dashboard', '📊 總覽')}
          {nav('history', '📅 開獎')}
          {nav('stats', '📈 統計')}
          {nav('pick', '🎯 選號')}
          {nav('calc', '🧮 計算')}
          {nav('checker', '🧾 核對')}
        </nav>
        <button className="theme-toggle" onClick={() => setDark(d => !d)} aria-label="切換深色模式" title={dark ? '轉日間模式' : '轉黑夜模式'}>
          {dark ? '☀️' : '🌙'}
        </button>
      </header>

      <Countdown />

      {tab === 'dashboard' && (
        <DashboardView
          data={data}
          history={history.data || []}
          onGoPick={() => { setPickSub('ai'); setTab('pick'); }}
          onGoHistory={() => setTab('history')}
        />
      )}

      {tab === 'history' && (
        <Card title="📅 歷史開獎記錄" icon="📅">
          <HistoryTable draws={history.data || []} />
        </Card>
      )}

      {tab === 'stats' && (
        <>
          <div className="dim-tabs betcalc-tabs">
            <button className={statsSub === 'freq' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('freq')}>🔥 頻率冷熱</button>
            <button className={statsSub === 'color' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('color')}>🎨 波色走勢</button>
            <button className={statsSub === 'payout' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('payout')}>💰 派彩與 EV</button>
            <button className={statsSub === 'jdb' ? 'dim-btn active' : 'dim-btn'} onClick={() => setStatsSub('jdb')}>🏆 金多寶</button>
          </div>
          {statsSub === 'freq' && <TongjiView data={data} />}
          {statsSub === 'color' && (
            <div className="gen-wrap">
              <ColorAnalysis history={history.data || []} />
              <TrendChart history={history.data || []} />
            </div>
          )}
          {statsSub === 'payout' && <PayoutTrend />}
          {statsSub === 'jdb' && <JdbHistory />}
        </>
      )}

      {tab === 'pick' && (
        <>
          <div className="dim-tabs betcalc-tabs">
            <button className={pickSub === 'ai' ? 'dim-btn active' : 'dim-btn'} onClick={() => setPickSub('ai')}>🎯 AI 推薦</button>
            <button className={pickSub === 'gen' ? 'dim-btn active' : 'dim-btn'} onClick={() => setPickSub('gen')}>🎲 條件選號</button>
          </div>
          {pickSub === 'ai' && (
            <>
              <PredictView
                data={prediction.data}
                dash={data}
                reroll={predictReroll}
                onReroll={() => setPredictReroll(r => r + 1)}
                excludeWeeks={predictExcludeWeeks}
                onExcludeWeeks={setPredictExcludeWeeks}
              />
              <HitRate data={data} history={history.data || []} seed={predictReroll} excludeWeeks={predictExcludeWeeks} />
            </>
          )}
          {pickSub === 'gen' && (
            <SmartGenerator lastNumbers={data.last_numbers} history={history.data || []} />
          )}
        </>
      )}

      {tab === 'calc' && <BetCalc data={data} />}

      {tab === 'checker' && (
        <TicketChecker latestDraw={latestDraw} dash={data} />
      )}

      <footer>
        <p>數據來源 HKJC 官方 API / lottery.hk · 每小時自動更新 · 截至 {data.last_draw}（{data.last_date}）</p>
        <p className="disclaimer">⚠️ 數據分析僅供參考，每期獨立隨機，絕不保證中獎。博彩有風險，切勿沉迷賭博。未滿18歲人士不得參與博彩（平和基金熱線 1834 633）。</p>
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
    <QueryClientProvider client={queryClient}>
      <MainApp />
    </QueryClientProvider>
  );
}
