import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Download,
  IndianRupee,
  LogIn,
  LogOut,
  Receipt,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  OWNER_BASELINES,
  type OwnerTimeframe,
} from '../data/ownerBaselineData';
import { isSupabaseConfigured } from '../lib/supabase';
import { TABLES } from '../data/tablesData';
import {
  fetchOrders,
  fetchSessions,
  subscribeToStoreUpdates,
} from '../services/orderService';
import { HourlySalesChart } from '../components/owner/HourlySalesChart';
import type { Order, TableSession } from '../types';

function formatTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function calcMins(startIso: string, endIso?: string): number {
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  return Math.max(1, Math.round((end - new Date(startIso).getTime()) / 60000));
}

export function OwnerApp() {
  const [timeframe, setTimeframe] = useState<OwnerTimeframe>('today');
  const [orders, setOrders] = useState<Order[]>([]);
  const [sessions, setSessions] = useState<TableSession[]>([]);

  useEffect(() => {
    document.title = 'Owner Dashboard · iD Vadapalani';
  }, []);

  const loadData = async () => {
    const [o, s] = await Promise.all([fetchOrders(), fetchSessions()]);
    setOrders(o);
    setSessions(s);
  };

  useEffect(() => {
    loadData();
    const unsub = subscribeToStoreUpdates(loadData);
    const timer = window.setInterval(loadData, 3000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  const baseline = OWNER_BASELINES[timeframe];

  // Merge live sessions & orders into "today" snapshot so every check-in/out & order reflects live
  const analytics = useMemo(() => {
    const isToday = timeframe === 'today';
    const liveInSessions = sessions.filter((s) => s.status === 'in');
    const liveOutSessions = sessions.filter((s) => s.status === 'out');

    const liveCustomersIn = isToday
      ? liveInSessions.reduce((sum, s) => sum + s.guestCount, 0)
      : 0;
    const liveCustomersOut = isToday
      ? liveOutSessions.reduce((sum, s) => sum + s.guestCount, 0)
      : 0;

    const customersIn = liveCustomersIn;
    const customersOut = baseline.customersOut + liveCustomersOut;
    const totalFootfall = customersIn + customersOut;

    const liveRevenue = isToday ? orders.reduce((s, o) => s + o.totalAmount, 0) : 0;
    const totalRevenue = baseline.baseRevenue + liveRevenue;
    const totalOrders = baseline.baseOrders + (isToday ? orders.length : 0);
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const loyaltyBills =
      baseline.loyaltyBills + (isToday ? orders.filter((o) => o.totalAmount > 100).length : 0);

    // Category breakdown
    const catMap = new Map<
      string,
      { category: string; source: 'id-main' | 'chaat'; itemsSold: number; revenue: number }
    >();
    for (const c of baseline.categories) {
      catMap.set(c.category, { ...c });
    }
    if (isToday) {
      for (const ord of orders) {
        for (const it of ord.items) {
          const cat = it.category || 'Other';
          const existing = catMap.get(cat) ?? {
            category: cat,
            source: it.source || 'id-main',
            itemsSold: 0,
            revenue: 0,
          };
          existing.itemsSold += it.quantity;
          existing.revenue += it.lineTotal;
          catMap.set(cat, existing);
        }
      }
    }
    const categories = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue);

    const idMainRev = categories
      .filter((c) => c.source === 'id-main')
      .reduce((s, c) => s + c.revenue, 0);
    const chaatRev = categories
      .filter((c) => c.source === 'chaat')
      .reduce((s, c) => s + c.revenue, 0);

    // Top dishes merge
    const dishMap = new Map(baseline.topDishes.map((d) => [d.itemId, { ...d }]));
    if (isToday) {
      for (const ord of orders) {
        for (const it of ord.items) {
          const prev = dishMap.get(it.itemId);
          if (prev) {
            prev.units += it.quantity;
            prev.revenue += it.lineTotal;
          } else {
            dishMap.set(it.itemId, {
              itemId: it.itemId,
              name: it.name,
              category: it.category || 'Menu',
              image: it.image || '/images/dishes/id-001.webp',
              units: it.quantity,
              revenue: it.lineTotal,
            });
          }
        }
      }
    }
    const topDishes = Array.from(dishMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Hourly chart
    const hourly = baseline.hourly.map((h, idx) =>
      isToday && idx === baseline.hourly.length - 1
        ? {
            ...h,
            customersIn: h.customersIn + liveCustomersIn,
            sales: h.sales + liveRevenue,
          }
        : h
    );

    // Unified In / Out activity rows
    const liveRows = isToday
      ? sessions.map((s) => ({
          id: s.id,
          tableNumber: s.tableNumber,
          guestCount: s.guestCount,
          customerName: s.customerName || 'Walk-in Guest',
          checkInLabel: formatTime(s.checkInAt),
          checkOutLabel: s.status === 'out' ? formatTime(s.checkOutAt) : 'Dining Now',
          isIn: s.status === 'in',
          durationMins: calcMins(s.checkInAt, s.checkOutAt),
          orderCount: s.orderIds.length,
          totalSpent: s.totalSpent,
        }))
      : [];

    const historicalRows = baseline.recentOutSessions.map((r) => ({
      ...r,
      customerName: r.customerName || 'Walk-in Guest',
      isIn: false,
    }));

    return {
      customersIn,
      customersOut,
      totalFootfall,
      occupiedTables: isToday ? liveInSessions.length : 0,
      avgDurationMins: baseline.avgDurationMins,
      totalRevenue,
      totalOrders,
      avgOrderValue,
      loyaltyBills,
      idMainRev,
      chaatRev,
      categories,
      topDishes,
      hourly,
      activityRows: [...liveRows, ...historicalRows],
    };
  }, [timeframe, baseline, orders, sessions]);

  const handleExportCsv = () => {
    const header = 'Category,Menu Brand,Items Sold,Revenue (INR)\n';
    const rows = analytics.categories
      .map(
        (c) =>
          `"${c.category}","${c.source === 'chaat' ? 'Chaat by iD' : 'iD Main Menu'}",${c.itemsSold},${c.revenue}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `id-vadapalani-sales-${timeframe}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const brandTotal = Math.max(1, analytics.idMainRev + analytics.chaatRev);
  const idMainPct = Math.round((analytics.idMainRev / brandTotal) * 100);
  const chaatPct = 100 - idMainPct;

  return (
    <div className="min-h-screen bg-[#F8F3EA] pb-14">
      {/* Isolated Owner Executive Header */}
      <header className="sticky top-0 z-30 border-b border-[#E4D8C5] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-[#241914] px-1.5 shadow-sm">
              <img
                src="/images/id-logo-white.png"
                alt="iD"
                className="h-6 w-auto object-contain"
              />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold leading-tight text-[#241914]">
                Owner Executive Dashboard
              </h1>
              <p className="text-[11px] font-semibold text-[#6B5B4E]">
                iD Vadapalani · Nexus Vijaya Mall · Footfall &amp; Sales Analytics
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSupabaseConfigured && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E5631]/10 px-2.5 py-1 text-[11px] font-bold text-[#1E5631]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E5631]" />
                Cloud DB Live
              </span>
            )}
            <div className="flex items-center gap-1 rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] p-1">
              {(
                [
                  { id: 'today', label: 'Today (Live)' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: 'week', label: 'Last 7 Days' },
                ] as { id: OwnerTimeframe; label: string }[]
              ).map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  onClick={() => setTimeframe(tf.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    timeframe === tf.id
                      ? 'bg-[#7A1F18] text-white shadow-sm'
                      : 'text-[#5C4E44] hover:text-[#241914]'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A1F18]/30 bg-[#7A1F18]/5 px-3.5 py-2 text-xs font-bold text-[#7A1F18] hover:bg-[#7A1F18] hover:text-white transition cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Export Sales CSV
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6">
        {/* SECTION 1: CUSTOMERS IN / OUT & OCCUPANCY */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#241914]">
              Customers In / Out &amp; Dining Footfall
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E5631]/10 px-3 py-1 text-[11px] font-bold text-[#1E5631]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E5631]" />
              {analytics.occupiedTables} / 12 Tables Seated Now
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#1E5631]/25 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B5B4E]">
                <span>Customers In (Seated)</span>
                <LogIn className="h-4 w-4 text-[#1E5631]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#1E5631]">
                {analytics.customersIn}
              </p>
              <p className="mt-1 text-[11px] text-[#6B5B4E]">
                Across {analytics.occupiedTables} active tables
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B5B4E]">
                <span>Customers Out (Served)</span>
                <LogOut className="h-4 w-4 text-[#7A1F18]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#241914]">
                {analytics.customersOut}
              </p>
              <p className="mt-1 text-[11px] text-[#6B5B4E]">Completed dining sessions</p>
            </div>

            <div className="rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B5B4E]">
                <span>Total Guest Footfall</span>
                <Users className="h-4 w-4 text-[#C98A1C]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#241914]">
                {analytics.totalFootfall}
              </p>
              <p className="mt-1 text-[11px] text-[#6B5B4E]">
                Avg. stay {analytics.avgDurationMins} mins
              </p>
            </div>

            <div className="rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#6B5B4E]">
                <span>Gross Sales</span>
                <IndianRupee className="h-4 w-4 text-[#7A1F18]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#7A1F18]">
                ₹{analytics.totalRevenue.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-[#6B5B4E]">
                {analytics.totalOrders} orders · Avg ₹{analytics.avgOrderValue}
              </p>
            </div>
          </div>

          {/* Live 12-Table Occupancy Pulse */}
          {timeframe === 'today' && (
            <div className="mt-4 rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#6B5B4E]">
                Live Table Occupancy Pulse
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                {TABLES.map((t) => {
                  const ses = sessions.find(
                    (s) => s.tableNumber === t.number && s.status === 'in'
                  );
                  return (
                    <div
                      key={t.number}
                      className={`rounded-xl border px-2 py-2 text-center ${
                        ses
                          ? 'border-[#1E5631]/40 bg-[#1E5631]/10'
                          : 'border-[#EAE0D0] bg-[#F8F3EA]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#241914]">T-{t.number}</p>
                      <p
                        className={`mt-0.5 text-[10px] font-bold ${
                          ses ? 'text-[#1E5631]' : 'text-[#8C7B6E]'
                        }`}
                      >
                        {ses ? `${ses.guestCount} In` : 'Open'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* SECTION 2: SALES REPORT CHARTS & BRAND SPLIT */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <HourlySalesChart data={analytics.hourly} />
          </div>

          {/* Brand Split & Loyalty KPIs */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E4D8C5] bg-white p-5 shadow-sm">
            <div>
              <h3 className="font-display text-base font-bold text-[#241914]">
                Revenue by Menu Brand
              </h3>
              <p className="text-xs text-[#6B5B4E]">iD Main Menu vs Chaat by iD</p>

              <div className="mt-4 h-4 w-full overflow-hidden rounded-full bg-[#EFE7D8] flex">
                <div style={{ width: `${idMainPct}%` }} className="bg-[#7A1F18]" />
                <div style={{ width: `${chaatPct}%` }} className="bg-[#D97706]" />
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-bold text-[#241914]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#7A1F18]" />
                    iD Vadapalani Main ({idMainPct}%)
                  </span>
                  <span className="tabular-nums font-extrabold text-[#241914]">
                    ₹{analytics.idMainRev.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-bold text-[#241914]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                    Chaat by iD ({chaatPct}%)
                  </span>
                  <span className="tabular-nums font-extrabold text-[#241914]">
                    ₹{analytics.chaatRev.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#EFE7D8] pt-4">
              <div className="rounded-xl bg-[#F8F3EA] p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#6B5B4E]">
                  <Receipt className="h-3.5 w-3.5 text-[#7A1F18]" />
                  Avg. Order
                </div>
                <p className="tabular-nums mt-1 text-lg font-extrabold text-[#241914]">
                  ₹{analytics.avgOrderValue}
                </p>
              </div>
              <div className="rounded-xl bg-amber-50 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#7C4A03]">
                  <Award className="h-3.5 w-3.5 text-[#C98A1C]" />
                  Loyalty Bills
                </div>
                <p className="tabular-nums mt-1 text-lg font-extrabold text-[#7C4A03]">
                  {analytics.loyaltyBills}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: CATEGORY SALES & TOP SELLING DISHES */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Category Breakdown */}
          <div className="rounded-2xl border border-[#E4D8C5] bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#241914]">
                  Sales by PDF Menu Category
                </h3>
                <p className="text-xs text-[#6B5B4E]">Item volume &amp; category share</p>
              </div>
              <TrendingUp className="h-4 w-4 text-[#7A1F18]" />
            </div>

            <div className="space-y-3">
              {analytics.categories.map((cat) => {
                const maxRev = Math.max(1, analytics.categories[0]?.revenue ?? 1);
                const pct = Math.max(6, Math.round((cat.revenue / maxRev) * 100));
                return (
                  <div key={cat.category}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#241914]">
                        {cat.category}{' '}
                        <span className="font-medium text-[#6B5B4E]">
                          ({cat.itemsSold} sold)
                        </span>
                      </span>
                      <span className="tabular-nums font-extrabold text-[#241914]">
                        ₹{cat.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F8F3EA]">
                      <div
                        style={{ width: `${pct}%` }}
                        className={`h-full rounded-full ${
                          cat.source === 'chaat' ? 'bg-[#D97706]' : 'bg-[#7A1F18]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Dishes Leaderboard */}
          <div className="rounded-2xl border border-[#E4D8C5] bg-white p-5 shadow-sm">
            <h3 className="font-display text-base font-bold text-[#241914]">
              Top Selling Dishes
            </h3>
            <p className="mb-4 text-xs text-[#6B5B4E]">Best performers across iD &amp; Chaat</p>

            <div className="divide-y divide-[#F2EAE0]">
              {analytics.topDishes.map((dish, idx) => (
                <div key={dish.itemId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#EFE7D8] text-[11px] font-extrabold text-[#7A1F18]">
                      {idx + 1}
                    </span>
                    <img
                      src={dish.image}
                      alt={dish.name}
                      className="h-10 w-12 shrink-0 rounded-xl object-cover border border-[#E4D8C5]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-[#241914]">{dish.name}</p>
                      <p className="text-[11px] text-[#6B5B4E]">
                        {dish.category} · {dish.units} orders
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-xs font-extrabold text-[#241914]">
                    ₹{dish.revenue.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 4: CUSTOMERS IN / OUT LOG TABLE */}
        <section className="rounded-2xl border border-[#E4D8C5] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-[#241914]">
                Customer In / Out Dining Log
              </h3>
              <p className="text-xs text-[#6B5B4E]">
                Live guest check-ins, active seated tables, and checked-out bills
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4D8C5] text-[11px] uppercase tracking-wide text-[#6B5B4E]">
                  <th className="py-2.5 pr-3">Table</th>
                  <th className="py-2.5 px-3">Guest</th>
                  <th className="py-2.5 px-3">Guests In</th>
                  <th className="py-2.5 px-3">Check-In</th>
                  <th className="py-2.5 px-3">Check-Out</th>
                  <th className="py-2.5 px-3">Duration</th>
                  <th className="py-2.5 px-3">Orders</th>
                  <th className="py-2.5 pl-3 text-right">Bill Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2EAE0]">
                {analytics.activityRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF6F0]">
                    <td className="py-2.5 pr-3 font-extrabold text-[#241914]">
                      Table {row.tableNumber}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#241914]">
                      {row.customerName}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{row.guestCount}</td>
                    <td className="py-2.5 px-3 tabular-nums text-[#5C4E44]">
                      {row.checkInLabel}
                    </td>
                    <td className="py-2.5 px-3">
                      {row.isIn ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1E5631]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#1E5631]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#1E5631]" />
                          Dining Now
                        </span>
                      ) : (
                        <span className="tabular-nums text-[#5C4E44]">{row.checkOutLabel}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#5C4E44]">
                      {row.durationMins}m
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{row.orderCount}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums font-extrabold text-[#241914]">
                      ₹{row.totalSpent.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
