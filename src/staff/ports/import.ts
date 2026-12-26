/**
 * A list of members on its way in, and out again. What is saved was worked out before (`screens/import/logic/check.ts`); here it
 * meets the rows. Every hundred rows are one save with a part number under the import, so a part that is sent again is the same
 * part, and an import that stopped goes on where it was. One import at a time in the whole club: `under_way` is unique.
 *
 * Nobody gets a mail: no row that is made here is one Adminium writes to somebody about. The file is never sent, and nothing
 * of it stands in an address or a message of a fault.
 */
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { fromCents, termAt, type FeeInput, type Run } from "../../fees/index.ts";
import { named, wholeName } from "../../lib/names.ts";
import { bareWords } from "../../screens/import/logic/fields.ts";
import { planPrint, type Plan, type Ref } from "../../screens/import/logic/plan.ts";
import type { Checked, Here, Said, There } from "../../screens/import/logic/check.ts";
import { addDays, dueAfterNotice, fileDays } from "../../sepa/index.ts";
import { dayAt, refusalOf, today, type StaffPort } from "../port.ts";
import { feeInput, keyOf, sheetOf } from "./money.ts";
import { club, HERE, intoHousehold, needAgain } from "./office.ts";

const is = (column: string, value: unknown) => ({ column, op: "eq" as const, value });
const among = (column: string, value: readonly unknown[]) => ({ column, op: "in" as const, value });
const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const id = (row: Row): string => String(row["id"]);
/** Rows a save takes: a hundred members with their departments are some six seconds for a small server. */
const PART = 100;
const inParts = <T,>(list: readonly T[], size = PART): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// ── the club before the list ─────────────────────────────────────────────────
export interface Club {
  there: There;
  kinds: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  yearStart: string;
  /** What the fees are worked out from today, and the run that comes next. */
  fees: FeeInput;
  next: Run;
}
const EVERY = ["year", "half", "quarter", "month"] as const;
/** Everything a list is compared with. Rows of the import `but` are left out: it is being gone on with, and must not meet itself. */
export async function readClub(port: StaffPort, but: string | null = null): Promise<Club> {
  const now = today(port);
  const [settings, sheet] = await Promise.all([club(port), sheetOf(port)]);
  const start = num(settings?.["year_starts_month"]) ?? 1;
  const every = EVERY.find((e) => sheet.some((r) => r.every === e && r.for !== "hours")) ?? "year";
  const next: Run = { term: termAt(every, now, start), dueOn: dueAfterNotice(now, Math.max(14, num(settings?.["notice_days"]) ?? 21)) };
  const [people, members, households, inHomes, kinds, departments, mandates, parts, fees] = await Promise.all([
    port.rows("people"), port.rows("members"), port.rows("households"), port.rows("household_people"), port.rows("member_kinds", { order: "position.asc" }), port.rows("departments", { order: "position.asc" }), port.rows("mandates"),
    but === null ? [] : port.rows("import_parts", { where: [is("import_id", but)] }), feeInput(port, next),
  ]);
  const mine = new Set(parts.map(id));
  const old = (row: Row) => !mine.has(idOf(row["import_part_id"]) ?? "");
  const memberOf = new Map(members.filter((m) => old(m) && HERE.includes(String(m["state"]))).map((m) => [String(m["person_id"]), m]));
  const homes = new Map(households.filter(old).map((h) => [id(h), idOf(h["payer_id"])]));
  const homeOf = new Map(inHomes.filter((h) => homes.has(String(h["household_id"])) && (day(h["to_on"]) ?? "9999") >= now).map((h) => [String(h["person_id"]), String(h["household_id"])]));
  const here = people.filter(old);
  const oldMandates = new Set(mandates.filter(old).map(id));
  const list = (rows: readonly Row[]) => rows.filter((r) => r["active"] === undefined || yes(r["active"])).map((r) => ({ id: id(r), name: String(r["name"]) }));
  const start_ = termAt("year", now, start);
  return {
    kinds: list(kinds), departments: list(departments), next, fees: but === null ? fees : onlyOf(fees, new Set(here.map(id)), new Set(members.filter(old).map(id)), new Set(homes.keys())),
    yearStart: `${start_}-${String(start).padStart(2, "0")}-01`,
    there: {
      people: here.map((p): Here => ({
        id: id(p), first: str(p["first_name"]) ?? "", last: str(p["last_name"]) ?? "", born: day(p["born_on"]), birthYear: num(p["birth_year"]) ?? (Number(day(p["born_on"])?.slice(0, 4) ?? 0) || null),
        number: num(memberOf.get(id(p))?.["number_seq"]), mandate: oldMandates.has(idOf(p["mandate_id"]) ?? ""), home: homeOf.get(id(p)) ?? null,
      })),
      signIns: new Set(here.flatMap((p) => (str(p["sign_in_email"]) === null ? [] : [str(p["sign_in_email"])!.toLowerCase()]))),
      homes, kinds: list(kinds).map((k) => k.name), departments: list(departments).map((d) => d.name),
      references: new Set(mandates.filter(old).flatMap((m) => (str(m["reference"]) === null ? [] : [str(m["reference"])!]))),
      highest: Math.max(0, ...members.filter(old).map((m) => num(m["number_seq"]) ?? 0)),
    },
  };
}
const onlyOf = (all: FeeInput, people: Set<string>, members: Set<string>, homes: Set<string>): FeeInput => ({
  ...all, people: all.people.filter((p) => people.has(p.id)), members: all.members.filter((m) => members.has(m.id)), departments: (all.departments ?? []).filter((d) => members.has(d.memberId)),
  households: (all.households ?? []).filter((h) => homes.has(h.id)), householdPeople: (all.householdPeople ?? []).filter((h) => homes.has(h.householdId) && people.has(h.personId)),
  proofs: (all.proofs ?? []).filter((p) => members.has(p.memberId)), exceptions: (all.exceptions ?? []).filter((e) => members.has(e.memberId)), payers: (all.payers ?? []).filter((p) => people.has(p.personId)),
});

