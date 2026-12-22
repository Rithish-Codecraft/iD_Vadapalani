import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Award,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Clock,
  Filter,
  LayoutGrid,
  LogOut,
  PlusCircle,
  QrCode,
  RotateCcw,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { DEFAULT_FLOOR_TABLES } from '../data/tablesData';
import { STAFF_AUTH_PAUSED, StaffAuthGate } from '../components/auth/StaffAuthGate';
import {
  fetchMenuCatalog,
  subscribeToCatalogUpdates,
  updateMenuItemPrice,
  updateMenuItemStock,
} from '../services/catalogService';
import {
  fetchFloorLayout,
  hasPendingLayoutSave,
  resetFloorLayout,
  saveFloorLayout,
  subscribeToLayoutUpdates,
} from '../services/layoutService';
import {
  checkInTable,
  checkOutTable,
  clearAllDemoData,
  createOrder,
  emptyOrderTrash,
  fetchOrders,
  fetchSessions,
  fetchTrashedOrders,
  moveOrderToTrash,
  permanentlyDeleteOrder,
  restoreOrderFromTrash,
  subscribeToStoreUpdates,
  updateOrderStatus,
} from '../services/orderService';
import { ManagerQrSheet } from '../components/manager/ManagerQrSheet';
import { MenuManagerView } from '../components/manager/MenuManagerView';
import { TableFloorView } from '../components/manager/TableFloorView';
import type {
  FloorTable,
  MenuCategoryRecord,
  MenuItem,
  Order,
  OrderStatus,
  StaffProfile,
  TableSession,
} from '../types';

type ManagerTab = 'orders' | 'tables' | 'menu' | 'qr';

type OrderSortKey = 'latest' | 'oldest' | 'big' | 'small' | 'items' | 'table';

const ORDER_SORT_STORAGE_KEY = 'id_vadapalani_kds_sort_v1';

const DEFAULT_COLUMN_SORT: Record<OrderStatus, OrderSortKey> = {
  received: 'latest',
  kitchen: 'latest',
  delivered: 'latest',
};

const ORDER_SORT_OPTIONS: { key: OrderSortKey; label: string; hint: string }[] = [
  { key: 'latest', label: 'Last Order', hint: 'Newest first' },
  { key: 'oldest', label: 'First Order', hint: 'Oldest first' },
  { key: 'big', label: 'Big Order', hint: 'Highest bill ₹' },
  { key: 'small', label: 'Small Order', hint: 'Lowest bill ₹' },
  { key: 'items', label: 'Most Items', hint: 'Largest qty' },
  { key: 'table', label: 'Table No.', hint: 'Table 01 → 12' },
];

const VALID_SORT_KEYS = new Set<OrderSortKey>(ORDER_SORT_OPTIONS.map((opt) => opt.key));

function readStoredColumnSort(): Record<OrderStatus, OrderSortKey> {
  try {
    const raw = window.localStorage.getItem(ORDER_SORT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COLUMN_SORT };
    const parsed = JSON.parse(raw) as Partial<Record<OrderStatus, OrderSortKey>>;
    return {
      received: parsed.received && VALID_SORT_KEYS.has(parsed.received) ? parsed.received : 'latest',
      kitchen: parsed.kitchen && VALID_SORT_KEYS.has(parsed.kitchen) ? parsed.kitchen : 'latest',
      delivered:
        parsed.delivered && VALID_SORT_KEYS.has(parsed.delivered) ? parsed.delivered : 'latest',
    };
  } catch {
    return { ...DEFAULT_COLUMN_SORT };
  }
}

