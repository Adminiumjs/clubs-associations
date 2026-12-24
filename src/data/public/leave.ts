/** Giving notice. No reason is asked. */
import { idOf, type Row } from "../rows.ts";
import { dayOf, today, type Someone } from "./people.ts";
import type { PublicPort } from "./port.ts";

/** The notice that stands for somebody: one that was taken back is none. */
export async function noticeOf(port: PublicPort, one: Someone): Promise<Row | null> {
  const all = await port.rows("notices", { child: one.child });
  return all.filter((n) => idOf(n["member_id"]) === idOf(one.member["id"]) && n["state"] !== "withdrawn").at(-1) ?? null;
}
/** Gives notice. Sent again after an answer that got lost, it finds the one that is there. */
export async function giveNotice(port: PublicPort, one: Someone, day: string): Promise<Row> {
  const there = await noticeOf(port, one);
  if (there !== null) return there;
  return port.make("notices", { member_id: one.member["id"], received_on: today(port), from_whom: one.child === null ? "member" : "guardian", wanted_on: day, last_day: day }, { child: one.child });
}
export const lastDayOf = (notice: Row): string => dayOf(notice["last_day"]) ?? "";