/** What a list says otherwise of somebody who is here already. They are shown, and nothing is changed. */
export interface Otherwise { id: string; member: string | null; name: string; line: number; what: { said: Said; here: string | null; list: string }[] }
export async function otherwise(port: StaffPort, here: Checked["here"]): Promise<Otherwise[]> {
  const ids = here.map((h) => h.id);
  const [people, members] = await Promise.all([port.rows("people", { where: [among("id", ids)] }), port.rows("members", { where: [among("person_id", ids), among("state", HERE)] })]);
  const [byId, memberOf] = [new Map(people.map((p) => [id(p), p])), new Map(members.map((m) => [String(m["person_id"]), m]))];
  // Of two rows of one person the first counts, as it did when it came in.
  return here.filter((h, i) => here.findIndex((x) => x.id === h.id) === i).flatMap((h) => {
    const [person, member] = [byId.get(h.id), memberOf.get(h.id)];
    if (person === undefined) return [];
    const now = (said: string) => (said === "number" ? (member === undefined ? null : String(num(member["number_seq"]))) : str(person[said]));
    // "Am Weg 4" and "Am Weg  4" are one address.
    const what = (Object.entries(h.says) as [Said, string][]).filter(([said, list]) => bareWords(list) !== bareWords(now(said) ?? "")).map(([said, list]) => ({ said, here: now(said), list }));
    return what.length === 0 ? [] : [{ id: h.id, member: member === undefined ? null : id(member), name: wholeName(person["first_name"], person["last_name"]), line: h.line, what }];
  });
}

