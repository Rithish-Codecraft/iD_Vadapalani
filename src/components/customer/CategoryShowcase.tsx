import { ArrowRight } from 'lucide-react';
import { withDishImageVersion } from '../../services/catalogService';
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
    <section className="mt-7">
      <div className="mb-3.5 flex items-end justify-between px-0.5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9A712B]">
            Curated Menu
          </p>
          <h2 className="font-display mt-0.5 text-2xl font-bold leading-tight tracking-tight text-[#1A1A18]">
            Explore by Course
          </h2>
        </div>
        <span className="text-xs font-medium text-[#635E55]">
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
              className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#12261A] text-left shadow-[0_4px_16px_rgba(18,38,26,0.08)] ring-1 ring-[#D4A853]/0 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_rgba(18,38,26,0.18)] hover:ring-[#D4A853]/60 active:scale-[0.985] cursor-pointer"
            >
              <img
                src={withDishImageVersion(cat.image)}
                alt={cat.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E1B13]/90 via-[#0E1B13]/28 to-[#0E1B13]/10 transition-opacity group-hover:from-[#0E1B13]/94" />

              {/* Top Badges */}
              <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
                {accentSource === 'all' && isChaat ? (
                  <span className="rounded-full bg-[#B45309]/92 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#FAF7F2] ring-1 ring-white/15 backdrop-blur-sm">
                    Chaat by iD
                  </span>
                ) : (
                  <span />
                )}
                <span className="tabular-nums rounded-full bg-[#12261A]/60 px-2 py-0.5 text-[10px] font-semibold text-[#F6DFAC] ring-1 ring-[#D4A853]/30 backdrop-blur-md">
                  {cat.count}
                </span>
              </div>

              {/* Bottom Title */}
              <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display line-clamp-2 text-[17px] font-bold leading-snug text-[#FAF7F2] drop-shadow-xs sm:text-[19px]">
                    {cat.name}
                  </h3>
                  <p className="mt-0.5 text-[10px] font-medium text-[#E6DFD1]/80">
                    {cat.count} {cat.count === 1 ? 'dish' : 'dishes'}
                  </p>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/18 text-[#FAF7F2] ring-1 ring-white/20 backdrop-blur-md transition-all duration-300 group-hover:translate-x-0.5 group-hover:bg-[#D4A853] group-hover:text-[#12261A] group-hover:ring-[#D4A853]">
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
