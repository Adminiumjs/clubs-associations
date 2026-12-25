/** Lines of the book for the tests, with only what a case is about. */
import type { Entry } from "./entries.ts";

let no = 0;
export const line = (day: string, cents: number, more: Partial<Entry> = {}): Entry => {
  no += 1;
  return { id: String(no), no, yearId: "y", accountId: "bank", categoryId: "fees", day, fits: true, cents, text: null, photo: null, sorted: true, countDay: null, correctsId: null, betweenKey: null, bankLineId: null, from: null, createdAt: `${day}T12:00:00Z`, ...more };
};
