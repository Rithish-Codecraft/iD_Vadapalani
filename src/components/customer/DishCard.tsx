import { useState } from 'react';
import { Clock, Minus, Plus, Sparkles } from 'lucide-react';
import type { MenuAddon, MenuItem } from '../../types';

interface DishCardProps {
  item: MenuItem;
  isAvailable: boolean;
  showAllOverride: boolean;
  getCartQty: (itemId: string, selectedAddons: MenuAddon[]) => number;
  onAdd: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
  onDecrement: (itemId: string, selectedAddons: MenuAddon[]) => void;
  onInspect: (item: MenuItem) => void;
}

export function DishCard({
  item,
  isAvailable,
  showAllOverride,
  getCartQty,
  onAdd,
  onDecrement,
  onInspect,
}: DishCardProps) {
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);

  const isChaat = item.source === 'chaat';
  const effectiveAvailable = isAvailable || showAllOverride;
  const qty = getCartQty(item.id, selectedAddons);
  const addonSum = selectedAddons.reduce((s, a) => s + a.price, 0);
  const displayPrice = item.price + addonSum;

  const toggleAddon = (addon: MenuAddon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  };

  return (
    <article
      className={`group flex flex-col overflow-hidden rounded-2xl border transition-all ${
        effectiveAvailable
          ? 'border-[#E4D8C5] bg-white shadow-[0_4px_18px_rgba(36,25,20,0.05)] hover:border-[#C98A1C]/60 hover:shadow-[0_10px_28px_rgba(122,31,24,0.09)]'
          : 'border-[#EAE0D0] bg-[#F5EFE4]/75 opacity-70'
      }`}
    >
      {/* Premium Studio Dish Photo */}
      <button
        type="button"
        onClick={() => onInspect(item)}
        className="relative aspect-[16/10] w-full overflow-hidden bg-[#EFE7D8] text-left cursor-pointer"
      >
        <img
          src={item.image}
          alt={item.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />

        {/* Top Badges */}
        <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-bold text-[#241914] shadow-sm backdrop-blur-sm">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border border-[#1E5631]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1E5631]" />
            </span>
            {isChaat ? 'Chaat by iD' : 'iD Main'}
          </span>

          {item.isSignature && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white shadow-sm ${
                isChaat ? 'bg-[#D97706]' : 'bg-[#7A1F18]'
              }`}
            >
              <Sparkles className="h-2.5 w-2.5" />
              Chef&apos;s Special
            </span>
          )}
        </div>

        {/* Bottom Price Pill on Image */}
        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
          <span className="rounded-lg bg-black/55 px-2 py-0.5 text-[10px] font-semibold text-white/95 backdrop-blur-sm">
            {item.category}
          </span>
          <span className="tabular-nums rounded-xl bg-white/95 px-2.5 py-1 text-sm font-extrabold text-[#241914] shadow-sm">
            ₹{displayPrice}
          </span>
        </div>
      </button>

      {/* Content */}
      <div className="flex flex-1 flex-col justify-between p-4">
        <div>
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="text-left cursor-pointer"
          >
            <h3 className="text-[15px] font-bold leading-snug text-[#241914] group-hover:text-[#7A1F18] transition-colors">
              {item.name}
            </h3>
          </button>

          {item.description && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#6B5B4E]">
              {item.description}
            </p>
          )}

          {item.availabilityLabel && (
            <div
              className={`mt-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                isAvailable
                  ? 'bg-[#1E5631]/10 text-[#1E5631]'
                  : 'bg-[#7A1F18]/10 text-[#7A1F18]'
              }`}
            >
              <Clock className="h-3 w-3" />
              {isAvailable ? item.availabilityLabel : `Available ${item.availabilityLabel}`}
            </div>
          )}

          {item.addons && item.addons.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {item.addons.map((addon) => {
                const active = selectedAddons.some((a) => a.id === addon.id);
                return (
                  <button
                    key={addon.id}
                    type="button"
                    disabled={!effectiveAvailable}
                    onClick={() => toggleAddon(addon)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'border-[#D97706] bg-amber-50 text-[#92400E]'
                        : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#5C4E44] hover:border-[#C98A1C]'
                    } disabled:cursor-not-allowed`}
                  >
                    <span>{active ? '✓' : '+'}</span>
                    <span>
                      {addon.name} (+₹{addon.price})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div className="mt-4 flex items-center justify-between border-t border-[#F2EAE0] pt-3">
          <button
            type="button"
            onClick={() => onInspect(item)}
            className="text-[11px] font-semibold text-[#7A1F18] hover:underline cursor-pointer"
          >
            View Dish
          </button>

          {!effectiveAvailable ? (
            <span className="rounded-xl border border-[#E0D5C5] bg-[#EFE7D8] px-3 py-1.5 text-[11px] font-semibold text-[#7A6B5F]">
              Unavailable Now
            </span>
          ) : qty === 0 ? (
            <button
              type="button"
              onClick={() => onAdd(item, selectedAddons)}
              className={`inline-flex items-center gap-1 rounded-xl border px-4 py-1.5 text-xs font-bold tracking-wide transition cursor-pointer ${
                isChaat
                  ? 'border-[#D97706] bg-amber-50 text-[#B45309] hover:bg-[#D97706] hover:text-white'
                  : 'border-[#7A1F18] bg-[#7A1F18]/5 text-[#7A1F18] hover:bg-[#7A1F18] hover:text-white'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              ADD
            </button>
          ) : (
            <div
              className={`inline-flex items-center rounded-xl text-white shadow-sm ${
                isChaat ? 'bg-[#D97706]' : 'bg-[#7A1F18]'
              }`}
            >
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => onDecrement(item.id, selectedAddons)}
                className="rounded-l-xl px-2.5 py-1.5 hover:bg-black/15 transition cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums min-w-[24px] text-center text-xs font-bold">{qty}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => onAdd(item, selectedAddons)}
                className="rounded-r-xl px-2.5 py-1.5 hover:bg-black/15 transition cursor-pointer"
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