// ── the imports there were ───────────────────────────────────────────────────
/** Without a sign of life for so long, whoever was at it has gone: their page saves a part every few seconds. */
const QUIET = 3 * 60_000;
export interface Import {
  id: string;
  state: "writing" | "done" | "undoing" | "undone";
  sheet: string;
  plan: string;
  people: number;
  by: string;
  mine: boolean;
  at: string;
  doneAt: string | null;
  undoneAt: string | null;
  /** Somebody seems to be at it at this very moment. */
  busy: boolean;
}
const importOf = (port: StaffPort, row: Row, lastPart: string | null): Import => ({
  id: id(row), state: row["state"] as Import["state"], sheet: String(row["sheet"]), plan: String(row["plan"]), people: num(row["people_wanted"]) ?? 0, by: str(row["started_name"]) ?? "", mine: row["started_by"] === port.me().id,
  at: String(row["created_at"]), doneAt: str(row["done_at"]), undoneAt: str(row["undone_at"]), busy: ["writing", "undoing"].includes(String(row["state"])) && port.now() - Date.parse(lastPart ?? String(row["created_at"])) < QUIET,
});
/** Every list that was brought in, the last one first. */
export async function imports(port: StaffPort): Promise<Import[]> {
  const rows = await port.rows("imports", { order: "id.desc" });
  const open = rows.find((r) => ["writing", "undoing"].includes(String(r["state"])));
  const [last] = open === undefined ? [] : await port.rows("import_parts", { where: [is("import_id", id(open))], order: "id.desc", limit: 1 });
  return rows.map((r) => importOf(port, r, r === open ? (str(last?.["created_at"]) ?? null) : null));
}
/** Somebody else's list is on its way in, or half of another one is there. */
export class UnderWay extends Error {
  readonly other: Import;
  constructor(other: Import) {
    super("another list is under way");
    this.name = "UnderWay";
    this.other = other;
  }
}
/** Somebody pressed "Stop": what is saved by then stays, for going on or for taking back. */
export class Stopped extends Error {
  constructor() {
    super("stopped");
    this.name = "Stopped";
  }
}

