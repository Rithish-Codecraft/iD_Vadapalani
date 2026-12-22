import { Flame, Info, Minus, Plus, Star } from 'lucide-react';
import type { MenuAddon, MenuItem } from '../../types';

interface DishCardProps {
  item: MenuItem;
  disabled?: boolean;
  qty: number;
  onAdd: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
  onDecrement: (item: MenuItem) => void;
  onInspect: (item: MenuItem) => void;
}

const SPICE_META = {
  mild: { label: 'Mild', className: 'text-[#2E5D2C] bg-[#EDF6E5]' },
  medium: { label: 'Medium', className: 'text-[#92400E] bg-[#FEF3C7]' },
  spicy: { label: 'Spicy', className: 'text-[#B91C1C] bg-red-50' },
} as const;

export function DishCard({
  item,
  disabled = false,
  qty,
  onAdd,
  onDecrement,
  onInspect,
}: DishCardProps) {
  const spice = item.spiceLevel ? SPICE_META[item.spiceLevel] : null;

  return (
    <article className="group flex items-center justify-between gap-4 rounded-2xl border border-black/[0.06] bg-white p-4 shadow-[0_1px_3px_rgba(20,25,21,0.03)] transition-all duration-200 hover:shadow-[0_10px_28px_rgba(20,25,21,0.07)]">
      {/* Left Column: Badges, Title + Info, Price */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pure Veg Indicator */}
          <span
            title="100% Pure Vegetarian"
            className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-[#2E5D2C]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#2E5D2C]" />
          </span>

          {item.isSignature && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
              <Star className="h-2.5 w-2.5 fill-[#D97706] text-[#D97706]" />
              Bestseller
            </span>
          )}

          {spice && (
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${spice.className}`}
            >
              <Flame className="h-2.5 w-2.5" />
              {spice.label}
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="truncate text-left text-[15px] font-bold leading-snug text-[#141915] transition-colors hover:text-[#2E5D2C] cursor-pointer"
          >
            {item.name}
          </button>
          <button
            type="button"
            aria-label={`Details for ${item.name}`}
            onClick={() => onInspect(item)}
            className="shrink-0 rounded-full p-0.5 text-[#8A948D] transition hover:bg-[#F3F4F2] hover:text-[#141915] cursor-pointer"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-1 flex items-center gap-2">
          <span className="tabular-nums text-[15px] font-extrabold text-[#141915]">
            ₹{item.price}
          </span>
          {item.addons && item.addons.length > 0 && (
            <span className="text-[11px] font-medium text-[#8A948D]">· Customizable</span>
          )}
        </div>

        {item.shortDesc && (
          <p className="mt-1.5 line-clamp-1 text-xs text-[#5A655D]">{item.shortDesc}</p>
        )}
      </div>

      {/* Right Column: Borderless Rounded Dish Photo + Floating + ADD Pill */}
      <div className="relative w-[116px] shrink-0 pb-3">
        <button
          type="button"
          onClick={() => onInspect(item)}
          className="block h-[104px] w-[116px] overflow-hidden rounded-xl bg-[#F3F4F2] cursor-pointer"
        >
          <img
            src={item.image}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </button>

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          {disabled ? (
            <button
              type="button"
              disabled
              className="whitespace-nowrap rounded-full border border-black/[0.06] bg-[#F3F4F2] px-4 py-1.5 text-[11px] font-bold text-[#8A948D] cursor-not-allowed"
            >
              ADD
            </button>
          ) : qty === 0 ? (
            <button
              type="button"
              onClick={() => onAdd(item, [])}
              className="whitespace-nowrap rounded-full border border-black/[0.08] bg-white px-5 py-1.5 text-[11px] font-extrabold tracking-wide text-[#2E5D2C] shadow-[0_4px_14px_rgba(20,25,21,0.12)] transition hover:bg-[#EDF6E5] active:scale-95 cursor-pointer"
            >
              + ADD
            </button>
          ) : (
            <div className="inline-flex items-center rounded-full bg-[#2E5D2C] text-white shadow-[0_4px_14px_rgba(46,93,44,0.3)]">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => onDecrement(item)}
                className="rounded-l-full px-2.5 py-1.5 transition hover:bg-black/15 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums min-w-[20px] text-center text-xs font-extrabold">
                {qty}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => onAdd(item, [])}
                className="rounded-r-full px-2.5 py-1.5 transition hover:bg-black/15 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
