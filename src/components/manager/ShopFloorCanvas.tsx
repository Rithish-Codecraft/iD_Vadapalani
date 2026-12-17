import { useRef, useState } from 'react';
import type { FloorTable, Order, TableSession, WallId } from '../../types';
import {
  alignTableToWall,
  clampTableToShop,
  findNearestWall,
  getTableSurfaceInfo,
  SHOP_CORNERS,
  SHOP_WALLS,
  snapCoord,
  SURFACE_STATUS_COLORS,
  type TableSurfaceStatus,
  WALL_CD_ANGLE_DEG,
  WALL_CD_LENGTH,
} from '../../utils/floorGeometry';

interface ShopFloorCanvasProps {
  tables: FloorTable[];
  sessions: TableSession[];
  orders: Order[];
  selectedTableNo: string | null;
  statusFilter?: TableSurfaceStatus | 'all';
  editMode: boolean;
  snapToGrid: boolean;
  magneticWallSnap: boolean;
  onSelectTable: (tableNumber: string | null) => void;
  onMoveTable: (updated: FloorTable) => void;
  onCommitLayout: (nextTables: FloorTable[]) => void;
}

interface DragState {
  tableNumber: string;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  moved: boolean;
  activeWall: WallId | null;
}

function clientToSvgMeters(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number
): { x: number; y: number } | null {
  if (!svg) return null;
  const ctm = svg.getScreenCTM();
  if (!ctm) return null;
  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const transformed = pt.matrixTransform(ctm.inverse());
  return { x: transformed.x, y: transformed.y };
}