function sortOrders(list: Order[], sortKey: OrderSortKey): Order[] {
  const getTime = (o: Order) => new Date(o.createdAt).getTime() || 0;
  const getQty = (o: Order) => o.items.reduce((sum, it) => sum + it.quantity, 0);

  return [...list].sort((a, b) => {
    switch (sortKey) {
      case 'oldest':
        return getTime(a) - getTime(b) || (a.tableOrderNumber || 0) - (b.tableOrderNumber || 0);
      case 'big':
        return b.totalAmount - a.totalAmount || getTime(b) - getTime(a);
      case 'small':
        return a.totalAmount - b.totalAmount || getTime(b) - getTime(a);
      case 'items':
        return (
          getQty(b) - getQty(a) ||
          b.totalAmount - a.totalAmount ||
          getTime(b) - getTime(a)
        );
      case 'table':
        return (
          Number(a.tableNumber) - Number(b.tableNumber) ||
          a.tableNumber.localeCompare(b.tableNumber) ||
          (a.tableOrderNumber || 0) - (b.tableOrderNumber || 0)
        );
      case 'latest':
      default:
        return getTime(b) - getTime(a) || (b.tableOrderNumber || 0) - (a.tableOrderNumber || 0);
    }
  });
}

function playOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.14, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.36);
    });
  } catch {
    // Ignore audio block
  }
}

