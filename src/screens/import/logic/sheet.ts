/** A list as somebody has it: a file of commas or semicolons, cells copied out of a spreadsheet, or an Excel file. Read in the browser alone. */
import { CsvFault, readRows } from "../../../bank-list/csv.ts";
import { decode, MOST_BYTES } from "../../../bank-list/text.ts";
import { sha256 } from "../../../sepa/index.ts";
import { fieldNamed } from "./fields.ts";
import { excelRows, ExcelFault } from "./excel.ts";

export interface Sheet {
  heads: string[];
  /** Each as wide as the headings. Rows with nothing in them are not here. */
  rows: string[][];
  /** The number each row has in the spreadsheet, counted from 1, headings and empty rows too. */
  lines: number[];
}
export type SheetFault = "empty" | "no_heads" | "too_large" | "too_many" | "old_excel" | "not_a_list" | "broken";
export class SheetFailed extends Error {
  readonly why: SheetFault;
  constructor(why: SheetFault) {
    super(why);
    this.why = why;
  }
}
/** As many members as one list may have: a club of five thousand. */
export const MOST_ROWS = 5_000;
const HEADS_WITHIN = 15;

const separatorOf = (text: string): string => {
  const start = text.split(/\r\n|\n|\r/).slice(0, 12);
  const count = (sign: string) => start.map((line) => line.replace(/"[^"]*"/g, "").split(sign).length - 1).reduce((a, b) => a + b, 0);
  return ["\t", ";", ",", "|"].map((sign) => [sign, count(sign)] as const).reduce((best, one) => (one[1] > best[1] ? one : best))[0];
};
/** The row with the headings: the first with two or more the app knows, else the first with two cells filled. */
function headsAt(rows: readonly string[][]): number {
  const known = rows.slice(0, HEADS_WITHIN).findIndex((r) => r.filter((c) => fieldNamed(c) !== null).length >= 2);
  return known >= 0 ? known : rows.findIndex((r) => r.filter((c) => c.trim() !== "").length >= 2);
}
export function sheetOf(all: readonly string[][]): Sheet {
  const rows = all.map((r) => r.map((c) => c.replace(/[\u00A0\u202F]/g, " ").replace(/\u0000/g, "").trim()));
  if (!rows.some((r) => r.some((c) => c !== ""))) throw new SheetFailed("empty");
  const at = headsAt(rows);
  if (at < 0) throw new SheetFailed("no_heads");
  let wide = rows[at]!.length;
  while (wide > 0 && rows.slice(at).every((r) => (r[wide - 1] ?? "") === "")) wide -= 1;
  const heads = Array.from({ length: wide }, (_, c) => rows[at]![c] ?? "");
  const kept = rows.map((r, i) => [heads.map((_, c) => r[c] ?? ""), i + 1] as const).slice(at + 1).filter(([r]) => r.some((c) => c !== ""));
  if (kept.length === 0) throw new SheetFailed("empty");
  if (kept.length > MOST_ROWS) throw new SheetFailed("too_many");
  // Headings no row stands under with a word in it: a list of nothing but numbers has none.
  if (heads.every((h) => h === "" || /^[\d.,\s]+$/.test(h))) throw new SheetFailed("no_heads");
  return { heads, rows: kept.map(([r]) => r), lines: kept.map(([, line]) => line) };
}
export function readText(text: string): Sheet {
  const clean = text.replace(/^\uFEFF/, "");
  if (clean.trim() === "") throw new SheetFailed("empty");
  try {
    return sheetOf(readRows(clean, separatorOf(clean)));
  } catch (error) {
    if (error instanceof CsvFault) throw new SheetFailed(/too many rows/.test(error.message) ? "too_many" : "broken");
    throw error;
  }
}
const starts = (bytes: Uint8Array, ...with_: number[]): boolean => with_.every((b, i) => bytes[i] === b);
export async function readBytes(bytes: Uint8Array): Promise<Sheet> {
  if (bytes.length === 0) throw new SheetFailed("empty");
  if (bytes.length > MOST_BYTES) throw new SheetFailed("too_large");
  if (starts(bytes, 0xd0, 0xcf, 0x11, 0xe0)) throw new SheetFailed("old_excel");
  if (starts(bytes, 0x50, 0x4b)) {
    try {
      return sheetOf(await excelRows(bytes));
    } catch (error) {
      if (error instanceof ExcelFault) throw new SheetFailed(error.message === "too large" ? "too_large" : "not_a_list");
      throw error;
    }
  }
  const text = decode(bytes);
  if (text === null || /^\s*(<|%PDF|\{\\rtf)/.test(text)) throw new SheetFailed("not_a_list");
  return readText(text);
}
/** The same list has the same one, whatever the file is called and in whichever way it was saved. */
export const fingerprintOf = (sheet: Pick<Sheet, "heads" | "rows">): string => sha256(JSON.stringify([sheet.heads, sheet.rows]));
