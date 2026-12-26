/**
 * The made-up club in memory: the app's tables with their own rules, read from the manifest. It works out totals, stamps and
 * copies, holds the states and their times, makes the lines of the book and the weekly trainings, and keeps each role to what
 * it may read and write, so a screen on the sample meets the refusals it would meet on a real Adminium. Mails, add-ons and
 * payment services are not in it.
 */
import { SessionPortError } from "@adminiumjs/app-kit/staff";

import { addDays, dayIn, instantIn } from "../i18n/format.ts";
import type { Column, Table } from "../manifest/columns.ts";
import { ISSUES } from "../manifest/issues.ts";
import { ROLES } from "../manifest/roles.ts";
import { TABLES } from "../manifest/tables.ts";
import { yes, type Row } from "./rows.ts";
import { fillsGap, takenOnce, workOut, type Rows, type Touched } from "./worked.ts";

export type Action = "read" | "create" | "update" | "delete";
/** The rows a save writes below its row, by their table's short name. */
export type Children = Record<string, readonly (Row & { children?: Children })[]>;
export interface Who {
  id: string;
  name: string;
  /** The app's roles by their keys (`treasurer`); none for whoever owns the whole Adminium. */
  roles: readonly string[];
}
/** Adminium itself, and a member whose page has checked what it may write. */
export const ADMINIUM: Who = { id: "", name: "Adminium", roles: [] };

interface Reach { reach: string; while?: { column: string; in: unknown[] } }
interface Limit {
  rows?: Partial<Record<Action, Reach>>;
  readable?: string[];
  creatable?: string[];
  writable?: string[];
  creatableValues?: Record<string, unknown[]>;
  writableValues?: Record<string, unknown[]>;
  writableFrom?: Record<string, unknown[]>;
}
interface Where { column: string; eq?: unknown; in?: unknown[]; isNull?: boolean; gt?: number; gte?: number; lt?: number; lte?: number }
/** A moment on the row: a column, at a time of day, so many days after it. */
interface Moment { column: string; time?: string; plus?: { days?: number } }
interface Move {
  to: string;
  roles?: string[];
  undo?: true;
  clears?: string[];
  requires?: { where?: Where[]; time?: { before?: Moment }; linked?: { via: string; where: Where[] }[]; children?: Record<string, number> };
}
interface Below { via: string; createIn?: string[]; changeIn?: string[]; parentIn?: string[]; lock?: true; release?: { when: string[]; columns: string[] } }
interface States {
  column: string;
  initial: string;
  moves: Record<string, (string | Move)[]>;
  timed?: { from: string; to: string; at: Moment }[];
  supersedes?: { by: string; from: string[]; to: string };
  children?: Record<string, Below>;
  lock?: { when: string[]; except?: string[] };
  create?: { requires: { where: Where[] } };
}
interface Through { table: string; link: string; on?: string; user: string; from: string; to: string }

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const table = (ref: string): Table => {
  const found = TABLES.find((t) => t.ref === ref);
  if (found === undefined) throw new Error(`the app has no table "${ref}"`);
  return found;
};
const statesOf = (t: Table): States | undefined => t.states as unknown as States | undefined;
const refuse = (status: number, code: string, message: string, details: Row = {}): never => {
  throw new SessionPortError(message, status, code, details);
};
const invalid = (column: string, code: string): never => refuse(422, "VALIDATION_FAILED", "Some values were refused.", { fields: { [column]: { code } } });
const empty = (v: unknown): boolean => v === null || v === undefined || v === "";
const alike = (a: unknown, b: unknown): boolean => (typeof a === "boolean" || typeof b === "boolean" ? !empty(a) && !empty(b) && yes(a === "true" ? true : a) === yes(b === "true" ? true : b) : String(a ?? "") === String(b ?? ""));
const meets = (row: Row, w: Where): boolean => {
  const v = row[w.column];
  if (w.isNull !== undefined) return empty(v) === w.isNull;
  if (w.in !== undefined) return w.in.some((x) => alike(x, v));
  if (w.eq !== undefined) return typeof w.eq === "number" ? Number(v ?? 0) === w.eq : alike(w.eq, v);
  const n = Number(v ?? Number.NaN);
  return (w.gte === undefined || n >= w.gte) && (w.lte === undefined || n <= w.lte) && (w.gt === undefined || n > w.gt) && (w.lt === undefined || n < w.lt);
};
/** How the rows stood when a save began: each list as it was, and each row as it was before it was first written. */
interface Kept { lists: Map<string, { list: Row[]; was: Row[] }>; rows: Map<Row, Row> }
const iso = (at: number): string => new Date(at).toISOString();

