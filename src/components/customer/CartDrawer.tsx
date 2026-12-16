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

  const loyaltyEligible = subtotal > LOYALTY_PROGRAM.minBillAmount;
  const amountNeeded = Math.max(0, LOYALTY_PROGRAM.minBillAmount + 1 - subtotal);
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
    } catch {
      setError('Could not place order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] sm:items-center sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#F8F3EA] shadow-2xl sm:rounded-3xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E4D8C5] bg-white px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7A1F18]/10 text-[#7A1F18]">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold text-[#241914]">
                  Table {tableNumber} · Order #{String(nextTableOrderNo).padStart(2, '0')}
                </h2>
                <span className="rounded-md bg-[#EFE7D8] px-2 py-0.5 text-[10px] font-bold text-[#7A1F18]">
                  {orderCode}
                </span>
              </div>
              <p className="text-xs font-medium text-[#6B5B4E]">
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
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-[#6B5B4E] hover:bg-[#F8F3EA] hover:text-[#7A1F18] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
            <button
              type="button"
              aria-label="Close cart"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#5C4E44] hover:bg-[#F8F3EA] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D8CBB8] bg-white p-8 text-center">
              <p className="font-display text-base font-semibold text-[#241914]">
                Your table order is empty
              </p>
              <p className="mt-1 text-xs text-[#6B5B4E]">
                Select freshly steamed idlis, crisp dosas, or chaat items from the menu.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#EFE7D8] rounded-2xl border border-[#E4D8C5] bg-white">
                {items.map((ci) => {
                  const addonSum = ci.selectedAddons.reduce((a, b) => a + b.price, 0);
                  const unitTotal = ci.item.price + addonSum;
                  return (
                    <div key={ci.key} className="flex items-center gap-3 p-3.5">
                      <img
                        src={ci.item.image}
                        alt={ci.item.name}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover border border-[#E4D8C5]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#241914]">{ci.item.name}</p>
                        {ci.selectedAddons.length > 0 && (
                          <p className="mt-0.5 text-[11px] font-medium text-[#B45309]">
                            + {ci.selectedAddons.map((a) => `${a.name} (₹${a.price})`).join(', ')}
                          </p>
                        )}
                        <p className="mt-0.5 tabular-nums text-xs text-[#6B5B4E]">
                          ₹{unitTotal} × {ci.quantity}
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="inline-flex items-center rounded-lg border border-[#E4D8C5] bg-[#F8F3EA]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, -1)}
                            className="rounded-l-lg px-2 py-1 text-[#7A1F18] hover:bg-[#EFE7D8] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-nums min-w-[20px] text-center text-xs font-bold">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(ci.key, 1)}
                            className="rounded-r-lg px-2 py-1 text-[#7A1F18] hover:bg-[#EFE7D8] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="tabular-nums min-w-[48px] text-right text-sm font-bold text-[#241914]">
                          ₹{unitTotal * ci.quantity}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Cooking instructions */}
              <div className="rounded-2xl border border-[#E4D8C5] bg-white p-3.5">
                <label className="block text-xs font-bold text-[#4B3F37]">
                  Kitchen / Spice Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Less spicy, extra coconut chutney, coffee last"
                  className="mt-1.5 w-full rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] px-3 py-2 text-xs text-[#241914] placeholder:text-[#9A8B7E] focus:border-[#7A1F18] focus:outline-none"
                />
              </div>

              {/* iD Loyalty Program */}
              <div
                className={`rounded-2xl border p-4 ${
                  loyaltyEligible
                    ? 'border-[#1E5631]/30 bg-[#1E5631]/5'
                    : 'border-amber-300/70 bg-amber-50/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Award
                      className={`h-4 w-4 shrink-0 ${
                        loyaltyEligible ? 'text-[#1E5631]' : 'text-[#B45309]'
                      }`}
                    />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#241914]">
                      {LOYALTY_PROGRAM.title}
                    </h3>
                  </div>
                  {loyaltyEligible ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1E5631] px-2 py-0.5 text-[10px] font-semibold text-white">
                      <CheckCircle2 className="h-3 w-3" />
                      Points Unlocked (&gt; ₹100)
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-semibold text-amber-950">
                      Add ₹{amountNeeded} more (&gt; ₹100)
                    </span>
                  )}
                </div>

                <p className="mt-1 text-[11px] text-[#5C4E44]">
                  Enter your name &amp; mobile number to earn or redeem dining points on bills over ₹100.
                </p>

                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Guest Name"
                    className="rounded-xl border border-[#E0D5C5] bg-white px-3 py-2 text-xs text-[#241914] placeholder:text-[#9A8B7E] focus:border-[#7A1F18] focus:outline-none"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit Mobile No."
                    className="rounded-xl border border-[#E0D5C5] bg-white px-3 py-2 text-xs text-[#241914] placeholder:text-[#9A8B7E] focus:border-[#7A1F18] focus:outline-none"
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
          <div className="border-t border-[#E4D8C5] bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[#6B5B4E]">Order Total</p>
                <p className="text-[11px] text-[#9A8B7E]">{MENU_META.taxNote}</p>
              </div>
              <p className="tabular-nums text-xl font-bold text-[#241914]">₹{subtotal}</p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={handlePlaceOrder}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#7A1F18] px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#7A1F18]/25 transition hover:bg-[#611711] disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Sending to Kitchen...'
                : `Confirm Order ${orderCode} · ₹${subtotal}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
