import React, { useMemo, useState } from 'react';
import type { Order } from '../types.ts';

export type SalesGranularity = 'daily' | 'weekly' | 'monthly' | 'yearly';

interface BucketPoint {
  key: string;
  label: string;
  revenue: number;
  orders: number;
}

export function getOrderDate(order: Order): Date {
  const iso =
    (typeof order.createdAt === 'string' && order.createdAt) ||
    order.statusHistory?.[0]?.timestamp ||
    '';
  const d = iso ? new Date(iso) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export function buildSalesSeries(
  orders: Order[],
  granularity: SalesGranularity,
): BucketPoint[] {
  const valid = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Returned');
  const now = new Date();
  const buckets = new Map<string, BucketPoint>();

  if (granularity === 'daily') {
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      buckets.set(key, { key, label, revenue: 0, orders: 0 });
    }
    for (const ord of valid) {
      const key = getOrderDate(ord).toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (b) {
        b.revenue += ord.totalAmount;
        b.orders += 1;
      }
    }
  } else if (granularity === 'weekly') {
    for (let i = 7; i >= 0; i--) {
      const start = new Date(now);
      start.setDate(now.getDate() - i * 7 - start.getDay());
      start.setHours(0, 0, 0, 0);
      const key = start.toISOString().slice(0, 10);
      const label = `Wk ${start.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`;
      buckets.set(key, { key, label, revenue: 0, orders: 0 });
    }
    for (const ord of valid) {
      const d = getOrderDate(ord);
      const start = new Date(d);
      start.setDate(d.getDate() - d.getDay());
      start.setHours(0, 0, 0, 0);
      const key = start.toISOString().slice(0, 10);
      const b = buckets.get(key);
      if (b) {
        b.revenue += ord.totalAmount;
        b.orders += 1;
      }
    }
  } else if (granularity === 'monthly') {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
      buckets.set(key, { key, label, revenue: 0, orders: 0 });
    }
    for (const ord of valid) {
      const d = getOrderDate(ord);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const b = buckets.get(key);
      if (b) {
        b.revenue += ord.totalAmount;
        b.orders += 1;
      }
    }
  } else {
    const curYear = now.getFullYear();
    for (let y = curYear - 3; y <= curYear; y++) {
      const key = String(y);
      buckets.set(key, { key, label: key, revenue: 0, orders: 0 });
    }
    for (const ord of valid) {
      const key = String(getOrderDate(ord).getFullYear());
      const b = buckets.get(key);
      if (b) {
        b.revenue += ord.totalAmount;
        b.orders += 1;
      }
    }
  }

  return Array.from(buckets.values());
}

export const AdminSalesChart: React.FC<{ orders: Order[] }> = ({ orders }) => {
  const [granularity, setGranularity] = useState<SalesGranularity>('daily');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => buildSalesSeries(orders, granularity), [orders, granularity]);
  const maxRevenue = Math.max(1000, ...series.map((s) => s.revenue));
  const totalPeriodRevenue = series.reduce((s, p) => s + p.revenue, 0);
  const totalPeriodOrders = series.reduce((s, p) => s + p.orders, 0);

  const width = 760;
  const height = 240;
  const padLeft = 58;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const barSlot = innerW / Math.max(1, series.length);
  const barWidth = Math.min(34, Math.max(12, barSlot * 0.52));

  const areaPath = useMemo(() => {
    if (series.length === 0) return '';
    const coords = series.map((pt, i) => {
      const x = padLeft + i * barSlot + barSlot / 2;
      const y = padTop + innerH - (pt.revenue / maxRevenue) * innerH;
      return { x, y };
    });
    const line = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    return line;
  }, [series, barSlot, innerH, maxRevenue]);

  const hovered = hoveredIdx !== null ? series[hoveredIdx] : null;

  return (
    <div className="bg-white border border-black/10 rounded-2xl p-6 space-y-5 shadow-[0_10px_28px_-18px_rgba(17,17,17,0.18)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8E6B29]">
            Live Database Sales Analytics
          </p>
          <div className="flex items-baseline gap-4 mt-1">
            <h2 className="font-mono text-2xl font-bold text-[#111111] tabular-nums">
              ₹{totalPeriodRevenue.toLocaleString('en-IN')}
            </h2>
            <span className="text-xs text-[#6B665E] font-mono tabular-nums">
              {totalPeriodOrders} orders in window
            </span>
          </div>
        </div>

        <div className="inline-flex items-center bg-[#FAF7F2] border border-black/10 rounded-lg p-1 self-start sm:self-auto">
          {(['daily', 'weekly', 'monthly', 'yearly'] as SalesGranularity[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => {
                setGranularity(g);
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                granularity === g
                  ? 'bg-[#111111] text-[#D4AF37]'
                  : 'text-[#55524C] hover:text-[#111111]'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Hover Tooltip Bar */}
      <div className="h-6 flex items-center justify-between text-xs border-b border-black/6 pb-2">
        {hovered ? (
          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span className="font-semibold text-[#111111]">{hovered.label}</span>
            <span className="text-[#8E6B29] font-bold">
              ₹{hovered.revenue.toLocaleString('en-IN')}
            </span>
            <span className="text-[#6B665E]">{hovered.orders} order(s)</span>
          </div>
        ) : (
          <span className="text-[#8A847A]">
            Hover over any bar to inspect revenue and order volume for that period.
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[540px] h-60 select-none"
          role="img"
          aria-label="Sales Revenue Chart"
        >
          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
            const y = padTop + innerH - pct * innerH;
            const val = Math.round(maxRevenue * pct);
            return (
              <g key={pct}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E8E1D3"
                  strokeDasharray={pct === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#6B665E"
                  fontFamily="JetBrains Mono, monospace"
                >
                  ₹{val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                </text>
              </g>
            );
          })}

          {/* Gold trend line */}
          {areaPath && (
            <path
              d={areaPath}
              fill="none"
              stroke="#B68D40"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Bars + X labels */}
          {series.map((pt, idx) => {
            const xCenter = padLeft + idx * barSlot + barSlot / 2;
            const barH = Math.max(pt.revenue > 0 ? 4 : 1, (pt.revenue / maxRevenue) * innerH);
            const y = padTop + innerH - barH;
            const isHovered = hoveredIdx === idx;
            const showLabel =
              series.length <= 10 || idx % 2 === 0 || idx === series.length - 1;

            return (
              <g
                key={pt.key}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={xCenter - barWidth / 2}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={4}
                  fill={isHovered ? '#D4AF37' : '#111111'}
                  opacity={pt.revenue > 0 ? 0.92 : 0.16}
                />
                <circle
                  cx={xCenter}
                  cy={padTop + innerH - (pt.revenue / maxRevenue) * innerH}
                  r={isHovered ? 4.5 : 3}
                  fill={isHovered ? '#111111' : '#D4AF37'}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                {showLabel && (
                  <text
                    x={xCenter}
                    y={height - 12}
                    textAnchor="middle"
                    fontSize="10"
                    fill={isHovered ? '#111111' : '#6B665E'}
                    fontWeight={isHovered ? '700' : '500'}
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
