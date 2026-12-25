/**
 * What the lines of the book say when they are added up: each account, each month, each area, the halves of a move. Everything
 * in whole hundredths, everything from the lines themselves: no sum on a page has another source.
 */
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { byName } from "../../../lib/names.ts";
import { cents, day } from "../../../staff/ports/money.ts";

/** Where a line that Adminium wrote by itself comes from. */
export const LINKS = ["payment_id", "voided_id", "file_id", "line_id", "refund_id", "event_id", "donation_id", "donation_back_id"] as const;
export type Link = (typeof LINKS)[number];
export const AREAS = ["purpose", "assets", "purpose_business", "taxable_business"] as const;
export type Area = (typeof AREAS)[number];
export const BETWEEN = "between_own";

export interface Entry {
  id: string;
  no: number;
  yearId: string | null;
  accountId: string | null;
  categoryId: string | null;
  day: string;
  /** Whether its day is in its year. */
  fits: boolean;
  /** Plus came in, minus went out. */
  cents: number;
  text: string | null;
  photo: string | null;
  sorted: boolean;
  countDay: string | null;
  correctsId: string | null;
  betweenKey: string | null;
  bankLineId: string | null;
  from: { link: Link; id: string } | null;
  createdAt: string;
}
export function entryOf(row: Row): Entry {
  const link = LINKS.find((l) => idOf(row[l]) !== null);
  return {
    id: String(row["id"]), no: num(row["number_seq"]) ?? 0, yearId: idOf(row["year_id"]), accountId: idOf(row["account_id"]), categoryId: idOf(row["category_id"]), day: day(row["day"]) ?? "", fits: (num(row["day_fits"]) ?? 1) !== 0,
    cents: cents(row["amount"]), text: str(row["text"]), photo: str(row["photo"]), sorted: yes(row["sorted"]), countDay: day(row["count_day"]), correctsId: idOf(row["corrects_id"]), betweenKey: str(row["between_key"]), bankLineId: idOf(row["bank_line_id"]),
    from: link === undefined ? null : { link, id: String(row[link]) }, createdAt: String(row["created_at"] ?? ""),
  };
}
/** In the order of the book: by day, and on one day as they were written. */
export const inOrder = (list: readonly Entry[]): Entry[] => [...list].sort((a, b) => a.day.localeCompare(b.day) || a.no - b.no);
export const total = (list: readonly Pick<Entry, "cents">[]): number => list.reduce((all, e) => all + e.cents, 0);

/** What was in each account on the first day of the year. */
export const openingsOf = (balances: readonly Row[], year: string): Map<string, number> => new Map(balances.filter((b) => idOf(b["year_id"]) === year).map((b) => [String(b["account_id"]), cents(b["opening"])]));
/** What each account holds: the first day's sum and every line since, up to and with a day. */
export function holds(entries: readonly Entry[], openings: ReadonlyMap<string, number>, until = "9999"): Map<string, number> {
  const out = new Map(openings);
  for (const e of entries) if (e.accountId !== null && e.day <= until) out.set(e.accountId, (out.get(e.accountId) ?? 0) + e.cents);
  return out;
}
/** What its account held after each line. */
export function afterEach(entries: readonly Entry[], openings: ReadonlyMap<string, number>): Map<string, number> {
  const now = new Map(openings);
  const out = new Map<string, number>();
  for (const e of inOrder(entries)) {
    if (e.accountId === null) continue;
    now.set(e.accountId, (now.get(e.accountId) ?? 0) + e.cents);
    out.set(e.id, now.get(e.accountId)!);
  }
  return out;
}
/** The first day at whose end an account held less than nothing: with a cash box that can't be, so something is missing or wrong. */
export function firstBelow(entries: readonly Entry[], opening: number, account: string): { day: string; cents: number } | null {
  let now = opening;
  const mine = inOrder(entries.filter((e) => e.accountId === account));
  if (now < 0) return { day: mine[0]?.day ?? "", cents: now };
  for (const [i, e] of mine.entries()) {
    now += e.cents;
    if (now < 0 && mine[i + 1]?.day !== e.day) return { day: e.day, cents: now };
  }
  return null;
}

// ── a line is put right by another one ──
/** The line that takes this one back, or null. */
export const takenBackBy = (entries: readonly Entry[], id: string): Entry | null => entries.find((e) => e.correctsId === id) ?? null;
/** The line everything goes back to: the wrong one, for the one that takes it back and for the right one after that. */
export function rootOf(entries: ReadonlyMap<string, Entry>, e: Entry): Entry {
  let at = e;
  for (let i = 0; i < 50 && at.correctsId !== null; i += 1) {
    const before = entries.get(at.correctsId);
    if (before === undefined) return at;
    at = before;
  }
  return at;
}

// ── between own accounts ──
export interface Half { key: string; list: Entry[]; cents: number }
/** Moves of which one half is missing: the money has left one account and not reached the other. A line that says "between own accounts" and names no move is one, too. */
export function halves(entries: readonly Entry[], between: ReadonlySet<string>): Half[] {
  const groups = new Map<string, Entry[]>();
  for (const e of entries) if (e.betweenKey !== null || (e.sorted && e.categoryId !== null && between.has(e.categoryId))) groups.set(e.betweenKey ?? `alone-${e.id}`, [...(groups.get(e.betweenKey ?? `alone-${e.id}`) ?? []), e]);
  return [...groups].map(([key, list]) => ({ key, list: inOrder(list), cents: total(list) })).filter((h) => h.cents !== 0);
}
export const betweenIn = (categories: readonly Row[]): Set<string> => new Set(categories.filter((c) => c["area"] === BETWEEN).map((c) => String(c["id"])));