export class World {
  readonly rows: Rows;
  readonly zone: string;
  private offset: number;
  private ticked: number;
  private readonly keys = new Map<string, string>();
  /** The saves that are under way: a row is noted in each before it is written. */
  private readonly open: Kept[] = [];
  /** The rows each table had when it was last filled: an id is never given twice. */
  private readonly last = new Map<string, number>();

  constructor(rows: Rows, at: { now: number; zone: string }) {
    this.rows = new Map(TABLES.map((t) => [t.ref, rows.get(t.ref) ?? []]));
    this.zone = at.zone;
    this.offset = at.now - Date.now();
    this.ticked = at.now;
    this.settle();
    // What a row is given when it is made, where the sample does not say it: its number, its code, the days worked out from its own.
    for (const t of TABLES)
      for (const row of this.rows.get(t.ref)!) {
        this.givenOut(t, row, null);
      }
    this.settle();
  }
  now(): number {
    return Date.now() + this.offset;
  }
  /** Today on the club's own calendar. */
  today(): string {
    return dayIn(iso(this.now()), this.zone);
  }
  /** The clock on another moment: whatever Adminium does by itself until then is done. */
  setNow(at: number): void {
    this.offset = at - Date.now();
    this.tick();
  }

  /** Rows of a sample no real Adminium would hold: a value out of its list or range, one missing, a pair that may be there once, a link to a row that is closed. */
  refused(): string[] {
    return TABLES.flatMap((t) => this.rows.get(t.ref)!.flatMap((row) => {
      try {
        this.complete(t, row);
        this.links(t, row, null, undefined, true);
        return [];
      } catch (error) {
        return [`${t.ref} ${String(row["id"])}: ${JSON.stringify((error as { details?: unknown }).details)}`];
      }
    }));
  }

  // ── who may do what ──
  private held(who: Who, ref: string, action: Action) {
    return ROLES.filter((r) => who.roles.includes(r.key) && r.permissions.includes(`table:@${ref}:${action}`));
  }
  private limits(who: Who, ref: string, action: Action): (Limit | undefined)[] {
    return this.held(who, ref, action).map((r) => (r.limits as Record<string, Limit> | undefined)?.[ref]);
  }
  can(who: Who, ref: string, action: Action): boolean {
    return who.roles.length === 0 || this.held(who, ref, action).length > 0;
  }
  private need(who: Who, ref: string, action: Action): void {
    if (!this.can(who, ref, action)) refuse(403, "TABLE_FORBIDDEN", "Your role may not do this.", { table: ref, action });
  }
  /** What this person's roles leave of a table's columns, or null for all of them. Two roles add up. */
  private limited(who: Who, ref: string, action: Action, what: "readable" | "creatable" | "writable"): Set<string> | null {
    if (who.roles.length === 0) return null;
    const lists = this.limits(who, ref, action).map((l) => l?.[what]);
    return lists.some((l) => l === undefined) ? null : new Set(lists.flatMap((l) => l!));
  }
  private values(who: Who, ref: string, action: Action, what: "creatableValues" | "writableValues" | "writableFrom"): Record<string, unknown[]> {
    const each = this.limits(who, ref, action).map((l) => l?.[what] ?? {});
    const columns = Object.keys(each[0] ?? {}).filter((c) => each.every((v) => v[c] !== undefined));
    return Object.fromEntries(columns.map((c) => [c, [...new Set(each.flatMap((v) => v[c]!))]]));
  }
  /** Whether a row is within reach: every row, or those that are this person's while a column says so. */
  private reaches(who: Who, ref: string, action: Action, row: Row): boolean {
    if (who.roles.length === 0) return true;
    return this.limits(who, ref, action).some((l) => {
      const reach = l?.rows?.[action];
      return reach?.reach !== "own" || ((reach.while === undefined || reach.while.in.some((v) => alike(v, row[reach.while!.column]))) && this.isOwn(who, ref, row));
    });
  }
  /** Whose a row is: who a column of it names, somebody named beside it, or whoever the row it hangs off belongs to. */
  private isOwn(who: Who, ref: string, row: Row): boolean {
    const t = table(ref);
    const above = (via: string): Row | undefined => (empty(row[via]) ? undefined : this.find(t.columns.find((c) => c.ref === via)!.references!, row[via]));
    const today = this.today();
    return ((t.belongs ?? []) as { via?: string; column?: string; through?: Through }[]).some((way) => {
      if (way.column !== undefined) return String(row[way.column] ?? "") === who.id;
      if (way.through !== undefined) {
        const { table: listing, link, on, user, from, to } = way.through;
        return this.rows.get(listing)!.some((r) => alike(r[link], row[on ?? "id"]) && String(r[user] ?? "") === who.id && (empty(r[from]) || String(r[from]) <= today) && (empty(r[to]) || today <= String(r[to])));
      }
      const parent = above(way.via!);
      return parent !== undefined && this.isOwn(who, t.columns.find((c) => c.ref === way.via)!.references!, parent);
    });
  }

