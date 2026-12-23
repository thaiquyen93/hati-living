'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import { vnd } from '@/lib/hati-finance.mjs';
import s from './finance.module.css';

type RangeKey = '7d' | '1m' | '3m';
type ScopeKey = 'approved' | 'all';
type PieMode = 'source' | 'structure' | 'district';
type LineMode = 'net' | 'cumulative';

type SeriesPoint = {
  label: string;
  from: string;
  to: string;
  gross: number;
  net: number;
  support: number;
  deposit: number;
  deals: number;
  cumulative_gross: number;
  growth_vs_prev_pct: number;
};

type PieSlice = {
  key: string;
  label: string;
  amount: number;
  count: number;
  percent: number;
  color: string;
};

type AnalyticsData = {
  summary: {
    range: RangeKey;
    scope: ScopeKey;
    date_from: string;
    date_to: string;
    total_gross: number;
    total_net: number;
    total_support: number;
    total_deposit: number;
    deals_count: number;
    prev_gross: number;
    prev_net: number;
    prev_deals: number;
    gross_growth_pct: number;
    net_growth_pct: number;
    pending_count: number;
    pending_gross: number;
  };
  series: SeriesPoint[];
  pie_by_source: PieSlice[];
  pie_by_structure: PieSlice[];
  pie_by_district: PieSlice[];
};

const RANGE_LABELS: Array<{ key: RangeKey; label: string }> = [
  { key: '7d', label: '7 ngày' },
  { key: '1m', label: '1 tháng' },
  { key: '3m', label: '3 tháng' },
];

function shortMoney(v: number): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}tỷ`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}tr`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(Math.round(v));
}

function growthBadge(pct: number) {
  if (pct > 0) return <span className={`${s.rcDelta} ${s.rcUp}`}>▲ +{pct}%</span>;
  if (pct < 0) return <span className={`${s.rcDelta} ${s.rcDown}`}>▼ {pct}%</span>;
  return <span className={`${s.rcDelta} ${s.rcFlat}`}>0%</span>;
}