// ── the year by its areas ──
export interface Line { in: number; out: number }
export interface AreaSheet { area: Area; in: number; out: number; before: Line; categories: { id: string; name: string; now: Line; before: Line }[] }
export interface YearSheet {
  areas: AreaSheet[];
  now: Line;
  before: Line;
  /** What stays of the year: in less out. */
  result: number;
  resultBefore: number;
  /** Moves between own accounts whose other half is missing: the accounts changed by the result and by this. */
  underway: number;
  /** Lines nobody has sorted yet, whatever category they came with: in no area, and named under the table. */
  nowhere: Entry[];
}
const none = (): Line => ({ in: 0, out: 0 });
const add = (to: Line, one: Line): void => {
  to.in += one.in;
  to.out += one.out;
};
/**
 * Money that comes back is taken off where it was: a returned debit lowers what the fees brought in, a line taken back lowers
 * what it had raised. So "in" and "out" are what the club really took and spent, and the two are never both blown up.
 */
function sideOf(e: Entry, way: unknown, byId: ReadonlyMap<string, Entry>): Line {
  const inward = way === "in" || (way !== "out" && (e.correctsId === null ? e.cents : rootOf(byId, e).cents) > 0);
  return inward ? { in: e.cents, out: 0 } : { in: 0, out: e.cents === 0 ? 0 : -e.cents };
}
export function yearSheet(entries: readonly Entry[], categories: readonly Row[], before: readonly Entry[] = []): YearSheet {
  const of = new Map(categories.map((c) => [String(c["id"]), c]));
  const sums = (list: readonly Entry[]) => {
    const byId = new Map(list.map((e) => [e.id, e]));
    const out = new Map<string, Line>();
    for (const e of list) {
      const category = e.categoryId === null ? undefined : of.get(e.categoryId);
      if (category === undefined || !e.sorted) continue;
      const line = out.get(e.categoryId!) ?? none();
      add(line, sideOf(e, category["way"], byId));
      out.set(e.categoryId!, line);
    }
    return out;
  };
  const [now, then] = [sums(entries), sums(before)];
  const order = [...categories].sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0) || byName(String(a["name"]), String(b["name"])));
  const areas = AREAS.map((area): AreaSheet => {
    const mine = order.filter((c) => c["area"] === area && (now.has(String(c["id"])) || then.has(String(c["id"])))).map((c) => ({ id: String(c["id"]), name: str(c["name"]) ?? "", now: now.get(String(c["id"])) ?? none(), before: then.get(String(c["id"])) ?? none() }));
    const [all, past] = [none(), none()];
    for (const c of mine) {
      add(all, c.now);
      add(past, c.before);
    }
    return { area, in: all.in, out: all.out, before: past, categories: mine };
  });
  const [all, past] = [none(), none()];
  for (const a of areas) {
    add(all, a);
    add(past, a.before);
  }
  const between = betweenIn(categories);
  return {
    areas, now: all, before: past, result: all.in - all.out, resultBefore: past.in - past.out,
    underway: total(entries.filter((e) => e.sorted && e.categoryId !== null && between.has(e.categoryId))), nowhere: entries.filter((e) => !e.sorted || e.categoryId === null || !of.has(e.categoryId)),
  };
}

// ── the accounts on the last day ──
export interface AccountLine { account: Row; id: string; opening: number; entries: number; should: number; is: number | null; difference: number | null; note: string | null; row: Row | null }
/** What each account should hold by the book, what it holds by the statement or the count, and what lies between. */
export function accountLines(accounts: readonly Row[], balances: readonly Row[], entries: readonly Entry[], year: string): AccountLine[] {
  return accounts.map((account) => {
    const id = String(account["id"]);
    const row = balances.find((b) => idOf(b["year_id"]) === year && idOf(b["account_id"]) === id) ?? null;
    const opening = cents(row?.["opening"]);
    const moved = total(entries.filter((e) => e.accountId === id));
    const is = row === null || row["counted"] === null || row["counted"] === undefined || row["counted"] === "" ? null : cents(row["counted"]);
    return { account, id, opening, entries: moved, should: opening + moved, is, difference: is === null ? null : is - opening - moved, note: str(row?.["difference_note"]), row };
  }).filter((l) => yes(l.account["active"] ?? true) || l.opening !== 0 || l.entries !== 0 || l.row !== null);
}

// ── months ──
export const monthOf = (at: string): string => at.slice(0, 7);
export const lastOf = (month: string): string => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
/** The months of a year of the book, from its first day to its last. */
export function monthsOf(from: string, to: string): string[] {
  const out: string[] = [];
  for (let m = monthOf(from); m <= monthOf(to) && out.length < 36; m = monthOf(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)).toISOString())) out.push(m);
  return out;
}
/** The months a year is made with, each with its days. */
export const monthRows = (from: string, to: string): Row[] => monthsOf(from, to).map((name, i) => ({ n: i + 1, name, from_on: i === 0 ? from : `${name}-01`, to_on: name === monthOf(to) ? to : lastOf(name) }));
