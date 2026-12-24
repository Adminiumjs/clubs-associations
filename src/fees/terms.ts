import { firstOf, lastOf, monthOf, type Day } from "./days.ts";
import type { Every } from "./types.ts";

/** First and last day, both counted in. */
export interface Span { from: Day; to: Day }

const MONTHS: Record<Exclude<Every, "once">, number> = { year: 12, half: 6, quarter: 3, month: 1 };
export const monthsOf = (every: Every): number => (every === "once" ? 1 : MONTHS[every]);

const cache = new Map<string, Span | null>();

/**
 * The days a term stands for; null for `once`. A club's year is named after the year it starts in: with a start in July,
 * `2027` runs from July 2027 to June 2028, `2027-Q3` is January to March 2028. A month is the month of the calendar.
 */
export function spanOf(term: string, startMonth: number): Span | null {
  const name = `${startMonth}/${term}`;
  const known = cache.get(name);
  if (known !== undefined) return known;
  if (cache.size > 5_000) cache.clear();
  const span = readTerm(term, startMonth);
  cache.set(name, span);
  return span;
}

function readTerm(term: string, startMonth: number): Span | null {
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) throw new RangeError(`no month: ${startMonth}`);
  if (term === "once") return null;
  const found = /^(\d{4})(?:-(?:H([12])|Q([1-4])|(0[1-9]|1[0-2])))?$/.exec(term);
  if (!found) throw new RangeError(`no term: ${term}`);
  const year = Number(found[1]);
  if (found[4]) return { from: firstOf(year * 12 + Number(found[4]) - 1), to: lastOf(year * 12 + Number(found[4]) - 1) };
  const start = year * 12 + startMonth - 1;
  const [first, length] = found[2] ? [start + (Number(found[2]) - 1) * 6, 6] : found[3] ? [start + (Number(found[3]) - 1) * 3, 3] : [start, 12];
  return { from: firstOf(first), to: lastOf(first + length - 1) };
}

/** The term of a rhythm that a day lies in. */
export function termAt(every: Every, day: Day, startMonth: number): string {
  if (every === "once") return "once";
  if (every === "month") return day.slice(0, 7);
  const since = monthOf(day) - (startMonth - 1);
  const year = String(Math.floor(since / 12)).padStart(4, "0");
  if (every === "year") return year;
  return every === "half" ? `${year}-H${Math.floor((since % 12) / 6) + 1}` : `${year}-Q${Math.floor((since % 12) / 3) + 1}`;
}

/** All terms of a rhythm that touch a span, in order. */
export function termsIn(every: Exclude<Every, "once">, span: Span, startMonth: number): string[] {
  const terms: string[] = [];
  let day = span.from;
  while (day <= span.to) {
    const term = termAt(every, day, startMonth);
    terms.push(term);
    day = firstOf(monthOf(spanOf(term, startMonth)!.to) + 1);
  }
  return terms;
}

export const overlaps = (a: Span, b: Span): boolean => a.from <= b.to && b.from <= a.to;

/** Do two terms of one fee share a day? `once` shares its time only with `once`. */
export function termsOverlap(a: string, b: string, startMonth: number): boolean {
  if (a === "once" || b === "once") return a === b;
  return overlaps(spanOf(a, startMonth)!, spanOf(b, startMonth)!);
}

export const LONGEST_KEY = 80;

/** What can be billed only once: a member, a fee by its lasting code, and the term of the fee's own rhythm. */
export function chargeKey(memberId: string, code: string, term: string): string {
  const key = `m${memberId}/${code}/${term}`;
  if (memberId === "" || memberId.includes("/") || code === "" || code.includes("/")) throw new RangeError(`no charge key: ${key}`);
  if (key.length > LONGEST_KEY) throw new RangeError(`charge key too long: ${key}`);
  return key;
}

export function readChargeKey(key: string): { memberId: string; code: string; term: string } | null {
  const found = /^m([^/]+)\/([^/]+)\/([^/]+)$/.exec(key);
  return found ? { memberId: found[1]!, code: found[2]!, term: found[3]! } : null;
}
