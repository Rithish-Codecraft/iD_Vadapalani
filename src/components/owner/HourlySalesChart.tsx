import type { HourlyPoint } from '../../types';

interface HourlySalesChartProps {
  data: HourlyPoint[];
}

export function HourlySalesChart({ data }: HourlySalesChartProps) {
  const maxSales = Math.max(1, ...data.map((d) => d.sales));
  const maxCustomers = Math.max(1, ...data.map((d) => d.customersIn));

  return (
    <div className="rounded-2xl border border-[#E2ECE5] bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-bold text-[#1B2A1E]">
            Sales Revenue &amp; Customers In Trend
          </h3>
          <p className="text-xs text-[#526657]">
            Revenue (₹) bars paired with guest arrivals (Customers In)
          </p>
        </div>
        <div className="flex items-center gap-4 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-[#2F9E44]">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2F9E44]" />
            Sales (₹)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#B37400]">
            <span className="h-2.5 w-2.5 rounded-full bg-[#F59F00]" />
            Customers In
          </span>
        </div>
      </div>

      <div className="grid grid-cols-7 items-end gap-2 pt-4" style={{ minHeight: 190 }}>
        {data.map((pt) => {
          const barPct = pt.sales > 0 ? Math.max(8, Math.round((pt.sales / maxSales) * 100)) : 0;
          const guestPct = Math.round((pt.customersIn / maxCustomers) * 100);

          return (
            <div key={pt.hourLabel} className="flex flex-col items-center gap-1.5">
              <span className="tabular-nums text-[10px] font-bold text-[#B37400]">
                {pt.customersIn} in
              </span>
              <div className="relative flex h-32 w-full max-w-[44px] items-end justify-center rounded-xl bg-[#F4F8F5] p-1">
                <div
                  title={`${pt.hourLabel}: ₹${pt.sales.toLocaleString('en-IN')} · ${pt.customersIn} guests`}
                  style={{ height: `${barPct}%` }}
                  className="w-full rounded-lg bg-gradient-to-t from-[#2F9E44] to-[#51CF66] transition-all"
                />
                {pt.customersIn > 0 && (
                  <span
                    style={{ bottom: `${Math.min(88, Math.max(8, guestPct))}%` }}
                    className="absolute -right-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#F59F00] shadow"
                  />
                )}
              </div>
              <span className="tabular-nums text-[10px] font-bold text-[#1B2A1E]">
                ₹{pt.sales >= 1000 ? `${(pt.sales / 1000).toFixed(1)}k` : pt.sales}
              </span>
              <span className="text-[10px] font-semibold text-[#526657]">{pt.hourLabel}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