  read(who: Who, ref: string): Row[] {
    if (this.now() - this.ticked > 60_000) this.tick();
    this.need(who, ref, "read");
    const kept = this.limited(who, ref, "read", "readable");
    return (this.rows.get(ref) ?? []).filter((row) => this.reaches(who, ref, "read", row)).map((row) => (kept === null ? { ...row } : Object.fromEntries(Object.entries(row).filter(([k]) => k === "id" || kept.has(k)))));
  }

  /** Whoever may not read a column may not ask by it either: a server refuses the whole question. */
  asksBy(who: Who, ref: string, columns: readonly string[]): void {
    const kept = this.limited(who, ref, "read", "readable");
    if (kept !== null && columns.some((c) => c !== "id" && !kept.has(c))) refuse(403, "TABLE_FORBIDDEN", "Your role may not do this.", { table: ref, action: "read" });
  }

  // ── a save ──
  save(who: Who, ref: string, values: Row, children: Children = {}, clientKey?: string): Row {
    if (clientKey !== undefined && !table(ref).columns.some((c) => c.rules?.["retryKey"] === true)) throw new Error("This table keeps no retry key.");
    if (clientKey !== undefined && this.keys.has(`${ref}/${clientKey}`)) return { ...this.one(ref, this.keys.get(`${ref}/${clientKey}`)!) };
    return this.whole((before) => {
      const row = this.insert(who, ref, values, children);
      this.after(before);
      if (clientKey !== undefined) this.keys.set(`${ref}/${clientKey}`, String(row["id"]));
      return { ...row };
    });
  }
  /** What a save would write, and nothing kept of it. */
  dryRun(who: Who, ref: string, values: Row, children: Children = {}): { row: Row; children: Record<string, Row[]> } {
    const kept = this.keep();
    try {
      const row = this.insert(who, ref, values, children);
      const below = Object.fromEntries(Object.keys(children).map((child) => [child, this.rows.get(child)!.filter((r) => alike(r[this.linkOf(child, ref)], row["id"])).map((r) => ({ ...r }))]));
      return { row: { ...row }, children: below };
    } finally {
      this.back(kept);
      this.open.splice(this.open.indexOf(kept), 1);
    }
  }
  /** `seen` is what the screen showed of the row: moved on since, the change is refused. */
  update(who: Who, ref: string, id: string, patch: Row, from?: Row, seen?: Row): Row {
    this.need(who, ref, "update");
    return this.whole((kept) => {
      const row = this.one(ref, id);
      if (!this.reaches(who, ref, "update", row)) refuse(404, "NOT_FOUND", "There is no such row.", { table: ref, id });
      this.mayWrite(who, ref, "update", patch, row);
      for (const [column, was] of Object.entries(seen ?? {})) if (String(row[column] ?? "") !== String(was ?? "")) refuse(409, "ROW_CHANGED", "The row changed while you were changing it; look again.", { column });
      if (from !== undefined && statesOf(table(ref)) === undefined) refuse(422, "VALIDATION_FAILED", "This table keeps no states, so a change names none it saw.", { table: ref });
      this.change(who, table(ref), row, patch, from);
      this.after(kept);
      return { ...row };
    });
  }
  remove(who: Who, ref: string, id: string): void {
    this.need(who, ref, "delete");
    const row = this.one(ref, id);
    if (!this.reaches(who, ref, "delete", row)) refuse(404, "NOT_FOUND", "There is no such row.", { table: ref, id });
    this.belowAllows(table(ref), row, "change");
    const states = statesOf(table(ref));
    if (states?.lock?.when.includes(String(row[states.column])) === true) refuse(409, "RECORD_LOCKED", `This ${ref} row is ${String(row[states.column])}, so it cannot be deleted.`);
    if (TABLES.some((t) => t.columns.some((c) => c.references === ref && this.rows.get(t.ref)!.some((r) => alike(r[c.ref], id))))) refuse(409, "CONFLICT", "Other rows need this one.", { table: ref, id });
    this.rows.set(ref, this.rows.get(ref)!.filter((r) => r !== row));
    this.settle({ ref, row, before: null });
  }

