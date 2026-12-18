import { DEFAULT_FLOOR_TABLES } from '../data/tablesData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { FloorTable, TableShape, WallId } from '../types';
import { clampTableToShop } from '../utils/floorGeometry';

const LAYOUT_KEY = 'id_vadapalani_floor_layout_v1';
const CHANNEL_NAME = 'id-vadapalani-sync';

let saveQueue: Promise<unknown> = Promise.resolve();
let inFlightSaves = 0;

export function hasPendingLayoutSave(): boolean {
  return inFlightSaves > 0;
}

function broadcastLayoutUpdate(): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ type: 'layout-updated', ts: Date.now() });
      ch.close();
    }
  } catch {
    // Ignore broadcast failures
  }
}

interface DbFloorTableRow {
  number: string;
  label: string;
  token: string;
  zone: string;
  seats: number;
  is_active: boolean;
  display_order: number;
  x: number | null;
  y: number | null;
  width: number | null;
  depth: number | null;
  rotation: number | null;
  shape: string | null;
  aligned_wall: string | null;
  is_locked: boolean | null;
}

function mapDbRowToFloorTable(row: DbFloorTableRow): FloorTable {
  const numStr = String(row.number).padStart(2, '0');
  const fallback =
    DEFAULT_FLOOR_TABLES.find((d) => d.number === numStr) ?? DEFAULT_FLOOR_TABLES[0];
  const shape: TableShape =
    row.shape === 'round' || row.shape === 'booth' || row.shape === 'rect'
      ? row.shape
      : fallback.shape;
  const alignedWall: WallId | null =
    row.aligned_wall === 'AB' ||
    row.aligned_wall === 'BC' ||
    row.aligned_wall === 'CD' ||
    row.aligned_wall === 'AD'
      ? row.aligned_wall
      : row.x === null || row.y === null
      ? fallback.alignedWall ?? null
      : null;

  return clampTableToShop({
    number: numStr,
    label: row.label?.trim() ? row.label : `Table ${numStr}`,
    token: row.token?.trim() ? row.token : `tbl_vdp_${numStr}`,
    zone: row.zone?.trim() ? row.zone : fallback.zone,
    seats: Math.max(1, Math.min(16, Number(row.seats ?? fallback.seats) || 4)),
    isActive: row.is_active ?? true,
    x: Number.isFinite(Number(row.x)) && row.x !== null ? Number(row.x) : fallback.x,
    y: Number.isFinite(Number(row.y)) && row.y !== null ? Number(row.y) : fallback.y,
    width: Math.max(0.7, Math.min(5, Number(row.width ?? fallback.width) || 1.5)),
    depth: Math.max(0.7, Math.min(3.5, Number(row.depth ?? fallback.depth) || 1.0)),
    rotation:
      Number.isFinite(Number(row.rotation)) && row.rotation !== null
        ? Number(row.rotation)
        : fallback.rotation,
    shape,
    alignedWall,
    isLocked: Boolean(row.is_locked),
  });
}

function normalizeTables(raw: unknown): FloorTable[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_FLOOR_TABLES.map((t) => clampTableToShop({ ...t }));
  }

  return raw
    .filter((item): item is Partial<FloorTable> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const numStr = String(item.number ?? idx + 1).padStart(2, '0');
      const fallback =
        DEFAULT_FLOOR_TABLES.find((d) => d.number === numStr) ?? DEFAULT_FLOOR_TABLES[0];
      const shape: TableShape =
        item.shape === 'round' || item.shape === 'booth' || item.shape === 'rect'
          ? item.shape
          : fallback.shape;
      return clampTableToShop({
        number: numStr,
        label: typeof item.label === 'string' && item.label.trim() ? item.label : `Table ${numStr}`,
        token: typeof item.token === 'string' && item.token.trim() ? item.token : `tbl_vdp_${numStr}`,
        zone: typeof item.zone === 'string' && item.zone.trim() ? item.zone : fallback.zone,
        seats: Math.max(1, Math.min(16, Number(item.seats ?? fallback.seats) || 4)),
        isActive: item.isActive ?? true,
        x: Number.isFinite(Number(item.x)) ? Number(item.x) : fallback.x,
        y: Number.isFinite(Number(item.y)) ? Number(item.y) : fallback.y,
        width: Math.max(0.7, Math.min(5, Number(item.width ?? fallback.width) || 1.4)),
        depth: Math.max(0.7, Math.min(3.5, Number(item.depth ?? fallback.depth) || 1.0)),
        rotation: Number.isFinite(Number(item.rotation)) ? Number(item.rotation) : fallback.rotation,
        shape,
        alignedWall: item.alignedWall ?? null,
        isLocked: Boolean(item.isLocked),
      });
    });
}

function readLocalLayout(): FloorTable[] | null {
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return normalizeTables(parsed);
  } catch {
    return null;
  }
}

function writeLocalLayout(tables: FloorTable[]): void {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(tables));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchFloorLayout(): Promise<FloorTable[]> {
  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('restaurant_tables')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true })
        .order('number', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        const mapped = normalizeTables((data as DbFloorTableRow[]).map(mapDbRowToFloorTable));
        writeLocalLayout(mapped);
        return mapped;
      }
    } catch {
      // Fall through to local/dev fallback
    }
  }

  try {
    const res = await fetch('/api/layout', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const normalized = normalizeTables(data);
        writeLocalLayout(normalized);
        return normalized;
      }
    }
  } catch {
    // Fall back to localStorage or defaults
  }

  return readLocalLayout() ?? DEFAULT_FLOOR_TABLES.map((t) => clampTableToShop({ ...t }));
}

