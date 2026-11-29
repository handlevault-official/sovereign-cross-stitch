import React from 'react';
import { FileText, Lock, Printer, Unlock } from 'lucide-react';
import { PatternData } from '../types';
import {
  BUNDLE_PRICE_USD,
  PER_SHEET_PRICE_USD,
  formatUsd,
} from '../utils/pricing';

interface PageOverviewMapProps {
  pattern: PatternData;
  isPro: boolean;
  unlockedSheets?: number[];
  onOpenCheckout: () => void;
  onUnlockSheet?: (sheetNumber: number) => void;
  onOpenPrintPreview?: (sheetNumber?: number) => void;
  language: 'en' | 'fil';
}

export const PageOverviewMap: React.FC<PageOverviewMapProps> = ({
  pattern,
  isPro,
  unlockedSheets = [],
  onOpenCheckout,
  onUnlockSheet,
  onOpenPrintPreview,
  language,
}) => {
  const tileW = 50;
  const tileH = 70;
  const tileCols = Math.ceil(pattern.width / tileW);
  const tileRows = Math.ceil(pattern.height / tileH);
  const totalBookletSheets = tileCols * tileRows;

  const unlockedSet = new Set<number>(unlockedSheets);
  const unlockedCount = isPro
    ? totalBookletSheets
    : Array.from({ length: totalBookletSheets }, (_, i) => i + 1).filter((n) =>
        unlockedSet.has(n)
      ).length;

  return (
    <div className="bg-white rounded-xl border border-[#E8E1D5] shadow-xs p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F0ECE1] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-serif text-2xl font-bold text-[#2C2523]">
              {language === 'fil' ? 'Booklet Page Layout & Tiling Map' : 'Printable Booklet Sheet Tiling Matrix'}
            </h3>
            <span className="text-xs font-mono font-bold px-2 py-0.5 bg-[#FAF7F2] border border-[#E8E1D5] rounded-md text-[#5F554F]">
              Sheets 1–{totalBookletSheets} ({unlockedCount}/{totalBookletSheets}{' '}
              {language === 'fil' ? 'Unlocked' : 'Unlocked'})
            </span>
          </div>
          <p className="text-xs text-[#7A6E65] mt-1">
            {language === 'fil'
              ? `Hinahati sa Sheets 1–${totalBookletSheets} (50×70 sts bawat sheet). Maaaring i-unlock per sheet (${formatUsd(PER_SHEET_PRICE_USD, true)} USD) o minsanan (${formatUsd(BUNDLE_PRICE_USD)} USD) sa Ko-fi.`
              : `Segmented into Sheets 1–${totalBookletSheets} (50×70 sts/sheet). Unlock per sheet (${formatUsd(PER_SHEET_PRICE_USD, true)} USD) or all sheets (${formatUsd(BUNDLE_PRICE_USD)} USD) via Ko-fi.`}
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

          {!isPro && (
            <button
              type="button"
              onClick={onOpenCheckout}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-amber-700" />
              <span>
                {language === 'fil'
                  ? `I-unlock Lahat (${formatUsd(BUNDLE_PRICE_USD)} USD)`
                  : `Unlock All (${formatUsd(BUNDLE_PRICE_USD)} USD)`}
              </span>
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
              const isPurchased = isPro || unlockedSet.has(sheetNum);
              const isFreeSample = !isPurchased && sheetNum === 1;
              const isAvailable = isPurchased || isFreeSample;

              const startX = c * tileW + 1;
              const endX = Math.min(pattern.width, (c + 1) * tileW);
              const startY = r * tileH + 1;
              const endY = Math.min(pattern.height, (r + 1) * tileH);

              return (
                <div
                  key={`${r}-${c}`}
                  onClick={() => onOpenPrintPreview?.(sheetNum)}
                  className={`relative rounded-lg border p-2 flex flex-col justify-between transition-all cursor-pointer hover:border-[#B88E3C] hover:shadow-xs min-h-[126px] ${
                    isPurchased
                      ? 'bg-white border-emerald-300 shadow-2xs'
                      : isFreeSample
                      ? 'bg-white border-[#D7CBB9] shadow-2xs'
                      : 'bg-[#F2ECE3] border-dashed border-[#D2C5B5] opacity-90'
                  }`}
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
                    {isPurchased ? (
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-[10px] font-bold">
                        ✓
                      </span>
                    ) : isFreeSample ? (
                      <span className="text-[9px] font-mono font-bold px-1 py-0.2 rounded bg-amber-100 text-amber-800">
                        FREE
                      </span>
                    ) : (
                      <Lock className="w-3 h-3 text-[#A89C92]" />
                    )}
                  </div>

                  <div className="text-center py-1.5">
                    <FileText
                      className={`w-5 h-5 mx-auto ${
                        isAvailable ? 'text-[#B88E3C]' : 'text-[#A89C92]'
                      }`}
                    />
                    <div className="text-[10px] font-mono text-[#7A6E65] mt-1">
                      X: {startX}–{endX}
                    </div>
                    <div className="text-[10px] font-mono text-[#7A6E65]">
                      Y: {startY}–{endY}
                    </div>
                  </div>

                  <div className="text-[9px] text-center font-medium border-t border-[#F0ECE1] pt-1">
                    {isPurchased ? (
                      <span className="text-emerald-700 font-semibold">Print-Ready</span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onUnlockSheet) {
                            onUnlockSheet(sheetNum);
                          } else {
                            onOpenCheckout();
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 text-[#8C6B1B] hover:text-[#2C2523] font-semibold cursor-pointer"
                      >
                        <Unlock className="w-2.5 h-2.5" />
                        <span>
                          {sheetNum === 1
                            ? `Sample · ${formatUsd(PER_SHEET_PRICE_USD, true)}`
                            : `Unlock ${formatUsd(PER_SHEET_PRICE_USD, true)}`}
                        </span>
                      </button>
                    )}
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
            <span>{language === 'fil' ? 'Unlocked / Watermark-Free' : 'Unlocked / Watermark-Free'}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-xs bg-[#F2ECE3] border border-dashed border-[#D2C5B5]" />
            <span>
              {language === 'fil'
                ? `Ko-fi Per-Sheet (${formatUsd(PER_SHEET_PRICE_USD, true)}) o Bundle (${formatUsd(BUNDLE_PRICE_USD)})`
                : `Ko-fi Per-Sheet (${formatUsd(PER_SHEET_PRICE_USD, true)}) or Bundle (${formatUsd(BUNDLE_PRICE_USD)})`}
            </span>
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
