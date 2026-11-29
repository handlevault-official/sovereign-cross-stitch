import React from 'react';
import { FileText, Printer } from 'lucide-react';
import { PatternData } from '../types';
import { getSheetTileDimensions } from '../utils/tiling';

interface PageOverviewMapProps {
  pattern: PatternData;
  onOpenPrintPreview?: (sheetNumber?: number) => void;
  language: 'en' | 'fil';
}

export const PageOverviewMap: React.FC<PageOverviewMapProps> = ({
  pattern,
  onOpenPrintPreview,
  language,
}) => {
  const { tileW, tileH } = getSheetTileDimensions(pattern.width, pattern.height);
  const tileCols = Math.ceil(pattern.width / tileW);
  const tileRows = Math.ceil(pattern.height / tileH);
  const totalBookletSheets = tileCols * tileRows;

  return (
    <div className="bg-white rounded-xl border border-[#E8E1D5] shadow-xs p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0ECE1] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-serif text-2xl font-bold text-[#2C2523]">
              {language === 'fil' ? 'Booklet Page Layout & Tiling Map' : 'Printable Booklet Sheet Tiling Matrix'}
            </h3>
            <span className="text-xs font-mono font-bold px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded-md text-emerald-800">
              Sheets 1–{totalBookletSheets} ({totalBookletSheets}/{totalBookletSheets}{' '}
              {language === 'fil' ? 'Handa sa Print' : 'Print-Ready'})
            </span>
          </div>
          <p className="text-xs text-[#7A6E65] mt-1">
            {language === 'fil'
              ? `Hinahati sa Sheets 1–${totalBookletSheets} (${tileW}×${tileH} sts bawat sheet). I-click ang anumang sheet upang tingnan sa Print Preview.`
              : `Segmented into Sheets 1–${totalBookletSheets} (${tileW}×${tileH} sts/sheet). Click any sheet to inspect in Print Preview.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenPrintPreview && (
            <button
              type="button"
              onClick={() => onOpenPrintPreview()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#2C2523] bg-[#FAF7F2] hover:bg-[#EFE9DF] border border-[#D7CBB9] rounded-lg transition-colors cursor-pointer shadow-2xs whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#B88E3C]" />
              <span>Print Preview</span>
            </button>
          )}
        </div>
      </div>

      {/* Tiling Matrix Visualization */}
      <div className="space-y-3">
        <div
          className="grid gap-2.5 max-w-xl mx-auto p-4 bg-[#FAF7F2] rounded-xl border border-[#E8E1D5]"
          style={{
            gridTemplateColumns: `repeat(${tileCols}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: tileRows }).map((_, r) =>
            Array.from({ length: tileCols }).map((_, c) => {
              const sheetNum = r * tileCols + c + 1;
              const startX = c * tileW + 1;
              const endX = Math.min(pattern.width, (c + 1) * tileW);
              const startY = r * tileH + 1;
              const endY = Math.min(pattern.height, (r + 1) * tileH);

              return (
                <div
                  key={`${r}-${c}`}
                  onClick={() => onOpenPrintPreview?.(sheetNum)}
                  className="relative rounded-lg border border-emerald-300 bg-white shadow-2xs p-2 flex flex-col justify-between transition-all cursor-pointer hover:border-[#B88E3C] hover:shadow-xs min-h-[126px]"
                  title={
                    language === 'fil'
                      ? `Pindutin para makita sa Print Preview (Sheet ${sheetNum})`
                      : `Click to inspect Sheet ${sheetNum} in Print Preview`
                  }
                >
                  <div className="flex items-center justify-between">
                    <span className="font-serif font-bold text-xs text-[#2C2523]">
                      Sheet {sheetNum}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[10px] font-bold">
                      ✓
                    </span>
                  </div>

                  <div className="text-center py-1.5">
                    <FileText className="w-5 h-5 mx-auto text-[#B88E3C]" />
                    <div className="text-[10px] font-mono text-[#7A6E65] mt-1">
                      X: {startX}–{endX}
                    </div>
                    <div className="text-[10px] font-mono text-[#7A6E65]">
                      Y: {startY}–{endY}
                    </div>
                  </div>

                  <div className="text-[9px] text-center font-medium border-t border-[#F0ECE1] pt-1">
                    <span className="text-emerald-700 font-semibold">Print-Ready</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-5 text-[11px] text-[#7A6E65] pt-2">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-xs bg-white border border-emerald-400" />
            <span>{language === 'fil' ? 'Lahat ng Sheets 1–9 Handa at Walang Watermark' : 'Watermark-Free Print-Ready'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5 text-[#B88E3C]" />
            <span>A4 & US Letter Ready (Sheets 1–{totalBookletSheets})</span>
          </div>
        </div>
      </div>
    </div>
  );
};
