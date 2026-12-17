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
import { isSupabaseConfigured } from '../lib/supabase';
import { TABLES } from '../data/tablesData';
import { fetchTables, subscribeToCatalogUpdates } from '../services/catalogService';
import { fetchLoyaltyMembers, subscribeToLoyaltyUpdates } from '../services/loyaltyService';
import {
  fetchOrders,
  fetchSessions,
  subscribeToStoreUpdates,
} from '../services/orderService';
import { HourlySalesChart } from '../components/owner/HourlySalesChart';
import type {
  HourlyPoint,
  LoyaltyMember,
  Order,
  OwnerTimeframe,
  TableInfo,
  TableSession,
} from '../types';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIstDateKey(iso: string): string {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function getIstHour(iso: string): number {
  return new Date(new Date(iso).getTime() + IST_OFFSET_MS).getUTCHours();
}

function getIstDateWindows() {
  const nowIst = Date.now() + IST_OFFSET_MS;
  const dayMs = 24 * 60 * 60 * 1000;
  const weekKeys = new Set<string>();
  for (let i = 0; i < 7; i += 1) {
    weekKeys.add(new Date(nowIst - i * dayMs).toISOString().slice(0, 10));
  }
  return {
    todayKey: new Date(nowIst).toISOString().slice(0, 10),
    yesterdayKey: new Date(nowIst - dayMs).toISOString().slice(0, 10),
    weekKeys,
  };
}

function getHourSlotIndex(hour: number): number {
  if (hour < 12) return 0;
  if (hour < 14) return 1;
  if (hour < 16) return 2;
  if (hour < 18) return 3;
  if (hour < 20) return 4;
  if (hour < 22) return 5;
  return 6;
}

const HOUR_SLOT_LABELS = ['10 AM', '12 PM', '2 PM', '4 PM', '6 PM', '8 PM', '10 PM'];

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
  const [tables, setTables] = useState<TableInfo[]>(TABLES);
  const [loyaltyMembers, setLoyaltyMembers] = useState<LoyaltyMember[]>([]);

  useEffect(() => {
    document.title = 'Owner Dashboard · iD Vadapalani';
  }, []);

  const loadData = async () => {
    const [o, s, t, l] = await Promise.all([
      fetchOrders(),
      fetchSessions(),
      fetchTables(),
      fetchLoyaltyMembers(),
    ]);
    setOrders(o);
    setSessions(s);
    setTables(t);
    setLoyaltyMembers(l);
  };

  useEffect(() => {
    loadData();
    const unsubStore = subscribeToStoreUpdates(loadData);
    const unsubCatalog = subscribeToCatalogUpdates(loadData);
    const unsubLoyalty = subscribeToLoyaltyUpdates(loadData);
    const timer = window.setInterval(loadData, 4000);
    return () => {
      unsubStore();
      unsubCatalog();
      unsubLoyalty();
      window.clearInterval(timer);
    };
  }, []);

  // Compute all analytics 100% from live Supabase tables
  const analytics = useMemo(() => {
    const { todayKey, yesterdayKey, weekKeys } = getIstDateWindows();
    const inScope = (iso: string) => {
      const key = toIstDateKey(iso);
      if (timeframe === 'today') return key === todayKey;
      if (timeframe === 'yesterday') return key === yesterdayKey;
      return weekKeys.has(key);
    };

    const scopedSessions = sessions.filter((s) => inScope(s.checkInAt));
    const scopedOrders = orders.filter((o) => inScope(o.createdAt));

    const isToday = timeframe === 'today';
    const liveInSessions = sessions.filter((s) => s.status === 'in');
    const scopedInSessions = scopedSessions.filter((s) => s.status === 'in');
    const scopedOutSessions = scopedSessions.filter((s) => s.status === 'out');

    const customersIn = scopedInSessions.reduce((sum, s) => sum + s.guestCount, 0);
    const customersOut = scopedOutSessions.reduce((sum, s) => sum + s.guestCount, 0);
    const totalFootfall = customersIn + customersOut;

    const avgDurationMins =
      scopedSessions.length > 0
        ? Math.round(
            scopedSessions.reduce((sum, s) => sum + calcMins(s.checkInAt, s.checkOutAt), 0) /
              scopedSessions.length
          )
        : 0;

    const totalRevenue = scopedOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalOrders = scopedOrders.length;
    const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / totalOrders) : 0;
    const loyaltyBills = scopedOrders.filter((o) => o.totalAmount > 100).length;

    // Category breakdown
    const catMap = new Map<
      string,
      { category: string; source: 'id-main' | 'chaat'; itemsSold: number; revenue: number }
    >();
    const dishMap = new Map<
      string,
      {
        itemId: string;
        name: string;
        category: string;
        image: string;
        units: number;
        revenue: number;
      }
    >();

    for (const ord of scopedOrders) {
      for (const it of ord.items) {
        const cat = it.category || 'Other';
        const existingCat = catMap.get(cat) ?? {
          category: cat,
          source: it.source || 'id-main',
          itemsSold: 0,
          revenue: 0,
        };
        existingCat.itemsSold += it.quantity;
        existingCat.revenue += it.lineTotal;
        catMap.set(cat, existingCat);

        const existingDish = dishMap.get(it.itemId);
        if (existingDish) {
          existingDish.units += it.quantity;
          existingDish.revenue += it.lineTotal;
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

    const categories = Array.from(catMap.values()).sort((a, b) => b.revenue - a.revenue);
    const idMainRev = categories
      .filter((c) => c.source === 'id-main')
      .reduce((s, c) => s + c.revenue, 0);
    const chaatRev = categories
      .filter((c) => c.source === 'chaat')
      .reduce((s, c) => s + c.revenue, 0);

    const topDishes = Array.from(dishMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // 7-slot hourly breakdown across 10 AM - 11 PM IST
    const hourly: HourlyPoint[] = HOUR_SLOT_LABELS.map((hourLabel) => ({
      hourLabel,
      customersIn: 0,
      sales: 0,
    }));
    for (const s of scopedSessions) {
      const idx = getHourSlotIndex(getIstHour(s.checkInAt));
      hourly[idx].customersIn += s.guestCount;
    }
    for (const o of scopedOrders) {
      const idx = getHourSlotIndex(getIstHour(o.createdAt));
      hourly[idx].sales += o.totalAmount;
    }

    // Order count per session (scoped + cross-checked against order.sessionId)
    const orderCountBySession = new Map<string, number>();
    for (const o of scopedOrders) {
      if (o.sessionId) {
        orderCountBySession.set(o.sessionId, (orderCountBySession.get(o.sessionId) ?? 0) + 1);
      }
    }

    const activityRows = scopedSessions.map((s) => ({
      id: s.id,
      tableNumber: s.tableNumber,
      guestCount: s.guestCount,
      customerName: s.customerName || 'Walk-in Guest',
      checkInLabel: formatTime(s.checkInAt),
      checkOutLabel: s.status === 'out' ? formatTime(s.checkOutAt) : 'Dining Now',
      isIn: s.status === 'in',
      durationMins: calcMins(s.checkInAt, s.checkOutAt),
      orderCount: orderCountBySession.get(s.id) ?? s.orderIds.length,
      totalSpent: s.totalSpent,
    }));

    return {
      customersIn,
      customersOut,
      totalFootfall,
      occupiedTables: isToday ? liveInSessions.length : 0,
      avgDurationMins,
      totalRevenue,
      totalOrders,
      avgOrderValue,
      loyaltyBills,
      idMainRev,
      chaatRev,
      categories,
      topDishes,
      hourly,
      activityRows,
    };
  }, [timeframe, orders, sessions]);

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

  const rawBrandTotal = analytics.idMainRev + analytics.chaatRev;
  const idMainPct =
    rawBrandTotal > 0 ? Math.round((analytics.idMainRev / rawBrandTotal) * 100) : 0;
  const chaatPct = rawBrandTotal > 0 ? 100 - idMainPct : 0;

  return (
    <div className="min-h-screen bg-[#F0F7F2] pb-14">
      {/* Signature Deep Botanical Green Owner Executive Header */}
      <header className="sticky top-0 z-30 border-b border-[#14532D]/20 bg-gradient-to-r from-[#14532D] to-[#15803D] text-white shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-white/15 px-1.5 ring-1 ring-white/20">
              <img
                src="/images/id-logo-white.png"
                alt="iD"
                className="h-6 w-auto object-contain"
              />
            </span>
            <div>
              <h1 className="font-display text-xl font-bold leading-tight text-white">
                Owner Executive Dashboard
              </h1>
              <p className="text-[11px] font-semibold text-[#DCFCE7]">
                iD Vadapalani · Nexus Vijaya Mall · Footfall &amp; Sales Analytics
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSupabaseConfigured && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-[#DCFCE7] ring-1 ring-white/20">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#4ADE80]" />
                Cloud DB Live
              </span>
            )}
            <div className="flex items-center gap-1 rounded-xl border border-white/20 bg-white/15 p-1 backdrop-blur-xs">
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
                      ? 'bg-white text-[#14532D] shadow-xs'
                      : 'text-white/90 hover:text-white'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-bold text-white hover:bg-white hover:text-[#14532D] transition cursor-pointer"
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
            <h2 className="font-display text-lg font-bold text-[#0F2918]">
              Customers In / Out &amp; Dining Footfall
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-3 py-1 text-[11px] font-bold text-[#15803D]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#16A34A]" />
              {analytics.occupiedTables} / {tables.length} Tables Seated Now
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#15803D]/30 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#3F5E4A]">
                <span>Customers In (Seated)</span>
                <LogIn className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#15803D]">
                {analytics.customersIn}
              </p>
              <p className="mt-1 text-[11px] text-[#3F5E4A]">
                Across {analytics.occupiedTables} active tables
              </p>
            </div>

            <div className="rounded-2xl border border-[#CFE5D5] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#3F5E4A]">
                <span>Customers Out (Served)</span>
                <LogOut className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#0F2918]">
                {analytics.customersOut}
              </p>
              <p className="mt-1 text-[11px] text-[#3F5E4A]">Completed dining sessions</p>
            </div>

            <div className="rounded-2xl border border-[#CFE5D5] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#3F5E4A]">
                <span>Total Guest Footfall</span>
                <Users className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#0F2918]">
                {analytics.totalFootfall}
              </p>
              <p className="mt-1 text-[11px] text-[#3F5E4A]">
                Avg. stay {analytics.avgDurationMins} mins
              </p>
            </div>

            <div className="rounded-2xl border border-[#15803D]/30 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-semibold text-[#3F5E4A]">
                <span>Gross Sales</span>
                <IndianRupee className="h-4 w-4 text-[#15803D]" />
              </div>
              <p className="tabular-nums mt-2 text-3xl font-extrabold text-[#14532D]">
                ₹{analytics.totalRevenue.toLocaleString('en-IN')}
              </p>
              <p className="mt-1 text-[11px] text-[#3F5E4A]">
                {analytics.totalOrders} orders · Avg ₹{analytics.avgOrderValue}
              </p>
            </div>
          </div>

          {/* Live 12-Table Occupancy Pulse */}
          {timeframe === 'today' && (
            <div className="mt-4 rounded-2xl border border-[#CFE5D5] bg-white p-4 shadow-sm">
              <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-[#3F5E4A]">
                Live Table Occupancy Pulse
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                {tables.map((t) => {
                  const ses = sessions.find(
                    (s) => s.tableNumber === t.number && s.status === 'in'
                  );
                  return (
                    <div
                      key={t.number}
                      className={`rounded-xl border px-2 py-2 text-center ${
                        ses
                          ? 'border-[#15803D] bg-[#DCFCE7]'
                          : 'border-[#CFE5D5] bg-[#E6F3EA]'
                      }`}
                    >
                      <p className="text-xs font-extrabold text-[#0F2918]">T-{t.number}</p>
                      <p
                        className={`mt-0.5 text-[10px] font-bold ${
                          ses ? 'text-[#15803D]' : 'text-[#688773]'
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
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#CFE5D5] bg-white p-5 shadow-sm">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2918]">
                Revenue by Menu Brand
              </h3>
              <p className="text-xs text-[#3F5E4A]">iD Main Menu vs Chaat by iD</p>

              <div className="mt-4 h-4 w-full overflow-hidden rounded-full bg-[#E6F3EA] flex">
                <div style={{ width: `${idMainPct}%` }} className="bg-[#15803D]" />
                <div style={{ width: `${chaatPct}%` }} className="bg-[#D97706]" />
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-bold text-[#0F2918]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" />
                    iD Vadapalani Main ({idMainPct}%)
                  </span>
                  <span className="tabular-nums font-extrabold text-[#0F2918]">
                    ₹{analytics.idMainRev.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-bold text-[#0F2918]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D97706]" />
                    Chaat by iD ({chaatPct}%)
                  </span>
                  <span className="tabular-nums font-extrabold text-[#0F2918]">
                    ₹{analytics.chaatRev.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#CFE5D5] pt-4">
              <div className="rounded-xl bg-[#E6F3EA] p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#3F5E4A]">
                  <Receipt className="h-3.5 w-3.5 text-[#15803D]" />
                  Avg. Order
                </div>
                <p className="tabular-nums mt-1 text-lg font-extrabold text-[#0F2918]">
                  ₹{analytics.avgOrderValue}
                </p>
              </div>
              <div className="rounded-xl bg-[#FEF3C7] p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#92400E]">
                  <Award className="h-3.5 w-3.5 text-[#D97706]" />
                  Loyalty Bills
                </div>
                <p className="tabular-nums mt-1 text-lg font-extrabold text-[#92400E]">
                  {analytics.loyaltyBills}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 3: CATEGORY SALES & TOP SELLING DISHES */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Category Breakdown */}
          <div className="rounded-2xl border border-[#CFE5D5] bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F2918]">
                  Sales by PDF Menu Category
                </h3>
                <p className="text-xs text-[#3F5E4A]">Item volume &amp; category share</p>
              </div>
              <TrendingUp className="h-4 w-4 text-[#15803D]" />
            </div>

            <div className="space-y-3">
              {analytics.categories.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#688773]">
                  No category sales recorded in this period yet.
                </p>
              ) : (
                analytics.categories.map((cat) => {
                  const maxRev = Math.max(1, analytics.categories[0]?.revenue ?? 1);
                  const pct = Math.max(6, Math.round((cat.revenue / maxRev) * 100));
                  return (
                    <div key={cat.category}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#0F2918]">
                          {cat.category}{' '}
                          <span className="font-medium text-[#3F5E4A]">
                            ({cat.itemsSold} sold)
                          </span>
                        </span>
                        <span className="tabular-nums font-extrabold text-[#0F2918]">
                          ₹{cat.revenue.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#E6F3EA]">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            cat.source === 'chaat' ? 'bg-[#D97706]' : 'bg-[#15803D]'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Top Dishes Leaderboard */}
          <div className="rounded-2xl border border-[#CFE5D5] bg-white p-5 shadow-sm">
            <h3 className="font-display text-base font-bold text-[#0F2918]">
              Top Selling Dishes
            </h3>
            <p className="mb-4 text-xs text-[#3F5E4A]">Best performers across iD &amp; Chaat</p>

            <div className="divide-y divide-[#CFE5D5]">
              {analytics.topDishes.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#688773]">
                  No dishes ordered in this period yet.
                </p>
              ) : (
                analytics.topDishes.map((dish, idx) => (
                  <div key={dish.itemId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#DCFCE7] text-[11px] font-extrabold text-[#15803D]">
                        {idx + 1}
                      </span>
                      <img
                        src={dish.image}
                        alt={dish.name}
                        className="h-10 w-12 shrink-0 rounded-xl object-cover border border-[#CFE5D5]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#0F2918]">{dish.name}</p>
                        <p className="text-[11px] text-[#3F5E4A]">
                          {dish.category} · {dish.units} orders
                        </p>
                      </div>
                    </div>
                    <span className="tabular-nums shrink-0 text-xs font-extrabold text-[#0F2918]">
                      ₹{dish.revenue.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        {/* SECTION 4: CUSTOMERS IN / OUT LOG TABLE */}
        <section className="rounded-2xl border border-[#CFE5D5] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F2918]">
                Customer In / Out Dining Log
              </h3>
              <p className="text-xs text-[#3F5E4A]">
                Live guest check-ins, active seated tables, and checked-out bills
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFE5D5] text-[11px] uppercase tracking-wide text-[#3F5E4A]">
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
              <tbody className="divide-y divide-[#CFE5D5]">
                {analytics.activityRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#E6F3EA]">
                    <td className="py-2.5 pr-3 font-extrabold text-[#0F2918]">
                      Table {row.tableNumber}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#0F2918]">
                      {row.customerName}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{row.guestCount}</td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3F5E4A]">
                      {row.checkInLabel}
                    </td>
                    <td className="py-2.5 px-3">
                      {row.isIn ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#16A34A]" />
                          Dining Now
                        </span>
                      ) : (
                        <span className="tabular-nums text-[#3F5E4A]">{row.checkOutLabel}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3F5E4A]">
                      {row.durationMins}m
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{row.orderCount}</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums font-extrabold text-[#0F2918]">
                      ₹{row.totalSpent.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
                {analytics.activityRows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-[#688773]">
                      No dining sessions recorded in this period yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* SECTION 5: iD LOYALTY MEMBERS LEADERBOARD (LIVE DB) */}
        <section className="rounded-2xl border border-[#CFE5D5] bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Award className="h-4 w-4 text-[#D97706]" />
                <h3 className="font-display text-base font-bold text-[#0F2918]">
                  iD Loyalty Members
                </h3>
              </div>
              <p className="text-xs text-[#3F5E4A]">
                Enrolled diners earning 1 pt per ₹20 on eligible bills exceeding ₹100
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
              <span className="rounded-full bg-[#FEF3C7] px-3 py-1 text-[#92400E]">
                {loyaltyMembers.length} Members
              </span>
              <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-[#15803D]">
                {loyaltyMembers.reduce((s, m) => s + m.points, 0)} Active Points
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#CFE5D5] text-[11px] uppercase tracking-wide text-[#3F5E4A]">
                  <th className="py-2.5 pr-3">Member</th>
                  <th className="py-2.5 px-3">Mobile</th>
                  <th className="py-2.5 px-3">Visits</th>
                  <th className="py-2.5 px-3">Points Balance</th>
                  <th className="py-2.5 pl-3 text-right">Lifetime Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#CFE5D5]">
                {loyaltyMembers.map((member) => (
                  <tr key={member.phone} className="hover:bg-[#E6F3EA]">
                    <td className="py-2.5 pr-3 font-extrabold text-[#0F2918]">{member.name}</td>
                    <td className="py-2.5 px-3 tabular-nums text-[#3F5E4A]">{member.phone}</td>
                    <td className="py-2.5 px-3 tabular-nums">{member.visitsCount}</td>
                    <td className="py-2.5 px-3">
                      <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                        {member.points} pts
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-right tabular-nums font-extrabold text-[#15803D]">
                      ₹{member.totalSpend.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
                {loyaltyMembers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-[#688773]">
                      No loyalty members recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
