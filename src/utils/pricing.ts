export const KOFI_PROFILE_URL = 'https://ko-fi.com/handlevaultofficial';
export const KOFI_MEMBERSHIP_URL = 'https://ko-fi.com/handlevaultofficial/tiers';
export const KOFI_HANDLE = 'handlevaultofficial';

export const STANDARD_BOOKLET_SHEETS = 9;
// ₱1,299 PHP converted to USD (~₱58 / $1 USD) -> $22.41 USD reference
export const BUNDLE_PRICE_PHP_EQUIV = 1299;
export const BUNDLE_PRICE_USD = 22.41;

export function formatUsd(amount: number, showDecimals = false): string {
  if (showDecimals || !Number.isInteger(amount)) {
    return `$${amount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${amount.toLocaleString('en-US')}`;
}
