/**
 * The made-up club: TSV Ahornfeld 1921 e.V., on Monday 1 March 2027 at 19:00. `club.ts` holds what everything stands on;
 * each part of the app adds its own rows (`office.ts`, `money.ts` …).
 *
 *   sampleWorld()   the club in memory, for a page on the sample
 *   fileWorld()     the same club as the file has it: without a word about the club itself
 *   buildSample()   the file an operator adds from Adminium, in the `adminium.sample/1` format
 *
 * Dates in the file count from that Monday, so a sample added on any day keeps each date's weekday. Every address is on
 * example.com, which Adminium never sends to.
 */
import { addDays, instantIn } from "../../i18n/format.ts";
import { TABLES } from "../../manifest/tables.ts";
import type { SamplePerson } from "../../staff/sample.ts";
import type { Row } from "../rows.ts";
import { fillsGap, takenOnce, type Rows } from "../worked.ts";
import { World } from "../world.ts";
import { bookRows } from "./book.ts";
import { clubRows } from "./club.ts";
import { CLOCK, daysTo, Link, Person, Sample, SAMPLE_ZONE, type Both, type Value } from "./maker.ts";
import { meetingsRows } from "./meetings.ts";
import { moneyLinks, moneyRows } from "./money.ts";
import { officeRows } from "./office.ts";
import { sportRows } from "./sport.ts";
import { TEAM } from "./team.ts";

export { SAMPLE_ZONE };
export { SAMPLE_FILE } from "./file.ts";
export const SAMPLE_FORMAT = "adminium.sample/1";
export const SAMPLE_MOMENT = Date.parse(instantIn(CLOCK.slice(0, 10), CLOCK.slice(11), SAMPLE_ZONE));
/** Who may be at the screen: the team, the board first. */
export const SAMPLE_PEOPLE: readonly SamplePerson[] = TEAM.map((p) => ({ id: p.key, name: p.name, email: p.email, roles: [p.role] }));

/** Tables in the order their rows can point at each other: whoever is named comes first. */
const ORDER = [
  "book_years", "book_months", "accounts", "categories", "year_balances", "auditors", "settings", "member_kinds", "departments", "department_staff", "groups", "group_staff", "training_slots", "closures", "offices", "fee_rules", "fee_bands",
  "people", "households", "household_people", "guardian_links", "consents", "certificate_notes", "applications", "application_people", "mandates", "members", "department_members", "group_members", "pickups", "notices", "proofs", "fee_exceptions",
  "trainings", "attendance", "training_guests", "duties", "duty_people", "hours", "meetings", "agenda_items", "meeting_people", "results", "minutes", "motions", "office_terms", "fee_runs", "fee_run_parts", "bills", "dues", "debit_files", "debit_lines", "bank_lines",
  "payments", "refunds", "reminder_rounds", "reminders", "donations", "receipts", "receipt_lines", "entries",
];
/** Two rows that point at each other: the file names the one that is written first, and this column stays open in it. */
const POINTS_AHEAD: readonly string[] = ["people.mandate_id", "dues.reminder_id"];
/** Days Adminium counts from another day the moment a row is written (the day of a payment, the end of a mandate). It takes made-up rows as they are, so they bring them along. */
function countedDays(s: Sample): void {
  const rowOf = new Map([...s.tables.values()].flatMap((list) => list.map(({ label, row }) => [label, row] as const)));
  for (const [ref, list] of s.tables) {
    const columns = TABLES.find((t) => t.ref === ref)!.columns;
    const valueOf = (row: Readonly<Record<string, Value | undefined>>, column: string): Value | undefined => {
      const copy = columns.find((c) => c.ref === column)?.rules?.["copy"] as { via: string; from: string } | undefined;
      const above = copy === undefined ? undefined : row[copy.via];
      return row[column] ?? (above instanceof Link ? rowOf.get(above.to)?.[copy!.from] : undefined);
    };
    for (const c of columns) {
      const counted = (c.rules?.["stamp"] as { set?: { addDays?: { date: string; days: number } } } | undefined)?.set?.addDays;
      if (counted !== undefined) for (const { label, row } of list) {
        const from = row[c.ref] === undefined ? valueOf(row, counted.date) : undefined;
        if (typeof from === "string") s.change(label, { [c.ref]: addDays(from.slice(0, 10), counted.days) });
      }
    }
  }
}
export function sampleRows(): Sample {
  const s = new Sample();
  for (const part of [clubRows, officeRows, moneyRows, moneyLinks, meetingsRows, bookRows, sportRows]) part(s);
  countedDays(s);
  for (const ref of s.tables.keys()) if (!ORDER.includes(ref)) throw new Error(`"${ref}" has no place in the order of the sample`);
  return s;
}
/**
 * The club as an operator adds it. Who the club is, its bank, its tax office, its rules and its book year are the owner's to say:
 * once they had changed one word in a row of the sample, Adminium would keep that row, with an account and a tax number nobody
 * has. So the file has no settings, and nothing in it that points at them.
 */
function fileRows(s = sampleRows()): Sample {
  s.tables.delete("settings");
  for (const { row } of s.tables.get("meetings")!) delete row["settings_id"];
  for (const { row } of s.tables.get("accounts")!) delete row["iban_last4"];
  for (const { row } of s.tables.get("receipts")!) {
    row["form"] = "letter";
    delete row["settings_id"];
    delete row["printed"];
  }
  return s;
}
const isBoth = (v: Value | undefined, json: boolean): v is readonly [string, string] => !json && Array.isArray(v) && v.length === 2 && typeof v[0] === "string";
const columnOf = (ref: string, column: string) => {
  const found = TABLES.find((t) => t.ref === ref)?.columns.find((c) => c.ref === column);
  if (found === undefined) throw new Error(`${ref} has no column "${column}"`);
  return found;
};