// ── in ───────────────────────────────────────────────────────────────────────
export type Step = "people" | "households" | "members" | "mandates" | "accounts" | "open";
export interface Progress { step: Step; done: number; of: number }
export interface BringIn {
  sheet: string;
  /** The words of the run that holds what was open before, and of a line in it; why somebody pays nothing. */
  words: { run: string; open: string; free: string };
  onStep?: (at: Progress) => void;
  onStart?: (import_: string) => void;
  stopped?: () => boolean;
}
/** Adminium counts what one person asks in a minute; changes one by one are kept well under it. */
const PACE = 260;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Saves a plan, or goes on with the same one. Twice at once, or a second time after it is in, it makes nothing twice. */
export async function bringIn(port: StaffPort, plan: Plan, options: BringIn): Promise<Import> {
  const print = planPrint(plan);
  const row = await begin(port, plan, print, options.sheet);
  const list = id(row);
  options.onStart?.(list);
  if (row["state"] === "done") return importOf(port, row, null);
  const tell = (step: Step, done: number, of: number) => {
    options.onStep?.({ step, done, of });
    if (options.stopped?.() === true) throw new Stopped();
  };
  const names = await makeNames(port, plan);
  const saved = await port.rows("import_parts", { where: [is("import_id", list)] });
  const partOf = new Map(saved.map((p) => [`${String(p["what"])}/${String(p["part_no"])}`, id(p)]));
  /** Saves a list in parts under the import, those that are missing, and gives back the parts in their order. */
  const parts = async <T,>(what: Step, table: string, all: readonly T[], rowOf: (one: T) => Row & { children?: Record<string, Row[]> }): Promise<string[]> => {
    const ids: string[] = [];
    let done = 0;
    for (const [no, part] of inParts(all).entries()) {
      const key = `${what}/${String(no)}`;
      const there = partOf.get(key) ?? id(await firstOf(
        () => port.save("import_parts", { import_id: list, what, part_no: no }, { children: { [table]: part.map(rowOf) }, clientKey: keyOf("list-part", list, what, no) }),
        () => port.rows("import_parts", { where: [is("import_id", list), is("what", what), is("part_no", no)], limit: 1 }),
      ));
      partOf.set(key, there);
      ids.push(there);
      done += part.length;
      tell(what, done, all.length);
    }
    return ids;
  };
  /** The rows of the parts in the order they were given, by the order they were written in. */
  const rowsOf = async (table: string, ids: readonly string[], wanted: number): Promise<Row[]> => {
    const found = await port.rows(table, { where: [among("import_part_id", ids)] });
    const place = new Map(ids.map((p, i) => [p, i]));
    found.sort((a, b) => place.get(String(a["import_part_id"]))! - place.get(String(b["import_part_id"]))! || Number(a["id"]) - Number(b["id"]));
    if (found.length !== wanted) throw new Error(`${table}: ${String(found.length)} of ${String(wanted)} rows came with the list`);
    return found;
  };

  const people = await rowsOf("people", await parts("people", "people", plan.people, (p) => named({
    first_name: p.first, last_name: p.last, born_on: p.born, birth_year: p.birthYear, gender: p.gender, email: p.email, sign_in_email: p.signIn, phone: p.phone, street: p.street, zip: p.zip, town: p.town, country: p.country, note: p.note,
  })), plan.people.length);
  // Whoever moved is found by the name: an account must never reach somebody else.
  people.forEach((row, i) => {
    if (str(row["last_name"]) !== plan.people[i]!.last || (str(row["first_name"]) ?? null) !== plan.people[i]!.first) throw new Error("the people of the list are not in the order they were saved in");
  });
  const personId = (ref: Ref): string => (typeof ref === "string" ? ref : id(people[ref]!));

  const own = plan.homes.filter((h) => h.there === null);
  await parts("households", "households", own, (h) => ({ name: h.name, payer_id: h.payer === null ? null : personId(h.payer), children: { household_people: h.people.map((p) => ({ person_id: personId(p.person), as_what: p.as })) } }));
  for (const home of plan.homes.filter((h) => h.there !== null)) await intoHousehold(port, home.there!, home.people.map((p) => ({ id: personId(p.person), as: p.as })));

  // The highest number first: whoever joins meanwhile gets one beyond all of them.
  const top = plan.members.reduce((best, m, i) => (m.number > plan.members[best]!.number ? i : best), 0);
  const order = plan.members.map((_, i) => i).sort((a, b) => Number(b === top) - Number(a === top) || a - b);
  const memberRows = await rowsOf("members", await parts("members", "members", order.map((i) => plan.members[i]!), (m) => ({
    number_seq: m.number, person_id: personId(m.person), kind_id: names.kinds.get(m.kind), payer_id: m.payer === null ? null : personId(m.payer), joined_on: m.joined, leaves_on: m.leaves,
    children: {
      ...(m.departments.length === 0 ? {} : { department_members: m.departments.map((d) => ({ department_id: names.departments.get(d), from_on: m.joined, to_on: m.leaves })) }),
      ...(m.proof === null ? {} : { proofs: [{ what: m.proof.what, valid_until: m.proof.until, remind_on: m.proof.remind }] }),
      ...(m.free ? { fee_exceptions: [{ reason: options.words.free }] } : {}),
    },
  })), plan.members.length);
  // Whoever the club knew already, and had let go, is on its list again.
  await needAgain(port, ...plan.members.flatMap((m) => [m.person, m.payer]), ...plan.homes.map((h) => h.payer), ...plan.mandates.map((m) => m.payer), ...plan.open.map((o) => o.payer));
  const memberId = new Map(order.map((i, at) => [i, id(memberRows[at]!)]));
  const leaving = memberRows.filter((m) => day(m["leaves_on"]) !== null && m["state"] === "active").map(id);
  if (leaving.length > 0) await port.updateMany("members", leaving, { state: "leaving" }, { from: { state: "active" } });

  const mandates = await rowsOf("mandates", await parts("mandates", "mandates", plan.mandates, (m) => ({
    payer_id: personId(m.payer), old_reference: m.reference, typed_holder: m.holder, typed_iban: m.iban, typed_last4: m.last4, signed_on: m.signed, last_used_on: m.used, how: "imported",
  })), plan.mandates.length);
  // Which mandate a person pays by stands on the person, and each is another one: one change after the other.
  const payers = new Map((await port.rows("people", { where: [among("id", mandates.map((m) => m["payer_id"]))] })).map((p) => [id(p), p]));
  let set = 0;
  for (const mandate of mandates) {
    const payer = String(mandate["payer_id"]);
    if (idOf(payers.get(payer)?.["mandate_id"]) !== id(mandate)) {
      const from = Date.now();
      await port.update("people", payer, { mandate_id: id(mandate) });
      if (port.source === "live") await pause(Math.max(0, PACE - (Date.now() - from)));
    }
    set += 1;
    if (set % 10 === 0 || set === mandates.length) tell("accounts", set, mandates.length);
  }
  await openRun(port, list, plan, personId, memberId, options.words, (done, of) => tell("open", done, of));
  return importOf(port, await finish(port, list, "done"), null);
}

