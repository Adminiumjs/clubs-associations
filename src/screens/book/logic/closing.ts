/** What has to be true before a month or a year is closed, each as a question with its answer; and what a closed month means for a day. */
import { yes, type Row } from "../../../data/rows.ts";
import { firstBelow, halves, lastOf, monthOf, monthsOf, total, type AccountLine, type Entry, type Half } from "./entries.ts";
import type { Beside, Missing } from "./missing.ts";

/**
 * A closed month is a line of the book itself: nought on the bank's account, counted on the month's last day, with what each
 * account held then in its words. There can be one a month, it has a number like every line, and it is shut with its year.
 */
export function closings(entries: readonly Entry[], main: string | null): Map<string, Entry> {
  const out = new Map<string, Entry>();
  if (main === null) return out;
  for (const e of entries) if (e.accountId === main && e.countDay !== null && e.cents === 0 && e.countDay === lastOf(monthOf(e.countDay))) out.set(monthOf(e.countDay), e);
  return out;
}
/** The last day that is shut, or null while no month is closed. */
export const shutUntil = (closed: ReadonlyMap<string, Entry>): string | null => [...closed.keys()].sort().map(lastOf).at(-1) ?? null;
export const isShut = (day: string, until: string | null): boolean => until !== null && day <= until;
/** Lines that came into a month after it was closed: the bank's list was read again, or a file was late. They are named, not hidden. */
export const cameLater = (entries: readonly Entry[], month: string, closing: Entry | undefined): Entry[] => (closing === undefined ? [] : entries.filter((e) => monthOf(e.day) === month && e.no > closing.no));

/** Lines that take each other back in every account: a shut month still holds what its closing line says. */
export const evenOut = (list: readonly Entry[]): boolean => [...new Set(list.map((e) => e.accountId))].every((a) => total(list.filter((e) => e.accountId === a)) === 0);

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
  closed: ReadonlyMap<string, Entry>;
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

export interface YearChecks {
  /** The next year, and the day it was opened. */
  next: Row | null;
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
  const next = [...years].sort((a, b) => String(a["from_on"]).localeCompare(String(b["from_on"]))).find((y) => String(y["from_on"]).slice(0, 10) > to && y["state"] !== "closed") ?? null;
  const out = {
    next, unsorted: entries.filter((e) => !e.sorted).length, missing: [...more.missing], unseen: more.unseen, wrongYear: entries.filter((e) => !e.fits), halves: halves(entries, more.between), below: belowIn(more.accounts, entries, more.openings),
    notCounted: lines.filter((l) => l.is === null && yes(l.account["active"] ?? true)), unexplained: lines.filter((l) => l.difference !== null && l.difference !== 0 && l.note === null), over: more.today > to,
  };
  return { ...out, ready: out.over && next !== null && out.unsorted === 0 && out.missing.length === 0 && out.wrongYear.length === 0 && out.halves.length === 0 && out.below.length === 0 && out.notCounted.length === 0 && out.unexplained.length === 0 };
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
