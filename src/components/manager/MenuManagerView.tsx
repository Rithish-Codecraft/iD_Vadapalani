import { useMemo, useState } from 'react';
import { Check, Edit3, Search, Tag, UtensilsCrossed } from 'lucide-react';
import type { MenuCategoryRecord, MenuItem, MenuSource } from '../../types';

interface MenuManagerViewProps {
  categories: MenuCategoryRecord[];
  items: MenuItem[];
  onToggleStock: (itemId: string, nextAvailable: boolean) => Promise<void>;
  onUpdatePrice: (itemId: string, nextPrice: number) => Promise<void>;
}

export function MenuManagerView({
  categories,
  items,
  onToggleStock,
  onUpdatePrice,
}: MenuManagerViewProps) {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | MenuSource>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [onlyOutOfStock, setOnlyOutOfStock] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [priceDraft, setPriceDraft] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const availableCategories = useMemo(() => {
    if (categories.length > 0) {
      return categories
        .filter((c) => sourceFilter === 'all' || c.source === sourceFilter)
        .map((c) => c.name);
    }
    const seen = new Set<string>();
    items.forEach((it) => {
      if (sourceFilter === 'all' || it.source === sourceFilter) {
        seen.add(it.category);
      }
    });
    return Array.from(seen);
  }, [categories, items, sourceFilter]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (sourceFilter !== 'all' && it.source !== sourceFilter) return false;
      if (categoryFilter !== 'ALL' && it.category !== categoryFilter) return false;
      if (onlyOutOfStock && it.isAvailable !== false) return false;
      if (q) {
        const hay = `${it.name} ${it.category} ${it.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, sourceFilter, categoryFilter, onlyOutOfStock, search]);

  const outOfStockCount = useMemo(
    () => items.filter((it) => it.isAvailable === false).length,
    [items]
  );

  const handleToggle = async (item: MenuItem) => {
    setErrorMsg('');
    setBusyId(item.id);
    try {
      await onToggleStock(item.id, item.isAvailable === false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update stock status');
    } finally {
      setBusyId(null);
    }
  };

  const startPriceEdit = (item: MenuItem) => {
    setErrorMsg('');
    setEditingId(item.id);
    setPriceDraft(String(item.price));
  };

  const savePriceEdit = async (item: MenuItem) => {
    const parsed = Number.parseInt(priceDraft.replace(/\D/g, ''), 10);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setErrorMsg('Enter a valid price greater than ₹0.');
      return;
    }
    setErrorMsg('');
    setBusyId(item.id);
    try {
      await onUpdatePrice(item.id, parsed);
      setEditingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update price');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Summary & Search Controls */}
      <div className="rounded-2xl border border-[#1E824C]/25 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-4 w-4 text-[#1E824C]" />
              <h2 className="font-display text-lg font-bold text-[#14532D]">
                Live Menu, Stock &amp; Pricing Control
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#1E824C]">
              Toggle Sold Out or update ₹ prices in Supabase — customer table menus sync instantly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#E3F4E8] px-3 py-1 text-xs font-bold text-[#1E824C]">
              {items.length - outOfStockCount} In Stock
            </span>
            <button
              type="button"
              onClick={() => setOnlyOutOfStock((v) => !v)}
              className={`rounded-full border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                onlyOutOfStock
                  ? 'border-[#D97706] bg-[#D97706] text-white'
                  : 'border-[#1E824C]/25 bg-[#E3F4E8] text-[#1E824C] hover:border-[#D97706]'
              }`}
            >
              {outOfStockCount} Sold Out
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#14532D]/70" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dish name or ID..."
              className="w-full rounded-xl border border-[#1E824C]/35 bg-[#E3F4E8] py-2 pl-9 pr-3 text-xs font-medium text-[#14532D] placeholder:text-[#14532D]/60 focus:border-[#1E824C] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-[#1E824C]/25 bg-[#E3F4E8] p-1">
            {(
              [
                { id: 'all', label: 'All Menus' },
                { id: 'id-main', label: 'iD Main' },
                { id: 'chaat', label: 'Chaat by iD' },
              ] as const
            ).map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setSourceFilter(src.id);
                  setCategoryFilter('ALL');
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                  sourceFilter === src.id
                    ? src.id === 'chaat'
                      ? 'bg-[#D97706] text-white'
                      : 'bg-[#1E824C] text-white'
                    : 'text-[#1E824C] hover:text-[#14532D]'
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter menu category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[#1E824C]/35 bg-[#E3F4E8] px-3 py-2 text-xs font-bold text-[#14532D] focus:outline-none cursor-pointer"
          >
            <option value="ALL">All Categories ({items.length})</option>
            {availableCategories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Dish List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {filteredItems.map((item) => {
          const inStock = item.isAvailable !== false;
          const isBusy = busyId === item.id;
          const isEditing = editingId === item.id;

          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-3 shadow-sm transition ${
                inStock
                  ? 'border-[#1E824C]/25 bg-white'
                  : 'border-red-200 bg-red-50/40'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={item.image}
                  alt={item.name}
                  className={`h-14 w-14 shrink-0 rounded-xl border border-[#1E824C]/25 object-cover ${
                    inStock ? '' : 'grayscale opacity-70'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-bold text-[#14532D]">{item.name}</p>
                    <span className="rounded-md bg-[#E3F4E8] px-1.5 py-0.5 text-[10px] font-bold text-[#1E824C]">
                      {item.id}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#1E824C]">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3 w-3 text-[#1E824C]" />
                      {item.category}
                    </span>
                    {item.availabilityLabel && (
                      <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                        {item.availabilityLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2.5">
                {isEditing ? (
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-bold text-[#1E824C]">₹</span>
                    <input
                      type="number"
                      min={1}
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') savePriceEdit(item);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-16 rounded-lg border border-[#1E824C] bg-white px-2 py-1 text-xs font-bold text-[#14532D] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => savePriceEdit(item)}
                      className="rounded-lg bg-[#1E824C] p-1.5 text-white hover:bg-[#14532D] disabled:opacity-50 cursor-pointer"
                      title="Save price"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startPriceEdit(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#1E824C]/25 bg-[#E3F4E8] px-2.5 py-1 text-xs font-extrabold text-[#14532D] hover:border-[#1E824C] cursor-pointer"
                    title="Edit price"
                  >
                    ₹{item.price}
                    <Edit3 className="h-3 w-3 text-[#14532D]/70" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleToggle(item)}
                  className={`min-w-[84px] rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer disabled:opacity-50 ${
                    inStock
                      ? 'bg-[#E3F4E8] text-[#1E824C] hover:bg-[#E3F4E8]'
                      : 'bg-red-600 text-white hover:bg-red-700'
                  }`}
                >
                  {inStock ? 'In Stock' : 'Sold Out'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div className="rounded-2xl border border-[#1E824C]/35ashed border-[#1E824C]/35 bg-white p-8 text-center text-xs text-[#14532D]/70">
          No menu dishes match the selected filters.
        </div>
      )}
    </div>
  );
}
