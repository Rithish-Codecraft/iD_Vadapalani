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
  const [nowClock, setNowClock] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowClock(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30000);
    return () => window.clearInterval(tick);
  }, []);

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
      accent: 'border-t-[3px] border-t-[#C6831E]',
      badge: 'bg-[#F9F2E3] text-[#8B6422] ring-1 ring-[#E7D4AD]',
      icon: ClipboardCheck,
    },
    {
      status: 'kitchen',
      title: 'In Kitchen',
      subtitle: 'Cooking at station',
      items: kitchen,
      accent: 'border-t-[3px] border-t-[#1E4428]',
      badge: 'bg-[#EAF2E4] text-[#12261A] ring-1 ring-[#CFE0C5]',
      icon: ChefHat,
    },
    {
      status: 'delivered',
      title: 'Order Delivered',
      subtitle: 'Served at table',
      items: delivered,
      accent: 'border-t-[3px] border-t-[#1D4ED8]',
      badge: 'bg-[#EFF6FF] text-[#1E3A8A] ring-1 ring-[#BFDBFE]',
      icon: CheckCircle2,
    },
  ];

  const activeOrderCount = orders.filter((o) => o.status !== 'delivered').length;
  const soldOutCount = menuItems.filter((m) => m.isAvailable === false).length;

  const navItems: {
    id: ManagerTab;
    label: string;
    mobileLabel: string;
    icon: typeof ChefHat;
    badge: string | number;
    alert?: boolean;
  }[] = [
    {
      id: 'orders',
      label: 'Kitchen Orders',
      mobileLabel: 'Orders',
      icon: ChefHat,
      badge: activeOrderCount,
    },
    {
      id: 'tables',
      label: 'Floor Map',
      mobileLabel: 'Floor Map',
      icon: LayoutGrid,
      badge: `${activeTablesCount}/${floorTables.length}`,
    },
    {
      id: 'menu',
      label: 'Menu & Stock',
      mobileLabel: 'Menu',
      icon: UtensilsCrossed,
      badge: soldOutCount > 0 ? `${soldOutCount} out` : menuItems.length,
      alert: soldOutCount > 0,
    },
    {
      id: 'qr',
      label: 'Table QRs',
      mobileLabel: 'Table QRs',
      icon: QrCode,
      badge: floorTables.length,
    },
  ];

  const sectionMeta: Record<ManagerTab, { title: string; subtitle: string }> = {
    orders: {
      title: 'Kitchen Orders',
      subtitle: 'Live KOT queue · Accept, fire, and deliver across all stations',
    },
    tables: {
      title: 'Floor Map',
      subtitle: '2D architectural seating layout with live table status & drag editing',
    },
    menu: {
      title: 'Menu & Stock',
      subtitle: 'Live pricing & availability synced straight to customer QR menus',
    },
    qr: {
      title: 'Table QRs',
      subtitle: 'Printable A6 table tent cards — 1 individual card per page',
    },
  };

  const renderOrderControls = () => (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 rounded-xl border border-[#E7DFD1] bg-white px-2.5 py-1.5">
        <Filter className="h-3.5 w-3.5 text-[#928B7E]" />
        <select
          aria-label="Filter by table number"
          value={tableFilter}
          onChange={(e) => setTableFilter(e.target.value)}
          className="bg-transparent text-xs font-semibold text-[#1A1A18] focus:outline-none cursor-pointer"
        >
          <option value="ALL">All Tables ({orders.length})</option>
          {floorTables.map((t) => (
            <option key={t.number} value={t.number}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={() => setSoundOn((s) => !s)}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
          soundOn
            ? 'border-[#CFE0C5] bg-[#EAF2E4] text-[#1E4428]'
            : 'border-[#E7DFD1] bg-white text-[#635E55]'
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
            ? 'border-[#12261A] bg-[#12261A] text-[#FAF7F2]'
            : 'border-[#E7DFD1] bg-white text-[#1A1A18] hover:border-red-300 hover:text-red-700'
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DFD1] bg-white px-3 py-1.5 text-xs font-bold text-[#635E55] hover:bg-[#F2ECE1] transition cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Add Sample
          </button>

          {(orders.length > 0 || sessions.length > 0) && (
            <button
              type="button"
              onClick={handleClearDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7DFD1] bg-white px-3 py-1.5 text-xs font-bold text-[#635E55] hover:border-red-300 hover:text-red-700 transition cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Queue
            </button>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF7F2] lg:flex print:block print:min-h-0 print:bg-white">
      {/* Desktop Velvety Luxury Pine POS Left Sidebar */}
      <aside className="no-print pine-luxury-surface hidden border-r border-[#1F3A29] text-[#FAF7F2] lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[256px] lg:shrink-0 lg:flex-col">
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
              Manager POS
            </p>
          </div>
        </div>

        <nav aria-label="Manager sections" className="flex-1 space-y-5 px-3 py-4">
          {(
            [
              { label: 'Operations', ids: ['orders', 'tables'] as ManagerTab[] },
              { label: 'Catalog & Print', ids: ['menu', 'qr'] as ManagerTab[] },
            ] as const
          ).map((group) => (
            <div key={group.label}>
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8FA495]">
                {group.label}
              </p>
              <div className="space-y-1">
                {group.ids.map((id) => {
                  const item = navItems.find((n) => n.id === id)!;
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`relative flex w-full items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-white/[0.11] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14)] ring-1 ring-[#D4A853]/35'
                          : 'text-[#D3DDD4]/80 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#D4A853]" />
                      )}
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-[#E5C57B]' : 'text-[#8FA495]'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span
                        className={`tabular-nums shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.alert
                            ? 'bg-[#DC2626] text-white'
                            : active
                            ? 'bg-[#D4A853]/20 text-[#F6DFAC]'
                            : 'bg-white/[0.08] text-[#B7C7B9]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="space-y-2.5 border-t border-white/10 p-3.5">
          <div className="rounded-xl border border-white/[0.09] bg-white/[0.05] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#65C466]" />
                <span className="text-[11px] font-bold text-[#FAF7F2]">
                  {isSupabaseConfigured ? 'Cloud DB Live' : 'Live KOT Sync'}
                </span>
              </div>
              <span className="tabular-nums text-[10px] font-semibold text-[#D4A853]">
                {nowClock}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2 text-[10px]">
              <div>
                <span className="text-[#8FA495]">Active</span>
                <p className="tabular-nums font-bold text-white">{activeOrderCount} orders</p>
              </div>
              <div>
                <span className="text-[#8FA495]">Seated</span>
                <p className="tabular-nums font-bold text-white">
                  {activeTablesCount} / {floorTables.length} tables
                </p>
              </div>
            </div>
          </div>

          <a
            href="/owner"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-[11px] font-semibold text-[#D3DDD4]/80 transition hover:bg-white/[0.06] hover:text-[#E5C57B]"
          >
            <span>Owner Suite</span>
            <span>→</span>
          </a>

          {!STAFF_AUTH_PAUSED && (
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <p className="truncate px-1 text-[10px] font-semibold text-[#B7C7B9]">
                {staff.email} · {staff.role.toUpperCase()}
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

      {/* Right Workspace Column */}
      <div className="min-w-0 flex-1 print:m-0 print:p-0">
        {/* Compact Dark-Pine Mobile/Tablet Top Bar */}
        <header className="no-print sticky top-0 z-30 bg-[#12261A] text-white shadow-md lg:hidden">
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
                  Manager POS
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold tabular-nums text-[#FAF7F2]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
                {nowClock}
              </span>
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

          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-white/10 px-4 py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[#D4A853] text-[#12261A]'
                      : 'bg-white/[0.08] text-[#E6DFD1] hover:bg-white/[0.14]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.mobileLabel}</span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      item.alert && !active
                        ? 'bg-[#DC2626] text-white'
                        : active
                        ? 'bg-[#12261A]/15 text-[#12261A]'
                        : 'bg-white/12 text-white'
                    }`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Desktop Slim POS Top Utility Bar */}
        <div className="no-print sticky top-0 z-20 hidden items-center justify-between gap-4 border-b border-[#12261A]/[0.07] bg-[#FAF7F2]/94 px-6 py-3.5 backdrop-blur-xl lg:flex">
          <div className="min-w-0">
            <h1 className="font-display truncate text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#181A17]">
              {sectionMeta[tab].title}
            </h1>
            <p className="truncate text-xs text-[#635E55]">{sectionMeta[tab].subtitle}</p>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            {tab === 'orders' && renderOrderControls()}
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#12261A]/10 bg-white px-3 py-1.5 text-xs font-bold tabular-nums text-[#181A17] shadow-[0_1px_2px_rgba(18,38,26,0.04)]">
              <Clock className="h-3.5 w-3.5 text-[#B5883B]" />
              {nowClock}
            </div>
          </div>
        </div>

        <main className="p-4 sm:p-6 print:m-0 print:max-w-none print:p-0">
          {tab === 'orders' && (
            <>
              {/* Live Shift Telemetry KPI Strip */}
              <div className="surface-card mb-5 grid grid-cols-2 divide-x divide-y divide-[#EFE8DC] overflow-hidden rounded-2xl sm:grid-cols-4 sm:divide-y-0">
                {[
                  {
                    label: 'Pending Accept',
                    value: received.length,
                    sub: 'Awaiting confirmation',
                    dot: 'bg-[#C6831E]',
                  },
                  {
                    label: 'In Kitchen',
                    value: kitchen.length,
                    sub: 'Currently cooking',
                    dot: 'bg-[#1E4428]',
                  },
                  {
                    label: 'Delivered',
                    value: delivered.length,
                    sub: 'Served to guests',
                    dot: 'bg-[#1D4ED8]',
                  },
                  {
                    label: 'Tables Seated',
                    value: `${activeTablesCount} / ${floorTables.length}`,
                    sub: 'Live floor occupancy',
                    dot: 'bg-[#B5883B]',
                  },
                ].map((stat) => (
                  <div key={stat.label} className="px-4 py-3.5 sm:px-5">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${stat.dot}`} />
                      <span className="text-[11px] font-semibold text-[#635E55]">{stat.label}</span>
                    </div>
                    <p className="tabular-nums mt-1.5 text-2xl font-extrabold tracking-[-0.025em] text-[#181A17]">
                      {stat.value}
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium text-[#928B7E]">{stat.sub}</p>
                  </div>
                ))}
              </div>

              {/* Mobile/Tablet Orders Toolbar */}
              <div className="surface-card mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3 lg:hidden">
                {renderOrderControls()}
              </div>

              {initialLoading ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, idx) => (
                    <div key={idx} className="skeleton h-64 rounded-2xl" />
                  ))}
                </div>
              ) : showTrash ? (
                <div className="rounded-2xl border border-[#E7DFD1] bg-white p-5 shadow-[0_2px_12px_rgba(18,38,26,0.04)]">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE8DC] pb-3.5">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-50 text-red-700">
                        <Trash2 className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="font-display text-lg font-bold text-[#1A1A18]">
                          Order Trash ({trashedOrders.length})
                        </h2>
                        <p className="text-[11px] text-[#635E55]">
                          Restore orders back to Kitchen Orders or delete them permanently
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowTrash(false)}
                        className="rounded-xl border border-[#E7DFD1] bg-[#FAF7F2] px-3 py-1.5 text-xs font-bold text-[#1A1A18] hover:bg-[#EDE6D8] transition cursor-pointer"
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
                    <div className="rounded-xl border border-dashed border-[#D7CCB8] bg-[#FAF7F2] p-10 text-center text-xs text-[#928B7E]">
                      No trashed orders
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {trashedOrders.map((order) => (
                        <div
                          key={order.id}
                          className="flex flex-col rounded-2xl border border-[#E7DFD1] bg-[#FAF7F2] p-4 shadow-xs"
                        >
                          <div className="flex items-center justify-between border-b border-[#EAE1D2] pb-2.5">
                            <div className="flex items-center gap-2">
                              <span className="rounded-xl bg-[#12261A] px-2.5 py-1 text-xs font-extrabold text-[#FAF7F2]">
                                Table {order.tableNumber}
                              </span>
                              <span className="rounded-lg bg-white px-2 py-1 text-xs font-bold text-[#635E55]">
                                Order #{String(order.tableOrderNumber || 1).padStart(2, '0')}
                              </span>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold capitalize text-red-700">
                              {order.status}
                            </span>
                          </div>

                          <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#928B7E]">
                            <span>
                              Ticket: {order.displayOrderNo || `T${order.tableNumber}-01`} ·{' '}
                              {order.id}
                            </span>
                            {order.deletedAt && <span>Trashed {formatElapsed(order.deletedAt)}</span>}
                          </div>

                          <ul className="mt-2.5 flex-1 space-y-1.5 text-xs">
                            {order.items.map((it, idx) => (
                              <li key={idx} className="flex items-center justify-between gap-2">
                                <span className="truncate font-bold text-[#1A1A18]">
                                  {it.quantity}× {it.name}
                                </span>
                                <span className="tabular-nums shrink-0 font-bold text-[#635E55]">
                                  ₹{it.lineTotal}
                                </span>
                              </li>
                            ))}
                          </ul>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EAE1D2] pt-3">
                            <span className="tabular-nums text-sm font-extrabold text-[#12261A]">
                              ₹{order.totalAmount}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={updatingId === order.id}
                                onClick={() => handleRestoreOrder(order)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#1E4428] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#12261A] disabled:opacity-50 transition cursor-pointer"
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
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                  {columns.map((col) => {
                    const Icon = col.icon;
                    return (
                      <div
                        key={col.status}
                        className={`flex flex-col rounded-2xl border border-[#E5DDD0] bg-[#F1ECE2] p-3.5 ${col.accent}`}
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <Icon className="h-4 w-4 shrink-0 text-[#12261A]" />
                            <div className="min-w-0">
                              <h2 className="truncate text-[14px] font-bold leading-tight tracking-[-0.01em] text-[#181A17]">
                                {col.title}
                              </h2>
                              <p className="truncate text-[11px] text-[#635E55]">{col.subtitle}</p>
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
                                  setOpenSortCol((prev) =>
                                    prev === col.status ? null : col.status
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E2D8C8] bg-white px-2 py-1 text-[11px] font-bold text-[#1A1A18] shadow-2xs transition hover:border-[#B5883B]/50 hover:bg-[#FAF7F2] cursor-pointer"
                              >
                                <ArrowUpDown className="h-3 w-3 shrink-0 text-[#928B7E]" />
                                <span>
                                  {ORDER_SORT_OPTIONS.find(
                                    (opt) => opt.key === columnSort[col.status]
                                  )?.label ?? 'Last Order'}
                                </span>
                              </button>

                              {openSortCol === col.status && (
                                <div
                                  role="menu"
                                  aria-label={`${col.title} sort options`}
                                  className="absolute right-0 top-full z-20 mt-1.5 w-48 rounded-xl border border-[#E7DFD1] bg-white p-1.5 shadow-lg"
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
                                            ? 'bg-[#FAF7F2] text-[#12261A]'
                                            : 'text-[#1A1A18] hover:bg-[#F2ECE1]'
                                        }`}
                                      >
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold leading-tight">
                                            {opt.label}
                                          </p>
                                          <p className="text-[10px] font-medium text-[#928B7E]">
                                            {opt.hint}
                                          </p>
                                        </div>
                                        {isActive && (
                                          <Check className="h-3.5 w-3.5 shrink-0 text-[#B5883B]" />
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
                            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D7CCB8] bg-white/75 px-5 py-9 text-center">
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2ECE1] text-[#928B7E]">
                                <Icon className="h-4.5 w-4.5" />
                              </span>
                              <p className="mt-2.5 text-xs font-bold text-[#181A17]">All clear</p>
                              <p className="mt-0.5 max-w-[190px] text-[11px] leading-relaxed text-[#928B7E]">
                                {col.status === 'received'
                                  ? 'New QR orders appear here live with chime alert'
                                  : col.status === 'kitchen'
                                  ? 'Accepted tickets move here while cooking'
                                  : 'Completed orders delivered to tables show here'}
                              </p>
                            </div>
                          ) : (
                            col.items.map((order) => {
                              const elapsedMins = Math.max(
                                0,
                                Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000)
                              );
                              const urgencyClass =
                                order.status === 'delivered'
                                  ? 'text-[#635E55]'
                                  : elapsedMins >= 20
                                  ? 'text-[#B91C1C] font-bold'
                                  : elapsedMins >= 10
                                  ? 'text-[#B45309] font-bold'
                                  : 'text-[#635E55]';
                              return (
                              <div
                                key={order.id}
                                className="surface-card rounded-2xl p-4"
                              >
                                {/* Organized by Table No. & Table Order No. */}
                                <div className="flex items-center justify-between border-b border-[#EFE8DC] pb-2.5">
                                  <div className="flex items-center gap-2">
                                    <span className="rounded-xl bg-[#12261A] px-2.5 py-1 text-xs font-extrabold text-[#FAF7F2]">
                                      Table {order.tableNumber}
                                    </span>
                                    <span className="rounded-lg bg-[#F2ECE1] px-2 py-1 text-xs font-bold text-[#181A17]">
                                      Order #{String(order.tableOrderNumber || 1).padStart(2, '0')}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${urgencyClass}`}>
                                      <Clock className="h-3 w-3" />
                                      {formatElapsed(order.createdAt)}
                                    </span>
                                    <button
                                      type="button"
                                      title="Move to Trash"
                                      aria-label="Move order to trash"
                                      disabled={updatingId === order.id}
                                      onClick={() => handleMoveToTrash(order)}
                                      className="rounded-lg p-1 text-[#928B7E] transition hover:bg-red-50 hover:text-red-700 disabled:opacity-40 cursor-pointer"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>

                                <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#928B7E]">
                                  <span>
                                    Ticket: {order.displayOrderNo || `T${order.tableNumber}-01`} ·{' '}
                                    {order.id}
                                  </span>
                                  {order.guestCount && <span>{order.guestCount} Guests</span>}
                                </div>

                                <ul className="mt-3 space-y-2">
                                  {order.items.map((it, idx) => (
                                    <li
                                      key={idx}
                                      className="flex items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="flex min-w-0 items-center gap-2">
                                        <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#12261A] text-[10.5px] font-extrabold text-[#FAF7F2]">
                                          {it.quantity}×
                                        </span>
                                        <div className="min-w-0">
                                          <p className="truncate font-bold text-[#181A17]">
                                            {it.name}
                                          </p>
                                          {it.addons && it.addons.length > 0 && (
                                            <p className="text-[11px] text-[#8B6422]">
                                              + {it.addons.join(', ')}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                      <span className="tabular-nums shrink-0 font-bold text-[#635E55]">
                                        ₹{it.lineTotal}
                                      </span>
                                    </li>
                                  ))}
                                </ul>

                                {order.notes && (
                                  <div className="mt-2.5 rounded-lg border border-[#E7D4AD] bg-[#F9F2E3] px-2.5 py-1.5 text-[11px] font-semibold text-[#8B6422]">
                                    Note: {order.notes}
                                  </div>
                                )}

                                {order.loyalty && (order.loyalty.name || order.loyalty.phone) && (
                                  <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#EAF2E4] px-2.5 py-1.5 text-[11px] font-semibold text-[#1E4428]">
                                    <Award className="h-3.5 w-3.5 shrink-0 text-[#B5883B]" />
                                    <span>
                                      {order.loyalty.name || 'Guest'}{' '}
                                      {order.loyalty.phone ? `(${order.loyalty.phone})` : ''}
                                    </span>
                                  </div>
                                )}

                                <div className="mt-3.5 space-y-2.5 border-t border-[#EFE8DC] pt-3">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-[#635E55]">Ticket Total</span>
                                    <span className="tabular-nums text-[15px] font-extrabold text-[#12261A]">
                                      ₹{order.totalAmount}
                                    </span>
                                  </div>

                                  {order.status === 'received' && (
                                    <button
                                      type="button"
                                      disabled={updatingId === order.id}
                                      onClick={() => handleAdvance(order.id, 'kitchen')}
                                      className="w-full rounded-xl bg-[#B5883B] py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#9A712B] disabled:opacity-50 cursor-pointer"
                                    >
                                      Accept → Send to Kitchen
                                    </button>
                                  )}

                                  {order.status === 'kitchen' && (
                                    <button
                                      type="button"
                                      disabled={updatingId === order.id}
                                      onClick={() => handleAdvance(order.id, 'delivered')}
                                      className="w-full rounded-xl bg-[#1E4428] py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#12261A] disabled:opacity-50 cursor-pointer"
                                    >
                                      Mark Order Delivered ✓
                                    </button>
                                  )}

                                  {order.status === 'delivered' && (
                                    <div className="w-full rounded-xl bg-[#DBEAFE] py-2 text-center text-xs font-bold text-[#1E3A8A]">
                                      Delivered ✓
                                    </div>
                                  )}
                                </div>
                              </div>
                              );
                            })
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
    </div>
  );
}