/** Two windows at one import save the same thing at the same moment: whoever is refused takes the row of the other one. */
async function firstOf(save: () => Promise<Row>, look: () => Promise<Row[]>): Promise<Row> {
  try {
    return await save();
  } catch (error) {
    const [there] = refusalOf(error) === null ? [] : await look();
    if (there === undefined) throw error;
    return there;
  }
}
/** The row of this import: a new one, the one that stopped, or the one that is in already. */
async function begin(port: StaffPort, plan: Plan, print: string, sheet: string): Promise<Row> {
  const all = await port.rows("imports", { order: "id.desc" });
  const [same] = all.filter((r) => r["plan"] === print && r["state"] !== "undone");
  if (same !== undefined && same["state"] !== "undoing") return same;
  const other = async (): Promise<UnderWay | null> => {
    const open = (await imports(port)).find((i) => ["writing", "undoing"].includes(i.state));
    return open === undefined ? null : new UnderWay(open);
  };
  try {
    // Taken back and brought in again it is another import, so its key counts those that were.
    const row = await port.save("imports", { sheet, plan: print, people_wanted: plan.members.length, under_way: "1" }, { clientKey: keyOf("list", print, all.filter((r) => r["plan"] === print).length) });
    return row;
  } catch (error) {
    if (refusalOf(error) === null) throw error;
    // Two people pressed at the same moment. With the same list they are at one import; with another one the second waits.
    const [mine] = await port.rows("imports", { where: [is("plan", print), among("state", ["writing", "done"])], order: "id.desc", limit: 1 });
    if (mine !== undefined) return mine;
    throw (await other()) ?? error;
  }
}
async function finish(port: StaffPort, list: string, state: "done" | "undone"): Promise<Row> {
  try {
    return await port.update("imports", list, { state, under_way: null });
  } catch (error) {
    // Somebody else finished it a moment earlier.
    const row = await port.row("imports", list);
    if (row?.["state"] === state) return row;
    throw error;
  }
}
/** Kinds and departments the list names and the club doesn't have yet. They stay when the list is taken back: they say nothing about anybody. */
async function makeNames(port: StaffPort, plan: Plan): Promise<{ kinds: Map<string, string>; departments: Map<string, string> }> {
  const by = async (table: string, wanted: readonly string[]): Promise<Map<string, string>> => {
    // Of two with one name the first one counts.
    const read = async () => new Map((await port.rows(table)).filter((r) => yes(r["active"])).reverse().map((r) => [bareWords(String(r["name"])), id(r)]));
    const there = await read();
    const made: string[] = [];
    for (const name of wanted) if (!there.has(bareWords(name))) made.push(id(await port.save(table, { name })));
    if (made.length === 0) return there;
    const now = await read();
    // Another window made the same one a moment earlier.
    const counts = new Set(now.values());
    for (const one of made) if (!counts.has(one)) await port.update(table, one, { active: false });
    return now;
  };
  return { kinds: await by("member_kinds", plan.kinds), departments: await by("departments", plan.departments) };
}
/** What was open before, as a run of its own that nobody was told of: the treasurer looks at it, announces it or throws it away. */
async function openRun(port: StaffPort, list: string, plan: Plan, personId: (ref: Ref) => string, memberId: Map<number, string>, words: BringIn["words"], onPart: (done: number, of: number) => void): Promise<void> {
  if (plan.open.length === 0) return;
  const [settings, [there]] = await Promise.all([club(port), port.rows("fee_runs", { where: [is("import_id", list)], limit: 1 })]);
  const dueOn = dueAfterNotice(addDays(today(port), 7), Math.max(14, num(settings?.["notice_days"]) ?? 21));
  const file = fileDays(dueOn);
  // Named after the year before: the runs of this year are all still to come.
  const term = String(Number(termAt("year", today(port), num(settings?.["year_starts_month"]) ?? 1)) - 1);
  const wanted = plan.open.reduce((sum, o) => sum + o.lines.reduce((all, l) => all + l.cents, 0), 0);
  const run = there ?? (await firstOf(
    () => port.save("fee_runs", { title: words.run, term, due_on: dueOn, file_from: file.from, file_until: file.until, file_last_call: file.lastCall, payers_wanted: plan.open.length, wanted: fromCents(wanted), import_id: list }),
    () => port.rows("fee_runs", { where: [is("import_id", list)], limit: 1 }),
  ));
  const debited = new Set(plan.mandates.map((m) => m.payer));
  const parts = new Set((await port.rows("fee_run_parts", { where: [is("run_id", id(run))] })).map((p) => num(p["part_no"])));
  let done = 0;
  for (const [at, part] of inParts(plan.open).entries()) {
    if (!parts.has(at + 1)) {
      const bills = part.map((o) => ({
        payer_id: personId(o.payer), way: debited.has(o.payer) ? "debit" : "transfer", due_on: day(run["due_on"]),
        children: { dues: o.lines.map((l) => ({ member_id: memberId.get(l.member), kind: "correction", text: words.open, amount: fromCents(l.cents) })) },
      }));
      await port.save("fee_run_parts", { run_id: id(run), part_no: at + 1 }, { children: { bills }, clientKey: keyOf("list-open", list, at) });
    }
    done += part.length;
    onPart(done, plan.open.length);
  }
}

