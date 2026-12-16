import type { LoyaltyInfo, Order, OrderItemSummary, OrderStatus } from '../types';

const STORAGE_KEY = 'id_vadapalani_orders_fallback';
const CHANNEL_NAME = 'id-vadapalani-orders';

function broadcastUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: 'orders-updated' });
      ch.close();
    }
  } catch {
    // Ignore broadcast failures
  }
}

function readFallbackOrders(): Order[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackOrders(orders: Order[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    broadcastUpdate();
  } catch {
    // Ignore storage errors
  }
}

export async function fetchOrders(): Promise<Order[]> {
  try {
    const res = await fetch('/api/orders', { cache: 'no-store' });
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as Order[];
    writeFallbackOrders(data);
    return data;
  } catch {
    return readFallbackOrders();
  }
}

export interface CreateOrderPayload {
  tableNumber: string;
  items: OrderItemSummary[];
  totalAmount: number;
  notes?: string;
  loyalty?: LoyaltyInfo;
}

export async function createOrder(payload: CreateOrderPayload): Promise<Order> {
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('API unavailable');
    const created = (await res.json()) as Order;
    broadcastUpdate();
    return created;
  } catch {
    const existing = readFallbackOrders();
    const maxNum = existing.reduce((max, o) => {
      const n = Number.parseInt(o.id.replace('ORD-', ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 1000);
    const now = new Date().toISOString();
    const order: Order = {
      id: `ORD-${maxNum + 1}`,
      tableNumber: payload.tableNumber.padStart(2, '0'),
      items: payload.items,
      totalAmount: payload.totalAmount,
      status: 'received',
      notes: payload.notes,
      loyalty: payload.loyalty,
      createdAt: now,
      updatedAt: now,
    };
    writeFallbackOrders([order, ...existing]);
    return order;
  }
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<Order | null> {
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error('API unavailable');
    const updated = (await res.json()) as Order;
    broadcastUpdate();
    return updated;
  } catch {
    const existing = readFallbackOrders();
    const idx = existing.findIndex((o) => o.id === orderId);
    if (idx === -1) return null;
    existing[idx] = {
      ...existing[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    writeFallbackOrders(existing);
    return existing[idx];
  }
}

export async function clearAllOrders(): Promise<void> {
  try {
    const res = await fetch('/api/orders', { method: 'DELETE' });
    if (!res.ok) throw new Error('API unavailable');
    writeFallbackOrders([]);
  } catch {
    writeFallbackOrders([]);
  }
}