  /** All of a save, or none of it. */
  private whole<T>(run: (kept: Kept) => T): T {
    const kept = this.keep();
    try {
      return run(kept);
    } catch (error) {
      this.back(kept);
      throw error;
    } finally {
      this.open.splice(this.open.indexOf(kept), 1);
    }
  }
  private keep(): Kept {
    const kept: Kept = { lists: new Map([...this.rows].map(([ref, list]) => [ref, { list, was: [...list] }])), rows: new Map() };
    this.open.push(kept);
    return kept;
  }
  private readonly note = (row: Row): void => {
    for (const { rows } of this.open) if (!rows.has(row)) rows.set(row, { ...row });
  };
  /** The very same lists and rows as before, so whoever walks one goes on with it. */
  private back(kept: Kept): void {
    for (const [ref, { list, was }] of kept.lists) {
      list.splice(0, list.length, ...was);
      this.rows.set(ref, list);
    }
    for (const [row, was] of kept.rows) {
      for (const column of Object.keys(row)) if (!(column in was)) delete row[column];
      Object.assign(row, was);
    }
  }
  /** Everything worked out: from the rows that were written, or, not knowing which, from all of them. */
  private settle(...written: Touched[]): void {
    workOut(TABLES, this.rows, written.length === 0 ? undefined : written, this.note);
  }
  private find(ref: string, id: unknown): Row | undefined {
    return this.rows.get(ref)?.find((r) => String(r["id"]) === String(id));
  }
  private one(ref: string, id: string): Row {
    return this.find(ref, id) ?? refuse(404, "NOT_FOUND", "There is no such row.", { table: ref, id });
  }
  private linkOf(child: string, parent: string): string {
const links = table(child).columns.filter((c) => c.references === parent);
    return links.length === 1 ? links[0]!.ref : refuse(422, "VALIDATION_FAILED", `This table has no relation called "${child}".`);
  }
  private mayWrite(who: Who, ref: string, action: "create" | "update", values: Row, before?: Row): void {
    const create = action === "create";
    const allowed = this.limited(who, ref, action, create ? "creatable" : "writable");
    const only = this.values(who, ref, action, create ? "creatableValues" : "writableValues");
    const starts = create ? {} : this.values(who, ref, action, "writableFrom");
    for (const [column, v] of Object.entries(values)) {
      if (!table(ref).columns.some((c) => c.ref === column)) refuse(422, "UNKNOWN_IDENTIFIER", `Unknown column "${column}" on ${ref}.`, { table: ref, column });
      if (allowed !== null && !allowed.has(column) && !(create && empty(v))) refuse(403, "COLUMN_FORBIDDEN", `Your role may not write ${column}.`, { table: ref, column });
      if (only[column] !== undefined && !empty(v) && !only[column].some((x) => alike(x, v))) refuse(403, "COLUMN_FORBIDDEN", `Your role may not write ${column} so.`, { table: ref, column });
      if (starts[column]?.some((x) => alike(x, before?.[column])) === false) refuse(403, "COLUMN_FORBIDDEN", `Your role may not change ${column} from here.`, { table: ref, column });
    }
  }

