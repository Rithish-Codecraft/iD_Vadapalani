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
  mild: { label: 'Mild', className: 'text-[#1E824C] bg-[#E3F4E8]' },
  medium: { label: 'Medium spice', className: 'text-[#92400E] bg-[#FEF3C7]' },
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
    <article className="flex items-center justify-between gap-3 rounded-2xl border border-[#1E824C]/25 bg-white p-3.5 transition-all hover:border-[#1E824C]/60">
      {/* Left Column: Badges, Title + Info, Price, 1-line Subtitle */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pure Veg Indicator (#1E824C) */}
          <span
            title="100% Pure Vegetarian"
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border border-[#1E824C]"
          >
            <span className="h-2 w-2 rounded-full bg-[#1E824C]" />
          </span>

          {item.isSignature && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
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

        <div className="mt-1.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="truncate text-left text-[15px] font-bold leading-snug text-[#14532D] hover:text-[#1E824C] transition-colors cursor-pointer"
          >
            {item.name}
          </button>
          <button
            type="button"
            aria-label={`Details for ${item.name}`}
            onClick={() => onInspect(item)}
            className="shrink-0 rounded-full p-0.5 text-[#14532D]/70 hover:bg-[#E3F4E8] hover:text-[#1E824C] cursor-pointer"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-0.5 flex items-center gap-2">
          <span className="tabular-nums text-[15px] font-extrabold text-[#14532D]">
            ₹{item.price}
          </span>
          {item.addons && item.addons.length > 0 && (
            <span className="text-[10px] font-semibold text-[#92400E]">
              · Cheese option
            </span>
          )}
        </div>

        {item.shortDesc && (
          <p className="mt-1 truncate text-xs text-[#1E824C]">{item.shortDesc}</p>
        )}
      </div>

      {/* Right Column: Square Thumbnail + Overlapping + ADD Pill */}
      <div className="relative w-[108px] shrink-0 pb-2.5">
        <button
          type="button"
          onClick={() => onInspect(item)}
          className="block h-[96px] w-[108px] overflow-hidden rounded-[10px] border border-[#1E824C]/25 bg-[#E3F4E8] cursor-pointer"
        >
          <img
            src={item.image}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
          />
        </button>

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          {disabled ? (
            <button
              type="button"
              disabled
              className="whitespace-nowrap rounded-full border border-[#1E824C]/25 bg-[#E3F4E8] px-4 py-1 text-xs font-bold text-[#14532D]/70 shadow-sm cursor-not-allowed"
            >
              + ADD
            </button>
          ) : qty === 0 ? (
            <button
              type="button"
              onClick={() => onAdd(item, [])}
              className="whitespace-nowrap rounded-full border border-[#1E824C] bg-white px-4 py-1 text-xs font-extrabold text-[#1E824C] shadow-md transition hover:bg-[#1E824C] hover:text-white active:scale-95 cursor-pointer"
            >
              + ADD
            </button>
          ) : (
            <div className="inline-flex items-center rounded-full bg-[#1E824C] text-white shadow-md">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => onDecrement(item)}
                className="rounded-l-full px-2.5 py-1 hover:bg-[#1E824C]/20lack/15 transition cursor-pointer"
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
                className="rounded-r-full px-2.5 py-1 hover:bg-[#1E824C]/20lack/15 transition cursor-pointer"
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
