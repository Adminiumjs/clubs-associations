/** One count of a cash box: what lay in it, less the fees that are lines of the book already, is what is new. */
import type { Entry } from "./entries.ts";

export interface Counted {
  /** What the box held before anything of that day's takings came into the book. */
  before: number;
  /** Fees paid into the box that day: each has its line. */
  fees: Entry[];
  paid: number;
  fresh: number;
  now: number;
  /** The count of that day, if there is one: a box is counted once a day. */
  done: Entry | null;
}
export function countOf(entries: readonly Entry[], box: string, day: string, counted: number, held: number): Counted {
  const mine = entries.filter((e) => e.accountId === box && e.day === day);
  const fees = mine.filter((e) => e.from?.link === "payment_id" || e.from?.link === "voided_id");
  const paid = fees.reduce((n, e) => n + e.cents, 0);
  return { before: held - paid, fees: fees.filter((e) => e.from?.link === "payment_id" && !fees.some((v) => v.from?.link === "voided_id" && v.from.id === e.from!.id)), paid, fresh: counted - paid, now: held + counted - paid, done: mine.find((e) => e.countDay === day) ?? null };
}