  private insert(who: Who, ref: string, values: Row, children: Children = {}, system = false): Row {
    if (!system) {
      this.need(who, ref, "create");
      this.mayWrite(who, ref, "create", values);
    }
    const t = table(ref);
    const list = this.rows.get(ref)!;
    const id = Math.max(this.last.get(ref) ?? 0, ...list.map((r) => Number(r["id"]))) + 1;
    this.last.set(ref, id);
    const row: Row = { id: String(id), created_at: iso(this.now()) };
    for (const c of t.columns) if (c.role === undefined && c.ref !== "id" && c.ref !== "created_at") row[c.ref] = fillsGap(c) || takenOnce(c) ? values[c.ref] : (values[c.ref] ?? this.start(c));
    // A linked row is judged as it stood before this one hung off it: a bill that is in no file yet may go into this one.
    const typed = (c: Column) => c.ref in values;
    this.links(t, row, null, typed);
    list.push(row);
    // Adminium makes a code for every new row, and what somebody typed there is lost: only a later change takes a typed one.
    for (const c of t.columns) if (c.rules?.["code"] !== undefined) row[c.ref] = null;
    this.givenOut(t, row, null);
    this.settle({ ref, row, before: null });
    const plain = { ...row };
    this.stamp(who, t, row, null);
    this.links(t, row, null, (c) => !typed(c));
    this.belowAllows(t, row, "create");
    for (const [child, below] of Object.entries(children)) {
      const via = this.linkOf(child, ref);
      for (const { children: more, ...one } of below) this.insert(who, child, { ...one, [via]: row["id"] }, more ?? {}, system);
    }
    this.settle({ ref, row, before: plain });
    const states = statesOf(t);
    if (states !== undefined && !system) {
      const state = String(row[states.column]);
      if (state !== states.initial) refuse(409, "STATE_MOVE_REFUSED", `A ${ref} row does not start as ${state}.`, { column: states.column, to: state });
      for (const w of states.create?.requires.where ?? []) if (!meets(row, w)) refuse(409, "STATE_MOVE_REFUSED", `A ${ref} row is made only when ${w.column} allows it.`, { requires: w.column });
    }
    this.complete(t, row);
    this.supersede(t, row);
    return row;
  }
  /** One row changed, by a person, by the clock or by another row, under the same rules. */
  private change(who: Who, t: Table, row: Row, patch: Row, from?: Row, timed = false): void {
    const before = { ...row };
    const states = statesOf(t);
    const move = states === undefined ? null : this.move(who, t.ref, states, before, patch, from, timed);
    if (!timed) this.belowAllows(t, before, "change", patch);
    this.note(row);
    Object.assign(row, patch, Object.fromEntries((move?.clears ?? []).map((c) => [c, null])));
    // Another row linked: what is copied from it is taken again, unless the save says it itself.
    for (const c of t.columns) {
      const via = (c.rules?.["copy"] as { via: string } | undefined)?.via;
      if (via !== undefined && (fillsGap(c) || takenOnce(c)) && !(c.ref in patch) && !empty(row[via]) && !alike(row[via], before[via])) row[c.ref] = undefined;
    }
    this.givenOut(t, row, before);
    this.settle({ ref: t.ref, row, before });
    this.stamp(who, t, row, before);
    this.settle({ ref: t.ref, row, before });
    if (!timed) this.guarded(who, t, before, row);
    // Moved under another row, which has its own say.
    if (!timed) this.belowAllows(t, row, "create", patch, before);
    if (states !== undefined && move !== null) {
      // Asked of the row as it will stand, with its sums worked out again.
      const no = (requires: string): never => refuse(409, "STATE_MOVE_REFUSED", `A ${t.ref} row goes from ${String(before[states.column])} to ${move.to} only when ${requires} allows it.`, { column: states.column, from: before[states.column], to: move.to, requires });
      for (const w of move.requires?.where ?? []) if (!meets(row, w)) no(w.column);
      for (const { via, where } of move.requires?.linked ?? []) {
        const above = this.find(t.columns.find((c) => c.ref === via)!.references!, row[via]);
        for (const w of where) if (above === undefined || !meets(above, w)) no(w.column);
      }
      for (const [child, least] of Object.entries(move.requires?.children ?? {})) if (this.rows.get(child)!.filter((r) => alike(r[this.linkOf(child, t.ref)], row["id"])).length < least) no(child);
    }
    if (!timed) this.links(t, row, before);
    this.complete(t, row);
  }
  /** One that is good at a time: the ones before it end. */
  private supersede(t: Table, row: Row): void {
    const rule = statesOf(t)?.supersedes;
    if (rule === undefined) return;
    for (const other of this.rows.get(t.ref)!) if (other !== row && alike(other[rule.by], row[rule.by]) && rule.from.includes(String(other["state"]))) this.change(ADMINIUM, t, other, { state: rule.to }, undefined, true);
  }
  /** Rows under another one are made and changed only while that one allows it. */
  private belowAllows(t: Table, row: Row, what: "create" | "change", patch: Row = {}, was: Row | null = null): void {
    for (const parent of TABLES) {
      const states = statesOf(parent);
      const rule = states?.children?.[t.ref];
      const above = rule === undefined ? undefined : this.find(parent.ref, row[rule.via]);
      if (states === undefined || rule === undefined || above === undefined || (was !== null && alike(was[rule.via], row[rule.via]))) continue;
      const state = String(above[states.column]);
      const locked = rule.lock === true && states.lock?.when.includes(state) === true && !(what === "change" && Object.keys(patch).length > 0 && Object.entries(patch).every(([c, v]) => empty(v) && rule.release?.columns.includes(c) === true && rule.release.when.includes(state)));
      const allowed = rule.parentIn ?? (what === "create" ? rule.createIn : rule.changeIn);
      if (locked || (allowed !== undefined && !allowed.includes(state))) refuse(409, "RECORD_LOCKED", `The ${parent.ref} row above it is ${state}.`, { table: parent.ref, state });
    }
  }
  /** Whether this person may take this step at all, and the step; null when the state stays. */
  private move(who: Who, ref: string, states: States, before: Row, patch: Row, from: Row | undefined, timed: boolean): Move | null {
    const now = String(before[states.column]);
    if (states.lock?.when.includes(now) === true && !timed) for (const column of Object.keys(patch)) if (column !== states.column && !(states.lock.except ?? []).includes(column)) refuse(409, "RECORD_LOCKED", `A ${ref} row is no longer changed once it is ${now}.`, { column });
    const to = patch[states.column];
    if (to === undefined || to === now) return null;
    if (timed) return { to: String(to) };
    const details = { column: states.column, from: now, to };
    const move = (states.moves[now] ?? []).map((m): Move => (typeof m === "string" ? { to: m } : m)).find((m) => m.to === to);
    if (move === undefined) return refuse(409, "STATE_MOVE_REFUSED", `A ${ref} row does not go from ${now} to ${String(to)}.`, details);
    if (move.roles !== undefined && who.roles.length > 0 && !move.roles.some((r) => who.roles.includes(r))) refuse(409, "STATE_MOVE_REFUSED", "Only some roles may make this move.", { ...details, roles: move.roles });
    if (move.undo === true && from?.[states.column] !== now) refuse(409, "STATE_MOVE_REFUSED", "Taking a step back says what it takes back.", details);
    const until = move.requires?.time?.before;
    const end = until === undefined ? null : this.moment(until, before);
    if (until !== undefined && (end === null || this.now() >= end)) refuse(409, "STATE_MOVE_REFUSED", `The time for ${move.to} is over.`, { ...details, reason: "time" });
    return move;
  }
  private moment({ column, time, plus }: Moment, row: Row): number | null {
    const v = row[column];
    if (empty(v)) return null;
    if (time === undefined) return Date.parse(String(v));
    return Date.parse(instantIn(addDays(String(v).slice(0, 10), plus?.days ?? 0), time, this.zone));
  }