function formatElapsed(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export function ManagerApp() {
  return (
    <StaffAuthGate
      allowedRoles={['manager', 'owner']}
      portalTitle="Manager Operations Portal"
      portalSubtitle="iD Vadapalani · Kitchen, Floor & Stock Control"
    >
      {({ staff, onSignOut }) => <ManagerPortalContent staff={staff} onSignOut={onSignOut} />}
    </StaffAuthGate>
  );
}

function ManagerPortalContent({
  staff,
  onSignOut,
}: {
  staff: StaffProfile;
  onSignOut: () => Promise<void>;
}) {
  const [tab, setTab] = useState<ManagerTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [trashedOrders, setTrashedOrders] = useState<Order[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [showTrash, setShowTrash] = useState(false);
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [floorTables, setFloorTables] = useState<FloorTable[]>(DEFAULT_FLOOR_TABLES);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tableFilter, setTableFilter] = useState<string>('ALL');
  const [soundOn, setSoundOn] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [columnSort, setColumnSort] = useState<Record<OrderStatus, OrderSortKey>>(
    readStoredColumnSort
  );
  const [openSortCol, setOpenSortCol] = useState<OrderStatus | null>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDER_SORT_STORAGE_KEY, JSON.stringify(columnSort));
    } catch {
      // Ignore storage failures
    }
  }, [columnSort]);

  useEffect(() => {
    if (!openSortCol) return;
    const handlePointerDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement | null)?.closest('[data-sort-menu]')) return;
      setOpenSortCol(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenSortCol(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openSortCol]);

  useEffect(() => {
    document.title = 'Manager Portal · iD Vadapalani';
  }, []);

  const loadAll = async () => {
    try {
      const [oData, tData, sData, layoutData] = await Promise.all([
        fetchOrders(),
        fetchTrashedOrders(),
        fetchSessions(),
        hasPendingLayoutSave() ? Promise.resolve(null) : fetchFloorLayout(),
      ]);
      if (seenIdsRef.current === null) {
        seenIdsRef.current = new Set(oData.map((o) => o.id));
      } else {
        const hasNewReceived = oData.some(
          (o) => o.status === 'received' && !seenIdsRef.current!.has(o.id)
        );
        oData.forEach((o) => seenIdsRef.current!.add(o.id));
        if (hasNewReceived && soundOn) {
          playOrderChime();
        }
      }
      setOrders(oData);
      setTrashedOrders(tData);
      setSessions(sData);
      if (layoutData && !hasPendingLayoutSave()) {
        setFloorTables(layoutData);
      }
    } finally {
      setInitialLoading(false);
    }
  };

  const loadCatalog = async () => {
    const catalog = await fetchMenuCatalog();
    setMenuCategories(catalog.categories);
    setMenuItems(catalog.items);
  };

  useEffect(() => {
    loadAll();
    loadCatalog();
    const unsub = subscribeToStoreUpdates(loadAll);
    const unsubCatalog = subscribeToCatalogUpdates(loadCatalog);
    const unsubLayout = subscribeToLayoutUpdates(async () => {
      if (hasPendingLayoutSave()) return;
      const latestLayout = await fetchFloorLayout();
      if (!hasPendingLayoutSave()) {
        setFloorTables(latestLayout);
      }
    });
    const timer = window.setInterval(loadAll, 2000);
    return () => {
      unsub();
      unsubCatalog();
      unsubLayout();
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn]);

  const handleAdvance = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    await updateOrderStatus(orderId, nextStatus);
    await loadAll();
    setUpdatingId(null);
  };

  const handleMoveToTrash = async (order: Order) => {
    setUpdatingId(order.id);
    try {
      await moveOrderToTrash(order.id, order.tableNumber);
      await loadAll();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleRestoreOrder = async (order: Order) => {
    setUpdatingId(order.id);
    try {
      await restoreOrderFromTrash(order.id, order.tableNumber);
      await loadAll();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDeleteForever = async (order: Order) => {
    if (
      !window.confirm(
        `Permanently delete ${order.displayOrderNo || order.id}? This cannot be undone.`
      )
    ) {
      return;
    }
    setUpdatingId(order.id);
    try {
      await permanentlyDeleteOrder(order.id, order.tableNumber);
      await loadAll();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleEmptyTrash = async () => {
    if (trashedOrders.length === 0) return;
    if (
      !window.confirm(
        `Permanently delete all ${trashedOrders.length} trashed order(s)? This cannot be undone.`
      )
    ) {
      return;
    }
    await emptyOrderTrash();
    await loadAll();
  };

  const handleAddSampleOrder = async () => {
    const samples = [
      {
        tableNumber: '04',
        guestCount: 3,
        items: [
          {
            itemId: 'ID-012',
            name: 'Ghee Podi Dosa',
            category: 'Crisp Dosas',
            source: 'id-main' as const,
            image: '/images/dishes/id-012.webp',
            quantity: 1,
            unitPrice: 220,
            lineTotal: 220,
          },
          {
            itemId: 'ID-038',
            name: 'Traditional Filter Coffee',
            category: 'Beverages',
            source: 'id-main' as const,
            image: '/images/dishes/id-038.webp',
            quantity: 2,
            unitPrice: 75,
            lineTotal: 150,
          },
        ],
        totalAmount: 370,
        notes: 'Extra crispy dosa',
        loyalty: { name: 'Karthik', phone: '9840112233', eligible: true },
      },
      {
        tableNumber: '02',
        guestCount: 2,
        items: [
          {
            itemId: 'CHT-002',
            name: 'Paneer Bhurji Roll',
            category: 'Laccha Paratha Rolls',
            source: 'chaat' as const,
            image: '/images/dishes/cht-002.webp',
            quantity: 2,
            unitPrice: 150,
            lineTotal: 300,
          },
          {
            itemId: 'CHT-019',
            name: 'Chilli Guava Mojito',
            category: 'Chaat Beverages & Mojitos',
            source: 'chaat' as const,
            image: '/images/dishes/cht-019.webp',
            quantity: 1,
            unitPrice: 120,
            lineTotal: 120,
          },
        ],
        totalAmount: 420,
        loyalty: { name: 'Priya', phone: '9840998877', eligible: true },
      },
    ];
    const pick = samples[Math.floor(Math.random() * samples.length)];
    await createOrder(pick);
    await loadAll();
  };

  const handleClearDemo = async () => {
    if (!window.confirm('Reset all active orders and table sessions in the demo?')) return;
    await clearAllDemoData();
    seenIdsRef.current = new Set();
    await loadAll();
  };

  const scopedOrders = useMemo(() => {
    if (tableFilter === 'ALL') return orders;
    return orders.filter((o) => o.tableNumber === tableFilter);
  }, [orders, tableFilter]);

  const received = useMemo(
    () =>
      sortOrders(
        scopedOrders.filter((o) => o.status === 'received'),
        columnSort.received
      ),
    [scopedOrders, columnSort.received]
  );
  const kitchen = useMemo(
    () =>
      sortOrders(
        scopedOrders.filter((o) => o.status === 'kitchen'),
        columnSort.kitchen
      ),
    [scopedOrders, columnSort.kitchen]
  );
  const delivered = useMemo(
    () =>
      sortOrders(
        scopedOrders.filter((o) => o.status === 'delivered'),
        columnSort.delivered
      ),
    [scopedOrders, columnSort.delivered]
  );
  const activeTablesCount = sessions.filter((s) => s.status === 'in').length;

  const columns: {
    status: OrderStatus;
    title: string;
    subtitle: string;
    items: Order[];
    accent: string;
    badge: string;
    icon: typeof ClipboardCheck;
  }[] = [
    {
      status: 'received',
      title: 'Order Received',
      subtitle: 'Awaiting accept',
      items: received,
      accent: 'border-t-[3px] border-t-[#D97706]',
      badge: 'bg-[#FEF3C7] text-[#92400E]',
      icon: ClipboardCheck,
    },
    {
      status: 'kitchen',
      title: 'In Kitchen',
      subtitle: 'Cooking at station',
      items: kitchen,
      accent: 'border-t-[3px] border-t-[#2E5D2C]',
      badge: 'bg-[#EDF6E5] text-[#141915]',
      icon: ChefHat,
    },
    {
      status: 'delivered',
      title: 'Order Delivered',
      subtitle: 'Served at table',
      items: delivered,
      accent: 'border-t-[3px] border-t-[#2563EB]',
      badge: 'bg-[#EFF6FF] text-[#1D4ED8]',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9F7] print:min-h-0 print:bg-white">
      {/* Clean Neutral POS Command Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-black/[0.06] bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#1B3B1A] to-[#2E5D2C] px-1.5 shadow-xs">
              <img
                src="/images/id-logo-white.png?v=2"
                alt="iD"
                className="h-6 w-auto object-contain"
              />
            </span>
            <div>
              <h1 className="font-display text-lg font-bold leading-tight tracking-tight text-[#141915]">
                Manager Console
              </h1>
              <p className="text-[11px] font-medium text-[#5A655D]">
                iD Vadapalani · Nexus Vijaya Mall Operations
              </p>
            </div>
          </div>

          {/* Calm Neutral Segmented Tabs */}
          <div className="flex items-center gap-0.5 rounded-xl bg-[#F3F4F2] p-1">
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                tab === 'orders'
                  ? 'bg-white text-[#141915] shadow-[0_1px_3px_rgba(20,25,21,0.08)]'
                  : 'text-[#5A655D] hover:text-[#141915]'
              }`}
            >
              <ChefHat className="h-3.5 w-3.5" />
              Orders ({orders.filter((o) => o.status !== 'delivered').length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tables')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                tab === 'tables'
                  ? 'bg-white text-[#141915] shadow-[0_1px_3px_rgba(20,25,21,0.08)]'
                  : 'text-[#5A655D] hover:text-[#141915]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Floor Map ({activeTablesCount}/{floorTables.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('menu')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                tab === 'menu'
                  ? 'bg-white text-[#141915] shadow-[0_1px_3px_rgba(20,25,21,0.08)]'
                  : 'text-[#5A655D] hover:text-[#141915]'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Menu
              {menuItems.some((m) => m.isAvailable === false) && (
                <span className="rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {menuItems.filter((m) => m.isAvailable === false).length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('qr')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                tab === 'qr'
                  ? 'bg-white text-[#141915] shadow-[0_1px_3px_rgba(20,25,21,0.08)]'
                  : 'text-[#5A655D] hover:text-[#141915]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Table QRs
            </button>
          </div>

          {!STAFF_AUTH_PAUSED && (
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full bg-[#F3F4F2] px-2.5 py-1 text-[11px] font-semibold text-[#5A655D] sm:inline-flex">
                {staff.email} · {staff.role.toUpperCase()}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-semibold text-[#141915] hover:bg-[#F3F4F2] transition cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5 print:m-0 print:max-w-none print:p-0">
        {tab === 'orders' && (
          <>
            {/* Operations Toolbar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.06] bg-white p-3.5 shadow-[0_1px_3px_rgba(20,25,21,0.03)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF6E5] px-2.5 py-1 text-[11px] font-semibold text-[#141915]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#65C466]" />
                  {isSupabaseConfigured ? 'Cloud DB Live' : 'Live KOT Sync'}
                </span>

                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#8A948D]" />
                  <select
                    aria-label="Filter by table number"
                    value={tableFilter}
                    onChange={(e) => setTableFilter(e.target.value)}
                    className="rounded-xl border border-black/[0.06] bg-[#F8F9F7] px-2.5 py-1.5 text-xs font-semibold text-[#141915] focus:border-[#2E5D2C]/40 focus:bg-white focus:outline-none cursor-pointer"
                  >
                    <option value="ALL">All Tables ({orders.length})</option>
                    {floorTables.map((t) => (
                      <option key={t.number} value={t.number}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoundOn((s) => !s)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    soundOn
                      ? 'border-[#2E5D2C]/20 bg-[#EDF6E5] text-[#5A655D]'
                      : 'border-black/[0.06] bg-[#F3F4F2] text-[#5A655D]'
                  }`}
                >
                  {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                  {soundOn ? 'Chime On' : 'Muted'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowTrash((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    showTrash
                      ? 'border-[#1B3B1A] bg-[#1B3B1A] text-white'
                      : 'border-black/[0.08] bg-white text-[#141915] hover:border-red-300 hover:text-red-700'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Trash
                  {trashedOrders.length > 0 && (
                    <span
                      className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                        showTrash ? 'bg-white/20 text-white' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {trashedOrders.length}
                    </span>
                  )}
                </button>

                {import.meta.env.DEV && (
                  <>
                    <button
                      type="button"
                      onClick={handleAddSampleOrder}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] bg-[#F8F9F7] px-3 py-1.5 text-xs font-bold text-[#5A655D] hover:bg-[#F3F4F2] transition cursor-pointer"
                    >
                      <PlusCircle className="h-3.5 w-3.5" />
                      Add Sample Order
                    </button>

                    {(orders.length > 0 || sessions.length > 0) && (
                      <button
                        type="button"
                        onClick={handleClearDemo}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-bold text-[#5A655D] hover:border-red-300 hover:text-red-700 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Reset Queue
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {initialLoading ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="skeleton h-64 rounded-2xl" />
                ))}
              </div>
            ) : showTrash ? (
              <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] pb-3">
                  <div className="flex items-center gap-2">
                    <Trash2 className="h-4 w-4 text-red-700" />
                    <div>
                      <h2 className="text-sm font-bold text-[#141915]">
                        Order Trash ({trashedOrders.length})
                      </h2>
                      <p className="text-[11px] text-[#5A655D]">
                        Restore orders back to Kitchen Orders or delete them permanently
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowTrash(false)}
                      className="rounded-xl border border-black/[0.08] bg-[#F8F9F7] px-3 py-1.5 text-xs font-bold text-[#141915] hover:bg-[#E6E8E4] transition cursor-pointer"
                    >
                      Back to Orders
                    </button>
                    {trashedOrders.length > 0 && (
                      <button
                        type="button"
                        onClick={handleEmptyTrash}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 transition cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Empty Trash
                      </button>
                    )}
                  </div>
                </div>

                {trashedOrders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-black/[0.08] bg-[#F8F9F7] p-10 text-center text-xs text-[#8A948D]">
                    No trashed orders
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {trashedOrders.map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-col rounded-2xl border border-black/[0.06] bg-[#FAFBF9] p-4 shadow-xs"
                      >
                        <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded-xl bg-[#1B3B1A] px-2.5 py-1 text-xs font-extrabold text-white">
                              Table {order.tableNumber}
                            </span>
                            <span className="rounded-lg bg-white px-2 py-1 text-xs font-extrabold text-[#5A655D]">
                              Order #{String(order.tableOrderNumber || 1).padStart(2, '0')}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold capitalize text-red-700">
                            {order.status}
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#8A948D]">
                          <span>
                            Ticket: {order.displayOrderNo || `T${order.tableNumber}-01`} · {order.id}
                          </span>
                          {order.deletedAt && <span>Trashed {formatElapsed(order.deletedAt)}</span>}
                        </div>

                        <ul className="mt-2.5 flex-1 space-y-1.5 text-xs">
                          {order.items.map((it, idx) => (
                            <li key={idx} className="flex items-center justify-between gap-2">
                              <span className="truncate font-bold text-[#141915]">
                                {it.quantity}× {it.name}
                              </span>
                              <span className="tabular-nums shrink-0 font-bold text-[#5A655D]">
                                ₹{it.lineTotal}
                              </span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/[0.06] pt-3">
                          <span className="tabular-nums text-sm font-extrabold text-[#141915]">
                            ₹{order.totalAmount}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={updatingId === order.id}
                              onClick={() => handleRestoreOrder(order)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#2E5D2C] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1B3B1A] disabled:opacity-50 transition cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Restore
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === order.id}
                              onClick={() => handleDeleteForever(order)}
                              className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 transition cursor-pointer"
                            >
                              Delete Forever
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
            /* 3-Column Live KOT Board */
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {columns.map((col) => {
                const Icon = col.icon;
                return (
                  <div
                    key={col.status}
                    className={`flex flex-col rounded-2xl border border-black/[0.05] bg-[#F1F3F0] p-3.5 ${col.accent}`}
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Icon className="h-4 w-4 shrink-0 text-[#141915]" />
                        <div className="min-w-0">
                          <h2 className="truncate text-sm font-bold text-[#141915]">{col.title}</h2>
                          <p className="truncate text-[11px] text-[#5A655D]">{col.subtitle}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <div className="relative" data-sort-menu>
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={openSortCol === col.status}
                            aria-label={`Sort ${col.title} orders`}
                            onClick={() =>
                              setOpenSortCol((prev) => (prev === col.status ? null : col.status))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-black/[0.08] bg-white px-2 py-1 text-[11px] font-bold text-[#141915] shadow-2xs transition hover:border-[#2E5D2C]/40 hover:bg-[#F3F4F2] cursor-pointer"
                          >
                            <ArrowUpDown className="h-3 w-3 shrink-0 text-[#5A655D]" />
                            <span>
                              {ORDER_SORT_OPTIONS.find((opt) => opt.key === columnSort[col.status])
                                ?.label ?? 'Last Order'}
                            </span>
                          </button>

                          {openSortCol === col.status && (
                            <div
                              role="menu"
                              aria-label={`${col.title} sort options`}
                              className="absolute right-0 top-full z-20 mt-1.5 w-48 rounded-xl border border-black/[0.06] bg-white p-1.5 shadow-lg"
                            >
                              {ORDER_SORT_OPTIONS.map((opt) => {
                                const isActive = columnSort[col.status] === opt.key;
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setColumnSort((prev) => ({
                                        ...prev,
                                        [col.status]: opt.key,
                                      }));
                                      setOpenSortCol(null);
                                    }}
                                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition cursor-pointer ${
                                      isActive
                                        ? 'bg-[#F8F9F7] text-[#141915]'
                                        : 'text-[#141915] hover:bg-[#F3F4F2]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold leading-tight">{opt.label}</p>
                                      <p className="text-[10px] font-medium text-[#8A948D]">
                                        {opt.hint}
                                      </p>
                                    </div>
                                    {isActive && (
                                      <Check className="h-3.5 w-3.5 shrink-0 text-[#5A655D]" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        <span
                          className={`tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold ${col.badge}`}
                        >
                          {col.items.length}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {col.items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-black/[0.08] bg-white/80 p-6 text-center text-xs text-[#8A948D]">
                          No orders in {col.title}
                        </div>
                      ) : (
                        col.items.map((order) => (
                          <div
                            key={order.id}
                            className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-sm"
                          >
                            {/* Organized by Table No. & Table Order No. */}
                            <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="rounded-xl bg-[#1B3B1A] px-2.5 py-1 text-xs font-extrabold text-white">
                                  Table {order.tableNumber}
                                </span>
                                <span className="rounded-lg bg-[#F3F4F2] px-2 py-1 text-xs font-bold text-[#141915]">
                                  Order #{String(order.tableOrderNumber || 1).padStart(2, '0')}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#5A655D]">
                                  <Clock className="h-3 w-3" />
                                  {formatElapsed(order.createdAt)}
                                </span>
                                <button
                                  type="button"
                                  title="Move to Trash"
                                  aria-label="Move order to trash"
                                  disabled={updatingId === order.id}
                                  onClick={() => handleMoveToTrash(order)}
                                  className="rounded-lg p-1 text-[#8A948D] transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#8A948D]">
                              <span>
                                Ticket: {order.displayOrderNo || `T${order.tableNumber}-01`} ·{' '}
                                {order.id}
                              </span>
                              {order.guestCount && <span>{order.guestCount} Guests</span>}
                            </div>

                            <ul className="mt-2.5 space-y-2">
                              {order.items.map((it, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    {it.image && (
                                      <img
                                        src={it.image}
                                        alt={it.name}
                                        className="h-8 w-8 shrink-0 rounded-lg object-cover border border-black/[0.06]"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate font-bold text-[#141915]">
                                        {it.quantity}× {it.name}
                                      </p>
                                      {it.addons && it.addons.length > 0 && (
                                        <p className="text-[11px] text-[#92400E]">
                                          + {it.addons.join(', ')}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <span className="tabular-nums shrink-0 font-bold text-[#5A655D]">
                                    ₹{it.lineTotal}
                                  </span>
                                </li>
                              ))}
                            </ul>

                            {order.notes && (
                              <div className="mt-2.5 rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-[11px] font-semibold text-[#92400E]">
                                Note: {order.notes}
                              </div>
                            )}

                            {order.loyalty && (order.loyalty.name || order.loyalty.phone) && (
                              <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#EDF6E5] px-2.5 py-1.5 text-[11px] font-semibold text-[#5A655D]">
                                <Award className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {order.loyalty.name || 'Guest'}{' '}
                                  {order.loyalty.phone ? `(${order.loyalty.phone})` : ''}
                                </span>
                              </div>
                            )}

                            <div className="mt-3 flex items-center justify-between border-t border-black/[0.06] pt-3">
                              <span className="tabular-nums text-sm font-extrabold text-[#141915]">
                                ₹{order.totalAmount}
                              </span>

                              {order.status === 'received' && (
                                <button
                                  type="button"
                                  disabled={updatingId === order.id}
                                  onClick={() => handleAdvance(order.id, 'kitchen')}
                                  className="rounded-xl bg-[#D97706] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#B45309] disabled:opacity-50 cursor-pointer"
                                >
                                  Accept → Send to Kitchen
                                </button>
                              )}

                              {order.status === 'kitchen' && (
                                <button
                                  type="button"
                                  disabled={updatingId === order.id}
                                  onClick={() => handleAdvance(order.id, 'delivered')}
                                  className="rounded-xl bg-[#2E5D2C] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#1B3B1A] disabled:opacity-50 cursor-pointer"
                                >
                                  Mark Order Delivered ✓
                                </button>
                              )}

                              {order.status === 'delivered' && (
                                <span className="rounded-xl bg-[#DBEAFE] px-3 py-1.5 text-xs font-bold text-[#1E3A8A]">
                                  Delivered ✓
                                </span>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </>
        )}

        {tab === 'tables' && (
          <TableFloorView
            tables={floorTables}
            sessions={sessions}
            orders={orders}
            onSaveTables={async (next) => {
              const saved = await saveFloorLayout(next);
              setFloorTables(saved);
            }}
            onResetTables={async () => {
              const reset = await resetFloorLayout();
              setFloorTables(reset);
            }}
            onCheckIn={async (tbl, guests, name) => {
              await checkInTable(tbl, guests, name);
              await loadAll();
            }}
            onCheckOut={async (tbl) => {
              await checkOutTable(tbl);
              await loadAll();
            }}
            onAdvanceOrder={handleAdvance}
          />
        )}

        {tab === 'menu' && (
          <MenuManagerView
            categories={menuCategories}
            items={menuItems}
            onToggleStock={async (itemId, nextAvailable) => {
              await updateMenuItemStock(itemId, nextAvailable);
              await loadCatalog();
            }}
            onUpdatePrice={async (itemId, nextPrice) => {
              await updateMenuItemPrice(itemId, nextPrice);
              await loadCatalog();
            }}
          />
        )}

        {tab === 'qr' && <ManagerQrSheet tables={floorTables} />}
      </main>
    </div>
  );
}