// ── and out again ────────────────────────────────────────────────────────────
export type Used = "run" | "announced" | "paid" | "file" | "training" | "meeting" | "help" | "paper" | "gift" | "parents" | "answers" | "decided" | "newer" | "wrote";
/** What somebody did with the people of a list: the first such row, by the day it was made. */
export interface WhyNot { used: Used; on: string | null; n: number }
/**
 * Every table with a link to somebody of a list, and what a row in it means. What the list itself brought is told apart by its own
 * parts. Asked by the day the row was made: nobody could name these people before they were here.
 */
export const NAMED_IN: readonly (readonly [table: string, columns: readonly string[], used: Used])[] = [
  ["bills", ["payer_id"], "run"], ["debit_files", [], "file"], ["payments", ["payer_id"], "paid"], ["refunds", ["payer_id"], "paid"], ["arrears", ["payer_id"], "decided"], ["reminders", ["person_id"], "run"], ["debit_lines", ["payer_id"], "file"],
  ["group_members", ["person_id"], "training"], ["pickups", ["person_id"], "training"], ["attendance", ["person_id"], "training"], ["duty_people", ["person_id"], "help"], ["hours", ["person_id"], "help"],
  ["meeting_people", ["person_id", "told_id"], "meeting"], ["motions", ["person_id"], "meeting"], ["office_terms", ["person_id"], "meeting"],
  ["guardian_links", ["guardian_id", "person_id"], "parents"], ["consents", ["person_id", "given_by_id", "taken_by_id"], "answers"], ["photo_noes", ["person_id", "by_id"], "answers"], ["certificate_notes", ["person_id"], "paper"],
  ["notices", ["person_id", "guardian_id"], "wrote"], ["donations", ["person_id"], "gift"], ["receipts", ["person_id"], "gift"], ["messages", ["person_id"], "wrote"],
  ["proofs", ["person_id"], "paper"], ["fee_exceptions", ["member_id"], "newer"], ["mandates", ["payer_id"], "newer"], ["department_members", ["person_id"], "newer"], ["members", ["person_id", "payer_id"], "newer"], ["households", ["payer_id"], "newer"], ["household_people", ["person_id"], "newer"],
];
interface Rows { parts: string[]; people: Row[]; members: Row[]; households: Row[]; mandates: Row[]; runs: Row[] }
async function rowsIn(port: StaffPort, list: string): Promise<Rows> {
  const parts = (await port.rows("import_parts", { where: [is("import_id", list)] })).map(id);
  const of = (table: string) => port.rows(table, { where: [among("import_part_id", parts)] });
  const [people, members, households, mandates, runs] = await Promise.all([of("people"), of("members"), of("households"), of("mandates"), port.rows("fee_runs", { where: [is("import_id", list)] })]);
  return { parts, people, members, households, mandates, runs };
}
const canRead = (port: StaffPort, table: string) => port.me().can(table, "read");
/** Why a list can't be taken back any more, or null: somebody has done something with the people on it. */
export async function whyNot(port: StaffPort, list: string): Promise<WhyNot | null> {
  const [row, mine] = await Promise.all([port.row("imports", list), rowsIn(port, list)]);
  if (row === null) return null;
  const told = mine.runs.find((r) => !["writing", "checked"].includes(String(r["state"])));
  if (told !== undefined) return { used: "announced", on: dayAt(port, told["announced_at"]), n: num(told["payers"]) ?? 0 };
  const people = new Set(mine.people.map(id));
  const members = new Set(mine.members.map(id));
  const struck = mine.members.filter((m) => !["active", "leaving"].includes(String(m["state"])));
  if (struck.length > 0) return { used: "decided", on: null, n: struck.length };
  const runs = new Set(mine.runs.map(id));
  const came = { mandates: new Set(mine.mandates.map(id)), members, households: new Set(mine.households.map(id)) } as Record<string, Set<string>>;
  // The rows below a member and a household came in the same moment as those did.
  const below: Record<string, (r: Row) => boolean> = {
    bills: (r) => runs.has(String(r["run_id"])),
    proofs: (r) => sameSave(r, mine.members, "member_id"), fee_exceptions: (r) => sameSave(r, mine.members, "member_id"), department_members: (r) => sameSave(r, mine.members, "member_id"),
    household_people: (r) => sameSave(r, mine.households, "household_id") || !came["households"]!.has(String(r["household_id"])),
  };
  const since = new Date(Date.parse(String(row["created_at"])) - 1_000).toISOString();
  for (const [table, columns, used] of NAMED_IN) {
    if (columns.length === 0 || !canRead(port, table)) continue;
    const found = (await port.rows(table, { where: [{ column: "created_at", op: "gte", value: since }] })).filter((r) => {
      // A message that still waits (a proof that ends next year) was sent to nobody: it lets go of a person who goes.
      if (came[table]?.has(id(r)) === true || below[table]?.(r) === true || (table === "messages" && r["sent_at"] == null)) return false;
      return columns.some((c) => (c === "member_id" ? members : people).has(idOf(r[c]) ?? ""));
    });
    if (found.length > 0) return { used, on: dayAt(port, found[0]!["created_at"]), n: found.length };
  }
  return null;
}
/** A row that was written in one save with the one it hangs off, and not added to it later. */
const MOMENT = 60_000;
const sameSave = (row: Row, parents: readonly Row[], link: string): boolean => {
  const parent = parents.find((p) => id(p) === String(row[link]));
  return parent !== undefined && Math.abs(Date.parse(String(row["created_at"])) - Date.parse(String(parent["created_at"]))) < MOMENT;
};

