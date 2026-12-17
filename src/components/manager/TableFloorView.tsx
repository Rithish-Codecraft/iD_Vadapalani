import { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Copy,
  Grid3X3,
  Lock,
  LogOut,
  Magnet,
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
  SHOP_WALLS,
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
  const [statusFilter, setStatusFilter] = useState<TableSurfaceStatus | 'all'>('all');
  const [selectedTableNo, setSelectedTableNo] = useState<string | null>(
    tables[0]?.number ?? null
  );

  const [draftTables, setDraftTables] = useState<FloorTable[]>(tables);
  const [historyPast, setHistoryPast] = useState<FloorTable[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<FloorTable[][]>([]);

  const [snapToGrid, setSnapToGrid] = useState(true);
  const [magneticWallSnap, setMagneticWallSnap] = useState(true);

  const [guestCount, setGuestCount] = useState(2);
  const [guestName, setGuestName] = useState('');
  const [busyTable, setBusyTable] = useState<string | null>(null);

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

  const commitTables = async (nextTables: FloorTable[], pushHistory = true) => {
    if (pushHistory) {
      setHistoryPast((prev) => [...prev.slice(-19), draftTables]);
      setHistoryFuture([]);
    }
    setDraftTables(nextTables);
    await onSaveTables(nextTables);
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
    if (!window.confirm('Reset layout to the default 12 tables?')) return;
    setHistoryPast((prev) => [...prev.slice(-19), draftTables]);
    setHistoryFuture([]);
    await onResetTables();
  };

  const handleConfirmCheckIn = async (tableNo: string) => {
    setBusyTable(tableNo);
    await onCheckIn(tableNo, guestCount, guestName || undefined);
    setBusyTable(null);
    setGuestName('');
  };

  const handleVacate = async (tableNo: string) => {
    setBusyTable(tableNo);
    await onCheckOut(tableNo);
    setBusyTable(null);
  };

  const selectedOccupancy = selectedTable ? occupancyByTable.get(selectedTable.number) : undefined;

  return (
    <div className="space-y-3">
      {/* Single Clean Minimalist Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7E2D8] bg-white px-4 py-2.5 shadow-xs">
        {!editMode ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#18181B] text-white'
                  : 'text-[#57534E] hover:bg-[#F5F5F4]'
              }`}
            >
              All ({draftTables.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter((s) => (s === 'free' ? 'all' : 'free'))}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === 'free'
                  ? 'bg-[#10B981] text-white'
                  : 'bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  statusFilter === 'free' ? 'bg-white' : 'bg-[#10B981]'
                }`}
              />
              Free ({statusCounts.free})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter((s) => (s === 'order' ? 'all' : 'order'))}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === 'order'
                  ? 'bg-[#F97316] text-white'
                  : 'bg-[#FFF7ED] text-[#9A3412] hover:bg-[#FFEDD5]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  statusFilter === 'order' ? 'bg-white' : 'bg-[#F97316]'
                }`}
              />
              Order ({statusCounts.order})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter((s) => (s === 'delivered' ? 'all' : 'delivered'))}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                statusFilter === 'delivered'
                  ? 'bg-[#3B82F6] text-white'
                  : 'bg-[#EFF6FF] text-[#1E3A8A] hover:bg-[#DBEAFE]'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  statusFilter === 'delivered' ? 'bg-white' : 'bg-[#3B82F6]'
                }`}
              />
              Delivered ({statusCounts.delivered})
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { preset: '2-round', label: '+ 2', title: 'Add 2-Seat Round Table' },
                { preset: '4-rect', label: '+ 4', title: 'Add 4-Seat Rect Table' },
                { preset: '6-booth', label: '+ 6', title: 'Add 6-Seat Booth' },
                { preset: '8-family', label: '+ 8', title: 'Add 8-Seat Family Booth' },
              ] as const
            ).map((item) => (
              <button
                key={item.preset}
                type="button"
                title={item.title}
                onClick={() => handleAddTable(item.preset)}
                className="inline-flex items-center gap-0.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#1C1917] hover:border-[#1C1917] transition cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                {item.label.replace('+ ', '')}S
              </button>
            ))}

            <div className="mx-1 h-4 w-px bg-[#E7E2D8]" />

            <button
              type="button"
              title="Snap to 0.25m Grid"
              onClick={() => setSnapToGrid((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                snapToGrid ? 'bg-[#18181B] text-white' : 'text-[#78716C] hover:bg-[#F5F5F4]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" />
              Grid
            </button>

            <button
              type="button"
              title="Magnetic Wall Snap"
              onClick={() => setMagneticWallSnap((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                magneticWallSnap ? 'bg-[#18181B] text-white' : 'text-[#78716C] hover:bg-[#F5F5F4]'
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
              className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#F5F5F4] disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={historyFuture.length === 0}
              onClick={handleRedo}
              title="Redo"
              className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#F5F5F4] disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleResetDefault}
              title="Reset Default Layout"
              className="rounded-lg p-1.5 text-[#78716C] hover:bg-red-50 hover:text-red-600 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Right: Clean Live | Edit Layout Switch */}
        <div className="flex items-center rounded-xl bg-[#F5F5F4] p-1">
          <button
            type="button"
            onClick={() => setEditMode(false)}
            className={`rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
              !editMode ? 'bg-white text-[#18181B] shadow-xs' : 'text-[#78716C] hover:text-[#18181B]'
            }`}
          >
            Live
          </button>
          <button
            type="button"
            onClick={() => setEditMode(true)}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold transition cursor-pointer ${
              editMode ? 'bg-white text-[#18181B] shadow-xs' : 'text-[#78716C] hover:text-[#18181B]'
            }`}
          >
            <PencilRuler className="h-3 w-3" />
            Edit Layout
          </button>
        </div>
      </div>

      {/* Main 2-Column Workspace: 2D Floor Map + Minimalist Inspector */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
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

        {/* Right Inspector */}
        <aside className="h-fit rounded-2xl border border-[#E7E2D8] bg-white p-4 shadow-xs">
          {!selectedTable ? (
            <div className="space-y-4 py-4 text-center">
              <p className="text-xs font-medium text-[#78716C]">Select a table on the map</p>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[#ECFDF5] py-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[#047857]">Free</span>
                  <p className="text-base font-bold text-[#065F46]">{statusCounts.free}</p>
                </div>
                <div className="rounded-xl bg-[#FFF7ED] py-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[#C2410C]">Order</span>
                  <p className="text-base font-bold text-[#9A3412]">{statusCounts.order}</p>
                </div>
                <div className="rounded-xl bg-[#EFF6FF] py-2.5">
                  <span className="text-[10px] font-semibold uppercase text-[#1D4ED8]">
                    Delivered
                  </span>
                  <p className="text-base font-bold text-[#1E3A8A]">{statusCounts.delivered}</p>
                </div>
              </div>
            </div>
          ) : editMode ? (
            /* === MINIMALIST EDIT INSPECTOR === */
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#F5F5F4] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#18181B]">{selectedTable.label}</h3>
                  <p className="text-[11px] text-[#78716C]">
                    {selectedTable.rotation.toFixed(1)}°
                    {selectedTable.alignedWall ? ` · Wall ${selectedTable.alignedWall}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => updateSelectedTable((t) => ({ ...t, isLocked: !t.isLocked }))}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                    selectedTable.isLocked
                      ? 'bg-[#18181B] text-white'
                      : 'bg-[#F5F5F4] text-[#57534E]'
                  }`}
                >
                  {selectedTable.isLocked ? (
                    <>
                      <Lock className="h-3 w-3" /> Locked
                    </>
                  ) : (
                    <>
                      <Unlock className="h-3 w-3" /> Lock
                    </>
                  )}
                </button>
              </div>

              {/* Name & Seats */}
              <div className="grid grid-cols-[1fr_110px] gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                    Name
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
                    className="mt-1 w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#18181B] focus:border-[#18181B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                    Seats
                  </label>
                  <div className="mt-1 flex items-center rounded-lg border border-[#E7E2D8] bg-[#FAF8F5]">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedTable((t) => ({ ...t, seats: Math.max(1, t.seats - 1) }))
                      }
                      className="px-2.5 py-1.5 text-xs font-bold text-[#18181B] cursor-pointer"
                    >
                      −
                    </button>
                    <span className="flex-1 text-center text-xs font-bold text-[#18181B]">
                      {selectedTable.seats}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedTable((t) => ({ ...t, seats: Math.min(12, t.seats + 1) }))
                      }
                      className="px-2.5 py-1.5 text-xs font-bold text-[#18181B] cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Shape */}
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                  Shape
                </label>
                <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-[#F5F5F4] p-1">
                  {(['rect', 'round', 'booth'] as TableShape[]).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => updateSelectedTable((t) => ({ ...t, shape: sh }))}
                      className={`rounded-md py-1 text-xs font-semibold capitalize cursor-pointer ${
                        selectedTable.shape === sh
                          ? 'bg-white text-[#18181B] shadow-xs'
                          : 'text-[#78716C]'
                      }`}
                    >
                      {sh}
                    </button>
                  ))}
                </div>
              </div>

              {/* Align with Wall */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                    Align Wall
                  </label>
                  <button
                    type="button"
                    disabled={selectedTable.isLocked}
                    onClick={handleSnapNearestWall}
                    className="text-[11px] font-semibold text-[#7A1F18] hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    Snap Nearest
                  </button>
                </div>
                <div className="mt-1 grid grid-cols-4 gap-1">
                  {SHOP_WALLS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      disabled={selectedTable.isLocked}
                      onClick={() => handleAlignWall(w.id)}
                      className={`rounded-lg border py-1.5 text-[11px] font-semibold transition disabled:opacity-40 cursor-pointer ${
                        selectedTable.alignedWall === w.id
                          ? 'border-[#18181B] bg-[#18181B] text-white'
                          : 'border-[#E7E2D8] bg-[#FAF8F5] text-[#18181B] hover:border-[#18181B]'
                      }`}
                    >
                      {w.id.replace('AB', 'A–B').replace('BC', 'B–C').replace('CD', 'C–D').replace('AD', 'A–D')}
                    </button>
                  ))}
                </div>
              </div>

              {/* Rotate */}
              <div>
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                  <span>Rotate ({selectedTable.rotation.toFixed(1)}°)</span>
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
                      className="rounded border border-[#E7E2D8] p-1 text-[#18181B] disabled:opacity-40 cursor-pointer"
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
                      className="rounded border border-[#E7E2D8] p-1 text-[#18181B] disabled:opacity-40 cursor-pointer"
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
                  className="mt-1.5 w-full accent-[#18181B] cursor-pointer"
                />
                <div className="mt-1 grid grid-cols-3 gap-1">
                  {[
                    { label: '0°', deg: 0 },
                    { label: `${WALL_CD_ANGLE_DEG}°`, deg: WALL_CD_ANGLE_DEG },
                    { label: '90°', deg: 90 },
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
                      className="rounded-md border border-[#E7E2D8] bg-[#FAF8F5] py-1 text-[11px] font-semibold text-[#57534E] hover:border-[#18181B] disabled:opacity-40 cursor-pointer"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Size */}
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'width', label: 'Width (m)', min: 0.8, max: 4.0 },
                    { key: 'depth', label: 'Depth (m)', min: 0.8, max: 3.0 },
                  ] as const
                ).map((field) => (
                  <div key={field.key}>
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      step={0.1}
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
                        }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-semibold text-[#18181B] disabled:opacity-50"
                    />
                  </div>
                ))}
              </div>

              {/* Duplicate & Remove */}
              <div className="flex gap-2 border-t border-[#F5F5F4] pt-3">
                <button
                  type="button"
                  onClick={handleDuplicateSelected}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] py-2 text-xs font-semibold text-[#18181B] hover:bg-[#F5F5F4] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </button>
                <button
                  type="button"
                  disabled={Boolean(selectedOccupancy?.isOccupied) || draftTables.length <= 1}
                  onClick={handleRemoveSelected}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-35 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
            </div>
          ) : (
            /* === MINIMALIST LIVE BOOKING INSPECTOR === */
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#F5F5F4] pb-3">
                <div>
                  <h3 className="text-sm font-bold text-[#18181B]">{selectedTable.label}</h3>
                  <p className="text-[11px] text-[#78716C]">{selectedTable.seats} seats</p>
                </div>

                {selectedOccupancy?.status === 'order' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF7ED] px-2.5 py-1 text-[11px] font-semibold text-[#9A3412]">
                    <span className="h-2 w-2 rounded-full bg-[#F97316]" />
                    Order
                  </span>
                ) : selectedOccupancy?.status === 'delivered' ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-semibold text-[#1E3A8A]">
                    <span className="h-2 w-2 rounded-full bg-[#3B82F6]" />
                    Delivered
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-semibold text-[#065F46]">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                    Free
                  </span>
                )}
              </div>

              {selectedOccupancy?.isOccupied ? (
                <>
                  {selectedOccupancy.activeSession && (
                    <div className="flex items-center justify-between rounded-xl bg-[#FAF8F5] px-3 py-2 text-xs text-[#18181B]">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Users className="h-3.5 w-3.5 text-[#78716C]" />
                        {selectedOccupancy.activeSession.customerName || 'Walk-in Guest'} ·{' '}
                        {selectedOccupancy.activeSession.guestCount}G
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#78716C]">
                        <Clock className="h-3 w-3" />
                        {formatDuration(selectedOccupancy.activeSession.checkInAt)}
                      </span>
                    </div>
                  )}

                  {selectedOccupancy.tableOrders.length > 0 ? (
                    <div className="space-y-2">
                      {selectedOccupancy.tableOrders
                        .slice()
                        .sort((a, b) => a.tableOrderNumber - b.tableOrderNumber)
                        .map((o) => (
                          <div
                            key={o.id}
                            className="space-y-1.5 rounded-xl border border-[#E7E2D8] bg-[#FAF8F5] p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#18181B]">
                                #{String(o.tableOrderNumber).padStart(2, '0')} ·{' '}
                                {o.items.reduce((s, i) => s + i.quantity, 0)} items
                              </span>
                              <span className="tabular-nums font-bold text-[#18181B]">
                                ₹{o.totalAmount}
                              </span>
                            </div>

                            {onAdvanceOrder && o.status !== 'delivered' ? (
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-medium text-[#C2410C]">
                                  {o.status === 'received' ? 'Received' : 'In Kitchen'}
                                </span>
                                {o.status === 'received' ? (
                                  <button
                                    type="button"
                                    onClick={() => onAdvanceOrder(o.id, 'kitchen')}
                                    className="rounded-lg bg-[#F97316] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#EA580C] cursor-pointer"
                                  >
                                    To Kitchen
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onAdvanceOrder(o.id, 'delivered')}
                                    className="rounded-lg bg-[#3B82F6] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2563EB] cursor-pointer"
                                  >
                                    Delivered ✓
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="block text-[11px] font-medium text-[#1D4ED8]">
                                Delivered
                              </span>
                            )}
                          </div>
                        ))}
                    </div>
                  ) : (
                    <p className="py-2 text-center text-xs text-[#78716C]">
                      Seated · awaiting order
                    </p>
                  )}

                  <div className="flex items-center justify-between border-t border-[#F5F5F4] pt-3">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-[#78716C]">
                        Total
                      </span>
                      <p className="tabular-nums text-base font-bold text-[#18181B]">
                        ₹{selectedOccupancy.runningBill}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyTable === selectedTable.number}
                      onClick={() => handleVacate(selectedTable.number)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#18181B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#27272A] disabled:opacity-50 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Vacate Table
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                      Party Size
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setGuestCount(n)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                            guestCount === n
                              ? 'bg-[#18181B] text-white'
                              : 'bg-[#F5F5F4] text-[#18181B] hover:bg-[#E7E5E4]'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-[#78716C]">
                      Guest Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Walk-in Guest"
                      className="mt-1 w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-xs text-[#18181B] focus:border-[#18181B] focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={busyTable === selectedTable.number}
                    onClick={() => handleConfirmCheckIn(selectedTable.number)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#10B981] py-2.5 text-xs font-semibold text-white hover:bg-[#059669] disabled:opacity-50 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Seat Table
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
