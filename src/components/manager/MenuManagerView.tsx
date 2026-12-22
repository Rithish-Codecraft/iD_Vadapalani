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
      <div className="rounded-2xl border border-[#E7DFD1] bg-white p-5 shadow-[0_2px_10px_rgba(18,38,26,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="h-4 w-4 text-[#B5883B]" />
              <h2 className="font-display text-xl font-bold tracking-tight text-[#1A1A18]">
                Menu, Stock &amp; Pricing
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#635E55]">
              Toggle availability or update ₹ prices in Supabase — customer menus sync live.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#EAF2E4] px-3 py-1 text-xs font-semibold text-[#1E4428]">
              {items.length - outOfStockCount} In Stock
            </span>
            <button
              type="button"
              onClick={() => setOnlyOutOfStock((v) => !v)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                onlyOutOfStock
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-[#F2ECE1] text-[#635E55] hover:bg-red-50 hover:text-red-700'
              }`}
            >
              {outOfStockCount} Sold Out
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#928B7E]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dish name or ID..."
              className="w-full rounded-xl border border-[#E2D8C8] bg-[#FAF7F2] py-2 pl-9 pr-3 text-xs font-medium text-[#1A1A18] placeholder:text-[#928B7E] focus:border-[#B5883B]/60 focus:bg-white focus:outline-none transition"
            />
          </div>

          <div className="flex items-center gap-0.5 rounded-xl bg-[#EDE6D8] p-1">
            {(
              [
                { id: 'all', label: 'All Menus' },
                { id: 'id-main', label: 'iD Main' },
                { id: 'chaat', label: 'Chaat' },
              ] as const
            ).map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setSourceFilter(src.id);
                  setCategoryFilter('ALL');
                }}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                  sourceFilter === src.id
                    ? src.id === 'chaat'
                      ? 'bg-[#B45309] text-white shadow-xs'
                      : 'bg-white text-[#12261A] shadow-xs'
                    : 'text-[#635E55] hover:text-[#1A1A18]'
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
            className="rounded-xl border border-[#E2D8C8] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#1A1A18] focus:border-[#B5883B]/60 focus:bg-white focus:outline-none cursor-pointer"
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
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {filteredItems.map((item) => {
          const inStock = item.isAvailable !== false;
          const isBusy = busyId === item.id;
          const isEditing = editingId === item.id;

          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                inStock
                  ? 'border-[#E7DFD1] bg-white shadow-[0_1px_4px_rgba(18,38,26,0.03)] hover:border-[#D7C4A1] hover:shadow-[0_6px_18px_rgba(18,38,26,0.06)]'
                  : 'border-red-200/80 bg-[#FEF2F2]/60'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={item.image}
                  alt={item.name}
                  className={`h-14 w-14 shrink-0 rounded-xl bg-[#F2ECE1] object-cover ring-1 ring-black/[0.04] ${
                    inStock ? '' : 'grayscale opacity-65'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-display truncate text-[16px] font-bold text-[#1A1A18]">
                      {item.name}
                    </p>
                    <span className="rounded-md bg-[#F2ECE1] px-1.5 py-0.5 text-[10px] font-semibold text-[#635E55]">
                      {item.id}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#635E55]">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="h-3 w-3 text-[#928B7E]" />
                      {item.category}
                    </span>
                    {item.availabilityLabel && (
                      <span className="rounded-full border border-[#E7D4AD] bg-[#F9F2E3] px-2 py-0.5 text-[10px] font-semibold text-[#8B6422]">
                        {item.availabilityLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                {isEditing ? (
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-semibold text-[#635E55]">₹</span>
                    <input
                      type="number"
                      min={1}
                      value={priceDraft}
                      onChange={(e) => setPriceDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') savePriceEdit(item);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-16 rounded-lg border border-[#B5883B] bg-white px-2 py-1 text-xs font-bold text-[#1A1A18] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => savePriceEdit(item)}
                      className="rounded-lg bg-[#12261A] p-1.5 text-white hover:bg-[#1E4428] disabled:opacity-50 cursor-pointer"
                      title="Save price"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => startPriceEdit(item)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E7D4AD] bg-[#F9F2E3] px-2.5 py-1 text-xs font-bold tabular-nums text-[#8B6422] transition hover:bg-[#F3E5C8] cursor-pointer"
                    title="Edit price"
                  >
                    ₹{item.price}
                    <Edit3 className="h-3 w-3 text-[#B5883B]" />
                  </button>
                )}

                {/* Modern Pill Toggle Switch */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={inStock}
                  aria-label={`Toggle stock for ${item.name}`}
                  disabled={isBusy}
                  onClick={() => handleToggle(item)}
                  className="flex flex-col items-end gap-0.5 disabled:opacity-50 cursor-pointer"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      inStock ? 'bg-[#1E4428]' : 'bg-[#DC2626]/25'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform ${
                        inStock ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </span>
                  <span
                    className={`text-[9px] font-bold uppercase tracking-wide ${
                      inStock ? 'text-[#1E4428]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {inStock ? 'In Stock' : 'Sold Out'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[#D7CCB8] bg-white p-10 text-center text-xs text-[#635E55]">
          No menu dishes match the selected filters.
        </div>
      )}
    </div>
  );
}
