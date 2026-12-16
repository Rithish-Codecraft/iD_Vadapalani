import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Clock,
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { LOYALTY_PROGRAM } from '../data/loyaltyData';
import { isItemAvailableAt, MENU_ITEMS, MENU_META } from '../data/menuData';
import { TABLES } from '../data/tablesData';
import {
  checkInTable,
  createOrder,
  fetchOrders,
  fetchSessions,
  subscribeToStoreUpdates,
} from '../services/orderService';
import { CartDrawer } from '../components/customer/CartDrawer';
import { DishCard } from '../components/customer/DishCard';
import { DishDetailModal } from '../components/customer/DishDetailModal';
import { OrderTracker } from '../components/customer/OrderTracker';
import type {
  CartItem,
  LoyaltyInfo,
  MenuAddon,
  MenuItem,
  MenuSource,
  TableSession,
} from '../types';

type TimePreset = 'live' | 'morning' | 'lunch' | 'evening' | 'all';

const TIME_PRESETS: { id: TimePreset; label: string; minutes?: number }[] = [
  { id: 'live', label: 'Live Time' },
  { id: 'morning', label: '10:30 AM Breakfast', minutes: 10 * 60 + 30 },
  { id: 'lunch', label: '1:00 PM Lunch', minutes: 13 * 60 },
  { id: 'evening', label: '5:00 PM Evening', minutes: 17 * 60 },
  { id: 'all', label: 'Show All Timings' },
];

function makeCartKey(itemId: string, addons: MenuAddon[]): string {
  const addonIds = [...addons]
    .map((a) => a.id)
    .sort()
    .join(',');
  return addonIds ? `${itemId}__${addonIds}` : itemId;
}

function getInitialTableFromUrl(): { tableNumber: string; hasParam: boolean } {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('table');
  if (!raw) return { tableNumber: '01', hasParam: false };
  const num = raw.replace(/\D/g, '') || '1';
  return { tableNumber: num.padStart(2, '0'), hasParam: true };
}

