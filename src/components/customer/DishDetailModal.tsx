import { useState } from 'react';
import { ArrowRight, Flame, Plus, Star, X } from 'lucide-react';
import type { MenuAddon, MenuItem } from '../../types';

interface DishDetailModalProps {
  item: MenuItem | null;
  shopOpen: boolean;
  durationToOpen: string;
  onClose: () => void;
  onAdd: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
  onAddAndBook?: (item: MenuItem, selectedAddons: MenuAddon[]) => void;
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
  onAddAndBook,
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1A12]/60 p-0 backdrop-blur-[4px] sm:items-center sm:p-4">
      <div className="animate-sheet-up w-full max-w-lg overflow-hidden rounded-t-3xl border border-[#E7DFD1] bg-[#FAF7F2] shadow-[0_24px_60px_rgba(18,38,26,0.3)] sm:rounded-3xl">
        <div className="relative aspect-[16/10] w-full bg-[#F2ECE1]">
          <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D1A12]/65 via-transparent to-[#0D1A12]/20" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dish preview"
            className="absolute right-3.5 top-3.5 rounded-full bg-[#FAF7F2]/95 p-2 text-[#12261A] shadow-md transition hover:scale-105 hover:bg-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="absolute bottom-3.5 left-4 flex items-center gap-2">
            <span className="rounded-full bg-[#FAF7F2]/92 px-2.5 py-1 text-[11px] font-semibold text-[#12261A] backdrop-blur-sm">
              {item.category}
            </span>
            {item.isSignature && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#12261A]/85 px-2.5 py-1 text-[11px] font-bold text-[#E8CA82] ring-1 ring-[#D4A853]/45 backdrop-blur-sm">
                <Star className="h-3 w-3 fill-[#D4A853] text-[#D4A853]" />
                Signature
              </span>
            )}
          </div>
        </div>

        <div className="bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-4 w-4 items-center justify-center rounded-[3px] border border-[#1E4428]">
                  <span className="h-2 w-2 rounded-full bg-[#1E4428]" />
                </span>
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#9A712B]">
                  {isChaat ? 'Chaat by iD' : 'iD Vadapalani'}
                </span>
                {item.spiceLevel && (
                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[#E7D4AD] bg-[#F9F2E3] px-2 py-0.5 text-[10px] font-semibold text-[#8B6422]">
                    <Flame className="h-2.5 w-2.5" />
                    {SPICE_LABELS[item.spiceLevel]}
                  </span>
                )}
              </div>
              <h2 className="font-display mt-2 text-2xl font-semibold leading-tight tracking-[-0.02em] text-[#181A17] sm:text-[28px]">
                {item.name}
              </h2>
              {item.shortDesc && (
                <p className="mt-1 text-xs font-medium text-[#635E55]">{item.shortDesc}</p>
              )}
            </div>
            <span className="font-display tabular-nums shrink-0 text-3xl font-bold tracking-tight text-[#12261A]">
              ₹{total}
            </span>
          </div>

          {item.addons && item.addons.length > 0 && (
            <div className="mt-5 border-t border-[#EFE8DC] pt-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#635E55]">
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
                          ? 'border-[#12261A] bg-[#12261A] text-[#FAF7F2] shadow-xs'
                          : 'border-[#E2D8C8] bg-[#FAF7F2] text-[#1A1A18] hover:border-[#B5883B]/55 hover:bg-[#F9F2E3]/70'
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

          <div className="mt-6 space-y-2.5">
            {shopOpen ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onAdd(item, selectedAddons);
                    setSelectedAddons([]);
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#12261A] py-3.5 text-sm font-bold text-[#FAF7F2] shadow-[0_8px_22px_rgba(18,38,26,0.28)] ring-1 ring-[#B5883B]/40 transition hover:bg-[#1E4428] active:scale-[0.99] cursor-pointer"
                >
                  <Plus className="h-4 w-4 text-[#E5C57B]" />
                  <span>Add to Order · ₹{total}</span>
                  <ArrowRight className="h-4 w-4 text-[#E5C57B]" />
                </button>
                {onAddAndBook && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddAndBook(item, selectedAddons);
                      setSelectedAddons([]);
                      onClose();
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-full border border-[#B5883B]/55 bg-[#F9F2E3] py-3 text-xs font-bold text-[#8B6422] transition hover:border-[#B5883B] hover:bg-[#F3E5C8] active:scale-[0.99] cursor-pointer"
                  >
                    <span>Add &amp; Book Order Now</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
                <p className="text-center text-[11px] font-medium text-[#928B7E]">
                  Next: Review &amp; book your order from the bottom bar
                </p>
              </>
            ) : (
              <div className="rounded-full bg-[#F2ECE1] py-3 text-center text-xs font-semibold text-[#635E55]">
                Closed - Open in {durationToOpen}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
