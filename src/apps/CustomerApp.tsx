import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Clock,
  HelpCircle,
  Minus,
  Plus,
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
  withDishImageVersion,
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
import { NavigationGuideModal } from '../components/customer/NavigationGuideModal';
import { OrderStepGuide } from '../components/customer/OrderStepGuide';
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
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() =>
    MENU_ITEMS.map((item) => ({ ...item, image: withDishImageVersion(item.image) }))
  );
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
  const [guideOpen, setGuideOpen] = useState(false);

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
    const map: Record<string, string> = {};
    for (const [key, val] of Object.entries(CATEGORY_COVER_IMAGES)) {
      map[key] = withDishImageVersion(val);
    }
    for (const c of menuCategories) {
      if (c.coverImage) {
        map[c.name] = withDishImageVersion(c.coverImage);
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

  const signatureItems = useMemo(
    () => sourceScopedItems.filter((it) => it.isSignature).slice(0, 8),
    [sourceScopedItems]
  );

  const nextCategoryName = useMemo(() => {
    if (selectedCategory === null || categorySummaries.length <= 1) return null;
    const idx = categorySummaries.findIndex((c) => c.name === selectedCategory);
    if (idx === -1) return null;
    return categorySummaries[(idx + 1) % categorySummaries.length]?.name ?? null;
  }, [selectedCategory, categorySummaries]);

  return (
    <div className="min-h-screen bg-[#FAF7F2] pb-32">
      {toast && (
        <div className="animate-fade-in fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full bg-[#12261A] px-4 py-2 text-xs font-semibold text-[#FAF7F2] shadow-xl ring-1 ring-[#D4A853]/30">
          {toast}
        </div>
      )}

      {/* 1. Frosted Warm Ivory Hospitality Header (exact 60px height) */}
      <header className="sticky top-0 z-40 border-b border-[#12261A]/[0.07] bg-[#FAF7F2]/92 backdrop-blur-xl">
        <div className="mx-auto flex h-[60px] max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-xl bg-[#12261A] px-1.5 shadow-xs ring-1 ring-[#B5883B]/45">
              <img
                src="/images/id-logo-white.png?v=2"
                alt={settings.name}
                className="h-5 w-auto object-contain"
              />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display truncate text-[17px] font-semibold tracking-[-0.02em] text-[#181A17]">
                  iD Vadapalani
                </span>
                <span
                  title="100% Pure Veg"
                  className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-[#1E4428]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#1E4428]" />
                </span>
              </div>
              <p className="truncate text-[10.5px] font-medium text-[#635E55]">
                Pure Veg · Nexus Vijaya Mall
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              aria-label="How to order guide"
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#E7D4AD] bg-[#F9F2E3] px-2.5 py-1.5 text-[11px] font-bold text-[#8B6422] transition hover:border-[#B5883B] hover:bg-[#F3E5C8] cursor-pointer sm:px-3"
            >
              <HelpCircle className="h-3.5 w-3.5 text-[#B5883B]" />
              <span className="hidden sm:inline">Guide</span>
            </button>
            <button
              type="button"
              onClick={() => setBookingModalOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#12261A]/12 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#12261A] shadow-[0_1px_3px_rgba(18,38,26,0.06)] transition hover:border-[#B5883B]/55 hover:bg-[#F9F2E3]/55 cursor-pointer"
            >
              <UtensilsCrossed className="h-3.5 w-3.5 text-[#B5883B]" />
              <span>
                Table {tableNumber} · {guestCount} Guests
              </span>
            </button>
          </div>
        </div>

        {/* Polite Shop-Closed Banner */}
        {!shopOpen && (
          <button
            type="button"
            onClick={() => setClosedPopupOpen(true)}
            className="flex w-full items-center justify-center gap-2 border-t border-[#E7D4AD] bg-[#F9F2E3] px-4 py-1.5 text-[11px] font-semibold text-[#8B6422] cursor-pointer"
          >
            <Clock className="h-3.5 w-3.5 text-[#B5883B]" />
            <span>
              Closed · Opens in {durationToOpen} (10:00 AM – 11:00 PM) — Browse menu below
            </span>
          </button>
        )}
      </header>

      {/* Full-Bleed Edge-to-Edge Cinematic Editorial Hero Section */}
      {showCategoryShowcase && !initialLoading && (
        <>
          <section className="animate-fade-in relative min-h-[340px] w-full overflow-hidden bg-[#0E1D14] sm:min-h-[410px]">
            <img
              src="/images/hero-banner.jpg"
              alt="iD Vadapalani South Indian culinary spread"
              className="absolute inset-0 h-full w-full object-cover object-center sm:object-right"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B1710]/94 via-[#0B1710]/70 to-[#0B1710]/15" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1710]/70 via-transparent to-transparent" />

            <div className="relative z-10 mx-auto flex h-full min-h-[340px] max-w-5xl flex-col justify-between px-4 py-8 sm:min-h-[410px] sm:px-6 sm:py-11">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-[#0E1D14]/70 px-3 py-1 text-[11px] font-semibold text-[#FAF7F2] ring-1 ring-white/15 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
                  {shopOpen ? 'Kitchen Open · 10 AM – 11 PM' : `Opens in ${durationToOpen}`}
                </div>
              </div>

              <div className="my-6 max-w-xl">
                <div className="inline-flex items-center gap-2.5">
                  <span className="h-px w-7 bg-[#D4A853]" />
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.22em] text-[#DFBE78]">
                    Nexus Vijaya Mall · Chennai
                  </span>
                </div>
                <h1 className="font-display mt-3 text-[42px] font-semibold leading-[1.02] tracking-[-0.02em] text-[#FAF7F2] sm:text-[56px]">
                  Everyday{' '}
                  <span className="font-normal italic text-[#E5C57B]">Soulfull</span>
                </h1>
                <p className="mt-3 max-w-md text-[13px] leading-relaxed text-[#E5DEC9]/88 sm:text-sm">
                  Heritage South Indian tiffins &amp; Chaat by iD — prepared fresh to order for Table{' '}
                  {tableNumber}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById('menu-controls')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-[#FAF7F2] px-5 py-2.5 text-xs font-bold text-[#12261A] shadow-[0_8px_24px_rgba(0,0,0,0.22)] transition hover:bg-white cursor-pointer"
                >
                  <span>Start Ordering</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#B5883B]" />
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#B5883B]/18 px-3.5 py-2 text-[11px] font-semibold text-[#F6DFAC] ring-1 ring-[#D4A853]/45 backdrop-blur-md">
                  <Award className="h-3.5 w-3.5 text-[#E5C57B]" />
                  Loyalty Rewards on bills &gt; ₹{settings.loyaltyMinBill}
                </div>
              </div>
            </div>
          </section>

          {/* Architectural Heritage Trust Strip */}
          <div className="border-b border-[#12261A]/[0.07] bg-white/85">
            <div className="mx-auto grid max-w-5xl grid-cols-2 divide-x divide-y divide-[#12261A]/[0.06] sm:grid-cols-4 sm:divide-y-0">
              {[
                { label: '100% Pure Vegetarian', sub: 'Dedicated veg kitchen' },
                { label: 'Freshly Ground Batters', sub: 'Fermented daily in-house' },
                { label: 'Prepared to Order', sub: 'Hot off the tawa' },
                { label: 'Direct Table Service', sub: `Serving Table ${tableNumber}` },
              ].map((pillar) => (
                <div key={pillar.label} className="px-4 py-3.5 text-center sm:px-5">
                  <p className="text-[11.5px] font-bold tracking-[-0.01em] text-[#181A17]">
                    {pillar.label}
                  </p>
                  <p className="mt-0.5 text-[10.5px] font-medium text-[#635E55]">{pillar.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-6">
        {/* Live Orders for This Table */}
        <OrderTracker tableNumber={tableNumber} orders={tableOrders} />

        {/* Live 3-Step Interactive Ordering Guide */}
        <OrderStepGuide
          tableNumber={tableNumber}
          guestCount={guestCount}
          selectedCategory={selectedCategory}
          cartCount={cartCount}
          cartSubtotal={cartSubtotal}
          activeOrderCount={tableOrders.length}
          shopOpen={shopOpen}
          onOpenTableModal={() => setBookingModalOpen(true)}
          onGoToMenu={() =>
            document
              .getElementById('menu-controls')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
          onOpenCart={() => setCartOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
        />

        {/* 2. Warm Frosted Ivory Sticky Search, Source Switch & Filter Chips */}
        <div
          id="menu-controls"
          className="sticky top-[60px] z-30 -mx-4 scroll-mt-[60px] border-b border-[#12261A]/[0.07] bg-[#FAF7F2]/95 px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6"
        >
          {/* Category Back Bar when inside a category */}
          {selectedCategory !== null && (
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setSearch('');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#12261A]/12 bg-white px-3.5 py-1 text-xs font-semibold text-[#12261A] shadow-[0_1px_2px_rgba(18,38,26,0.04)] transition hover:border-[#B5883B]/50 hover:bg-[#F9F2E3]/70 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Courses
              </button>
              <span className="font-display text-lg font-semibold tracking-[-0.015em] text-[#181A17]">
                {selectedCategory}
              </span>
            </div>
          )}

          {/* Row 1: Search + South Indian | Chaat Segmented Control */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#928B7E]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  selectedCategory ? `Search ${selectedCategory}...` : 'Search idli, dosa, chaat...'
                }
                className="w-full rounded-full border border-[#12261A]/10 bg-white py-2.5 pl-9 pr-8 text-xs font-medium text-[#181A17] placeholder:text-[#928B7E] shadow-[0_1px_2px_rgba(18,38,26,0.04)] focus:border-[#B5883B]/60 focus:outline-none focus:ring-2 focus:ring-[#B5883B]/15 transition"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#928B7E] hover:text-[#181A17] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex shrink-0 items-center rounded-full bg-[#EDE6D8] p-0.5">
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
                    className={`rounded-full px-3.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? opt.id === 'chaat'
                          ? 'bg-[#B45309] text-white shadow-xs'
                          : 'bg-white text-[#12261A] shadow-xs'
                        : 'text-[#635E55] hover:text-[#181A17]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Clean Quick-Filter Chips OR Category Quick-Switch Strip */}
          <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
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
                        ? 'bg-[#12261A] text-[#FAF7F2] shadow-xs'
                        : 'border border-[#12261A]/10 bg-white text-[#635E55] hover:text-[#181A17]'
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
                      ? 'bg-[#12261A] text-[#FAF7F2] shadow-xs'
                      : 'border border-[#12261A]/10 bg-white text-[#181A17] hover:bg-[#F2ECE1]'
                  }`}
                >
                  <Star
                    className={`h-3 w-3 ${
                      quickFilter === 'bestseller'
                        ? 'fill-[#D4A853] text-[#D4A853]'
                        : 'fill-[#B5883B] text-[#B5883B]'
                    }`}
                  />
                  Signature
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQuickFilter((f) => (f === 'under120' ? null : 'under120'))
                  }
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    quickFilter === 'under120'
                      ? 'bg-[#12261A] text-[#FAF7F2] shadow-xs'
                      : 'border border-[#12261A]/10 bg-white text-[#181A17] hover:bg-[#F2ECE1]'
                  }`}
                >
                  Under ₹120
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter((f) => (f === 'combos' ? null : 'combos'))}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    quickFilter === 'combos'
                      ? 'bg-[#12261A] text-[#FAF7F2] shadow-xs'
                      : 'border border-[#12261A]/10 bg-white text-[#181A17] hover:bg-[#F2ECE1]'
                  }`}
                >
                  <Sparkles
                    className={`h-3 w-3 ${
                      quickFilter === 'combos' ? 'text-[#D4A853]' : 'text-[#1E4428]'
                    }`}
                  />
                  Combos
                </button>
              </>
            )}
          </div>
        </div>

        {/* 3. Shimmer Skeleton OR Chef's Signatures + Category Grid OR Dish Cards */}
        {initialLoading ? (
          <div className="mt-6 space-y-5">
            <div className="skeleton h-52 rounded-3xl" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="skeleton aspect-[4/3] rounded-2xl" />
              ))}
            </div>
          </div>
        ) : showCategoryShowcase ? (
          <>
            {/* Upgraded Gallery-Grade Chef's Signatures Carousel */}
            {signatureItems.length > 0 && (
              <section className="mt-6">
                <div className="mb-3.5 flex items-end justify-between px-0.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#9A712B]">
                      House Favorites
                    </p>
                    <h2 className="font-display mt-0.5 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#181A17]">
                      Chef&apos;s Signatures
                    </h2>
                  </div>
                  <span className="text-xs font-medium tabular-nums text-[#635E55]">
                    {signatureItems.length} curated
                  </span>
                </div>

                <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6">
                  {signatureItems.map((item) => {
                    const qty = getItemTotalQty(item.id);
                    return (
                      <article
                        key={item.id}
                        className="surface-card surface-card-interactive group w-[252px] shrink-0 snap-start overflow-hidden rounded-2xl sm:w-[276px]"
                      >
                        <div className="relative aspect-[5/4] w-full overflow-hidden bg-[#F2ECE1]">
                          <button
                            type="button"
                            onClick={() => setInspectItem(item)}
                            className="block h-full w-full cursor-pointer"
                          >
                            <img
                              src={withDishImageVersion(item.image)}
                              alt={item.name}
                              loading="lazy"
                              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                            />
                          </button>
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1710]/40 via-transparent to-transparent" />
                          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-[#12261A]/85 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#E8CA82] ring-1 ring-[#D4A853]/40 backdrop-blur-sm">
                            <Star className="h-2.5 w-2.5 fill-[#D4A853] text-[#D4A853]" />
                            Signature
                          </span>
                        </div>

                        <div className="p-4">
                          <div className="flex items-center gap-1.5">
                            <span
                              title="100% Pure Vegetarian"
                              className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-[#1E4428]"
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-[#1E4428]" />
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectItem(item)}
                              className="line-clamp-1 text-left text-[15px] font-bold leading-snug tracking-[-0.015em] text-[#181A17] transition hover:text-[#1E4428] cursor-pointer"
                            >
                              {item.name}
                            </button>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <span className="tabular-nums text-[15px] font-bold text-[#12261A]">
                              ₹{item.price}
                            </span>

                            {!shopOpen ? (
                              <button
                                type="button"
                                disabled
                                className="rounded-full border border-[#E7DFD1] bg-[#F2ECE1] px-3 py-1 text-[11px] font-semibold text-[#928B7E] cursor-not-allowed"
                              >
                                Add
                              </button>
                            ) : qty === 0 ? (
                              <button
                                type="button"
                                onClick={() => handleAdd(item, [])}
                                className="rounded-full border border-[#12261A]/15 bg-[#FAF7F2] px-3.5 py-1 text-[11px] font-bold text-[#12261A] transition hover:border-[#12261A] hover:bg-[#12261A] hover:text-[#FAF7F2] cursor-pointer"
                              >
                                + Add
                              </button>
                            ) : (
                              <div className="inline-flex items-center rounded-full bg-[#12261A] text-[#FAF7F2] shadow-xs">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() => handleDecrementItem(item)}
                                  className="rounded-l-full px-2 py-1 transition hover:bg-white/10 cursor-pointer"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="tabular-nums min-w-[18px] text-center text-[11px] font-bold">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() => handleAdd(item, [])}
                                  className="rounded-r-full px-2 py-1 transition hover:bg-white/10 cursor-pointer"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            <CategoryShowcase
              categories={categorySummaries}
              accentSource={sourceFilter}
              onSelectCategory={(cat) => {
                setSelectedCategory(cat);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </>
        ) : (
          <div className="mt-6 space-y-7">
            {groupedSections.length === 0 ? (
              <div className="surface-card rounded-2xl p-12 text-center">
                <p className="font-display text-2xl font-semibold text-[#181A17]">
                  No dishes match your filter
                </p>
                <p className="mt-1.5 text-xs text-[#635E55]">
                  Try clearing your search or exploring all categories.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setQuickFilter(null);
                    setSelectedCategory(null);
                  }}
                  className="mt-5 rounded-full bg-[#12261A] px-5 py-2.5 text-xs font-semibold text-[#FAF7F2] transition hover:bg-[#1E4428] cursor-pointer"
                >
                  Back to All Courses
                </button>
              </div>
            ) : (
              <>
                {groupedSections.map(([category, items]) => (
                  <section key={category}>
                    <div className="mb-3.5 flex items-baseline justify-between border-b border-[#12261A]/[0.08] pb-2 px-0.5">
                      <h2 className="font-display text-[26px] font-semibold tracking-[-0.02em] text-[#181A17]">
                        {category}
                      </h2>
                      <span className="text-xs font-medium tabular-nums text-[#635E55]">
                        {items.length} {items.length === 1 ? 'dish' : 'dishes'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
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
                ))}

                {/* Category Footer Next-Screen Navigation Bar */}
                {selectedCategory !== null && (
                  <div className="surface-card flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setSearch('');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#12261A]/12 bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#181A17] transition hover:bg-[#EDE6D8] cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>All Courses</span>
                    </button>

                    <div className="flex flex-wrap items-center gap-2">
                      {nextCategoryName && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCategory(nextCategoryName);
                            setSearch('');
                            document
                              .getElementById('menu-controls')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E7D4AD] bg-[#F9F2E3] px-4 py-2 text-xs font-bold text-[#8B6422] transition hover:border-[#B5883B] hover:bg-[#F3E5C8] cursor-pointer"
                        >
                          <span>Next: {nextCategoryName}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {cartCount > 0 && shopOpen && (
                        <button
                          type="button"
                          onClick={() => setCartOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#12261A] px-4 py-2 text-xs font-bold text-[#FAF7F2] shadow-sm ring-1 ring-[#B5883B]/40 transition hover:bg-[#1E4428] cursor-pointer"
                        >
                          <span>Book Order ({cartCount})</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#E5C57B]" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Refined Deep Heritage Pine Hospitality Footer */}
      <footer className="pine-luxury-surface mt-16 border-t border-[#1F3A29] text-[#FAF7F2]">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-6 px-4 py-10 text-center sm:flex-row sm:px-6 sm:text-left">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-14 shrink-0 items-center justify-center rounded-xl bg-white/10 px-2 ring-1 ring-[#D4A853]/40">
              <img
                src="/images/id-logo-white.png?v=2"
                alt="iD Vadapalani"
                className="h-6 w-auto object-contain"
              />
            </span>
            <div>
              <p className="font-display text-xl font-semibold tracking-[-0.015em] text-[#FAF7F2]">
                iD Vadapalani · Everyday Soulfull
              </p>
              <p className="mt-0.5 text-xs text-[#C7D3C9]/80">
                Nexus Vijaya Mall, Chennai · Daily 10:00 AM – 11:00 PM · 100% Pure Vegetarian
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-semibold text-[#C7D3C9]/75">
            <a href="/manager" className="transition hover:text-[#E5C57B]">
              Manager POS
            </a>
            <span className="text-white/20">·</span>
            <a href="/owner" className="transition hover:text-[#E5C57B]">
              Owner Suite
            </a>
          </div>
        </div>
      </footer>

      {/* Non-Blocking Slide-Up Add-on Cheese Pill */}
      {addonPrompt && shopOpen && (
        <div
          className={`animate-sheet-up fixed left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 transition-all ${
            cartCount > 0 ? 'bottom-[86px]' : 'bottom-4'
          }`}
        >
          <div className="flex items-center justify-between gap-2 rounded-full border border-[#E7DFD1] bg-white px-4 py-2 shadow-[0_12px_28px_rgba(18,38,26,0.16)]">
            <span className="truncate text-xs font-semibold text-[#1A1A18]">
              Add Cheese to {addonPrompt.item.name}? (+₹{addonPrompt.addon.price})
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleUpgradeWithAddon}
                className="rounded-full bg-[#12261A] px-3 py-1 text-[11px] font-bold text-[#FAF7F2] transition hover:bg-[#1E4428] cursor-pointer"
              >
                + Add
              </button>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setAddonPrompt(null)}
                className="rounded-full p-1 text-[#635E55] transition hover:bg-[#F2ECE1] cursor-pointer"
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
            className="flex w-full items-center justify-between rounded-2xl bg-[#12261A] px-4 py-3 text-[#FAF7F2] shadow-[0_18px_40px_rgba(18,38,26,0.34)] ring-1 ring-[#B5883B]/45 transition hover:bg-[#183322] active:scale-[0.99] cursor-pointer"
          >
            <div className="flex items-center gap-3 text-left">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-[#D4A853]/30">
                <ShoppingBag className="h-4 w-4 text-[#E5C57B]" />
              </div>
              <div>
                <p className="tabular-nums text-sm font-bold">
                  {cartCount} {cartCount === 1 ? 'item' : 'items'} · ₹{cartSubtotal}
                </p>
                <p className="flex items-center gap-1 text-[10px] font-medium text-[#E6DFD1]/85">
                  <Award className="h-3 w-3 text-[#E5C57B]" />
                  {amountNeededForLoyalty > 0
                    ? `Add ₹${amountNeededForLoyalty} more for Loyalty Rewards`
                    : 'Tap to review & send order to kitchen'}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-4 py-2 text-xs font-bold text-[#12261A] shadow-xs">
              <span>Book Order</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#B5883B]" />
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
        onAddAndBook={(item, addons) => {
          handleAdd(item, addons);
          setCartOpen(true);
        }}
      />

      {/* Interactive 4-Step Customer Navigation Guide */}
      <NavigationGuideModal
        open={guideOpen}
        tableNumber={tableNumber}
        onClose={() => setGuideOpen(false)}
        onStartOrdering={() => {
          setGuideOpen(false);
          document
            .getElementById('menu-controls')
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1A12]/60 p-4 backdrop-blur-[4px]">
          <div className="animate-fade-in w-full max-w-sm rounded-3xl border border-[#E7DFD1] bg-[#FAF7F2] p-6 text-center shadow-[0_24px_60px_rgba(18,38,26,0.28)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F9F2E3] text-[#B5883B] ring-1 ring-[#E7D4AD]">
              <Clock className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-3 text-2xl font-bold text-[#1A1A18]">
              Closed · Opens in {durationToOpen}
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#635E55]">
              iD Vadapalani (Nexus Vijaya Mall) serves daily from 10:00 AM to 11:00 PM.
            </p>
            <button
              type="button"
              onClick={() => setClosedPopupOpen(false)}
              className="mt-5 w-full rounded-full bg-[#12261A] py-3 text-xs font-bold text-[#FAF7F2] shadow-sm transition hover:bg-[#1E4428] cursor-pointer"
            >
              Browse Menu
            </button>
          </div>
        </div>
      )}

      {/* Table Booking & Guest Count Modal */}
      {bookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1A12]/60 p-4 backdrop-blur-[4px]">
          <div className="animate-fade-in w-full max-w-md rounded-3xl border border-[#E7DFD1] bg-[#FAF7F2] p-6 shadow-[0_24px_60px_rgba(18,38,26,0.28)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9A712B]">
                  Welcome Guest
                </p>
                <h2 className="font-display text-2xl font-bold text-[#1A1A18]">
                  Table Check-In
                </h2>
                <p className="text-xs text-[#635E55]">
                  Select your table number &amp; party size
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingModalOpen(false)}
                className="rounded-full p-1.5 text-[#635E55] transition hover:bg-[#EDE6D8] hover:text-[#1A1A18] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#635E55]">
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
                          ? 'border-[#12261A] bg-[#12261A] text-[#FAF7F2] shadow-xs ring-1 ring-[#D4A853]/35'
                          : 'border-[#E2D8C8] bg-white text-[#1A1A18] hover:border-[#B5883B]/55 hover:bg-[#F9F2E3]/60'
                      }`}
                    >
                      T-{t.number}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5">
              <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#635E55]">
                <Users className="h-3.5 w-3.5 text-[#B5883B]" />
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
                        ? 'border-[#12261A] bg-[#12261A] text-[#FAF7F2]'
                        : 'border-[#E2D8C8] bg-white text-[#1A1A18] hover:bg-[#F9F2E3]/70'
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
              className="mt-6 w-full rounded-full bg-[#12261A] py-3.5 text-sm font-bold text-[#FAF7F2] shadow-[0_8px_22px_rgba(18,38,26,0.28)] ring-1 ring-[#B5883B]/35 transition hover:bg-[#1E4428] cursor-pointer"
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