export function CustomerApp() {
  const initial = useMemo(getInitialTableFromUrl, []);
  const [tableNumber, setTableNumber] = useState(initial.tableNumber);
  const [guestCount, setGuestCount] = useState(2);
  const [activeSession, setActiveSession] = useState<TableSession | null>(null);
  const [nextOrderNo, setNextOrderNo] = useState(1);
  const [bookingModalOpen, setBookingModalOpen] = useState(!initial.hasParam);

  const [sourceFilter, setSourceFilter] = useState<'all' | MenuSource>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [timePreset, setTimePreset] = useState<TimePreset>('live');
  const [hideUnavailable, setHideUnavailable] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [inspectItem, setInspectItem] = useState<MenuItem | null>(null);
  const [loyaltyModalOpen, setLoyaltyModalOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [activeOrderIds, setActiveOrderIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(`id_orders_table_${initial.tableNumber}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    document.title = `iD Vadapalani · Table ${tableNumber} Menu`;
  }, [tableNumber]);

  const syncTableState = async (tbl: string) => {
    const [sessions, orders] = await Promise.all([fetchSessions(), fetchOrders()]);
    const openSession = sessions.find((s) => s.tableNumber === tbl && s.status === 'in') ?? null;
    setActiveSession(openSession);
    if (openSession) {
      setGuestCount(openSession.guestCount);
      setNextOrderNo(openSession.orderIds.length + 1);
    } else {
      const countForTable = orders.filter(
        (o) => o.tableNumber === tbl && o.status !== 'delivered'
      ).length;
      setNextOrderNo(countForTable + 1);
    }
  };

  useEffect(() => {
    syncTableState(tableNumber);
    const unsub = subscribeToStoreUpdates(() => syncTableState(tableNumber));
    const timer = window.setInterval(() => syncTableState(tableNumber), 3000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [tableNumber]);

  // Auto check-in when arriving via a direct table QR (?table=04)
  useEffect(() => {
    if (initial.hasParam) {
      checkInTable(initial.tableNumber, 2).then((s) => setActiveSession(s));
    }
  }, [initial.hasParam, initial.tableNumber]);

  const selectTableAndGuests = async (nextTable: string, guests: number) => {
    const clean = nextTable.padStart(2, '0');
    setTableNumber(clean);
    setGuestCount(guests);
    const url = new URL(window.location.href);
    url.searchParams.set('table', clean);
    window.history.replaceState({}, '', url.toString());
    const ses = await checkInTable(clean, guests);
    setActiveSession(ses);
    setBookingModalOpen(false);
    setToast(`Checked in at Table ${clean} (${guests} ${guests === 1 ? 'Guest' : 'Guests'})`);
    window.setTimeout(() => setToast(''), 3500);
  };

  const activeMinutes = useMemo(() => {
    const preset = TIME_PRESETS.find((p) => p.id === timePreset);
    if (preset?.minutes !== undefined) return preset.minutes;
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  }, [timePreset]);

  const showAllOverride = timePreset === 'all';

  const sourceScopedItems = useMemo(() => {
    if (sourceFilter === 'all') return MENU_ITEMS;
    return MENU_ITEMS.filter((it) => it.source === sourceFilter);
  }, [sourceFilter]);

  const categories = useMemo(() => {
    const seen = new Set<string>();
    for (const item of sourceScopedItems) seen.add(item.category);
    return ['All', ...Array.from(seen)];
  }, [sourceScopedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceScopedItems.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (hideUnavailable && !showAllOverride && !isItemAvailableAt(item, activeMinutes)) {
        return false;
      }
      return true;
    });
  }, [sourceScopedItems, categoryFilter, search, hideUnavailable, showAllOverride, activeMinutes]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const idMainCount = useMemo(() => MENU_ITEMS.filter((i) => i.source === 'id-main').length, []);
  const chaatCount = useMemo(() => MENU_ITEMS.filter((i) => i.source === 'chaat').length, []);

  const getCartQty = (itemId: string, addons: MenuAddon[]) => {
    const key = makeCartKey(itemId, addons);
    return cart.find((c) => c.key === key)?.quantity ?? 0;
  };

  const handleAdd = (item: MenuItem, selectedAddons: MenuAddon[]) => {
    const key = makeCartKey(item.id, selectedAddons);
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { key, item, quantity: 1, selectedAddons }];
    });
  };

  const handleDecrement = (itemId: string, selectedAddons: MenuAddon[]) => {
    const key = makeCartKey(itemId, selectedAddons);
    handleUpdateQty(key, -1);
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const cartCount = cart.reduce((s, c) => s + c.quantity, 0);
  const cartSubtotal = cart.reduce((s, c) => {
    const addonCost = c.selectedAddons.reduce((a, b) => a + b.price, 0);
    return s + (c.item.price + addonCost) * c.quantity;
  }, 0);

  const handleSubmitOrder = async (notes: string, loyalty?: LoyaltyInfo) => {
    const orderItems = cart.map((c) => {
      const addonCost = c.selectedAddons.reduce((a, b) => a + b.price, 0);
      const unitPrice = c.item.price + addonCost;
      return {
        itemId: c.item.id,
        name: c.item.name,
        category: c.item.category,
        source: c.item.source,
        image: c.item.image,
        quantity: c.quantity,
        unitPrice,
        addons: c.selectedAddons.map((a) => a.name),
        lineTotal: unitPrice * c.quantity,
      };
    });

    const created = await createOrder({
      tableNumber,
      guestCount,
      items: orderItems,
      totalAmount: cartSubtotal,
      notes: notes || undefined,
      loyalty,
    });

    const nextIds = [created.id, ...activeOrderIds];
    setActiveOrderIds(nextIds);
    try {
      sessionStorage.setItem(`id_orders_table_${tableNumber}`, JSON.stringify(nextIds));
    } catch {
      // Ignore storage errors
    }

    setCart([]);
    setCartOpen(false);
    await syncTableState(tableNumber);
    setToast(`Order ${created.displayOrderNo} sent to iD Vadapalani kitchen!`);
    window.setTimeout(() => setToast(''), 4500);
  };

  const currentTable = TABLES.find((t) => t.number === tableNumber);

  return (
    <div className="min-h-screen bg-[#F8F3EA] pb-28">
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-[#1E5631] px-4 py-2 text-xs font-bold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Editorial Brand Header */}
      <div className="mx-auto max-w-5xl px-4 pt-4">
        <header className="overflow-hidden rounded-3xl border border-[#E4D8C5] bg-gradient-to-br from-[#FFFDF9] via-[#FAF4E8] to-[#F1E6D2] p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-[#1E5631]/25 bg-[#1E5631]/10 px-3 py-1 text-[11px] font-bold text-[#1E5631]">
                <span className="h-2 w-2 rounded-full bg-[#1E5631]" />
                100% Pure Vegetarian · Table Ordering
              </div>
              <h1 className="font-display mt-2.5 text-3xl font-bold tracking-tight text-[#7A1F18] sm:text-4xl">
                {MENU_META.name}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-[#6B5B4E]">
                <MapPin className="h-3.5 w-3.5 text-[#C98A1C]" />
                {MENU_META.tagline}
              </p>
            </div>

            {/* Table & Guest Booking Pill */}
            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={() => setBookingModalOpen(true)}
                className="flex items-center gap-3 rounded-2xl bg-[#7A1F18] px-4 py-2.5 text-left text-white shadow-md shadow-[#7A1F18]/20 hover:bg-[#611711] transition cursor-pointer"
              >
                <UtensilsCrossed className="h-4 w-4 shrink-0 text-[#F4D08A]" />
                <div>
                  <p className="text-xs font-extrabold leading-tight">
                    Table {tableNumber} · Order #{String(nextOrderNo).padStart(2, '0')}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-white/85">
                    <Users className="h-3 w-3" />
                    {guestCount} {guestCount === 1 ? 'Guest' : 'Guests'} ·{' '}
                    {currentTable?.zone ?? 'Main Dining'} (Tap to edit)
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Loyalty + Demo Time Controls */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E4D8C5] pt-3.5">
            <button
              type="button"
              onClick={() => setLoyaltyModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C98A1C]/50 bg-amber-50/90 px-3 py-1.5 text-xs font-bold text-[#7C4A03] hover:bg-amber-100 transition cursor-pointer"
            >
              <Award className="h-3.5 w-3.5 text-[#C98A1C]" />
              iD Loyalty Rewards (Bills &gt; ₹100)
            </button>

            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-[#6B5B4E]" />
              <span className="text-[11px] font-semibold text-[#6B5B4E]">Menu Timing:</span>
              <select
                aria-label="Menu time filter"
                value={timePreset}
                onChange={(e) => setTimePreset(e.target.value as TimePreset)}
                className="rounded-xl border border-[#D8CBB8] bg-white px-2.5 py-1 text-xs font-bold text-[#241914] focus:border-[#7A1F18] focus:outline-none cursor-pointer"
              >
                {TIME_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        {/* Live Orders for This Table */}
        <div className="mt-4">
          <OrderTracker
            tableNumber={tableNumber}
            activeSessionId={activeSession?.id}
            activeOrderIds={activeOrderIds}
          />
        </div>

        {/* Menu Brand Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#E4D8C5] bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => {
              setSourceFilter('all');
              setCategoryFilter('All');
            }}
            className={`rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
              sourceFilter === 'all'
                ? 'bg-[#241914] text-white shadow-sm'
                : 'text-[#5C4E44] hover:bg-[#F8F3EA]'
            }`}
          >
            All Menus ({MENU_ITEMS.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceFilter('id-main');
              setCategoryFilter('All');
            }}
            className={`rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
              sourceFilter === 'id-main'
                ? 'bg-[#7A1F18] text-white shadow-sm'
                : 'text-[#5C4E44] hover:bg-[#F8F3EA]'
            }`}
          >
            iD Vadapalani ({idMainCount})
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceFilter('chaat');
              setCategoryFilter('All');
            }}
            className={`inline-flex items-center justify-center gap-1 rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
              sourceFilter === 'chaat'
                ? 'bg-[#D97706] text-white shadow-sm'
                : 'text-[#5C4E44] hover:bg-[#F8F3EA]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Chaat by iD ({chaatCount})
          </button>
        </div>

        {/* Sticky Search & PDF Category Filter */}
        <div className="sticky top-0 z-30 -mx-4 mt-3 border-b border-[#E4D8C5]/80 bg-[#F8F3EA]/95 px-4 py-3 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7B6E]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search idli, ghee podi dosa, kothu parotta, pani puri..."
                className="w-full rounded-xl border border-[#DFD2BE] bg-white py-2.5 pl-9 pr-8 text-xs font-medium text-[#241914] placeholder:text-[#9A8B7E] focus:border-[#7A1F18] focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C7B6E] hover:text-[#241914] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setHideUnavailable((v) => !v)}
              className={`shrink-0 rounded-xl border px-3 py-2.5 text-[11px] font-bold transition cursor-pointer ${
                hideUnavailable
                  ? 'border-[#1E5631] bg-[#1E5631] text-white'
                  : 'border-[#DFD2BE] bg-white text-[#5C4E44]'
              }`}
            >
              {hideUnavailable ? 'Available Now' : 'All Timings'}
            </button>
          </div>

          <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
            {categories.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#7A1F18] text-white shadow-sm'
                      : 'border border-[#E4D8C5] bg-white text-[#5C4E44] hover:border-[#7A1F18]/40'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Categorized Menu Grid */}
        <div className="mt-6 space-y-8">
          {groupedSections.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white p-10 text-center">
              <p className="font-display text-base font-bold text-[#241914]">
                No dishes match your filter
              </p>
              <p className="mt-1 text-xs text-[#6B5B4E]">
                Clear search or switch Menu Timing to &quot;Show All Timings&quot;.
              </p>
            </div>
          ) : (
            groupedSections.map(([category, items]) => (
              <section key={category}>
                <div className="mb-3.5 flex items-baseline justify-between border-b border-[#E4D8C5] pb-2">
                  <h2 className="font-display text-xl font-bold text-[#241914]">{category}</h2>
                  <span className="rounded-full bg-[#EFE7D8] px-2.5 py-0.5 text-[11px] font-bold text-[#6B5B4E]">
                    {items.length} {items.length === 1 ? 'dish' : 'dishes'}
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((item) => (
                    <DishCard
                      key={item.id}
                      item={item}
                      isAvailable={isItemAvailableAt(item, activeMinutes)}
                      showAllOverride={showAllOverride}
                      getCartQty={getCartQty}
                      onAdd={handleAdd}
                      onDecrement={handleDecrement}
                      onInspect={setInspectItem}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>

      {/* Sticky Bottom Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#7A1F18] px-5 py-3.5 text-white shadow-xl shadow-[#7A1F18]/30 transition hover:bg-[#611711] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-xs font-medium text-white/90">
                  Table {tableNumber} · Order #{String(nextOrderNo).padStart(2, '0')} · {cartCount}{' '}
                  {cartCount === 1 ? 'item' : 'items'}
                </p>
                <p className="tabular-nums text-base font-extrabold">₹{cartSubtotal}</p>
              </div>
            </div>
            <span className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#7A1F18]">
              Review Order →
            </span>
          </button>
        </div>
      )}

      {/* Dish Detail Modal */}
      <DishDetailModal
        item={inspectItem}
        isAvailable={inspectItem ? isItemAvailableAt(inspectItem, activeMinutes) : true}
        showAllOverride={showAllOverride}
        onClose={() => setInspectItem(null)}
        onAdd={handleAdd}
      />

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        tableNumber={tableNumber}
        nextTableOrderNo={nextOrderNo}
        guestCount={guestCount}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onClear={() => setCart([])}
        onSubmitOrder={handleSubmitOrder}
      />

      {/* Table Booking & Guest Count Modal */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#7A1F18]">
                  Welcome to iD Vadapalani
                </h2>
                <p className="text-xs text-[#6B5B4E]">
                  Confirm your table number &amp; party size to begin ordering
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="rounded-full p-1.5 text-[#5C4E44] hover:bg-[#F8F3EA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-bold uppercase tracking-wide text-[#6B5B4E]">
                Select Table Number
              </label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {TABLES.map((t) => {
                  const selected = t.number === tableNumber;
                  return (
                    <button
                      key={t.number}
                      type="button"
                      onClick={() => setTableNumber(t.number)}
                      className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                        selected
                          ? 'border-[#7A1F18] bg-[#7A1F18] text-white shadow-sm'
                          : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#241914] hover:border-[#7A1F18]/50'
                      }`}
                    >
                      T-{t.number}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-bold uppercase tracking-wide text-[#6B5B4E]">
                Number of Guests
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGuestCount(n)}
                    className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                      guestCount === n
                        ? 'border-[#1E5631] bg-[#1E5631] text-white'
                        : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#241914]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => selectTableAndGuests(tableNumber, guestCount)}
              className="mt-6 w-full rounded-2xl bg-[#7A1F18] py-3 text-sm font-bold text-white shadow-lg hover:bg-[#611711] cursor-pointer"
            >
              Start Ordering · Table {tableNumber} ({guestCount}{' '}
              {guestCount === 1 ? 'Guest' : 'Guests'})
            </button>
          </div>
        </div>
      )}

      {/* Loyalty Info Modal */}
      {loyaltyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-[#B45309]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#241914]">
                    {LOYALTY_PROGRAM.title}
                  </h3>
                  <p className="text-xs text-[#6B5B4E]">{LOYALTY_PROGRAM.tagline}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoyaltyModalOpen(false)}
                className="rounded-full p-1.5 text-[#5C4E44] hover:bg-[#F8F3EA] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5">
              {LOYALTY_PROGRAM.rules.map((rule, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl bg-[#F8F3EA] p-3 text-xs leading-relaxed text-[#3B302A]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#7A1F18] text-[10px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setLoyaltyModalOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#7A1F18] py-2.5 text-xs font-bold text-white hover:bg-[#611711] cursor-pointer"
            >
              Got it, back to menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
