import { useState } from 'react';
import { Flame, Plus, Star, X } from 'lucide-react';
import type { MenuAddon, MenuItem } from '../../types';

interface DishDetailModalProps {
  item: MenuItem | null;
  shopOpen: boolean;
  durationToOpen: string;
  onClose: () => void;
  onAdd: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
}

const SPICE_LABELS = {
  mild: 'Mild',
  medium: 'Medium spice',
  spicy: 'Spicy',
} as const;

export function DishDetailModal({
  item,
  shopOpen,
  durationToOpen,
  onClose,
  onAdd,
}: DishDetailModalProps) {
  const [selectedAddons, setSelectedAddons] = useState<MenuAddon[]>([]);

  if (!item) return null;

  const isChaat = item.source === 'chaat';
  const addonSum = selectedAddons.reduce((s, a) => s + a.price, 0);
  const total = item.price + addonSum;

  const toggleAddon = (addon: MenuAddon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id) ? prev.filter((a) => a.id !== addon.id) : [...prev, addon]
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-[3px] sm:items-center sm:p-4">
      <div className="animate-sheet-up w-full max-w-lg overflow-hidden rounded-t-3xl bg-white shadow-[0_24px_60px_rgba(0,0,0,0.28)] sm:rounded-3xl">
        <div className="relative aspect-[16/10] w-full bg-[#F3F4F2]">
          <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/20" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish preview"
            className="absolute right-3.5 top-3.5 rounded-full bg-white/95 p-2 text-[#141915] shadow-md transition hover:scale-105 hover:bg-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="absolute bottom-3.5 left-4 flex items-center gap-2">
            <span className="rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#141915] backdrop-blur-sm">
              {item.category}
            </span>
            {item.isSignature && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#D97706] px-2.5 py-1 text-[11px] font-bold text-white">
                <Star className="h-3 w-3 fill-white text-white" />
                Bestseller
              </span>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-[3px] border border-[#2E5D2C]">
                  <span className="h-2 w-2 rounded-full bg-[#2E5D2C]" />
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5A655D]">
                  {isChaat ? 'Chaat by iD' : 'iD Vadapalani'}
                </span>
                {item.spiceLevel && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                    <Flame className="h-2.5 w-2.5" />
                    {SPICE_LABELS[item.spiceLevel]}
                  </span>
                )}
              </div>
              <h2 className="font-display mt-2 text-2xl font-bold leading-tight text-[#141915]">
                {item.name}
              </h2>
              {item.shortDesc && (
                <p className="mt-1 text-xs font-medium text-[#5A655D]">{item.shortDesc}</p>
              )}
            </div>
            <span className="tabular-nums shrink-0 text-2xl font-extrabold tracking-tight text-[#141915]">
              ₹{total}
            </span>
          </div>

          {item.addons && item.addons.length > 0 && (
            <div className="mt-5 border-t border-[#F0F1EE] pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5A655D]">
                Customize Add-ons
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {item.addons.map((addon) => {
                  const active = selectedAddons.some((a) => a.id === addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      disabled={!shopOpen}
                      onClick={() => toggleAddon(addon)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'border-[#2E5D2C] bg-[#2E5D2C] text-white shadow-xs'
                          : 'border-black/[0.08] bg-[#F8F9F7] text-[#141915] hover:border-[#2E5D2C]/40 hover:bg-[#EDF6E5]'
                      } disabled:cursor-not-allowed`}
                    >
                      {active ? '✓ ' : '+ '}
                      {addon.name} (+₹{addon.price})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="mt-6">
            {shopOpen ? (
              <button
                type="button"
                onClick={() => {
                  onAdd(item, selectedAddons);
                  setSelectedAddons([]);
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2E5D2C] py-3.5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(46,93,44,0.25)] transition hover:bg-[#1B3B1A] active:scale-[0.99] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add to Order · ₹{total}
              </button>
            ) : (
              <div className="rounded-full bg-[#F3F4F2] py-3 text-center text-xs font-semibold text-[#5A655D]">
                Closed - Open in {durationToOpen}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
