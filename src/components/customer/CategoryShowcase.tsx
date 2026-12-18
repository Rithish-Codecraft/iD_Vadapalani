import { ChevronRight } from 'lucide-react';
import type { MenuSource } from '../../types';

export interface CategorySummary {
  name: string;
  source: MenuSource;
  count: number;
  image: string;
}

export const CATEGORY_COVER_IMAGES: Record<string, string> = {
  'Soft Idlis': '/images/dishes/id-001.webp',
  'Fresh Vadas': '/images/dishes/id-006.webp',
  'Crisp Dosas': '/images/dishes/id-010.webp',
  'Tasty Tiffins & Parottas': '/images/dishes/id-024.webp',
  'Combos & Lunch': '/images/dishes/id-031.webp',
  Desserts: '/images/dishes/id-035.webp',
  Beverages: '/images/dishes/id-038.webp',
  'Laccha Paratha Rolls': '/images/dishes/cht-002.webp',
  Chaat: '/images/dishes/cht-004.webp',
  'Chaat Combos & Desserts': '/images/dishes/cht-015.webp',
  'Chaat Beverages & Mojitos': '/images/dishes/cht-019.webp',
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
  const railColor =
    accentSource === 'chaat'
      ? 'bg-gradient-to-b from-[#B45309] to-[#D97706]'
      : 'bg-gradient-to-b from-[#14532D] to-[#1E824C]';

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
              className="group relative flex w-full items-center rounded-2xl border border-[#1E824C]/25 bg-white py-4 pl-14 pr-12 text-left shadow-[0_8px_24px_rgba(15,41,24,0.07)] transition-all hover:-translate-y-0.5 hover:border-[#1E824C]/50 hover:shadow-[0_12px_28px_rgba(21,128,61,0.14)] active:scale-[0.99] cursor-pointer"
            >
              {/* Overhanging Left Circular Dish Photo */}
              <div className="absolute -left-9 top-1/2 h-[70px] w-[70px] -translate-y-1/2 overflow-hidden rounded-full border-4 border-white bg-[#E3F4E8] shadow-[0_6px_18px_rgba(15,41,24,0.16)] sm:-left-10 sm:h-[78px] sm:w-[78px]">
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
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#14532D] sm:text-xl">
                    {cat.name}
                  </h2>
                  {accentSource === 'all' && isChaat && (
                    <span className="rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                      Chaat by iD
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-semibold text-[#1E824C]">
                  {cat.count} {cat.count === 1 ? 'item' : 'items'}
                </p>
              </div>

              {/* Overhanging Right Circular Chevron */}
              <span
                className={`absolute -right-4 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_5px_14px_rgba(15,41,24,0.1)] ring-1 ring-[#1E824C] transition-transform group-hover:translate-x-0.5 ${
                  isChaat ? 'text-[#D97706]' : 'text-[#1E824C]'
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
