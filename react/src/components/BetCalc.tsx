// 投注計算 — 複式 / 膽拖比較 / 縮水輪 三合一投注計算工具
import { useState } from 'react';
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
    <div className="gen-wrap">
      <div className="dim-tabs betcalc-tabs">
        <button className={mode === 'fushi' ? 'dim-btn active' : 'dim-btn'} onClick={() => setMode('fushi')}>🧮 複式注數</button>
        <button className={mode === 'dantuo' ? 'dim-btn active' : 'dim-btn'} onClick={() => setMode('dantuo')}>🎯 膽拖比較</button>
        <button className={mode === 'wheel' ? 'dim-btn active' : 'dim-btn'} onClick={() => setMode('wheel')}>🌀 縮水輪</button>
      </div>
      {mode === 'fushi' && <ComboCalc />}
      {mode === 'dantuo' && <DanTuoCompare data={data} />}
      {mode === 'wheel' && <WheelGenerator />}
    </div>
  );
}
