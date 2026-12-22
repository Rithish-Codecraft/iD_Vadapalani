import { useState } from 'react';
import { ArrowRight, Award, CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { LOYALTY_PROGRAM } from '../../data/loyaltyData';
import { MENU_META } from '../../data/menuData';
import type { CartItem, LoyaltyInfo } from '../../types';

interface CartDrawerProps {
  open: boolean;
  tableNumber: string;
  nextTableOrderNo: number;
  guestCount: number;
  items: CartItem[];
  loyaltyMinBill?: number;
  taxNote?: string;
  onClose: () => void;
  onUpdateQty: (key: string, delta: number) => void;
  onClear: () => void;
  onSubmitOrder: (notes: string, loyalty?: LoyaltyInfo) => Promise<void>;
}

export function CartDrawer({
  open,
  tableNumber,
  nextTableOrderNo,
  guestCount,
  items,
  loyaltyMinBill,
  taxNote,
  onClose,
  onUpdateQty,
  onClear,
  onSubmitOrder,
}: CartDrawerProps) {
  const [notes, setNotes] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const subtotal = items.reduce((sum, ci) => {
    const addonCost = ci.selectedAddons.reduce((a, b) => a + b.price, 0);
    return sum + (ci.item.price + addonCost) * ci.quantity;
  }, 0);

  const effectiveMinBill = loyaltyMinBill ?? LOYALTY_PROGRAM.minBillAmount;
  const loyaltyThreshold = effectiveMinBill + 1;
  const loyaltyEligible = subtotal > effectiveMinBill;
  const amountNeeded = Math.max(0, loyaltyThreshold - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / loyaltyThreshold) * 100));
  const orderCode = `T${tableNumber}-${String(nextTableOrderNo).padStart(2, '0')}`;

  const handlePlaceOrder = async () => {
    if (items.length === 0 || submitting) return;
    const trimmedPhone = customerPhone.replace(/\D/g, '');
    if (trimmedPhone && trimmedPhone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number for iD Loyalty.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const hasLoyaltyInput = Boolean(customerName.trim() || trimmedPhone);
      await onSubmitOrder(
        notes,
        hasLoyaltyInput
          ? {
              name: customerName.trim() || undefined,
              phone: trimmedPhone || undefined,
              eligible: loyaltyEligible,
            }
          : undefined
      );
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#0D1A12]/60 backdrop-blur-[4px] sm:items-center sm:p-4">
      <div className="animate-sheet-up flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-[#E7DFD1] bg-white shadow-[0_24px_60px_rgba(18,38,26,0.3)] sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E7DFD1] bg-[#FAF7F2] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#12261A] text-[#E5C57B] shadow-xs ring-1 ring-[#B5883B]/40">
              <ShoppingBag className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.2em] text-[#9A712B]">
                Step 3 of 3 · Review &amp; Book Order
              </p>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-bold text-[#1A1A18]">
                  Table {tableNumber} · Order #{String(nextTableOrderNo).padStart(2, '0')}
                </h2>
                <span className="rounded-md bg-[#EDE6D8] px-2 py-0.5 text-[10px] font-bold text-[#635E55]">
                  {orderCode}
                </span>
              </div>
              <p className="text-xs font-medium text-[#635E55]">
                {guestCount} {guestCount === 1 ? 'Guest' : 'Guests'} ·{' '}
                {items.reduce((s, i) => s + i.quantity, 0)} items
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-[#635E55] transition hover:bg-red-50 hover:text-red-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              aria-label="Close cart"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#635E55] transition hover:bg-[#EDE6D8] hover:text-[#1A1A18] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto bg-[#FAF7F2] p-4 sm:p-5">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D7CCB8] bg-white p-10 text-center">
              <p className="font-display text-xl font-bold text-[#1A1A18]">
                Your table order is empty
              </p>
              <p className="mt-1 text-xs text-[#635E55]">
                Tap + ADD on any dish to start building your order.
              </p>
            </div>
          ) : (
            <>
              {/* Itemized List */}
              <div className="surface-card divide-y divide-[#EFE8DC] overflow-hidden rounded-2xl">
                {items.map((ci) => {
                  const addonSum = ci.selectedAddons.reduce((a, b) => a + b.price, 0);
                  const unitTotal = ci.item.price + addonSum;
                  return (
                    <div key={ci.key} className="flex items-center gap-3 p-3.5">
                      <img
                        src={ci.item.image}
                        alt={ci.item.name}
                        className="h-12 w-12 shrink-0 rounded-xl bg-[#F2ECE1] object-cover ring-1 ring-black/[0.04]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold tracking-[-0.01em] text-[#181A17]">
                          {ci.item.name}
                        </p>
                        {ci.selectedAddons.length > 0 && (
                          <p className="mt-0.5 text-[11px] font-medium text-[#8B6422]">
                            + {ci.selectedAddons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                          </p>
                        )}
                        <p className="mt-0.5 tabular-nums text-xs text-[#635E55]">
                          ₹{unitTotal} × {ci.quantity}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="inline-flex items-center rounded-full bg-[#EAF2E4] ring-1 ring-[#1E4428]/20">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, -1)}
                            className="rounded-l-full px-2 py-1 text-[#12261A] transition hover:bg-[#1E4428]/10 cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-nums min-w-[20px] text-center text-xs font-bold text-[#12261A]">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, 1)}
                            className="rounded-r-full px-2 py-1 text-[#12261A] transition hover:bg-[#1E4428]/10 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="tabular-nums min-w-[48px] text-right text-sm font-bold text-[#12261A]">
                          ₹{unitTotal * ci.quantity}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Subtle Kitchen Note */}
              <div className="rounded-2xl border border-[#E7DFD1] bg-white p-3 shadow-[0_1px_3px_rgba(18,38,26,0.02)]">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Cooking note: Less spicy / No onion / Extra chutney"
                  className="w-full rounded-xl bg-[#FAF7F2] px-3.5 py-2.5 text-xs font-medium text-[#1A1A18] placeholder:text-[#928B7E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#B5883B]/25 transition"
                />
              </div>

              {/* iD Loyalty Rewards Nudge + Signup */}
              <div
                className={`rounded-2xl border p-4 ${
                  loyaltyEligible
                    ? 'border-[#CFE0C5] bg-[#EAF2E4]/85'
                    : 'border-[#E7D4AD] bg-[#F9F2E3]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award
                      className={`h-4 w-4 shrink-0 ${
                        loyaltyEligible ? 'text-[#1E4428]' : 'text-[#B5883B]'
                      }`}
                    />
                    <span className="text-xs font-bold text-[#1A1A18]">
                      {loyaltyEligible
                        ? 'iD Loyalty Rewards Unlocked!'
                        : `Add ₹${amountNeeded} more to unlock Loyalty Rewards`}
                    </span>
                  </div>
                  {loyaltyEligible && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#12261A] px-2.5 py-0.5 text-[10px] font-bold text-[#E5C57B]">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  )}
                </div>

                {!loyaltyEligible && (
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E7D4AD]">
                    <div
                      style={{ width: `${progressPct}%` }}
                      className="h-full rounded-full bg-[#B5883B] transition-all duration-300"
                    />
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest Name (optional)"
                    className="rounded-xl border border-[#E2D8C8] bg-white px-3 py-2 text-xs font-medium text-[#1A1A18] placeholder:text-[#928B7E] focus:border-[#B5883B] focus:outline-none"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit Mobile (optional)"
                    className="rounded-xl border border-[#E2D8C8] bg-white px-3 py-2 text-xs font-medium text-[#1A1A18] placeholder:text-[#928B7E] focus:border-[#B5883B] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        {items.length > 0 && (
          <div className="border-t border-[#E7DFD1] bg-white px-5 py-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#635E55]">Order Total</p>
                <p className="text-[11px] text-[#928B7E]">{taxNote ?? MENU_META.taxNote}</p>
              </div>
              <p className="font-display tabular-nums text-3xl font-bold tracking-tight text-[#12261A]">
                ₹{subtotal}
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceOrder}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#12261A] px-5 py-3.5 text-sm font-bold text-[#FAF7F2] shadow-[0_8px_22px_rgba(18,38,26,0.3)] ring-1 ring-[#B5883B]/40 transition hover:bg-[#1E4428] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                'Sending to Kitchen...'
              ) : (
                <>
                  <span>
                    Book Order · Table {tableNumber} · ₹{subtotal}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#E5C57B]" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
