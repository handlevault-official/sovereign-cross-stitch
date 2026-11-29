export const KOFI_PROFILE_URL = 'https://ko-fi.com/handlevaultofficial';
export const KOFI_HANDLE = 'handlevaultofficial';

export const STANDARD_BOOKLET_SHEETS = 9;
// ₱1,299 PHP converted to USD (~₱58 / $1 USD) -> $22.41 USD total ($2.49/sheet × 9 sheets)
export const BUNDLE_PRICE_PHP_EQUIV = 1299;
export const PER_SHEET_PRICE_USD = 2.49;
export const BUNDLE_PRICE_USD = Number(
  (PER_SHEET_PRICE_USD * STANDARD_BOOKLET_SHEETS).toFixed(2)
); // $22.41 USD

export const PRO_STORAGE_KEY = 'sovereign_cross_stitch_pro';
export const UNLOCKED_SHEETS_STORAGE_KEY = 'sovereign_unlocked_sheets';
export const KOFI_REF_STORAGE_KEY = 'sovereign_kofi_ref';

export function formatUsd(amount: number, showDecimals = false): string {
  if (showDecimals || !Number.isInteger(amount)) {
    return `$${amount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${amount.toLocaleString('en-US')}`;
}

export function getKofiCheckoutUrl(note?: string): string {
  if (!note) return KOFI_PROFILE_URL;
  return `${KOFI_PROFILE_URL}?utm_source=sovereign_cross_stitch&note=${encodeURIComponent(note)}`;
}
