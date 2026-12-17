import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BellOff,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Clock,
  Filter,
  LayoutGrid,
  PlusCircle,
  QrCode,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { DEFAULT_FLOOR_TABLES } from '../data/tablesData';
import {
  fetchMenuCatalog,
  subscribeToCatalogUpdates,
  updateMenuItemPrice,
  updateMenuItemStock,
} from '../services/catalogService';
import {
  fetchFloorLayout,
  resetFloorLayout,
  saveFloorLayout,
} from '../services/layoutService';
import {
  checkInTable,
  checkOutTable,
  clearAllDemoData,
  createOrder,
  fetchOrders,
  fetchSessions,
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
  TableSession,
} from '../types';

type ManagerTab = 'orders' | 'tables' | 'menu' | 'qr';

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
  const [tab, setTab] = useState<ManagerTab>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [floorTables, setFloorTables] = useState<FloorTable[]>(DEFAULT_FLOOR_TABLES);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRecord[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [tableFilter, setTableFilter] = useState<string>('ALL');
  const [soundOn, setSoundOn] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    document.title = 'Manager Portal · iD Vadapalani';
  }, []);

  const loadAll = async () => {
    const [oData, sData, layoutData] = await Promise.all([
      fetchOrders(),
      fetchSessions(),
      fetchFloorLayout(),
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
    setSessions(sData);
    setFloorTables(layoutData);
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
    const timer = window.setInterval(loadAll, 2000);
    return () => {
      unsub();
      unsubCatalog();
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

  const received = scopedOrders.filter((o) => o.status === 'received');
  const kitchen = scopedOrders.filter((o) => o.status === 'kitchen');
  const delivered = scopedOrders.filter((o) => o.status === 'delivered');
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
      subtitle: 'Awaiting manager accept',
      items: received,
      accent: 'border-t-4 border-t-[#7A1F18]',
      badge: 'bg-[#7A1F18] text-white',
      icon: ClipboardCheck,
    },
    {
      status: 'kitchen',
      title: 'In Kitchen',
      subtitle: 'Cooking at station',
      items: kitchen,
      accent: 'border-t-4 border-t-[#D97706]',
      badge: 'bg-[#D97706] text-white',
      icon: ChefHat,
    },
    {
      status: 'delivered',
      title: 'Order Delivered',
      subtitle: 'Served at guest table',
      items: delivered,
      accent: 'border-t-4 border-t-[#1E5631]',
      badge: 'bg-[#1E5631] text-white',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8F3EA]">
      {/* Isolated Manager Header */}
      <header className="no-print sticky top-0 z-30 border-b border-[#E4D8C5] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-[#6B1D1D] px-1.5 shadow-sm">
              <img
                src="/images/id-logo-white.png"
                alt="iD"
                className="h-6 w-auto object-contain"
              />
            </span>
            <div>
              <h1 className="font-display text-lg font-bold leading-tight text-[#241914]">
                Manager &amp; Kitchen Portal
              </h1>
              <p className="text-[11px] font-medium text-[#6B5B4E]">
                iD Vadapalani · Nexus Vijaya Mall Operations
              </p>
            </div>
          </div>

          {/* Manager-Only Tabs */}
          <div className="flex items-center gap-1 rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] p-1">
            <button
              type="button"
              onClick={() => setTab('orders')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === 'orders'
                  ? 'bg-[#7A1F18] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#241914]'
              }`}
            >
              <ChefHat className="h-3.5 w-3.5" />
              Kitchen Orders ({orders.filter((o) => o.status !== 'delivered').length})
            </button>
            <button
              type="button"
              onClick={() => setTab('tables')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === 'tables'
                  ? 'bg-[#7A1F18] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#241914]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              2D Surface Map ({activeTablesCount}/{floorTables.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('menu')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === 'menu'
                  ? 'bg-[#7A1F18] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#241914]'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Menu &amp; Stock
              {menuItems.some((m) => m.isAvailable === false) && (
                <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {menuItems.filter((m) => m.isAvailable === false).length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab('qr')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                tab === 'qr'
                  ? 'bg-[#7A1F18] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:text-[#241914]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              Table QRs
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">
        {tab === 'orders' && (
          <>
            {/* Operations Toolbar */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E5631]/10 px-2.5 py-1 text-[11px] font-bold text-[#1E5631]">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E5631]" />
                  {isSupabaseConfigured ? 'Cloud DB Live' : 'Live KOT Sync'}
                </span>

                <div className="flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-[#6B5B4E]" />
                  <select
                    aria-label="Filter by table number"
                    value={tableFilter}
                    onChange={(e) => setTableFilter(e.target.value)}
                    className="rounded-xl border border-[#DFD2BE] bg-[#F8F3EA] px-2.5 py-1.5 text-xs font-bold text-[#241914] focus:outline-none cursor-pointer"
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
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    soundOn
                      ? 'border-[#1E5631]/30 bg-[#1E5631]/10 text-[#1E5631]'
                      : 'border-[#E0D5C5] bg-[#F8F3EA] text-[#6B5B4E]'
                  }`}
                >
                  {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                  {soundOn ? 'Chime On' : 'Muted'}
                </button>

                <button
                  type="button"
                  onClick={handleAddSampleOrder}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A1F18]/30 bg-[#7A1F18]/5 px-3 py-1.5 text-xs font-bold text-[#7A1F18] hover:bg-[#7A1F18]/10 transition cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  Add Sample Order
                </button>

                {(orders.length > 0 || sessions.length > 0) && (
                  <button
                    type="button"
                    onClick={handleClearDemo}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-white px-3 py-1.5 text-xs font-bold text-[#6B5B4E] hover:border-red-300 hover:text-red-700 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Reset Queue
                  </button>
                )}
              </div>
            </div>

            {/* 3-Column Live KOT Board */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {columns.map((col) => {
                const Icon = col.icon;
                return (
                  <div
                    key={col.status}
                    className={`flex flex-col rounded-2xl border border-[#E4D8C5] bg-[#EFE7D8]/60 p-3.5 ${col.accent}`}
                  >
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-[#241914]" />
                        <div>
                          <h2 className="text-sm font-bold text-[#241914]">{col.title}</h2>
                          <p className="text-[11px] text-[#6B5B4E]">{col.subtitle}</p>
                        </div>
                      </div>
                      <span
                        className={`tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold ${col.badge}`}
                      >
                        {col.items.length}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {col.items.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[#D8CBB8] bg-white/75 p-6 text-center text-xs text-[#8C7B6E]">
                          No orders in {col.title}
                        </div>
                      ) : (
                        col.items.map((order) => (
                          <div
                            key={order.id}
                            className="rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm"
                          >
                            {/* Organized by Table No. & Table Order No. */}
                            <div className="flex items-center justify-between border-b border-[#F1E9DD] pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="rounded-xl bg-[#241914] px-2.5 py-1 text-xs font-extrabold text-white">
                                  Table {order.tableNumber}
                                </span>
                                <span className="rounded-lg bg-[#7A1F18]/10 px-2 py-1 text-xs font-extrabold text-[#7A1F18]">
                                  Order #{String(order.tableOrderNumber || 1).padStart(2, '0')}
                                </span>
                              </div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B5B4E]">
                                <Clock className="h-3 w-3" />
                                {formatElapsed(order.createdAt)}
                              </span>
                            </div>

                            <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#8C7B6E]">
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
                                        className="h-8 w-8 shrink-0 rounded-lg object-cover border border-[#E4D8C5]"
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate font-bold text-[#241914]">
                                        {it.quantity}× {it.name}
                                      </p>
                                      {it.addons && it.addons.length > 0 && (
                                        <p className="text-[11px] text-[#B45309]">
                                          + {it.addons.join(', ')}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <span className="tabular-nums shrink-0 font-bold text-[#5C4E44]">
                                    ₹{it.lineTotal}
                                  </span>
                                </li>
                              ))}
                            </ul>

                            {order.notes && (
                              <div className="mt-2.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                                Note: {order.notes}
                              </div>
                            )}

                            {order.loyalty && (order.loyalty.name || order.loyalty.phone) && (
                              <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#1E5631]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#1E5631]">
                                <Award className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {order.loyalty.name || 'Guest'}{' '}
                                  {order.loyalty.phone ? `(${order.loyalty.phone})` : ''}
                                </span>
                              </div>
                            )}

                            <div className="mt-3 flex items-center justify-between border-t border-[#F1E9DD] pt-3">
                              <span className="tabular-nums text-sm font-extrabold text-[#241914]">
                                ₹{order.totalAmount}
                              </span>

                              {order.status === 'received' && (
                                <button
                                  type="button"
                                  disabled={updatingId === order.id}
                                  onClick={() => handleAdvance(order.id, 'kitchen')}
                                  className="rounded-xl bg-[#7A1F18] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#611711] disabled:opacity-50 cursor-pointer"
                                >
                                  Accept → Send to Kitchen
                                </button>
                              )}

                              {order.status === 'kitchen' && (
                                <button
                                  type="button"
                                  disabled={updatingId === order.id}
                                  onClick={() => handleAdvance(order.id, 'delivered')}
                                  className="rounded-xl bg-[#1E5631] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#174326] disabled:opacity-50 cursor-pointer"
                                >
                                  Mark Order Delivered ✓
                                </button>
                              )}

                              {order.status === 'delivered' && (
                                <span className="rounded-xl bg-[#1E5631]/10 px-3 py-1.5 text-xs font-bold text-[#1E5631]">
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
