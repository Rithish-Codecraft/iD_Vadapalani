import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Clock,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  getDurationUntilOpen,
  isItemAvailableAt,
  isShopOpenAt,
  MENU_ITEMS,
} from '../data/menuData';
import { TABLES } from '../data/tablesData';
import {
  fetchMenuCatalog,
  fetchRestaurantSettings,
  fetchTables,
  getDefaultSettings,
  subscribeToCatalogUpdates,
} from '../services/catalogService';
import {
  createOrder,
  customerCheckInTable,
  fetchCustomerTableState,
  subscribeToCustomerTableUpdates,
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
  MenuCategoryRecord,
  MenuItem,
  MenuSource,
  Order,
  RestaurantSettings,
  TableInfo,
} from '../types';

type QuickFilter = 'bestseller' | 'under120' | 'combos' | null;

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
  if (import.meta.env.DEV) {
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
  }
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function CustomerApp() {
  const initial = useMemo(getInitialTableFromUrl, []);
  const [currentMinutes, setCurrentMinutes] = useState<number>(getCurrentMinutes);
  const [settings, setSettings] = useState<RestaurantSettings>(getDefaultSettings);
  const [tables, setTables] = useState<TableInfo[]>(TABLES);
  const [menuItems, setMenuItems] = useState<MenuItem[]>(MENU_ITEMS);
  const [menuCategories, setMenuCategories] = useState<MenuCategoryRecord[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);

  const shopOpen = isShopOpenAt(currentMinutes, settings);
  const durationToOpen = getDurationUntilOpen(currentMinutes, settings);
  const prevShopOpenRef = useRef(shopOpen);

  const [tableNumber, setTableNumber] = useState(initial.tableNumber);
  const [guestCount, setGuestCount] = useState(2);
  const [tableOrders, setTableOrders] = useState<Order[]>([]);
  const [nextOrderNo, setNextOrderNo] = useState(1);
  const [closedPopupOpen, setClosedPopupOpen] = useState(!shopOpen);
  const [bookingModalOpen, setBookingModalOpen] = useState(!initial.hasParam && shopOpen);

  const [sourceFilter, setSourceFilter] = useState<'all' | MenuSource>('all');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [inspectItem, setInspectItem] = useState<MenuItem | null>(null);
  const [toast, setToast] = useState('');
  const [addonPrompt, setAddonPrompt] = useState<{
    item: MenuItem;
    addon: MenuAddon;
  } | null>(null);
  const addonTimerRef = useRef<number | null>(null);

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

  const syncTableState = async (tbl: string, orderIdsOverride?: string[]) => {
    const state = await fetchCustomerTableState(tbl, orderIdsOverride ?? activeOrderIds);
    setTableOrders(state.orders);
    if (state.session) {
      setGuestCount(state.session.guestCount);
    }
    setNextOrderNo(state.nextOrderNo);
  };

  useEffect(() => {
    const loadCatalog = async () => {
      try {
        const [cfg, tbls, catalog] = await Promise.all([
          fetchRestaurantSettings(),
          fetchTables(),
          fetchMenuCatalog(),
        ]);
        setSettings(cfg);
        setTables(tbls);
        setMenuItems(catalog.items);
        setMenuCategories(catalog.categories);
      } finally {
        setInitialLoading(false);
      }
    };
    loadCatalog();
    const unsubCatalog = subscribeToCatalogUpdates(loadCatalog);
    return () => unsubCatalog();
  }, []);

  useEffect(() => {
    syncTableState(tableNumber);
    const unsub = subscribeToCustomerTableUpdates(tableNumber, () => syncTableState(tableNumber));
    const timer = window.setInterval(() => syncTableState(tableNumber), 6000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableNumber, activeOrderIds]);

  useEffect(() => {
    if (initial.hasParam && shopOpen) {
      customerCheckInTable(initial.tableNumber, 2)
        .then((res) => {
          setNextOrderNo(res.nextOrderNo);
        })
        .catch(() => {
          // Ignore invalid table param until user selects one
        });
    }
  }, [initial.hasParam, initial.tableNumber, shopOpen]);

  const selectTableAndGuests = async (nextTable: string, guests: number) => {
    const clean = nextTable.padStart(2, '0');
    setTableNumber(clean);
    setGuestCount(guests);
    const url = new URL(window.location.href);
    url.searchParams.set('table', clean);
    window.history.replaceState({}, '', url.toString());
    try {
      const res = await customerCheckInTable(clean, guests);
      setNextOrderNo(res.nextOrderNo);
      setBookingModalOpen(false);
      setToast(`Table ${clean} · ${guests} ${guests === 1 ? 'Guest' : 'Guests'}`);
      window.setTimeout(() => setToast(''), 3000);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Unable to check in table');
      window.setTimeout(() => setToast(''), 4000);
    }
  };

  // Strictly show only in-stock dishes available at the current imported time
  const availableNowItems = useMemo(
    () => menuItems.filter((item) => isItemAvailableAt(item, currentMinutes)),
    [menuItems, currentMinutes]
  );

  const sourceScopedItems = useMemo(() => {
    if (sourceFilter === 'all') return availableNowItems;
    return availableNowItems.filter((it) => it.source === sourceFilter);
  }, [availableNowItems, sourceFilter]);

  const categoryCoverMap = useMemo(() => {
    const map: Record<string, string> = { ...CATEGORY_COVER_IMAGES };
    for (const c of menuCategories) {
      if (c.coverImage) {
        map[c.name] = c.coverImage;
      }
    }
    return map;
  }, [menuCategories]);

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
      image: categoryCoverMap[name] ?? info.firstImage,
    }));
  }, [sourceScopedItems, categoryCoverMap]);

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
      if (quickFilter === 'bestseller' && !item.isSignature) return false;
      if (quickFilter === 'under120' && item.price > 120) return false;
      if (quickFilter === 'combos' && !item.category.toLowerCase().includes('combo')) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.shortDesc ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sourceScopedItems, selectedCategory, quickFilter, search]);

  const groupedSections = useMemo(() => {
    const map = new Map<string, MenuItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  // Total quantity in cart across all addon variants of an item
  const getItemTotalQty = (itemId: string) =>
    cart.filter((c) => c.item.id === itemId).reduce((s, c) => s + c.quantity, 0);

  const showAddonNudge = (item: MenuItem) => {
    const addon = item.addons?.[0];
    if (!addon) return;
    setAddonPrompt({ item, addon });
    if (addonTimerRef.current) window.clearTimeout(addonTimerRef.current);
    addonTimerRef.current = window.setTimeout(() => setAddonPrompt(null), 6000);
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
    if (selectedAddons.length === 0 && item.addons && item.addons.length > 0) {
      showAddonNudge(item);
    }
  };

  const handleDecrementItem = (item: MenuItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      if (idx === -1) return prev;
      const target = prev[idx];
      if (target.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c));
    });
  };

  const handleUpgradeWithAddon = () => {
    if (!addonPrompt) return;
    const { item, addon } = addonPrompt;
    const baseKey = makeCartKey(item.id, []);
    const addonKey = makeCartKey(item.id, [addon]);

    setCart((prev) => {
      const baseItem = prev.find((c) => c.key === baseKey);
      let next = prev;
      if (baseItem) {
        next =
          baseItem.quantity <= 1
            ? prev.filter((c) => c.key !== baseKey)
            : prev.map((c) => (c.key === baseKey ? { ...c, quantity: c.quantity - 1 } : c));
      }
      const existingAddon = next.find((c) => c.key === addonKey);
      if (existingAddon) {
        return next.map((c) => (c.key === addonKey ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...next, { key: addonKey, item, quantity: 1, selectedAddons: [addon] }];
    });

    setAddonPrompt(null);
    setToast(`Added ${addon.name} (+₹${addon.price}) to ${item.name}`);
    window.setTimeout(() => setToast(''), 2500);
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
  const amountNeededForLoyalty = Math.max(0, settings.loyaltyMinBill + 1 - cartSubtotal);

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
    setAddonPrompt(null);
    await syncTableState(tableNumber, nextIds);
    setToast(`Order ${created.displayOrderNo} fired to kitchen!`);
    window.setTimeout(() => setToast(''), 4000);
  };

  const showCategoryShowcase =
    selectedCategory === null && !search.trim() && quickFilter === null;

  return (
    <div className="min-h-screen bg-[#F8F9F7] pb-32">
      {toast && (
        <div className="animate-fade-in fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full bg-[#141915] px-4 py-2 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* 1. Crisp Frosted White Hospitality Header */}
      <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1B3B1A] to-[#2E5D2C] px-1.5 shadow-xs">
              <img
                src="/images/id-logo-white.png?v=2"
                alt={settings.name}
                className="h-5 w-auto object-contain"
              />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display truncate text-base font-bold tracking-tight text-[#141915]">
                  iD Vadapalani
                </span>
                <span
                  title="100% Pure Veg"
                  className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-[#2E5D2C]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#2E5D2C]" />
                </span>
              </div>
              <p className="truncate text-[11px] font-medium text-[#5A655D]">
                Nexus Vijaya Mall · Pure Veg
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setBookingModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-black/[0.06] bg-[#F3F4F2] px-3.5 py-1.5 text-xs font-semibold text-[#141915] transition hover:border-[#2E5D2C]/25 hover:bg-[#EDF6E5] cursor-pointer"
          >
            <UtensilsCrossed className="h-3.5 w-3.5 text-[#2E5D2C]" />
            <span>
              Table {tableNumber} · {guestCount}G
            </span>
          </button>
        </div>

        {/* Polite Shop-Closed Banner */}
        {!shopOpen && (
          <button
            type="button"
            onClick={() => setClosedPopupOpen(true)}
            className="flex w-full items-center justify-center gap-2 border-t border-[#FDE68A] bg-[#FFFBEB] px-4 py-1.5 text-[11px] font-semibold text-[#92400E] cursor-pointer"
          >
            <Clock className="h-3.5 w-3.5 text-[#D97706]" />
            <span>
              Closed · Opens in {durationToOpen} (10:00 AM – 11:00 PM) — Browse menu below
            </span>
          </button>
        )}
      </header>

      <div className="mx-auto max-w-5xl px-4 pt-3.5">
        {/* Welcome Hero Strip on Category Landing */}
        {showCategoryShowcase && !initialLoading && (
          <div className="animate-fade-in relative mb-3 overflow-hidden rounded-3xl bg-gradient-to-br from-[#1B3B1A] via-[#234822] to-[#2E5D2C] p-5 text-white shadow-[0_12px_32px_rgba(27,59,26,0.18)] sm:p-6">
            <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/[0.06] blur-2xl" />
            <div className="pointer-events-none absolute -bottom-10 right-20 h-28 w-28 rounded-full bg-[#8FCF6A]/15 blur-2xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/95 backdrop-blur-sm">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
                  {shopOpen ? 'Kitchen Open · 10 AM – 11 PM' : `Opens in ${durationToOpen}`}
                </div>
                <h1 className="font-display mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                  Everyday Soulfull
                </h1>
                <p className="mt-1 text-xs font-medium text-white/80">
                  Fresh South Indian classics &amp; Chaat by iD — ordered right from Table{' '}
                  {tableNumber}.
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-semibold text-[#FEF3C7] ring-1 ring-white/15 backdrop-blur-sm">
                <Award className="h-3.5 w-3.5 text-[#FDE68A]" />
                Loyalty rewards on bills &gt; ₹{settings.loyaltyMinBill}
              </div>
            </div>
          </div>
        )}

        {/* Live Orders for This Table */}
        <OrderTracker tableNumber={tableNumber} orders={tableOrders} />

        {/* 2. Clean Neutral Sticky Search, Source Switch & Filter Chips */}
        <div className="sticky top-[57px] z-30 -mx-4 border-b border-black/[0.05] bg-[#F8F9F7]/92 px-4 py-2.5 backdrop-blur-xl">
          {/* Category Back Bar when inside a category */}
          {selectedCategory !== null && (
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setSearch('');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] bg-white px-3 py-1 text-xs font-semibold text-[#141915] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:bg-[#EDF6E5] hover:text-[#2E5D2C] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Categories
              </button>
              <span className="font-display text-sm font-bold text-[#141915]">
                {selectedCategory}
              </span>
            </div>
          )}

          {/* Row 1: Search + South Indian | Chaat Segmented Control */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8A948D]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  selectedCategory ? `Search ${selectedCategory}...` : 'Search idli, dosa, chaat...'
                }
                className="w-full rounded-full border border-black/[0.07] bg-white py-2 pl-9 pr-8 text-xs font-medium text-[#141915] placeholder:text-[#8A948D] shadow-[0_1px_2px_rgba(0,0,0,0.03)] focus:border-[#2E5D2C]/40 focus:outline-none focus:ring-2 focus:ring-[#2E5D2C]/15 transition"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A948D] hover:text-[#141915] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex shrink-0 items-center rounded-full bg-[#ECEEEB] p-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'id-main', label: 'South Indian' },
                  { id: 'chaat', label: 'Chaat' },
                ] as const
              ).map((opt) => {
                const active = sourceFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSourceFilter(opt.id);
                      setSelectedCategory(null);
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? opt.id === 'chaat'
                          ? 'bg-[#D97706] text-white shadow-xs'
                          : 'bg-white text-[#141915] shadow-xs'
                        : 'text-[#5A655D] hover:text-[#141915]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Clean Quick-Filter Chips OR Category Quick-Switch Strip */}
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {selectedCategory !== null ? (
              categorySummaries.map((cat) => {
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setSearch('');
                    }}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[#1B3B1A] text-white shadow-xs'
                        : 'border border-black/[0.06] bg-white text-[#5A655D] hover:text-[#141915]'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setQuickFilter((f) => (f === 'bestseller' ? null : 'bestseller'))
                  }
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    quickFilter === 'bestseller'
                      ? 'bg-[#1B3B1A] text-white shadow-xs'
                      : 'border border-black/[0.06] bg-white text-[#141915] hover:bg-[#F3F4F2]'
                  }`}
                >
                  <Star
                    className={`h-3 w-3 ${
                      quickFilter === 'bestseller'
                        ? 'fill-white text-white'
                        : 'fill-[#D97706] text-[#D97706]'
                    }`}
                  />
                  Bestseller
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQuickFilter((f) => (f === 'under120' ? null : 'under120'))
                  }
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    quickFilter === 'under120'
                      ? 'bg-[#1B3B1A] text-white shadow-xs'
                      : 'border border-black/[0.06] bg-white text-[#141915] hover:bg-[#F3F4F2]'
                  }`}
                >
                  Under ₹120
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter((f) => (f === 'combos' ? null : 'combos'))}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    quickFilter === 'combos'
                      ? 'bg-[#1B3B1A] text-white shadow-xs'
                      : 'border border-black/[0.06] bg-white text-[#141915] hover:bg-[#F3F4F2]'
                  }`}
                >
                  <Sparkles
                    className={`h-3 w-3 ${
                      quickFilter === 'combos' ? 'text-white' : 'text-[#2E5D2C]'
                    }`}
                  />
                  Combos
                </button>
              </>
            )}
          </div>
        </div>

        {/* 3. Shimmer Skeleton OR Full-Bleed Category Grid OR Dish Cards */}
        {initialLoading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="skeleton aspect-[4/3] rounded-2xl" />
            ))}
          </div>
        ) : showCategoryShowcase ? (
          <CategoryShowcase
            categories={categorySummaries}
            accentSource={sourceFilter}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
          <div className="mt-4 space-y-6">
            {groupedSections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D6DAD4] bg-white p-10 text-center">
                <p className="font-display text-base font-bold text-[#141915]">
                  No dishes match your filter
                </p>
                <p className="mt-1 text-xs text-[#5A655D]">
                  Try clearing your search or exploring all categories.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setQuickFilter(null);
                    setSelectedCategory(null);
                  }}
                  className="mt-4 rounded-full bg-[#2E5D2C] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#1B3B1A] cursor-pointer"
                >
                  Back to Categories
                </button>
              </div>
            ) : (
              groupedSections.map(([category, items]) => (
                <section key={category}>
                  <div className="mb-3 flex items-baseline justify-between px-0.5">
                    <h2 className="font-display text-lg font-bold tracking-tight text-[#141915]">
                      {category}
                    </h2>
                    <span className="text-xs font-medium text-[#5A655D]">
                      {items.length} {items.length === 1 ? 'dish' : 'dishes'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {items.map((item) => (
                      <DishCard
                        key={item.id}
                        item={item}
                        disabled={!shopOpen}
                        qty={getItemTotalQty(item.id)}
                        onAdd={handleAdd}
                        onDecrement={handleDecrementItem}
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

      {/* Non-Blocking Slide-Up Add-on Cheese Pill */}
      {addonPrompt && shopOpen && (
        <div
          className={`animate-sheet-up fixed left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 transition-all ${
            cartCount > 0 ? 'bottom-[86px]' : 'bottom-4'
          }`}
        >
          <div className="flex items-center justify-between gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 shadow-[0_12px_28px_rgba(20,25,21,0.16)]">
            <span className="truncate text-xs font-semibold text-[#141915]">
              Add Cheese to {addonPrompt.item.name}? (+₹{addonPrompt.addon.price})
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleUpgradeWithAddon}
                className="rounded-full bg-[#2E5D2C] px-3 py-1 text-[11px] font-bold text-white transition hover:bg-[#1B3B1A] cursor-pointer"
              >
                + Add
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setAddonPrompt(null)}
                className="rounded-full p-1 text-[#5A655D] transition hover:bg-black/5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Click 2: Sticky Bottom Floating Cart Bar */}
      {cartCount > 0 && shopOpen && (
        <div className="animate-sheet-up fixed bottom-3.5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#1B3B1A] px-4 py-3 text-white shadow-[0_16px_36px_rgba(27,59,26,0.34)] transition hover:bg-[#234822] active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div>
                <p className="tabular-nums text-sm font-bold">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} · ₹{cartSubtotal}
                </p>
                <p className="flex items-center gap-1 text-[10px] font-medium text-white/80">
                  <Award className="h-3 w-3 text-[#FDE68A]" />
                  {amountNeededForLoyalty > 0
                    ? `Add ₹${amountNeededForLoyalty} more for Loyalty Rewards`
                    : 'Loyalty Rewards Unlocked!'}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white px-4 py-2 text-xs font-bold text-[#1B3B1A] shadow-xs">
              View Cart →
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

      {/* Click 3: Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        tableNumber={tableNumber}
        nextTableOrderNo={nextOrderNo}
        guestCount={guestCount}
        items={cart}
        loyaltyMinBill={settings.loyaltyMinBill}
        taxNote={settings.taxNote}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onClear={() => setCart([])}
        onSubmitOrder={handleSubmitOrder}
      />

      {/* Shop Closed Popup Modal */}
      {!shopOpen && closedPopupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]">
          <div className="animate-fade-in w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.24)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EDF6E5] text-[#2E5D2C]">
              <Clock className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-3 text-xl font-bold text-[#141915]">
              Closed · Opens in {durationToOpen}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#5A655D]">
              iD Vadapalani (Nexus Vijaya Mall) serves daily from 10:00 AM to 11:00 PM.
            </p>
            <button
              type="button"
              onClick={() => setClosedPopupOpen(false)}
              className="mt-5 w-full rounded-full bg-[#2E5D2C] py-3 text-xs font-bold text-white shadow-sm transition hover:bg-[#1B3B1A] cursor-pointer"
            >
              Browse Menu
            </button>
          </div>
        </div>
      )}

      {/* Table Booking & Guest Count Modal */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[3px]">
          <div className="animate-fade-in w-full max-w-md rounded-3xl bg-white p-6 shadow-[0_24px_60px_rgba(0,0,0,0.24)]">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#141915]">
                  Table Check-In
                </h2>
                <p className="text-xs text-[#5A655D]">
                  Select your table number &amp; party size
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="rounded-full p-1.5 text-[#5A655D] transition hover:bg-[#F3F4F2] hover:text-[#141915] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                Table Number
              </label>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {tables.map((t) => {
                  const selected = t.number === tableNumber;
                  return (
                    <button
                      key={t.number}
                      type="button"
                      onClick={() => setTableNumber(t.number)}
                      className={`rounded-xl border py-2.5 text-xs font-bold transition cursor-pointer ${
                        selected
                          ? 'border-[#1B3B1A] bg-[#1B3B1A] text-white shadow-xs'
                          : 'border-black/[0.06] bg-[#F8F9F7] text-[#141915] hover:border-[#2E5D2C]/40 hover:bg-[#EDF6E5]'
                      }`}
                    >
                      T-{t.number}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                <Users className="h-3.5 w-3.5" />
                Guests
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGuestCount(n)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-bold transition cursor-pointer ${
                      guestCount === n
                        ? 'border-[#1B3B1A] bg-[#1B3B1A] text-white'
                        : 'border-black/[0.06] bg-[#F8F9F7] text-[#141915] hover:bg-[#EDF6E5]'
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
              className="mt-6 w-full rounded-full bg-[#2E5D2C] py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(46,93,44,0.25)] transition hover:bg-[#1B3B1A] cursor-pointer"
            >
              Start Ordering · Table {tableNumber} ({guestCount}{' '}
              {guestCount === 1 ? 'Guest' : 'Guests'})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
