import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, QrCode } from 'lucide-react';
import { TABLES } from '../../data/tablesData';
import type { TableInfo } from '../../types';

interface ManagerQrSheetProps {
  tables?: TableInfo[];
}

export function ManagerQrSheet({ tables = TABLES }: ManagerQrSheetProps) {
  const [baseUrl, setBaseUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : 'https://id-vadapalani.vercel.app'
  );

  const normalizedBase = baseUrl.replace(/\/+$/, '');

  return (
    <div>
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#CFE5D5] bg-white p-4 shadow-sm">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
            <QrCode className="h-3.5 w-3.5" />
            Table QR Tent Cards
          </div>
          <p className="mt-1 text-xs text-[#3F5E4A]">
            Print and place each unique QR on its dining table ({tables.length} tables configured).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wide text-[#3F5E4A]">
              Customer Menu Base URL
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 w-64 rounded-xl border border-[#B7D9C1] bg-[#E6F3EA] px-3 py-2 text-xs font-medium text-[#0F2918] focus:border-[#15803D] focus:bg-white focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#14532D] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print QR Cards
          </button>
        </div>
      </div>

      <div className="print-grid grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {tables.map((t) => {
          const tableUrl = `${normalizedBase}/?table=${t.number}`;
          return (
            <div
              key={t.number}
              className="print-card flex flex-col items-center rounded-3xl border border-[#CFE5D5] bg-white p-5 text-center shadow-sm"
            >
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#15803D]">
                iD Vadapalani · Everyday Soulfull
              </span>
              <h2 className="font-display mt-1 text-xl font-bold text-[#0F2918]">{t.label}</h2>
              <p className="text-[11px] font-medium text-[#3F5E4A]">
                {t.zone} · {t.seats} Seats
              </p>

              <div className="my-4 rounded-2xl border border-[#CFE5D5] bg-[#FFFFFF] p-3">
                <QRCodeSVG
                  value={tableUrl}
                  size={148}
                  bgColor="#FFFFFF"
                  fgColor="#0F2918"
                  level="M"
                />
              </div>

              <p className="text-xs font-bold text-[#0F2918]">Scan to Browse &amp; Order</p>
              <p className="mt-1 max-w-full truncate text-[10px] text-[#688773]">{tableUrl}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
