/** Helping: what the season asks of somebody, what they have done, where people are wanted, and putting hours down. */
import { portion, spanOf, termAt, toCents } from "../../fees/index.ts";
import { idOf, num, type Row } from "../rows.ts";
import { dayOf, today, type Someone } from "./people.ts";
import { isRefusal, type PublicPort } from "./port.ts";

export interface Season {
  /** As the club's sheet names it: `2027`. */
  name: string;
  from: string;
  to: string;
}
export function seasonAt(port: PublicPort, day = today(port)): Season {
  const starts = num(port.company()["year_starts_month"]) ?? 1;
  const name = termAt("year", day, starts);
  return { name, ...spanOf(name, starts)! };
}
export interface HoursOf {
  who: Someone;
  /** Confirmed, in minutes. */
  done: number;
  /** Still to do; null where nobody counts this person's hours. */
  open: number | null;
  /** This season's, the latest first. */
  rows: Row[];
}
export interface Duty {
  row: Row;
  id: string;
  /** How many are still wanted. */
  left: number;
  /** Members this page speaks for who are on the list. */
  coming: string[];
  /** Whom the club asked by name: only the club can put them on the list then. */
  asked: string[];
}
export interface Helping {
  season: Season;
  people: HoursOf[];
  duties: Duty[];
  /** What a missing hour costs, in cents; null where the club counts no hours. */
  hour: number | null;
}
/** What so many missing minutes cost. */
export const costOf = (minutes: number, hour: number): number => portion(hour, Math.max(0, minutes), 60);

export async function readHelping(port: PublicPort, people: readonly Someone[]): Promise<Helping> {
  const day = today(port);
  const season = seasonAt(port, day);
  const [rules, wanted, each] = await Promise.all([
    port.rows("fees"), port.rows("duties"),
    Promise.all(people.map(async (who) => ({ who, hours: await port.rows("hours", { child: who.child }), on: await port.rows("helping", { child: who.child }) }))),
  ]);
  const rule = rules.find((r) => r["for_what"] === "hours" && dayOf(r["from_on"])! <= day && (dayOf(r["to_on"]) === null || dayOf(r["to_on"])! >= day));
  return {
    season,
    hour: rule === undefined ? null : toCents(Number(rule["amount"]).toFixed(2)),
    people: each.map(({ who, hours }) => {
      const mine = hours.filter((h) => dayOf(h["day"])! >= season.from && dayOf(h["day"])! <= season.to).sort((a, b) => String(b["day"]).localeCompare(String(a["day"])) || Number(b["id"]) - Number(a["id"]));
      return { who, rows: mine, open: rule === undefined ? null : num(who.member["hours_open"]), done: mine.filter((h) => h["state"] === "confirmed").reduce((n, h) => n + (num(h["minutes"]) ?? 0), 0) };
    }),
    duties: wanted
      .filter((d) => dayOf(d["day"])! >= day)
      .sort((a, b) => String(a["day"]).localeCompare(String(b["day"])) || String(a["starts_at"] ?? "").localeCompare(String(b["starts_at"] ?? "")))
      .map((row) => ({ row, on: (...states: string[]) => each.flatMap(({ who, on }) => (on.some((h) => idOf(h["duty_id"]) === idOf(row["id"]) && states.includes(String(h["state"]))) ? [String(who.member["id"])] : [])) }))
      .map(({ row, on }) => ({
        row, id: String(row["id"]), left: Math.max(0, (num(row["people_wanted"]) ?? 1) - (num(row["coming"]) ?? 0)),
        coming: on("coming", "done"), asked: on("asked"),
      })),
  };
}
/** "I'll do that." Said twice, it is said once. */
export async function help(port: PublicPort, who: Someone, duty: string): Promise<void> {
  const there = async () => (await port.rows("helping", { child: who.child })).some((h) => idOf(h["duty_id"]) === duty && idOf(h["member_id"]) === idOf(who.member["id"]) && ["coming", "done"].includes(String(h["state"])));
  try {
    await port.make("helping", { duty_id: duty, member_id: who.member["id"], state: "coming" }, { child: who.child });
  } catch (error) {
    if (!isRefusal(error) || !(await there())) throw error;
  }
}
export interface Work { what: string; day: string; minutes: number; department: string | null }
export type WorkFault = "what" | "day" | "minutes";
export function workFaults(work: Work, day: string): WorkFault[] {
  const out: WorkFault[] = [];
  if (work.what.trim() === "") out.push("what");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(work.day) || work.day > day) out.push("day");
  if (!Number.isInteger(work.minutes) || work.minutes < 1 || work.minutes > 1_440) out.push("minutes");
  return out;
}
export const putDown = (port: PublicPort, who: Someone, work: Work): Promise<Row> =>
  port.make("hours", { member_id: who.member["id"], season: seasonAt(port, work.day).name, day: work.day, minutes: work.minutes, what: work.what.trim(), ...(work.department === null ? {} : { department_id: work.department }) }, { child: who.child });
