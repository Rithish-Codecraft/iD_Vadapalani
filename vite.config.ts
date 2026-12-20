import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

interface StoredOrder {
  id: string;
  tableNumber: string;
  tableOrderNumber: number;
  displayOrderNo: string;
  guestCount?: number;
  sessionId?: string;
  items: unknown[];
  totalAmount: number;
  status: 'received' | 'kitchen' | 'delivered';
  notes?: string;
  loyalty?: { name?: string; phone?: string; eligible: boolean };
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

interface StoredSession {
  id: string;
  tableNumber: string;
  guestCount: number;
  customerName?: string;
  checkInAt: string;
  checkOutAt?: string;
  status: 'in' | 'out';
  orderIds: string[];
  totalSpent: number;
}

interface StoreState {
  orders: StoredOrder[];
  sessions: StoredSession[];
  layout?: unknown[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

function readStore(): StoreState {
  try {
    if (!fs.existsSync(STORE_FILE)) return { orders: [], sessions: [] };
    const raw = fs.readFileSync(STORE_FILE, 'utf-8').trim();
    if (!raw) return { orders: [], sessions: [] };
    const parsed = JSON.parse(raw) as Partial<StoreState>;
    return {
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      layout: Array.isArray(parsed.layout) ? parsed.layout : undefined,
    };
  } catch {
    return { orders: [], sessions: [] };
  }
}

function writeStore(store: StoreState): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? (JSON.parse(body) as Record<string, unknown>) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function ordersApiPlugin(): Plugin {
  return {
    name: 'id-vadapalani-sync-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] ?? '';
        if (
          !url.startsWith('/api/orders') &&
          !url.startsWith('/api/sessions') &&
          !url.startsWith('/api/layout')
        ) {
          return next();
        }

        try {
          const store = readStore();

          // === ORDERS ===
          if (req.method === 'GET' && url === '/api/orders') {
            const sorted = [...store.orders].sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            return sendJson(res, 200, sorted);
          }

          if (req.method === 'POST' && url === '/api/orders') {
            const payload = await readJsonBody(req);
            const tableNumber = String(payload.tableNumber || '01').padStart(2, '0');
            const now = new Date().toISOString();

            let activeSession = store.sessions.find(
              (s) => s.tableNumber === tableNumber && s.status === 'in'
            );
            if (!activeSession) {
              const sNum = store.sessions.length + 101;
              activeSession = {
                id: `SES-${sNum}`,
                tableNumber,
                guestCount: Number(payload.guestCount || 2),
                customerName: (payload.loyalty as { name?: string } | undefined)?.name,
                checkInAt: now,
                status: 'in',
                orderIds: [],
                totalSpent: 0,
              };
              store.sessions.unshift(activeSession);
            }

            const maxNum = store.orders.reduce((max, o) => {
              const num = Number.parseInt(o.id.replace('ORD-', ''), 10);
              return Number.isFinite(num) && num > max ? num : max;
            }, 1000);

            const tableOrderNumber = activeSession.orderIds.length + 1;
            const displayOrderNo = `T${tableNumber}-${String(tableOrderNumber).padStart(2, '0')}`;
            const totalAmount = Number(payload.totalAmount ?? 0);
            const orderId = `ORD-${maxNum + 1}`;

            const newOrder: StoredOrder = {
              id: orderId,
              tableNumber,
              tableOrderNumber,
              displayOrderNo,
              guestCount: activeSession.guestCount,
              sessionId: activeSession.id,
              items: Array.isArray(payload.items) ? payload.items : [],
              totalAmount,
              status: 'received',
              notes:
                typeof payload.notes === 'string' && payload.notes.trim()
                  ? payload.notes.trim()
                  : undefined,
              loyalty: payload.loyalty as StoredOrder['loyalty'],
              createdAt: now,
              updatedAt: now,
            };

            activeSession.orderIds.push(orderId);
            activeSession.totalSpent += totalAmount;
            if (!activeSession.customerName && newOrder.loyalty?.name) {
              activeSession.customerName = newOrder.loyalty.name;
            }

            store.orders.unshift(newOrder);
            writeStore(store);
            return sendJson(res, 201, newOrder);
          }

          if (req.method === 'PATCH' && url.startsWith('/api/orders/')) {
            const orderId = decodeURIComponent(url.replace('/api/orders/', ''));
            const payload = await readJsonBody(req);
            const idx = store.orders.findIndex((o) => o.id === orderId);
            if (idx === -1) return sendJson(res, 404, { error: 'Order not found' });

            const updates: Partial<StoredOrder> = {
              updatedAt: new Date().toISOString(),
            };

            if ('status' in payload) {
              const status = payload.status;
              if (status !== 'received' && status !== 'kitchen' && status !== 'delivered') {
                return sendJson(res, 400, { error: 'Invalid status' });
              }
              updates.status = status;
            }

            if ('deletedAt' in payload) {
              updates.deletedAt =
                typeof payload.deletedAt === 'string' && payload.deletedAt.trim()
                  ? payload.deletedAt
                  : undefined;
            }

            store.orders[idx] = {
              ...store.orders[idx],
              ...updates,
            };
            writeStore(store);
            return sendJson(res, 200, store.orders[idx]);
          }

          if (req.method === 'DELETE' && url === '/api/orders/trash') {
            store.orders = store.orders.filter((o) => !o.deletedAt);
            writeStore(store);
            return sendJson(res, 200, { ok: true });
          }

          if (req.method === 'DELETE' && url.startsWith('/api/orders/')) {
            const orderId = decodeURIComponent(url.replace('/api/orders/', ''));
            store.orders = store.orders.filter((o) => o.id !== orderId);
            writeStore(store);
            return sendJson(res, 200, { ok: true });
          }

          if (req.method === 'DELETE' && url === '/api/orders') {
            store.orders = [];
            writeStore(store);
            return sendJson(res, 200, { ok: true });
          }

          // === SESSIONS (CUSTOMERS IN / OUT) ===
          if (req.method === 'GET' && url === '/api/sessions') {
            return sendJson(res, 200, store.sessions);
          }

          if (req.method === 'POST' && url === '/api/sessions/checkin') {
            const payload = await readJsonBody(req);
            const tableNumber = String(payload.tableNumber || '01').padStart(2, '0');
            const guestCount = Math.max(1, Number(payload.guestCount || 2));
            const customerName =
              typeof payload.customerName === 'string' && payload.customerName.trim()
                ? payload.customerName.trim()
                : undefined;

            const existing = store.sessions.find(
              (s) => s.tableNumber === tableNumber && s.status === 'in'
            );
            if (existing) {
              existing.guestCount = guestCount;
              if (customerName) existing.customerName = customerName;
              writeStore(store);
              return sendJson(res, 200, existing);
            }

            const newSession: StoredSession = {
              id: `SES-${store.sessions.length + 101}`,
              tableNumber,
              guestCount,
              customerName,
              checkInAt: new Date().toISOString(),
              status: 'in',
              orderIds: [],
              totalSpent: 0,
            };
            store.sessions.unshift(newSession);
            writeStore(store);
            return sendJson(res, 201, newSession);
          }

          if (req.method === 'POST' && url === '/api/sessions/checkout') {
            const payload = await readJsonBody(req);
            const tableNumber = String(payload.tableNumber || '01').padStart(2, '0');
            const active = store.sessions.find(
              (s) => s.tableNumber === tableNumber && s.status === 'in'
            );
            if (!active) return sendJson(res, 404, { error: 'No active session for table' });

            const now = new Date().toISOString();
            active.status = 'out';
            active.checkOutAt = now;
            store.orders = store.orders.map((o) =>
              o.sessionId === active.id && o.status !== 'delivered'
                ? { ...o, status: 'delivered', updatedAt: now }
                : o
            );
            writeStore(store);
            return sendJson(res, 200, active);
          }

          if (req.method === 'DELETE' && url === '/api/sessions') {
            store.sessions = [];
            store.orders = [];
            writeStore(store);
            return sendJson(res, 200, { ok: true });
          }

          // === FLOOR LAYOUT ===
          if (req.method === 'GET' && url === '/api/layout') {
            return sendJson(res, 200, Array.isArray(store.layout) ? store.layout : []);
          }

          if (req.method === 'PUT' && url === '/api/layout') {
            const payload = await readJsonBody(req);
            const tables = Array.isArray(payload.tables) ? payload.tables : [];
            store.layout = tables;
            writeStore(store);
            return sendJson(res, 200, tables);
          }

          return sendJson(res, 405, { error: 'Method not allowed' });
        } catch (err) {
          return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), ordersApiPlugin()],
  css: {
    postcss: {
      plugins: [],
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
});
