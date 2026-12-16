import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

interface StoredOrder {
  id: string;
  tableNumber: string;
  items: unknown[];
  totalAmount: number;
  status: 'received' | 'kitchen' | 'delivered';
  notes?: string;
  loyalty?: { name?: string; phone?: string; eligible: boolean };
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');

function readOrders(): StoredOrder[] {
  try {
    if (!fs.existsSync(ORDERS_FILE)) return [];
    const raw = fs.readFileSync(ORDERS_FILE, 'utf-8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeOrders(orders: StoredOrder[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf-8');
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
    name: 'id-vadapalani-orders-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] ?? '';
        if (!url.startsWith('/api/orders')) {
          return next();
        }

        try {
          if (req.method === 'GET' && url === '/api/orders') {
            const orders = readOrders().sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
            return sendJson(res, 200, orders);
          }

          if (req.method === 'POST' && url === '/api/orders') {
            const payload = await readJsonBody(req);
            const orders = readOrders();
            const maxNum = orders.reduce((max, o) => {
              const num = Number.parseInt(o.id.replace('ORD-', ''), 10);
              return Number.isFinite(num) && num > max ? num : max;
            }, 1000);
            const now = new Date().toISOString();
            const newOrder: StoredOrder = {
              id: `ORD-${maxNum + 1}`,
              tableNumber: String(payload.tableNumber || '01').padStart(2, '0'),
              items: Array.isArray(payload.items) ? payload.items : [],
              totalAmount: Number(payload.totalAmount ?? payload.subtotal ?? 0),
              status: 'received',
              notes: typeof payload.notes === 'string' && payload.notes.trim() ? payload.notes.trim() : undefined,
              loyalty: payload.loyalty as StoredOrder['loyalty'],
              createdAt: now,
              updatedAt: now,
            };
            orders.unshift(newOrder);
            writeOrders(orders);
            return sendJson(res, 201, newOrder);
          }

          if (req.method === 'PATCH' && url.startsWith('/api/orders/')) {
            const orderId = decodeURIComponent(url.replace('/api/orders/', ''));
            const payload = await readJsonBody(req);
            const status = payload.status;
            if (status !== 'received' && status !== 'kitchen' && status !== 'delivered') {
              return sendJson(res, 400, { error: 'Invalid status' });
            }
            const orders = readOrders();
            const idx = orders.findIndex((o) => o.id === orderId);
            if (idx === -1) {
              return sendJson(res, 404, { error: 'Order not found' });
            }
            orders[idx] = {
              ...orders[idx],
              status,
              updatedAt: new Date().toISOString(),
            };
            writeOrders(orders);
            return sendJson(res, 200, orders[idx]);
          }

          if (req.method === 'DELETE' && url === '/api/orders') {
            writeOrders([]);
            return sendJson(res, 200, { ok: true });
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
