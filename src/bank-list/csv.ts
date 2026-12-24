/** Rows, amounts and days of the CSV files German banks give. */
import { isDay } from "../sepa/days.ts";

export class CsvFault extends Error {}

const MOST_ROWS = 50_000;
const MOST_CELLS = 100;
const MOST_LETTERS = 4000;

/** Splits a file into rows and cells. A quote opens a quoted cell only at its start, as spreadsheets do it. */
export function readRows(text: string, between: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  const end = text.length;
  while (at < end) {
    let cell = "";
    if (text[at] === '"') {
      for (at += 1; ; ) {
        const quote = text.indexOf('"', at);
        if (quote < 0) throw new CsvFault("a quote is never closed");
        cell += text.slice(at, quote);
        at = quote + 1;
        if (text[at] !== '"') break;
        cell += '"';
        at += 1;
        if (cell.length > MOST_LETTERS) throw new CsvFault("a cell is too long");
      }
    }
    const start = at;
    while (at < end && text[at] !== between && text[at] !== "\n" && text[at] !== "\r") at += 1;
    cell += text.slice(start, at);
    if (cell.length > MOST_LETTERS) throw new CsvFault("a cell is too long");
    // Some exports write numbers as ="0123", so that a spreadsheet keeps the zero.
    const kept = /^\s*="([^"]*)"\s*$/.exec(cell);
    row.push(kept ? kept[1]! : cell);
    if (row.length > MOST_CELLS) throw new CsvFault("too many columns");
    if (text[at] === between) {
      at += 1;
      if (at < end) continue;
      row.push("");
    }
    if (text[at] === "\r") at += 1;
    if (text[at] === "\n") at += 1;
    rows.push(row);
    row = [];
    if (rows.length > MOST_ROWS) throw new CsvFault("too many rows");
  }
  return rows;
}

/**
 * An amount in cents: "-1.234,56", "1234,5", "12", "83.16", "1,234.56", "12,00-", "12,00 S", with or without EUR or €.
 * A single point before three digits separates thousands, as German banks write it. Null for anything else.
 */
export function moneyIn(value: string | null | undefined): number | null {
  if (!value || value.length > 40) return null;
  let text = value.replace(/[\s\u00A0\u202F']/g, "").replace(/[\u2212\u2013]/g, "-").replace(/^(EUR|€)|(EUR|€)$/gi, "");
  let minus = false;
  const side = /[SHDC]$/i.exec(text)?.[0].toUpperCase();
  if (side) {
    text = text.slice(0, -1);
    minus = side === "S" || side === "D";
  }
  const sign = /^([+-]?)(.*?)([+-]?)$/.exec(text)!;
  if (sign[1] && sign[3]) return null;
  if (sign[1] === "-" || sign[3] === "-") minus = true;
  const digits = sign[2]!;
  const german = /^(\d{1,3}(?:\.\d{3})+|\d{1,12})(?:,(\d{1,2}))?$/.exec(digits);
  const english = german ? null : /^(\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.(\d{1,2}))?$/.exec(digits);
  const found = german ?? english;
  if (!found) return null;
  const cents = Number(found[1]!.replace(/[.,]/g, "")) * 100 + Number((found[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return minus && cents !== 0 ? -cents : cents;
}

/** "05.12.25", "5.12.2025", "2025-12-05" or "05/12/2025" as "2025-12-05". Month first only when told so. */
export function dayIn(value: string | null | undefined, monthFirst = false): string | null {
  const text = (value ?? "").trim();
  const iso = /^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/.exec(text);
  if (iso) return isDay(iso[1]) ? iso[1] : null;
  const found = /^(\d{1,2})([./])(\d{1,2})\2(\d{4}|\d{2})$/.exec(text);
  if (!found) return null;
  const [day, month] = monthFirst ? [found[3]!, found[1]!] : [found[1]!, found[3]!];
  const whole = `${found[4]!.padStart(4, "20")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  return isDay(whole) ? whole : null;
}
