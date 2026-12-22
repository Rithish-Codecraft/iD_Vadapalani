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

  return (
    <div className="rounded-2xl border border-black/[0.06] bg-white p-5 shadow-[0_1px_3px_rgba(20,25,21,0.03)]">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold tracking-tight text-[#141915]">
            Revenue &amp; Footfall Trend
          </h3>
          <p className="text-xs text-[#5A655D]">
            Hover any time slot to inspect revenue and guest arrivals
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#5A655D]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2E5D2C]" />
            Sales (₹)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#5A655D]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
            Guests In
          </span>
        </div>
      </div>

      <div className="relative pt-8">
        {/* Horizontal Gridlines & Y-Axis Scale */}
        <div className="pointer-events-none absolute inset-x-0 bottom-7 top-8 flex flex-col justify-between">
          {yTicks.map((tick, idx) => (
            <div key={idx} className="flex items-center gap-2.5">
              <span className="tabular-nums w-11 shrink-0 text-right text-[10px] font-medium text-[#8A948D]">
                {formatAxisRupee(tick)}
              </span>
              <div
                className={`h-px flex-1 ${
                  idx === yTicks.length - 1
                    ? 'bg-[#D6DAD4]'
                    : 'border-t border-dashed border-[#E6E8E4]'
                }`}
              />
            </div>
          ))}
        </div>

        {/* Bars & Interactive Tooltips */}
        <div className="relative ml-[54px] grid h-48 grid-cols-7 items-end gap-2 sm:gap-3.5">
          {data.map((pt, idx) => {
            const barPct =
              pt.sales > 0 ? Math.max(4, Math.min(100, Math.round((pt.sales / niceMax) * 100))) : 0;
            const guestPct = Math.min(94, Math.max(6, Math.round((pt.customersIn / maxCustomers) * 100)));
            const isHovered = hoveredIdx === idx;
            const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;

            return (
              <div
                key={pt.hourLabel}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="relative flex h-full cursor-pointer flex-col items-center justify-end"
              >
                {/* Floating Dark Tooltip Pill */}
                {isHovered && (
                  <div className="animate-fade-in pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#141915] px-2.5 py-1.5 text-center shadow-lg">
                    <p className="tabular-nums text-[11px] font-bold leading-tight text-white">
                      ₹{pt.sales.toLocaleString('en-IN')}
                    </p>
                    <p className="tabular-nums text-[10px] font-medium leading-tight text-white/75">
                      {pt.customersIn} {pt.customersIn === 1 ? 'guest' : 'guests'} in
                    </p>
                  </div>
                )}

                {/* Bar Column Area */}
                <div
                  className={`relative flex h-full w-full max-w-[44px] items-end justify-center rounded-t-xl transition-opacity duration-200 ${
                    isDimmed ? 'opacity-45' : 'opacity-100'
                  }`}
                >
                  {pt.sales > 0 ? (
                    <div
                      style={{ height: `${barPct}%` }}
                      className={`w-full rounded-t-lg bg-gradient-to-t from-[#1B3B1A] to-[#5B8F43] transition-all duration-300 ${
                        isHovered ? 'brightness-110 shadow-[0_6px_18px_rgba(46,93,44,0.28)]' : ''
                      }`}
                    />
                  ) : (
                    <div className="h-[2px] w-full rounded-full bg-[#E6E8E4]" />
                  )}

                  {pt.customersIn > 0 && (
                    <span
                      style={{ bottom: `${guestPct}%` }}
                      className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full border-2 border-white bg-[#D97706] shadow-sm transition-transform ${
                        isHovered ? 'scale-125' : ''
                      }`}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* X-Axis Time Labels */}
        <div className="ml-[54px] mt-2.5 grid grid-cols-7 gap-2 text-center sm:gap-3.5">
          {data.map((pt, idx) => (
            <span
              key={pt.hourLabel}
              className={`text-[10px] font-semibold transition-colors ${
                hoveredIdx === idx ? 'text-[#141915]' : 'text-[#8A948D]'
              }`}
            >
              {pt.hourLabel}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