export function ShopFloorCanvas({
  tables,
  sessions,
  orders,
  selectedTableNo,
  statusFilter = 'all',
  editMode,
  snapToGrid,
  magneticWallSnap,
  onSelectTable,
  onMoveTable,
  onCommitLayout,
}: ShopFloorCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [dragPreviewTable, setDragPreviewTable] = useState<FloorTable | null>(null);

  const handlePointerDownTable = (e: React.PointerEvent<SVGGElement>, table: FloorTable) => {
    e.stopPropagation();
    onSelectTable(table.number);

    if (!editMode || table.isLocked) return;

    const pt = clientToSvgMeters(svgRef.current, e.clientX, e.clientY);
    if (!pt) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({
      tableNumber: table.number,
      offsetX: pt.x - table.x,
      offsetY: pt.y - table.y,
      startX: table.x,
      startY: table.y,
      moved: false,
      activeWall: table.alignedWall ?? null,
    });
    setDragPreviewTable(table);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag || !editMode) return;
    const target = tables.find((t) => t.number === drag.tableNumber);
    if (!target) return;

    const pt = clientToSvgMeters(svgRef.current, e.clientX, e.clientY);
    if (!pt) return;

    let rawX = pt.x - drag.offsetX;
    let rawY = pt.y - drag.offsetY;

    if (snapToGrid) {
      rawX = snapCoord(rawX, 0.25);
      rawY = snapCoord(rawY, 0.25);
    }

    const distMoved = Math.hypot(rawX - drag.startX, rawY - drag.startY);
    if (!drag.moved && distMoved < 0.06) return;

    let nextTable: FloorTable = clampTableToShop({
      ...target,
      x: rawX,
      y: rawY,
      alignedWall: null,
    });

    let nearWall: WallId | null = null;
    if (magneticWallSnap) {
      nearWall = findNearestWall(nextTable, 0.42);
      if (nearWall) {
        nextTable = alignTableToWall(nextTable, nearWall);
      }
    }

    setDrag((prev) => (prev ? { ...prev, moved: true, activeWall: nearWall } : null));
    setDragPreviewTable(nextTable);
    onMoveTable(nextTable);
  };

  const handlePointerUp = () => {
    if (!drag) return;
    if (drag.moved && dragPreviewTable) {
      const committed = tables.map((t) =>
        t.number === dragPreviewTable.number ? dragPreviewTable : t
      );
      onCommitLayout(committed);
    }
    setDrag(null);
    setDragPreviewTable(null);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#E7E2D8] bg-white shadow-xs select-none">
      {/* Minimal Drag Coordinate HUD (only while dragging) */}
      {drag?.moved && dragPreviewTable && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-lg bg-[#18181B]/85 px-2.5 py-1 text-[11px] font-medium tabular-nums text-white shadow-sm">
          X {dragPreviewTable.x.toFixed(1)}m · Y {dragPreviewTable.y.toFixed(1)}m
          {drag.activeWall ? ` · ${drag.activeWall}` : ''}
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox="-1.25 -1.1 18.5 12.3"
        className={`block w-full h-auto touch-none ${editMode ? 'cursor-crosshair' : 'cursor-default'}`}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={() => onSelectTable(null)}
      >
        <defs>
          <clipPath id="shop-floor-clip">
            <polygon points="0,0 16,0 16,10 0,7" />
          </clipPath>
          <pattern id="grid-1m" width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#EFECE6" strokeWidth="0.02" />
          </pattern>
          <filter id="table-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="0.04" stdDeviation="0.045" floodColor="#18181B" floodOpacity="0.08" />
          </filter>
        </defs>

        {/* Clean Floor Surface & 1m Hairline Grid */}
        <g clipPath="url(#shop-floor-clip)">
          <polygon points="0,0 16,0 16,10 0,7" fill="#FAF8F5" />
          <rect x="0" y="0" width="16" height="10" fill="url(#grid-1m)" />
        </g>

        {/* Shop Perimeter Walls */}
        {SHOP_WALLS.map((wall) => {
          const isSnapping = drag?.activeWall === wall.id;
          return (
            <line
              key={wall.id}
              x1={wall.x1}
              y1={wall.y1}
              x2={wall.x2}
              y2={wall.y2}
              stroke={isSnapping ? '#F59E0B' : '#1C1917'}
              strokeWidth={isSnapping ? '0.16' : '0.11'}
              strokeLinecap="round"
            />
          );
        })}

        {/* Minimal Outer Dimension Guides */}
        <g fill="#78716C" stroke="#D6D0C4" strokeWidth="0.025">
          {/* Top A-B: 16 m */}
          <line x1="0" y1="-0.45" x2="16" y2="-0.45" />
          <text
            x="8"
            y="-0.62"
            textAnchor="middle"
            stroke="none"
            fontSize="0.34"
            fontWeight="600"
          >
            16 m
          </text>

          {/* Left A-D: 7 m */}
          <line x1="-0.5" y1="0" x2="-0.5" y2="7" />
          <text
            x="-0.74"
            y="3.5"
            textAnchor="middle"
            stroke="none"
            fontSize="0.34"
            fontWeight="600"
            transform="rotate(-90 -0.74 3.5)"
          >
            7 m
          </text>

          {/* Right B-C: 10 m */}
          <line x1="16.5" y1="0" x2="16.5" y2="10" />
          <text
            x="16.78"
            y="5"
            textAnchor="middle"
            stroke="none"
            fontSize="0.34"
            fontWeight="600"
            transform="rotate(90 16.78 5)"
          >
            10 m
          </text>

          {/* Bottom Angled C-D: ~16.3 m */}
          <line x1="-0.08" y1="7.48" x2="15.92" y2="10.48" />
          <text
            x="7.85"
            y="9.42"
            textAnchor="middle"
            stroke="none"
            fontSize="0.34"
            fontWeight="600"
            transform={`rotate(${WALL_CD_ANGLE_DEG} 7.85 9.42)`}
          >
            {WALL_CD_LENGTH.toFixed(1)} m
          </text>
        </g>

        {/* Subtle Corner Markers A, B, C, D */}
        {(
          [
            { key: 'A', ...SHOP_CORNERS.A, dx: -0.26, dy: -0.2 },
            { key: 'B', ...SHOP_CORNERS.B, dx: 0.26, dy: -0.2 },
            { key: 'C', ...SHOP_CORNERS.C, dx: 0.28, dy: 0.26 },
            { key: 'D', ...SHOP_CORNERS.D, dx: -0.28, dy: 0.26 },
          ] as const
        ).map((c) => (
          <text
            key={c.key}
            x={c.x + c.dx}
            y={c.y + c.dy}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#78716C"
            fontSize="0.34"
            fontWeight="700"
          >
            {c.key}
          </text>
        ))}

        {/* Clean Architectural Tables Layer */}
        {tables.map((table) => {
          const info = getTableSurfaceInfo(table.number, sessions, orders);
          const theme = SURFACE_STATUS_COLORS[info.status];
          const isSelected = selectedTableNo === table.number;
          const isDraggingThis = drag?.tableNumber === table.number;
          const isDimmed = statusFilter !== 'all' && info.status !== statusFilter;

          const subLabel =
            info.status === 'free'
              ? `${table.seats} seats`
              : info.status === 'order'
              ? info.runningBill > 0
                ? `₹${info.runningBill}`
                : 'Order'
              : info.runningBill > 0
              ? `₹${info.runningBill}`
              : 'Served';

          const cornerRadius = table.shape === 'booth' ? '0.24' : '0.16';

          return (
            <g
              key={table.number}
              transform={`translate(${table.x}, ${table.y}) rotate(${table.rotation})`}
              opacity={isDimmed ? 0.24 : 1}
              onPointerDown={(e) => handlePointerDownTable(e, table)}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTable(table.number);
              }}
              className={
                editMode
                  ? table.isLocked
                    ? 'cursor-not-allowed'
                    : isDraggingThis
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-pointer'
              }
            >
              {/* Crisp Solid Outer Selection Ring */}
              {isSelected &&
                (table.shape === 'round' ? (
                  <ellipse
                    rx={table.width / 2 + 0.11}
                    ry={table.depth / 2 + 0.11}
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="0.045"
                  />
                ) : (
                  <rect
                    x={-table.width / 2 - 0.11}
                    y={-table.depth / 2 - 0.11}
                    width={table.width + 0.22}
                    height={table.depth + 0.22}
                    rx="0.24"
                    fill="none"
                    stroke="#18181B"
                    strokeWidth="0.045"
                  />
                ))}

              {/* Clean Table Surface */}
              <g filter="url(#table-shadow)">
                {table.shape === 'round' ? (
                  <ellipse
                    rx={table.width / 2}
                    ry={table.depth / 2}
                    fill={theme.fill}
                    stroke={theme.stroke}
                    strokeWidth="0.065"
                  />
                ) : (
                  <rect
                    x={-table.width / 2}
                    y={-table.depth / 2}
                    width={table.width}
                    height={table.depth}
                    rx={cornerRadius}
                    fill={theme.fill}
                    stroke={theme.stroke}
                    strokeWidth="0.065"
                  />
                )}
              </g>

              {/* Upright Centered Typography */}
              <g transform={`rotate(${-table.rotation})`}>
                <text
                  y="-0.06"
                  textAnchor="middle"
                  fill={theme.text}
                  fontSize="0.34"
                  fontWeight="700"
                >
                  T{table.number}
                </text>
                <text
                  y="0.24"
                  textAnchor="middle"
                  fill={theme.subtext}
                  fontSize="0.19"
                  fontWeight="600"
                  opacity="0.9"
                >
                  {subLabel}
                </text>
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
