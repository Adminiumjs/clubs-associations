/** The cash book: sorting its lines, showing a year to the auditors and closing it; gifts and their receipts. Its screens read and save through here. */
import { yes, type Row } from "../../data/rows.ts";
import { newKey, type StaffPort } from "../port.ts";

export const lines = (port: StaffPort, year: string): Promise<Row[]> => port.rows("entries", { where: [{ column: "year_id", op: "eq", value: year }], order: "day.asc" });
export const toSort = async (port: StaffPort, year: string): Promise<Row[]> => (await lines(port, year)).filter((e) => !yes(e["sorted"]));
/** A line has its place: its category, unless the one it came with is right. */
export const sort = (port: StaffPort, line: string, category?: string): Promise<Row> => port.update("entries", line, { ...(category === undefined ? {} : { category_id: category }), sorted: true });
export const toAuditors = (port: StaffPort, year: string): Promise<Row> => port.update("book_years", year, { state: "checking" });
/** For good: Adminium takes it only from the board, and only with every line sorted and in its own year. */
export const close = (port: StaffPort, year: string): Promise<Row> => port.update("book_years", year, { state: "closed" });

/** A receipt for some gifts of one person: written with its lines, then issued, and shut from that moment. */
export async function issue(port: StaffPort, receipt: Row, gifts: readonly string[]): Promise<Row> {
  const made = await port.save("receipts", receipt, { children: { receipt_lines: gifts.map((g) => ({ donation_id: g })) }, clientKey: newKey() });
  return port.update("receipts", String(made["id"]), { state: "issued" });
}
/** Taken back, with its reason; its gifts can stand on a new one. */
export async function withdraw(port: StaffPort, receipt: string, reason: string): Promise<void> {
  await port.update("receipts", receipt, { state: "withdrawn", reason });
  for (const line of await port.rows("receipt_lines", { where: [{ column: "receipt_id", op: "eq", value: receipt }] })) await port.update("receipt_lines", String(line["id"]), { donation_id: null });
}
