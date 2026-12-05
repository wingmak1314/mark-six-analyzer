// 投注計算 — 複式 / 膽拖比較 / 縮水輪 三合一投注計算工具
import { useState } from 'react';
import { Calculator, Target, Disc } from 'lucide-react';
import { ComboCalc } from './ComboCalc';
import { DanTuoCompare } from './DanTuoCompare';
import { WheelGenerator } from './WheelGenerator';
import type { DashboardData } from '../lib/analyzer';

interface Props {
  data: DashboardData;
}

export function BetCalc({ data }: Props) {
  const [mode, setMode] = useState<'fushi' | 'dantuo' | 'wheel'>('fushi');
  return (
    <div className="section-stack">
      <div className="subnav-wrap">
        <div className="dim-tabs" role="tablist">
          <button className={mode === 'fushi' ? 'dim-btn active' : 'dim-btn'} onClick={() => setMode('fushi')}>
            <Calculator size={14} aria-hidden="true" /> 複式注數
          </button>
          <button className={mode === 'dantuo' ? 'dim-btn active' : 'dim-btn'} onClick={() => setMode('dantuo')}>
            <Target size={14} aria-hidden="true" /> 膽拖比較
          </button>
          <button className={mode === 'wheel' ? 'dim-btn active' : 'dim-btn'} onClick={() => setMode('wheel')}>
            <Disc size={14} aria-hidden="true" /> 縮水輪
          </button>
        </div>
      </div>
      {mode === 'fushi' && <ComboCalc />}
      {mode === 'dantuo' && <DanTuoCompare data={data} />}
      {mode === 'wheel' && <WheelGenerator />}
    </div>
  );
}
