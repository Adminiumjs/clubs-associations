/**
 * When the demo plays. A club lives by the calendar: its fees by the year, its book by the month, a notice to the last of
 * December. So the made-up club stays where it was written, on the first Monday of March, a few days before its general
 * meeting, and the year is the one in which that Monday is still to come for whoever looks.
 *
 * The rows were written for 2027. Whole years move what hangs on the calendar (birthdays, book years, offices); whole weeks
 * move the season's days, so a Tuesday's training stays on a Tuesday and no bank is asked on a Sunday. Between the two lie
 * at most six days.
 *
 * Demo build only.
 */
import type { Row } from "../data/rows.ts";
import type { DayMove } from "../data/sample/index.ts";
import { TODAY } from "../data/sample/maker.ts";
import type { Rows } from "../data/worked.ts";
import { addDays, dayIn, instantIn } from "../i18n/format.ts";
import { TABLES } from "../manifest/tables.ts";

const WRITTEN = Number(TODAY.slice(0, 4));
const weekday = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();
const firstMonday = (year: number): string => {
  const first = `${String(year)}-03-01`;
  return addDays(first, (8 - weekday(first)) % 7);
};
/** The Monday the club stands on for somebody who looks on this day. */
export function mondayFor(today: string): string {
  const year = Number(today.slice(0, 4));
  return firstMonday(year) >= today ? firstMonday(year) : firstMonday(year + 1);
}
/** Today, where the club is or where the visitor is, whichever is further on: no day of the demo is over for either. */
export function dayNow(zone: string, now = Date.now(), here = Intl.DateTimeFormat().resolvedOptions().timeZone): string {
  const moment = new Date(now).toISOString();
  return [dayIn(moment, zone), dayIn(moment, here)].sort()[1]!;
}
export const momentOn = (day: string, time: string, zone: string): number => Date.parse(instantIn(day, time, zone));

/** Days that hang on the calendar wherever they stand. */
const TURNS = ["01-01", "12-31", "03-31", "04-01"];
/** Columns that count in whole years from a birthday, a signature or an election. */
const YEARLY = /^(certificate_notes|proofs|book_years|book_months)\.(?!created_at)|^guardian_links\.(warn_on|of_age_on)$|^people\.born_on$/;
/** Puts the sample's days where they fall when the club stands on this Monday. */
export function moveTo(monday: string): DayMove {
  const years = Number(monday.slice(0, 4)) - WRITTEN;
  const days = Math.round((Date.parse(`${monday}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86_400_000);
  const byYear = (day: string): string => {
    const there = `${String(Number(day.slice(0, 4)) + years)}${day.slice(4)}`;
    return Number.isNaN(Date.parse(`${there}T00:00:00Z`)) || new Date(`${there}T00:00:00Z`).toISOString().slice(0, 10) !== there ? `${there.slice(0, 5)}02-28` : there;
  };
  return (day, column) => {
    const there = addDays(day, days);
    const turns = day < `${String(WRITTEN - 1)}-01-01` || TURNS.includes(day.slice(5)) || YEARLY.test(column) || Number(there.slice(0, 4)) !== Number(day.slice(0, 4)) + years;
    return turns ? byYear(day) : there;
  };
}

// ── days and years inside a text ──
const MONTHS = [["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"]] as const;
const [EN, DE] = MONTHS.map((names) => names.join("|"));
const DAY = new RegExp(`\\b(\\d{1,2})(\\.?) (${EN!}|${DE!}) (20\\d\\d)\\b|\\b(20\\d\\d-\\d\\d-\\d\\d)\\b|\\b(20[23]\\d)\\b`, "g");
/** "Fees 2027", "Fri 20 Mar 2026", "TSV-2027-1": each year and each day of the club's own texts, moved with the rest. */
export function rewriter(on: DayMove, column = ""): (text: string) => string {
  const year = (y: string): string => on(`${y}-01-01`, column).slice(0, 4);
  return (text) =>
    text.replace(DAY, (all, d: string | undefined, dot: string, month: string, y: string, iso: string | undefined, alone: string | undefined) => {
      if (iso !== undefined) return on(iso, column);
      if (alone !== undefined) return year(alone);
      const names = MONTHS.find((list) => (list as readonly string[]).includes(month))!;
      const there = on(`${y}-${String((names as readonly string[]).indexOf(month) + 1).padStart(2, "0")}-${d!.padStart(2, "0")}`, column);
      return d === undefined ? all : `${String(Number(there.slice(8)))}${dot} ${names[Number(there.slice(5, 7)) - 1]!} ${there.slice(0, 4)}`;
    });
}
/** Numbers that are a year of somebody's birth. */
const BORN = ["people.birth_year", "groups.born_from", "groups.born_to"];
/** Every text and every year in the rows, moved as their days were. */
export function moveTexts(rows: Rows, on: DayMove): void {
  const years = Number(on(`${String(WRITTEN)}-01-01`, "").slice(0, 4)) - WRITTEN;
  if (years === 0) return;
  for (const t of TABLES)
    for (const c of t.columns) {
      const born = BORN.includes(`${t.ref}.${c.ref}`);
      if (!born && c.type !== "text" && c.type !== "json") continue;
      const write = rewriter(on, `${t.ref}.${c.ref}`);
      const list: readonly Row[] = rows.get(t.ref) ?? [];
      for (const row of list) {
        const v = row[c.ref];
        if (born) row[c.ref] = v === null || v === undefined ? v : Number(v) + years;
        else if (typeof v === "string" && !/^(phone|trainer_phone|call_phone)$/.test(c.ref)) row[c.ref] = write(v);
        else if (typeof v === "object" && v !== null) row[c.ref] = JSON.parse(write(JSON.stringify(v))) as unknown;
      }
    }
}
