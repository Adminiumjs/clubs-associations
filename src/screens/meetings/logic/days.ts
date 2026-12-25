/**
 * The last day on which a general meeting can be called, and the last day for motions. Counted back from the day of the
 * meeting by the club's own rules. A deadline counted backwards is never moved to a later day by a Sunday or a holiday; a
 * letter leaves and arrives only on days on which post is delivered, so it has to go earlier than a mail.
 */
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { addDays, easter } from "../../../sepa/days.ts";

export type InviteWay = "mail" | "post" | "both";
export interface Closure { from: string; to: string }
export interface CallRules {
  /** So many days between the invitation and the meeting. */
  days: number;
  /** Neither the day of the invitation nor the day of the meeting counts. */
  clear: boolean;
  /** The time runs from the day the invitation arrives; otherwise from the day it goes out. */
  arrives: boolean;
  /** How many days of delivery a letter takes. */
  postDays: number;
  /** Motions reach the board so many days before; null where the statutes say nothing. */
  motionDays: number | null;
  country: string;
  /** Holidays the club has written down itself, the ones of its own state among them. */
  holidays: readonly Closure[];
}
export const POST_DAYS = 3;

/** What the club's settings say. A club that has not said how it counts gets the careful way: whole days, from the arrival. */
export function callRules(club: Row, closures: readonly Row[] = []): CallRules {
  return {
    days: num(club["invite_days"]) ?? 14,
    clear: club["invite_whole_days"] === undefined || club["invite_whole_days"] === null ? true : yes(club["invite_whole_days"]),
    arrives: club["invite_counts"] !== "sent",
    postDays: num(club["post_days"]) ?? POST_DAYS,
    motionDays: num(club["motion_days"]),
    country: str(club["country"]) ?? "DE",
    // A hall shut for weeks is no holiday: only what is one, or a single day.
    holidays: closures.filter((c) => c["active"] !== false && c["active"] !== 0 && (idOf(c["holiday_id"]) !== null || String(c["from_on"]) === String(c["to_on"] ?? c["from_on"]))).map((c) => ({ from: String(c["from_on"]).slice(0, 10), to: String(c["to_on"] ?? c["from_on"]).slice(0, 10) })),
  };
}

/** Holidays in the whole of Germany; those of one state are the club's to write down. Other countries: the club's own list alone. */
export function isHoliday(day: string, rules: Pick<CallRules, "country" | "holidays">): boolean {
  if (rules.holidays.some((h) => h.from <= day && day <= h.to)) return true;
  if (rules.country !== "DE") return false;
  if (["01-01", "05-01", "10-03", "12-25", "12-26"].includes(day.slice(5))) return true;
  const sunday = easter(Number(day.slice(0, 4)));
  return [-2, 1, 39, 50].some((n) => addDays(sunday, n) === day);
}
const isSunday = (day: string): boolean => new Date(`${day}T00:00:00Z`).getUTCDay() === 0;
/** Letters are collected and delivered. */
export const isPostDay = (day: string, rules: Pick<CallRules, "country" | "holidays">): boolean => !isSunday(day) && !isHoliday(day, rules);

const back = (day: string, days: number, rules: CallRules): string => addDays(day, -(days + (rules.clear ? 1 : 0)));
/** The day a letter arrives that is posted on `day`. */
export function arrival(day: string, rules: CallRules): string {
  let at = day;
  for (let left = rules.postDays; left > 0; ) {
    at = addDays(at, 1);
    if (isPostDay(at, rules)) left -= 1;
  }
  return at;
}
/** The last day on which an invitation may go out, by its way. */
export function lastFor(way: "mail" | "post", meeting: string, rules: CallRules): string {
  const by = back(meeting, rules.days, rules);
  if (way === "mail") return by;
  let day = by;
  while (!isPostDay(day, rules) || (rules.arrives && arrival(day, rules) > by)) day = addDays(day, -1);
  return day;
}
export interface LastCall {
  mail: string | null;
  post: string | null;
  /** The earlier of the two: whoever keeps it keeps both. */
  last: string;
}
/** `ways`: how the club's members are told, so that one letter among two hundred mails is not forgotten. */
export function lastCall(meeting: string, rules: CallRules, ways: { mail: boolean; post: boolean }): LastCall {
  const mail = ways.mail || !ways.post ? lastFor("mail", meeting, rules) : null;
  const post = ways.post ? lastFor("post", meeting, rules) : null;
  return { mail, post, last: [mail, post].filter((d): d is string => d !== null).sort()[0]! };
}
export const lastForMotions = (meeting: string, rules: CallRules): string | null => (rules.motionDays === null ? null : back(meeting, rules.motionDays, rules));

/** The first later day that can still be called today: the same day of the week, and no holiday. */
export function nextDay(meeting: string, today: string, rules: CallRules, ways: { mail: boolean; post: boolean }): string {
  let day = meeting;
  // The careful way of counting never needs more than the days, the post and a run of holidays.
  for (let i = 0; i < 60; i += 1) {
    day = addDays(day, 7);
    if (!isHoliday(day, rules) && lastCall(day, rules, ways).last >= today) return day;
  }
  return day;
}
