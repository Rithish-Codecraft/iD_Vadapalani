import { ArrowRight, CheckCircle2, HelpCircle } from 'lucide-react';

interface OrderStepGuideProps {
  tableNumber: string;
  guestCount: number;
  selectedCategory: string | null;
  cartCount: number;
  cartSubtotal: number;
  activeOrderCount: number;
  shopOpen: boolean;
  onOpenTableModal: () => void;
  onGoToMenu: () => void;
  onOpenCart: () => void;
  onOpenGuide: () => void;
}

export function OrderStepGuide({
  tableNumber,
  guestCount,
  selectedCategory,
  cartCount,
  cartSubtotal,
  activeOrderCount,
  shopOpen,
  onOpenTableModal,
  onGoToMenu,
  onOpenCart,
  onOpenGuide,
}: OrderStepGuideProps) {
  const hasCart = cartCount > 0;
  const canBook = hasCart && shopOpen;

  const contextualTip = !shopOpen
    ? 'Kitchen currently closed — browse the menu freely.'
    : hasCart
    ? "Next: Tap 'Book Order →' to review your dishes and send to the kitchen."
    : selectedCategory !== null
    ? "Tap '+ ADD' on any dish, or tap 'Customize →' to add toppings."
    : activeOrderCount > 0
    ? 'Your order is live above — add more dishes anytime or track progress.'
    : "Step 1: Pick a course below or swipe Chef's Signatures to start building your order.";

  return (
    <section
      aria-label="Order step guide"
      className="surface-card mb-3 rounded-2xl p-3 sm:px-4 sm:py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        {/* Step 1: Table */}
        <button
          type="button"
          onClick={onOpenTableModal}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#EAF2E4] px-3 py-1.5 text-[11px] font-bold text-[#1E4428] ring-1 ring-[#CFE0C5] transition hover:bg-[#DFECD6] cursor-pointer"
        >
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#1E4428]" />
          <span>
            Table {tableNumber} · {guestCount}G
          </span>
        </button>

        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#B8AE9E]" aria-hidden="true" />

        {/* Step 2: Pick Dishes */}
        <button
          type="button"
          onClick={onGoToMenu}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
            hasCart
              ? 'bg-[#EAF2E4] text-[#1E4428] ring-1 ring-[#CFE0C5] hover:bg-[#DFECD6]'
              : 'bg-[#F9F2E3] text-[#8B6422] ring-1 ring-[#E7D4AD] hover:bg-[#F3E6CA]'
          }`}
        >
          {hasCart ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#1E4428]" />
          ) : (
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#B5883B] text-[10px] font-extrabold text-white">
              2
            </span>
          )}
          <span>{hasCart ? `${cartCount} in order` : 'Pick Dishes'}</span>
        </button>

        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#B8AE9E]" aria-hidden="true" />

        {/* Step 3: Book Order -> */}
        <button
          type="button"
          disabled={!canBook}
          title={
            !shopOpen
              ? 'Kitchen is currently closed'
              : hasCart
              ? 'Open cart to review and book your order'
              : 'Add at least one dish to book your order'
          }
          onClick={onOpenCart}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition ${
            canBook
              ? 'bg-[#12261A] text-[#FAF7F2] shadow-[0_4px_14px_rgba(18,38,26,0.22)] ring-1 ring-[#B5883B]/45 hover:bg-[#1E4428] cursor-pointer'
              : 'bg-[#F2ECE1] text-[#928B7E] ring-1 ring-[#E7DFD1] cursor-not-allowed'
          }`}
        >
          <span>{canBook ? `Book Order · ₹${cartSubtotal}` : '3. Book Order'}</span>
          <ArrowRight
            className={`h-3.5 w-3.5 shrink-0 ${canBook ? 'text-[#E5C57B]' : 'text-[#A9A091]'}`}
          />
        </button>
      </div>

      {/* Micro-Guidance Line + How to Order Trigger */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8DC] pt-2">
        <p className="text-[11px] font-medium leading-snug text-[#635E55]">{contextualTip}</p>
        <button
          type="button"
          onClick={onOpenGuide}
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-bold text-[#9A712B] transition hover:text-[#12261A] cursor-pointer"
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span>How to Order</span>
        </button>
      </div>
    </section>
  );
}
