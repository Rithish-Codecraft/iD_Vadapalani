import { ChevronRight } from 'lucide-react';
import type { MenuSource } from '../../types';

export interface CategorySummary {
  name: string;
  source: MenuSource;
  count: number;
  image: string;
}

export const CATEGORY_COVER_IMAGES: Record<string, string> = {
  'Soft Idlis': '/images/dishes/soft-idli.webp',
  'Fresh Vadas': '/images/dishes/medhu-vada.webp',
  'Crisp Dosas': '/images/dishes/ghee-roast-dosa.webp',
  'Tasty Tiffins & Parottas': '/images/dishes/kothu-parotta.webp',
  'Combos & Lunch': '/images/dishes/mini-meals.webp',
  Desserts: '/images/dishes/gulab-jamun.webp',
  Beverages: '/images/dishes/filter-coffee.webp',
  'Laccha Paratha Rolls': '/images/dishes/laccha-roll.webp',
  Chaat: '/images/dishes/pani-puri.webp',
  'Chaat Combos & Desserts': '/images/dishes/pav-bhaji.webp',
  'Chaat Beverages & Mojitos': '/images/dishes/mojito.webp',
};

interface CategoryShowcaseProps {
  categories: CategorySummary[];
  accentSource: 'all' | MenuSource;
  onSelectCategory: (name: string) => void;
}

export function CategoryShowcase({
  categories,
  accentSource,
  onSelectCategory,
}: CategoryShowcaseProps) {
  const railColor = accentSource === 'chaat' ? 'bg-[#E68A00]' : 'bg-[#6B1D1D]';

  return (
    <div className="relative mx-auto mt-4 max-w-xl py-4">
      {/* Vertical Left Accent Rail */}
      <div
        aria-hidden="true"
        className={`absolute bottom-0 left-0 top-0 w-24 rounded-[28px] shadow-inner sm:w-28 ${railColor}`}
      />

      {/* Floating Elevated Category Cards */}
      <div className="relative z-10 space-y-4 pl-11 pr-4 sm:pl-14 sm:pr-5">
        {categories.map((cat) => {
          const isChaat = cat.source === 'chaat';
          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="group relative flex w-full items-center rounded-2xl border border-[#EDE6DD]/70 bg-white py-4 pl-14 pr-12 text-left shadow-[0_8px_24px_rgba(34,24,21,0.08)] transition-all hover:-translate-y-0.5 hover:shadow-[0_12px_30px_rgba(107,29,29,0.14)] active:scale-[0.99] cursor-pointer"
            >
              {/* Overhanging Left Circular Dish Photo */}
              <div className="absolute -left-9 top-1/2 h-[70px] w-[70px] -translate-y-1/2 overflow-hidden rounded-full border-4 border-white bg-[#F3ECE2] shadow-[0_6px_18px_rgba(34,24,21,0.18)] sm:-left-10 sm:h-[78px] sm:w-[78px]">
                <img
                  src={cat.image}
                  alt={cat.name}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
              </div>

              {/* Center Title & Count */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#221815] sm:text-xl">
                    {cat.name}
                  </h2>
                  {accentSource === 'all' && isChaat && (
                    <span className="rounded-full border border-[#F5D49B] bg-[#FFF4E0] px-2 py-0.5 text-[10px] font-bold text-[#B86A00]">
                      Chaat by iD
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-semibold text-[#6E6057]">
                  {cat.count} {cat.count === 1 ? 'item' : 'items'}
                </p>
              </div>

              {/* Overhanging Right Circular Chevron */}
              <span
                className={`absolute -right-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_5px_14px_rgba(34,24,21,0.12)] ring-1 ring-[#EDE6DD] transition-transform group-hover:translate-x-0.5 ${
                  isChaat ? 'text-[#E68A00]' : 'text-[#6B1D1D]'
                }`}
              >
                <ChevronRight className="h-5 w-5 stroke-[2.5]" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
