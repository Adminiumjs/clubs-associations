/**
 * The hours somebody helped, and what is still open.
 *
 * What a season asks is the fee sheet's to say, so it is worked out there and nowhere else: the part of a year of whoever
 * joined late, the ages that owe nothing, the exceptions the board wrote down. Here stand the steps before and after: what a
 * day of helpers is worth, which season a day belongs to, and what is put down twice.
 */
import { spanOf, termAt, workOut, type Day, type FeeInput, type Span } from "../fees/index.ts";

/** The season a day belongs to, by the month the club's year starts in: work on 31 December never counts for the year after. */
export const seasonOf = (day: Day, startsMonth: number): string => termAt("year", day, startsMonth);
export const daysOf = (season: string, startsMonth: number): Span => spanOf(season, startsMonth)!;

export interface Shift { id: string; title: string; day: Day; startsAt?: string | null; endsAt?: string | null; departmentId?: string | null }
export interface Helper { id: string; memberId: string; personId: string; here: boolean }
export interface HoursRow { id: string; memberId: string; day: Day; minutes: number; state: string; dutyId?: string | null; departmentId?: string | null }
/** From start to end, also over midnight; a shift without times is worth nothing until somebody says how long it was. */
export function minutesOf(shift: Pick<Shift, "startsAt" | "endsAt">): number | null {
  if (!shift.startsAt || !shift.endsAt) return null;
  const minutes = Math.round((Date.parse(shift.endsAt) - Date.parse(shift.startsAt)) / 60_000);
  return minutes > 0 && minutes <= 1_440 ? minutes : null;
}

export interface ToWrite { memberId: string; personId: string; dutyId: string; departmentId: string | null; day: Day; season: string; minutes: number; what: string }
/** What a shift puts on each helper's page. Whoever has their hours of this shift already is left out, so a second press adds nothing. */
export function hoursOfShift(shift: Shift, helpers: readonly Helper[], there: readonly HoursRow[], startsMonth: number, minutes = minutesOf(shift)): ToWrite[] {
  if (minutes === null) return [];
  const has = new Set(there.filter((h) => h.dutyId === shift.id && h.state !== "refused").map((h) => h.memberId));
  const seen = new Set<string>();
  return helpers.flatMap((h) => {
    if (!h.here || has.has(h.memberId) || seen.has(h.memberId)) return [];
    seen.add(h.memberId);
    return [{ memberId: h.memberId, personId: h.personId, dutyId: shift.id, departmentId: shift.departmentId ?? null, day: shift.day, season: seasonOf(shift.day, startsMonth), minutes, what: shift.title }];
  });
}
/** Hours a member put down for a day on which hours of theirs count already: most likely the same work, said by two. */
export const twice = <R extends HoursRow>(note: R, all: readonly R[]): R[] => all.filter((h) => h.id !== note.id && h.memberId === note.memberId && h.day === note.day && h.state === "confirmed");

export interface Owes { memberId: string; owed: number; done: number; open: number }
/** What each member still owes for a season, in minutes. Whoever is not in it owes no hours at all: too young, too old, of a kind that pays nothing, or let off. */
export function owing(input: Omit<FeeInput, "run" | "charges" | "last" | "answers">, season: string): Map<string, Owes> {
  const { hours } = workOut({ ...input, charges: [], run: { term: season, hours: season, fees: false, dueOn: daysOf(season, input.club.yearStartsMonth).to } });
  const out = new Map<string, Owes>();
  for (const h of hours) {
    // Hours are open and cost nothing: the board has let this member off them.
    if (h.missing > 0 && h.amount === 0) continue;
    const was = out.get(h.memberId) ?? { memberId: h.memberId, owed: 0, done: 0, open: 0 };
    out.set(h.memberId, { memberId: h.memberId, owed: was.owed + h.owed, done: was.done + h.done, open: was.open + h.missing });
  }
  return out;
}
/** Which members' pages say something else by now: what is to be written, the same number together. */
export function outOfDate(owes: ReadonlyMap<string, Owes>, members: readonly { id: string; open: number | null }[]): Map<number | null, string[]> {
  const out = new Map<number | null, string[]>();
  for (const m of members) {
    const open = owes.get(m.id)?.open ?? null;
    if (open !== m.open) out.set(open, [...(out.get(open) ?? []), m.id]);
  }
  return out;
}
/** 90 → 1.5: hours as people say them. */
export const inHours = (minutes: number): number => Math.round((minutes / 60) * 100) / 100;
