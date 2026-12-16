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
    <section className="mb-5 space-y-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-base font-bold text-[#241914]">
          Table {tableNumber} · Active Orders ({orders.length})
        </h2>
        <span className="text-[11px] font-semibold text-[#1E5631]">Live Kitchen Status</span>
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
            className="overflow-hidden rounded-2xl border border-[#7A1F18]/25 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#7A1F18]/15 bg-[#7A1F18]/5 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full bg-[#1E5631]" />
                <span className="text-xs font-extrabold text-[#7A1F18]">
                  Table {order.tableNumber} · Order #{String(order.tableOrderNumber).padStart(2, '0')}
                </span>
                <span className="rounded-md border border-[#E4D8C5] bg-white px-2 py-0.5 text-[10px] font-bold text-[#241914]">
                  {order.displayOrderNo} · {order.id}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6B5B4E]">
                <Clock className="h-3 w-3" />
                {timeStr} ·{' '}
                <strong className="tabular-nums text-[#241914]">₹{order.totalAmount}</strong>
              </div>
            </div>

            <div className="px-4 py-4">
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
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-all ${
                          done
                            ? isCurrent
                              ? 'scale-105 border-[#7A1F18] bg-[#7A1F18] text-white shadow-sm'
                              : 'border-[#1E5631] bg-[#1E5631] text-white'
                            : 'border-[#E0D5C5] bg-[#F8F3EA] text-[#9A8B7E]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <p
                        className={`mt-1.5 text-[11px] font-bold leading-tight ${
                          done ? 'text-[#241914]' : 'text-[#9A8B7E]'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="mt-0.5 hidden text-[10px] text-[#6B5B4E] sm:block">
                        {step.sub}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 rounded-xl bg-[#F8F3EA] px-3 py-2 text-xs text-[#5C4E44]">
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
