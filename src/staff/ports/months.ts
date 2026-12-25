/** The months of a book year: one row each, which Adminium holds every line of that month to once it is closed. */
import { idOf, num, type Row } from "../../data/rows.ts";
import { monthRows } from "../../screens/book/logic/entries.ts";
import type { StaffPort } from "../port.ts";

const daysOf = (year: Row): Row[] => monthRows(String(year["from_on"]).slice(0, 10), String(year["to_on"]).slice(0, 10));
export const hasAll = (year: Row, months: readonly Row[]): boolean => months.length >= daysOf(year).length;
/** One after the other: no month may lie over another, so Adminium looks at each before it takes the next. What is there already stays. */
export async function makeMonths(port: StaffPort, year: Row): Promise<void> {
  const mine = { where: [{ column: "year_id", op: "eq" as const, value: year["id"] }] };
  const there = async () => new Set((await port.rows("book_months", mine)).map((m) => m["name"]));
  const names = await there();
  for (const m of daysOf(year)) {
    if (names.has(m["name"])) continue;
    try {
      await port.save("book_months", { year_id: year["id"], ...m });
    } catch (error) {
      // Somebody else is making the same months.
      if (!(await there()).has(m["name"])) throw error;
    }
  }
  // Adminium looks for a line's month when its year is written: lines that were there before the months get theirs now.
  for (const e of await port.rows("entries", mine)) if (idOf(e["month_id"]) === null && (num(e["day_fits"]) ?? 1) !== 0) await port.update("entries", String(e["id"]), { year_id: year["id"] });
}
/** A book year and its months, whoever begins it. */
export async function makeYear(port: StaffPort, name: string, from: string, to: string): Promise<Row> {
  const year = await port.save("book_years", { name, from_on: from, to_on: to });
  await makeMonths(port, { ...year, from_on: from, to_on: to });
  return year;
}
