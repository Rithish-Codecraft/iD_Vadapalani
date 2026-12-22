import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChefHat,
  ShoppingBag,
  Sparkles,
  UtensilsCrossed,
  X,
} from 'lucide-react';

interface NavigationGuideModalProps {
  open: boolean;
  tableNumber: string;
  onClose: () => void;
  onStartOrdering: () => void;
}

export function NavigationGuideModal({
  open,
  tableNumber,
  onClose,
  onStartOrdering,
}: NavigationGuideModalProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const steps = [
    {
      icon: UtensilsCrossed,
      title: 'Confirm Your Table',
      body: `Your QR sets Table ${tableNumber} automatically. Tap the Table pill in the top-right anytime to switch tables or update guest count.`,
      hint: 'Tip: You can place multiple orders for the same table.',
    },
    {
      icon: Sparkles,
      title: 'Browse Courses & Add Dishes',
      body: "Tap any course card arrow or swipe Chef's Signatures. Tap '+ ADD' for instant ordering, or tap 'Customize →' on a dish to add toppings and jump straight to booking.",
      hint: 'Tip: Use the All / South Indian / Chaat switch to filter fast.',
    },
    {
      icon: ShoppingBag,
      title: 'Review & Book Your Order',
      body: "Tap 'Book Order →' on the bottom bar (or Step 3 in the guide bar), add optional cooking notes or Loyalty details, and tap 'Book Order →' to send to the kitchen.",
      hint: 'Tip: Bills above ₹100 unlock iD Loyalty Rewards.',
    },
    {
      icon: ChefHat,
      title: 'Track Live to Your Table',
      body: 'Watch real-time status updates (Received → In Kitchen → Delivered) right at the top of your menu while our chefs prepare your meal fresh.',
      hint: 'Tip: Add extra drinks or desserts anytime with another quick tap.',
    },
  ];

  const current = steps[stepIndex];
  const Icon = current.icon;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1A12]/62 p-0 backdrop-blur-[4px] sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nav-guide-title"
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full max-w-md overflow-hidden rounded-t-3xl border border-[#E7DFD1] bg-[#FAF7F2] shadow-[0_24px_64px_rgba(18,38,26,0.32)] sm:rounded-3xl"
      >
        {/* Dark-Pine Editorial Header */}
        <div className="pine-luxury-surface flex items-center justify-between px-6 py-4 text-[#FAF7F2]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#DFBE78]">
              Guest Guide · Step {stepIndex + 1} of {steps.length}
            </p>
            <h2
              id="nav-guide-title"
              className="font-display mt-0.5 text-xl font-semibold tracking-[-0.015em] text-white"
            >
              How to Order
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close guide"
            onClick={onClose}
            className="rounded-full bg-white/10 p-1.5 text-[#FAF7F2] transition hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Step Body */}
        <div className="bg-white px-6 py-7 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F9F2E3] text-[#B5883B] ring-1 ring-[#E7D4AD]">
            <Icon className="h-7 w-7" />
          </div>

          <h3 className="font-display mt-4 text-2xl font-semibold tracking-[-0.02em] text-[#181A17]">
            {current.title}
          </h3>
          <p className="mx-auto mt-2.5 max-w-sm text-[13px] leading-relaxed text-[#635E55]">
            {current.body}
          </p>

          <p className="mt-4 inline-block rounded-full bg-[#FAF7F2] px-3.5 py-1.5 text-[11px] font-semibold text-[#8B6422] ring-1 ring-[#E7DFD1]">
            {current.hint}
          </p>

          {/* Clickable Progress Dots */}
          <div className="mt-6 flex items-center justify-center gap-2">
            {steps.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
                onClick={() => setStepIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex
                    ? 'w-7 bg-[#12261A]'
                    : 'w-2 bg-[#D7CCB8] hover:bg-[#B5883B]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-[#E7DFD1] bg-[#FAF7F2] px-5 py-4">
          {isFirst ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-xs font-semibold text-[#635E55] transition hover:bg-[#EDE6D8] hover:text-[#181A17] cursor-pointer"
            >
              Skip
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#12261A]/12 bg-white px-4 py-2 text-xs font-semibold text-[#181A17] transition hover:bg-[#F2ECE1] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </button>
          )}

          {isLast ? (
            <button
              type="button"
              onClick={onStartOrdering}
              className="inline-flex items-center gap-2 rounded-full bg-[#12261A] px-5 py-2.5 text-xs font-bold text-[#FAF7F2] shadow-[0_6px_18px_rgba(18,38,26,0.28)] ring-1 ring-[#B5883B]/40 transition hover:bg-[#1E4428] cursor-pointer"
            >
              <span>Start Ordering</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#E5C57B]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
              className="inline-flex items-center gap-2 rounded-full bg-[#12261A] px-5 py-2.5 text-xs font-bold text-[#FAF7F2] shadow-[0_6px_18px_rgba(18,38,26,0.25)] ring-1 ring-[#B5883B]/35 transition hover:bg-[#1E4428] cursor-pointer"
            >
              <span>Next Step</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#E5C57B]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
