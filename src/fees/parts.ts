import type { Cents } from "./money.ts";
import type { Bill } from "./types.ts";

export interface Part {
  no: number;
  /** The same for the same run, number and bills: a save that is sent again must carry the same one. */
  key: string;
  bills: readonly Bill[];
  /** Bills and their lines. */
  rows: number;
  total: Cents;
}

export interface PartSize { rows?: number; bills?: number }

/** Cuts a run into saves. A bill is never cut; one that is longer than a part gets a part of its own. */
export function inParts(runId: string, bills: readonly Bill[], size: PartSize = {}, firstNo = 1): Part[] {
  const most = size.rows ?? 250;
  const mostBills = size.bills ?? Number.MAX_SAFE_INTEGER;
  if (most < 1 || mostBills < 1) throw new RangeError("a part needs room");
  const parts: Part[] = [];
  let mine: Bill[] = [];
  let rows = 0;
  const close = (): void => {
    if (mine.length === 0) return;
    const no = firstNo + parts.length;
    parts.push({ no, key: `${runId}-${no}-${printOf(mine)}`, bills: mine, rows, total: mine.reduce((all, bill) => all + bill.total, 0) });
    mine = [];
    rows = 0;
  };
  for (const bill of bills) {
    const needs = 1 + bill.lines.length;
    if (mine.length > 0 && (rows + needs > most || mine.length >= mostBills)) close();
    mine.push(bill);
    rows += needs;
  }
  close();
  return parts;
}

/** A short print of bills: other payers, keys or amounts give another one. */
function printOf(bills: readonly Bill[]): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  const text = bills.map((bill) => `${bill.payerId}=${bill.lines.map((line) => `${line.key}:${line.amount}`).join(",")}`).join(";");
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

export interface SavedBill { payerId: string; total: Cents; lines?: readonly { key: string; amount: Cents }[] }

export interface GoOn {
  /** `done`: all is saved. `go_on`: send `parts`. `start_again`: something has changed, so the run must be thrown away. */
  state: "done" | "go_on" | "start_again";
  parts: readonly Part[];
  /** Payers whose saved bill is not what the bill would be now, or who would get none. */
  changed: readonly string[];
  saved: { payers: number; total: Cents };
}

/**
 * After a stop: compares the bills worked out again with those already saved in this run, and says what is missing. The
 * number of payers and the sum that the run expects must still be right, or it can never be announced.
 */
export function goOn(
  run: { id: string; payersWanted: number; wanted: Cents }, bills: readonly Bill[], saved: readonly SavedBill[], lastPartNo: number, size: PartSize = {},
): GoOn {
  const now = new Map(bills.map((bill) => [bill.payerId, bill]));
  const changed = saved.filter((one) => {
    const bill = now.get(one.payerId);
    if (!bill || bill.total !== one.total) return true;
    if (!one.lines) return false;
    const lines = new Map(one.lines.map((line) => [line.key, line.amount]));
    return lines.size !== bill.lines.length || bill.lines.some((line) => lines.get(line.key) !== line.amount);
  }).map((one) => one.payerId);
  const total = bills.reduce((all, bill) => all + bill.total, 0);
  const sums = { payers: saved.length, total: saved.reduce((all, one) => all + one.total, 0) };
  if (changed.length > 0 || bills.length !== run.payersWanted || total !== run.wanted) return { state: "start_again", parts: [], changed, saved: sums };
  const there = new Set(saved.map((one) => one.payerId));
  const parts = inParts(run.id, bills.filter((bill) => !there.has(bill.payerId)), size, lastPartNo + 1);
  return { state: parts.length === 0 ? "done" : "go_on", parts, changed, saved: sums };
}
