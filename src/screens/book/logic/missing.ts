/**
 * Money the club knows of and the book does not. Adminium writes these lines by itself, once and some seconds later; one it could
 * not write (its month is closed, or no year was open) it never tries again. So this list is worked out from the rows themselves, and a month or
 * a year is only closed while it is empty.
 */
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { cents, day } from "../../../staff/ports/money.ts";
import { rootOf, type Entry, type Link } from "./entries.ts";

/** The rows money is known by; null for a list this person may not read. */
export interface Sources {
  payments: readonly Row[] | null;
  files: readonly Row[] | null;
  returned: readonly Row[] | null;
  refunds: readonly Row[] | null;
  events: readonly Row[] | null;
  gifts: readonly Row[] | null;
}
export interface Missing { link: Link; id: string; day: string; cents: number; accountId: string | null; text: string | null }
/** Gifts that moved money: an expense somebody did not claim is a gift, and no money came. */
export const MOVED = ["bank", "online", "cash_counted"];
const BACK = ["refund", "refund_undone", "dispute_lost"];

/** Every line the book should have by itself, for the days from `from` to `to`. */
export function expected(sources: Sources, from: string, to: string): Missing[] {
  const out: Missing[] = [];
  const want = (link: Link, row: Row, on: unknown, amount: unknown, account: unknown, text: unknown, turn = 1) => {
    const at = day(on);
    const sum = cents(amount) * turn;
    if (at !== null && at >= from && at <= to && sum !== 0) out.push({ link, id: String(row["id"]), day: at, cents: sum, accountId: idOf(account), text: str(text) });
  };
  for (const p of sources.payments ?? []) {
    want("payment_id", p, p["paid_on"] ?? p["paid_at"], p["amount"], p["account_id"], p["till_receipt"]);
    if (yes(p["voided"])) want("voided_id", p, p["paid_on"] ?? p["paid_at"], p["amount"], p["account_id"], p["till_receipt"], -1);
  }
  for (const f of sources.files ?? []) if (f["state"] === "booked") want("file_id", f, f["due_on"], f["booked_total"], null, f["bank_ref"]);
  for (const l of sources.returned ?? []) if (l["state"] === "returned") want("line_id", l, l["returned_on"], l["amount"], null, l["end_to_end"], -1);
  for (const r of sources.refunds ?? []) if (r["state"] === "paid") want("refund_id", r, r["paid_on"], r["amount"], r["account_id"], r["reason"], -1);
  for (const e of sources.events ?? []) if (BACK.includes(String(e["kind"]))) want("event_id", e, e["day"], e["into_book"], e["online_account_id"], e["ref"]);
  for (const g of sources.gifts ?? []) {
    if (!MOVED.includes(String(g["way"]))) continue;
    // What the bank's list brought has its line from there.
    if (idOf(g["bank_line_id"]) === null) want("donation_id", g, g["day"], g["amount"], g["account_id"], g["purpose"]);
    if (g["state"] === "returned" && idOf(g["back_line_id"]) === null) want("donation_back_id", g, g["returned_on"], g["amount"], g["back_account_id"], g["purpose"], -1);
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
const keyOf = (link: Link, id: string): string => `${link}/${id}`;
/** Those of them the book has no line for. */
export function without(want: readonly Missing[], entries: readonly Entry[]): Missing[] {
  const there = new Set(entries.flatMap((e) => (e.from === null ? [] : [keyOf(e.from.link, e.from.id)])));
  return want.filter((m) => !there.has(keyOf(m.link, m.id)));
}
/** Lines whose sum is not the sum of what they came from: the book and the row disagree, and somebody has to look. */
export function unlike(want: readonly Missing[], entries: readonly Entry[]): { entry: Entry; cents: number }[] {
  const of = new Map(want.map((m) => [keyOf(m.link, m.id), m.cents]));
  return entries.flatMap((entry) => {
    const cents = entry.from === null ? undefined : of.get(keyOf(entry.from.link, entry.from.id));
    return cents === undefined || cents === entry.cents ? [] : [{ entry, cents }];
  });
}

// ── the bank's own list beside the book ──
export interface BankLine {
  id: string;
  day: string;
  cents: number;
  state: string;
  name: string | null;
  text: string | null;
  /** The bank account whose list it stands on. */
  accountId?: string | null;
  /** The reference of the one debit it speaks of. */
  ref?: string | null;
}
function refOf(details: unknown): string | null {
  try {
    return str((JSON.parse(str(details) ?? "{}") as { endToEnd?: unknown }).endToEnd);
  } catch {
    // Kept by another version: the sum and the day are left to go by.
    return null;
  }
}
export const bankLineOf = (row: Row): BankLine => ({ id: String(row["id"]), day: day(row["day"]) ?? "", cents: cents(row["amount"]), state: String(row["state"]), name: str(row["name"]), text: str(row["text"]), accountId: idOf(row["account_id"]), ref: refOf(row["details"]) });
export interface Beside {
  /** The days that can be compared: from the first line of the list to the last day it was read for. Null: there is no list. */
  from: string | null;
  to: string | null;
  bank: number;
  book: number;
  /** What the bank has and the book has not, less what the book has and the bank has not. */
  difference: number;
  /** On the bank's list, in no line of the book. */
  onlyBank: BankLine[];
  /** In the book on this account, on no line of the bank. */
  onlyBook: Entry[];
  /** Debits that came back: the bank took its charge in the same line, and the book has the debit alone. */
  charges: { line: BankLine; cents: number }[];
  /** Every line of the one stands in the other. A difference of nought alone does not say so. */
  agrees: boolean;
}
/** Days a line of the book may lie beside the bank's own day: a debit of a Saturday is booked on Monday. */
const APART = 5;
const apart = (a: string, b: string): number => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;

export interface Noted { payments: readonly Row[]; gifts: readonly Row[]; returned: readonly Row[] }
export interface Pairs {
  /** Lines of the bank the book has nothing for. */
  open: BankLine[];
  /** Lines of the book the bank has nothing for. */
  left: Entry[];
  charges: Beside["charges"];
}
/**
 * The lines of the bank beside the lines of the book on that account. Put together by what links them (the line itself, the
 * payments noted on it, the reference of a debit that came back), then by sum and nearest day; the rest is what one side has alone.
 */
export function pairUp(lines: readonly BankLine[], entries: readonly Entry[], noted: Noted, account: string): Pairs {
  const mine = entries.filter((e) => e.accountId === account && e.cents !== 0);
  const left = new Set(mine);
  const byId = new Map(entries.map((e) => [e.id, e]));
  // A line and the one that takes it back leave nothing, and need no line of the bank; the right one after them stands for it.
  for (const e of mine) {
    const before = e.correctsId === null ? undefined : byId.get(e.correctsId);
    if (before !== undefined && before.cents === -e.cents && left.has(before)) {
      left.delete(e);
      left.delete(before);
    }
  }
  const noteOf = (rows: readonly Row[]) => new Map(rows.filter((r) => idOf(r["bank_line_id"]) !== null).map((r) => [String(r["id"]), String(r["bank_line_id"])]));
  const [paid, given] = [noteOf(noted.payments), noteOf(noted.gifts)];
  const lineOf = (e: Entry): string | undefined => {
    const root = rootOf(byId, e);
    return e.bankLineId ?? root.bankLineId ?? (root.from?.link === "payment_id" ? paid.get(root.from.id) : root.from?.link === "donation_id" ? given.get(root.from.id) : undefined);
  };
  const open = new Map(lines.map((l) => [l.id, l]));
  const byLine = new Map<string, Entry[]>();
  for (const e of left) {
    const line = lineOf(e);
    if (line !== undefined && open.has(line)) byLine.set(line, [...(byLine.get(line) ?? []), e]);
  }
  for (const [line, list] of byLine)
    if (list.reduce((n, e) => n + e.cents, 0) === open.get(line)!.cents) {
      open.delete(line);
      for (const e of list) left.delete(e);
    }
  const charges: Beside["charges"] = [];
  /** A debit that came back, and the bank's line of it: what the line holds beyond the debit is the bank's charge. */
  const cameBack = (e: Entry, l: BankLine): void => {
    const took = e.cents - l.cents;
    const own = byLine.get(l.id) ?? [];
    if (own.reduce((n, x) => n + x.cents, 0) !== (own.length === 0 ? 0 : -took)) return;
    open.delete(l.id);
    for (const x of [e, ...own]) left.delete(x);
    if (own.length === 0 && took > 0) charges.push({ line: l, cents: -took });
  };
  const debitOf = (row: Row): Entry | undefined => [...left].find((x) => x.from?.link === "line_id" && x.from.id === String(row["id"]));
  // By its reference first: whoever noted the return by hand may have written another day, and no charge.
  for (const row of noted.returned) {
    const [e, ref] = [debitOf(row), str(row["end_to_end"])];
    const l = e === undefined || ref === null ? undefined : [...open.values()].find((x) => x.ref === ref && x.cents <= e.cents);
    if (e !== undefined && l !== undefined) cameBack(e, l);
  }
  for (const l of [...open.values()].sort((a, b) => a.day.localeCompare(b.day))) {
    // What belongs to another line of the bank is not this one's.
    const near = [...left].filter((e) => e.cents === l.cents && apart(e.day, l.day) <= APART && (lineOf(e) ?? l.id) === l.id).sort((a, b) => apart(a.day, l.day) - apart(b.day, l.day))[0];
    if (near === undefined) continue;
    left.delete(near);
    open.delete(l.id);
  }
  for (const row of noted.returned) {
    const [e, took] = [debitOf(row), cents(row["bank_charge"])];
    const l = e === undefined || took <= 0 ? undefined : [...open.values()].filter((x) => x.cents === e.cents - took && apart(x.day, e.day) <= APART).sort((a, b) => apart(a.day, e.day) - apart(b.day, e.day))[0];
    if (e !== undefined && l !== undefined) cameBack(e, l);
  }
  return { open: [...open.values()], left: [...left], charges };
}
/** Whether the book holds for the bank account just what the bank's list says; what is left on either side is named. */
export function besideTheBank(lines: readonly BankLine[], entries: readonly Entry[], noted: Noted, account: string, listUntil: string | null, start: string): Beside {
  const known = lines.filter((l) => l.state !== "ignored" && (l.accountId ?? account) === account);
  const first = known.reduce<string | null>((min, l) => (min === null || l.day < min ? l.day : min), null);
  if (first === null || listUntil === null) return { from: null, to: null, bank: 0, book: 0, difference: 0, onlyBank: [], onlyBook: [], charges: [], agrees: true };
  const [from, to] = [first > start ? first : start, listUntil];
  const within = (at: string) => at >= from && at <= to;
  const pairs = pairUp(known, entries, noted, account);
  const onlyBank = pairs.open.filter((l) => within(l.day));
  const onlyBook = pairs.left.filter((e) => within(e.day));
  const charges = pairs.charges.filter((c) => within(c.line.day));
  const mine = entries.filter((e) => e.accountId === account && within(e.day));
  const [bank, book] = [known.filter((l) => within(l.day)).reduce((n, l) => n + l.cents, 0), mine.reduce((n, e) => n + e.cents, 0)];
  // Not bank less book: a pair that lies across the edge of the days is no difference.
  const difference = onlyBank.reduce((n, l) => n + l.cents, 0) + charges.reduce((n, c) => n + c.cents, 0) - onlyBook.reduce((n, e) => n + e.cents, 0);
  return { from, to, bank, book, difference, onlyBank, onlyBook, charges, agrees: onlyBank.length + onlyBook.length + charges.length === 0 };
}

// ── the pay provider ──
export interface Payout { fee: number; payments: string[] }
/**
 * What the provider kept of a payout: the payments it holds, oldest first, until what is left after their fees is the sum that
 * reached the bank. Null when no such run of payments adds up; then somebody types what was kept.
 */
export function payoutOf(cameIn: number, payments: readonly Row[], paidOut: number, feesInBook: number): Payout | null {
  const online = payments.filter((p) => p["method"] === "online" && !yes(p["voided"])).sort((a, b) => String(a["paid_at"]).localeCompare(String(b["paid_at"])));
  let [net, fees] = [0, 0];
  const ids: string[] = [];
  for (const p of online) {
    const fee = cents(p["fee"]);
    net += cents(p["amount"]) - fee;
    fees += fee;
    ids.push(String(p["id"]));
    if (net === paidOut + cameIn) return { fee: fees - feesInBook, payments: ids };
  }
  return null;
}
export const positionOf = (c: Row): number => num(c["position"]) ?? 0;
