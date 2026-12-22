import { useState } from 'react';
import type { HourlyPoint } from '../../types';

interface HourlySalesChartProps {
  data: HourlyPoint[];
}

function formatAxisRupee(value: number): string {
  if (value <= 0) return '₹0';
  if (value >= 1000) {
    const k = value / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${Math.round(value)}`;
}

export function HourlySalesChart({ data }: HourlySalesChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const rawMax = Math.max(0, ...data.map((d) => d.sales));
  const niceMax =
    rawMax <= 0
      ? 1000
      : rawMax <= 1000
      ? Math.ceil(rawMax / 250) * 250
      : Math.ceil(rawMax / 1000) * 1000;
  const maxCustomers = Math.max(1, ...data.map((d) => d.customersIn));

  const yTicks = [niceMax, Math.round(niceMax * 0.66), Math.round(niceMax * 0.33), 0];

  // SVG chart geometry
  const width = 680;
  const height = 220;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const slotCount = Math.max(1, data.length);
  const slotW = plotW / slotCount;
  const barW = Math.min(42, slotW * 0.54);

  const linePoints = data
    .map((pt, idx) => {
      const cx = padLeft + idx * slotW + slotW / 2;
      const ratio = pt.customersIn > 0 ? Math.min(1, pt.customersIn / maxCustomers) : 0;
      const cy = padTop + plotH - ratio * plotH * 0.88;
      return { cx, cy, pt, idx };
    });

  const polylineStr = linePoints.map((p) => `${p.cx},${p.cy}`).join(' ');
  const activePoint = hoveredIdx !== null ? linePoints[hoveredIdx] : null;

  const peakPoint =
    rawMax > 0
      ? data.reduce((best, cur) => (cur.sales > best.sales ? cur : best), data[0])
      : null;

  return (
    <div className="surface-card rounded-2xl p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B]">
            Intraday Telemetry
          </p>
          <h3 className="font-display mt-0.5 text-xl font-semibold tracking-[-0.015em] text-[#181A17]">
            Revenue &amp; Footfall Trend
          </h3>
          <p className="text-xs text-[#635E55]">
            Hover any time slot to inspect revenue and guest arrivals
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
          {peakPoint ? (
            <span className="rounded-full border border-[#E7D4AD] bg-[#F9F2E3] px-2.5 py-0.5 text-[10px] font-bold text-[#8B6422]">
              Peak: {peakPoint.hourLabel} (₹{peakPoint.sales.toLocaleString('en-IN')})
            </span>
          ) : (
            <span className="rounded-full border border-[#E7DFD1] bg-[#FAF7F2] px-2.5 py-0.5 text-[10px] font-semibold text-[#928B7E]">
              Awaiting first order
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 text-[#635E55]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#1E4428]" />
            Sales (₹)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#635E55]">
            <span className="h-0.5 w-4 rounded-full bg-[#B5883B]" />
            Guests In
          </span>
        </div>
      </div>

      <div className="relative w-full">
        {/* Interactive Floating Deep-Pine Tooltip */}
        {activePoint && (
          <div
            style={{
              left: `${(activePoint.cx / width) * 100}%`,
            }}
            className="animate-fade-in pointer-events-none absolute -top-2 z-20 -translate-x-1/2 whitespace-nowrap rounded-xl bg-[#12261A] px-3 py-1.5 text-center shadow-lg ring-1 ring-[#D4A853]/35"
          >
            <p className="tabular-nums text-[11px] font-bold leading-tight text-[#FAF7F2]">
              ₹{activePoint.pt.sales.toLocaleString('en-IN')}
            </p>
            <p className="tabular-nums text-[10px] font-medium leading-tight text-[#E5C57B]">
              {activePoint.pt.customersIn}{' '}
              {activePoint.pt.customersIn === 1 ? 'guest' : 'guests'} in ·{' '}
              {activePoint.pt.hourLabel}
            </p>
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible"
          role="img"
          aria-label="Hourly revenue and footfall trend chart"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <linearGradient id="luxuryBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2E5D2C" />
              <stop offset="100%" stopColor="#12261A" />
            </linearGradient>
          </defs>

          {/* Dashed Horizontal Gridlines & Y-Axis Labels */}
          {yTicks.map((tick, idx) => {
            const y = padTop + (idx / (yTicks.length - 1)) * plotH;
            const isBase = idx === yTicks.length - 1;
            return (
              <g key={idx}>
                <text
                  x={padLeft - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#928B7E"
                  fontSize="10"
                  fontWeight="600"
                >
                  {formatAxisRupee(tick)}
                </text>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke={isBase ? '#D7CCB8' : '#EAE3D6'}
                  strokeWidth="1"
                  strokeDasharray={isBase ? undefined : '4 4'}
                />
              </g>
            );
          })}

          {/* Hovered Slot Subtle Highlight Band */}
          {hoveredIdx !== null && (
            <rect
              x={padLeft + hoveredIdx * slotW + 2}
              y={padTop}
              width={slotW - 4}
              height={plotH}
              rx="10"
              fill="#FAF7F2"
            />
          )}

          {/* Sales Bars */}
          {data.map((pt, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2;
            const barH = pt.sales > 0 ? Math.max(5, (pt.sales / niceMax) * plotH) : 2;
            const x = cx - barW / 2;
            const y = padTop + plotH - barH;
            const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;

            return (
              <rect
                key={pt.hourLabel}
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={pt.sales > 0 ? 6 : 1}
                fill={pt.sales > 0 ? 'url(#luxuryBarGrad)' : '#EAE3D6'}
                opacity={isDimmed ? 0.4 : 1}
                className="transition-all duration-200"
              />
            );
          })}

          {/* Burnished Brass Guests In Trendline */}
          {data.some((d) => d.customersIn > 0) && (
            <>
              <polyline
                fill="none"
                stroke="#B5883B"
                strokeWidth="2.25"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={polylineStr}
              />
              {linePoints.map((p) => {
                const isHovered = hoveredIdx === p.idx;
                if (p.pt.customersIn <= 0 && !isHovered) return null;
                return (
                  <circle
                    key={`dot-${p.idx}`}
                    cx={p.cx}
                    cy={p.cy}
                    r={isHovered ? 5.5 : 3.75}
                    fill="#B5883B"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    className="transition-all duration-150"
                  />
                );
              })}
            </>
          )}

          {/* X-Axis Time Labels */}
          {data.map((pt, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2;
            const isHovered = hoveredIdx === idx;
            return (
              <text
                key={`lbl-${pt.hourLabel}`}
                x={cx}
                y={height - 8}
                textAnchor="middle"
                fill={isHovered ? '#12261A' : '#928B7E'}
                fontSize="10.5"
                fontWeight={isHovered ? '700' : '600'}
              >
                {pt.hourLabel}
              </text>
            );
          })}

          {/* Full-Height Interactive Hover Hit Targets */}
          {data.map((pt, idx) => (
            <rect
              key={`hit-${pt.hourLabel}`}
              x={padLeft + idx * slotW}
              y={padTop - 8}
              width={slotW}
              height={plotH + padBottom}
              fill="transparent"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(idx)}
            />
          ))}
        </svg>
      </div>
    </div>
  );
}
