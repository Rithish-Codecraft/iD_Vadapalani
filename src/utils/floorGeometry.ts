import type { FloorTable, Order, TableSession, WallId } from '../types';

export const WALL_CD_LENGTH = Math.hypot(16, 3); // ~16.2788 m
export const WALL_CD_ANGLE_DEG = Number((Math.atan2(3, 16) * (180 / Math.PI)).toFixed(2)); // 10.62°
export const SHOP_AREA_SQM = 136;

export const SHOP_CORNERS = {
  A: { x: 0, y: 0, angleDeg: 90 },
  B: { x: 16, y: 0, angleDeg: 90 },
  C: { x: 16, y: 10, angleDeg: 79.4 },
  D: { x: 0, y: 7, angleDeg: 100.6 },
} as const;

export interface ShopWallMeta {
  id: WallId;
  label: string;
  shortLabel: string;
  lengthM: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  angleDeg: number;
  nx: number;
  ny: number;
}

export const SHOP_WALLS: ShopWallMeta[] = [
  {
    id: 'AB',
    label: 'Wall A–B (16.0m · 0°)',
    shortLabel: 'Wall A–B',
    lengthM: 16,
    x1: 0,
    y1: 0,
    x2: 16,
    y2: 0,
    angleDeg: 0,
    nx: 0,
    ny: 1,
  },
  {
    id: 'BC',
    label: 'Wall B–C (10.0m · 90°)',
    shortLabel: 'Wall B–C',
    lengthM: 10,
    x1: 16,
    y1: 0,
    x2: 16,
    y2: 10,
    angleDeg: 90,
    nx: -1,
    ny: 0,
  },
  {
    id: 'CD',
    label: `Wall C–D (${WALL_CD_LENGTH.toFixed(2)}m · ${WALL_CD_ANGLE_DEG}°)`,
    shortLabel: 'Wall C–D',
    lengthM: Number(WALL_CD_LENGTH.toFixed(2)),
    x1: 16,
    y1: 10,
    x2: 0,
    y2: 7,
    angleDeg: WALL_CD_ANGLE_DEG,
    nx: 3 / WALL_CD_LENGTH,
    ny: -16 / WALL_CD_LENGTH,
  },
  {
    id: 'AD',
    label: 'Wall A–D (7.0m · 90°)',
    shortLabel: 'Wall A–D',
    lengthM: 7,
    x1: 0,
    y1: 7,
    x2: 0,
    y2: 0,
    angleDeg: 90,
    nx: 1,
    ny: 0,
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function snapCoord(value: number, step = 0.25): number {
  if (step <= 0) return round2(value);
  return round2(Math.round(value / step) * step);
}

export function getTableFootprintPoints(
  table: Pick<FloorTable, 'x' | 'y' | 'width' | 'depth' | 'rotation' | 'shape'>
): { x: number; y: number }[] {
  const rad = (table.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = table.width / 2;
  const hd = table.depth / 2;

  if (table.shape === 'round') {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      const lx = hw * Math.cos(a);
      const ly = hd * Math.sin(a);
      pts.push({
        x: table.x + lx * cos - ly * sin,
        y: table.y + lx * sin + ly * cos,
      });
    }
    return pts;
  }

  const corners = [
    { lx: -hw, ly: -hd },
    { lx: hw, ly: -hd },
    { lx: hw, ly: hd },
    { lx: -hw, ly: hd },
  ];
  return corners.map(({ lx, ly }) => ({
    x: table.x + lx * cos - ly * sin,
    y: table.y + lx * sin + ly * cos,
  }));
}

export function signedInwardDistanceToWall(px: number, py: number, wallId: WallId): number {
  switch (wallId) {
    case 'AB':
      return py;
    case 'BC':
      return 16 - px;
    case 'AD':
      return px;
    case 'CD':
      return (3 * px - 16 * (py - 7)) / WALL_CD_LENGTH;
  }
}

export function clampTableToShop(table: FloorTable, wallMargin = 0.16): FloorTable {
  let x = table.x;
  let y = table.depth > 0 ? table.y : 3.5;

  for (let pass = 0; pass < 4; pass += 1) {
    const pts = getTableFootprintPoints({
      x,
      y,
      width: table.width,
      depth: table.depth,
      rotation: table.rotation,
      shape: table.shape,
    });

    for (const wall of SHOP_WALLS) {
      let minDist = Infinity;
      for (const p of pts) {
        const d = signedInwardDistanceToWall(p.x, p.y, wall.id);
        if (d < minDist) minDist = d;
      }
      if (minDist < wallMargin) {
        const push = wallMargin - minDist;
        x += wall.nx * push;
        y += wall.ny * push;
      }
    }
  }

  return {
    ...table,
    x: round2(x),
    y: round2(y),
  };
}

export function alignTableToWall(
  table: FloorTable,
  wallId: WallId,
  wallGap = 0.16
): FloorTable {
  let nextRotation = 0;
  let nextX = table.x;
  let nextY = table.y;

  if (wallId === 'AB') {
    nextRotation = 0;
    nextY = wallGap + table.depth / 2;
  } else if (wallId === 'BC') {
    nextRotation = 90;
    nextX = 16 - wallGap - table.depth / 2;
  } else if (wallId === 'AD') {
    nextRotation = 90;
    nextX = wallGap + table.depth / 2;
  } else {
    // Wall C-D: D(0,7) -> C(16,10)
    nextRotation = WALL_CD_ANGLE_DEG;
    const ux = 16 / WALL_CD_LENGTH;
    const uy = 3 / WALL_CD_LENGTH;
    const nx = 3 / WALL_CD_LENGTH;
    const ny = -16 / WALL_CD_LENGTH;

    const projT = (table.x - 0) * ux + (table.y - 7) * uy;
    const halfSpan = table.width / 2 + wallGap + 0.15;
    const clampedT = Math.max(halfSpan, Math.min(WALL_CD_LENGTH - halfSpan, projT));
    const baseOnWallX = 0 + clampedT * ux;
    const baseOnWallY = 7 + clampedT * uy;

    const inwardOffset = table.depth / 2 + wallGap;
    nextX = baseOnWallX + nx * inwardOffset;
    nextY = baseOnWallY + ny * inwardOffset;
  }

  return clampTableToShop(
    {
      ...table,
      x: round2(nextX),
      y: round2(nextY),
      rotation: nextRotation,
      alignedWall: wallId,
    },
    wallGap
  );
}

export function findNearestWall(table: FloorTable, maxDistM = 0.45): WallId | null {
  const pts = getTableFootprintPoints(table);
  let bestWall: WallId | null = null;
  let bestDist = maxDistM;

  for (const wall of SHOP_WALLS) {
    let minPtDist = Infinity;
    for (const p of pts) {
      const d = signedInwardDistanceToWall(p.x, p.y, wall.id);
      if (d < minPtDist) minPtDist = d;
    }
    if (minPtDist <= bestDist) {
      bestDist = minPtDist;
      bestWall = wall.id;
    }
  }

  return bestWall;
}

export interface SeatPosition {
  rx: number;
  ry: number;
  angleDeg: number;
}

export function getSeatPositions(table: FloorTable): SeatPosition[] {
  const seats = Math.max(1, table.seats);
  const hw = table.width / 2;
  const hd = table.depth / 2;
  const offset = 0.22;
  const result: SeatPosition[] = [];

  if (table.shape === 'round') {
    for (let i = 0; i < seats; i += 1) {
      const a = (i * 2 * Math.PI) / seats - Math.PI / 2;
      result.push({
        rx: (hw + offset) * Math.cos(a),
        ry: (hd + offset) * Math.sin(a),
        angleDeg: (a * 180) / Math.PI + 90,
      });
    }
    return result;
  }

  if (table.shape === 'booth') {
    const topCount = Math.ceil(seats / 2);
    const botCount = seats - topCount;
    for (let i = 0; i < topCount; i += 1) {
      const frac = topCount === 1 ? 0.5 : (i + 0.5) / topCount;
      result.push({
        rx: -hw + frac * table.width,
        ry: -(hd + offset * 0.85),
        angleDeg: 0,
      });
    }
    for (let i = 0; i < botCount; i += 1) {
      const frac = botCount === 1 ? 0.5 : (i + 0.5) / botCount;
      result.push({
        rx: -hw + frac * table.width,
        ry: hd + offset * 0.85,
        angleDeg: 180,
      });
    }
    return result;
  }

  // Rectangular table: distribute along top/bottom first, ends if > 4 or odd
  const useEnds = seats >= 6 || seats === 2;
  if (seats === 2) {
    return [
      { rx: 0, ry: -(hd + offset), angleDeg: 0 },
      { rx: 0, ry: hd + offset, angleDeg: 180 },
    ];
  }

  const endSeats = useEnds && seats >= 6 ? 2 : 0;
  const sideTotal = seats - endSeats;
  const topCount = Math.ceil(sideTotal / 2);
  const botCount = sideTotal - topCount;

  for (let i = 0; i < topCount; i += 1) {
    const frac = topCount === 1 ? 0.5 : (i + 0.5) / topCount;
    result.push({
      rx: -hw + frac * table.width,
      ry: -(hd + offset),
      angleDeg: 0,
    });
  }
  for (let i = 0; i < botCount; i += 1) {
    const frac = botCount === 1 ? 0.5 : (i + 0.5) / botCount;
    result.push({
      rx: -hw + frac * table.width,
      ry: hd + offset,
      angleDeg: 180,
    });
  }
  if (endSeats === 2) {
    result.push({ rx: -(hw + offset), ry: 0, angleDeg: -90 });
    result.push({ rx: hw + offset, ry: 0, angleDeg: 90 });
  }
  return result;
}

export type TableSurfaceStatus = 'free' | 'order' | 'delivered';

export interface TableSurfaceInfo {
  status: TableSurfaceStatus;
  activeSession?: TableSession;
  tableOrders: Order[];
  pendingOrders: Order[];
  deliveredOrders: Order[];
  runningBill: number;
}

export const SURFACE_STATUS_COLORS: Record<
  TableSurfaceStatus,
  {
    label: string;
    fill: string;
    stroke: string;
    chair: string;
    text: string;
    subtext: string;
    badgeBg: string;
  }
> = {
  free: {
    label: 'Free',
    fill: '#EAF2E4',
    stroke: '#1E4428',
    chair: '#5B8F43',
    text: '#12261A',
    subtext: '#1E4428',
    badgeBg: '#1E4428',
  },
  order: {
    label: 'Order',
    fill: '#FEF3C7',
    stroke: '#D97706',
    chair: '#F59E0B',
    text: '#92400E',
    subtext: '#B45309',
    badgeBg: '#D97706',
  },
  delivered: {
    label: 'Delivered',
    fill: '#DBEAFE',
    stroke: '#2563EB',
    chair: '#3B82F6',
    text: '#1E3A8A',
    subtext: '#1D4ED8',
    badgeBg: '#2563EB',
  },
};

export function getTableSurfaceInfo(
  tableNumber: string,
  sessions: TableSession[],
  orders: Order[]
): TableSurfaceInfo {
  const activeSession = sessions.find(
    (s) => s.tableNumber === tableNumber && s.status === 'in'
  );
  const tableOrders = orders.filter((o) =>
    activeSession
      ? o.sessionId === activeSession.id
      : o.tableNumber === tableNumber && o.status !== 'delivered'
  );
  const pendingOrders = tableOrders.filter((o) => o.status !== 'delivered');
  const deliveredOrders = tableOrders.filter((o) => o.status === 'delivered');
  const runningBill = tableOrders.reduce((s, o) => s + o.totalAmount, 0);

  let status: TableSurfaceStatus = 'free';
  if (pendingOrders.length > 0) {
    status = 'order';
  } else if (activeSession) {
    status = 'delivered';
  }

  return {
    status,
    activeSession,
    tableOrders,
    pendingOrders,
    deliveredOrders,
    runningBill,
  };
}
