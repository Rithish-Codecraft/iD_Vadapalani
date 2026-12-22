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
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E7DFD1] bg-white p-5 shadow-[0_2px_10px_rgba(18,38,26,0.03)]">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E7D4AD] bg-[#F9F2E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#8B6422]">
            <QrCode className="h-3.5 w-3.5 text-[#B5883B]" />
            Table QR Tent Cards
          </div>
          <p className="mt-1.5 text-xs text-[#635E55]">
            Prints 1 individual QR card per page (A6 card size · {tables.length} tables configured).
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#635E55]">
              Customer Menu Base URL
            </label>
            <input
              type="text"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 w-64 rounded-xl border border-[#E2D8C8] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#1A1A18] focus:border-[#B5883B]/60 focus:bg-white focus:outline-none transition"
            />
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#12261A] px-4 py-2 text-xs font-semibold text-[#FAF7F2] shadow-sm ring-1 ring-[#B5883B]/35 transition hover:bg-[#1E4428] cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#E5C57B]" />
            Print QR Cards
          </button>
        </div>
      </div>

      <div className="print-grid grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {tables.map((t) => {
          const tableUrl = `${normalizedBase}/?table=${t.number}`;
          return (
            <div key={t.number} className="print-page">
              <div className="print-card flex h-full w-full flex-col items-center justify-center rounded-3xl border border-[#E7DFD1] bg-white p-5 text-center shadow-[0_3px_14px_rgba(18,38,26,0.04)] transition hover:border-[#D7C4A1] hover:shadow-[0_12px_28px_rgba(18,38,26,0.08)]">
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#9A712B] print:text-[11px]">
                  iD Vadapalani · Everyday Soulfull
                </span>
                <h2 className="font-display mt-1 text-2xl font-bold text-[#1A1A18] print:mt-1.5 print:text-3xl">
                  {t.label}
                </h2>
                <p className="text-[11px] font-medium text-[#635E55] print:text-xs">
                  {t.zone} · {t.seats} Seats
                </p>

                <div className="relative my-4 inline-flex items-center justify-center rounded-2xl border border-[#E7DFD1] bg-[#FFFDF9] p-3.5 print:my-6 print:p-4">
                  <QRCodeSVG
                    value={tableUrl}
                    size={172}
                    bgColor="#FFFFFF"
                    fgColor="#12261A"
                    level="H"
                    className="h-[172px] w-[172px] print:h-[212px] print:w-[212px]"
                  />
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="flex h-8 w-11 items-center justify-center rounded-lg border-[3px] border-white bg-[#12261A] px-1.5 py-1 shadow-xs print:h-10 print:w-14 print:rounded-xl print:border-4">
                      <img
                        src="/images/id-logo-white.png?v=2"
                        alt="iD"
                        className="h-full w-auto object-contain"
                      />
                    </span>
                  </div>
                </div>

                <p className="text-xs font-bold text-[#12261A] print:text-sm">
                  Scan to Browse &amp; Order
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
