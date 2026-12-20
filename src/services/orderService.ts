import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  LoyaltyInfo,
  MenuSource,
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

  const client = supabase;
  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (isSupabaseConfigured && client) {
    rtChannel = client
      .channel(`id-vadapalani-db-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'table_sessions' },
        () => onUpdate()
      )
      .subscribe();
  }

  return () => {
    channel?.close();
    window.removeEventListener('storage', onStorage);
    if (rtChannel && client) {
      client.removeChannel(rtChannel);
    }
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

interface DbOrderItemRow {
  item_id: string;
  name: string;
  category: string;
  source: MenuSource;
  image: string;
  quantity: number;
  unit_price: number;
  addons: string[] | null;
  line_total: number;
}

interface DbOrderRow {
  id: string;
  table_number: string;
  table_order_number: number;
  display_order_no: string;
  guest_count: number | null;
  session_id: string | null;
  total_amount: number;
  status: OrderStatus;
  notes: string | null;
  loyalty_name: string | null;
  loyalty_phone: string | null;
  loyalty_eligible: boolean;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  order_items?: DbOrderItemRow[];
}

interface DbSessionRow {
  id: string;
  table_number: string;
  guest_count: number;
  customer_name: string | null;
  check_in_at: string;
  check_out_at: string | null;
  status: 'in' | 'out';
  total_spent: number;
  orders?: { id: string }[];
}

function mapDbOrder(row: DbOrderRow): Order {
  const hasLoyalty = Boolean(row.loyalty_name || row.loyalty_phone);
  return {
    id: row.id,
    tableNumber: row.table_number,
    tableOrderNumber: row.table_order_number,
    displayOrderNo: row.display_order_no,
    guestCount: row.guest_count ?? undefined,
    sessionId: row.session_id ?? undefined,
    items: (row.order_items ?? []).map((it) => ({
      itemId: it.item_id,
      name: it.name,
      category: it.category,
      source: it.source,
      image: it.image,
      quantity: it.quantity,
      unitPrice: it.unit_price,
      addons: Array.isArray(it.addons) ? it.addons : [],
      lineTotal: it.line_total,
    })),
    totalAmount: row.total_amount,
    status: row.status,
    notes: row.notes ?? undefined,
    loyalty: hasLoyalty
      ? {
          name: row.loyalty_name ?? undefined,
          phone: row.loyalty_phone ?? undefined,
          eligible: row.loyalty_eligible,
        }
      : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  };
}

function mapDbSession(row: DbSessionRow): TableSession {
  return {
    id: row.id,
    tableNumber: row.table_number,
    guestCount: row.guest_count,
    customerName: row.customer_name ?? undefined,
    checkInAt: row.check_in_at,
    checkOutAt: row.check_out_at ?? undefined,
    status: row.status,
    orderIds: (row.orders ?? []).map((o) => o.id),
    totalSpent: row.total_spent,
  };
}

export interface FetchStoreOptions {
  includeSeed?: boolean;
}

export async function fetchOrders(options?: FetchStoreOptions): Promise<Order[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('orders')
      .select('*, order_items(*)')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });
    if (!options?.includeSeed) {
      query = query.eq('is_seed', false);
    }
    const { data, error } = await query;
    if (!error && data) {
      return (data as DbOrderRow[]).map(mapDbOrder);
    }
  }

  try {
    const res = await fetch('/api/orders', { cache: 'no-store' });
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as Order[];
    localStorage.setItem(ORDERS_KEY, JSON.stringify(data));
    return data.filter((o) => !o.deletedAt);
  } catch {
    return readLocal<Order>(ORDERS_KEY).filter((o) => !o.deletedAt);
  }
}

export async function fetchTrashedOrders(options?: FetchStoreOptions): Promise<Order[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('orders')
      .select('*, order_items(*)')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false });
    if (!options?.includeSeed) {
      query = query.eq('is_seed', false);
    }
    const { data, error } = await query;
    if (!error && data) {
      return (data as DbOrderRow[]).map(mapDbOrder);
    }
  }

  const sortTrashed = (list: Order[]) =>
    list
      .filter((o) => Boolean(o.deletedAt))
      .sort(
        (a, b) =>
          new Date(b.deletedAt ?? b.updatedAt).getTime() -
          new Date(a.deletedAt ?? a.updatedAt).getTime()
      );

  try {
    const res = await fetch('/api/orders', { cache: 'no-store' });
    if (!res.ok) throw new Error('API unavailable');
    const data = (await res.json()) as Order[];
    localStorage.setItem(ORDERS_KEY, JSON.stringify(data));
    return sortTrashed(data);
  } catch {
    return sortTrashed(readLocal<Order>(ORDERS_KEY));
  }
}

export async function fetchSessions(options?: FetchStoreOptions): Promise<TableSession[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('table_sessions')
      .select('*, orders(id)')
      .order('check_in_at', { ascending: false });
    if (!options?.includeSeed) {
      query = query.eq('is_seed', false);
    }
    const { data, error } = await query;
    if (!error && data) {
      return (data as DbSessionRow[]).map(mapDbSession);
    }
  }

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
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('place_table_order', {
      p_table_number: payload.tableNumber,
      p_guest_count: payload.guestCount ?? 2,
      p_total_amount: payload.totalAmount,
      p_notes: payload.notes ?? null,
      p_loyalty_name: payload.loyalty?.name ?? null,
      p_loyalty_phone: payload.loyalty?.phone ?? null,
      p_loyalty_eligible: payload.loyalty?.eligible ?? payload.totalAmount > 100,
      p_items: payload.items,
    });
    if (error) {
      throw new Error(error.message);
    }
    return data as Order;
  }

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

export interface CustomerTableState {
  session: TableSession | null;
  nextOrderNo: number;
  orders: Order[];
}

function broadcastTableEvent(tableNumber: string): void {
  const tableNo = tableNumber.padStart(2, '0');
  broadcastUpdate();
  const client = supabase;
  if (!isSupabaseConfigured || !client) return;
  try {
    const ch = client.channel(`table-updates-${tableNo}`);
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        ch.send({
          type: 'broadcast',
          event: 'table-updated',
          payload: { tableNumber: tableNo, ts: Date.now() },
        }).finally(() => {
          window.setTimeout(() => client.removeChannel(ch), 300);
        });
      }
    });
  } catch {
    // Fallback poll will still pick up state changes
  }
}

export function subscribeToCustomerTableUpdates(
  tableNumber: string,
  onUpdate: () => void
): () => void {
  const tableNo = tableNumber.padStart(2, '0');
  let localCh: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      localCh = new BroadcastChannel(CHANNEL_NAME);
      localCh.onmessage = () => onUpdate();
    }
  } catch {
    localCh = null;
  }

  const client = supabase;
  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (isSupabaseConfigured && client) {
    rtChannel = client
      .channel(`table-updates-${tableNo}`)
      .on('broadcast', { event: 'table-updated' }, () => onUpdate())
      .subscribe();
  }

  return () => {
    localCh?.close();
    if (rtChannel && client) {
      client.removeChannel(rtChannel);
    }
  };
}

export async function customerCheckInTable(
  tableNumber: string,
  guestCount: number
): Promise<{ session: TableSession; nextOrderNo: number }> {
  const tableNo = tableNumber.padStart(2, '0');
  const cleanGuests = Math.max(1, Math.min(16, guestCount));

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('customer_check_in_table', {
      p_table_number: tableNo,
      p_guest_count: cleanGuests,
    });
    if (error) {
      throw new Error(error.message);
    }
    const row = data as {
      id: string;
      tableNumber: string;
      guestCount: number;
      status: 'in' | 'out';
      checkInAt: string;
      nextOrderNo: number;
    };
    return {
      session: {
        id: row.id,
        tableNumber: row.tableNumber,
        guestCount: row.guestCount,
        checkInAt: row.checkInAt,
        status: row.status,
        orderIds: [],
        totalSpent: 0,
      },
      nextOrderNo: row.nextOrderNo ?? 1,
    };
  }

  const ses = await checkInTable(tableNo, cleanGuests);
  return { session: ses, nextOrderNo: ses.orderIds.length + 1 };
}

export async function fetchCustomerTableState(
  tableNumber: string,
  activeOrderIds: string[] = []
): Promise<CustomerTableState> {
  const tableNo = tableNumber.padStart(2, '0');

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('customer_get_table_state', {
      p_table_number: tableNo,
      p_order_ids: activeOrderIds,
    });
    if (!error && data) {
      const payload = data as {
        session: TableSession | null;
        nextOrderNo: number;
        orders: Order[];
      };
      return {
        session: payload.session ?? null,
        nextOrderNo: Number(payload.nextOrderNo) || 1,
        orders: Array.isArray(payload.orders) ? payload.orders : [],
      };
    }
    return { session: null, nextOrderNo: 1, orders: [] };
  }

  const [sessions, orders] = await Promise.all([fetchSessions(), fetchOrders()]);
  const openSession = sessions.find((s) => s.tableNumber === tableNo && s.status === 'in') ?? null;
  const relevantOrders = orders.filter((o) => {
    if (o.tableNumber !== tableNo) return false;
    if (openSession && o.sessionId === openSession.id) return true;
    if (activeOrderIds.includes(o.id)) return true;
    return o.status !== 'delivered';
  });
  return {
    session: openSession,
    nextOrderNo: openSession ? openSession.orderIds.length + 1 : relevantOrders.length + 1,
    orders: relevantOrders,
  };
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<Order | null> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .select('*, order_items(*)')
      .single();
    if (!error && data) {
      const mapped = mapDbOrder(data as DbOrderRow);
      broadcastTableEvent(mapped.tableNumber);
      return mapped;
    }
    return null;
  }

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
  const cleanGuests = Math.max(1, guestCount);
  const cleanName = customerName?.trim() || undefined;

  if (isSupabaseConfigured && supabase) {
    const { data: existing } = await supabase
      .from('table_sessions')
      .select('*, orders(id)')
      .eq('table_number', tableNo)
      .eq('status', 'in')
      .order('check_in_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      const updates: Record<string, unknown> = { guest_count: cleanGuests };
      if (cleanName) updates.customer_name = cleanName;
      const { data: updated } = await supabase
        .from('table_sessions')
        .update(updates)
        .eq('id', existing.id)
        .select('*, orders(id)')
        .single();
      if (updated) return mapDbSession(updated as DbSessionRow);
      return mapDbSession(existing as DbSessionRow);
    }

    const newId = `SES-${Date.now()}-${tableNo}`;
    const { data: created, error } = await supabase
      .from('table_sessions')
      .insert({
        id: newId,
        table_number: tableNo,
        guest_count: cleanGuests,
        customer_name: cleanName ?? null,
        check_in_at: new Date().toISOString(),
        status: 'in',
        total_spent: 0,
      })
      .select('*, orders(id)')
      .single();

    if (!error && created) {
      return mapDbSession(created as DbSessionRow);
    }
  }

  try {
    const res = await fetch('/api/sessions/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tableNumber: tableNo, guestCount: cleanGuests, customerName: cleanName }),
    });
    if (!res.ok) throw new Error('API unavailable');
    const session = (await res.json()) as TableSession;
    broadcastUpdate();
    return session;
  } catch {
    const sessions = readLocal<TableSession>(SESSIONS_KEY);
    const existing = sessions.find((s) => s.tableNumber === tableNo && s.status === 'in');
    if (existing) {
      existing.guestCount = cleanGuests;
      if (cleanName) existing.customerName = cleanName;
      writeLocal(SESSIONS_KEY, sessions);
      return existing;
    }
    const created: TableSession = {
      id: `SES-${sessions.length + 101}`,
      tableNumber: tableNo,
      guestCount: cleanGuests,
      customerName: cleanName,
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

  if (isSupabaseConfigured && supabase) {
    const { data: active } = await supabase
      .from('table_sessions')
      .select('id')
      .eq('table_number', tableNo)
      .eq('status', 'in')
      .order('check_in_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!active) return;
    const now = new Date().toISOString();
    await supabase
      .from('table_sessions')
      .update({ status: 'out', check_out_at: now })
      .eq('id', active.id);
    await supabase
      .from('orders')
      .update({ status: 'delivered', updated_at: now })
      .eq('session_id', active.id)
      .neq('status', 'delivered');
    broadcastTableEvent(tableNo);
    return;
  }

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

export async function moveOrderToTrash(orderId: string, tableNumber?: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('trash_order', { p_order_id: orderId });
    if (error) {
      throw new Error(error.message);
    }
    if (tableNumber) {
      broadcastTableEvent(tableNumber);
    } else {
      broadcastUpdate();
    }
    return;
  }

  const now = new Date().toISOString();
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deletedAt: now }),
    });
    if (!res.ok) throw new Error('API unavailable');
    broadcastUpdate();
  } catch {
    const existing = readLocal<Order>(ORDERS_KEY).map((o) =>
      o.id === orderId ? { ...o, deletedAt: now, updatedAt: now } : o
    );
    writeLocal(ORDERS_KEY, existing);
  }
}

export async function restoreOrderFromTrash(orderId: string, tableNumber?: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('restore_order', { p_order_id: orderId });
    if (error) {
      throw new Error(error.message);
    }
    if (tableNumber) {
      broadcastTableEvent(tableNumber);
    } else {
      broadcastUpdate();
    }
    return;
  }

  const now = new Date().toISOString();
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deletedAt: null }),
    });
    if (!res.ok) throw new Error('API unavailable');
    broadcastUpdate();
  } catch {
    const existing = readLocal<Order>(ORDERS_KEY).map((o) =>
      o.id === orderId ? { ...o, deletedAt: undefined, updatedAt: now } : o
    );
    writeLocal(ORDERS_KEY, existing);
  }
}

export async function permanentlyDeleteOrder(orderId: string, tableNumber?: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('permanently_delete_order', { p_order_id: orderId });
    if (error) {
      throw new Error(error.message);
    }
    if (tableNumber) {
      broadcastTableEvent(tableNumber);
    } else {
      broadcastUpdate();
    }
    return;
  }

  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('API unavailable');
    broadcastUpdate();
  } catch {
    const existing = readLocal<Order>(ORDERS_KEY).filter((o) => o.id !== orderId);
    writeLocal(ORDERS_KEY, existing);
  }
}

export async function emptyOrderTrash(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('empty_trashed_orders');
    if (error) {
      throw new Error(error.message);
    }
    broadcastUpdate();
    return;
  }

  try {
    const res = await fetch('/api/orders/trash', { method: 'DELETE' });
    if (!res.ok) throw new Error('API unavailable');
    broadcastUpdate();
  } catch {
    const existing = readLocal<Order>(ORDERS_KEY).filter((o) => !o.deletedAt);
    writeLocal(ORDERS_KEY, existing);
  }
}

export async function clearAllDemoData(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.rpc('clear_demo_orders_and_sessions');
    if (error) {
      await supabase.from('orders').delete().eq('is_seed', false);
      await supabase.from('table_sessions').delete().eq('is_seed', false);
    }
  }

  try {
    await fetch('/api/sessions', { method: 'DELETE' });
  } catch {
    // Fallback
  }
  writeLocal(ORDERS_KEY, []);
  writeLocal(SESSIONS_KEY, []);
}
