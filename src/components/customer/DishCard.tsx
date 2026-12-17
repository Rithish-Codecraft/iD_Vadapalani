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
  mild: { label: 'Mild', className: 'text-[#1B7F3A] bg-[#1B7F3A]/8' },
  medium: { label: 'Medium spice', className: 'text-[#B86A00] bg-[#FFF4E0]' },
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
    <article className="flex items-center justify-between gap-3 rounded-2xl border border-[#EDE6DD] bg-white p-3.5 transition-all hover:border-[#E68A00]/50">
      {/* Left Column: Badges, Title + Info, Price, 1-line Subtitle */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Pure Veg Indicator (#1B7F3A) */}
          <span
            title="100% Pure Vegetarian"
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border border-[#1B7F3A]"
          >
            <span className="h-2 w-2 rounded-full bg-[#1B7F3A]" />
          </span>

          {item.isSignature && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F5D49B] bg-[#FFF4E0] px-2 py-0.5 text-[10px] font-bold text-[#B86A00]">
              <Star className="h-2.5 w-2.5 fill-[#E68A00] text-[#E68A00]" />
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
            className="truncate text-left text-[15px] font-bold leading-snug text-[#221815] hover:text-[#6B1D1D] transition-colors cursor-pointer"
          >
            {item.name}
          </button>
          <button
            type="button"
            aria-label={`Details for ${item.name}`}
            onClick={() => onInspect(item)}
            className="shrink-0 rounded-full p-0.5 text-[#9A8B7E] hover:bg-[#FCF9F5] hover:text-[#6B1D1D] cursor-pointer"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-0.5 flex items-center gap-2">
          <span className="tabular-nums text-[15px] font-extrabold text-[#221815]">
            ₹{item.price}
          </span>
          {item.addons && item.addons.length > 0 && (
            <span className="text-[10px] font-semibold text-[#B86A00]">
              · Cheese option
            </span>
          )}
        </div>

        {item.shortDesc && (
          <p className="mt-1 truncate text-xs text-[#6E6057]">{item.shortDesc}</p>
        )}
      </div>

      {/* Right Column: Square Thumbnail + Overlapping + ADD Pill */}
      <div className="relative w-[108px] shrink-0 pb-2.5">
        <button
          type="button"
          onClick={() => onInspect(item)}
          className="block h-[96px] w-[108px] overflow-hidden rounded-[10px] border border-[#EDE6DD] bg-[#F3ECE2] cursor-pointer"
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
              className="whitespace-nowrap rounded-full border border-[#E5DDD2] bg-[#F8F4EE] px-4 py-1 text-xs font-bold text-[#A39589] shadow-sm cursor-not-allowed"
            >
              + ADD
            </button>
          ) : qty === 0 ? (
            <button
              type="button"
              onClick={() => onAdd(item, [])}
              className="whitespace-nowrap rounded-full border border-[#E68A00] bg-white px-4 py-1 text-xs font-extrabold text-[#E68A00] shadow-md transition hover:bg-[#E68A00] hover:text-white active:scale-95 cursor-pointer"
            >
              + ADD
            </button>
          ) : (
            <div className="inline-flex items-center rounded-full bg-[#E68A00] text-white shadow-md">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => onDecrement(item)}
                className="rounded-l-full px-2.5 py-1 hover:bg-black/15 transition cursor-pointer"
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
                className="rounded-r-full px-2.5 py-1 hover:bg-black/15 transition cursor-pointer"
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
