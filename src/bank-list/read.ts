/** The one door for a file a person drops: finds out what it is and reads it, or says why not. Never throws. */
import type { AccountList } from "./booking.ts";
import { readCamt } from "./camt.ts";
import { readCsv, type CsvWish } from "./csv-list.ts";
import { MOST_BYTES, decode } from "./text.ts";

export type ReadFault =
  | "empty"
  | "too-large"
  /** a packed file: unpack it first */
  | "zip"
  /** a statement for people */
  | "pdf"
  /** a spreadsheet or anything else that isn't text */
  | "not-text"
  /** damaged, or made to do harm */
  | "broken"
  /** a bank's file, but not a list of bookings; `version` says which */
  | "other"
  /** a table whose columns nobody knows: show `rows`, let a person point at them, call again with `wish` */
  | "columns";

export type BankList =
  | { ok: true; from: "camt" | "csv"; version: string | null; accounts: AccountList[] }
  | { ok: false; fault: ReadFault; version?: string; rows?: string[][] };

export function readBankList(bytes: Uint8Array, wish?: CsvWish): BankList {
  if (bytes.length === 0) return { ok: false, fault: "empty" };
  if (bytes.length > MOST_BYTES) return { ok: false, fault: "too-large" };
  const starts = (...signs: number[]): boolean => signs.every((sign, i) => bytes[i] === sign);
  if (starts(0x50, 0x4b, 0x03, 0x04)) return { ok: false, fault: "zip" };
  if (starts(0x25, 0x50, 0x44, 0x46)) return { ok: false, fault: "pdf" };
  try {
    const text = decode(bytes);
    if (text === null) return { ok: false, fault: "not-text" };
    if (text.trim() === "" || text.trim() === "\uFEFF") return { ok: false, fault: "empty" };
    if (/^\uFEFF?\s*</.test(text)) {
      const found = readCamt(text.replace(/^\uFEFF?\s*/, ""));
      return found.ok ? { ok: true, from: "camt", version: found.version, accounts: found.accounts } : found;
    }
    const found = readCsv(text, wish);
    return found.ok ? { ok: true, from: "csv", version: null, accounts: found.accounts } : found;
  } catch {
    return { ok: false, fault: "broken" };
  }
}
