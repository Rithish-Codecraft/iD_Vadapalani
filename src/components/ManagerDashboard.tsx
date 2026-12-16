import { useEffect, useRef, useState } from 'react';
import {
  Award,
  Bell,
  BellOff,
  CheckCircle2,
  ChefHat,
  ClipboardCheck,
  Clock,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import { clearAllOrders, createOrder, fetchOrders, updateOrderStatus } from '../services/orderService';
import type { Order, OrderStatus } from '../types';

function playOrderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 chime
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.12);
      gain.gain.setValueAtTime(0.14, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.36);
    });
  } catch {
    // Audio playback blocked before user gesture
  }
}

function formatElapsed(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

export function ManagerDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [soundOn, setSoundOn] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  const loadOrders = async () => {
    const data = await fetchOrders();
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(data.map((o) => o.id));
    } else {
      const hasNewReceived = data.some(
        (o) => o.status === 'received' && !seenIdsRef.current!.has(o.id)
      );
      data.forEach((o) => seenIdsRef.current!.add(o.id));
      if (hasNewReceived && soundOn) {
        playOrderChime();
      }
    }
    setOrders(data);
  };

  useEffect(() => {
    loadOrders();
    const timer = window.setInterval(loadOrders, 2000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundOn]);

  const handleAdvance = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingId(orderId);
    await updateOrderStatus(orderId, nextStatus);
    await loadOrders();
    setUpdatingId(null);
  };

  const handleAddSampleOrder = async () => {
    const samples = [
      {
        tableNumber: '04',
        items: [
          { itemId: 'ID-012', name: 'Ghee Podi Dosa', quantity: 1, unitPrice: 220, lineTotal: 220 },
          { itemId: 'ID-038', name: 'Traditional Filter Coffee', quantity: 1, unitPrice: 75, lineTotal: 75 },
        ],
        totalAmount: 295,
        notes: 'Extra crispy dosa',
        loyalty: { name: 'Karthik', phone: '9840112233', eligible: true },
      },
      {
        tableNumber: '02',
        items: [
          { itemId: 'CHT-002', name: 'Paneer Bhurji Roll', quantity: 2, unitPrice: 150, lineTotal: 300 },
          { itemId: 'CHT-019', name: 'Chilli Guava Mojito', quantity: 1, unitPrice: 120, lineTotal: 120 },
        ],
        totalAmount: 420,
        loyalty: { name: 'Priya', phone: '9840998877', eligible: true },
      },
    ];
    const pick = samples[Math.floor(Math.random() * samples.length)];
    await createOrder(pick);
    await loadOrders();
  };

  const handleClearDemo = async () => {
    if (!window.confirm('Clear all live demo orders from the dashboard?')) return;
    await clearAllOrders();
    seenIdsRef.current = new Set();
    await loadOrders();
  };

  const received = orders.filter((o) => o.status === 'received');
  const kitchen = orders.filter((o) => o.status === 'kitchen');
  const delivered = orders.filter((o) => o.status === 'delivered');
  const totalSales = orders.reduce((s, o) => s + o.totalAmount, 0);

  const columns: {
    status: OrderStatus;
    title: string;
    subtitle: string;
    items: Order[];
    accent: string;
    badge: string;
    icon: typeof ClipboardCheck;
  }[] = [
    {
      status: 'received',
      title: 'Order Received',
      subtitle: 'New table tickets awaiting manager accept',
      items: received,
      accent: 'border-t-4 border-t-[#8B261D]',
      badge: 'bg-[#8B261D] text-white',
      icon: ClipboardCheck,
    },
    {
      status: 'kitchen',
      title: 'In Kitchen',
      subtitle: 'Preparing at kitchen / chaat stations',
      items: kitchen,
      accent: 'border-t-4 border-t-[#D97706]',
      badge: 'bg-[#D97706] text-white',
      icon: ChefHat,
    },
    {
      status: 'delivered',
      title: 'Order Delivered',
      subtitle: 'Served to guest table',
      items: delivered,
      accent: 'border-t-4 border-t-[#1E5631]',
      badge: 'bg-[#1E5631] text-white',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E8DFD1] bg-white p-5 shadow-sm">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1E5631]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1E5631]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E5631]" />
            Live Sync Active (2s Polling)
          </div>
          <h1 className="font-display mt-1.5 text-2xl font-bold text-[#231915]">
            Manager &amp; Kitchen Display (KDS)
          </h1>
          <p className="text-xs text-[#6E5F53]">
            Accept incoming table orders, route them to the kitchen, and mark delivered.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              soundOn
                ? 'border-[#1E5631]/30 bg-[#1E5631]/10 text-[#1E5631]'
                : 'border-[#E0D5C5] bg-[#FAF6F0] text-[#6E5F53]'
            }`}
          >
            {soundOn ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
            {soundOn ? 'Alert Sound On' : 'Muted'}
          </button>

          <button
            type="button"
            onClick={handleAddSampleOrder}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#8B261D]/30 bg-[#8B261D]/5 px-3 py-2 text-xs font-semibold text-[#8B261D] hover:bg-[#8B261D]/10 transition cursor-pointer"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Add Sample Order
          </button>

          {orders.length > 0 && (
            <button
              type="button"
              onClick={handleClearDemo}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E0D5C5] bg-white px-3 py-2 text-xs font-semibold text-[#6E5F53] hover:border-red-300 hover:text-red-700 transition cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Demo
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E8DFD1] bg-white p-4">
          <p className="text-xs font-medium text-[#6E5F53]">Order Received</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[#8B261D]">{received.length}</p>
        </div>
        <div className="rounded-2xl border border-[#E8DFD1] bg-white p-4">
          <p className="text-xs font-medium text-[#6E5F53]">In Kitchen</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[#D97706]">{kitchen.length}</p>
        </div>
        <div className="rounded-2xl border border-[#E8DFD1] bg-white p-4">
          <p className="text-xs font-medium text-[#6E5F53]">Delivered</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[#1E5631]">{delivered.length}</p>
        </div>
        <div className="rounded-2xl border border-[#E8DFD1] bg-white p-4">
          <p className="text-xs font-medium text-[#6E5F53]">Session Revenue</p>
          <p className="tabular-nums mt-1 text-2xl font-bold text-[#231915]">₹{totalSales}</p>
        </div>
      </div>

      {/* 3-Column Live Board */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {columns.map((col) => {
          const Icon = col.icon;
          return (
            <div
              key={col.status}
              className={`flex flex-col rounded-2xl border border-[#E8DFD1] bg-[#F5EFE6]/70 p-3.5 ${col.accent}`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-[#231915]" />
                  <div>
                    <h2 className="text-sm font-bold text-[#231915]">{col.title}</h2>
                    <p className="text-[11px] text-[#6E5F53]">{col.subtitle}</p>
                  </div>
                </div>
                <span className={`tabular-nums rounded-full px-2.5 py-0.5 text-xs font-bold ${col.badge}`}>
                  {col.items.length}
                </span>
              </div>

              <div className="space-y-3">
                {col.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D8CBB8] bg-white/70 p-6 text-center text-xs text-[#8C7B6E]">
                    No orders in {col.title}
                  </div>
                ) : (
                  col.items.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-[#E8DFD1] bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-center justify-between border-b border-[#F1E9DD] pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="rounded-xl bg-[#231915] px-2.5 py-1 text-xs font-bold text-white">
                            Table {order.tableNumber}
                          </span>
                          <span className="text-xs font-bold text-[#8B261D]">{order.id}</span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E5F53]">
                          <Clock className="h-3 w-3" />
                          {formatElapsed(order.createdAt)}
                        </span>
                      </div>

                      <ul className="mt-3 space-y-1.5">
                        {order.items.map((it, idx) => (
                          <li key={idx} className="flex items-start justify-between gap-2 text-xs">
                            <div>
                              <span className="font-bold text-[#231915]">{it.quantity}×</span>{' '}
                              <span className="font-medium text-[#231915]">{it.name}</span>
                              {it.addons && it.addons.length > 0 && (
                                <p className="pl-4 text-[11px] text-[#B45309]">
                                  + {it.addons.join(', ')}
                                </p>
                              )}
                            </div>
                            <span className="tabular-nums font-semibold text-[#5C4E44]">
                              ₹{it.lineTotal}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {order.notes && (
                        <div className="mt-2.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-900">
                          Note: {order.notes}
                        </div>
                      )}

                      {order.loyalty && (order.loyalty.name || order.loyalty.phone) && (
                        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-[#1E5631]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#1E5631]">
                          <Award className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Loyalty: {order.loyalty.name || 'Guest'}{' '}
                            {order.loyalty.phone ? `(${order.loyalty.phone})` : ''} ·{' '}
                            {order.loyalty.eligible ? 'Points Eligible' : 'Under ₹100'}
                          </span>
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between border-t border-[#F1E9DD] pt-3">
                        <span className="tabular-nums text-sm font-bold text-[#231915]">
                          Total ₹{order.totalAmount}
                        </span>

                        {order.status === 'received' && (
                          <button
                            type="button"
                            disabled={updatingId === order.id}
                            onClick={() => handleAdvance(order.id, 'kitchen')}
                            className="rounded-xl bg-[#8B261D] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#741F17] disabled:opacity-50 cursor-pointer"
                          >
                            Accept → Send to Kitchen
                          </button>
                        )}

                        {order.status === 'kitchen' && (
                          <button
                            type="button"
                            disabled={updatingId === order.id}
                            onClick={() => handleAdvance(order.id, 'delivered')}
                            className="rounded-xl bg-[#1E5631] px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#174326] disabled:opacity-50 cursor-pointer"
                          >
                            Mark Order Delivered ✓
                          </button>
                        )}

                        {order.status === 'delivered' && (
                          <span className="rounded-xl bg-[#1E5631]/10 px-3 py-1.5 text-xs font-bold text-[#1E5631]">
                            Completed ✓
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
