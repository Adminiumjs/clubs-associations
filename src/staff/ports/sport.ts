/**
 * Departments and training: a trainer's own groups, who came, who helps, and the figures of a day. Its screens read and save
 * through here. A part of it that an Adminium does not know yet (an older set-up of this app) is left out, never an error.
 */
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import type { FeeInput } from "../../fees/index.ts";
import { hoursOfShift, minutesOf, outOfDate, owing, seasonOf, type FigureInput, type HoursRow, type Owes, type Shift } from "../../figures/index.ts";
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { refusalOf, today, type Condition, type StaffPort } from "../port.ts";
import { cents, sheetOf } from "./money.ts";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const eq = (column: string, value: unknown): Condition => ({ column, op: "eq", value });
const id = (v: unknown): string => String(v);
const can = (port: StaffPort, table: string, action: "read" | "create" | "update" = "read"): boolean => port.me().can(table, action);
const read = (port: StaffPort, table: string, ...where: Condition[]): Promise<Row[]> => (can(port, table) ? port.rows(table, where.length === 0 ? {} : { where }) : Promise.resolve([]));
/** Rows by a long list of ids, some at a time. */
async function among(port: StaffPort, table: string, column: string, ids: readonly string[]): Promise<Row[]> {
  const some = [...new Set(ids)];
  const out: Row[] = [];
  for (let i = 0; i < some.length; i += 80) out.push(...(await read(port, table, { column, op: "in", value: some.slice(i, i + 80) })));
  return out;
}
const holds = (row: Row, on: string): boolean => (day(row["from_on"]) ?? "0000") <= on && (day(row["to_on"]) ?? "9999") >= on;
/** Made twice because an answer was lost, or by two people at once: what is there is taken. */
const madeAlready = (error: unknown): boolean => {
  const no = refusalOf(error);
  return no !== null && (no.reason === "taken" || no.code === "UNIQUE_VIOLATION" || no.code === "CONFLICT");
};

/** The groups of whoever is signed in; Adminium gives them no others. */
export const myGroups = (port: StaffPort): Promise<Row[]> => port.rows("groups", { order: "position.asc" });
export const listOf = (port: StaffPort, group: string): Promise<Row[]> => port.rows("group_members", { where: [eq("group_id", group)], order: "name.asc" });
export const trainingsFrom = (port: StaffPort, at: number, group?: string): Promise<Row[]> =>
  port.rows("trainings", { where: [{ column: "starts_at", op: "gte", value: new Date(at).toISOString() }, ...(group === undefined ? [] : [eq("group_id", group)])], order: "starts_at.asc" });

// ── who is here ──────────────────────────────────────────────────────────────
export type Mark = "here" | "away" | "excused";
/** One tick beside a name; pressed again it is changed, never made twice. */
export async function mark(port: StaffPort, training: string, groupMember: Row, how: Mark): Promise<Row> {
  const look = async () => (await port.rows("attendance", { where: [eq("training_id", training), eq("group_member_id", groupMember["id"])] }))[0];
  const put = (there: Row): Promise<Row> => (there["mark"] === how ? Promise.resolve(there) : port.update("attendance", id(there["id"]), { mark: how }));
  const there = await look();
  if (there !== undefined) return put(there);
  try {
    return await port.save("attendance", { training_id: training, person_id: groupMember["person_id"], group_member_id: groupMember["id"], mark: how });
  } catch (error) {
    const now = madeAlready(error) ? await look() : undefined;
    if (now === undefined) throw error;
    return put(now);
  }
}
export interface Hall {
  training: Row;
  group: Row;
  /** Everybody whose place in the group holds on that day, by first name. */
  list: Row[];
  /** What is written down already, by place in the group. */
  marks: Map<string, Row>;
  guests: Row[];
}
export const firstName = (row: Row): string => (str(row["name"]) ?? "").split(" ")[0] ?? "";
export async function hallOf(port: StaffPort, training: string): Promise<Hall | null> {
  const row = await port.row("trainings", training);
  if (row === null) return null;
  const [group, list, marks, guests] = await Promise.all([
    port.row("groups", id(row["group_id"])), listOf(port, id(row["group_id"])), port.rows("attendance", { where: [eq("training_id", training)] }), read(port, "training_guests", eq("training_id", training)),
  ]);
  if (group === null) return null;
  const on = dayIn(id(row["starts_at"]), port.zone());
  const marked = new Map(marks.map((m) => [id(m["group_member_id"]), m]));
  // Whoever left the group since stays on the lists of the days they were marked on.
  const here = list.filter((m) => marked.has(id(m["id"])) || (yes(m["active"]) && (day(m["ends_on"]) ?? "9999") >= on));
  return { training: row, group, marks: marked, guests, list: here.sort((a, b) => (str(a["name"]) ?? "").localeCompare(str(b["name"]) ?? "") || id(a["id"]).localeCompare(id(b["id"]))) };
}
/** The training took place: what is on its list counts. Pressed again it stays as it is; one that was called off meanwhile stays called off. */
export async function held(port: StaffPort, training: string): Promise<Row | null> {
  const row = await port.row("trainings", training);
  return row === null || row["state"] !== "planned" ? row : port.update("trainings", training, { state: "held" }, { state: "planned" });
}
/** A first name on the list of a day; the same press sent again finds its row. */
export const guest = (port: StaffPort, training: string, name: string, clientKey: string): Promise<Row> => port.save("training_guests", { training_id: training, name: name.trim() }, { clientKey });
export const knowsGuest = (port: StaffPort, row: Row): Promise<Row> => port.update("training_guests", id(row["id"]), { settled: true });

