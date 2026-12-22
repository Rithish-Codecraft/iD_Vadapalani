import { ArrowRight } from 'lucide-react';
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
  return (
    <section className="mt-4">
      <div className="mb-3 flex items-baseline justify-between px-0.5">
        <h2 className="font-display text-lg font-bold tracking-tight text-[#141915]">
          Explore Menu
        </h2>
        <span className="text-xs font-medium text-[#5A655D]">
          {categories.length} {categories.length === 1 ? 'category' : 'categories'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {categories.map((cat) => {
          const isChaat = cat.source === 'chaat';
          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#141915] text-left shadow-[0_2px_10px_rgba(20,25,21,0.08)] ring-1 ring-black/[0.04] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(20,25,21,0.16)] active:scale-[0.985] cursor-pointer"
            >
              <img
                src={cat.image}
                alt={cat.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/82 via-black/28 to-black/10 transition-opacity group-hover:from-black/88" />

              {/* Top Badges */}
              <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
                {accentSource === 'all' && isChaat ? (
                  <span className="rounded-full bg-[#D97706]/90 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-sm">
                    Chaat by iD
                  </span>
                ) : (
                  <span />
                )}
                <span className="tabular-nums rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white/95 backdrop-blur-md">
                  {cat.count}
                </span>
              </div>

              {/* Bottom Title */}
              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display line-clamp-2 text-[15px] font-bold leading-snug text-white drop-shadow-xs sm:text-[17px]">
                    {cat.name}
                  </h3>
                  <p className="mt-0.5 text-[10px] font-medium text-white/80">
                    {cat.count} {cat.count === 1 ? 'dish' : 'dishes'}
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition-all duration-300 group-hover:translate-x-0.5 group-hover:bg-white group-hover:text-[#1B3B1A]">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
