import { useEffect, useMemo, useState } from 'react';
import {
  AlignCenter,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Grid3X3,
  LayoutGrid,
  Lock,
  LogOut,
  Magnet,
  Map as MapIcon,
  PencilRuler,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { createNewFloorTable, type TablePreset } from '../../services/layoutService';
import type {
  FloorTable,
  Order,
  OrderStatus,
  TableSession,
  TableShape,
  WallId,
} from '../../types';
import {
  alignTableToWall,
  clampTableToShop,
  findNearestWall,
  getTableSurfaceInfo,
  SHOP_AREA_SQM,
  SHOP_WALLS,
  SURFACE_STATUS_COLORS,
  type TableSurfaceInfo,
  type TableSurfaceStatus,
  WALL_CD_ANGLE_DEG,
} from '../../utils/floorGeometry';
import { ShopFloorCanvas } from './ShopFloorCanvas';

interface TableFloorViewProps {
  tables: FloorTable[];
  sessions: TableSession[];
  orders: Order[];
  onSaveTables: (next: FloorTable[]) => Promise<void>;
  onResetTables: () => Promise<void>;
  onCheckIn: (tableNumber: string, guestCount: number, customerName?: string) => Promise<void>;
  onCheckOut: (tableNumber: string) => Promise<void>;
  onAdvanceOrder?: (orderId: string, nextStatus: OrderStatus) => Promise<void>;
}

function formatDuration(startIso: string): string {
  const mins = Math.max(1, Math.floor((Date.now() - new Date(startIso).getTime()) / 60000));
  return `${mins}m`;
}

const ZONE_OPTIONS = ['Main Dining', 'Family Booth', 'Mall Atrium'];

export function TableFloorView({
  tables,
  sessions,
  orders,
  onSaveTables,
  onResetTables,
  onCheckIn,
  onCheckOut,
  onAdvanceOrder,
}: TableFloorViewProps) {
  const [editMode, setEditMode] = useState(false);
  const [bookingView, setBookingView] = useState<'map' | 'cards'>('map');
  const [statusFilter, setStatusFilter] = useState<TableSurfaceStatus | 'all'>('all');
  const [selectedTableNo, setSelectedTableNo] = useState<string | null>(
    tables[0]?.number ?? null
  );

  // Live working copy during smooth dragging before commit
  const [draftTables, setDraftTables] = useState<FloorTable[]>(tables);
  const [historyPast, setHistoryPast] = useState<FloorTable[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<FloorTable[][]>([]);

  const [snapToGrid, setSnapToGrid] = useState(true);
  const [magneticWallSnap, setMagneticWallSnap] = useState(true);
  const [savingLayout, setSavingLayout] = useState(false);

  // Booking form state
  const [guestCount, setGuestCount] = useState(2);
  const [guestName, setGuestName] = useState('');
  const [busyTable, setBusyTable] = useState<string | null>(null);
  const [seatingModalTable, setSeatingModalTable] = useState<string | null>(null);

  useEffect(() => {
    setDraftTables(tables);
  }, [tables]);

  const selectedTable = useMemo(
    () => draftTables.find((t) => t.number === selectedTableNo) ?? null,
    [draftTables, selectedTableNo]
  );

  useEffect(() => {
    if (selectedTable) {
      setGuestCount(Math.min(4, Math.max(1, selectedTable.seats)));
      setGuestName('');
    }
  }, [selectedTableNo, selectedTable?.seats]);

  const totalSeats = useMemo(
    () => draftTables.reduce((sum, t) => sum + t.seats, 0),
    [draftTables]
  );

  const occupancyByTable = useMemo(() => {
    const map = new Map<string, TableSurfaceInfo & { isOccupied: boolean }>();
    for (const table of draftTables) {
      const info = getTableSurfaceInfo(table.number, sessions, orders);
      map.set(table.number, {
        ...info,
        isOccupied: info.status !== 'free',
      });
    }
    return map;
  }, [draftTables, sessions, orders]);

  const statusCounts = useMemo(() => {
    let free = 0;
    let order = 0;
    let delivered = 0;
    for (const info of occupancyByTable.values()) {
      if (info.status === 'free') free += 1;
      else if (info.status === 'order') order += 1;
      else delivered += 1;
    }
    return { free, order, delivered };
  }, [occupancyByTable]);

  const occupiedCount = statusCounts.order + statusCounts.delivered;

  const commitTables = async (nextTables: FloorTable[], pushHistory = true) => {
    if (pushHistory) {
      setHistoryPast((prev) => [...prev.slice(-19), draftTables]);
      setHistoryFuture([]);
    }
    setDraftTables(nextTables);
    setSavingLayout(true);
    await onSaveTables(nextTables);
    setSavingLayout(false);
  };

  const handleUndo = async () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [draftTables, ...prev.slice(0, 19)]);
    setDraftTables(previous);
    await onSaveTables(previous);
  };

  const handleRedo = async () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [...prev.slice(-19), draftTables]);
    setDraftTables(next);
    await onSaveTables(next);
  };

  const handleAddTable = async (preset: TablePreset) => {
    const created = createNewFloorTable(draftTables, preset);
    const next = [...draftTables, created];
    setSelectedTableNo(created.number);
    await commitTables(next);
  };

  const handleDuplicateSelected = async () => {
    if (!selectedTable) return;
    const usedNumbers = new Set(draftTables.map((t) => Number.parseInt(t.number, 10)));
    let nextNum = 1;
    while (usedNumbers.has(nextNum) && nextNum < 99) {
      nextNum += 1;
    }
    const numStr = String(nextNum).padStart(2, '0');
    const cloned = clampTableToShop({
      ...selectedTable,
      number: numStr,
      label: `Table ${numStr}`,
      token: `tbl_vdp_${numStr}`,
      x: selectedTable.x + 1.2,
      y: selectedTable.y + 0.8,
      alignedWall: null,
      isLocked: false,
    });
    setSelectedTableNo(cloned.number);
    await commitTables([...draftTables, cloned]);
  };

  const handleRemoveSelected = async () => {
    if (!selectedTable) return;
    const occ = occupancyByTable.get(selectedTable.number);
    if (occ?.isOccupied) return;
    const next = draftTables.filter((t) => t.number !== selectedTable.number);
    setSelectedTableNo(next[0]?.number ?? null);
    await commitTables(next);
  };

  const updateSelectedTable = async (updater: (t: FloorTable) => FloorTable) => {
    if (!selectedTable) return;
    const updated = clampTableToShop(updater(selectedTable));
    const next = draftTables.map((t) => (t.number === selectedTable.number ? updated : t));
    await commitTables(next);
  };

  const handleAlignWall = async (wallId: WallId) => {
    if (!selectedTable || selectedTable.isLocked) return;
    const aligned = alignTableToWall(selectedTable, wallId);
    const next = draftTables.map((t) => (t.number === selectedTable.number ? aligned : t));
    await commitTables(next);
  };

  const handleSnapNearestWall = async () => {
    if (!selectedTable || selectedTable.isLocked) return;
    const nearest = findNearestWall(selectedTable, 3.0) ?? 'AB';
    await handleAlignWall(nearest);
  };

  const handleResetDefault = async () => {
    if (!window.confirm('Reset the shop floor layout to the default 12-table arrangement?')) return;
    setHistoryPast((prev) => [...prev.slice(-19), draftTables]);
    setHistoryFuture([]);
    await onResetTables();
  };

  const handleConfirmCheckIn = async (tableNo: string) => {
    setBusyTable(tableNo);
    await onCheckIn(tableNo, guestCount, guestName || undefined);
    setBusyTable(null);
    setSeatingModalTable(null);
    setGuestName('');
  };

  const handleVacate = async (tableNo: string) => {
    setBusyTable(tableNo);
    await onCheckOut(tableNo);
    setBusyTable(null);
  };

  const zones = useMemo(() => {
    const unique = Array.from(new Set([...ZONE_OPTIONS, ...draftTables.map((t) => t.zone)]));
    return unique.filter((z) => draftTables.some((t) => t.zone === z));
  }, [draftTables]);

  const selectedOccupancy = selectedTable ? occupancyByTable.get(selectedTable.number) : undefined;

  return (
    <div className="space-y-4">
      {/* Top Floor Studio Controls */}
      <div className="rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#7A1F18]/10 px-2.5 py-1 text-[11px] font-bold text-[#7A1F18]">
                <Compass className="h-3.5 w-3.5" />
                A–B 16m · B–C 10m · A–D 7m · ∠A &amp; ∠B 90° ({SHOP_AREA_SQM} m²)
              </span>
              <span className="rounded-full bg-[#F8F3EA] px-2.5 py-1 text-[11px] font-bold text-[#241914]">
                {occupiedCount}/{draftTables.length} Occupied · {totalSeats} Seats
              </span>
              {savingLayout && (
                <span className="text-[11px] font-semibold text-[#1E5631]">Saving layout…</span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#6B5B4E]">
              {editMode
                ? 'Drag tables freely across the floor, add or remove tables, and align flush to any wall.'
                : 'Click any table on the floorplan to seat guests, view active orders, or check out.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switch: Booking vs Edit Layout */}
            <div className="flex items-center gap-1 rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] p-1">
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  !editMode
                    ? 'bg-[#1E5631] text-white shadow-xs'
                    : 'text-[#5C4E44] hover:text-[#241914]'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                Booking Mode
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditMode(true);
                  setBookingView('map');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  editMode
                    ? 'bg-[#7A1F18] text-white shadow-xs'
                    : 'text-[#5C4E44] hover:text-[#241914]'
                }`}
              >
                <PencilRuler className="h-3.5 w-3.5" />
                Edit Layout
              </button>
            </div>

            {!editMode && (
              <div className="flex items-center gap-1 rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] p-1">
                <button
                  type="button"
                  onClick={() => setBookingView('map')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    bookingView === 'map'
                      ? 'bg-white text-[#241914] shadow-xs'
                      : 'text-[#6B5B4E] hover:text-[#241914]'
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  Floor Map
                </button>
                <button
                  type="button"
                  onClick={() => setBookingView('cards')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    bookingView === 'cards'
                      ? 'bg-white text-[#241914] shadow-xs'
                      : 'text-[#6B5B4E] hover:text-[#241914]'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  Zone Cards
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Edit Layout Action Toolbar */}
        {editMode ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1E9DD] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-wide text-[#6B5B4E]">
                Add Table:
              </span>
              {(
                [
                  { preset: '2-round', label: '+ 2-Seat Round' },
                  { preset: '4-rect', label: '+ 4-Seat Rect' },
                  { preset: '6-booth', label: '+ 6-Seat Booth' },
                  { preset: '8-family', label: '+ 8-Seat Family' },
                ] as const
              ).map((item) => (
                <button
                  key={item.preset}
                  type="button"
                  onClick={() => handleAddTable(item.preset)}
                  className="inline-flex items-center gap-1 rounded-xl border border-[#7A1F18]/25 bg-[#7A1F18]/5 px-2.5 py-1.5 text-xs font-bold text-[#7A1F18] hover:bg-[#7A1F18] hover:text-white transition cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  {item.label.replace('+ ', '')}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSnapToGrid((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  snapToGrid
                    ? 'border-[#1E5631]/30 bg-[#1E5631]/10 text-[#1E5631]'
                    : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#6B5B4E]'
                }`}
              >
                <Grid3X3 className="h-3.5 w-3.5" />
                Grid 0.25m
              </button>

              <button
                type="button"
                onClick={() => setMagneticWallSnap((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  magneticWallSnap
                    ? 'border-amber-600/30 bg-amber-50 text-amber-800'
                    : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#6B5B4E]'
                }`}
              >
                <Magnet className="h-3.5 w-3.5" />
                Wall Snap
              </button>

              <button
                type="button"
                disabled={historyPast.length === 0}
                onClick={handleUndo}
                title="Undo"
                className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8C5] bg-white px-2.5 py-1.5 text-xs font-bold text-[#241914] hover:bg-[#F8F3EA] disabled:opacity-40 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={historyFuture.length === 0}
                onClick={handleRedo}
                title="Redo"
                className="inline-flex items-center gap-1 rounded-xl border border-[#E4D8C5] bg-white px-2.5 py-1.5 text-xs font-bold text-[#241914] hover:bg-[#F8F3EA] disabled:opacity-40 cursor-pointer"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleResetDefault}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DFD2BE] bg-white px-2.5 py-1.5 text-xs font-bold text-[#6B5B4E] hover:border-red-300 hover:text-red-700 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Default
              </button>
            </div>
          </div>
        ) : (
          /* 3-Color Live Status Filter Bar (Free / Order / Delivered) */
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1E9DD] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'all'
                    ? 'border-[#241914] bg-[#241914] text-white'
                    : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#5C4E44] hover:border-[#241914]'
                }`}
              >
                All Tables ({draftTables.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter((s) => (s === 'free' ? 'all' : 'free'))}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'free'
                    ? 'border-[#15803D] bg-[#16A34A] text-white shadow-xs'
                    : 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D] hover:border-[#15803D]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    statusFilter === 'free' ? 'bg-white' : 'bg-[#16A34A]'
                  }`}
                />
                Free ({statusCounts.free})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter((s) => (s === 'order' ? 'all' : 'order'))}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'order'
                    ? 'border-[#EA580C] bg-[#EA580C] text-white shadow-xs'
                    : 'border-[#FDBA74] bg-[#FFEDD5] text-[#9A3412] hover:border-[#EA580C]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    statusFilter === 'order' ? 'bg-white' : 'bg-[#EA580C]'
                  }`}
                />
                Order ({statusCounts.order})
              </button>
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((s) => (s === 'delivered' ? 'all' : 'delivered'))
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'delivered'
                    ? 'border-[#1D4ED8] bg-[#2563EB] text-white shadow-xs'
                    : 'border-[#93C5FD] bg-[#DBEAFE] text-[#1E3A8A] hover:border-[#1D4ED8]'
                }`}
              >
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    statusFilter === 'delivered' ? 'bg-white' : 'bg-[#2563EB]'
                  }`}
                />
                Delivered ({statusCounts.delivered})
              </button>
            </div>
            <span className="text-[11px] font-medium text-[#6B5B4E]">
              Click a status pill to highlight tables on the 2D Surface Map
            </span>
          </div>
        )}
      </div>

      {/* Main Workspace: Interactive Floor Map + Inspector OR Classic Zone Cards */}
      {editMode || bookingView === 'map' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_350px]">
          {/* Left: Interactive Shop Floor SVG */}
          <div className="space-y-2.5">
            <ShopFloorCanvas
              tables={draftTables}
              sessions={sessions}
              orders={orders}
              selectedTableNo={selectedTableNo}
              statusFilter={editMode ? 'all' : statusFilter}
              editMode={editMode}
              snapToGrid={snapToGrid}
              magneticWallSnap={magneticWallSnap}
              onSelectTable={setSelectedTableNo}
              onMoveTable={(updated) => {
                setDraftTables((prev) =>
                  prev.map((t) => (t.number === updated.number ? updated : t))
                );
              }}
              onCommitLayout={(next) => commitTables(next)}
            />

            {/* 3-Color Surface Map Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4D8C5] bg-white px-3.5 py-2 text-[11px] font-semibold text-[#5C4E44]">
              <div className="flex flex-wrap items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#14532D]">
                  <span className="h-3.5 w-3.5 rounded-sm border-2 border-[#15803D] bg-[#DCFCE7]" />
                  Free (Available)
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold text-[#9A3412]">
                  <span className="h-3.5 w-3.5 rounded-sm border-2 border-[#EA580C] bg-[#FFEDD5]" />
                  Order (Received / Kitchen)
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold text-[#1E3A8A]">
                  <span className="h-3.5 w-3.5 rounded-sm border-2 border-[#1D4ED8] bg-[#DBEAFE]" />
                  Delivered (Served)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-sm border-2 border-dashed border-[#7A1F18]" />
                  Selected
                </span>
              </div>
              <span className="text-[#8C7B6E]">Scale: 1 grid cell = 1.0 m × 1.0 m</span>
            </div>
          </div>

          {/* Right: Contextual Booking / Layout Inspector */}
          <aside className="rounded-2xl border border-[#E4D8C5] bg-white p-4 shadow-sm h-fit">
            {!selectedTable ? (
              <div className="py-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8F3EA] text-[#7A1F18]">
                  {editMode ? (
                    <PencilRuler className="h-5 w-5" />
                  ) : (
                    <MapIcon className="h-5 w-5" />
                  )}
                </div>
                <h3 className="font-display mt-3 text-base font-bold text-[#241914]">
                  {editMode ? 'Select a Table to Edit' : 'Select a Table to Book'}
                </h3>
                <p className="mt-1 text-xs text-[#6B5B4E]">
                  {editMode
                    ? 'Click any table on the A–B–C–D floorplan to move, resize, rotate, remove, or align it flush with a wall.'
                    : 'Tap any table on the floorplan to seat walk-in guests, inspect live orders, or vacate the table.'}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2 text-left">
                  <div className="rounded-xl bg-[#F8F3EA] p-3">
                    <span className="text-[10px] font-bold uppercase text-[#6B5B4E]">Occupied</span>
                    <p className="text-lg font-extrabold text-[#1E5631]">{occupiedCount}</p>
                  </div>
                  <div className="rounded-xl bg-[#F8F3EA] p-3">
                    <span className="text-[10px] font-bold uppercase text-[#6B5B4E]">Vacant</span>
                    <p className="text-lg font-extrabold text-[#241914]">
                      {draftTables.length - occupiedCount}
                    </p>
                  </div>
                </div>
              </div>
            ) : editMode ? (
              /* === EDIT LAYOUT INSPECTOR === */
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-[#F1E9DD] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#7A1F18] px-2 py-0.5 text-xs font-extrabold text-white">
                        T{selectedTable.number}
                      </span>
                      <h3 className="font-display text-base font-bold text-[#241914]">
                        {selectedTable.label}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-[#6B5B4E]">
                      {selectedTable.x.toFixed(2)}m, {selectedTable.y.toFixed(2)}m ·{' '}
                      {selectedTable.rotation.toFixed(1)}°
                      {selectedTable.alignedWall
                        ? ` · Wall ${selectedTable.alignedWall}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedTable((t) => ({ ...t, isLocked: !t.isLocked }))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer ${
                      selectedTable.isLocked
                        ? 'border-[#241914] bg-[#241914] text-white'
                        : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#5C4E44]'
                    }`}
                  >
                    {selectedTable.isLocked ? (
                      <>
                        <Lock className="h-3 w-3" /> Locked
                      </>
                    ) : (
                      <>
                        <Unlock className="h-3 w-3" /> Unlocked
                      </>
                    )}
                  </button>
                </div>

                {/* Identity, Zone, Seats & Shape */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B5B4E]">
                      Table Label
                    </label>
                    <input
                      type="text"
                      value={selectedTable.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftTables((prev) =>
                          prev.map((t) =>
                            t.number === selectedTable.number ? { ...t, label: val } : t
                          )
                        );
                      }}
                      onBlur={() => commitTables(draftTables, false)}
                      className="mt-1 w-full rounded-xl border border-[#DFD2BE] bg-[#F8F3EA] px-2.5 py-1.5 text-xs font-semibold text-[#241914] focus:border-[#7A1F18] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B5B4E]">
                      Zone
                    </label>
                    <select
                      value={selectedTable.zone}
                      onChange={(e) =>
                        updateSelectedTable((t) => ({ ...t, zone: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-[#DFD2BE] bg-[#F8F3EA] px-2 py-1.5 text-xs font-semibold text-[#241914] focus:border-[#7A1F18] focus:outline-none cursor-pointer"
                    >
                      {ZONE_OPTIONS.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B5B4E]">
                      Seats ({selectedTable.seats})
                    </label>
                    <div className="mt-1 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedTable((t) => ({
                            ...t,
                            seats: Math.max(1, t.seats - 1),
                          }))
                        }
                        className="h-8 w-8 rounded-lg border border-[#E4D8C5] bg-[#F8F3EA] text-sm font-bold text-[#241914] cursor-pointer"
                      >
                        −
                      </button>
                      <span className="flex-1 text-center text-xs font-extrabold text-[#241914]">
                        {selectedTable.seats}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedTable((t) => ({
                            ...t,
                            seats: Math.min(12, t.seats + 1),
                          }))
                        }
                        className="h-8 w-8 rounded-lg border border-[#E4D8C5] bg-[#F8F3EA] text-sm font-bold text-[#241914] cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B5B4E]">
                      Shape
                    </label>
                    <div className="mt-1 grid grid-cols-3 gap-1">
                      {(['rect', 'round', 'booth'] as TableShape[]).map((sh) => (
                        <button
                          key={sh}
                          type="button"
                          onClick={() => updateSelectedTable((t) => ({ ...t, shape: sh }))}
                          className={`rounded-lg py-1.5 text-[11px] font-bold capitalize cursor-pointer ${
                            selectedTable.shape === sh
                              ? 'bg-[#7A1F18] text-white'
                              : 'border border-[#E4D8C5] bg-[#F8F3EA] text-[#5C4E44]'
                          }`}
                        >
                          {sh}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Align with Wall Section */}
                <div className="rounded-xl border border-[#EFE7D8] bg-[#FCF9F3] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#241914]">
                      Align with Wall
                    </span>
                    <button
                      type="button"
                      disabled={selectedTable.isLocked}
                      onClick={handleSnapNearestWall}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#7A1F18] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#611711] disabled:opacity-40 cursor-pointer"
                    >
                      <AlignCenter className="h-3 w-3" />
                      Snap Nearest
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SHOP_WALLS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        disabled={selectedTable.isLocked}
                        onClick={() => handleAlignWall(w.id)}
                        className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-bold transition disabled:opacity-40 cursor-pointer ${
                          selectedTable.alignedWall === w.id
                            ? 'border-[#7A1F18] bg-[#7A1F18]/10 text-[#7A1F18]'
                            : 'border-[#E4D8C5] bg-white text-[#241914] hover:border-[#7A1F18]/50'
                        }`}
                      >
                        {w.shortLabel}
                        <span className="block text-[10px] font-medium text-[#6B5B4E]">
                          {w.lengthM}m · {w.angleDeg}°
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Position, Size & Rotation */}
                <div className="space-y-2.5">
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { key: 'x', label: 'X (m)', step: 0.25, min: 0.4, max: 15.6 },
                        { key: 'y', label: 'Y (m)', step: 0.25, min: 0.4, max: 9.6 },
                        { key: 'width', label: 'W (m)', step: 0.1, min: 0.8, max: 4.0 },
                        { key: 'depth', label: 'D (m)', step: 0.1, min: 0.8, max: 3.0 },
                      ] as const
                    ).map((field) => (
                      <div key={field.key}>
                        <label className="block text-[10px] font-bold text-[#6B5B4E]">
                          {field.label}
                        </label>
                        <input
                          type="number"
                          step={field.step}
                          min={field.min}
                          max={field.max}
                          disabled={selectedTable.isLocked}
                          value={selectedTable[field.key]}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            if (!Number.isFinite(num)) return;
                            updateSelectedTable((t) => ({
                              ...t,
                              [field.key]: Math.max(field.min, Math.min(field.max, num)),
                              alignedWall:
                                field.key === 'x' || field.key === 'y' ? null : t.alignedWall,
                            }));
                          }}
                          className="mt-1 w-full rounded-lg border border-[#DFD2BE] bg-[#F8F3EA] px-2 py-1 text-xs font-bold text-[#241914] disabled:opacity-50"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#6B5B4E]">
                      <span>Rotation ({selectedTable.rotation.toFixed(1)}°)</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={selectedTable.isLocked}
                          onClick={() =>
                            updateSelectedTable((t) => ({
                              ...t,
                              rotation: (t.rotation - 15 + 360) % 180,
                              alignedWall: null,
                            }))
                          }
                          className="rounded border border-[#E4D8C5] bg-[#F8F3EA] p-1 text-[#241914] disabled:opacity-40 cursor-pointer"
                          title="Rotate -15°"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={selectedTable.isLocked}
                          onClick={() =>
                            updateSelectedTable((t) => ({
                              ...t,
                              rotation: (t.rotation + 15) % 180,
                              alignedWall: null,
                            }))
                          }
                          className="rounded border border-[#E4D8C5] bg-[#F8F3EA] p-1 text-[#241914] disabled:opacity-40 cursor-pointer"
                          title="Rotate +15°"
                        >
                          <RotateCw className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={180}
                      step={0.5}
                      disabled={selectedTable.isLocked}
                      value={selectedTable.rotation}
                      onChange={(e) =>
                        updateSelectedTable((t) => ({
                          ...t,
                          rotation: Number(e.target.value),
                          alignedWall: null,
                        }))
                      }
                      className="mt-1.5 w-full accent-[#7A1F18] cursor-pointer"
                    />
                    <div className="mt-1 flex gap-1">
                      {[
                        { label: '0° (A–B)', deg: 0 },
                        { label: `${WALL_CD_ANGLE_DEG}° (C–D)`, deg: WALL_CD_ANGLE_DEG },
                        { label: '90° (B–C)', deg: 90 },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          disabled={selectedTable.isLocked}
                          onClick={() =>
                            updateSelectedTable((t) => ({
                              ...t,
                              rotation: p.deg,
                              alignedWall: null,
                            }))
                          }
                          className="flex-1 rounded-lg border border-[#E4D8C5] bg-[#F8F3EA] py-1 text-[10px] font-bold text-[#5C4E44] hover:border-[#7A1F18] disabled:opacity-40 cursor-pointer"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Duplicate & Remove */}
                <div className="flex gap-2 border-t border-[#F1E9DD] pt-3">
                  <button
                    type="button"
                    onClick={handleDuplicateSelected}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] py-2 text-xs font-bold text-[#241914] hover:bg-[#EFE7D8] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Duplicate
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(selectedOccupancy?.isOccupied) || draftTables.length <= 1}
                    onClick={handleRemoveSelected}
                    title={
                      selectedOccupancy?.isOccupied
                        ? 'Vacate table before removing'
                        : 'Remove table from layout'
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
                {selectedOccupancy?.isOccupied && (
                  <p className="text-[11px] font-medium text-amber-800">
                    Vacate active guests before removing this table.
                  </p>
                )}
              </div>
            ) : (
              /* === BOOKING INSPECTOR === */
              <div className="space-y-4">
                <div className="flex items-start justify-between border-b border-[#F1E9DD] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                          selectedOccupancy?.isOccupied
                            ? 'bg-[#7A1F18] text-white'
                            : 'bg-[#EFE7D8] text-[#241914]'
                        }`}
                      >
                        {selectedTable.label}
                      </span>
                      <span className="text-xs font-semibold text-[#6B5B4E]">
                        {selectedTable.seats} Seats
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B5B4E]">
                      {selectedTable.zone}
                      {selectedTable.alignedWall
                        ? ` · Aligned ${selectedTable.alignedWall}`
                        : ''}
                    </p>
                  </div>
                  {selectedOccupancy?.status === 'order' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDBA74] bg-[#FFEDD5] px-2.5 py-1 text-[11px] font-bold text-[#9A3412]">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#EA580C]" />
                      Order Active
                    </span>
                  ) : selectedOccupancy?.status === 'delivered' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#93C5FD] bg-[#DBEAFE] px-2.5 py-1 text-[11px] font-bold text-[#1E3A8A]">
                      <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                      Delivered
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#14532D]">
                      <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                      Free
                    </span>
                  )}
                </div>

                {selectedOccupancy?.isOccupied ? (
                  <>
                    {selectedOccupancy.activeSession && (
                      <div className="flex items-center justify-between rounded-xl bg-[#F8F3EA] px-3 py-2 text-xs text-[#241914]">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <Users className="h-3.5 w-3.5 text-[#7A1F18]" />
                          {selectedOccupancy.activeSession.customerName || 'Walk-in Guest'} ·{' '}
                          {selectedOccupancy.activeSession.guestCount}G
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[#6B5B4E]">
                          <Clock className="h-3 w-3" />
                          {formatDuration(selectedOccupancy.activeSession.checkInAt)}
                        </span>
                      </div>
                    )}

                    {selectedOccupancy.tableOrders.length > 0 ? (
                      <div className="space-y-2 rounded-xl bg-[#F8F3EA] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B5B4E]">
                          Orders at Table {selectedTable.number}
                        </p>
                        {selectedOccupancy.tableOrders
                          .slice()
                          .sort((a, b) => a.tableOrderNumber - b.tableOrderNumber)
                          .map((o) => (
                            <div
                              key={o.id}
                              className="space-y-1.5 rounded-lg bg-white p-2 text-xs border border-[#E4D8C5]"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-bold text-[#241914]">
                                  Order #{String(o.tableOrderNumber).padStart(2, '0')}{' '}
                                  <span className="font-normal text-[#6B5B4E]">
                                    ({o.items.reduce((s, i) => s + i.quantity, 0)} items)
                                  </span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                      o.status === 'delivered'
                                        ? 'bg-[#DBEAFE] text-[#1E3A8A]'
                                        : 'bg-[#FFEDD5] text-[#9A3412]'
                                    }`}
                                  >
                                    {o.status === 'received'
                                      ? 'Order · Received'
                                      : o.status === 'kitchen'
                                      ? 'Order · Kitchen'
                                      : 'Delivered ✓'}
                                  </span>
                                  <span className="tabular-nums font-bold text-[#241914]">
                                    ₹{o.totalAmount}
                                  </span>
                                </div>
                              </div>

                              {onAdvanceOrder && o.status !== 'delivered' && (
                                <div className="flex justify-end">
                                  {o.status === 'received' ? (
                                    <button
                                      type="button"
                                      onClick={() => onAdvanceOrder(o.id, 'kitchen')}
                                      className="rounded-lg bg-[#EA580C] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#C2410C] cursor-pointer"
                                    >
                                      Send to Kitchen →
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onAdvanceOrder(o.id, 'delivered')}
                                      className="rounded-lg bg-[#2563EB] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#1D4ED8] cursor-pointer"
                                    >
                                      Mark Delivered ✓
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-[#E4D8C5] px-3 py-3 text-center text-xs text-[#8C7B6E]">
                        Seated — awaiting first QR order
                      </p>
                    )}

                    <div className="flex items-center justify-between border-t border-[#F1E9DD] pt-3">
                      <div>
                        <span className="text-[10px] font-semibold uppercase text-[#6B5B4E]">
                          Running Bill
                        </span>
                        <p className="tabular-nums text-base font-extrabold text-[#241914]">
                          ₹{selectedOccupancy.runningBill}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyTable === selectedTable.number}
                        onClick={() => handleVacate(selectedTable.number)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E5631] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#174326] disabled:opacity-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Check Out &amp; Vacate
                      </button>
                    </div>
                  </>
                ) : (
                  /* Inline Booking / Check-In Form */
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-[#5C4E44]">Party Size</label>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setGuestCount(n)}
                            className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                              guestCount === n
                                ? 'border-[#7A1F18] bg-[#7A1F18] text-white'
                                : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#241914]'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#5C4E44]">
                        Guest Name (Optional)
                      </label>
                      <input
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="e.g., Arjun"
                        className="mt-1 w-full rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] px-3 py-2 text-xs text-[#241914] focus:border-[#7A1F18] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={busyTable === selectedTable.number}
                      onClick={() => handleConfirmCheckIn(selectedTable.number)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#1E5631] py-2.5 text-xs font-bold text-white hover:bg-[#174326] disabled:opacity-50 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Book &amp; Seat Table {selectedTable.number}
                    </button>
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      ) : (
        /* Classic Zone Cards View */
        <div className="space-y-6">
          {zones.map((zone) => {
            const zoneTables = draftTables.filter((t) => {
              if (t.zone !== zone) return false;
              if (statusFilter === 'all') return true;
              return occupancyByTable.get(t.number)?.status === statusFilter;
            });
            if (zoneTables.length === 0) return null;
            return (
              <section key={zone}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-[#241914]">{zone}</h2>
                  <span className="text-xs font-semibold text-[#6B5B4E]">
                    {zoneTables.length} Tables
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {zoneTables.map((table) => {
                    const occ = occupancyByTable.get(table.number);
                    const status = occ?.status ?? 'free';
                    const theme = SURFACE_STATUS_COLORS[status];
                    const isOccupied = Boolean(occ?.isOccupied);
                    const activeSession = occ?.activeSession;
                    const tableOrders = occ?.tableOrders ?? [];
                    const runningBill = occ?.runningBill ?? 0;

                    return (
                      <div
                        key={table.number}
                        style={{
                          borderColor: theme.stroke,
                          backgroundColor: status === 'free' ? '#F7FEF9' : '#FFFFFF',
                        }}
                        className="flex flex-col justify-between rounded-2xl border-2 p-4 shadow-sm transition"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                style={{ backgroundColor: theme.badgeBg }}
                                className="rounded-xl px-2.5 py-1 text-xs font-extrabold text-white"
                              >
                                {table.label}
                              </span>
                              <span className="text-[11px] font-medium text-[#6B5B4E]">
                                {table.seats} Seats
                              </span>
                            </div>

                            <span
                              style={{ backgroundColor: theme.fill, color: theme.text }}
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold"
                            >
                              <span
                                style={{ backgroundColor: theme.badgeBg }}
                                className={`h-2 w-2 rounded-full ${
                                  status === 'order' ? 'animate-pulse' : ''
                                }`}
                              />
                              {status === 'order'
                                ? 'Order Active'
                                : status === 'delivered'
                                ? 'Delivered'
                                : 'Free'}
                            </span>
                          </div>

                          {activeSession && (
                            <div className="mt-2.5 flex items-center justify-between text-xs text-[#6B5B4E]">
                              <span className="inline-flex items-center gap-1">
                                <Users className="h-3.5 w-3.5 text-[#7A1F18]" />
                                {activeSession.customerName || 'Walk-in Guest'}
                              </span>
                              <span className="inline-flex items-center gap-1 font-semibold">
                                <Clock className="h-3 w-3" />
                                {formatDuration(activeSession.checkInAt)}
                              </span>
                            </div>
                          )}

                          {tableOrders.length > 0 ? (
                            <div className="mt-3 space-y-1.5 rounded-xl bg-[#F8F3EA] p-2.5">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6B5B4E]">
                                Orders at Table {table.number}
                              </p>
                              {tableOrders
                                .slice()
                                .sort((a, b) => a.tableOrderNumber - b.tableOrderNumber)
                                .map((o) => (
                                  <div
                                    key={o.id}
                                    className="flex items-center justify-between text-xs"
                                  >
                                    <span className="font-bold text-[#241914]">
                                      Order #{String(o.tableOrderNumber).padStart(2, '0')}{' '}
                                      <span className="font-normal text-[#6B5B4E]">
                                        ({o.items.reduce((s, i) => s + i.quantity, 0)} items)
                                      </span>
                                    </span>
                                    <div className="flex items-center gap-2">
                                      <span
                                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                          o.status === 'received'
                                            ? 'bg-[#7A1F18]/15 text-[#7A1F18]'
                                            : o.status === 'kitchen'
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-[#1E5631]/15 text-[#1E5631]'
                                        }`}
                                      >
                                        {o.status === 'received'
                                          ? 'Received'
                                          : o.status === 'kitchen'
                                          ? 'Kitchen'
                                          : 'Delivered'}
                                      </span>
                                      <span className="tabular-nums font-bold text-[#241914]">
                                        ₹{o.totalAmount}
                                      </span>
                                    </div>
                                  </div>
                                ))}
                            </div>
                          ) : (
                            <p className="mt-3 rounded-xl border border-dashed border-[#E4D8C5] px-3 py-2.5 text-center text-[11px] text-[#8C7B6E]">
                              {isOccupied ? 'Seated — awaiting first order' : 'Ready for next guests'}
                            </p>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-[#F1E9DD] pt-3">
                          {isOccupied ? (
                            <>
                              <div>
                                <span className="text-[10px] font-semibold uppercase text-[#6B5B4E]">
                                  Table Bill
                                </span>
                                <p className="tabular-nums text-sm font-extrabold text-[#241914]">
                                  ₹{runningBill}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={busyTable === table.number}
                                onClick={() => handleVacate(table.number)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E5631] px-3 py-2 text-xs font-bold text-white hover:bg-[#174326] disabled:opacity-50 cursor-pointer"
                              >
                                <LogOut className="h-3.5 w-3.5" />
                                Check Out &amp; Vacate
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSeatingModalTable(table.number);
                                setGuestCount(Math.min(4, table.seats));
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#7A1F18]/30 bg-[#7A1F18]/5 py-2 text-xs font-bold text-[#7A1F18] hover:bg-[#7A1F18] hover:text-white transition cursor-pointer"
                            >
                              <UserPlus className="h-3.5 w-3.5" />
                              Seat Guests (Check-In)
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modal for Zone Cards Mode */}
      {seatingModalTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#241914]">
              Check-In · Table {seatingModalTable}
            </h3>
            <p className="mt-0.5 text-xs text-[#6B5B4E]">
              Record guests seated for live occupancy &amp; owner footfall tracking.
            </p>

            <div className="mt-4">
              <label className="block text-xs font-bold text-[#5C4E44]">Party Size</label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGuestCount(n)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      guestCount === n
                        ? 'border-[#7A1F18] bg-[#7A1F18] text-white'
                        : 'border-[#E4D8C5] bg-[#F8F3EA] text-[#241914]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-bold text-[#5C4E44]">
                Guest Name (Optional)
              </label>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="e.g., Arjun"
                className="mt-1 w-full rounded-xl border border-[#E4D8C5] bg-[#F8F3EA] px-3 py-2 text-xs text-[#241914] focus:border-[#7A1F18] focus:outline-none"
              />
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setSeatingModalTable(null)}
                className="flex-1 rounded-xl border border-[#E4D8C5] py-2.5 text-xs font-bold text-[#5C4E44] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmCheckIn(seatingModalTable)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1E5631] py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Seat Table
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
