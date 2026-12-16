import { useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, ClipboardCheck, Clock } from 'lucide-react';
import { fetchOrders } from '../services/orderService';
import type { Order, OrderStatus } from '../types';

interface OrderTrackerProps {
  tableNumber: string;
  activeOrderIds: string[];
}

const STEPS: { key: OrderStatus; label: string; sub: string }[] = [
  { key: 'received', label: 'Order Received', sub: 'Manager acknowledged' },
  { key: 'kitchen', label: 'In Kitchen', sub: 'Freshly preparing' },
  { key: 'delivered', label: 'Order Delivered', sub: 'Enjoy your meal!' },
];

function stepIndex(status: OrderStatus): number {
  return STEPS.findIndex((s) => s.key === status);
}

export function OrderTracker({ tableNumber, activeOrderIds }: OrderTrackerProps) {
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const all = await fetchOrders();
      if (!mounted) return;
      const relevant = all.filter(
        (o) =>
          o.tableNumber === tableNumber &&
          (activeOrderIds.includes(o.id) || o.status !== 'delivered')
      );
      setOrders(relevant);
    };

    load();
    const timer = window.setInterval(load, 2000);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [tableNumber, activeOrderIds]);

  if (orders.length === 0) return null;

  return (
    <section className="mb-5 space-y-3">
      {orders.map((order) => {
        const currentIdx = stepIndex(order.status);
        const timeStr = new Date(order.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <div
            key={order.id}
            className="overflow-hidden rounded-2xl border border-[#8B261D]/25 bg-white shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#8B261D]/5 px-4 py-2.5 border-b border-[#8B261D]/15">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2.5 w-2.5 animate-pulse rounded-full bg-[#1E5631]" />
                <span className="text-xs font-bold text-[#8B261D]">
                  Live Order · {order.id}
                </span>
                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#231915] border border-[#E8DFD1]">
                  Table {order.tableNumber}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6E5F53]">
                <Clock className="h-3 w-3" />
                {timeStr} · <strong className="tabular-nums text-[#231915]">₹{order.totalAmount}</strong>
              </div>
            </div>

            {/* 3-step live tracker */}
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
                              ? 'border-[#8B261D] bg-[#8B261D] text-white scale-105 shadow-sm'
                              : 'border-[#1E5631] bg-[#1E5631] text-white'
                            : 'border-[#E0D5C5] bg-[#FAF6F0] text-[#9A8B7E]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <p
                        className={`mt-1.5 text-[11px] font-bold leading-tight ${
                          done ? 'text-[#231915]' : 'text-[#9A8B7E]'
                        }`}
                      >
                        {step.label}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#78685C] hidden sm:block">
                        {step.sub}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 rounded-xl bg-[#FAF6F0] px-3 py-2 text-xs text-[#5C4E44]">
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