export default function RevenueCharts() {
  const [range, setRange] = useState<RangeKey>('1m');
  const [scope, setScope] = useState<ScopeKey>('approved');
  const [pieMode, setPieMode] = useState<PieMode>('source');
  const [lineMode, setLineMode] = useState<LineMode>('net');
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverSlice, setHoverSlice] = useState<string | null>(null);

  const load = useCallback(async (r: RangeKey, sc: ScopeKey) => {
    setLoading(true);
    setError('');
    setHoverIdx(null);
    try {
      const res = await apiFetch<AnalyticsData>(`/api/v1/finance/analytics?range=${r}&scope=${sc}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu biểu đồ doanh thu.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(range, scope);
  }, [range, scope, load]);

  const activeSlices: PieSlice[] = useMemo(() => {
    if (!data) return [];
    if (pieMode === 'structure') return data.pie_by_structure;
    if (pieMode === 'district') return data.pie_by_district;
    return data.pie_by_source;
  }, [data, pieMode]);

  const pieTotal = useMemo(
    () => activeSlices.reduce((acc, sl) => acc + Math.max(0, sl.amount), 0),
    [activeSlices]
  );

  // Compute SVG donut arc segments (stroke-dasharray on circle r=62)
  const donutSegments = useMemo(() => {
    const r = 62;
    const c = 2 * Math.PI * r;
    if (pieTotal <= 0) return [];
    let offset = 0;
    return activeSlices
      .filter(sl => sl.amount > 0)
      .map(sl => {
        const frac = sl.amount / pieTotal;
        const len = frac * c;
        const seg = { ...sl, dashArray: `${len} ${c - len}`, dashOffset: -offset };
        offset += len;
        return seg;
      });
  }, [activeSlices, pieTotal]);

  // Combo Bar + Line Chart geometry
  const W = 760;
  const H = 290;
  const padL = 56;
  const padR = 52;
  const padT = 22;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const series = data?.series ?? [];
  const maxBar = Math.max(1, ...series.map(p => Math.max(p.gross, p.net)));
  const maxLine = lineMode === 'cumulative'
    ? Math.max(1, ...series.map(p => p.cumulative_gross))
    : maxBar;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const stepX = series.length > 0 ? plotW / series.length : plotW;
  const barW = Math.max(6, Math.min(34, stepX * 0.54));

  const linePoints = series.map((p, i) => {
    const x = padL + stepX * i + stepX / 2;
    const val = lineMode === 'cumulative' ? p.cumulative_gross : p.net;
    const y = padT + plotH - (val / maxLine) * plotH;
    return { x, y, val, p };
  });

  const linePath = linePoints.length > 0
    ? linePoints.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ')
    : '';

  const areaPath = linePoints.length > 0
    ? `${linePath} L ${linePoints[linePoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${linePoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : '';

  const labelStep = series.length <= 8 ? 1 : series.length <= 15 ? 2 : 5;
  const hovered = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null;
  const sum = data?.summary;

  return (
    <section className={s.rcWrap} aria-label="Biểu đồ trực quan doanh thu">
      <div className={s.rcHead}>
        <div>
          <h2 className={s.section} style={{ margin: 0 }}>Phân tích &amp; Biểu đồ Doanh thu</h2>
          {sum && (
            <p className={s.muted} style={{ margin: '4px 0 0' }}>
              Kỳ {sum.date_from} → {sum.date_to} · So sánh tăng trưởng với kỳ liền trước
            </p>
          )}
        </div>
        <div className={s.rcControls}>
          <div className={s.rcPills} role="group" aria-label="Khoảng thời gian">
            {RANGE_LABELS.map(item => (
              <button
                key={item.key}
                type="button"
                className={s.rcPill}
                aria-pressed={range === item.key}
                onClick={() => setRange(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <select
            aria-label="Phạm vi giao dịch"
            className={s.rcSelect}
            value={scope}
            onChange={e => setScope(e.target.value as ScopeKey)}
          >
            <option value="approved">Chỉ đã duyệt</option>
            <option value="all">Gồm chờ duyệt</option>
          </select>
        </div>
      </div>

      {error && <div className={s.error} role="alert">{error}</div>}

      {sum && (
        <div className={s.rcKpis}>
          <div className={s.rcKpi}>
            <small>Doanh thu Gross ({RANGE_LABELS.find(r => r.key === range)?.label})</small>
            <strong>{vnd(sum.total_gross)}</strong>
            <div className={s.rcKpiMeta}>{growthBadge(sum.gross_growth_pct)} <span>so kỳ trước ({vnd(sum.prev_gross)})</span></div>
          </div>
          <div className={s.rcKpi}>
            <small>Doanh thu thuần (Net)</small>
            <strong>{vnd(sum.total_net)}</strong>
            <div className={s.rcKpiMeta}>{growthBadge(sum.net_growth_pct)} <span>căn cứ tính lương</span></div>
          </div>
          <div className={s.rcKpi}>
            <small>Giao dịch chốt</small>
            <strong>{sum.deals_count}</strong>
            <div className={s.rcKpiMeta}><span>Kỳ trước: {sum.prev_deals} giao dịch</span></div>
          </div>
          <div className={s.rcKpi}>
            <small>Chờ duyệt trong kỳ</small>
            <strong>{sum.pending_count}</strong>
            <div className={s.rcKpiMeta}><span>{vnd(sum.pending_gross)}</span></div>
          </div>
        </div>
      )}

      <div className={s.rcGrid}>
        {/* Biểu đồ hình tròn (%) */}
        <article className={s.card} style={{ margin: 0 }}>
          <div className={s.rcCardHead}>
            <h3 style={{ margin: 0 }}>Tỷ trọng Doanh thu (%)</h3>
            <div className={s.rcMiniTabs} role="tablist" aria-label="Chiều phân bổ">
              <button type="button" role="tab" aria-selected={pieMode === 'source'} onClick={() => setPieMode('source')}>Nguồn kênh</button>
              <button type="button" role="tab" aria-selected={pieMode === 'structure'} onClick={() => setPieMode('structure')}>Cơ cấu</button>
              <button type="button" role="tab" aria-selected={pieMode === 'district'} onClick={() => setPieMode('district')}>Khu vực</button>
            </div>
          </div>

          {loading ? (
            <div className={s.empty}>Đang tải biểu đồ…</div>
          ) : pieTotal <= 0 ? (
            <div className={s.empty}>Chưa có doanh thu trong khoảng thời gian này.</div>
          ) : (
            <div className={s.rcDonutLayout}>
              <div className={s.rcDonutBox}>
                <svg viewBox="0 0 180 180" className={s.rcDonutSvg} role="img" aria-label="Biểu đồ hình tròn phần trăm doanh thu">
                  <circle cx="90" cy="90" r="62" fill="none" stroke="#e8edf5" strokeWidth="26" />
                  <g transform="rotate(-90 90 90)">
                    {donutSegments.map(seg => (
                      <circle
                        key={seg.key}
                        cx="90"
                        cy="90"
                        r="62"
                        fill="none"
                        stroke={seg.color}
                        strokeWidth={hoverSlice === seg.key ? 30 : 26}
                        strokeDasharray={seg.dashArray}
                        strokeDashoffset={seg.dashOffset}
                        style={{ transition: 'stroke-width 0.18s ease', cursor: 'pointer' }}
                        onMouseEnter={() => setHoverSlice(seg.key)}
                        onMouseLeave={() => setHoverSlice(null)}
                      />
                    ))}
                  </g>
                </svg>
                <div className={s.rcDonutCenter}>
                  {(() => {
                    const active = activeSlices.find(x => x.key === hoverSlice);
                    return active ? (
                      <>
                        <small>{active.label}</small>
                        <strong>{active.percent}%</strong>
                        <span>{shortMoney(active.amount)}</span>
                      </>
                    ) : (
                      <>
                        <small>Tổng</small>
                        <strong>{shortMoney(pieTotal)}</strong>
                        <span>100%</span>
                      </>
                    );
                  })()}
                </div>
              </div>

              <ul className={s.rcLegend}>
                {activeSlices.map(sl => (
                  <li
                    key={sl.key}
                    data-active={hoverSlice === sl.key}
                    onMouseEnter={() => setHoverSlice(sl.key)}
                    onMouseLeave={() => setHoverSlice(null)}
                  >
                    <span className={s.sw} style={{ background: sl.color }} />
                    <div>
                      <b>{sl.label}</b>
                      <small>{sl.count} giao dịch · {vnd(sl.amount)}</small>
                    </div>
                    <strong>{sl.percent}%</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </article>

        {/* Biểu đồ Cột + Đường xu hướng */}
        <article className={s.card} style={{ margin: 0 }}>
          <div className={s.rcCardHead}>
            <h3 style={{ margin: 0 }}>Tăng trưởng &amp; Xu hướng Doanh thu</h3>
            <div className={s.rcMiniTabs} role="tablist" aria-label="Chế độ đường xu hướng">
              <button type="button" role="tab" aria-selected={lineMode === 'net'} onClick={() => setLineMode('net')}>Đường Net</button>
              <button type="button" role="tab" aria-selected={lineMode === 'cumulative'} onClick={() => setLineMode('cumulative')}>Lũy kế</button>
            </div>
          </div>

          <div className={s.rcChartLegendRow}>
            <span><i style={{ background: '#2563eb' }} /> Cột Gross</span>
            <span><i style={{ background: '#ff5e00' }} /> {lineMode === 'cumulative' ? 'Đường Lũy kế Gross' : 'Đường Xu hướng Net'}</span>
            {hovered && (
              <strong className={s.rcHoverReadout}>
                {hovered.from}{hovered.to !== hovered.from ? ` → ${hovered.to}` : ''} · Gross {vnd(hovered.gross)} · Net {vnd(hovered.net)} ({hovered.deals} giao dịch)
              </strong>
            )}
          </div>

          {loading ? (
            <div className={s.empty}>Đang tải biểu đồ…</div>
          ) : series.length === 0 ? (
            <div className={s.empty}>Chưa có dữ liệu chuỗi thời gian.</div>
          ) : (
            <div className={s.rcSvgWrap}>
              <svg viewBox={`0 0 ${W} ${H}`} className={s.rcComboSvg} role="img" aria-label="Biểu đồ cột và đường doanh thu">
                {/* Gridlines & left Y axis (bars) */}
                {yTicks.map(t => {
                  const y = padT + plotH - t * plotH;
                  return (
                    <g key={t}>
                      <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#e2e8f0" strokeDasharray={t === 0 ? undefined : '4 4'} />
                      <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="#64748b">
                        {shortMoney(maxBar * t)}
                      </text>
                      {lineMode === 'cumulative' && (
                        <text x={W - padR + 8} y={y + 4} textAnchor="start" fontSize="11" fill="#c2410c">
                          {shortMoney(maxLine * t)}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Soft area under trend line */}
                {areaPath && (
                  <path d={areaPath} fill="rgba(255, 94, 0, 0.08)" />
                )}

                {/* Vertical Bars (Gross Revenue) */}
                {series.map((p, i) => {
                  const barH = (p.gross / maxBar) * plotH;
                  const x = padL + stepX * i + (stepX - barW) / 2;
                  const y = padT + plotH - barH;
                  const isActive = hoverIdx === i;
                  return (
                    <g
                      key={p.from}
                      onMouseEnter={() => setHoverIdx(i)}
                      onMouseLeave={() => setHoverIdx(null)}
                      style={{ cursor: 'pointer' }}
                    >
                      <rect
                        x={padL + stepX * i}
                        y={padT}
                        width={stepX}
                        height={plotH}
                        fill={isActive ? 'rgba(37, 99, 235, 0.07)' : 'transparent'}
                      />
                      <rect
                        x={x}
                        y={Math.min(y, padT + plotH - (p.gross > 0 ? 3 : 0))}
                        width={barW}
                        height={Math.max(p.gross > 0 ? 3 : 0, barH)}
                        rx="4"
                        fill={isActive ? '#1d4ed8' : '#3b82f6'}
                      />
                      {(i % labelStep === 0 || i === series.length - 1) && (
                        <text
                          x={padL + stepX * i + stepX / 2}
                          y={H - 18}
                          textAnchor="middle"
                          fontSize="10.5"
                          fill="#475569"
                        >
                          {p.label}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Trend Line */}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#ff5e00"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {linePoints.map((pt, i) => (
                  <circle
                    key={pt.p.from}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoverIdx === i ? 5.5 : (series.length <= 15 || pt.val > 0 ? 3.2 : 0)}
                    fill="#fff"
                    stroke="#ff5e00"
                    strokeWidth="2.2"
                    onMouseEnter={() => setHoverIdx(i)}
                    onMouseLeave={() => setHoverIdx(null)}
                    style={{ cursor: 'pointer' }}
                  />
                ))}
              </svg>
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
