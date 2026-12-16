import { useMemo, useState } from 'react';
import {
  Award,
  Clock,
  Info,
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { LOYALTY_PROGRAM } from '../data/loyaltyData';
import { isItemAvailableAt, MENU_ITEMS, MENU_META } from '../data/menuData';
import { TABLES } from '../data/tablesData';
import { createOrder } from '../services/orderService';
import type { CartItem, LoyaltyInfo, MenuAddon, MenuItem, MenuSource } from '../types';
import { CartDrawer } from './CartDrawer';
import { MenuItemCard } from './MenuItemCard';
import { OrderTracker } from './OrderTracker';

interface CustomerViewProps {
  tableNumber: string;
  onChangeTable: (tableNo: string) => void;
}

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

export function CustomerView({ tableNumber, onChangeTable }: CustomerViewProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | MenuSource>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [timePreset, setTimePreset] = useState<TimePreset>('live');
  const [hideUnavailable, setHideUnavailable] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [loyaltyModalOpen, setLoyaltyModalOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [activeOrderIds, setActiveOrderIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem(`id_orders_table_${tableNumber}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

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
    for (const item of sourceScopedItems) {
      seen.add(item.category);
    }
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

  const idMainCount = useMemo(
    () => MENU_ITEMS.filter((i) => i.source === 'id-main').length,
    []
  );
  const chaatCount = useMemo(
    () => MENU_ITEMS.filter((i) => i.source === 'chaat').length,
    []
  );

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
        quantity: c.quantity,
        unitPrice,
        addons: c.selectedAddons.map((a) => a.name),
        lineTotal: unitPrice * c.quantity,
      };
    });

    const created = await createOrder({
      tableNumber,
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
      // Ignore storage failures
    }

    setCart([]);
    setCartOpen(false);
    setToast(`Order ${created.id} sent to iD Vadapalani kitchen!`);
    window.setTimeout(() => setToast(''), 4500);
  };

  const currentTable = TABLES.find((t) => t.number === tableNumber);

  return (
    <div className="mx-auto max-w-4xl px-4 pb-28 pt-4">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full bg-[#1E5631] px-4 py-2 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      {/* Restaurant Header Card */}
      <header className="rounded-3xl border border-[#E8DFD1] bg-gradient-to-br from-white via-[#FFFDF9] to-[#F7EFE2] p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1E5631]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1E5631]">
              <span className="h-2 w-2 rounded-full bg-[#1E5631]" />
              100% Pure Vegetarian · Live Table Menu
            </div>
            <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#8B261D] sm:text-3xl">
              {MENU_META.name}
            </h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-[#6E5F53]">
              <MapPin className="h-3.5 w-3.5 text-[#8B261D]" />
              {MENU_META.tagline}
            </p>
          </div>

          {/* Active Table Switcher */}
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-2 rounded-2xl border border-[#8B261D]/25 bg-[#8B261D] px-3.5 py-2 text-white shadow-sm">
              <UtensilsCrossed className="h-4 w-4 shrink-0" />
              <select
                aria-label="Select Table"
                value={tableNumber}
                onChange={(e) => onChangeTable(e.target.value)}
                className="bg-transparent text-sm font-bold text-white focus:outline-none cursor-pointer"
              >
                {TABLES.map((t) => (
                  <option key={t.number} value={t.number} className="text-[#231915]">
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-[11px] font-medium text-[#6E5F53]">
              {currentTable?.zone ?? 'Main Dining'} · QR Dining
            </span>
          </div>
        </div>

        {/* Loyalty + Demo Time Switcher Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8DFD1]/80 pt-3">
          <button
            type="button"
            onClick={() => setLoyaltyModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition cursor-pointer"
          >
            <Award className="h-3.5 w-3.5 text-[#D97706]" />
            iD Loyalty: Earn &amp; Redeem (&gt; ₹100)
          </button>

          <div className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-[#6E5F53]" />
            <span className="text-[11px] font-medium text-[#6E5F53]">Menu Time:</span>
            <select
              aria-label="Demo time filter"
              value={timePreset}
              onChange={(e) => setTimePreset(e.target.value as TimePreset)}
              className="rounded-xl border border-[#E0D5C5] bg-white px-2.5 py-1 text-xs font-semibold text-[#231915] focus:border-[#8B261D] focus:outline-none cursor-pointer"
            >
              {TIME_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Prototype Price Note */}
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FAF6F0] px-3 py-2 text-[11px] text-[#6E5F53] border border-[#EDE5D8]">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#8B261D]" />
          <span>{MENU_META.priceNote}</span>
        </div>
      </header>

      {/* Live Order Tracker if this table placed orders */}
      <div className="mt-4">
        <OrderTracker tableNumber={tableNumber} activeOrderIds={activeOrderIds} />
      </div>

      {/* Menu Source Tabs */}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-[#E8DFD1] bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => {
            setSourceFilter('all');
            setCategoryFilter('All');
          }}
          className={`rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
            sourceFilter === 'all'
              ? 'bg-[#231915] text-white shadow-sm'
              : 'text-[#5C4E44] hover:bg-[#FAF6F0]'
          }`}
        >
          All ({MENU_ITEMS.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSourceFilter('id-main');
            setCategoryFilter('All');
          }}
          className={`rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
            sourceFilter === 'id-main'
              ? 'bg-[#8B261D] text-white shadow-sm'
              : 'text-[#5C4E44] hover:bg-[#FAF6F0]'
          }`}
        >
          iD Main ({idMainCount})
        </button>
        <button
          type="button"
          onClick={() => {
            setSourceFilter('chaat');
            setCategoryFilter('All');
          }}
          className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition cursor-pointer ${
            sourceFilter === 'chaat'
              ? 'bg-[#D97706] text-white shadow-sm'
              : 'text-[#5C4E44] hover:bg-[#FAF6F0]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Chaat by iD ({chaatCount})
        </button>
      </div>

      {/* Search + Category Sticky Bar */}
      <div className="sticky top-[52px] z-30 -mx-4 mt-3 bg-[#FAF6F0]/95 px-4 py-2.5 backdrop-blur-md border-b border-[#E8DFD1]/70">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7B6E]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search idli, dosa, kothu parotta, chaat, mojito..."
              className="w-full rounded-xl border border-[#E0D5C5] bg-white py-2 pl-9 pr-8 text-xs text-[#231915] placeholder:text-[#9A8B7E] focus:border-[#8B261D] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C7B6E] hover:text-[#231915] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHideUnavailable((v) => !v)}
            className={`shrink-0 rounded-xl border px-3 py-2 text-[11px] font-semibold transition cursor-pointer ${
              hideUnavailable
                ? 'border-[#1E5631] bg-[#1E5631] text-white'
                : 'border-[#E0D5C5] bg-white text-[#5C4E44]'
            }`}
          >
            {hideUnavailable ? 'Available Now' : 'All Timings'}
          </button>
        </div>

        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
          {categories.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#8B261D] text-white'
                    : 'border border-[#E8DFD1] bg-white text-[#5C4E44] hover:border-[#8B261D]/40'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Menu Sections */}
      <div className="mt-5 space-y-7">
        {groupedSections.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white p-10 text-center">
            <p className="font-display text-base font-semibold text-[#231915]">
              No dishes match your filter
            </p>
            <p className="mt-1 text-xs text-[#6E5F53]">
              Try clearing your search or switching Menu Time to &quot;Show All Timings&quot;.
            </p>
          </div>
        ) : (
          groupedSections.map(([category, items]) => (
            <section key={category}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-display text-lg font-bold text-[#231915]">{category}</h2>
                <span className="text-xs font-medium text-[#78685C]">{items.length} items</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {items.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    isAvailable={isItemAvailableAt(item, activeMinutes)}
                    showAllOverride={showAllOverride}
                    getCartQty={getCartQty}
                    onAdd={handleAdd}
                    onDecrement={handleDecrement}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>

      {/* Sticky Bottom Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-4 left-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#8B261D] px-5 py-3.5 text-white shadow-xl shadow-[#8B261D]/30 transition hover:bg-[#741F17] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <ShoppingBag className="h-5 w-5" />
              </div>
              <div className="text-left">
                <p className="text-xs font-medium text-white/85">
                  Table {tableNumber} · {cartCount} {cartCount === 1 ? 'item' : 'items'}
                </p>
                <p className="tabular-nums text-base font-bold">₹{cartSubtotal}</p>
              </div>
            </div>
            <span className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#8B261D]">
              View Cart &amp; Order →
            </span>
          </button>
        </div>
      )}

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        tableNumber={tableNumber}
        items={cart}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onClear={() => setCart([])}
        onSubmitOrder={handleSubmitOrder}
      />

      {/* Loyalty Info Modal */}
      {loyaltyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-[#B45309]">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-display text-lg font-bold text-[#231915]">
                    {LOYALTY_PROGRAM.title}
                  </h3>
                  <p className="text-xs text-[#6E5F53]">{LOYALTY_PROGRAM.tagline}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoyaltyModalOpen(false)}
                className="rounded-full p-1.5 text-[#5C4E44] hover:bg-[#FAF6F0] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5">
              {LOYALTY_PROGRAM.rules.map((rule, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-xl bg-[#FAF6F0] p-3 text-xs leading-relaxed text-[#3B302A]"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#8B261D] text-[10px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setLoyaltyModalOpen(false)}
              className="mt-5 w-full rounded-xl bg-[#8B261D] py-2.5 text-xs font-bold text-white hover:bg-[#741F17] cursor-pointer"
            >
              Got it, back to menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
