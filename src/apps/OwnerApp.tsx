import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Download,
  IndianRupee,
  LayoutDashboard,
  LogIn,
  LogOut,
  Receipt,
  ScrollText,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { TABLES } from '../data/tablesData';
import { fetchTables, subscribeToCatalogUpdates } from '../services/catalogService';
import {
  fetchOrders,
  fetchSessions,
  subscribeToStoreUpdates,
} from '../services/orderService';
import { HourlySalesChart } from '../components/owner/HourlySalesChart';
import { STAFF_AUTH_PAUSED, StaffAuthGate } from '../components/auth/StaffAuthGate';
import type {
  HourlyPoint,
  Order,
  OwnerTimeframe,
  StaffProfile,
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
  return (
    <StaffAuthGate
      allowedRoles={['owner']}
      portalTitle="Owner Executive Dashboard"
      portalSubtitle="iD Vadapalani · Footfall & Sales Analytics"
    >
      {({ staff, onSignOut }) => <OwnerDashboardContent staff={staff} onSignOut={onSignOut} />}
    </StaffAuthGate>
  );
}

function OwnerDashboardContent({
  staff,
  onSignOut,
}: {
  staff: StaffProfile;
  onSignOut: () => Promise<void>;
}) {
  const [timeframe, setTimeframe] = useState<OwnerTimeframe>('today');
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [tables, setTables] = useState<TableInfo[]>(TABLES);
  const [initialLoading, setInitialLoading] = useState(true);

  useEffect(() => {
    document.title = 'Owner Dashboard · iD Vadapalani';
  }, []);

  const loadData = async () => {
    try {
      const [o, s, t] = await Promise.all([
        fetchOrders(),
        fetchSessions(),
        fetchTables(),
      ]);
      setOrders(o);
      setSessions(s);
      setTables(t);
    } finally {
      setInitialLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const unsubStore = subscribeToStoreUpdates(loadData);
    const unsubCatalog = subscribeToCatalogUpdates(loadData);
    const timer = window.setInterval(loadData, 4000);
    return () => {
      unsubStore();
      unsubCatalog();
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

  const ownerSections = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'revenue-trend', label: 'Revenue Trend', icon: BarChart3 },
    { id: 'menu-performance', label: 'Menu Performance', icon: UtensilsCrossed },
    { id: 'dining-log', label: 'Dining Log', icon: ScrollText },
  ];

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const timeframeLabel =
    timeframe === 'today'
      ? 'Today (Live)'
      : timeframe === 'yesterday'
      ? 'Yesterday'
      : 'Last 7 Days';

  return (
    <div className="min-h-screen bg-[#FAF7F2] lg:flex">
      {/* Desktop Velvety Luxury Pine Executive Left Sidebar */}
      <aside className="pine-luxury-surface hidden border-r border-[#1F3A29] text-[#FAF7F2] lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[256px] lg:shrink-0 lg:flex-col">
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-5">
          <span className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl bg-white/10 px-1.5 ring-1 ring-[#D4A853]/45">
            <img
              src="/images/id-logo-white.png?v=2"
              alt="iD"
              className="h-6 w-auto object-contain"
            />
          </span>
          <div className="min-w-0">
            <p className="font-display truncate text-lg font-semibold leading-none tracking-[-0.02em] text-white">
              iD Vadapalani
            </p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4A853]">
              Owner Suite
            </p>
          </div>
        </div>

        <nav aria-label="Owner analytics sections" className="flex-1 space-y-5 px-3 py-4">
          <div>
            <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8FA495]">
              Analytics
            </p>
            <div className="space-y-1">
              {ownerSections.map((sec) => {
                const Icon = sec.icon;
                const active = activeSection === sec.id;
                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => scrollToSection(sec.id)}
                    className={`relative flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white/[0.11] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ring-1 ring-[#D4A853]/35'
                        : 'text-[#D3DDD4]/80 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#D4A853]" />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-[#E5C57B]' : 'text-[#8FA495]'}`}
                    />
                    <span>{sec.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-2">
            <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8FA495]">
              Reporting Window
            </p>
            <div className="space-y-1">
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
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    timeframe === tf.id
                      ? 'bg-[#D4A853]/18 text-[#F6DFAC] ring-1 ring-[#D4A853]/35'
                      : 'text-[#B7C7B9] hover:bg-white/[0.05] hover:text-white'
                  }`}
                >
                  <span>{tf.label}</span>
                  {timeframe === tf.id && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4A853]" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </nav>

        <div className="space-y-2.5 border-t border-white/10 p-3.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#D4A853] px-3 py-2 text-xs font-bold text-[#12261A] shadow-xs transition hover:bg-[#DFBE78] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <div className="rounded-xl border border-white/[0.08] bg-white/[0.05] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#65C466]" />
              <span className="text-[11px] font-bold text-[#FAF7F2]">
                {isSupabaseConfigured ? 'Cloud DB Live' : 'Live Sync'}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-[#B7C7B9]">Nexus Vijaya Mall · Pure Veg</p>
          </div>

          <a
            href="/manager"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold text-[#D3DDD4]/80 transition hover:bg-white/[0.06] hover:text-[#E5C57B]"
          >
            <span>Manager POS</span>
            <span>→</span>
          </a>

          {!STAFF_AUTH_PAUSED && (
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <p className="truncate px-1 text-[10px] font-semibold text-[#B7C7B9]">
                {staff.email}
              </p>
              <button
                type="button"
                onClick={onSignOut}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-semibold text-white hover:bg-white/[0.12] transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Right Executive Workspace */}
      <div className="min-w-0 flex-1 pb-16">
        {/* Compact Dark-Pine Mobile/Tablet Header */}
        <header className="sticky top-0 z-30 bg-[#12261A] text-white shadow-md lg:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1C3826] px-1 ring-1 ring-[#B5883B]/45">
                <img
                  src="/images/id-logo-white.png?v=2"
                  alt="iD"
                  className="h-4.5 w-auto object-contain"
                />
              </span>
              <div className="min-w-0">
                <p className="font-display truncate text-base font-bold leading-none text-white">
                  iD Vadapalani
                </p>
                <p className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-[#D4A853]">
                  Owner Suite
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 rounded-lg bg-[#D4A853] px-2.5 py-1.5 text-[11px] font-bold text-[#12261A] cursor-pointer"
              >
                <Download className="h-3 w-3" />
                CSV
              </button>
              {!STAFF_AUTH_PAUSED && (
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign Out"
                  className="rounded-lg bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 border-t border-white/10 px-4 py-2">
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
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  timeframe === tf.id
                    ? 'bg-[#D4A853] text-[#12261A]'
                    : 'bg-white/[0.08] text-[#E6DFD1]'
                }`}
              >
                {tf.label}
              </button>
            ))}
          </div>
        </header>

        {/* Desktop Slim Executive Header Bar */}
        <div className="sticky top-0 z-20 hidden items-center justify-between gap-4 border-b border-[#E7DFD1] bg-[#FAF7F2]/94 px-6 py-3.5 backdrop-blur-xl lg:flex">
          <div>
            <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-[#1A1A18]">
              Executive Overview
            </h1>
            <p className="text-xs text-[#635E55]">
              {timeframeLabel} · Nexus Vijaya Mall footfall, revenue &amp; brand mix
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#CFE0C5] bg-[#EAF2E4] px-3 py-1 text-[11px] font-semibold text-[#1E4428]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
              {analytics.occupiedTables} / {tables.length} Tables Seated
            </span>

            <div className="flex items-center gap-0.5 rounded-xl bg-[#EDE6D8] p-1">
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
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    timeframe === tf.id
                      ? 'bg-white text-[#12261A] shadow-xs'
                      : 'text-[#635E55] hover:text-[#1A1A18]'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#12261A] px-3.5 py-2 text-xs font-semibold text-[#FAF7F2] shadow-xs ring-1 ring-[#B5883B]/35 transition hover:bg-[#1E4428] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#E5C57B]" />
              Export CSV
            </button>
          </div>
        </div>

        <main className="space-y-6 p-4 sm:p-6">
          {initialLoading ? (
            <div className="space-y-6">
              <div className="skeleton h-36 rounded-3xl" />
              <div className="skeleton h-72 rounded-2xl" />
            </div>
          ) : (
            <>
              {/* SECTION 1: STRIPE/MERCURY-STYLE UNIFIED EXECUTIVE KPI RIBBON */}
              <section id="overview" className="scroll-mt-24">
                <div className="surface-card overflow-hidden rounded-3xl lg:grid lg:grid-cols-[316px_1fr]">
                  {/* Left Gross Sales Hero Cell */}
                  <div className="pine-luxury-surface flex flex-col justify-between p-6 text-white">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#DFBE78]">
                        Gross Revenue
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#D4A853]/18 text-[#E5C57B] ring-1 ring-[#D4A853]/35">
                        <IndianRupee className="h-4 w-4" />
                      </span>
                    </div>
                    <div className="mt-5">
                      <p className="tabular-nums text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[#FAF7F2] sm:text-[40px]">
                        ₹{analytics.totalRevenue.toLocaleString('en-IN')}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold">
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#FAF7F2]">
                          {analytics.totalOrders} orders
                        </span>
                        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#E5DEC9]">
                          Avg ₹{analytics.avgOrderValue}
                        </span>
                        <span className="rounded-full bg-[#D4A853]/20 px-2.5 py-0.5 text-[#F6DFAC] ring-1 ring-[#D4A853]/30">
                          {analytics.loyaltyBills} loyalty
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Hairline-Divided 3-Column Metrics */}
                  <div className="grid grid-cols-1 divide-y divide-[#EFE8DC] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="flex flex-col justify-between p-6">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#635E55]">Customers In</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF2E4] text-[#1E4428]">
                          <LogIn className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-4">
                        <p className="tabular-nums text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[#181A17]">
                          {analytics.customersIn}
                        </p>
                        <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#928B7E]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
                          Across {analytics.occupiedTables} active tables
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between p-6">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#635E55]">Customers Out</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                          <LogOut className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-4">
                        <p className="tabular-nums text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[#181A17]">
                          {analytics.customersOut}
                        </p>
                        <p className="mt-2 text-[11px] font-medium text-[#928B7E]">
                          Completed dining sessions
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col justify-between p-6">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#635E55]">Total Footfall</span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F9F2E3] text-[#B5883B]">
                          <Users className="h-4 w-4" />
                        </span>
                      </div>
                      <div className="mt-4">
                        <p className="tabular-nums text-[34px] font-extrabold leading-none tracking-[-0.03em] text-[#181A17]">
                          {analytics.totalFootfall}
                        </p>
                        <p className="mt-2 text-[11px] font-medium text-[#928B7E]">
                          Avg. stay {analytics.avgDurationMins} mins
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live 12-Table Occupancy Pulse */}
                {timeframe === 'today' && (
                  <div className="surface-card mt-4 rounded-2xl p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B]">
                        Live Table Occupancy
                      </p>
                      <span className="text-[11px] font-semibold text-[#635E55]">
                        {analytics.occupiedTables} / {tables.length} seated
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                      {tables.map((t) => {
                        const ses = sessions.find(
                          (s) => s.tableNumber === t.number && s.status === 'in'
                        );
                        return (
                          <div
                            key={t.number}
                            className={`relative rounded-xl border px-2 py-2.5 text-center transition ${
                              ses
                                ? 'border-[#CFE0C5] bg-[#EAF2E4]'
                                : 'border-[#EDE6D8] bg-[#FAF7F2]'
                            }`}
                          >
                            {ses && (
                              <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#B5883B]" />
                            )}
                            <p className="text-xs font-bold text-[#1A1A18]">T-{t.number}</p>
                            <p
                              className={`mt-0.5 text-[10px] font-semibold ${
                                ses ? 'text-[#1E4428]' : 'text-[#928B7E]'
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
              <section id="revenue-trend" className="scroll-mt-24 grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2">
                  <HourlySalesChart data={analytics.hourly} />
                </div>

                {/* Brand Split & Loyalty KPIs */}
                <div className="surface-card flex flex-col justify-between gap-4 rounded-2xl p-5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B]">
                      Brand Mix
                    </p>
                    <h3 className="font-display mt-0.5 text-xl font-bold tracking-tight text-[#1A1A18]">
                      Revenue by Brand
                    </h3>
                    <p className="text-xs text-[#635E55]">iD Main Menu vs Chaat by iD</p>

                    <div className="mt-5 flex h-3 w-full overflow-hidden rounded-full bg-[#F2ECE1]">
                      <div
                        style={{ width: `${idMainPct}%` }}
                        className="bg-[#1E4428] transition-all"
                      />
                      <div
                        style={{ width: `${chaatPct}%` }}
                        className="bg-[#B5883B] transition-all"
                      />
                    </div>

                    <div className="mt-4 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#1A1A18]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#1E4428]" />
                          iD Main ({idMainPct}%)
                        </span>
                        <span className="tabular-nums font-bold text-[#12261A]">
                          ₹{analytics.idMainRev.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#1A1A18]">
                          <span className="h-2.5 w-2.5 rounded-full bg-[#B5883B]" />
                          Chaat by iD ({chaatPct}%)
                        </span>
                        <span className="tabular-nums font-bold text-[#12261A]">
                          ₹{analytics.chaatRev.toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-[#EFE8DC] pt-4">
                    <div className="rounded-xl bg-[#FAF7F2] p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#635E55]">
                        <Receipt className="h-3.5 w-3.5 text-[#1E4428]" />
                        Avg. Order
                      </div>
                      <p className="tabular-nums mt-1 text-2xl font-extrabold tracking-[-0.02em] text-[#12261A]">
                        ₹{analytics.avgOrderValue}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E7D4AD] bg-[#F9F2E3] p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#8B6422]">
                        <Award className="h-3.5 w-3.5 text-[#B5883B]" />
                        Loyalty Bills
                      </div>
                      <p className="tabular-nums mt-1 text-2xl font-extrabold tracking-[-0.02em] text-[#8B6422]">
                        {analytics.loyaltyBills}
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* SECTION 3: CATEGORY SALES & TOP SELLING DISHES */}
              <section id="menu-performance" className="scroll-mt-24 grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Category Breakdown */}
                <div className="surface-card rounded-2xl p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B]">
                        Categories
                      </p>
                      <h3 className="font-display mt-0.5 text-xl font-semibold tracking-[-0.015em] text-[#181A17]">
                        Sales by Category
                      </h3>
                      <p className="text-xs text-[#635E55]">Item volume &amp; revenue share</p>
                    </div>
                    <TrendingUp className="h-4 w-4 text-[#B5883B]" />
                  </div>

                  <div className="space-y-3.5">
                    {analytics.categories.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E2D8C8] bg-[#FAF7F2]/60 px-6 py-10 text-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2ECE1] text-[#928B7E]">
                          <BarChart3 className="h-4.5 w-4.5" />
                        </span>
                        <p className="mt-2.5 text-xs font-bold text-[#181A17]">No category sales yet</p>
                        <p className="mt-0.5 text-[11px] text-[#928B7E]">
                          Revenue share updates live as table orders arrive
                        </p>
                      </div>
                    ) : (
                      analytics.categories.map((cat) => {
                        const maxRev = Math.max(1, analytics.categories[0]?.revenue ?? 1);
                        const pct = Math.max(6, Math.round((cat.revenue / maxRev) * 100));
                        return (
                          <div key={cat.category}>
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#1A1A18]">
                                {cat.category}{' '}
                                <span className="font-normal text-[#928B7E]">
                                  ({cat.itemsSold} sold)
                                </span>
                              </span>
                              <span className="tabular-nums font-bold text-[#12261A]">
                                ₹{cat.revenue.toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F2ECE1]">
                              <div
                                style={{ width: `${pct}%` }}
                                className={`h-full rounded-full transition-all duration-500 ${
                                  cat.source === 'chaat' ? 'bg-[#B5883B]' : 'bg-[#1E4428]'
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
                <div className="surface-card rounded-2xl p-5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B]">
                    Leaderboard
                  </p>
                  <h3 className="font-display mt-0.5 text-xl font-semibold tracking-[-0.015em] text-[#181A17]">
                    Top Selling Dishes
                  </h3>
                  <p className="mb-4 text-xs text-[#635E55]">Best performers across iD &amp; Chaat</p>

                  <div className="divide-y divide-[#EFE8DC]">
                    {analytics.topDishes.length === 0 ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E2D8C8] bg-[#FAF7F2]/60 px-6 py-10 text-center">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2ECE1] text-[#928B7E]">
                          <UtensilsCrossed className="h-4.5 w-4.5" />
                        </span>
                        <p className="mt-2.5 text-xs font-bold text-[#181A17]">No dishes ordered yet</p>
                        <p className="mt-0.5 text-[11px] text-[#928B7E]">
                          Best sellers across iD Main &amp; Chaat will rank here
                        </p>
                      </div>
                    ) : (
                      analytics.topDishes.map((dish, idx) => (
                        <div
                          key={dish.itemId}
                          className="flex items-center justify-between gap-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                                idx < 3
                                  ? 'bg-[#F9F2E3] text-[#8B6422] ring-1 ring-[#E7D4AD]'
                                  : 'bg-[#F2ECE1] text-[#635E55]'
                              }`}
                            >
                              {idx + 1}
                            </span>
                            <img
                              src={dish.image}
                              alt={dish.name}
                              className="h-10 w-12 shrink-0 rounded-xl bg-[#F2ECE1] object-cover ring-1 ring-black/[0.04]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#1A1A18]">
                                {dish.name}
                              </p>
                              <p className="text-[11px] text-[#928B7E]">
                                {dish.category} · {dish.units} orders
                              </p>
                            </div>
                          </div>
                          <span className="tabular-nums shrink-0 text-xs font-bold text-[#12261A]">
                            ₹{dish.revenue.toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </section>

              {/* SECTION 4: CUSTOMERS IN / OUT LOG TABLE */}
              <section
                id="dining-log"
                className="surface-card scroll-mt-24 rounded-2xl p-5"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B]">
                      Session Ledger
                    </p>
                    <h3 className="font-display mt-0.5 text-xl font-bold tracking-tight text-[#1A1A18]">
                      Customer Dining Log
                    </h3>
                    <p className="text-xs text-[#635E55]">
                      Live guest check-ins, active seated tables, and checked-out bills
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead>
                      <tr className="bg-[#F5F0E6] text-[10px] font-bold uppercase tracking-wider text-[#635E55]">
                        <th className="rounded-l-lg py-2.5 pl-3 pr-3">Table</th>
                        <th className="py-2.5 px-3">Guest</th>
                        <th className="py-2.5 px-3">Guests In</th>
                        <th className="py-2.5 px-3">Check-In</th>
                        <th className="py-2.5 px-3">Check-Out</th>
                        <th className="py-2.5 px-3">Duration</th>
                        <th className="py-2.5 px-3">Orders</th>
                        <th className="rounded-r-lg py-2.5 pl-3 pr-3 text-right">Bill Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE8DC]">
                      {analytics.activityRows.map((row) => (
                        <tr key={row.id} className="transition hover:bg-[#FAF7F2]">
                          <td className="py-3 pl-3 pr-3 font-bold text-[#1A1A18]">
                            Table {row.tableNumber}
                          </td>
                          <td className="py-3 px-3 font-medium text-[#1A1A18]">
                            {row.customerName}
                          </td>
                          <td className="py-3 px-3 tabular-nums text-[#635E55]">
                            {row.guestCount}
                          </td>
                          <td className="py-3 px-3 tabular-nums text-[#635E55]">
                            {row.checkInLabel}
                          </td>
                          <td className="py-3 px-3">
                            {row.isIn ? (
                              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2E4] px-2.5 py-0.5 text-[10px] font-bold text-[#1E4428]">
                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
                                Dining Now
                              </span>
                            ) : (
                              <span className="tabular-nums text-[#635E55]">
                                {row.checkOutLabel}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 tabular-nums text-[#635E55]">
                            {row.durationMins}m
                          </td>
                          <td className="py-3 px-3 tabular-nums text-[#635E55]">
                            {row.orderCount}
                          </td>
                          <td className="py-3 pl-3 pr-3 text-right tabular-nums font-bold text-[#12261A]">
                            ₹{row.totalSpent.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                      {analytics.activityRows.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-10 text-center">
                            <div className="mx-auto flex max-w-xs flex-col items-center">
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2ECE1] text-[#928B7E]">
                                <ScrollText className="h-4.5 w-4.5" />
                              </span>
                              <p className="mt-2.5 text-xs font-bold text-[#181A17]">
                                No dining sessions recorded yet
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#928B7E]">
                                Check-ins, active seated tables, and final bills appear here live
                              </p>
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
