import { useState } from 'react';
import { Clock, Minus, Plus, Sparkles } from 'lucide-react';
import type { MenuAddon, MenuItem } from '../types';

interface MenuItemCardProps {
  item: MenuItem;
  isAvailable: boolean;
  showAllOverride: boolean;
  getCartQty: (itemId: string, selectedAddons: MenuAddon[]) => number;
  onAdd: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
  onDecrement: (itemId: string, selectedAddons: MenuAddon[]) => void;
}

export function MenuItemCard({
  item,
  isAvailable,
  showAllOverride,
  getCartQty,
  onAdd,
  onDecrement,
}: MenuItemCardProps) {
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
    <div
      className={`rounded-2xl border p-4 transition-all ${
        effectiveAvailable
          ? 'border-[#E8DFD1] bg-white shadow-[0_2px_10px_rgba(35,25,21,0.04)] hover:border-[#D5C6B0]'
          : 'border-[#EDE6DA] bg-[#F5EFE6]/70 opacity-70'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {/* Indian Veg Badge */}
            <span
              title={item.isVeg ? 'Pure Veg' : 'Non-Veg'}
              className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border border-[#1E5631]"
            >
              <span className="h-2 w-2 rounded-full bg-[#1E5631]" />
            </span>

            {item.isSignature && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  isChaat
                    ? 'bg-[#D97706]/15 text-[#B45309]'
                    : 'bg-[#8B261D]/10 text-[#8B261D]'
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" />
                Chef&apos;s Special
              </span>
            )}

            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                isChaat
                  ? 'bg-amber-50 text-amber-800 border border-amber-200/70'
                  : 'bg-[#FAF6F0] text-[#78685C] border border-[#E8DFD1]'
              }`}
            >
              {isChaat ? 'Chaat by iD' : 'iD Main'}
            </span>
          </div>

          <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-[#231915]">
            {item.name}
          </h3>

          {item.description && (
            <p className="mt-1 text-xs leading-relaxed text-[#6E5F53]">{item.description}</p>
          )}

          {item.availabilityLabel && (
            <div
              className={`mt-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                isAvailable
                  ? 'bg-[#1E5631]/10 text-[#1E5631]'
                  : 'bg-[#8B261D]/10 text-[#8B261D]'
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
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'border-[#D97706] bg-amber-50 text-[#92400E]'
                        : 'border-[#E8DFD1] bg-[#FAF6F0] text-[#5C4E44] hover:border-[#D5C6B0]'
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

        {/* Price + Action Column */}
        <div className="flex shrink-0 flex-col items-end justify-between self-stretch">
          <div className="text-right">
            <span className="tabular-nums text-base font-bold text-[#231915]">
              ₹{displayPrice}
            </span>
          </div>

          <div className="mt-3">
            {!effectiveAvailable ? (
              <span className="inline-block rounded-lg border border-[#E0D5C5] bg-[#EFE8DC] px-2.5 py-1.5 text-[11px] font-semibold text-[#7A6B5F]">
                Unavailable
              </span>
            ) : qty === 0 ? (
              <button
                type="button"
                onClick={() => onAdd(item, selectedAddons)}
                className={`inline-flex items-center gap-1 rounded-xl border px-3.5 py-1.5 text-xs font-bold tracking-wide transition cursor-pointer ${
                  isChaat
                    ? 'border-[#D97706] bg-amber-50 text-[#B45309] hover:bg-[#D97706] hover:text-white'
                    : 'border-[#8B261D] bg-[#8B261D]/5 text-[#8B261D] hover:bg-[#8B261D] hover:text-white'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                ADD
              </button>
            ) : (
              <div
                className={`inline-flex items-center rounded-xl text-white shadow-sm ${
                  isChaat ? 'bg-[#D97706]' : 'bg-[#8B261D]'
                }`}
              >
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => onDecrement(item.id, selectedAddons)}
                  className="px-2.5 py-1.5 hover:bg-black/10 rounded-l-xl transition cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="tabular-nums min-w-[24px] text-center text-xs font-bold">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => onAdd(item, selectedAddons)}
                  className="px-2.5 py-1.5 hover:bg-black/10 rounded-r-xl transition cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