  // ── what Adminium fills in ──
  private start(c: Column): unknown {
    const from = (c.rules?.["default"] as { from?: { table: string; column: string } } | undefined)?.from;
    if (from !== undefined) return this.rows.get(from.table)?.[0]?.[from.column] ?? null;
    return c.default === undefined ? null : c.default === "now" ? iso(this.now()) : c.default;
  }
  /** Codes, running numbers, and an address written one way. */
  private givenOut(t: Table, row: Row, before: Row | null): void {
    for (const c of t.columns) {
      const code = c.rules?.["code"] as { length: number; prefix?: string } | undefined;
      if (code !== undefined && empty(row[c.ref])) row[c.ref] = `${code.prefix ?? ""}${this.code(`${t.ref}.${c.ref}.${String(row["id"])}`, code.length)}`;
      const sequence = c.rules?.["sequence"] as { start: number } | undefined;
      if (sequence !== undefined && before === null && empty(row[c.ref])) row[c.ref] = Math.max(sequence.start - 1, ...this.rows.get(t.ref)!.filter((r) => r !== row).map((r) => Number(r[c.ref] ?? 0))) + 1;
      if (c.rules?.["normalize"] === "email" && !empty(row[c.ref])) row[c.ref] = String(row[c.ref]).trim().toLowerCase();
    }
  }
  /** The same row has the same code each time the sample is opened; no two rows share one. */
  private code(of: string, length: number): string {
    const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    let n = 2_166_136_261;
    let out = "";
    for (let i = 0; out.length < length; i += 1) {
      for (const letter of `${of}${String(i)}`) n = Math.imul(n ^ letter.charCodeAt(0), 16_777_619) >>> 0;
      out += LETTERS[n % LETTERS.length]!;
    }
    return out;
  }
  private stamp(who: Who, t: Table, row: Row, before: Row | null): void {
    type On = "create" | { column?: string; values?: unknown[]; columns?: string[] };
    const changed = (column: string) => (before === null ? !empty(row[column]) : !alike(before[column], row[column]));
    const hits = (on: On): boolean => (on === "create" ? before === null : on.columns !== undefined ? before === null || on.columns.some(changed) : changed(on.column!) && (on.values === undefined || on.values.some((v) => alike(v, row[on.column!]))));
    for (const c of t.columns) {
      const rule = c.rules?.["stamp"] as { set: unknown; on: On | On[] } | undefined;
      if (rule !== undefined && [rule.on].flat().some(hits)) row[c.ref] = this.stamped(who, rule.set, row);
    }
  }
  private stamped(who: Who, set: unknown, row: Row): unknown {
    if (set === "now") return iso(this.now());
    if (set === "today") return this.today();
    if (set === "user-name") return who.name;
    if (set === "user-id") return who.id;
    const { addDays: after, copy } = set as { addDays?: { date: string; days: number }; copy?: string };
    if (copy !== undefined) return row[copy] ?? null;
    if (after === undefined) throw new Error(`the sample does not stamp "${JSON.stringify(set)}"`);
    const from = row[after.date];
    if (empty(from)) return null;
    return addDays(/T/.test(String(from)) ? dayIn(String(from), this.zone) : String(from).slice(0, 10), after.days);
  }

