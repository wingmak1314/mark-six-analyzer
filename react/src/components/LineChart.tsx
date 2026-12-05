// 2026 Interactive SVG Area + Line Chart (zero external dependencies)
// Features: smooth gradient fill, dashed Y-axis gridlines, peak marker, hover/touch crosshair & floating tooltip
import { useId, useState } from 'react';

export function LineChart({ data, color, height = 210, fmt }: {
  data: { label: string; value: number }[];
  color: string;
  height?: number;
  fmt?: (n: number) => string;
}) {
  const gradId = useId();
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const n = data.length;
  if (n < 2) return <div className="lc-empty">數據不足（至少 2 期先有走勢）</div>;

  const W = 720, H = 220;
  const PAD_L = 14, PAD_R = 64, PAD_T = 18, PAD_B = 22;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const vals = data.map(d => d.value);
  const max = Math.max(...vals, 1);
  const min = Math.min(...vals, 0);
  const range = max - min || 1;
  const peakIdx = vals.indexOf(max);

  const px = (i: number) => PAD_L + (i / (n - 1)) * plotW;
  const py = (v: number) => PAD_T + plotH - ((v - min) / range) * plotH;

  const linePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${px(i).toFixed(1)} ${py(d.value).toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${px(n - 1).toFixed(1)} ${(PAD_T + plotH).toFixed(1)} L ${px(0).toFixed(1)} ${(PAD_T + plotH).toFixed(1)} Z`;

  const ticks = [0, 0.33, 0.66, 1].map(t => ({
    y: PAD_T + plotH * (1 - t),
    val: min + range * t,
  }));

  const formatVal = (v: number) => (fmt ? fmt(v) : Math.round(v).toLocaleString());

  const handlePointer = (clientX: number, rect: DOMRect) => {
    const relX = ((clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(PAD_L, Math.min(PAD_L + plotW, relX));
    const idx = Math.round(((clamped - PAD_L) / plotW) * (n - 1));
    setActiveIdx(Math.max(0, Math.min(n - 1, idx)));
  };

  const active = activeIdx !== null ? data[activeIdx] : null;
  const activeX = activeIdx !== null ? px(activeIdx) : 0;
  const activeY = activeIdx !== null && active ? py(active.value) : 0;
  const midIdx = Math.floor((n - 1) / 2);

  return (
    <div className="linechart">
      <div className="lc-top">
        <span className="lc-chip">
          {active ? (
            <>期號 <b>{active.label}</b> · <b style={{ color }}>{formatVal(active.value)}</b></>
          ) : (
            <>最高 <b>{data[peakIdx].label}</b> · <b style={{ color }}>{formatVal(max)}</b></>
          )}
        </span>
        <span className="lc-hint">滑鼠／點按圖表查看每期數值</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height }}
        role="img"
        aria-label={`走勢圖，共 ${n} 期，最高 ${formatVal(max)}`}
        onMouseMove={e => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
        onMouseLeave={() => setActiveIdx(null)}
        onTouchMove={e => {
          if (e.touches[0]) handlePointer(e.touches[0].clientX, e.currentTarget.getBoundingClientRect());
        }}
        onTouchEnd={() => setActiveIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal dashed gridlines & Y ticks */}
        {ticks.map((tk, i) => (
          <g key={i}>
            <line
              x1={PAD_L} y1={tk.y} x2={PAD_L + plotW} y2={tk.y}
              stroke="currentColor" strokeOpacity="0.1" strokeDasharray={i === 0 ? undefined : '4 4'}
            />
            <text
              x={PAD_L + plotW + 6} y={tk.y + 4}
              fontSize="10.5" fill="currentColor" opacity="0.55"
              fontFamily="var(--mono)"
            >
              {formatVal(tk.val)}
            </text>
          </g>
        ))}

        {/* Area gradient fill */}
        <path d={areaPath} fill={`url(#${gradId})`} />

        {/* Smooth stroke */}
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Peak highlight dot */}
        <circle
          cx={px(peakIdx)} cy={py(max)} r="4.5"
          fill="var(--bg-elev)" stroke={color} strokeWidth="2.2"
        />

        {/* Interactive hover crosshair & focus dot */}
        {activeIdx !== null && active && (
          <g>
            <line
              x1={activeX} y1={PAD_T} x2={activeX} y2={PAD_T + plotH}
              stroke={color} strokeOpacity="0.45" strokeDasharray="3 3" strokeWidth="1.2"
            />
            <circle cx={activeX} cy={activeY} r="7" fill={color} fillOpacity="0.18" />
            <circle cx={activeX} cy={activeY} r="4" fill={color} stroke="var(--bg-elev)" strokeWidth="2" />
          </g>
        )}

        {/* X axis labels */}
        <text x={PAD_L} y={H - 4} fontSize="10.5" fill="currentColor" opacity="0.5" fontFamily="var(--mono)">
          {data[0].label}
        </text>
        <text x={px(midIdx)} y={H - 4} textAnchor="middle" fontSize="10.5" fill="currentColor" opacity="0.5" fontFamily="var(--mono)">
          {data[midIdx].label}
        </text>
        <text x={PAD_L + plotW} y={H - 4} textAnchor="end" fontSize="10.5" fill="currentColor" opacity="0.5" fontFamily="var(--mono)">
          {data[n - 1].label}
        </text>
      </svg>
    </div>
  );
}
