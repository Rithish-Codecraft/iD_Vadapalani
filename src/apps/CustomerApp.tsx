import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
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
import {
  getDurationUntilOpen,
  isItemAvailableAt,
  isShopOpenAt,
  MENU_ITEMS,
  MENU_META,
} from '../data/menuData';
import { TABLES } from '../data/tablesData';
import {
  checkInTable,
  createOrder,
  fetchOrders,
  fetchSessions,
  subscribeToStoreUpdates,
} from '../services/orderService';
import { CartDrawer } from '../components/customer/CartDrawer';
import {
  CATEGORY_COVER_IMAGES,
  CategoryShowcase,
  type CategorySummary,
} from '../components/customer/CategoryShowcase';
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

function getCurrentMinutes(): number {
  const params = new URLSearchParams(window.location.search);
  const override = params.get('time');
  if (override) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(override.trim());
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        return h * 60 + m;
      }
    }
  }
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function CustomerApp() {
  const initial = useMemo(getInitialTableFromUrl, []);
  const [currentMinutes, setCurrentMinutes] = useState<number>(getCurrentMinutes);
  const shopOpen = isShopOpenAt(currentMinutes);
  const durationToOpen = getDurationUntilOpen(currentMinutes);
  const prevShopOpenRef = useRef(shopOpen);

  const [tableNumber, setTableNumber] = useState(initial.tableNumber);
  const [guestCount, setGuestCount] = useState(2);
  const [activeSession, setActiveSession] = useState<TableSession | null>(null);
  const [nextOrderNo, setNextOrderNo] = useState(1);
  const [closedPopupOpen, setClosedPopupOpen] = useState(!shopOpen);
  const [bookingModalOpen, setBookingModalOpen] = useState(!initial.hasParam && shopOpen);

  const [sourceFilter, setSourceFilter] = useState<'all' | MenuSource>('all');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');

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

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentMinutes(getCurrentMinutes());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (prevShopOpenRef.current && !shopOpen) {
      setClosedPopupOpen(true);
      setBookingModalOpen(false);
    }
    prevShopOpenRef.current = shopOpen;
  }, [shopOpen]);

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

  useEffect(() => {
    if (initial.hasParam && shopOpen) {
      checkInTable(initial.tableNumber, 2).then((s) => setActiveSession(s));
    }
  }, [initial.hasParam, initial.tableNumber, shopOpen]);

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

  // Strictly show only dishes available at the current imported time
  const availableNowItems = useMemo(
    () => MENU_ITEMS.filter((item) => isItemAvailableAt(item, currentMinutes)),
    [currentMinutes]
  );

  const sourceScopedItems = useMemo(() => {
    if (sourceFilter === 'all') return availableNowItems;
    return availableNowItems.filter((it) => it.source === sourceFilter);
  }, [availableNowItems, sourceFilter]);

  const categorySummaries = useMemo<CategorySummary[]>(() => {
    const map = new Map<string, { source: MenuSource; count: number; firstImage: string }>();
    for (const item of sourceScopedItems) {
      const existing = map.get(item.category);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.category, {
          source: item.source,
          count: 1,
          firstImage: item.image,
        });
      }
    }
    return Array.from(map.entries()).map(([name, info]) => ({
      name,
      source: info.source,
      count: info.count,
      image: CATEGORY_COVER_IMAGES[name] ?? info.firstImage,
    }));
  }, [sourceScopedItems]);

  useEffect(() => {
    if (
      selectedCategory !== null &&
      !categorySummaries.some((c) => c.name === selectedCategory)
    ) {
      setSelectedCategory(null);
    }
  }, [categorySummaries, selectedCategory]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sourceScopedItems.filter((item) => {
      if (selectedCategory !== null && item.category !== selectedCategory) return false;
      if (q) {
        const hay = `${item.name} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sourceScopedItems, selectedCategory, search]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const idMainCount = useMemo(
    () => availableNowItems.filter((i) => i.source === 'id-main').length,
    [availableNowItems]
  );
  const chaatCount = useMemo(
    () => availableNowItems.filter((i) => i.source === 'chaat').length,
    [availableNowItems]
  );

  const getCartQty = (itemId: string, addons: MenuAddon[]) => {
    const key = makeCartKey(itemId, addons);
    return cart.find((c) => c.key === key)?.quantity ?? 0;
  };

  const handleAdd = (item: MenuItem, selectedAddons: MenuAddon[]) => {
    if (!shopOpen) {
      setClosedPopupOpen(true);
      return;
    }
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
    if (!shopOpen) {
      setClosedPopupOpen(true);
      return;
    }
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
  const activeCategorySummary = categorySummaries.find((c) => c.name === selectedCategory);
  const showCategoryShowcase = selectedCategory === null && !search.trim();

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

          {/* Loyalty + Closed Status Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E4D8C5] pt-3.5">
            <button
              type="button"
              onClick={() => setLoyaltyModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C98A1C]/50 bg-amber-50/90 px-3 py-1.5 text-xs font-bold text-[#7C4A03] hover:bg-amber-100 transition cursor-pointer"
            >
              <Award className="h-3.5 w-3.5 text-[#C98A1C]" />
              iD Loyalty Rewards (Bills &gt; ₹100)
            </button>

            {!shopOpen && (
              <button
                type="button"
                onClick={() => setClosedPopupOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#7A1F18]/30 bg-[#7A1F18]/10 px-3 py-1.5 text-xs font-extrabold text-[#7A1F18] cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5" />
                Closed - Open in {durationToOpen}
              </button>
            )}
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

        {/* Menu Brand Tabs (Shown on Category Showcase Landing) */}
        {selectedCategory === null && (
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#E4D8C5] bg-white p-1.5 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setSourceFilter('all');
                setSelectedCategory(null);
              }}
              className={`rounded-xl py-2.5 text-xs font-bold transition cursor-pointer ${
                sourceFilter === 'all'
                  ? 'bg-[#241914] text-white shadow-sm'
                  : 'text-[#5C4E44] hover:bg-[#F8F3EA]'
              }`}
            >
              All Menus ({availableNowItems.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceFilter('id-main');
                setSelectedCategory(null);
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
                setSelectedCategory(null);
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
        )}

        {/* Sticky Navigation & Search Bar */}
        <div className="sticky top-0 z-30 -mx-4 mt-3 border-b border-[#E4D8C5]/80 bg-[#F8F3EA]/95 px-4 py-3 backdrop-blur-md">
          {selectedCategory !== null && (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setSearch('');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFD2BE] bg-white px-3 py-1.5 text-xs font-bold text-[#7A1F18] shadow-sm hover:bg-[#7A1F18] hover:text-white transition cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Categories
                </button>

                {activeCategorySummary && (
                  <div className="flex items-center gap-2">
                    <img
                      src={activeCategorySummary.image}
                      alt={activeCategorySummary.name}
                      className="h-8 w-8 rounded-full border-2 border-white object-cover shadow-sm"
                    />
                    <div>
                      <h2 className="font-display text-base font-bold leading-tight text-[#241914]">
                        {activeCategorySummary.name}
                      </h2>
                      <p className="text-[11px] font-semibold text-[#6B5B4E]">
                        {activeCategorySummary.count}{' '}
                        {activeCategorySummary.count === 1 ? 'item' : 'items'}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7B6E]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                selectedCategory
                  ? `Search inside ${selectedCategory}...`
                  : 'Search idli, ghee podi dosa, kothu parotta, pani puri...'
              }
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

          {selectedCategory !== null && (
            <div className="no-scrollbar mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5">
              {categorySummaries.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setSearch('');
                    }}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#7A1F18] text-white shadow-sm'
                        : 'border border-[#E4D8C5] bg-white text-[#5C4E44] hover:border-[#7A1F18]/40'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* FRONT VIEW: Category Showcase OR Category Foods View */}
        {showCategoryShowcase ? (
          <CategoryShowcase
            categories={categorySummaries}
            accentSource={sourceFilter}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
          <div className="mt-6 space-y-8">
            {groupedSections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white p-10 text-center">
                <p className="font-display text-base font-bold text-[#241914]">
                  No dishes match your search
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSelectedCategory(null);
                  }}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#7A1F18] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  Back to Categories
                </button>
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
                        disabled={!shopOpen}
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
        )}
      </div>

      {/* Sticky Bottom Cart Bar */}
      {cartCount > 0 && shopOpen && (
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
        shopOpen={shopOpen}
        durationToOpen={durationToOpen}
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

      {/* Shop Closed Popup Modal */}
      {!shopOpen && closedPopupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7A1F18]/10 text-[#7A1F18]">
              <Clock className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-3 text-xl font-bold text-[#7A1F18]">
              Closed - Open in {durationToOpen}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#6B5B4E]">
              iD Vadapalani (Nexus Vijaya Mall) serves daily from 10:00 AM to 11:00 PM.
            </p>
            <button
              type="button"
              onClick={() => setClosedPopupOpen(false)}
              className="mt-5 w-full rounded-2xl bg-[#7A1F18] py-3 text-xs font-bold text-white shadow-md hover:bg-[#611711] cursor-pointer"
            >
              Browse Menu
            </button>
          </div>
        </div>
      )}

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
