// 條件隨機選號器 — 支援自定每組號碼數量 (6–15 個) 與結構條件限制
import { useMemo, useState } from 'react';
import { Ball } from './Ball';
import { Card } from './Card';
import { waveColor, WAVE_COLORS } from '../lib/colors';
import type { WaveColor } from '../lib/colors';
import type { Draw } from '../lib/analyzer';

interface GeneratorProps {
  lastNumbers?: number[]; // 最新一期號碼 (排除用)
  history?: Draw[];       // 完整歷史 (排除過去 N 期用)
}

const SIZE_PRESETS = [6, 7, 8, 10, 12, 15] as const;

export function SmartGenerator({ lastNumbers, history }: GeneratorProps) {
  const [pickSize, setPickSize] = useState(6);            // 每組自定號碼數 (6-15)
  const [excludeLast, setExcludeLast] = useState(true);   // 排除過去N期
  const [excludeWeeks, setExcludeWeeks] = useState(10);   // 排除幾多期
  const [oddEven, setOddEven] = useState<'3:3' | '2:4' | 'any'>('3:3');  // 單雙比例
  const [bigSmall, setBigSmall] = useState<'3:3' | 'any'>('3:3');         // 大細比例
  const [waveBalance, setWaveBalance] = useState(false);  // 波色均衡: 三色都要有
  const [count, setCount] = useState(5);  // 生成幾多組
  const [results, setResults] = useState<number[][]>([]);

  const updatePickSize = (raw: number) => {
    const next = Math.min(15, Math.max(6, Math.floor(raw || 6)));
    setPickSize(next);
  };

  // 自動放寬: 排除太多令到池太細 (唔夠生成唔重複組合) → 自動減排除期數
  const effectiveConfig = useMemo(() => {
    if (!excludeLast) return { weeks: excludeWeeks, autoReduced: false, poolSize: 49 };
    const minPool = Math.max(10, pickSize + 2);
    let weeks = excludeWeeks;
    let poolSize = 0;
    while (weeks >= 1) {
      const s = new Set<number>();
      const src = history && history.length > 0 ? history : [];
      const n = Math.min(weeks, src.length);
      for (let i = 0; i < n; i++) {
        for (const m of src[i].main) s.add(m);
        if (src[i].special) s.add(src[i].special);
      }
      poolSize = 49 - s.size;
      if (poolSize >= minPool) break;
      weeks--;
    }
    return { weeks, autoReduced: weeks < excludeWeeks, poolSize };
  }, [excludeLast, excludeWeeks, history, pickSize]);

  const oddTarget = oddEven === '3:3'
    ? Math.round(pickSize / 2)
    : oddEven === '2:4'
      ? Math.round(pickSize / 3)
      : null;
  const smallTarget = bigSmall === '3:3' ? Math.round(pickSize / 2) : null;

  const generate = () => {
    const sets: number[][] = [];
    const seen = new Set<string>();
    const effWeeks = effectiveConfig.weeks;
    const src = history && history.length > 0 ? history : (lastNumbers ? [{ main: lastNumbers, special: 0 } as Draw] : []);
    const excludeSet = new Set<number>();
    if (excludeLast) {
      const n = Math.min(effWeeks, src.length);
      for (let i = 0; i < n; i++) {
        for (const m of src[i].main) excludeSet.add(m);
        if (src[i].special) excludeSet.add(src[i].special);
      }
    }
    const basePool: number[] = [];
    for (let n = 1; n <= 49; n++) if (!excludeLast || !excludeSet.has(n)) basePool.push(n);
    for (let s = 0; s < count * 20; s++) {
      const pool = [...basePool];
      if (pool.length < pickSize) break;
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      const picked: number[] = [];
      let tries = 0;
      while (picked.length < pickSize && tries < 2500) {
        tries++;
        const idx = Math.floor(Math.random() * pool.length);
        const n = pool[idx];
        if (picked.includes(n)) continue;
        if (oddTarget !== null) {
          const curOdd = picked.filter(x => x % 2 === 1).length;
          const isOdd = n % 2 === 1;
          if (isOdd && curOdd >= oddTarget) continue;
          if (!isOdd && picked.length - curOdd >= pickSize - oddTarget) continue;
        }
        if (smallTarget !== null) {
          const curSmall = picked.filter(x => x <= 24).length;
          const isSmall = n <= 24;
          if (isSmall && curSmall >= smallTarget) continue;
          if (!isSmall && picked.length - curSmall >= pickSize - smallTarget) continue;
        }
        picked.push(n);
      }
      if (picked.length < pickSize) {
        const rest = pool.filter(n => !picked.includes(n));
        for (let i = rest.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        for (const n of rest) {
          if (picked.length >= pickSize) break;
          picked.push(n);
        }
      }
      if (picked.length !== pickSize) continue;
      if (waveBalance) {
        const colors = new Set(picked.map(n => waveColor(n)));
        if (colors.size < 3) continue;
      }
      const sorted = [...picked].sort((a, b) => a - b);
      const key = sorted.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      sets.push(sorted);
      if (sets.length >= count) break;
    }
    setResults(sets);
  };

  const maxCombos = useMemo(() => {
    const poolSize = effectiveConfig.poolSize;
    if (poolSize < pickSize) return 0;
    let c = 1;
    for (let i = 0; i < pickSize; i++) c = c * (poolSize - i) / (i + 1);
    return Math.round(c);
  }, [effectiveConfig, pickSize]);

  const resultsShown = results.length;

  return (
    <div className="gen-wrap">
      <Card title="🎲 智能隨機選號器（可自定每組號碼數）" icon="🎲">
        <div className="gen-controls">
          <div className="gen-opt cp-inline-size">
            <span>每組號碼數</span>
            <input
              type="number"
              min={6}
              max={15}
              value={pickSize}
              aria-label="每組號碼數"
              onChange={e => updatePickSize(Number(e.target.value))}
              className="cp-count-input"
            />
            <div className="cp-presets">
              {SIZE_PRESETS.map(sz => (
                <button
                  key={sz}
                  type="button"
                  className={pickSize === sz ? 'dim-btn active' : 'dim-btn'}
                  onClick={() => setPickSize(sz)}
                >
                  {sz} 個
                </button>
              ))}
            </div>
          </div>
          <label className="gen-opt">
            <input type="checkbox" checked={excludeLast} onChange={e => setExcludeLast(e.target.checked)} />
            排除過去 <input type="number" min={1} max={50} value={excludeWeeks} disabled={!excludeLast}
              onChange={e => setExcludeWeeks(Number(e.target.value))} className="gen-num" /> 期開過嘅號碼
          </label>
          {excludeLast && effectiveConfig.autoReduced && (
            <div className="gen-note" style={{ borderColor: 'rgba(255,149,0,.4)', color: 'var(--text-2)', margin: 0 }}>
              ⚠️ 排除 {excludeWeeks} 期得返 {effectiveConfig.poolSize} 個號碼（唔夠變化）— 已自動放寬到排除 <b>{effectiveConfig.weeks}</b> 期，先夠生成唔重複組合
            </div>
          )}
          <label className="gen-opt">
            單雙比例
            <select value={oddEven} onChange={e => setOddEven(e.target.value as '3:3' | '2:4' | 'any')}>
              <option value="3:3">均等（6字為 3:3）</option>
              <option value="2:4">偏雙（約 1:2）</option>
              <option value="any">不限</option>
            </select>
          </label>
          <label className="gen-opt">
            大細比例
            <select value={bigSmall} onChange={e => setBigSmall(e.target.value as '3:3' | 'any')}>
              <option value="3:3">均等（6字為 3:3）</option>
              <option value="any">不限</option>
            </select>
          </label>
          <label className="gen-opt">
            <input type="checkbox" checked={waveBalance} onChange={e => setWaveBalance(e.target.checked)} />
            波色均衡（紅藍綠都要有）
          </label>
          <label className="gen-opt">
            生成組數
            <select value={count} onChange={e => setCount(Number(e.target.value))}>
              <option value={1}>1 組</option>
              <option value={3}>3 組</option>
              <option value={5}>5 組</option>
              <option value={10}>10 組</option>
            </select>
          </label>
          <button className="gen-btn" onClick={generate}>🎯 生成號碼</button>
        </div>

        {results.length > 0 && (
          <div className="gen-results">
            {resultsShown < count && (
              <div className="gen-note" style={{ borderColor: 'rgba(255,149,0,.4)', color: 'var(--text-2)' }}>
                ⚠️ 排除後得 {maxCombos.toLocaleString()} 種唔重複組合，只生成到 {resultsShown} 組（要更多就減少排除期數）
              </div>
            )}
            {results.map((set, i) => (
              <div className="gen-set" key={i}>
                <span className="gen-set-label">第 {i + 1} 組（{set.length} 字）</span>
                <span className="hist-balls">
                  {set.map(n => <Ball key={n} n={n} cls="red" />)}
                </span>
                <span className="gen-set-meta">
                  {set.length === pickSize
                    ? (() => {
                        const odd = set.filter(n => n % 2 === 1).length;
                        const small = set.filter(n => n <= 24).length;
                        const oddOk = oddTarget === null || odd === oddTarget;
                        const smallOk = smallTarget === null || small === smallTarget;
                        const wc = { red: 0, blue: 0, green: 0 } as Record<WaveColor, number>;
                        for (const n of set) wc[waveColor(n)]++;
                        const structOk = (!oddOk || !smallOk) ? '⚠️' : '✓';
                        return (
                          <>
                            <span className="wave-badges">
                              {(['red', 'blue', 'green'] as WaveColor[]).map(c => (
                                wc[c] > 0 ? <i key={c} className="wave-badge" style={{ background: WAVE_COLORS[c].css }}>{wc[c]}</i> : null
                              ))}
                            </span>
                            {odd}奇{set.length - odd}偶 · {small}細{set.length - small}大 {structOk}{(!oddOk || !smallOk) ? '（條件太緊，已自動放寬）' : ''}
                          </>
                        );
                      })()
                    : `⚠️ 條件太緊，無法湊夠 ${pickSize} 個`}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
      <div className="gen-note">溫馨提示：號碼係隨機，中獎機會同其他組合一樣 — 呢個工具係幫你自定號碼數量同揀「結構合理」嘅組合，唔會增加中獎機率。</div>
    </div>
  );
}
