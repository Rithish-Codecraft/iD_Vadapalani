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
    <section className="mt-8">
      <div className="mb-4 flex items-end justify-between px-0.5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#9A712B]">
            Curated Menu
          </p>
          <h2 className="font-display mt-0.5 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-[#181A17]">
            Explore by Course
          </h2>
        </div>
        <span className="text-xs font-medium tabular-nums text-[#635E55]">
          {categories.length} {categories.length === 1 ? 'category' : 'categories'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4">
        {categories.map((cat, idx) => {
          const isChaat = cat.source === 'chaat';
          const indexLabel = String(idx + 1).padStart(2, '0');
          return (
            <button
              key={cat.name}
              type="button"
              onClick={() => onSelectCategory(cat.name)}
              className="group relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#102317] text-left shadow-[0_2px_6px_rgba(18,38,26,0.06),0_12px_28px_-8px_rgba(18,38,26,0.16)] ring-1 ring-[#12261A]/[0.08] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_4px_10px_rgba(18,38,26,0.08),0_20px_40px_-10px_rgba(18,38,26,0.24)] hover:ring-[#D4A853]/65 active:scale-[0.985] cursor-pointer"
            >
              <img
                src={withDishImageVersion(cat.image)}
                alt={cat.name}
                loading="lazy"
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B1710]/92 via-[#0B1710]/32 to-[#0B1710]/16 transition-opacity group-hover:from-[#0B1710]/95" />

              {/* Top Editorial Index & Count */}
              <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="tabular-nums text-[10px] font-bold tracking-[0.14em] text-[#E5C57B] drop-shadow-xs">
                    {indexLabel}
                  </span>
                  {accentSource === 'all' && isChaat && (
                    <span className="rounded-full bg-[#B45309]/92 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-[#FAF7F2] ring-1 ring-white/15 backdrop-blur-sm">
                      Chaat
                    </span>
                  )}
                </div>
                <span className="tabular-nums rounded-full bg-[#0E1D14]/65 px-2 py-0.5 text-[10px] font-semibold text-[#F6DFAC] ring-1 ring-[#D4A853]/30 backdrop-blur-md">
                  {cat.count}
                </span>
              </div>

              {/* Bottom Title */}
              <div className="absolute inset-x-3.5 bottom-3.5 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display line-clamp-2 text-[18px] font-semibold leading-[1.18] tracking-[-0.015em] text-[#FAF7F2] drop-shadow-xs sm:text-[21px]">
                    {cat.name}
                  </h3>
                  <p className="mt-0.5 text-[11px] font-medium text-[#E5DEC9]/82">
                    {cat.count} {cat.count === 1 ? 'dish' : 'dishes'}
                  </p>
                </div>
                <span className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-white/18 px-2 text-[#FAF7F2] ring-1 ring-white/25 backdrop-blur-md transition-all duration-300 group-hover:translate-x-0.5 group-hover:bg-[#D4A853] group-hover:text-[#12261A] group-hover:ring-[#D4A853] sm:px-2.5">
                  <span className="hidden text-[10px] font-bold tracking-wide sm:inline">
                    Browse
                  </span>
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
