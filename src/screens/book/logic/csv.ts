/**
 * The year for whoever does the tax return, as a file a spreadsheet opens. Each cell goes through `csvCell`, so that a text
 * somebody typed at their bank is a text here, too, and never a formula; sums stand in a column for "in" and one for "out",
 * without a sign in front.
 */
import { csvCell } from "../../../bank-list/index.ts";
import { plainSum } from "../../../i18n/sums.ts";

/** Where the page writes a comma in a sum, a spreadsheet reads one, and the cells are parted by a semicolon. */
export const partedBy = (locale: string): ";" | "," => (new Intl.NumberFormat(locale).format(1.5).includes(",") ? ";" : ",");
/** The rows as one text: with the mark that tells a spreadsheet the letters are UTF-8, and line ends as the format wants them. */
export function csv(rows: readonly (readonly (string | null)[])[], locale: string): string {
  const by = partedBy(locale);
  return `\uFEFF${rows.map((r) => r.map((c) => csvCell(c ?? "")).join(by)).join("\r\n")}\r\n`;
}
export const inCell = (locale: string, currency: string, cents: number): string => (cents > 0 ? plainSum(locale, currency, cents) : "");
export const outCell = (locale: string, currency: string, cents: number): string => (cents < 0 ? plainSum(locale, currency, -cents) : "");
/** A balance may be below nothing: then it stands in brackets, as accountants write it, and no cell begins with a sign. */
export const balanceCell = (locale: string, currency: string, cents: number): string => (cents < 0 ? `(${plainSum(locale, currency, -cents)})` : plainSum(locale, currency, cents));
