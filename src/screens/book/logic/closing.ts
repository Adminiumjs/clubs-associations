/** What has to be true before a month or a year is closed, each as a question with its answer; and what a closed month means for a day. */
import { str, yes, type Row } from "../../../data/rows.ts";
import { dayIn } from "../../../i18n/format.ts";
import { firstBelow, halves, lastOf, monthOf, monthsOf, type AccountLine, type Entry, type Half } from "./entries.ts";
import type { Beside, Missing } from "./missing.ts";

/** A month that is closed: on which day, and what the accounts held at its end, in words. Adminium takes nothing into it and lets nothing out. */
export interface Closing { on: string | null; held: string | null }
export const closings = (months: readonly Row[], zone: string): Map<string, Closing> => new Map(months.filter((m) => m["state"] === "closed").map((m) => [String(m["name"]), { on: str(m["closed_at"]) === null ? null : dayIn(String(m["closed_at"]), zone), held: str(m["held"]) }]));
/** The last day that is shut, or null while no month is closed. */
export const shutUntil = (closed: ReadonlyMap<string, Closing>): string | null => [...closed.keys()].sort().map(lastOf).at(-1) ?? null;
export const isShut = (day: string, until: string | null): boolean => until !== null && day <= until;

export interface MonthChecks {
  month: string;
  /** Its last day is behind us. */
  over: boolean;
  /** An earlier month with lines in it that is still open. */
  before: string | null;
  unsorted: Entry[];
  missing: Missing[];
  /** The bank's list was read past the last day; null where the club has no list. */
  listRead: boolean | null;
  bank: Beside | null;
  halves: Half[];
  below: { day: string; cents: number; account: string }[];
  /** All is right but the bank's list ends before the month does: it may simply have nothing more, and somebody has to say so. */
  quiet: boolean;
  ok: boolean;
}
export interface CheckInput {
  entries: readonly Entry[];
  openings: ReadonlyMap<string, number>;
  accounts: readonly Row[];
  between: ReadonlySet<string>;
  closed: ReadonlyMap<string, Closing>;
  missing: readonly Missing[];
  today: string;
  from: string;
  to: string;
  listUntil: string | null;
  /** The bank beside the book, for the days up to one. */
  beside: (until: string) => Beside | null;
}
export const belowIn = (accounts: readonly Row[], entries: readonly Entry[], openings: ReadonlyMap<string, number>): { day: string; cents: number; account: string }[] =>
  accounts.filter((a) => a["kind"] === "cash_box").flatMap((a) => {
    const found = firstBelow(entries, openings.get(String(a["id"])) ?? 0, String(a["id"]));
    return found === null ? [] : [{ ...found, account: String(a["id"]) }];
  });
export function monthChecks(month: string, at: CheckInput): MonthChecks {
  const last = lastOf(month);
  const until = at.entries.filter((e) => e.day <= last);
  const before = monthsOf(at.from, at.to).filter((m) => m < month && !at.closed.has(m)).find((m) => at.entries.some((e) => monthOf(e.day) === m)) ?? null;
  const bank = at.beside(last);
  const out = {
    month, over: at.today > last, before, unsorted: until.filter((e) => !e.sorted), missing: at.missing.filter((m) => m.day <= last), listRead: at.listUntil === null ? null : at.listUntil >= last, bank,
    halves: halves(until, at.between), below: belowIn(at.accounts, until, at.openings),
  };
  const all = out.over && out.before === null && out.unsorted.length === 0 && out.missing.length === 0 && (bank === null || bank.agrees) && out.halves.length === 0 && out.below.length === 0;
  return { ...out, ok: all && out.listRead !== false, quiet: all && out.listRead === false };
}

const [firstDay, lastDay] = [(y: Row): string => String(y["from_on"]).slice(0, 10), (y: Row): string => String(y["to_on"]).slice(0, 10)];
/** The year that begins the day after this one ends: it, and no later one, begins with what this one leaves. */
export const nextOf = (year: Row, years: readonly Row[]): Row | null => years.find((y) => firstDay(y) === yearAfter(year).from) ?? null;
/** The oldest year before this one that is not closed. */
export const stillOpen = (year: Row, years: readonly Row[]): Row | null => years.filter((y) => y["state"] !== "closed" && lastDay(y) < firstDay(year)).sort((a, b) => firstDay(a).localeCompare(firstDay(b)))[0] ?? null;

export interface YearChecks {
  /** The next year, and the day it was opened. */
  next: Row | null;
  /** A year before this one that is still open: it is closed first. */
  before: Row | null;
  unsorted: number;
  missing: Missing[];
  /** What this person may not read, and so cannot check. */
  unseen: boolean;
  wrongYear: Entry[];
  halves: Half[];
  below: { day: string; cents: number; account: string }[];
  /** Accounts nobody has typed the last day's balance of. */
  notCounted: AccountLine[];
  /** A difference without a line that says what it may have been. */
  unexplained: AccountLine[];
  over: boolean;
  ready: boolean;
}
export function yearChecks(year: Row, years: readonly Row[], entries: readonly Entry[], lines: readonly AccountLine[], more: { missing: readonly Missing[]; unseen: boolean; between: ReadonlySet<string>; accounts: readonly Row[]; openings: ReadonlyMap<string, number>; today: string }): YearChecks {
  const to = String(year["to_on"]).slice(0, 10);
  const out = {
    next: nextOf(year, years), before: stillOpen(year, years), unsorted: entries.filter((e) => !e.sorted).length, missing: [...more.missing], unseen: more.unseen, wrongYear: entries.filter((e) => !e.fits), halves: halves(entries, more.between), below: belowIn(more.accounts, entries, more.openings),
    notCounted: lines.filter((l) => l.is === null && yes(l.account["active"] ?? true)), unexplained: lines.filter((l) => l.difference !== null && l.difference !== 0 && l.note === null), over: more.today > to,
  };
  return { ...out, ready: out.over && out.next !== null && out.before === null && out.unsorted === 0 && out.missing.length === 0 && out.wrongYear.length === 0 && out.halves.length === 0 && out.below.length === 0 && out.notCounted.length === 0 && out.unexplained.length === 0 };
}
/** What the new year begins with in each account: what was really there on the last day, and only without a count what the book says. */
export const carriedOver = (lines: readonly AccountLine[]): { account: string; cents: number }[] => lines.map((l) => ({ account: l.id, cents: l.is ?? l.should }));
/** "2028" after "2027", "2027/28" after "2026/27": the name and the days of the year that follows. */
export function yearAfter(year: Row): { name: string; from: string; to: string } {
  const last = new Date(`${String(year["to_on"]).slice(0, 10)}T12:00:00Z`);
  const from = new Date(last.getTime() + 86_400_000);
  const to = new Date(Date.UTC(from.getUTCFullYear() + 1, from.getUTCMonth(), from.getUTCDate(), 12) - 86_400_000);
  const [a, b] = [from.getUTCFullYear(), to.getUTCFullYear()];
  return { name: a === b ? String(a) : `${String(a)}/${String(b).slice(2)}`, from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}
