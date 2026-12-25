/**
 * The demo's one club: the made-up one in memory, on the Monday to come, with its clock. The treasurer, the secretary, the
 * trainer and the members all look at the same rows, so what one does the others see.
 *
 * Its rules are the sample's, and those are the manifest's. Nothing here decides who may do what.
 *
 * Demo build only.
 */
import { idOf, str, type Row } from "../data/rows.ts";
import { memoryRows, SAMPLE_ZONE, sampleRows, textsOf, type DayMove } from "../data/sample/index.ts";
import { CLOCK, type Both } from "../data/sample/maker.ts";
import type { Rows } from "../data/worked.ts";
import { World, type Children, type Who } from "../data/world.ts";
import { addDays } from "../i18n/format.ts";
import { dayNow, momentOn, mondayFor, moveTexts, moveTo, rewriter } from "./calendar.ts";
import { addSlips } from "./slips.ts";
import { clubWord } from "./words.ts";

/** March: the fees are in and the general meeting is ahead. January: nobody has been billed yet. */
export type Season = "march" | "january";
const START: Record<Season, string> = { march: CLOCK, january: "2027-01-18 19:00" };
const STANDS_AFTER = 15 * 60_000;

/** The same club six weeks earlier: what happened after that Monday has not happened. */
function backToJanuary(rows: Rows, on: DayMove): void {
  const drop = (ref: string, gone: (row: Row) => boolean = () => true): Set<string> => {
    const list = rows.get(ref)!;
    const out = new Set(list.filter(gone).map((r) => String(r["id"])));
    rows.set(ref, list.filter((r) => !out.has(String(r["id"]))));
    return out;
  };
  const since = on("2027-01-01", "");
  const hours = rows.get("hours")!.filter((h) => h["state"] === "confirmed");
  for (const ref of ["fee_run_parts", "debit_lines", "payments", "bank_lines", "debit_files", "receipt_lines", "receipts", "attendance", "training_guests", "trainings", "application_people", "applications", "notices", "motions", "hours"]) drop(ref);
  const runs = drop("fee_runs");
  const bills = drop("bills", (b) => runs.has(String(idOf(b["run_id"]))));
  drop("dues", (d) => bills.has(String(idOf(d["bill_id"]))));
  drop("entries", (e) => String(e["day"]) >= since);
  drop("donations", (g) => String(g["day"]) >= since);
  drop("auditors", (a) => String(a["from_on"]) >= since);
  // Whoever told a new account in February still has the old one.
  const told = drop("mandates", (m) => String(m["signed_on"]) >= since);
  const [before, twoMonths] = [on("2026-02-16", ""), (days: number) => addDays(on("2026-02-16", ""), days)];
  for (const m of rows.get("mandates")!) Object.assign(m, { state: "active", over_on: null, last_used_on: before, lapses_on: twoMonths(1_095), warn_on: twoMonths(1_035) });
  for (const p of rows.get("people")!) {
    if (told.has(String(idOf(p["mandate_id"])))) p["mandate_id"] = rows.get("mandates")!.find((m) => idOf(m["payer_id"]) === String(p["id"]))!["id"];
    p["bounced_at"] = null;
  }
  for (const h of hours) {
    const member = rows.get("members")!.find((m) => String(m["id"]) === idOf(h["member_id"]))!;
    member["hours_open"] = Number(member["hours_open"] ?? 0) + Number(h["minutes"]);
  }
  for (const a of rows.get("accounts")!) if (str(a["list_until"]) !== null) a["list_until"] = on("2026-12-31", "");
}

export class DemoClub extends World {
  /** The Monday it plays on in March. */
  readonly day: string;
  readonly season: Season;
  /** Puts a day of the sample where it falls now. */
  readonly on: DayMove;
  /** No line from the trainer's phone: what is read is there, what is written does not leave. */
  noSignal = false;
  /** When the clock was last set: it runs on for a while from there. */
  private opened: number | undefined;
  private locale: string;
  private readonly texts: readonly Both[];
  private readonly write: (text: string) => string;
  /** Told after every save, whoever made it. */
  onSaved: () => void = () => undefined;