  // ── what Adminium refuses ──
  private links(t: Table, row: Row, before: Row | null, which: (c: Column) => boolean = () => true, brought = false): void {
    // This row's side of a pair: a column of its own, or one of the row a link of it names ("bill_id.payer_id").
    const ours = (path: string): unknown => {
      const [own, far] = path.split(".") as [string, string | undefined];
      return far === undefined ? row[own] : this.find(t.columns.find((c) => c.ref === own)!.references!, row[own])?.[far];
    };
    for (const c of t.columns.filter(which)) {
      if (c.references === undefined || empty(row[c.ref]) || alike(before?.[c.ref], row[c.ref])) continue;
      const named = this.find(c.references, row[c.ref]) ?? invalid(c.ref, "not-found");
      const { where = [], same = [] } = (c.rules?.["linkable"] ?? {}) as { where?: Where[]; same?: { column: string; as: string }[] };
      // What is worked out from rows that come later in a sample is judged by Adminium before they are there.
      const worked = !brought ? [] : (TABLES.find((x) => x.ref === c.references)?.columns ?? []).flatMap((x) => (x.rules?.["formula"] === undefined && x.rules?.["rollup"] === undefined ? [] : [x.ref, (x.rules["rollup"] as { balance?: { column: string } } | undefined)?.balance?.column]));
      if (!where.every((w) => (brought && worked.includes(w.column)) || meets(named, w)) || !same.every((x) => empty(named[x.column]) ? empty(ours(x.as)) : alike(named[x.column], ours(x.as)))) invalid(c.ref, "not-allowed");
    }
  }
  /** What a row must hold: the columns that may not be empty, and those another value asks for. */
  private complete(t: Table, row: Row): void {
    const others = this.rows.get(t.ref)!.filter((r) => r !== row);
    for (const c of t.columns) {
      const when = c.rules?.["requiredWhen"] as { column: string; in: unknown[] } | undefined;
      if (when !== undefined && empty(row[c.ref]) && when.in.some((v) => alike(v, row[when.column]))) invalid(c.ref, "required");
      if (c.rules?.["required"] === true && empty(row[c.ref])) invalid(c.ref, "required");
      const worked = ["formula", "rollup", "copy", "stamp", "sequence", "code"].some((rule) => c.rules?.[rule] !== undefined);
      // PostgreSQL and MySQL take no yes for a number, whatever SQLite does.
      if (typeof row[c.ref] === "boolean" && ["int", "money", "decimal"].includes(c.type)) invalid(c.ref, "not-a-number");
      if (c.nullable !== true && c.role === undefined && empty(row[c.ref]) && !worked) invalid(c.ref, "required");
      const may = c.rules?.["validation"] as { min?: number; max?: number } | undefined;
      if (may !== undefined && !empty(row[c.ref]) && (Number(row[c.ref]) < (may.min ?? -Infinity) || Number(row[c.ref]) > (may.max ?? Infinity))) invalid(c.ref, "out-of-range");
      const list = c.rules?.["enumLabels"] as { labels: Record<string, unknown> } | undefined;
      if (list !== undefined && !empty(row[c.ref]) && !Object.hasOwn(list.labels, String(row[c.ref]))) invalid(c.ref, "not-allowed");
      if (c.unique === true && !empty(row[c.ref]) && others.some((r) => alike(r[c.ref], row[c.ref]))) invalid(c.ref, "taken");
    }
    for (const set of t.unique ?? []) if (!set.some((c) => empty(row[c])) && others.some((r) => set.every((c) => alike(r[c], row[c])))) invalid(set.at(-1)!, "taken");
  }
  /** A value only one state leads to, or one that the person another column names may not set. */
  private guarded(who: Who, t: Table, before: Row, row: Row): void {
    for (const c of t.columns) {
      const guards = c.rules?.["changes"] as { to?: unknown[]; from?: unknown[]; notBy?: string[]; while?: { column: string; in?: unknown[]; isNull?: boolean } }[] | undefined;
      if (guards === undefined || alike(before[c.ref], row[c.ref])) continue;
      for (const { to, from, notBy = [], while: only } of guards)
        if (to?.some((v) => alike(v, row[c.ref])) !== false && ((only !== undefined && ![before, row].every((r) => (only.in === undefined ? empty(r[only.column]) === only.isNull : only.in.some((v) => alike(v, r[only.column]))))) || from?.some((v) => alike(v, before[c.ref])) === false || notBy.some((column) => who.id !== "" && String(before[column] ?? "") === who.id))) refuse(403, "COLUMN_FORBIDDEN", `You may not change ${c.ref} so.`, { table: t.ref, column: c.ref });
    }
  }

