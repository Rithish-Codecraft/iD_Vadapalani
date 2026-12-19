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
      const [cfg, tbls, catalog] = await Promise.all([
        fetchRestaurantSettings(),
        fetchTables(),
        fetchMenuCatalog(),
      ]);
      setSettings(cfg);
      setTables(tbls);
      setMenuItems(catalog.items);
      setMenuCategories(catalog.categories);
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
    <div className="min-h-screen bg-[#F3FBE6] pb-32">
      {toast && (
        <div className="fixed left-1/2 top-14 z-50 -translate-x-1/2 rounded-full bg-[#1B3B1A] px-4 py-1.5 text-xs font-bold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* 1. Signature Deep Botanical Green Single-Row Header */}
      <header className="sticky top-0 z-40 border-b border-[#1B3B1A]/20 bg-gradient-to-r from-[#1B3B1A] to-[#2E5D2C] text-white shadow-sm backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 px-1.5 ring-1 ring-white/20">
              <img
                src="/images/id-logo-white.png?v=2"
                alt={settings.name}
                className="h-5 w-auto object-contain"
              />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display truncate text-base font-bold tracking-tight text-white">
                  Vadapalani
                </span>
                <span
                  title="100% Pure Veg"
                  className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-white/80"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#8FCF6A]" />
                </span>
              </div>
              <p className="truncate text-[10px] font-medium text-[#C7E9A5]">
                Nexus Vijaya Mall · Pure Veg
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setBookingModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#1B3B1A] shadow-sm hover:bg-[#F3FBE6] transition cursor-pointer"
          >
            <UtensilsCrossed className="h-3.5 w-3.5 text-[#2E5D2C]" />
            <span>
              Table {tableNumber} · {guestCount}G
            </span>
          </button>
        </div>

        {/* Single Polite Shop-Closed Banner */}
        {!shopOpen && (
          <button
            type="button"
            onClick={() => setClosedPopupOpen(true)}
            className="flex w-full items-center justify-center gap-2 border-t border-[#FDE68A] bg-[#FEF3C7] px-4 py-1.5 text-[11px] font-bold text-[#92400E] cursor-pointer"
          >
            <Clock className="h-3.5 w-3.5 text-[#D97706]" />
            <span>
              Closed - Open in {durationToOpen} · Kitchen opens at 10:00 AM — Browse menu below
            </span>
          </button>
        )}
      </header>

      <div className="mx-auto max-w-5xl px-4 pt-3">
        {/* Live Orders for This Table */}
        <OrderTracker tableNumber={tableNumber} orders={tableOrders} />

        {/* 2. Consolidated Smart Search, South Indian | Chaat Switch & Quick Filters */}
        <div className="sticky top-[54px] z-30 -mx-4 border-b border-[#C7E9A5] bg-[#F3FBE6]/95 px-4 py-2.5 backdrop-blur-md">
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
                className="inline-flex items-center gap-1.5 rounded-full border border-[#C7E9A5] bg-white px-3 py-1 text-xs font-bold text-[#2E5D2C] shadow-sm hover:bg-[#2E5D2C] hover:text-white transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Categories
              </button>
              <span className="font-display text-sm font-bold text-[#1B3B1A]">
                {selectedCategory}
              </span>
            </div>
          )}

          {/* Row 1: Search + South Indian | Chaat Toggle Switch */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#1B3B1A]/70" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  selectedCategory ? `Search ${selectedCategory}...` : 'Search idli, dosa, chaat...'
                }
                className="w-full rounded-full border border-[#C7E9A5] bg-white py-2 pl-8 pr-7 text-xs font-medium text-[#1B3B1A] placeholder:text-[#1B3B1A]/60 focus:border-[#5B8F43] focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#1B3B1A]/70 hover:text-[#1B3B1A] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex shrink-0 items-center rounded-full border border-[#C7E9A5] bg-white p-0.5 shadow-xs">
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
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? opt.id === 'chaat'
                          ? 'bg-[#D97706] text-white'
                          : 'bg-[#2E5D2C] text-white'
                        : 'text-[#2E5D2C] hover:text-[#1B3B1A]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: One-Tap Quick-Filter Chips OR Category Quick-Switch Strip */}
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
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                      active
                        ? 'bg-[#2E5D2C] text-white'
                        : 'border border-[#C7E9A5] bg-white text-[#2E5D2C] hover:border-[#5B8F43]'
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
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    quickFilter === 'bestseller'
                      ? 'bg-[#2E5D2C] text-white'
                      : 'border border-[#C7E9A5] bg-white text-[#1B3B1A] hover:border-[#5B8F43]'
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
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    quickFilter === 'under120'
                      ? 'bg-[#2E5D2C] text-white'
                      : 'border border-[#C7E9A5] bg-white text-[#1B3B1A] hover:border-[#5B8F43]'
                  }`}
                >
                  Under ₹120
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter((f) => (f === 'combos' ? null : 'combos'))}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition cursor-pointer ${
                    quickFilter === 'combos'
                      ? 'bg-[#2E5D2C] text-white'
                      : 'border border-[#C7E9A5] bg-white text-[#1B3B1A] hover:border-[#5B8F43]'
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

        {/* 3. Category-First Showcase OR Compact Horizontal Dish Cards */}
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
          <div className="mt-4 space-y-6">
            {groupedSections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#5B8F43]/40 bg-white p-8 text-center">
                <p className="font-display text-base font-bold text-[#1B3B1A]">
                  No dishes match your filter
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setQuickFilter(null);
                    setSelectedCategory(null);
                  }}
                  className="mt-3 rounded-full bg-[#2E5D2C] px-4 py-2 text-xs font-bold text-white hover:bg-[#1B3B1A] cursor-pointer"
                >
                  Back to Categories
                </button>
              </div>
            ) : (
              groupedSections.map(([category, items]) => (
                <section key={category}>
                  <div className="mb-2.5 flex items-baseline justify-between">
                    <h2 className="font-display text-lg font-bold text-[#1B3B1A]">{category}</h2>
                    <span className="text-[11px] font-bold text-[#2E5D2C]">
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
          className={`fixed left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 transition-all ${
            cartCount > 0 ? 'bottom-[82px]' : 'bottom-4'
          }`}
        >
          <div className="flex items-center justify-between gap-2 rounded-full border border-[#5B8F43]/40 bg-[#F3FBE6] px-4 py-2 shadow-lg">
            <span className="truncate text-xs font-bold text-[#1B3B1A]">
              Add Cheese to {addonPrompt.item.name}? (+₹{addonPrompt.addon.price})
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleUpgradeWithAddon}
                className="rounded-full bg-[#2E5D2C] px-3 py-1 text-[11px] font-extrabold text-white hover:bg-[#1B3B1A] cursor-pointer"
              >
                + Add
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setAddonPrompt(null)}
                className="rounded-full p-1 text-[#2E5D2C] hover:bg-[#C7E9A5]lack/5 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Click 2: Sticky Bottom Floating Cart Bar */}
      {cartCount > 0 && shopOpen && (
        <div className="fixed bottom-3 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#1B3B1A] px-4 py-3 text-white shadow-xl shadow-[#1B3B1A]/30 transition hover:bg-[#1B3B1A] cursor-pointer"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div>
                <p className="tabular-nums text-sm font-extrabold">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} · ₹{cartSubtotal}
                </p>
                <p className="flex items-center gap-1 text-[10px] font-medium text-[#F3FBE6]">
                  <Award className="h-3 w-3 text-[#FDE68A]" />
                  {amountNeededForLoyalty > 0
                    ? `Add ₹${amountNeededForLoyalty} more for Loyalty Rewards`
                    : 'Loyalty Rewards Unlocked!'}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#1B3B1A] shadow-sm">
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3FBE6] text-[#2E5D2C]">
              <Clock className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-3 text-xl font-bold text-[#1B3B1A]">
              Closed - Open in {durationToOpen}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#2E5D2C]">
              iD Vadapalani (Nexus Vijaya Mall) serves daily from 10:00 AM to 11:00 PM.
            </p>
            <button
              type="button"
              onClick={() => setClosedPopupOpen(false)}
              className="mt-5 w-full rounded-full bg-[#2E5D2C] py-3 text-xs font-bold text-white shadow-md hover:bg-[#1B3B1A] cursor-pointer"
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
                <h2 className="font-display text-xl font-bold text-[#1B3B1A]">
                  iD Vadapalani · Table Check-In
                </h2>
                <p className="text-xs text-[#2E5D2C]">
                  Select your table number &amp; party size
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="rounded-full p-1.5 text-[#2E5D2C] hover:bg-[#F3FBE6] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-bold uppercase tracking-wide text-[#2E5D2C]">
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
                      className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                        selected
                          ? 'border-[#2E5D2C] bg-[#2E5D2C] text-white shadow-sm'
                          : 'border-[#C7E9A5] bg-[#F3FBE6] text-[#1B3B1A] hover:border-[#5B8F43]'
                      }`}
                    >
                      T-{t.number}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#2E5D2C]">
                <Users className="h-3.5 w-3.5" />
                Guests
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGuestCount(n)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      guestCount === n
                        ? 'border-[#2E5D2C] bg-[#2E5D2C] text-white'
                        : 'border-[#C7E9A5] bg-[#F3FBE6] text-[#1B3B1A]'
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
              className="mt-6 w-full rounded-full bg-[#2E5D2C] py-3 text-sm font-extrabold text-white shadow-lg hover:bg-[#1B3B1A] cursor-pointer"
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
