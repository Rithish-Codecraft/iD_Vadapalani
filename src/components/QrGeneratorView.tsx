import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ExternalLink, Printer, QrCode } from 'lucide-react';
import { TABLES } from '../data/tablesData';

interface QrGeneratorViewProps {
  onOpenTable: (tableNumber: string) => void;
}

export function QrGeneratorView({ onOpenTable }: QrGeneratorViewProps) {
  const [baseUrl, setBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'
  );

  const normalizedBase = baseUrl.replace(/\/+$/, '');

  return (
    <div className="mx-auto max-w-6xl px-4 py-5">
      {/* Control Banner */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[#E8DFD1] bg-white p-5 shadow-sm">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#8B261D]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#8B261D]">
            <QrCode className="h-3.5 w-3.5" />
            Table QR Tent Cards
          </div>
          <h1 className="font-display mt-1.5 text-2xl font-bold text-[#231915]">
            Table-Specific QR Code Registry
          </h1>
          <p className="text-xs text-[#6E5F53]">
            Each QR opens the live iD Vadapalani &amp; Chaat menu pre-bound to that table number.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[#78685C]">
              Base URL (Use your LAN IP for phone scans)
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 w-64 rounded-xl border border-[#E0D5C5] bg-[#FAF6F0] px-3 py-2 text-xs font-medium text-[#231915] focus:border-[#8B261D] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#8B261D] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#741F17] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print QR Tent Cards
          </button>
        </div>
      </div>

      {/* Printable Grid */}
      <div className="print-grid grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {TABLES.map((t) => {
          const tableUrl = `${normalizedBase}/?table=${t.number}`;
          return (
            <div
              key={t.number}
              className="print-card flex flex-col items-center rounded-3xl border border-[#E8DFD1] bg-white p-5 text-center shadow-sm"
            >
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#8B261D]">
                iD Vadapalani · Everyday Soulfull
              </span>
              <h2 className="font-display mt-1 text-xl font-bold text-[#231915]">{t.label}</h2>
              <p className="text-[11px] font-medium text-[#78685C]">{t.zone}</p>

              <div className="my-4 rounded-2xl border border-[#EDE5D8] bg-[#FAF6F0] p-3">
                <QRCodeSVG
                  value={tableUrl}
                  size={156}
                  bgColor="#FAF6F0"
                  fgColor="#231915"
                  level="M"
                />
              </div>

              <p className="text-xs font-semibold text-[#231915]">Scan to Order at Your Table</p>
              <p className="mt-1 max-w-full truncate text-[10px] text-[#8C7B6E]">{tableUrl}</p>

              <button
                type="button"
                onClick={() => onOpenTable(t.number)}
                className="no-print mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[#8B261D]/25 bg-[#8B261D]/5 px-3 py-1.5 text-xs font-bold text-[#8B261D] hover:bg-[#8B261D] hover:text-white transition cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open Table {t.number} Menu
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
