/** Sums as a person types and reads them, in the club's own currency: whole hundredths inside, and none shown where the currency has none. */
import { toCents } from "../../../fees/index.ts";

/** How many places the currency writes after the point: two for the euro, none for the yen. */
export function placesOf(currency: string): 0 | 2 {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits === 0 ? 0 : 2;
  } catch {
    return 2;
  }
}
/**
 * "1.234,50", "1,234.50", "1 234,5" or "64", as somebody here types it; null when it is no sum above zero. Where the currency
 * has no smaller part, "12.5" is no sum, and "1.234" is a thousand and more.
 */
export function sumIn(text: string, currency: string): number | null {
  const places = placesOf(currency);
  const bare = text.trim().replace(/[\s\u00a0\u202f'’]/g, "").replace(/^[^\d.,-]+|[^\d.,]+$/gu, "");
  // The last mark is the point if one or two figures follow it; every other mark only groups thousands.
  const [, whole = "", point, part] = /^([\d.,]*?)(?:([.,])(\d{1,2}))?$/.exec(bare) ?? [];
  if (point !== undefined && whole.includes(point)) return null;
  if (whole === "" || !/^\d{1,9}$|^\d{1,3}([.,]\d{3})+$/.test(whole) || (/\./.test(whole) && /,/.test(whole))) return null;
  if (part !== undefined && places === 0) return null;
  try {
    const cents = toCents(`${whole.replace(/[.,]/g, "")}${part === undefined ? "" : `.${part}`}`);
    return cents > 0 ? cents : null;
  } catch {
    return null;
  }
}
/** "€1,234.50" · "1.234,50 €" · "¥1,234": hundredths in the page's language, with a true minus. */
export function sumText(locale: string, currency: string, cents: number): string {
  const tag = locale.toLowerCase().startsWith("en") ? "en-GB" : locale.toLowerCase().startsWith("ar") ? `${locale}-u-nu-latn` : locale;
  const places = placesOf(currency);
  // Hundredths of a yen exist in no wallet: if there are some, they are shown and not rounded away.
  const digits = cents % 100 === 0 ? places : 2;
  return new Intl.NumberFormat(tag, { style: "currency", currency, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(cents / 100 + 0).replace("-", "−");
}
/** The bare number for a field that is typed over, or a cell of a spreadsheet: "1234,50". */
export const plainSum = (locale: string, currency: string, cents: number): string => {
  const digits = cents % 100 === 0 ? placesOf(currency) : 2;
  return new Intl.NumberFormat(locale.toLowerCase().startsWith("ar") ? "ar-u-nu-latn" : locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false }).format(cents / 100 + 0);
};
