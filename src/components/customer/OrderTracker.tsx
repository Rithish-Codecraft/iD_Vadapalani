import { CheckCircle2, ChefHat, ClipboardCheck, Clock } from 'lucide-react';
import type { Order, OrderStatus } from '../../types';

interface OrderTrackerProps {
  tableNumber: string;
  orders: Order[];
}

const STEPS: { key: OrderStatus; label: string; sub: string }[] = [
  { key: 'received', label: 'Received', sub: 'Confirmed' },
  { key: 'kitchen', label: 'In Kitchen', sub: 'Preparing' },
  { key: 'delivered', label: 'Delivered', sub: 'Served' },
];

export function OrderTracker({ tableNumber, orders }: OrderTrackerProps) {
  if (orders.length === 0) return null;

  return (
    <section className="mb-4 space-y-3">
      <div className="flex items-center justify-between px-0.5">
        <h2 className="font-display text-base font-bold text-[#141915]">
          Table {tableNumber} · Live Orders ({orders.length})
        </h2>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#2E5D2C]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#65C466]" />
          Live updates
        </span>
      </div>

      {orders.map((order) => {
        const currentIdx = STEPS.findIndex((s) => s.key === order.status);
        const progressWidth = currentIdx <= 0 ? '0%' : currentIdx === 1 ? '50%' : '100%';
        const timeStr = new Date(order.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <div
            key={order.id}
            className="animate-fade-in overflow-hidden rounded-2xl border border-black/[0.06] bg-white shadow-[0_2px_10px_rgba(20,25,21,0.04)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1EE] bg-[#FAFBF9] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#141915]">
                  Order #{String(order.tableOrderNumber).padStart(2, '0')}
                </span>
                <span className="rounded-md bg-[#F3F4F2] px-2 py-0.5 text-[10px] font-semibold text-[#5A655D]">
                  {order.displayOrderNo}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5A655D]">
                <Clock className="h-3 w-3" />
                {timeStr} ·{' '}
                <strong className="tabular-nums text-[#141915]">₹{order.totalAmount}</strong>
              </div>
            </div>

            <div className="px-4 py-4">
              <div className="relative mx-auto max-w-md">
                {/* Connecting horizontal progress line */}
                <div className="pointer-events-none absolute left-[16%] right-[16%] top-4 h-[2px] rounded-full bg-[#E6E8E4]">
                  <div
                    style={{ width: progressWidth }}
                    className={`h-full rounded-full transition-all duration-500 ${
                      order.status === 'delivered' ? 'bg-[#2E5D2C]' : 'bg-[#D97706]'
                    }`}
                  />
                </div>

                <div className="relative grid grid-cols-3 gap-2">
                  {STEPS.map((step, idx) => {
                    const done = idx <= currentIdx;
                    const isCurrent = idx === currentIdx;
                    const Icon =
                      step.key === 'received'
                        ? ClipboardCheck
                        : step.key === 'kitchen'
                        ? ChefHat
                        : CheckCircle2;
                    return (
                      <div key={step.key} className="flex flex-col items-center text-center">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full transition-all ${
                            done
                              ? isCurrent
                                ? step.key === 'delivered'
                                  ? 'scale-105 bg-[#2E5D2C] text-white shadow-[0_0_0_4px_#EDF6E5]'
                                  : 'scale-105 bg-[#D97706] text-white shadow-[0_0_0_4px_#FEF3C7]'
                                : 'bg-[#2E5D2C] text-white'
                              : 'border border-[#D6DAD4] bg-white text-[#8A948D]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <p
                          className={`mt-1.5 text-[11px] font-semibold leading-tight ${
                            done ? 'text-[#141915]' : 'text-[#8A948D]'
                          }`}
                        >
                          {step.label}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-3.5 rounded-xl bg-[#F8F9F7] px-3 py-2 text-xs font-medium text-[#5A655D]">
                {order.items
                  .map(
                    (it) =>
                      `${it.quantity}× ${it.name}${
                        it.addons?.length ? ` (+${it.addons.join(', ')})` : ''
                      }`
                  )
                  .join(' · ')}
              </div>
            </div>
          </div>
        );
      })}
    </section>
  );
}
