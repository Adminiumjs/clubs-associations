/** Sums as somebody types and reads them, in the page's language and the club's own currency: whole hundredths inside. */

/** Hundredths; the two sums it can be, where nobody can tell; or null where it is none. */
export type SumTyped = number | { either: [thousands: number, small: number] } | null;

/** How many places the currency writes after the point: two for the euro, none for the yen. */
export function placesOf(currency: string): 0 | 2 {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits === 0 ? 0 : 2;
  } catch {
    return 2;
  }
}
/** What stands between the thousands, and before the cents: "." and "," in German, "," and "." in English. */
function marksOf(locale: string): { group: string | null; point: string } {
  const parts = new Intl.NumberFormat(locale.toLowerCase().startsWith("ar") ? "ar-u-nu-latn" : locale).formatToParts(12_345.6);
  const of = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { group: /^[.,]$/.test(of("group")) ? of("group") : null, point: of("decimal") === "," ? "," : "." };
}
const WESTERN = (text: string): string => text.replace(/[٠-٩۰-۹０-９]/g, (d) => String((d.codePointAt(0)! & 0xf) % 10)).replaceAll("٫", ".").replaceAll("٬", ",");
/**
 * "1.234,50", "1,234.50", "1 234,5" or "64"; without a sign. A last mark with one or two figures behind it is the point; every
 * other mark groups thousands. A single mark with three figures behind it groups them if this language groups with it;
 * else "1.200" can be twelve hundred or one twenty, and only whoever typed it knows.
 */
export function sumTyped(text: string, locale: string, currency: string): SumTyped {
  const places = placesOf(currency);
  const only = WESTERN(text).trim().replace(/^[^\d.,\-−]+|[^\d.,]+$/gu, "").replace(/[.,]$/, "");
  // "64 50": the space can be a slip, or stand for the point. Only three figures behind it make it one between thousands.
  const parted = /^(\d{1,7})[\s'’](\d{2})$/.exec(only);
  if (parted !== null) return places === 0 ? null : { either: [Number(`${parted[1]!}${parted[2]!}`) * 100, Number(parted[1]!) * 100 + Number(parted[2]!)] };
  const bare = only.replace(/(?<=\d)[\s'’](?=\d{3}(?!\d))/g, "");
  const [, whole = "", point, part] = /^([\d.,]*?)(?:([.,])(\d{1,2}))?$/.exec(bare) ?? [];
  if (point !== undefined && whole.includes(point)) return null;
  if (!/^\d{1,9}$|^\d{1,3}([.,]\d{3})+$/.test(whole) || (whole.includes(".") && whole.includes(","))) return null;
  if (part !== undefined && places === 0) return null;
  // "0.125" groups nothing.
  if (/^0+[.,]/.test(whole)) return null;
  const figures = whole.replace(/[.,]/g, "");
  if (figures.length > 9) return null;
  const cents = Number(figures) * 100 + Number((part ?? "").padEnd(2, "0"));
  const one = part === undefined && places > 0 ? /^(\d{1,3})([.,])(\d{3})$/.exec(whole) : null;
  if (one === null || one[2] === marksOf(locale).group) return cents;
  return { either: [cents, Math.round(Number(`${one[1]!}.${one[3]!}`) * 100)] };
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
