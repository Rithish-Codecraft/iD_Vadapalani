import { useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, ClipboardCheck, Clock } from 'lucide-react';
import { fetchOrders, subscribeToStoreUpdates } from '../../services/orderService';
import type { Order, OrderStatus } from '../../types';

interface OrderTrackerProps {
  tableNumber: string;
  activeSessionId?: string;
  activeOrderIds: string[];
}

const STEPS: { key: OrderStatus; label: string; sub: string }[] = [
  { key: 'received', label: 'Order Received', sub: 'Manager acknowledged' },
  { key: 'kitchen', label: 'In Kitchen', sub: 'Freshly preparing' },
  { key: 'delivered', label: 'Order Delivered', sub: 'Served to table' },
];

export function OrderTracker({
  tableNumber,
  activeSessionId,
  activeOrderIds,
}: OrderTrackerProps) {
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const all = await fetchOrders();
      if (!mounted) return;
      const relevant = all.filter((o) => {
        if (o.tableNumber !== tableNumber) return false;
        if (activeSessionId && o.sessionId === activeSessionId) return true;
        if (activeOrderIds.includes(o.id)) return true;
        return o.status !== 'delivered';
      });
      setOrders(relevant);
    };

    load();
    const unsub = subscribeToStoreUpdates(load);
    const timer = window.setInterval(load, 2000);
    return () => {
      mounted = false;
      unsub();
      window.clearInterval(timer);
    };
  }, [tableNumber, activeSessionId, activeOrderIds]);

  if (orders.length === 0) return null;

  return (
    <section className="mb-4 space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-sm font-bold text-[#14532D]">
          Table {tableNumber} · Live Orders ({orders.length})
        </h2>
        <span className="text-[11px] font-bold text-[#1E824C]">Live Kitchen Status</span>
      </div>

      {orders.map((order) => {
        const currentIdx = STEPS.findIndex((s) => s.key === order.status);
        const timeStr = new Date(order.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <div
            key={order.id}
            className="overflow-hidden rounded-2xl border border-[#1E824C]/25 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-[#1E824C]/35 border-[#1E824C]/25 bg-[#E3F4E8] px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-[#1E824C]" />
                <span className="text-xs font-extrabold text-[#14532D]">
                  Table {order.tableNumber} · Order #{String(order.tableOrderNumber).padStart(2, '0')}
                </span>
                <span className="rounded-full border border-[#1E824C]/25 bg-white px-2 py-0.5 text-[10px] font-bold text-[#1E824C]">
                  {order.displayOrderNo}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#1E824C]">
                <Clock className="h-3 w-3" />
                {timeStr} ·{' '}
                <strong className="tabular-nums text-[#14532D]">₹{order.totalAmount}</strong>
              </div>
            </div>

            <div className="px-4 py-3.5">
              <div className="grid grid-cols-3 gap-2">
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
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-all ${
                          done
                            ? isCurrent
                              ? step.key === 'delivered'
                                ? 'scale-105 border-[#14532D] bg-[#14532D] text-white shadow-sm'
                                : 'scale-105 border-[#D97706] bg-[#D97706] text-white shadow-sm'
                              : 'border-[#1E824C] bg-[#1E824C] text-white'
                            : 'border-[#1E824C]/35 bg-[#E3F4E8] text-[#14532D]/70'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <p
                        className={`mt-1 text-[11px] font-bold leading-tight ${
                          done ? 'text-[#14532D]' : 'text-[#14532D]/70'
                        }`}
                      >
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 rounded-xl bg-[#E3F4E8] px-3 py-1.5 text-xs text-[#1E824C]">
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
