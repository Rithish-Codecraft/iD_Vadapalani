import type {
  LoyaltyInfo,
  Order,
  OrderItemSummary,
  OrderStatus,
  TableSession,
} from '../types';

const ORDERS_KEY = 'id_vadapalani_orders_v2';
const SESSIONS_KEY = 'id_vadapalani_sessions_v2';
const CHANNEL_NAME = 'id-vadapalani-sync';

function broadcastUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: 'store-updated', ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore broadcast failures
  }
}

export function subscribeToStoreUpdates(onUpdate: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = () => onUpdate();
    }
  } catch {
    channel = null;
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === ORDERS_KEY || e.key === SESSIONS_KEY) {
      onUpdate();
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    channel?.close();
    window.removeEventListener('storage', onStorage);
  };
}

function readLocal<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, items: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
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
    localStorage.setItem(ORDERS_KEY, JSON.stringify(data));
    return data;
  } catch {
    return readLocal<Order>(ORDERS_KEY);
  }
}

export async function fetchSessions(): Promise<TableSession[]> {
  try {
    const res = await fetch('/api/sessions', { cache: 'no-store' });
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as TableSession[];
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(data));
    return data;
  } catch {
    return readLocal<TableSession>(SESSIONS_KEY);
  }
}

export interface CreateOrderPayload {
  tableNumber: string;
  guestCount?: number;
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
    const existingOrders = readLocal<Order>(ORDERS_KEY);
    const existingSessions = readLocal<TableSession>(SESSIONS_KEY);
    const tableNo = payload.tableNumber.padStart(2, '0');
    const now = new Date().toISOString();

    let activeSession = existingSessions.find(
      (s) => s.tableNumber === tableNo && s.status === 'in'
    );
    if (!activeSession) {
      activeSession = {
        id: `SES-${existingSessions.length + 101}`,
        tableNumber: tableNo,
        guestCount: payload.guestCount ?? 2,
        customerName: payload.loyalty?.name,
        checkInAt: now,
        status: 'in',
        orderIds: [],
        totalSpent: 0,
      };
      existingSessions.unshift(activeSession);
    }

    const maxNum = existingOrders.reduce((max, o) => {
      const n = Number.parseInt(o.id.replace('ORD-', ''), 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 1000);

    const tableOrderNumber = activeSession.orderIds.length + 1;
    const displayOrderNo = `T${tableNo}-${String(tableOrderNumber).padStart(2, '0')}`;
    const orderId = `ORD-${maxNum + 1}`;

    const order: Order = {
      id: orderId,
      tableNumber: tableNo,
      tableOrderNumber,
      displayOrderNo,
      guestCount: activeSession.guestCount,
      sessionId: activeSession.id,
      items: payload.items,
      totalAmount: payload.totalAmount,
      status: 'received',
      notes: payload.notes,
      loyalty: payload.loyalty,
      createdAt: now,
      updatedAt: now,
    };

    activeSession.orderIds.push(orderId);
    activeSession.totalSpent += payload.totalAmount;
    if (!activeSession.customerName && payload.loyalty?.name) {
      activeSession.customerName = payload.loyalty.name;
    }

    writeLocal(SESSIONS_KEY, existingSessions);
    writeLocal(ORDERS_KEY, [order, ...existingOrders]);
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
    const existing = readLocal<Order>(ORDERS_KEY);
    const idx = existing.findIndex((o) => o.id === orderId);
    if (idx === -1) return null;
    existing[idx] = {
      ...existing[idx],
      status,
      updatedAt: new Date().toISOString(),
    };
    writeLocal(ORDERS_KEY, existing);
    return existing[idx];
  }
}

export async function checkInTable(
  tableNumber: string,
  guestCount: number,
  customerName?: string
): Promise<TableSession> {
  const tableNo = tableNumber.padStart(2, '0');
  try {
    const res = await fetch('/api/sessions/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableNumber: tableNo, guestCount, customerName }),
    });
    if (!res.ok) throw new Error('API unavailable');
    const session = (await res.json()) as TableSession;
    broadcastUpdate();
    return session;
  } catch {
    const sessions = readLocal<TableSession>(SESSIONS_KEY);
    const existing = sessions.find((s) => s.tableNumber === tableNo && s.status === 'in');
    if (existing) {
      existing.guestCount = Math.max(1, guestCount);
      if (customerName?.trim()) existing.customerName = customerName.trim();
      writeLocal(SESSIONS_KEY, sessions);
      return existing;
    }
    const created: TableSession = {
      id: `SES-${sessions.length + 101}`,
      tableNumber: tableNo,
      guestCount: Math.max(1, guestCount),
      customerName: customerName?.trim() || undefined,
      checkInAt: new Date().toISOString(),
      status: 'in',
      orderIds: [],
      totalSpent: 0,
    };
    writeLocal(SESSIONS_KEY, [created, ...sessions]);
    return created;
  }
}

export async function checkOutTable(tableNumber: string): Promise<void> {
  const tableNo = tableNumber.padStart(2, '0');
  try {
    const res = await fetch('/api/sessions/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableNumber: tableNo }),
    });
    if (!res.ok) throw new Error('API unavailable');
    broadcastUpdate();
  } catch {
    const sessions = readLocal<TableSession>(SESSIONS_KEY);
    const active = sessions.find((s) => s.tableNumber === tableNo && s.status === 'in');
    if (!active) return;
    const now = new Date().toISOString();
    active.status = 'out';
    active.checkOutAt = now;
    const orders = readLocal<Order>(ORDERS_KEY).map((o) =>
      o.sessionId === active.id && o.status !== 'delivered'
        ? { ...o, status: 'delivered' as const, updatedAt: now }
        : o
    );
    writeLocal(SESSIONS_KEY, sessions);
    writeLocal(ORDERS_KEY, orders);
  }
}

export async function clearAllDemoData(): Promise<void> {
  try {
    const res = await fetch('/api/sessions', { method: 'DELETE' });
    if (!res.ok) throw new Error('API unavailable');
  } catch {
    // Fallback
  }
  writeLocal(ORDERS_KEY, []);
  writeLocal(SESSIONS_KEY, []);
}
