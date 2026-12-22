import { ArrowRight, Flame, Minus, Plus, Star } from 'lucide-react';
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
  mild: { label: 'Mild', className: 'text-[#635E55]' },
  medium: { label: 'Medium', className: 'text-[#9A712B]' },
  spicy: { label: 'Spicy', className: 'text-[#B91C1C]' },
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
    <article className="surface-card surface-card-interactive group flex items-center justify-between gap-4 rounded-2xl p-4">
      {/* Left Column: Restrained Metadata, Crisp Sans Title, Tabular Price */}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          {/* Pure Veg Indicator */}
          <span
            title="100% Pure Vegetarian"
            className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border border-[#1E4428]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#1E4428]" />
          </span>

          {item.isSignature && (
            <span className="inline-flex items-center gap-1 text-[#9A712B]">
              <Star className="h-2.5 w-2.5 fill-[#B5883B] text-[#B5883B]" />
              Signature
            </span>
          )}

          {item.isSignature && spice && <span className="text-[#CFC6B6]">·</span>}

          {spice && (
            <span className={`inline-flex items-center gap-0.5 ${spice.className}`}>
              <Flame className="h-2.5 w-2.5" />
              {spice.label}
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="truncate text-left text-[15.5px] font-bold leading-snug tracking-[-0.015em] text-[#181A17] transition-colors hover:text-[#1E4428] cursor-pointer"
          >
            {item.name}
          </button>
          <button
            type="button"
            aria-label={
              item.addons && item.addons.length > 0
                ? `Customize ${item.name}`
                : `View ${item.name}`
            }
            onClick={() => onInspect(item)}
            className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold text-[#9A712B] transition hover:bg-[#F2ECE1] hover:text-[#12261A] cursor-pointer"
          >
            <span>{item.addons && item.addons.length > 0 ? 'Customize' : 'View'}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        </div>

        <div className="mt-1 flex items-center gap-1.5">
          <span className="tabular-nums text-[15px] font-bold tracking-[-0.01em] text-[#12261A]">
            ₹{item.price}
          </span>
          {item.addons && item.addons.length > 0 && (
            <span className="text-[11px] font-medium text-[#928B7E]">· Customizable</span>
          )}
        </div>

        {item.shortDesc && (
          <p className="mt-1.5 line-clamp-1 text-xs leading-relaxed text-[#635E55]">
            {item.shortDesc}
          </p>
        )}
      </div>

      {/* Right Column: Crisp Borderless Photo + Elevated Tactile + ADD Pill */}
      <div className="relative w-[124px] shrink-0 pb-3">
        <button
          type="button"
          onClick={() => onInspect(item)}
          className="block h-[104px] w-[124px] overflow-hidden rounded-xl bg-[#F2ECE1] ring-1 ring-[#12261A]/[0.07] cursor-pointer"
        >
          <img
            src={item.image}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        </button>

        <div className="absolute bottom-0 left-1/2 -translate-x-1/2">
          {disabled ? (
            <button
              type="button"
              disabled
              className="whitespace-nowrap rounded-full border border-[#E7DFD1] bg-[#F2ECE1] px-4 py-1.5 text-[11px] font-bold text-[#928B7E] cursor-not-allowed"
            >
              ADD
            </button>
          ) : qty === 0 ? (
            <button
              type="button"
              onClick={() => onAdd(item, [])}
              className="whitespace-nowrap rounded-full border border-[#12261A]/15 bg-white px-5 py-1.5 text-[11px] font-extrabold tracking-[0.04em] text-[#12261A] shadow-[0_6px_16px_rgba(18,38,26,0.12)] transition hover:border-[#12261A] hover:bg-[#12261A] hover:text-[#FAF7F2] active:scale-95 cursor-pointer"
            >
              + ADD
            </button>
          ) : (
            <div className="inline-flex items-center rounded-full bg-[#12261A] text-[#FAF7F2] shadow-[0_6px_16px_rgba(18,38,26,0.3)]">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => onDecrement(item)}
                className="rounded-l-full px-2.5 py-1.5 transition hover:bg-white/15 cursor-pointer"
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
                className="rounded-r-full px-2.5 py-1.5 transition hover:bg-white/15 cursor-pointer"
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
