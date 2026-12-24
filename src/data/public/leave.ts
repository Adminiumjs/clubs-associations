/** Giving notice: the last day by the club's own rule, and the notice itself. No reason is asked. */
import { addMonths } from "../../sepa/days.ts";
import { spanOf, termAt } from "../../fees/index.ts";
import { idOf, num, yes, type Row } from "../rows.ts";
import { dayOf, today, type Someone } from "./people.ts";
import type { PublicPort } from "./port.ts";

export interface NoticeRule {
  months: number;
  onlyAtYearEnd: boolean;
  /** The month the club's year begins in, 1 to 12. */
  yearStarts: number;
}
export const noticeRule = (club: Row): NoticeRule => ({ months: num(club["notice_months"]) ?? 3, onlyAtYearEnd: club["only_at_year_end"] == null || yes(club["only_at_year_end"]), yearStarts: num(club["year_starts_month"]) ?? 1 });
export interface LastDay {
  day: string;
  /** This year's end was to be had until this day, and that is over. */
  missed: { end: string; by: string } | null;
}
const yearEnd = (day: string, starts: number): string => spanOf(termAt("year", day, starts), starts)!.to;
const dayAfter = (day: string, by = 1): string => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
/** Until when a notice has to come in for an end: whole months lie between, so three months to 30 June is 31 March, not the 30th. */
const inTime = (end: string, months: number): string => dayAfter(addMonths(dayAfter(end), -months), -1);
/** The last day of a notice that comes in on `on`. */
export function lastDay(on: string, rule: NoticeRule): LastDay {
  if (!rule.onlyAtYearEnd) return { day: addMonths(on, rule.months), missed: null };
  const first = yearEnd(on, rule.yearStarts);
  let end = first;
  while (inTime(end, rule.months) < on) end = yearEnd(dayAfter(end), rule.yearStarts);
  return { day: end, missed: end === first ? null : { end: first, by: inTime(first, rule.months) } };
}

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
