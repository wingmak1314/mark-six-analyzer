import { Database, Link2, Repeat } from 'lucide-react';
import { WaveBall } from './WaveBall';
import { waveCombo, waveColor, waveLabel } from '../lib/colors';

export function Hero({ data }: {
  data: {
    last_draw: string;
    last_date: string;
    last_numbers: number[];
    last_special: number;
    total_draws: number;
    consec_pct: number;
    repeat_avg: number;
  };
}) {
  return (
    <section className="hero-stage">
      <div className="hero-stage-inner">
        <div className="hero-stage-top">
          <span className="hero-badge">最新開獎</span>
          <span className="hero-draw">第 {data.last_draw} 期</span>
          <span className="hero-date">{data.last_date}</span>
        </div>

        <div className="hero-balls hero-stage-balls">
          {data.last_numbers.map(n => <WaveBall key={n} n={n} size="xl" />)}
          <span className="plus hero-plus" aria-hidden="true">+</span>
          <WaveBall n={data.last_special} size="xl" special />
        </div>

        <div className="hero-wave-summary">
          波色：{waveCombo(data.last_numbers)} · 特別號 {waveLabel(waveColor(data.last_special))}波
        </div>

        <div className="hero-kpis">
          <div className="hero-kpi">
            <Database size={14} aria-hidden="true" />
            <span>共 <b>{data.total_draws}</b> 期數據</span>
          </div>
          <div className="hero-kpi">
            <Link2 size={14} aria-hidden="true" />
            <span>連號比率 <b>{data.consec_pct}%</b></span>
          </div>
          <div className="hero-kpi">
            <Repeat size={14} aria-hidden="true" />
            <span>上期重複 <b>{data.repeat_avg}</b> 個</span>
          </div>
        </div>
      </div>
    </section>
  );
}
