import { useState } from 'react';
import { CheckCircle2, Clock, LogOut, UserPlus, Users } from 'lucide-react';
import { TABLES } from '../../data/tablesData';
import type { Order, TableSession } from '../../types';

interface TableFloorViewProps {
  sessions: TableSession[];
  orders: Order[];
  onCheckIn: (tableNumber: string, guestCount: number, customerName?: string) => Promise<void>;
  onCheckOut: (tableNumber: string) => Promise<void>;
}

function formatDuration(startIso: string): string {
  const mins = Math.max(1, Math.floor((Date.now() - new Date(startIso).getTime()) / 60000));
  return `${mins}m`;
}

export function TableFloorView({
  sessions,
  orders,
  onCheckIn,
  onCheckOut,
}: TableFloorViewProps) {
  const [seatingTable, setSeatingTable] = useState<string | null>(null);
  const [guestCount, setGuestCount] = useState(2);
  const [guestName, setGuestName] = useState('');
  const [busyTable, setBusyTable] = useState<string | null>(null);

  const zones = ['Main Dining', 'Family Booth', 'Mall Atrium'];

  const handleConfirmCheckIn = async () => {
    if (!seatingTable) return;
    setBusyTable(seatingTable);
    await onCheckIn(seatingTable, guestCount, guestName || undefined);
    setBusyTable(null);
    setSeatingTable(null);
    setGuestName('');
    setGuestCount(2);
  };

  const handleVacate = async (tableNo: string) => {
    setBusyTable(tableNo);
    await onCheckOut(tableNo);
    setBusyTable(null);
  };

  return (
    <div className="space-y-6">
      {zones.map((zone) => {
        const zoneTables = TABLES.filter((t) => t.zone === zone);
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
                const activeSession = sessions.find(
                  (s) => s.tableNumber === table.number && s.status === 'in'
                );
                const tableOrders = orders.filter((o) =>
                  activeSession
                    ? o.sessionId === activeSession.id
                    : o.tableNumber === table.number && o.status !== 'delivered'
                );
                const runningBill = tableOrders.reduce((s, o) => s + o.totalAmount, 0);
                const isOccupied = Boolean(activeSession || tableOrders.length > 0);

                return (
                  <div
                    key={table.number}
                    className={`flex flex-col justify-between rounded-2xl border p-4 transition ${
                      isOccupied
                        ? 'border-[#1E5631]/40 bg-white shadow-sm'
                        : 'border-[#E4D8C5] bg-[#FFFDF9]'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                                isOccupied
                                  ? 'bg-[#7A1F18] text-white'
                                  : 'bg-[#EFE7D8] text-[#241914]'
                              }`}
                            >
                              {table.label}
                            </span>
                            <span className="text-[11px] font-medium text-[#6B5B4E]">
                              {table.seats} Seats
                            </span>
                          </div>
                        </div>

                        {isOccupied ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#1E5631]/10 px-2.5 py-1 text-[11px] font-bold text-[#1E5631]">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-[#1E5631]" />
                            Seated · {activeSession?.guestCount ?? 2} Guests
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#F8F3EA] px-2.5 py-1 text-[11px] font-semibold text-[#8C7B6E]">
                            Vacant
                          </span>
                        )}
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

                      {/* Orders organized by Table Order No. */}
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
                            setSeatingTable(table.number);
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

      {/* Seat Guests Modal */}
      {seatingTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#241914]">
              Check-In · Table {seatingTable}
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
                onClick={() => setSeatingTable(null)}
                className="flex-1 rounded-xl border border-[#E4D8C5] py-2.5 text-xs font-bold text-[#5C4E44] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCheckIn}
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
