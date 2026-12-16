import { useState } from 'react';
import { Clock, Plus, Sparkles, X } from 'lucide-react';
import type { MenuAddon, MenuItem } from '../../types';

interface DishDetailModalProps {
  item: MenuItem | null;
  isAvailable: boolean;
  showAllOverride: boolean;
  onClose: () => void;
  onAdd: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
}

export function DishDetailModal({
  item,
  isAvailable,
  showAllOverride,
  onClose,
  onAdd,
}: DishDetailModalProps) {
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);

  if (!item) return null;

  const isChaat = item.source === 'chaat';
  const effectiveAvailable = isAvailable || showAllOverride;
  const addonSum = selectedAddons.reduce((s, a) => s + a.price, 0);
  const total = item.price + addonSum;

  const toggleAddon = (addon: MenuAddon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="relative aspect-[16/10] w-full bg-[#EFE7D8]">
          <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish preview"
            className="absolute right-3.5 top-3.5 rounded-full bg-white/95 p-2 text-[#241914] shadow-md hover:bg-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="absolute bottom-3 left-4 flex items-center gap-2">
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#241914]">
              {item.category}
            </span>
            {item.isSignature && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-white ${
                  isChaat ? 'bg-[#D97706]' : 'bg-[#7A1F18]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                Chef&apos;s Special
              </span>
            )}
          </div>
        </div>

        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-[3px] border border-[#1E5631]">
                  <span className="h-2 w-2 rounded-full bg-[#1E5631]" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B4E]">
                  {isChaat ? 'Chaat by iD' : 'iD Vadapalani Main Menu'}
                </span>
              </div>
              <h2 className="font-display mt-1.5 text-xl font-bold text-[#241914]">{item.name}</h2>
            </div>
            <span className="tabular-nums text-xl font-extrabold text-[#7A1F18]">₹{total}</span>
          </div>

          {item.description && (
            <p className="mt-2.5 text-sm leading-relaxed text-[#5C4E44]">{item.description}</p>
          )}

          {item.availabilityLabel && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#F8F3EA] px-3 py-1.5 text-xs font-semibold text-[#6B5B4E]">
              <Clock className="h-3.5 w-3.5 text-[#7A1F18]" />
              Serving hours: {item.availabilityLabel}
            </div>
          )}

          {item.addons && item.addons.length > 0 && (
            <div className="mt-4 border-t border-[#EFE7D8] pt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#6B5B4E]">
                Customize Add-ons
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {item.addons.map((addon) => {
                  const active = selectedAddons.some((a) => a.id === addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => toggleAddon(addon)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'border-[#D97706] bg-amber-50 text-[#92400E]'
                          : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#5C4E44]'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {addon.name} (+₹{addon.price})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-5">
            {effectiveAvailable ? (
              <button
                type="button"
                onClick={() => {
                  onAdd(item, selectedAddons);
                  setSelectedAddons([]);
                  onClose();
                }}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-bold text-white shadow-lg transition cursor-pointer ${
                  isChaat
                    ? 'bg-[#D97706] hover:bg-[#B45309]'
                    : 'bg-[#7A1F18] hover:bg-[#611711]'
                }`}
              >
                <Plus className="h-4 w-4" />
                Add to Table Order · ₹{total}
              </button>
            ) : (
              <div className="rounded-2xl bg-[#EFE7D8] py-3 text-center text-xs font-bold text-[#6B5B4E]">
                Available {item.availabilityLabel}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
