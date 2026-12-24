/**
 * Bank days. Debits move on the days the euro banks settle: not on Saturdays and Sundays, 1 January, Good Friday, Easter
 * Monday, 1 May, 25 and 26 December. Days are plain texts, "2027-03-15", so no clock or time zone can move them.
 */

const DAY = 86_400_000;

function numberOf(day: string): number {
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : Number.NaN;
  if (Number.isNaN(at) || new Date(at).toISOString().slice(0, 10) !== day) throw new RangeError("not a day");
  return at / DAY;
}
const dayOf = (number: number): string => new Date(number * DAY).toISOString().slice(0, 10);

/** True for a day that exists, written "2027-02-28". */
export function isDay(text: unknown): text is string {
  if (typeof text !== "string") return false;
  try {
    numberOf(text);
    return true;
  } catch {
    return false;
  }
}

export const addDays = (day: string, days: number): string => dayOf(numberOf(day) + days);

/** Days from one day to a later one; below zero when `to` is earlier. */
export const daysBetween = (from: string, to: string): number => numberOf(to) - numberOf(from);

/** Months later; the 31st becomes the last day of a shorter month. */
export function addMonths(day: string, months: number): string {
  const at = new Date(numberOf(day) * DAY);
  const first = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(at.getUTCDate(), last));
  return first.toISOString().slice(0, 10);
}

/** Easter Sunday in the Gregorian calendar (Meeus, Jones and Butcher). */
export function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const h = (19 * a + b - d - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const all = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(all / 31)).padStart(2, "0")}-${String((all % 31) + 1).padStart(2, "0")}`;
}

export function isBankDay(day: string): boolean {
  const number = numberOf(day);
  const weekday = new Date(number * DAY).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  if (["01-01", "05-01", "12-25", "12-26"].includes(day.slice(5))) return false;
  const sunday = numberOf(easter(Number(day.slice(0, 4))));
  return number !== sunday - 2 && number !== sunday + 1;
}

/** The day itself when the banks work, else the next one they do. */
export function bankDayFrom(day: string): string {
  let at = day;
  while (!isBankDay(at)) at = addDays(at, 1);
  return at;
}

/** So many bank days later, or earlier with a number below zero. */
export function addBankDays(day: string, days: number): string {
  let at = day;
  for (let left = Math.abs(days); left > 0; ) {
    at = addDays(at, Math.sign(days));
    if (isBankDay(at)) left -= 1;
  }
  return at;
}

/** The shortest time between the last notice mail and the debit. */
export const NOTICE_DAYS = 14;
/** What a run proposes: a week to object before there is a file. */
export const USUAL_NOTICE_DAYS = 21;
/** A bank may send back a file that comes earlier than this before the due date. */
export const FILE_DAYS_BEFORE = 14;
/** Banks ask for one or two bank days; one more is kept for a file that has to be made again. */
export const BANK_DAYS_BEFORE = 3;

/** The earliest due date after a notice of that day; always a bank day. */
export const dueAfterNotice = (noticeOn: string, days: number = USUAL_NOTICE_DAYS): string =>
  bankDayFrom(addDays(noticeOn, Math.max(days, NOTICE_DAYS)));

export interface FileDays {
  /** the first day the bank takes the file */
  from: string;
  /** two bank days before the last: time for a reminder */
  lastCall: string;
  /** the last day to upload it */
  until: string;
}

export function fileDays(dueOn: string): FileDays {
  const until = addBankDays(dueOn, -BANK_DAYS_BEFORE);
  return { from: addDays(dueOn, -FILE_DAYS_BEFORE), lastCall: addBankDays(until, -2), until };
}

export type FileMoment = "too-early" | "open" | "last-call" | "too-late";

export function fileMoment(dueOn: string, today: string): FileMoment {
  const { from, lastCall, until } = fileDays(dueOn);
  if (today < from) return "too-early";
  if (today > until) return "too-late";
  return today >= lastCall ? "last-call" : "open";
}

/** The next due date that still works: enough notice, and enough bank days left to upload. */
export function nextDue(today: string, lastNoticeOn: string): string {
  const noticed = dueAfterNotice(lastNoticeOn, NOTICE_DAYS);
  const reachable = addBankDays(bankDayFrom(today), BANK_DAYS_BEFORE);
  return noticed > reachable ? noticed : reachable;
}

/** A mandate ends when it wasn't used for 36 months; counted here as 1,095 days, never a day too long. */
export const mandateLapsesOn = (lastUsedOrSignedOn: string): string => addDays(lastUsedOrSignedOn, 1095);

export function mandateOn(lastUsedOrSignedOn: string, dueOn: string): "good" | "ends-soon" | "lapsed" {
  const over = mandateLapsesOn(lastUsedOrSignedOn);
  if (dueOn >= over) return "lapsed";
  return addMonths(dueOn, 3) >= over ? "ends-soon" : "good";
}

/** Until when a booked debit can still come back. */
export const canComeBackUntil = (dueOn: string): { withoutReason: string; withoutMandate: string } => ({
  withoutReason: addDays(dueOn, 56),
  withoutMandate: addMonths(dueOn, 13),
});