// ── a trainer's days ─────────────────────────────────────────────────────────
const MINUTE = 60_000;
/** A list is still asked for so long. */
export const OPEN_DAYS = 14;
export interface Days {
  groups: Map<string, Row>;
  /** Running, or about to start: the one page a trainer wants in the hall. */
  now: Row[];
  today: Row[];
  /** Past, and nobody has said who came. */
  open: Row[];
  next: Row[];
  /** Trains nobody any more: the day their last place ended. Null where Adminium does not say. */
  ended: { on: string; groups: number } | null;
}
export async function daysOf(port: StaffPort): Promise<Days> {
  const now = port.now();
  const on = today(port);
  const [groups, all, staff] = await Promise.all([myGroups(port), trainingsFrom(port, now - OPEN_DAYS * 1_440 * MINUTE), port.me().roles.includes("trainer") ? read(port, "group_staff") : []]);
  const mine = byId(groups);
  const known = all.filter((t) => mine.has(id(t["group_id"])));
  const [from, to] = [(t: Row) => Date.parse(id(t["starts_at"])), (t: Row) => Date.parse(id(t["ends_at"]))];
  const dayOf = (t: Row) => dayIn(id(t["starts_at"]), port.zone());
  const last = staff.filter((s) => s["user_id"] === port.me().id).map((s) => day(s["to_on"]) ?? "9999");
  const latest = last.sort().at(-1);
  return {
    groups: mine,
    now: known.filter((t) => t["state"] !== "cancelled" && from(t) - 45 * MINUTE <= now && now <= to(t) + 30 * MINUTE),
    today: known.filter((t) => dayOf(t) === on),
    open: known.filter((t) => t["state"] === "planned" && dayOf(t) < on).reverse(),
    next: known.filter((t) => dayOf(t) > on),
    ended: groups.length > 0 || latest === undefined || latest >= on ? null : { on: latest, groups: last.filter((d) => d === latest).length },
  };
}
/** "We train today all the same": a training nobody planned, from now on, for as long as the group's last one was. */
export async function trainNow(port: StaffPort, group: Row, like?: Row): Promise<Row> {
  // Pressed twice, or by both trainers: the one that is running is taken.
  const running = (await trainingsFrom(port, port.now() - 60 * MINUTE, id(group["id"]))).find((t) => t["state"] === "planned" && Date.parse(id(t["starts_at"])) <= port.now());
  if (running !== undefined) return running;
  const step = 5 * MINUTE;
  const start = Math.floor(port.now() / step) * step;
  const long = like === undefined ? 90 * MINUTE : Date.parse(id(like["ends_at"])) - Date.parse(id(like["starts_at"]));
  const place = str(like?.["place"]) ?? str(group["place_text"]);
  return port.save("trainings", { group_id: group["id"], starts_at: new Date(start).toISOString(), ends_at: new Date(start + long).toISOString(), ...(place === null ? {} : { place }) });
}
export const callOff = (port: StaffPort, training: Row, why: string): Promise<Row> => port.update("trainings", id(training["id"]), { state: "cancelled", why: why.trim() }, { state: "planned" });
/** It takes place after all: whoever has read that it is off has to hear that too. */
export const callOn = (port: StaffPort, training: Row): Promise<Row> => port.update("trainings", id(training["id"]), { state: "planned", ...(tellsMoves(training) ? { told_at: new Date(port.now()).toISOString() } : {}) }, { state: "cancelled" });
export interface Move { day: string; from: string; to: string; place: string }
/** The families hear of a new time and place together, once for each press. False: this Adminium has no such mail, and somebody has to tell them. */
export const tellsMoves = (training: Row): boolean => "told_at" in training;
export function moveOf(port: Pick<StaffPort, "zone">, training: Row): Move {
  const at = (v: unknown) => new Intl.DateTimeFormat("en-GB", { timeZone: port.zone(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(id(v)));
  return { day: dayIn(id(training["starts_at"]), port.zone()), from: at(training["starts_at"]), to: at(training["ends_at"]), place: str(training["place"]) ?? "" };
}
export async function moveTraining(port: StaffPort, training: Row, to: Move): Promise<Row> {
  const was = moveOf(port, training);
  const time = to.day !== was.day || to.from !== was.from || to.to !== was.to;
  const place = to.place.trim() !== was.place;
  if (!time && !place) return training;
  const start = instantIn(to.day, to.from, port.zone());
  // An end before the start is one after midnight.
  const end = instantIn(to.to <= to.from ? addDays(to.day, 1) : to.day, to.to, port.zone());
  return port.update("trainings", id(training["id"]), {
    ...(time ? { starts_at: start, ends_at: end, time_by_hand: true } : {}), ...(place ? { place: to.place.trim() || null, place_by_hand: true } : {}),
    ...(tellsMoves(training) ? { told_at: new Date(port.now()).toISOString() } : {}),
  }, { state: "planned" });
}
export const mayMoveTime = (port: StaffPort): boolean => can(port, "trainings", "create");

// ── what a trainer has to know ───────────────────────────────────────────────
export const keepsNotes = (port: StaffPort): boolean => can(port, "child_notes");
/** Opens the note of one child. Adminium writes down who opened it and when, so it is read only when somebody asks for it. */
export const noteOf = async (port: StaffPort, place: Row): Promise<Row | null> => (await port.rows("child_notes", { where: [eq("group_member_id", place["id"])] }))[0] ?? null;
export interface Note { call_name: string; call_phone: string; care: string; goes: string; fetched_by: string; said_by: string }
export async function saveNote(port: StaffPort, place: Row, typed: Note, there: Row | null): Promise<Row> {
  const empty = [typed.call_name, typed.call_phone, typed.care, typed.goes].every((v) => v.trim() === "");
  const text = (v: string) => (v.trim() === "" ? null : v.trim());
  const values = { call_name: text(typed.call_name), call_phone: text(typed.call_phone), care: text(typed.care), goes: text(typed.goes), fetched_by: typed.goes === "named" ? text(typed.fetched_by) : null, said_by: typed.said_by.trim(), said_on: today(port) };
  // The mark on the list comes first: a list that says "something to know" too early is better than one that keeps quiet.
  if (!empty && !yes(place["has_note"])) await port.update("group_members", id(place["id"]), { has_note: true });
  const row = there === null ? await port.save("child_notes", { group_member_id: place["id"], ...values }) : await port.update("child_notes", id(there["id"]), values);
  if (empty && yes(place["has_note"])) await port.update("group_members", id(place["id"]), { has_note: false });
  return row;
}

// ── certificates of conduct ──────────────────────────────────────────────────
/** Until when the last look at somebody's certificate counts, by their sign-in. Null: this Adminium does not tell whoever asks. */
export async function standing(port: StaffPort): Promise<Map<string, string> | null> {
  if (!can(port, "certificate_notes")) return null;
  const notes = await port.rows("certificate_notes");
  if (notes.some((n) => !("user_id" in n))) return null;
  const out = new Map<string, string>();
  for (const n of notes) {
    const [user, next] = [str(n["user_id"]), day(n["next_on"])];
    if (user === null || next === null || day(n["last_duty_on"]) !== null) continue;
    if ((out.get(user) ?? "") < next) out.set(user, next);
  }
  return out;
}
/** Could somebody under 18 be in this group? One without years goes by who is in it; a year nobody knows counts as yes. */
export function withMinors(group: Row, on: string, list: readonly Row[] = []): boolean {
  const adult = (year: number | null) => year !== null && Number(on.slice(0, 4)) - year > 18;
  const to = num(group["born_to"]);
  const inside = list.filter((m) => m["group_id"] === group["id"] && yes(m["active"]));
  return !(to !== null ? adult(to) : inside.length > 0 && inside.every((m) => adult(num(m["birth_year"]))));
}
export interface Uncertain { user: string; /** The day the last look ran out; null: nobody has looked. */ until: string | null; groups: Row[]; /** The next training, and what it is about. */ next: Row | null }
/** Whoever trains minors and has shown no certificate that counts on the day of the next training, the next one first. */
export async function withoutCertificate(port: StaffPort, given?: { groups: readonly Row[]; staff: readonly Row[]; next: readonly Row[]; list: readonly Row[] }): Promise<Uncertain[] | null> {
  const on = today(port);
  const looks = await standing(port);
  if (looks === null) return null;
  const { groups, staff, next, list } = given ?? { groups: await myGroups(port), staff: await read(port, "group_staff"), next: (await trainingsFrom(port, port.now())).filter((t) => t["state"] === "planned"), list: await read(port, "group_members") };
  const young = byId(groups.filter((g) => yes(g["active"]) && withMinors(g, on, list)));
  const found = new Map<string, Uncertain>();
  for (const s of staff) {
    const group = young.get(id(s["group_id"]));
    if (group === undefined || (day(s["to_on"]) ?? "9999") < on) continue;
    const user = id(s["user_id"]);
    const training = next.find((t) => t["group_id"] === group["id"]) ?? null;
    const until = looks.get(user) ?? null;
    if (until !== null && until >= (training === null ? on : dayIn(id(training["starts_at"]), port.zone()))) continue;
    const one = found.get(user) ?? { user, until, groups: [], next: null };
    if (!one.groups.includes(group)) one.groups.push(group);
    if (training !== null && (one.next === null || id(training["starts_at"]) < id(one.next["starts_at"]))) one.next = training;
    found.set(user, one);
  }
  return [...found.values()].sort((a, b) => id(a.next?.["starts_at"] ?? "9").localeCompare(id(b.next?.["starts_at"] ?? "9")));
}

// ── a department ─────────────────────────────────────────────────────────────
/** Names by sign-in. Null: Adminium does not tell whoever asks. */
export const namesOf = async (port: StaffPort): Promise<Map<string, string> | null> => {
  const list = await port.signIns().catch(() => null);
  const me = port.me();
  return list === null ? (me.id === null ? null : new Map([[me.id, me.name]])) : new Map(list.map((p) => [p.id, p.name]));
};
export interface Department {
  departments: Row[];
  department: Row | null;
  groups: Row[];
  /** Everybody who trains or trained one of them. */
  staff: Row[];
  slots: Row[];
  /** Whoever is in the department today, or will be. */
  places: Row[];
  /** Places in the groups that hold. */
  list: Row[];
  guests: Row[];
  trainings: Map<string, Row>;
  names: Map<string, string>;
  uncertain: Uncertain[];
  /** Whether trainers' certificates can be told at all. */
  knowsStanding: boolean;
  addresses: ReadonlyMap<string, string>;
}
export async function departmentOf(port: StaffPort, wanted: string | null): Promise<Department> {
  const on = today(port);
  const [departments, all, staff, slots, trainings, guests, names, addresses] = await Promise.all([
    port.rows("departments", { order: "position.asc" }), myGroups(port), read(port, "group_staff"), read(port, "training_slots"),
    trainingsFrom(port, port.now() - 1_440 * MINUTE * OPEN_DAYS), read(port, "training_guests", eq("settled", false)), namesOf(port), port.addresses().catch(() => null),
  ]);
  const group = all.find((g) => id(g["id"]) === wanted);
  const active = departments.filter((d) => yes(d["active"] ?? true));
  const department = active.find((d) => id(d["id"]) === (group === undefined ? wanted : id(group["department_id"]))) ?? active[0] ?? null;
  const groups = all.filter((g) => department !== null && g["department_id"] === department["id"] && yes(g["active"])).sort((a, b) => (num(b["born_from"]) ?? 0) - (num(a["born_from"]) ?? 0) || id(a["name"]).localeCompare(id(b["name"])));
  const ids = groups.map((g) => id(g["id"]));
  const [places, list] = await Promise.all([department === null ? [] : port.rows("department_members", { where: [eq("department_id", department["id"])], order: "name.asc" }), among(port, "group_members", "group_id", ids)]);
  const mine = staff.filter((s) => ids.includes(id(s["group_id"])));
  const coming = trainings.filter((t) => t["state"] === "planned" && Date.parse(id(t["ends_at"])) >= port.now());
  const uncertain = await withoutCertificate(port, { groups, staff: mine, next: coming, list });
  const known = byId(trainings);
  return {
    departments: active, department, groups, staff: mine, slots: slots.filter((s) => ids.includes(id(s["group_id"])) && yes(s["active"]) && (day(s["to_on"]) ?? "9999") >= on),
    places: places.filter((p) => (day(p["to_on"]) ?? "9999") >= on), list: list.filter((m) => yes(m["active"]) && (day(m["ends_on"]) ?? "9999") >= on).sort((a, b) => id(a["name"]).localeCompare(id(b["name"]))),
    guests: guests.filter((g) => ids.includes(id(known.get(id(g["training_id"]))?.["group_id"]))), trainings: known,
    names: names ?? new Map(), uncertain: uncertain ?? [], knowsStanding: uncertain !== null, addresses: addresses ?? new Map(),
  };
}
/** Who trains a group on a day; whoever leads it first. */
export const trainersOf = (staff: readonly Row[], group: Row, on: string): Row[] => staff.filter((s) => s["group_id"] === group["id"] && holds(s, on)).sort((a, b) => Number(b["task"] === "head") - Number(a["task"] === "head") || id(a["id"]).localeCompare(id(b["id"])));
/** The day since when nobody trains it: the day after the last one ended. */
export const nobodySince = (staff: readonly Row[], group: Row, on: string): string | null => {
  const last = staff.filter((s) => s["group_id"] === group["id"]).flatMap((s) => day(s["to_on"]) ?? []).filter((d) => d < on).sort().at(-1);
  return last === undefined ? null : addDays(last, 1);
};
/** Does this year of birth fit, and if not, which side is it on? */
export function fits(group: Row, born: number | null): "yes" | "early" | "late" {
  const [from, to] = [num(group["born_from"]), num(group["born_to"])];
  if (born === null) return "yes";
  return to !== null && born > to ? "early" : from !== null && born < from ? "late" : "yes";
}
export const outOf = (port: StaffPort, place: Row): Promise<Row> => port.update("group_members", id(place["id"]), { active: false });
export const newTrainer = (port: StaffPort, group: string, user: string, until: string | null): Promise<Row> => port.save("group_staff", { group_id: group, user_id: user, task: "head", from_on: today(port), to_on: until });
/** One more year for whoever ends: every place of theirs that ends on that day, in these groups. */
export async function goesOn(port: StaffPort, places: readonly Row[], until: string): Promise<void> {
  for (const p of places) if ((day(p["to_on"]) ?? "9999") < until) await port.update("group_staff", id(p["id"]), { to_on: until });
}

// ── helping ──────────────────────────────────────────────────────────────────
export interface Occasion { key: string; name: string; day: string; duties: Row[] }
export interface Helping {
  club: Row | null;
  startsMonth: number;
  occasions: Occasion[];
  /** Helpers by duty. */
  helpers: Map<string, Row[]>;
  hours: Row[];
  departments: Row[];
  /** Whom a name is known of, by member. */
  members: Map<string, Row>;
  names: (row: Row) => string | null;
}
/** What belongs together: the shifts of one party, or a duty that stands alone. */
export function occasionsOf(duties: readonly Row[]): Occasion[] {
  const out = new Map<string, Occasion>();
  for (const d of duties) {
    const on = day(d["day"])!;
    const name = str(d["event"]) ?? null;
    const key = `${on}/${name ?? ""}`;
    const one = out.get(key) ?? { key: id(d["id"]), name: name ?? "", day: on, duties: [] };
    one.duties.push(d);
    out.set(key, one);
  }
  for (const o of out.values()) o.duties.sort((a, b) => id(a["starts_at"] ?? "9").localeCompare(id(b["starts_at"] ?? "9")) || Number(a["id"]) - Number(b["id"]));
  return [...out.values()].sort((a, b) => a.day.localeCompare(b.day));
}
/** Everything about helping since the day given: the parties before it are over and counted. */
export async function helping(port: StaffPort, since: string): Promise<Helping> {
  const office = can(port, "people");
  const [club, duties, hours, departments, places, people, members] = await Promise.all([
    can(port, "settings") ? port.rows("settings", { limit: 1 }) : [], port.rows("duties", { where: [{ column: "day", op: "gte", value: since }] }), port.rows("hours", { where: [{ column: "day", op: "gte", value: since }] }),
    port.rows("departments", { order: "position.asc" }), office ? [] : read(port, "department_members"), office ? port.rows("people") : [], office ? port.rows("members") : [],
  ]);
  const helpers = await among(port, "duty_people", "duty_id", duties.map((d) => id(d["id"])));
  const byPerson = byId(people);
  const known = new Map<string, Row>(office ? members.map((m) => [id(m["id"]), { ...m, name: byPerson.get(id(m["person_id"]))?.["name"], birth_year: byPerson.get(id(m["person_id"]))?.["birth_year"], member_no: m["number_seq"], member_id: m["id"] }]) : places.map((p) => [id(p["member_id"]), p]));
  return {
    club: club[0] ?? null, startsMonth: num(club[0]?.["year_starts_month"]) ?? 1, occasions: occasionsOf(duties), helpers: groupBy(helpers, "duty_id"), hours, departments: departments.filter((d) => yes(d["active"] ?? true)), members: known,
    names: (row) => str(row["name"]) ?? str(known.get(id(row["member_id"]))?.["name"]),
  };
}
export const isThere = (h: Row): boolean => h["state"] === "coming" || h["state"] === "done";
export interface NewDuty { title: string; event: string; day: string; from: string; to: string; place: string; wanted: number; department: string | null }
export function dutyValues(port: Pick<StaffPort, "zone">, d: NewDuty, knowsEvent: boolean): Row {
  const times = d.from !== "" && d.to !== "";
  return {
    title: d.title.trim(), ...(knowsEvent ? { event: d.event.trim() || null } : {}), day: d.day, place: d.place.trim() || null, people_wanted: d.wanted, department_id: d.department,
    starts_at: d.from === "" ? null : instantIn(d.day, d.from, port.zone()), ends_at: times ? instantIn(d.to <= d.from ? addDays(d.day, 1) : d.day, d.to, port.zone()) : null,
  };
}
/** Lets members put their names down, for every shift of the day that is not open yet. */
export async function openFor(port: StaffPort, duties: readonly Row[]): Promise<void> {
  for (const d of duties) if (!yes(d["open"])) await port.update("duties", id(d["id"]), { open: true });
}
/** On the list, by hand: whoever is there already, asked or sent away before, comes now. */
export async function comes(port: StaffPort, duty: string, member: Row): Promise<void> {
  const member_id = id(member["member_id"] ?? member["id"]);
  const look = async () => (await port.rows("duty_people", { where: [eq("duty_id", duty), eq("member_id", member_id)] }))[0];
  const put = async (there: Row): Promise<void> => void (isThere(there) ? there : await port.update("duty_people", id(there["id"]), { state: "coming" }));
  const there = await look();
  if (there !== undefined) return put(there);
  try {
    await port.save("duty_people", { duty_id: duty, member_id, person_id: member["person_id"], state: "coming" });
  } catch (error) {
    const now = madeAlready(error) ? await look() : undefined;
    if (now === undefined) throw error;
    await put(now);
  }
}
export const setHelper = (port: StaffPort, helper: Row, state: "coming" | "not_come"): Promise<Row> => port.update("duty_people", id(helper["id"]), { state });
/** To another shift: the same row, so that nobody stands on two lists. Whoever is on the other one already only leaves this one. */
export async function moveHelper(port: StaffPort, helper: Row, to: string, there: readonly Row[]): Promise<void> {
  const other = there.find((h) => h["member_id"] === helper["member_id"]);
  if (other === undefined) return void (await port.update("duty_people", id(helper["id"]), { duty_id: to, state: "coming" }));
  if (!isThere(other)) await port.update("duty_people", id(other["id"]), { state: "coming" });
  await setHelper(port, helper, "not_come");
}
export const shiftOf = (d: Row): Shift => ({ id: id(d["id"]), title: str(d["title"]) ?? "", day: day(d["day"])!, startsAt: str(d["starts_at"]), endsAt: str(d["ends_at"]), departmentId: idOf(d["department_id"]) });
export const hoursRow = (h: Row): HoursRow => ({ id: id(h["id"]), memberId: id(h["member_id"]), day: day(h["day"])!, minutes: num(h["minutes"]) ?? 0, state: id(h["state"]), dutyId: idOf(h["duty_id"]), departmentId: idOf(h["department_id"]) });
/**
 * Counts a day of helpers: who was here is written down, and each gets the hours of their shifts. Whatever is there already is
 * left, so a press after a broken line goes on where the first one stopped. `long` says how long a shift without times was.
 */
export async function countDay(port: StaffPort, duties: readonly Row[], here: (helper: Row) => boolean, startsMonth: number, long: ReadonlyMap<string, number> = new Map()): Promise<{ people: number; minutes: number }> {
  const ids = duties.map((d) => id(d["id"]));
  const [helpers, there] = [await among(port, "duty_people", "duty_id", ids), await among(port, "hours", "duty_id", ids)];
  const counted = new Set<string>();
  let minutes = 0;
  for (const d of duties) {
    const shift = shiftOf(d);
    const mine = helpers.filter((h) => h["duty_id"] === d["id"] && (isThere(h) || h["state"] === "not_come"));
    for (const h of mine) {
      const state = here(h) ? "done" : "not_come";
      if (h["state"] !== state) await port.update("duty_people", id(h["id"]), { state });
    }
    const each = minutesOf(shift) ?? long.get(shift.id) ?? null;
    for (const h of mine) if (here(h)) counted.add(id(h["member_id"]));
    minutes += (each ?? 0) * mine.filter(here).length;
    for (const w of hoursOfShift(shift, mine.map((h) => ({ id: id(h["id"]), memberId: id(h["member_id"]), personId: id(h["person_id"]), here: here(h) })), there.map(hoursRow), startsMonth, each))
      try {
        await port.save("hours", { member_id: w.memberId, person_id: w.personId, duty_id: w.dutyId, department_id: w.departmentId, day: w.day, season: w.season, minutes: w.minutes, what: w.what, state: "confirmed" });
      } catch (error) {
        if (!madeAlready(error)) throw error;
      }
  }
  return { people: counted.size, minutes };
}
/** Hours by hand, for a member who helped without a list. */
export const giveHours = (port: StaffPort, member: Row, work: { what: string; day: string; minutes: number; department: string | null }, startsMonth: number): Promise<Row> =>
  port.save("hours", { member_id: id(member["member_id"] ?? member["id"]), person_id: member["person_id"], department_id: work.department, day: work.day, season: seasonOf(work.day, startsMonth), minutes: work.minutes, what: work.what.trim(), state: "confirmed" });
export const confirmHours = (port: StaffPort, note: Row): Promise<Row> => port.update("hours", id(note["id"]), { state: "confirmed" }, undefined, { state: "noted" });
export const refuseHours = (port: StaffPort, note: Row, why: string): Promise<Row> => port.update("hours", id(note["id"]), { state: "refused", refused_why: why.trim() || null }, undefined, { state: "noted" });

// ── what a season still asks ─────────────────────────────────────────────────
export interface Season { name: string; owes: Map<string, Owes>; members: Row[]; people: Map<string, Row>; stale: Map<number | null, string[]> }
/** Who still owes hours: for whoever sees the members and the fee sheet, the board and the secretary. */
export const seesSeason = (port: StaffPort): boolean => can(port, "fee_rules") && can(port, "members") && can(port, "people");
export async function season(port: StaffPort, on = today(port)): Promise<Season> {
  const all = (table: string) => read(port, table);
  const [settings, sheet, rules, kinds, people, members, departments, proofs, exceptions, hours] = await Promise.all([
    all("settings"), sheetOf(port), all("fee_rules"), all("member_kinds"), all("people"), all("members"), all("department_members"), all("proofs"), all("fee_exceptions"), all("hours"),
  ]);
  const start = num(settings[0]?.["year_starts_month"]) ?? 1;
  const codes = byId(rules);
  const input: Omit<FeeInput, "run" | "charges" | "last" | "answers"> = {
    club: { yearStartsMonth: start }, sheet,
    kinds: kinds.map((k) => ({ id: id(k["id"]), pays: yes(k["pays"]) })),
    people: people.map((p) => ({ id: id(p["id"]), bornOn: day(p["born_on"]) })),
    members: members.filter((m) => !["struck", "excluded", "died"].includes(id(m["state"]))).map((m) => ({ id: id(m["id"]), personId: id(m["person_id"]), kindId: id(m["kind_id"]), joinedOn: day(m["joined_on"])!, leavesOn: day(m["leaves_on"]) })),
    departments: departments.map((d) => ({ memberId: id(d["member_id"]), departmentId: id(d["department_id"]), from: day(d["from_on"])!, to: day(d["to_on"]) })),
    proofs: proofs.map((p) => ({ memberId: id(p["member_id"]), what: p["what"] as "student", validUntil: day(p["valid_until"])! })),
    exceptions: exceptions.map((e) => ({ id: id(e["id"]), memberId: id(e["member_id"]), code: idOf(e["rule_id"]) === null ? null : str(codes.get(id(e["rule_id"]))?.["code"]), term: str(e["term"]), until: day(e["until"]), amount: e["amount"] === null ? null : cents(e["amount"]), reason: id(e["reason"]) })),
    hours: hours.filter((h) => h["state"] === "confirmed").map((h) => ({ memberId: id(h["member_id"]), day: day(h["day"])!, minutes: num(h["minutes"]) ?? 0, departmentId: idOf(h["department_id"]) })),
  };
  const name = seasonOf(on, start);
  const owes = owing(input, name);
  return { name, owes, members, people: byId(people), stale: outOfDate(owes, members.map((m) => ({ id: id(m["id"]), open: num(m["hours_open"]) }))) };
}
/** Writes what is still open on the members' own pages, the same number together. */
export async function bringUpToDate(port: StaffPort, stale: ReadonlyMap<number | null, readonly string[]>, onPart?: (done: number, of: number) => void): Promise<void> {
  const of = [...stale.values()].reduce((n, ids) => n + ids.length, 0);
  let done = 0;
  for (const [open, ids] of stale) {
    await port.updateMany("members", ids, { hours_open: open });
    onPart?.((done += ids.length), of);
  }
}

// ── the figures ──────────────────────────────────────────────────────────────
export async function figureInput(port: StaffPort): Promise<{ input: FigureInput; departments: Row[]; club: Row | null }> {
  const [settings, people, members, kinds, places, departments] = await Promise.all([port.rows("settings", { limit: 1 }), port.rows("people"), port.rows("members"), port.rows("member_kinds"), port.rows("department_members"), port.rows("departments", { order: "position.asc" })]);
  return {
    club: settings[0] ?? null, departments: departments.filter((d) => yes(d["active"] ?? true) || places.some((p) => p["department_id"] === d["id"])),
    input: {
      people: people.map((p) => ({ id: id(p["id"]), name: str(p["name"]) ?? "–", bornOn: day(p["born_on"]), birthYear: num(p["birth_year"]), gender: str(p["gender"]) })),
      members: members.map((m) => ({ id: id(m["id"]), personId: id(m["person_id"]), kindId: id(m["kind_id"]), state: id(m["state"]), joinedOn: day(m["joined_on"])!, leavesOn: day(m["leaves_on"]) })),
      kinds: kinds.map((k) => ({ id: id(k["id"]), counts: yes(k["counts_for_association"] ?? true) })),
      places: places.map((p) => ({ memberId: id(p["member_id"]), departmentId: id(p["department_id"]), from: day(p["from_on"]), to: day(p["to_on"]) })),
    },
  };
}
