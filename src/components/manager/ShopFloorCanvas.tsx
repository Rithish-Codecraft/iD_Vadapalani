import { useRef, useState } from 'react';
import type { FloorTable, Order, TableSession, WallId } from '../../types';
import {
  alignTableToWall,
  clampTableToShop,
  findNearestWall,
  getTableSurfaceInfo,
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
  onDragStateChange?: (dragging: boolean) => void;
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
  onDragStateChange,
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
    onDragStateChange?.(true);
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
    onDragStateChange?.(false);
  };

  // Architectural wall opening geometry
  // Wall C-D unit vector (D(0,7) -> C(16,10)), inward normal, and outward normal
  const cdUx = 16 / WALL_CD_LENGTH;
  const cdUy = 3 / WALL_CD_LENGTH;
  const cdInNx = cdUy;
  const cdInNy = -cdUx;
  const cdOutNx = -cdUy;
  const cdOutNy = cdUx;

  // 3m wide Restaurant Entrance centered at midpoint of D-C
  const cdMidT = WALL_CD_LENGTH / 2;
  const entStartT = cdMidT - 1.5;
  const entEndT = cdMidT + 1.5;
  const entE1 = { x: entStartT * cdUx, y: 7 + entStartT * cdUy };
  const entE2 = { x: entEndT * cdUx, y: 7 + entEndT * cdUy };
  const entMid = { x: cdMidT * cdUx, y: 7 + cdMidT * cdUy };
  const entLabelPos = { x: entMid.x + cdOutNx * 0.52, y: entMid.y + cdOutNy * 0.52 };

  // Inward double-door arc anchors (1.15m leaf arcs along D-C opening)
  const leafR = 1.15;
  const leftLeafEdge = { x: entE1.x + cdUx * leafR, y: entE1.y + cdUy * leafR };
  const leftLeafIn = { x: entE1.x + cdInNx * leafR, y: entE1.y + cdInNy * leafR };
  const rightLeafEdge = { x: entE2.x - cdUx * leafR, y: entE2.y - cdUy * leafR };
  const rightLeafIn = { x: entE2.x + cdInNx * leafR, y: entE2.y + cdInNy * leafR };

  const jambHalf = 0.1;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#C7E9A5] bg-white shadow-xs select-none">
      {/* Minimal Drag Coordinate HUD (only while dragging) */}
      {drag?.moved && dragPreviewTable && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-lg bg-[#1B3B1A]/90 px-2.5 py-1 text-[11px] font-medium tabular-nums text-white shadow-sm">
          X {dragPreviewTable.x.toFixed(1)}m · Y {dragPreviewTable.y.toFixed(1)}m
          {drag.activeWall ? ` · ${drag.activeWall}` : ''}
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox="-2.1 -0.45 18.6 11.2"
        style={{ fontFamily: "'Times New Roman', Times, serif" }}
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
            <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#C7E9A5" strokeWidth="0.03" opacity="0.55" />
          </pattern>
          <filter id="table-shadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="0.04" stdDeviation="0.045" floodColor="#1B3B1A" floodOpacity="0.08" />
          </filter>
        </defs>

        {/* Clean Floor Surface & 1m Hairline Grid */}
        <g clipPath="url(#shop-floor-clip)">
          <polygon points="0,0 16,0 16,10 0,7" fill="#FFFFFF" />
          <rect x="0" y="0" width="16" height="10" fill="url(#grid-1m)" />

          {/* Subtle architectural door swing arcs clipped neatly inside shop */}
          {/* Kitchen service swing near A (y = 0.55..2.05) */}
          <path
            d="M 0.9 0.55 A 0.9 0.9 0 0 1 0 1.45"
            fill="none"
            stroke="#D97706"
            strokeWidth="0.03"
            strokeDasharray="0.1 0.08"
            opacity="0.45"
          />
          {/* Hand wash swing near D (y = 5.25..6.45) */}
          <path
            d="M 0.75 5.25 A 0.75 0.75 0 0 1 0 6.0"
            fill="none"
            stroke="#2563EB"
            strokeWidth="0.03"
            strokeDasharray="0.1 0.08"
            opacity="0.45"
          />
          {/* 3m Restaurant Entrance inward double-door leaf arcs along D-C */}
          <path
            d={`M ${leftLeafEdge.x} ${leftLeafEdge.y} A ${leafR} ${leafR} 0 0 0 ${leftLeafIn.x} ${leftLeafIn.y}`}
            fill="none"
            stroke="#8FCF6A"
            strokeWidth="0.03"
            strokeDasharray="0.12 0.09"
            opacity="0.7"
          />
          <path
            d={`M ${rightLeafEdge.x} ${rightLeafEdge.y} A ${leafR} ${leafR} 0 0 1 ${rightLeafIn.x} ${rightLeafIn.y}`}
            fill="none"
            stroke="#8FCF6A"
            strokeWidth="0.03"
            strokeDasharray="0.12 0.09"
            opacity="0.7"
          />
        </g>

        {/* Shop Perimeter Walls with Authentic Architectural Openings */}
        {/* Wall A-B (Top) */}
        <line
          x1={0}
          y1={0}
          x2={16}
          y2={0}
          stroke={drag?.activeWall === 'AB' ? '#D97706' : '#1B3B1A'}
          strokeWidth={drag?.activeWall === 'AB' ? '0.16' : '0.11'}
          strokeLinecap="round"
        />

        {/* Wall B-C (Right) */}
        <line
          x1={16}
          y1={0}
          x2={16}
          y2={10}
          stroke={drag?.activeWall === 'BC' ? '#D97706' : '#1B3B1A'}
          strokeWidth={drag?.activeWall === 'BC' ? '0.16' : '0.11'}
          strokeLinecap="round"
        />

        {/* Wall A-D (Left) split around Kitchen (0.55..2.05) and Hand Wash (5.25..6.45) */}
        {(
          [
            [0, 0.55],
            [2.05, 5.25],
            [6.45, 7],
          ] as const
        ).map(([y1, y2], idx) => (
          <line
            key={`ad-${idx}`}
            x1={0}
            y1={y1}
            x2={0}
            y2={y2}
            stroke={drag?.activeWall === 'AD' ? '#D97706' : '#1B3B1A'}
            strokeWidth={drag?.activeWall === 'AD' ? '0.16' : '0.11'}
            strokeLinecap="round"
          />
        ))}

        {/* Wall D-C (Bottom Slanted) split around 3m Midpoint Restaurant Entrance */}
        <line
          x1={0}
          y1={7}
          x2={entE1.x}
          y2={entE1.y}
          stroke={drag?.activeWall === 'CD' ? '#D97706' : '#1B3B1A'}
          strokeWidth={drag?.activeWall === 'CD' ? '0.16' : '0.11'}
          strokeLinecap="round"
        />
        <line
          x1={entE2.x}
          y1={entE2.y}
          x2={16}
          y2={10}
          stroke={drag?.activeWall === 'CD' ? '#D97706' : '#1B3B1A'}
          strokeWidth={drag?.activeWall === 'CD' ? '0.16' : '0.11'}
          strokeLinecap="round"
        />

        {/* Doorway Thresholds, Jambs & Minimalist Labels */}
        {/* Kitchen Entrance near A */}
        <g>
          <line x1={-jambHalf} y1={0.55} x2={jambHalf} y2={0.55} stroke="#1B3B1A" strokeWidth="0.06" />
          <line x1={-jambHalf} y1={2.05} x2={jambHalf} y2={2.05} stroke="#1B3B1A" strokeWidth="0.06" />
          <line
            x1={0}
            y1={0.55}
            x2={0}
            y2={2.05}
            stroke="#D97706"
            strokeWidth="0.06"
            strokeDasharray="0.14 0.1"
          />
          <text
            x={-0.26}
            y={1.3}
            textAnchor="end"
            dominantBaseline="central"
            fill="#1B3B1A"
            fontSize="0.33"
            fontWeight="700"
          >
            Kitchen
          </text>
        </g>

        {/* Hand Wash Entrance near D */}
        <g>
          <line x1={-jambHalf} y1={5.25} x2={jambHalf} y2={5.25} stroke="#1B3B1A" strokeWidth="0.06" />
          <line x1={-jambHalf} y1={6.45} x2={jambHalf} y2={6.45} stroke="#1B3B1A" strokeWidth="0.06" />
          <line
            x1={0}
            y1={5.25}
            x2={0}
            y2={6.45}
            stroke="#2563EB"
            strokeWidth="0.06"
            strokeDasharray="0.14 0.1"
          />
          <text
            x={-0.26}
            y={5.85}
            textAnchor="end"
            dominantBaseline="central"
            fill="#1E3A8A"
            fontSize="0.33"
            fontWeight="700"
          >
            Hand Wash
          </text>
        </g>

        {/* Restaurant Entrance (3m wide at middle of D-C) */}
        <g>
          <line
            x1={entE1.x + cdInNx * jambHalf}
            y1={entE1.y + cdInNy * jambHalf}
            x2={entE1.x + cdOutNx * jambHalf}
            y2={entE1.y + cdOutNy * jambHalf}
            stroke="#1B3B1A"
            strokeWidth="0.06"
          />
          <line
            x1={entE2.x + cdInNx * jambHalf}
            y1={entE2.y + cdInNy * jambHalf}
            x2={entE2.x + cdOutNx * jambHalf}
            y2={entE2.y + cdOutNy * jambHalf}
            stroke="#1B3B1A"
            strokeWidth="0.06"
          />
          <line
            x1={entE1.x}
            y1={entE1.y}
            x2={entE2.x}
            y2={entE2.y}
            stroke="#5B8F43"
            strokeWidth="0.07"
            strokeDasharray="0.18 0.14"
          />
          <text
            x={entLabelPos.x}
            y={entLabelPos.y}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#1B3B1A"
            fontSize="0.34"
            fontWeight="700"
            transform={`rotate(${WALL_CD_ANGLE_DEG} ${entLabelPos.x} ${entLabelPos.y})`}
          >
            Entrance
          </text>
        </g>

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
                    stroke="#1B3B1A"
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
                    stroke="#1B3B1A"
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
