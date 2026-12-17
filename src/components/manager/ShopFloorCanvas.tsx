import { useRef, useState } from 'react';
import type { FloorTable, Order, TableSession, WallId } from '../../types';
import {
  alignTableToWall,
  clampTableToShop,
  findNearestWall,
  getSeatPositions,
  SHOP_AREA_SQM,
  SHOP_CORNERS,
  SHOP_WALLS,
  snapCoord,
  WALL_CD_ANGLE_DEG,
  WALL_CD_LENGTH,
} from '../../utils/floorGeometry';

interface ShopFloorCanvasProps {
  tables: FloorTable[];
  sessions: TableSession[];
  orders: Order[];
  selectedTableNo: string | null;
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

  const activeTableForHud = dragPreviewTable;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#DFD2BE] bg-[#F7F1E5] shadow-inner select-none">
      {/* Top-Left Floor Badge */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5">
        <span className="rounded-lg border border-[#E4D8C5] bg-white/90 px-2.5 py-1 text-[10px] font-bold text-[#241914] shadow-xs backdrop-blur-xs">
          Shop Plan A–B–C–D · {SHOP_AREA_SQM} m²
        </span>
        {editMode && (
          <span className="rounded-lg bg-[#7A1F18] px-2.5 py-1 text-[10px] font-bold text-white shadow-xs">
            Drag tables to move · Drop near wall to align
          </span>
        )}
      </div>

      {/* Live Drag Coordinate HUD */}
      {drag?.moved && activeTableForHud && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-xl bg-[#241914]/90 px-3 py-1.5 text-[11px] font-semibold text-white shadow-md">
          {activeTableForHud.label} · X: {activeTableForHud.x.toFixed(2)}m · Y:{' '}
          {activeTableForHud.y.toFixed(2)}m · {activeTableForHud.rotation.toFixed(1)}°
          {drag.activeWall ? ` · Aligned ${drag.activeWall}` : ''}
        </div>
      )}

      <svg
        ref={svgRef}
        viewBox="-1.6 -1.45 19.2 13.05"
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
            <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#E8DEC9" strokeWidth="0.03" />
          </pattern>
          <pattern id="grid-half-m" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
            <path d="M 0.5 0 L 0 0 0 0.5" fill="none" stroke="#EFE6D6" strokeWidth="0.018" />
          </pattern>
          <filter id="table-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="0.06" stdDeviation="0.06" floodColor="#241914" floodOpacity="0.14" />
          </filter>
        </defs>

        {/* Shop Floor Polygon & Grid */}
        <g clipPath="url(#shop-floor-clip)">
          <polygon points="0,0 16,0 16,10 0,7" fill="#FCF9F3" />
          {editMode && <rect x="0" y="0" width="16" height="10" fill="url(#grid-half-m)" />}
          <rect x="0" y="0" width="16" height="10" fill="url(#grid-1m)" />

          {/* Subtle Architectural Watermark */}
          <text
            x="8"
            y="5.1"
            textAnchor="middle"
            fill="#E9DFCE"
            fontSize="0.65"
            fontWeight="700"
            letterSpacing="0.08"
          >
            iD VADAPALANI · {SHOP_AREA_SQM} m²
          </text>
        </g>

        {/* Right-Angle Architectural Markers at Corner A (90°) and Corner B (90°) */}
        <polyline
          points="0.45,0 0.45,0.45 0,0.45"
          fill="none"
          stroke="#9D8C7B"
          strokeWidth="0.04"
        />
        <polyline
          points="15.55,0 15.55,0.45 16,0.45"
          fill="none"
          stroke="#9D8C7B"
          strokeWidth="0.04"
        />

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
              stroke={isSnapping ? '#D97706' : '#241914'}
              strokeWidth={isSnapping ? '0.24' : '0.16'}
              strokeLinecap="round"
            />
          );
        })}

        {/* Outer Dimension Lines */}
        {/* Top A-B: 16m */}
        <g fill="#5C4E44" stroke="#B7A694" strokeWidth="0.03">
          <line x1="0" y1="-0.55" x2="16" y2="-0.55" />
          <line x1="0" y1="-0.72" x2="0" y2="-0.38" />
          <line x1="16" y1="-0.72" x2="16" y2="-0.38" />
          <text
            x="8"
            y="-0.72"
            textAnchor="middle"
            stroke="none"
            fontSize="0.42"
            fontWeight="700"
          >
            A–B · 16.0 m
          </text>
        </g>

        {/* Left A-D: 7m */}
        <g fill="#5C4E44" stroke="#B7A694" strokeWidth="0.03">
          <line x1="-0.65" y1="0" x2="-0.65" y2="7" />
          <line x1="-0.82" y1="0" x2="-0.48" y2="0" />
          <line x1="-0.82" y1="7" x2="-0.48" y2="7" />
          <text
            x="-0.88"
            y="3.5"
            textAnchor="middle"
            stroke="none"
            fontSize="0.42"
            fontWeight="700"
            transform="rotate(-90 -0.88 3.5)"
          >
            A–D · 7.0 m
          </text>
        </g>

        {/* Right B-C: 10m */}
        <g fill="#5C4E44" stroke="#B7A694" strokeWidth="0.03">
          <line x1="16.65" y1="0" x2="16.65" y2="10" />
          <line x1="16.48" y1="0" x2="16.82" y2="0" />
          <line x1="16.48" y1="10" x2="16.82" y2="10" />
          <text
            x="16.92"
            y="5"
            textAnchor="middle"
            stroke="none"
            fontSize="0.42"
            fontWeight="700"
            transform="rotate(90 16.92 5)"
          >
            B–C · 10.0 m
          </text>
        </g>

        {/* Bottom Angled C-D: ~16.28m */}
        <g fill="#5C4E44" stroke="#B7A694" strokeWidth="0.03">
          <line x1="-0.11" y1="7.58" x2="15.89" y2="10.58" />
          <text
            x="7.8"
            y="9.6"
            textAnchor="middle"
            stroke="none"
            fontSize="0.42"
            fontWeight="700"
            transform={`rotate(${WALL_CD_ANGLE_DEG} 7.8 9.6)`}
          >
            C–D · {WALL_CD_LENGTH.toFixed(2)} m ({WALL_CD_ANGLE_DEG}°)
          </text>
        </g>

        {/* Corner Badges A, B, C, D */}
        {(
          [
            { key: 'A', ...SHOP_CORNERS.A, dx: -0.25, dy: -0.25 },
            { key: 'B', ...SHOP_CORNERS.B, dx: 0.25, dy: -0.25 },
            { key: 'C', ...SHOP_CORNERS.C, dx: 0.28, dy: 0.28 },
            { key: 'D', ...SHOP_CORNERS.D, dx: -0.28, dy: 0.28 },
          ] as const
        ).map((c) => (
          <g key={c.key} transform={`translate(${c.x + c.dx}, ${c.y + c.dy})`}>
            <circle r="0.32" fill="#241914" />
            <text
              y="0.11"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="0.32"
              fontWeight="800"
            >
              {c.key}
            </text>
          </g>
        ))}

        {/* Tables Layer */}
        {tables.map((table) => {
          const activeSession = sessions.find(
            (s) => s.tableNumber === table.number && s.status === 'in'
          );
          const tableOrders = orders.filter((o) =>
            activeSession
              ? o.sessionId === activeSession.id
              : o.tableNumber === table.number && o.status !== 'delivered'
          );
          const hasKitchenPending = tableOrders.some((o) => o.status !== 'delivered');
          const runningBill = tableOrders.reduce((s, o) => s + o.totalAmount, 0);
          const isOccupied = Boolean(activeSession || tableOrders.length > 0);
          const isSelected = selectedTableNo === table.number;
          const isDraggingThis = drag?.tableNumber === table.number;
          const seatPositions = getSeatPositions(table);

          const fillColor = isOccupied ? '#ECF7EF' : '#FFFFFF';
          const strokeColor = isSelected
            ? '#7A1F18'
            : isOccupied
            ? '#1E5631'
            : '#8C7B6E';

          return (
            <g
              key={table.number}
              transform={`translate(${table.x}, ${table.y}) rotate(${table.rotation})`}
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
              {/* Selection Halo */}
              {isSelected &&
                (table.shape === 'round' ? (
                  <ellipse
                    rx={table.width / 2 + 0.16}
                    ry={table.depth / 2 + 0.16}
                    fill="none"
                    stroke="#7A1F18"
                    strokeWidth="0.06"
                    strokeDasharray="0.18 0.12"
                  />
                ) : (
                  <rect
                    x={-table.width / 2 - 0.14}
                    y={-table.depth / 2 - 0.14}
                    width={table.width + 0.28}
                    height={table.depth + 0.28}
                    rx="0.22"
                    fill="none"
                    stroke="#7A1F18"
                    strokeWidth="0.06"
                    strokeDasharray="0.18 0.12"
                  />
                ))}

              {/* Chairs / Seats */}
              {seatPositions.map((seat, idx) => (
                <rect
                  key={idx}
                  x={seat.rx - 0.14}
                  y={seat.ry - 0.08}
                  width="0.28"
                  height="0.16"
                  rx="0.06"
                  transform={`rotate(${seat.angleDeg} ${seat.rx} ${seat.ry})`}
                  fill={isOccupied ? '#1E5631' : '#C9B8A3'}
                  opacity={isOccupied ? 0.85 : 0.75}
                />
              ))}

              {/* Booth Backrests */}
              {table.shape === 'booth' && (
                <>
                  <rect
                    x={-table.width / 2}
                    y={-table.depth / 2 - 0.11}
                    width={table.width}
                    height="0.09"
                    rx="0.04"
                    fill="#6B1D1D"
                    opacity="0.78"
                  />
                  <rect
                    x={-table.width / 2}
                    y={table.depth / 2 + 0.02}
                    width={table.width}
                    height="0.09"
                    rx="0.04"
                    fill="#6B1D1D"
                    opacity="0.78"
                  />
                </>
              )}

              {/* Table Top */}
              <g filter="url(#table-shadow)">
                {table.shape === 'round' ? (
                  <ellipse
                    rx={table.width / 2}
                    ry={table.depth / 2}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? '0.09' : '0.06'}
                  />
                ) : (
                  <rect
                    x={-table.width / 2}
                    y={-table.depth / 2}
                    width={table.width}
                    height={table.depth}
                    rx={table.shape === 'booth' ? '0.18' : '0.12'}
                    fill={fillColor}
                    stroke={strokeColor}
                    strokeWidth={isSelected ? '0.09' : '0.06'}
                  />
                )}
              </g>

              {/* Upright Readable Table Label (Counter-rotated) */}
              <g transform={`rotate(${-table.rotation})`}>
                <text
                  y={isOccupied ? '-0.06' : '0.04'}
                  textAnchor="middle"
                  fill={isOccupied ? '#1E5631' : '#241914'}
                  fontSize="0.33"
                  fontWeight="800"
                >
                  T{table.number}
                </text>
                <text
                  y={isOccupied ? '0.26' : '0.32'}
                  textAnchor="middle"
                  fill={isOccupied ? '#1E5631' : '#7A6857'}
                  fontSize="0.21"
                  fontWeight="700"
                >
                  {isOccupied
                    ? runningBill > 0
                      ? `₹${runningBill}`
                      : `${activeSession?.guestCount ?? 2}G`
                    : `${table.seats}S`}
                </text>
              </g>

              {/* Status Indicators */}
              {hasKitchenPending && (
                <circle
                  cx={table.width / 2 - 0.08}
                  cy={-table.depth / 2 + 0.08}
                  r="0.12"
                  fill="#D97706"
                  stroke="#FFFFFF"
                  strokeWidth="0.04"
                />
              )}
              {editMode && table.isLocked && (
                <circle
                  cx={-table.width / 2 + 0.08}
                  cy={-table.depth / 2 + 0.08}
                  r="0.12"
                  fill="#241914"
                  stroke="#FFFFFF"
                  strokeWidth="0.04"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
