import { useState } from 'react';
import { Award, CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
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
  const loyaltyThreshold = effectiveMinBill + 1; // > ₹100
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#FFFFFF] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#C7E9A5] bg-[#F3FBE6] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E5D2C] text-white">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-[#1B3B1A]">
                  Table {tableNumber} · Order #{String(nextTableOrderNo).padStart(2, '0')}
                </h2>
                <span className="rounded-full bg-[#F3FBE6] px-2 py-0.5 text-[10px] font-bold text-[#1B3B1A]">
                  {orderCode}
                </span>
              </div>
              <p className="text-xs font-medium text-[#2E5D2C]">
                {guestCount} {guestCount === 1 ? 'Guest' : 'Guests'} ·{' '}
                {items.reduce((s, i) => s + i.quantity, 0)} items
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[#2E5D2C] hover:bg-white/70 hover:text-[#2E5D2C] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              aria-label="Close cart"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#2E5D2C] hover:bg-white/70 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-[#F3FBE6] p-5">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#5B8F43]/40 bg-white p-8 text-center">
              <p className="font-display text-base font-semibold text-[#1B3B1A]">
                Your table order is empty
              </p>
              <p className="mt-1 text-xs text-[#2E5D2C]">
                Tap + ADD on any dish to build your order in 2–3 clicks.
              </p>
            </div>
          ) : (
            <>
              {/* Itemized List */}
              <div className="divide-y divide-[#C7E9A5] rounded-2xl border border-[#C7E9A5] bg-white">
                {items.map((ci) => {
                  const addonSum = ci.selectedAddons.reduce((a, b) => a + b.price, 0);
                  const unitTotal = ci.item.price + addonSum;
                  return (
                    <div key={ci.key} className="flex items-center gap-3 p-3.5">
                      <img
                        src={ci.item.image}
                        alt={ci.item.name}
                        className="h-12 w-12 shrink-0 rounded-[10px] border border-[#C7E9A5] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#1B3B1A]">{ci.item.name}</p>
                        {ci.selectedAddons.length > 0 && (
                          <p className="mt-0.5 text-[11px] font-semibold text-[#92400E]">
                            + {ci.selectedAddons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                          </p>
                        )}
                        <p className="mt-0.5 tabular-nums text-xs text-[#2E5D2C]">
                          ₹{unitTotal} × {ci.quantity}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="inline-flex items-center rounded-full border border-[#2E5D2C] bg-[#F3FBE6]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, -1)}
                            className="rounded-l-full px-2 py-1 text-[#2E5D2C] hover:bg-[#2E5D2C]/15 cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-nums min-w-[20px] text-center text-xs font-extrabold text-[#1B3B1A]">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, 1)}
                            className="rounded-r-full px-2 py-1 text-[#2E5D2C] hover:bg-[#2E5D2C]/15 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="tabular-nums min-w-[48px] text-right text-sm font-bold text-[#1B3B1A]">
                          ₹{unitTotal * ci.quantity}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Subtle Kitchen Note */}
              <div className="rounded-2xl border border-[#C7E9A5] bg-white p-3.5">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Cooking note: Less spicy / No onion / Extra chutney"
                  className="w-full rounded-xl border border-[#C7E9A5] bg-[#F3FBE6] px-3 py-2 text-xs text-[#1B3B1A] placeholder:text-[#1B3B1A]/60 focus:border-[#5B8F43] focus:bg-white focus:outline-none"
                />
              </div>

              {/* iD Loyalty Rewards Nudge + Signup */}
              <div
                className={`rounded-2xl border p-4 ${
                  loyaltyEligible
                    ? 'border-[#5B8F43]/40 bg-[#F3FBE6]'
                    : 'border-[#FDE68A] bg-[#FEF3C7]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award
                      className={`h-4 w-4 shrink-0 ${
                        loyaltyEligible ? 'text-[#2E5D2C]' : 'text-[#D97706]'
                      }`}
                    />
                    <span className="text-xs font-extrabold text-[#1B3B1A]">
                      {loyaltyEligible
                        ? 'iD Loyalty Rewards Unlocked!'
                        : `Add ₹${amountNeeded} more to unlock Loyalty Rewards!`}
                    </span>
                  </div>
                  {loyaltyEligible && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#2E5D2C] px-2 py-0.5 text-[10px] font-bold text-white">
                      <CheckCircle2 className="h-3 w-3" />
                      Active
                    </span>
                  )}
                </div>

                {!loyaltyEligible && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#FDE68A]/70">
                    <div
                      style={{ width: `${progressPct}%` }}
                      className="h-full rounded-full bg-[#D97706] transition-all"
                    />
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest Name (optional)"
                    className="rounded-xl border border-[#5B8F43]/40 bg-white px-3 py-2 text-xs text-[#1B3B1A] placeholder:text-[#1B3B1A]/60 focus:border-[#5B8F43] focus:outline-none"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit Mobile (optional)"
                    className="rounded-xl border border-[#5B8F43]/40 bg-white px-3 py-2 text-xs text-[#1B3B1A] placeholder:text-[#1B3B1A]/60 focus:border-[#5B8F43] focus:outline-none"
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
          <div className="border-t border-[#C7E9A5] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-[#2E5D2C]">Order Total</p>
                <p className="text-[11px] text-[#1B3B1A]/70">{taxNote ?? MENU_META.taxNote}</p>
              </div>
              <p className="tabular-nums text-xl font-extrabold text-[#1B3B1A]">₹{subtotal}</p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceOrder}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-[#2E5D2C] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-[#2E5D2C]/25 transition hover:bg-[#1B3B1A] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Sending to Kitchen...'
                : `Place Order · Table ${tableNumber} · ₹${subtotal}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