export class StillUsed extends Error {
  readonly why: WhyNot;
  constructor(why: WhyNot) {
    super("the people of this list are in use");
    this.name = "StillUsed";
    this.why = why;
  }
}
/** Many rows at once: all of them, or none. */
async function removeAll(port: StaffPort, table: string, ids: readonly string[], onPart: (n: number) => void): Promise<void> {
  if (port.source === "sample") for (const one of ids) await port.remove(table, one);
  if (port.source === "sample") return onPart(ids.length);
  const { connectionId, table: real } = await port.place(table);
  for (const part of inParts(ids)) {
    await port.call("POST", `/api/v1/data/${encodeURIComponent(connectionId)}/${encodeURIComponent(real)}/bulk`, { action: "delete", ids: part });
    onPart(part.length);
  }
}
/**
 * Takes a list back: everything that came with it goes, what was changed on it since too. Whoever was here before stays as they
 * are. Stopped in the middle, the same press goes on. Refused (`StillUsed`) once somebody has done something with these people.
 */
export async function takeBack(port: StaffPort, list: string, onPart?: (done: number, of: number) => void): Promise<Import> {
  const row = await port.row("imports", list);
  if (row === null) throw new Error("there is no such import");
  if (row["state"] === "undone") return importOf(port, row, null);
  if (row["state"] !== "undoing") {
    const why = await whyNot(port, list);
    if (why !== null) throw new StillUsed(why);
    try {
      await port.update("imports", list, { state: "undoing", under_way: "1" });
    } catch (error) {
      const open = (await imports(port)).find((i) => i.id !== list && ["writing", "undoing"].includes(i.state));
      if (refusalOf(error) !== null && open !== undefined) throw new UnderWay(open);
      if (refusalOf(error) === null || (await port.row("imports", list))?.["state"] !== "undoing") throw error;
    }
  }
  // A part that was on its way when the word came may have landed after the first look: so it is looked at until nothing is left.
  for (let round = 0; round < 3; round += 1) {
    const mine = await rowsIn(port, list);
    if (mine.parts.length === 0 && mine.runs.length === 0) break;
    const under = (table: string, column: string, rows: readonly Row[]) => (rows.length === 0 ? Promise.resolve([]) : port.rows(table, { where: [among(column, rows.map(id))] }));
    const [dues, bills, runParts, places, proofs, exceptions, homes, alsoHomes, paying] = await Promise.all([
      under("dues", "run_id", mine.runs), under("bills", "run_id", mine.runs), under("fee_run_parts", "run_id", mine.runs), under("department_members", "member_id", mine.members), under("proofs", "member_id", mine.members), under("fee_exceptions", "member_id", mine.members),
      under("household_people", "household_id", mine.households), under("household_people", "person_id", mine.people), under("people", "mandate_id", mine.mandates),
    ]);
    // A mail that waits for the day a proof ends has its address written on it already: it goes with the proof.
    const waiting = (await under("messages", "proof_id", proofs)).filter((m) => m["sent_at"] == null);
    const all: readonly (readonly [string, readonly string[]])[] = [
      ["messages", waiting.map(id)],
      ["dues", dues.map(id)], ["bills", bills.map(id)], ["fee_run_parts", runParts.map(id)], ["fee_runs", mine.runs.map(id)], ["proofs", proofs.map(id)], ["fee_exceptions", exceptions.map(id)], ["department_members", places.map(id)], ["members", mine.members.map(id)],
      ["household_people", [...new Set([...homes, ...alsoHomes].map(id))]], ["households", mine.households.map(id)], ["mandates", mine.mandates.map(id)], ["people", mine.people.map(id)], ["import_parts", mine.parts],
    ];
    const of = all.reduce((n, [, ids]) => n + ids.length, 0) + paying.length;
    let done = 0;
    const step = (n: number) => onPart?.((done += n), of);
    for (const [table, ids] of all) {
      if (table === "mandates" && paying.length > 0) {
        await port.updateMany("people", paying.map(id), { mandate_id: null });
        step(paying.length);
      }
      if (ids.length > 0) await removeAll(port, table, ids, step);
    }
  }
  return importOf(port, await finish(port, list, "undone"), null);
}