  constructor(locale: string, { today = dayNow(SAMPLE_ZONE), season = "march" }: { today?: string | undefined; season?: Season } = {}) {
    // The January before that March must still be to come as well.
    let day = mondayFor(today);
    const starts = (monday: string): string => moveTo(monday)(START[season].slice(0, 10), "");
    if (starts(day) < today) day = mondayFor(addDays(day, 1));
    const on = moveTo(day);
    const sample = sampleRows();
    const rows = memoryRows("en-US", on, sample);
    // A row put together column by column is slow to read and to copy; read back from its text it is not.
    for (const list of rows.values()) list.splice(0, list.length, ...(JSON.parse(JSON.stringify(list)) as Row[]));
    addSlips(rows);
    moveTexts(rows, on);
    if (season === "january") backToJanuary(rows, on);
    // Mila stays at home tomorrow: here it is the visitor who tells the trainer.
    rows.set("attendance", rows.get("attendance")!.filter((a) => a["said_by"] !== "member"));
    const now = momentOn(on(START[season].slice(0, 10), ""), START[season].slice(11), SAMPLE_ZONE);
    // Rows without a day of their own were written the moment the club was set up, which is over by now.
    for (const list of rows.values()) for (const row of list) if (typeof row["created_at"] === "string" && Date.parse(row["created_at"]) > now) row["created_at"] = new Date(now - 3_600_000).toISOString();
    super(rows, { now, zone: SAMPLE_ZONE });
    [this.day, this.season, this.on, this.opened, this.locale] = [day, season, on, now, "en-US"];
    this.write = rewriter(on);
    this.texts = textsOf(sample);
    this.speak(locale);
    this.tick();
  }
  /** The clock runs, and stands still after a while: a page left open overnight is where it was. */
  override now(): number {
    return this.opened === undefined ? super.now() : Math.min(super.now(), this.opened + STANDS_AFTER);
  }
  /** On to a later moment, written as the sample writes its days; never back. */
  goOn(moment: string | number): void {
    const at = typeof moment === "number" ? moment : this.at(moment);
    if (at <= this.now()) return;
    this.opened = at;
    this.setNow(at);
  }
  at = (moment: string): number => this.momentOf(this.on(moment.slice(0, 10), ""), moment.slice(11));
  momentOf = (day: string, time: string): number => momentOn(day, time, this.zone);

  private heard<T>(run: () => T): T {
    const out = run();
    this.onSaved();
    return out;
  }
  override save(who: Who, ref: string, values: Row, children: Children = {}, clientKey?: string): Row {
    return this.heard(() => super.save(who, ref, values, children, clientKey));
  }
  override update(who: Who, ref: string, id: string, patch: Row, from?: Row, seen?: Row): Row {
    return this.heard(() => super.update(who, ref, id, patch, from, seen));
  }
  override remove(who: Who, ref: string, id: string): void {
    this.heard(() => super.remove(who, ref, id));
  }

  /** What the club wrote itself is there in every language; what a visitor typed stays as it is. */
  speak(locale: string): void {
    if (locale === this.locale) return;
    const other = new Map(this.texts.map((x) => [this.write(clubWord(this.locale, x)), this.write(clubWord(locale, x))]));
    for (const list of this.rows.values()) for (const row of list) for (const [column, v] of Object.entries(row)) if (typeof v === "string") row[column] = other.get(v) ?? v;
    this.locale = locale;
  }

  /** Words of the club that stand in no row yet. */
  said = (text: Both): string => this.write(clubWord(this.locale, text));

  // ── what the stories point at ──
  seek(ref: string, fits: (row: Row) => boolean, what: string): Row {
    const row = this.rows.get(ref)!.find(fits);
    if (row === undefined) throw new Error(`the demo's club has no ${what}`);
    return row;
  }
  person = (name: string): Row => this.seek("people", (p) => p["name"] === name || `${String(p["first_name"])} ${String(p["last_name"])}` === name, name);
}
