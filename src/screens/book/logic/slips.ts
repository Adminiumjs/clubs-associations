/** Which lines ought to have a slip: money that went out by hand or by transfer, and each count of the cash box. */
import type { Row } from "../../../data/rows.ts";
import type { Entry } from "./entries.ts";
import { chargesIn } from "./guess.ts";

export function needsSlip(e: Entry, categories: readonly Row[], between: ReadonlySet<string>): boolean {
  if (e.from !== null || e.correctsId !== null || e.betweenKey !== null || e.cents === 0 || (e.categoryId !== null && between.has(e.categoryId))) return false;
  // The bank's own charge stands on the bank's statement: nobody gets a slip for it.
  if (e.categoryId !== null && e.categoryId === chargesIn(categories)) return false;
  return e.cents < 0 || e.countDay !== null;
}