  // ── what happens by itself ──
  /** After a save: the lines of the book it makes, each from one row and only once. A line its own table refuses is not made, and the save stands. */
  private after(kept: Kept): void {
    for (const { when, where = [], make, link, values } of ISSUES as readonly { when: { table: string; column: string; to: unknown[] }; where?: Where[]; make: string; link: string; values: Record<string, { from: string }> }[]) {
      const there = new Set(kept.lists.get(when.table)!.was);
      for (const row of [...this.rows.get(when.table)!]) {
        // A row nobody wrote has not moved.
        const was = there.has(row) ? (kept.rows.get(row) ?? row) : undefined;
        const moved = when.to.some((v) => alike(v, row[when.column])) && (was === undefined || !alike(was[when.column], row[when.column]));
        if (moved && where.every((w) => meets(row, w)) && !this.rows.get(make)!.some((r) => alike(r[link], row["id"]))) this.tryTo(() => void this.insert(ADMINIUM, make, { ...Object.fromEntries(Object.entries(values).map(([c, v]) => [c, row[v.from]]).filter(([, v]) => !empty(v))), [link]: row["id"] }, {}, true));
      }
    }
  }
  /** One row that cannot move holds nobody else up. */
  private tryTo(run: () => void): boolean {
    try {
      this.whole(run);
      return true;
    } catch (error) {
      if (!(error instanceof SessionPortError)) throw error;
      return false;
    }
  }
  /** Everything whose moment has passed: states, and the weekly trainings. */
  tick(): void {
    this.ticked = this.now();
    this.fillWeeks();
    this.whole((kept) => {
      for (const t of TABLES)
        for (const { from, to, at } of statesOf(t)?.timed ?? [])
          for (const row of [...this.rows.get(t.ref)!]) {
            const when = row["state"] === from ? this.moment(at, row) : null;
            if (when !== null && when <= this.now()) this.tryTo(() => this.change(ADMINIUM, t, row, { state: to }, undefined, true));
          }
      this.after(kept);
    });
  }
  /** The dated rows of each weekly one, as many weeks ahead as the settings say. */
  private fillWeeks(): void {
    const today = this.today();
    for (const t of TABLES.filter((x) => x.timetable !== undefined)) {
      const { slots, time, carries, ahead, state } = t.timetable as unknown as { slots: Record<string, string>; time: Record<string, string>; carries: { columns: { column: string; from: string }[] }[]; ahead: { table: string; column: string }; state: { column: string; open: string } };
      const weeks = Number(this.rows.get(ahead.table)![0]?.[ahead.column] ?? 0);
      const shut = (day: string) => this.rows.get("closures")!.some((c) => yes(c["active"]) && String(c["from_on"]) <= day && day <= String(c["to_on"]));
      const made = new Set(this.rows.get(t.ref)!.map((r) => `${String(r[slots["link"]!])}/${String(r[slots["day"]!])}`));
      for (const slot of this.rows.get(slots["table"]!)!.filter((s) => yes(s[slots["active"]!])))
        for (let n = 0; n < weeks * 7; n += 1) {
          const day = addDays(today, n);
          const outside = String(slot[slots["from"]!] ?? "") > day || (!empty(slot[slots["until"]!]) && String(slot[slots["until"]!]) < day);
          if (DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()] !== slot[slots["weekday"]!] || outside || shut(day) || made.has(`${String(slot["id"])}/${day}`)) continue;
          const starts = instantIn(day, String(slot[slots["starts"]!]).slice(0, 5), this.zone);
          if (Date.parse(starts) <= this.now()) continue;
          this.insert(ADMINIUM, t.ref, {
            [slots["link"]!]: slot["id"], [slots["day"]!]: day, [time["start"]!]: starts, [time["end"]!]: iso(Date.parse(starts) + Number(slot[slots["minutes"]!]) * 60_000), [state.column]: state.open,
            ...Object.fromEntries(carries.flatMap((c) => c.columns.map(({ column, from }) => [column, slot[from]]))),
          }, {}, true);
        }
    }
  }
}