/** Within a year of the sample's own today. A day further off (a birthday, a mandate of 2019) stays the day it is, whenever the sample is added. */
const isNear = (at: string): boolean => Math.abs(daysTo(at.slice(0, 10))) <= 366;
/** Where a day of the sample falls: on itself, or moved to when somebody looks (the website's demo). `column`: which one, as `bills.due_on`. */
export type DayMove = (day: string, column: string) => string;
/** Every text the club wrote itself, in both its languages. */
export const textsOf = (s: Sample): Both[] => [...s.tables].flatMap(([ref, list]) => list.flatMap(({ row }) => Object.entries(row).flatMap(([key, v]) => (isBoth(v, columnOf(ref, key).type === "json") ? [v] : []))));
/** The rows as a screen reads them: keys as text, moments as instants, a typed text in one language, each day where `on` puts it. */
export function memoryRows(locale = "en-US", on: DayMove = (day) => day, s = sampleRows()): Rows {
  const ids = new Map([...s.tables].flatMap(([, list]) => list.map((r, i) => [r.label, String(i + 1)] as const)));
  const instant = (moment: string, column: string) => instantIn(on(moment.slice(0, 10), column), moment.slice(11, 16), SAMPLE_ZONE);
  const out: Rows = new Map();
  for (const ref of ORDER) {
    const list = s.tables.get(ref) ?? [];
    out.set(ref, list.map(({ label, row }): Row => {
      const made: Row = { id: ids.get(label), created_at: instant(CLOCK, `${ref}.created_at`) };
      for (const c of TABLES.find((t) => t.ref === ref)!.columns) if (c.role === undefined) made[c.ref] = fillsGap(c) || takenOnce(c) ? undefined : c.default === "now" ? made["created_at"] : (c.default ?? null);
      for (const [key, v] of Object.entries(row)) {
        const c = columnOf(ref, key);
        if (v === undefined || v === null) made[key] = null;
        else if (v instanceof Link) {
          const id = ids.get(v.to);
          if (id === undefined) throw new Error(`${ref}.${key} points at "${v.to}", which is not in the sample`);
          made[key] = id;
        } else if (v instanceof Person) made[key] = v.key;
        else if (isBoth(v, c.type === "json")) made[key] = v[locale.startsWith("de") ? 1 : 0];
        else made[key] = c.type === "timestamptz" ? instant(String(v), `${ref}.${key}`) : c.type === "date" ? on(String(v), `${ref}.${key}`) : v;
      }
      return made;
    }));
  }
  return out;
}
/** What Adminium has done by itself until this moment is done: the trainings of the weeks ahead, a mandate that ran out. */
export const fileWorld = (now = SAMPLE_MOMENT): World => sampleWorld(now, "en-US", fileRows());
export function sampleWorld(now = SAMPLE_MOMENT, locale = "en-US", s = sampleRows()): World {
  const world = new World(memoryRows(locale, undefined, s), { now, zone: SAMPLE_ZONE });
  world.tick();
  return world;
}

export interface SampleBundle {
  format: typeof SAMPLE_FORMAT;
  app: "clubs";
  weekAnchor: "mon";
  assets: Record<string, never>;
  tables: { ref: string; rows: Record<string, unknown>[] }[];
}
const labelled = (label: string): string => label.normalize("NFD").replace(/[^A-Za-z0-9:._-]/g, "-");
export function buildSample(): SampleBundle {
  const s = fileRows();
  const named = new Set([...s.tables.values()].flatMap((list) => list.flatMap(({ row }) => Object.values(row).flatMap((v) => (v instanceof Link ? [v.to] : [])))));
  const tables = ORDER.filter((ref) => s.tables.has(ref)).map((ref) => ({
    ref,
    rows: s.tables.get(ref)!.map(({ label, row }) => {
      const out: Record<string, unknown> = named.has(label) ? { "@label": labelled(label) } : {};
      for (const [key, v] of Object.entries(row)) {
        const c = columnOf(ref, key);
        if (POINTS_AHEAD.includes(`${ref}.${key}`)) continue;
        // A series without gaps gives its numbers itself: a made-up row takes none.
        if ((c.rules?.["sequence"] as { gapless?: boolean } | undefined)?.gapless === true) { out[key] = null; continue; }
        if (v === undefined || v === null || (v === c.default && c.type !== "bool")) continue;
        if (v instanceof Link) out[key] = { "@ref": labelled(v.to) };
        else if (v instanceof Person) out[key] = { "@person": v.key };
        else if (isBoth(v, c.type === "json")) out[key] = { "@t": { "en-US": v[0], "de-DE": v[1] } };
        else if (c.type === "timestamptz" && isNear(String(v))) out[key] = { "@day": daysTo(String(v).slice(0, 10)), "@week": true, "@time": String(v).slice(11, 16) };
        else if (c.type === "date") out[key] = isNear(String(v)) ? { "@day": daysTo(String(v)), "@week": true } : v;
        else out[key] = c.type === "timestamptz" ? instantIn(String(v).slice(0, 10), String(v).slice(11, 16), SAMPLE_ZONE) : v;
      }
      return out;
    }),
  }));
  return { format: SAMPLE_FORMAT, app: "clubs", weekAnchor: "mon", assets: {}, tables };
}