export async function saveFloorLayout(tables: FloorTable[]): Promise<FloorTable[]> {
  const normalized = tables.map((t) => clampTableToShop({ ...t }));
  writeLocalLayout(normalized);

  const runSave = async (): Promise<FloorTable[]> => {
    if (isSupabaseConfigured && supabase) {
      const payload = normalized.map((t, idx) => ({
        number: t.number,
        label: t.label,
        token: t.token,
        zone: t.zone,
        seats: t.seats,
        is_active: t.isActive ?? true,
        display_order: idx + 1,
        x: t.x,
        y: t.y,
        width: t.width,
        depth: t.depth,
        rotation: t.rotation,
        shape: t.shape,
        aligned_wall: t.alignedWall ?? null,
        is_locked: Boolean(t.isLocked),
      }));

      const { data, error } = await supabase.rpc('save_floor_layout', {
        p_tables: payload,
      });

      if (error) {
        throw new Error(error.message);
      }

      if (Array.isArray(data) && data.length > 0) {
        const mapped = normalizeTables((data as DbFloorTableRow[]).map(mapDbRowToFloorTable));
        writeLocalLayout(mapped);
        broadcastLayoutUpdate();
        return mapped;
      }

      broadcastLayoutUpdate();
      return normalized;
    }

    try {
      await fetch('/api/layout', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tables: normalized }),
      });
      broadcastLayoutUpdate();
    } catch {
      // Local storage persistence already succeeded
    }

    return normalized;
  };

  inFlightSaves += 1;
  const queued = saveQueue.then(runSave, runSave).finally(() => {
    inFlightSaves = Math.max(0, inFlightSaves - 1);
  });
  saveQueue = queued.catch(() => undefined);
  return queued;
}

export async function resetFloorLayout(): Promise<FloorTable[]> {
  const defaults = DEFAULT_FLOOR_TABLES.map((t) => clampTableToShop({ ...t }));
  return saveFloorLayout(defaults);
}

export function subscribeToLayoutUpdates(onUpdate: () => void): () => void {
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        if ((event.data as { type?: string } | null)?.type === 'layout-updated') {
          onUpdate();
        }
      };
    }
  } catch {
    channel = null;
  }

  const client = supabase;
  let rtChannel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
  if (isSupabaseConfigured && client) {
    rtChannel = client
      .channel(`id-vadapalani-layout-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'restaurant_tables' },
        () => onUpdate()
      )
      .subscribe();
  }

  return () => {
    channel?.close();
    if (rtChannel && client) {
      client.removeChannel(rtChannel);
    }
  };
}

export type TablePreset = '2-round' | '4-rect' | '6-booth' | '8-family';

export function createNewFloorTable(existing: FloorTable[], preset: TablePreset): FloorTable {
  const usedNumbers = new Set(existing.map((t) => Number.parseInt(t.number, 10)));
  let nextNum = 1;
  while (usedNumbers.has(nextNum) && nextNum < 99) {
    nextNum += 1;
  }
  const numStr = String(nextNum).padStart(2, '0');

  const spec: Record<
    TablePreset,
    { seats: number; width: number; depth: number; shape: TableShape; zone: string }
  > = {
    '2-round': { seats: 2, width: 1.0, depth: 1.0, shape: 'round', zone: 'Main Dining' },
    '4-rect': { seats: 4, width: 1.5, depth: 1.0, shape: 'rect', zone: 'Main Dining' },
    '6-booth': { seats: 6, width: 2.1, depth: 1.1, shape: 'booth', zone: 'Family Booth' },
    '8-family': { seats: 8, width: 2.4, depth: 1.15, shape: 'booth', zone: 'Family Booth' },
  };

  const chosen = spec[preset];

  // Find a non-overlapping spot inside the shop floor
  let candidateX = 8.0;
  let candidateY = 4.0;
  const candidateSpots: [number, number][] = [];
  for (let y = 2.0; y <= 6.2; y += 1.4) {
    for (let x = 2.0; x <= 13.5; x += 2.1) {
      candidateSpots.push([x, y]);
    }
  }

  for (const [cx, cy] of candidateSpots) {
    const overlaps = existing.some(
      (t) =>
        Math.abs(t.x - cx) < (t.width + chosen.width) * 0.55 &&
        Math.abs(t.y - cy) < (t.depth + chosen.depth) * 0.65
    );
    if (!overlaps) {
      candidateX = cx;
      candidateY = cy;
      break;
    }
  }

  return clampTableToShop({
    number: numStr,
    label: `Table ${numStr}`,
    token: `tbl_vdp_${numStr}`,
    zone: chosen.zone,
    seats: chosen.seats,
    isActive: true,
    x: candidateX,
    y: candidateY,
    width: chosen.width,
    depth: chosen.depth,
    rotation: 0,
    shape: chosen.shape,
    alignedWall: null,
    isLocked: false,
  });
}
