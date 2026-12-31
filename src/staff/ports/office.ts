/**
 * What the office does: who the club is, who belongs to it, taking in whoever applied, and letting go whoever leaves. Its
 * screens read and save through here. Nobody is removed by itself: every end is a press by somebody, with its day.
 *
 * A save of several rows may break off in the middle. Each of them is written so that the same press again goes on: it
 * looks at what is there and makes only what is missing.
 */
import { lastDay, noticeRule } from "../../data/notice.ts";
import { byId, groupBy, idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { ageOn, termAt, type HouseholdPrice } from "../../fees/index.ts";
import { finds as findsName, named, plainOf, wholeName, wordsOf } from "../../lib/names.ts";
import { ADDRESS_YEARS } from "../../manifest/periods.ts";
import { addMonths } from "../../sepa/index.ts";
import { addDays } from "../../i18n/format.ts";
import { OBJECT_DAYS } from "../../manifest/states.ts";
import { PHOTO_PURPOSES } from "../../manifest/tables/people.ts";
import { dayAt, today, type StaffPort } from "../port.ts";
import { preview } from "./money.ts";
import { makeYear } from "./months.ts";

const day = (v: unknown): string | null => str(v)?.slice(0, 10) ?? null;
const is = (column: string, value: unknown) => ({ column, op: "eq" as const, value });
const among = (column: string, value: readonly unknown[]) => ({ column, op: "in" as const, value });
/** Who belongs to the club today: whoever gave notice does until their last day. */
export const HERE = ["active", "leaving"];
export const isHere = (member: Row): boolean => HERE.includes(String(member["state"]));
/** A line of a list that still stands on a day. */
export const holds = (row: Row, on: string): boolean => (day(row["to_on"]) ?? "9999") >= on;
export const ageOf = (person: Row | undefined, on: string): number | null => {
  const born = day(person?.["born_on"]);
  return born === null ? null : ageOn(born, on);
};
/** The birthday on which somebody turns so old; who was born on 29 February has it on 1 March. */
export function birthdayAt(born: string, age: number): string {
  const text = `${String(Number(born.slice(0, 4)) + age)}${born.slice(4, 10)}`;
  return new Date(`${text}T00:00:00Z`).toISOString().slice(0, 10) === text ? text : `${text.slice(0, 4)}-03-01`;
}

// ── who the club is ──────────────────────────────────────────────────────────
export const club = async (port: StaffPort): Promise<Row | null> => (await port.rows("settings", { limit: 1 }))[0] ?? null;
/** Adminium keeps one row of settings; whoever sets the club up makes it, everybody after that changes it. */
export async function saveClub(port: StaffPort, patch: Row): Promise<Row> {
  const row = await club(port);
  // Members pay in the currency of this row. Every fee is typed under Adminium's own, so the club's first row takes that one.
  return row === null ? port.save("settings", { currency: port.currency(), ...patch }) : port.update("settings", String(row["id"]), patch);
}
/** Changes only what was changed, and only while nobody else changed the same meanwhile (`ROW_CHANGED`). */
export async function change(port: StaffPort, table: string, row: Row, patch: Row): Promise<Row> {
  // "No" is an answer: it is not the same as nothing said yet.
  const same = (a: unknown, b: unknown) => String(a ?? "") === String(b ?? "") || (typeof a === "boolean" && b !== null && b !== undefined && a === yes(b));
  const moved = Object.fromEntries(Object.entries(patch).filter(([column, v]) => !same(v, row[column])));
  if (Object.keys(moved).length === 0) return row;
  return port.update(table, String(row["id"]), moved, undefined, Object.fromEntries(Object.keys(moved).map((column) => [column, row[column] ?? null])));
}

// ── everybody ────────────────────────────────────────────────────────────────
/** Everybody the office has on its list, and where they stand. Some sixty questions for two thousand members: read once, looked at often. */
export interface Register {
  club: Row;
  members: Row[];
  people: Map<string, Row>;
  kinds: Map<string, Row>;
  departments: Map<string, Row>;
  groups: Map<string, Row>;
  /** Places in departments and groups, by member. */
  inDepartments: Map<string, Row[]>;
  inGroups: Map<string, Row[]>;
  households: Map<string, Row>;
  /** The household somebody is in, by person. */
  householdOf: Map<string, Row>;
  householdPeople: Row[];
}
export async function register(port: StaffPort): Promise<Register> {
  const read = (table: string) => port.rows(table);
  const [settings, members, people, kinds, departments, groups, inDepartments, inGroups, households, householdPeople] = await Promise.all([
    club(port), read("members"), read("people"), port.rows("member_kinds", { order: "position.asc" }), port.rows("departments", { order: "position.asc" }), port.has("sport") ? port.rows("groups", { order: "position.asc" }) : [], read("department_members"), port.has("sport") ? read("group_members") : [], read("households"), read("household_people"),
  ]);
  const homes = byId(households);
  const on = today(port);
  return {
    club: settings ?? {}, members, people: byId(people), kinds: byId(kinds), departments: byId(departments), groups: byId(groups),
    inDepartments: groupBy(inDepartments, "member_id"), inGroups: groupBy(inGroups.filter((g) => yes(g["active"])), "member_id"),
    households: homes, householdPeople: householdPeople.filter((h) => holds(h, on)),
    householdOf: new Map(householdPeople.filter((h) => holds(h, on)).flatMap((h) => { const home = homes.get(String(h["household_id"])); return home === undefined ? [] : [[String(h["person_id"]), home] as const]; })),
  };
}
/** Who pays for a member: whoever they name, else the household's payer, else they themselves. Null: a child nobody pays for. */
export function payerOf(all: Pick<Register, "householdOf" | "people">, member: Row, on: string): string | null {
  const person = String(member["person_id"]);
  const said = idOf(member["payer_id"]) ?? idOf(all.householdOf.get(person)?.["payer_id"]);
  // A payer who has died pays for nobody: somebody else has to be named.
  if (said !== null) return said !== person && hasDied(all.people.get(said)) ? null : said;
  const age = ageOf(all.people.get(person), on);
  return age !== null && age < 18 ? null : person;
}
/** Where letters for somebody go: to them, or for a child to whoever pays. Null: by post. */
export function mailOf(all: Pick<Register, "householdOf" | "people">, member: Row, on: string): Row | null {
  const own = all.people.get(String(member["person_id"]));
  const list = [own, all.people.get(payerOf(all, member, on) ?? "")];
  return list.find((p) => p !== undefined && str(p["email"]) !== null && p["no_mail_since"] == null && p["bounced_at"] == null) ?? null;
}
export const nameOf = (person: Row | undefined): string => str(person?.["name"]) ?? wholeName(person?.["first_name"], person?.["last_name"]);
/** What the search box compares: "brandt mila", "1025", "lindenweg". Accents and case say nothing. */
export const finds = (typed: string, member: Row, person: Row | undefined): boolean => {
  const no = String(member["number_seq"] ?? "");
  return wordsOf(typed).every((word) => no === word || findsName(word, person?.["first_name"], person?.["last_name"], member["person_name"], person?.["street"]));
};
/** Somebody of the same name, born in the same year or on no known day: perhaps the same person. */
export function alike(all: Pick<Register, "people">, who: { first_name?: unknown; last_name?: unknown; born_on?: unknown }): Row[] {
  const born = day(who.born_on);
  if (plainOf(who.last_name) === "" || plainOf(who.first_name) === "") return [];
  return [...all.people.values()].filter((p) => plainOf(p["first_name"]) === plainOf(who.first_name) && plainOf(p["last_name"]) === plainOf(who.last_name) && (born === null || (num(p["birth_year"]) ?? Number(day(p["born_on"])?.slice(0, 4) ?? born.slice(0, 4))) === Number(born.slice(0, 4))));
}

// ── somebody the club had let go, and needs again ─────────────────────────────
/**
 * From the day somebody was let go the club's rule counts the time until it empties their address, mail and birthday. Whoever is
 * needed again, as a member, a payer, a parent or in an office, is let go no longer: the old day is taken away before it can count.
 */
export async function needAgain(port: StaffPort, ...ids: readonly unknown[]): Promise<void> {
  const list = [...new Set(ids.map(idOf).filter((id) => id !== null))];
  if (list.length === 0) return;
  // Many at once are looked up among the few who were let go.
  const gone = await port.rows("people", { where: [{ column: "done_on", op: "not_null" }, ...(list.length > 100 ? [] : [among("id", list)])] });
  for (const p of gone.filter((one) => list.includes(String(one["id"])))) await port.update("people", String(p["id"]), { done_on: null });
}
/** What keeps every mail back from somebody, with the reason; and what lets mail go to them again. */
export const noMail = (on: string, why: "died" | "moved_away" | "asked"): Row => ({ no_mail_since: on, no_mail_reason: why, gets_mail: false });
export const MAIL_AGAIN: Readonly<Row> = { no_mail_since: null, no_mail_reason: null, gets_mail: true };
export const hasDied = (person: Row | undefined): boolean => person?.["no_mail_reason"] === "died";

// ── somebody new ─────────────────────────────────────────────────────────────
export interface NewMember { person: Row; member?: Row; /** Department ids, each from the day of joining. */ departments?: readonly string[] }
const withYear = (person: Row): Row => {
  const born = day(person["born_on"]);
  return born === null ? person : { ...person, birth_year: Number(born.slice(0, 4)) };
};
/** Somebody new and their membership. A person who is known already is given as `person.id` and keeps what stands about them. */
export async function addMember(port: StaffPort, { person, member = {}, departments = [] }: NewMember): Promise<{ person: Row; member: Row }> {
  const somebody = person["id"] === undefined ? await port.save("people", named(withYear(person))) : person;
  const joined = member["joined_on"];
  if (person["id"] !== undefined) await needAgain(port, person["id"], member["payer_id"]);
  const made = await port.save("members", { person_id: somebody["id"], ...member }, departments.length === 0 ? {} : { children: { department_members: departments.map((id) => ({ department_id: id, from_on: joined })) } });
  return { person: somebody, member: made };
}
/** An address opens one person's page only. A mail address the family shares is where letters go, and the first of them signs in with it. */
export async function signInWith(port: StaffPort, mail: unknown): Promise<string | null> {
  const address = str(mail)?.trim().toLowerCase() ?? null;
  if (address === null) return null;
  return (await port.rows("people", { where: [is("sign_in_email", address)], limit: 1 })).length === 0 ? address : null;
}
/** Address, birthday and mail of somebody known. A new address is one mails may go to again, and one they sign in with if nobody else does. */
export async function savePerson(port: StaffPort, person: Row, typed: Row): Promise<Row> {
  const patch = { ...typed };
  if ("first_name" in patch || "last_name" in patch) patch["name"] = named({ ...person, ...typed }).name;
  if ("born_on" in patch) patch["birth_year"] = day(patch["born_on"]) === null ? (person["birth_year"] ?? null) : Number(day(patch["born_on"])!.slice(0, 4));
  const [mail, was, signs] = [str(patch["email"]), str(person["email"]), str(person["sign_in_email"])];
  if ("email" in patch && mail !== was) {
    patch["bounced_at"] = null;
    if (mail === null) patch["sign_in_email"] = null;
    else if (signs === null || signs === was) patch["sign_in_email"] = mail.toLowerCase() === signs?.toLowerCase() ? signs : await signInWith(port, mail);
  }
  // Details typed anew are typed because somebody needs them.
  if (person["done_on"] != null && CONTACT.some((c) => str(patch[c]) !== null && patch[c] !== person[c])) patch["done_on"] = null;
  const saved = await change(port, "people", person, patch);
  if ("born_on" in patch && day(patch["born_on"]) !== day(person["born_on"])) await bornAnew(port, saved);
  return saved;
}
const CONTACT = ["email", "phone", "street", "zip", "town", "born_on"];
/**
 * A birthday was put right: the mail that says what changes at eighteen goes by the new one, and whoever is of age already is
 * nobody's child here. A parent's link ends then; if they are to go on, both say so anew.
 */
async function bornAnew(port: StaffPort, child: Row): Promise<void> {
  const age = ageOf(child, today(port));
  for (const tie of await port.rows("guardian_links", { where: [is("person_id", child["id"]), { column: "state", op: "neq", value: "ended" }] })) {
    if (age !== null && age >= 18 && tie["child_accepted_at"] == null) await port.update("guardian_links", String(tie["id"]), { state: "ended", ended_at: new Date(port.now()).toISOString(), ended_by: "age" });
    else if (day(tie["warn_on"]) !== warnOn(child)) await port.update("guardian_links", String(tie["id"]), { warn_on: warnOn(child) });
  }
}
export type AsWhat = "adult" | "child";
/** People who live and pay together. `payer` pays for all of them, unless a member names somebody else. */
export async function addHousehold(port: StaffPort, name: string, payer: string, people: readonly { id: string; as: AsWhat }[]): Promise<Row> {
  await needAgain(port, payer);
  return port.save("households", { name, payer_id: payer }, { children: { household_people: people.map((p) => ({ person_id: p.id, as_what: p.as })) } });
}
/** Into a household that is there. A person has one line in all: whoever was in another one, or left this one, moves with it. */
export async function intoHousehold(port: StaffPort, household: string, people: readonly { id: string; as: AsWhat }[]): Promise<void> {
  const [there, home] = await Promise.all([port.rows("household_people", { where: [among("person_id", people.map((p) => p.id))] }), port.row("households", household)]);
  await needAgain(port, home?.["payer_id"]);
  for (const one of people) {
    const row = there.find((h) => String(h["person_id"]) === one.id);
    if (row === undefined) await port.save("household_people", { household_id: household, person_id: one.id, as_what: one.as });
    else if (String(row["household_id"]) !== household || day(row["to_on"]) !== null || row["as_what"] !== one.as) await port.update("household_people", String(row["id"]), { household_id: household, as_what: one.as, to_on: null });
  }
}
/** Whoever left and comes back: the same person, a new membership with a new number. What ended their details ends with it. */
export async function comeBack(port: StaffPort, person: Row, member: Row, departments: readonly string[] = []): Promise<Row> {
  const [there] = await port.rows("members", { where: [is("person_id", person["id"]), among("state", HERE)], limit: 1 });
  const { member: made } = there === undefined ? await addMember(port, { person: { id: person["id"] }, member, departments }) : { member: there };
  // Whoever wanted no letters still wants none. That they were let go once is over either way, and so it is for who pays at home.
  const again = { ...(person["done_on"] == null ? {} : { done_on: null }), ...(person["no_mail_since"] == null || person["no_mail_reason"] === "asked" ? {} : MAIL_AGAIN) };
  if (Object.keys(again).length > 0) await port.update("people", String(person["id"]), again);
  const [place] = await port.rows("household_people", { where: [is("person_id", person["id"])], limit: 1 });
  if (place !== undefined && holds(place, today(port))) await needAgain(port, (await port.row("households", String(place["household_id"])))?.["payer_id"]);
  return made;
}

// ── an application ───────────────────────────────────────────────────────────
/** Everything of one application: who is on it, what they want, who pays. */
export const applicants = (port: StaffPort, application: string): Promise<Row[]> => port.rows("application_people", { where: [is("application_id", application)] });
export const listOf = (value: unknown): string[] => {
  const list: unknown = typeof value === "string" && value !== "" ? JSON.parse(value) : value;
  // Said yes to: a list of purposes, or each purpose with its answer.
  return Array.isArray(list) ? list.map(String) : list !== null && typeof list === "object" ? Object.entries(list).filter(([, v]) => yes(v)).map(([k]) => k) : [];
};
/** What somebody said no to, where the form tells a no from no answer. */
export const refusedIn = (value: unknown): string[] => {
  const said: unknown = typeof value === "string" && value !== "" ? JSON.parse(value) : value;
  return said === null || typeof said !== "object" || Array.isArray(said) ? [] : Object.entries(said).filter(([, v]) => v === false).map(([k]) => k);
};
/** The one on the list who filled the form in; undefined for a mother who joins with nobody but her children. */
export const applicantAmong = (application: Row, list: readonly Row[]): Row | undefined => list.find((one) => plainOf(one["first_name"]) === plainOf(application["first_name"]) && plainOf(one["last_name"]) === plainOf(application["last_name"]));
/** The group for somebody's year of birth, where a department has exactly one that fits. */
export function groupFor(groups: Iterable<Row>, department: string, born: unknown): Row | null {
  const year = Number(day(born)?.slice(0, 4) ?? Number.NaN);
  const mine = [...groups].filter((g) => yes(g["active"]) && String(g["department_id"]) === department);
  const aged = (g: Row) => g["born_from"] != null || g["born_to"] != null;
  const fit = mine.filter((g) => aged(g) && year >= (num(g["born_from"]) ?? 0) && year <= (num(g["born_to"]) ?? 9999));
  // A group without years is for all ages: it counts where none fits the year.
  const either = fit.length > 0 ? fit : mine.filter((g) => !aged(g));
  return either.length === 1 ? either[0]! : null;
}
/** People whom a take-in that broke off made already: they came after the application did, with the same name and birthday. */
export async function startedOn(port: StaffPort, application: Row, list: readonly Row[]): Promise<Record<string, { person: Row; member?: Row }>> {
  const since = await port.rows("people", { where: [{ column: "created_at", op: "gte", value: application["created_at"] }] });
  if (since.length === 0) return {};
  const members = await port.rows("members", { where: [among("person_id", since.map((p) => p["id"]))] });
  const known: Record<string, { person: Row; member?: Row }> = {};
  const applicant = applicantAmong(application, list);
  for (const [key, who] of [...list.map((one) => [String(one["id"]), one] as const), ...(applicant === undefined ? [["applicant", application] as const] : []), ["payer", { last_name: application["payer_name"] }] as const]) {
    const person = since.find((p) => plainOf(nameOf(p)) === plainOf(nameOf(who)) && (who["born_on"] === undefined || day(p["born_on"]) === day(who["born_on"])));
    if (person === undefined || plainOf(nameOf(who)) === "") continue;
    const member = members.find((m) => m["person_id"] === person["id"]);
    known[key] = { person, ...(member === undefined ? {} : { member }) };
  }
  return known;
}
/** What the office decided about an application beyond pressing "Take in". */
export interface TakeIn {
  /** Group ids by the row on the application. */
  groups?: Readonly<Record<string, readonly string[]>>;
  /** The day they belong to the club from, where it is not the one they asked for. */
  from?: string;
  /** Rows on the application of children whom whoever sent it was shut out from, and who move to its address and payer all the same: the office said so. */
  moves?: ReadonlySet<string>;
}
/**
 * Takes in everybody on an application: people and members first, then their places, the household and the mandate, and only
 * then the word "accepted", which sends the welcome with the numbers. Broken off in the middle it stays "new", and the same
 * press goes on: whoever was made by then is found again. `known` names people the office recognised, by the row on the
 * application, or under "applicant" and "payer".
 */
export async function accept(port: StaffPort, application: Row, kind: string, known: Readonly<Record<string, { person: Row; member?: Row }>> = {}, more: TakeIn = {}): Promise<{ people: Row[]; members: Row[] }> {
  const id = String(application["id"]);
  // Two people at one application: the second one is told, and makes nobody twice.
  if ((await port.row("applications", id))?.["state"] !== "new") throw Object.assign(new Error("Somebody else has answered this application."), { status: 409, code: "ROW_CHANGED" });
  const now = today(port);
  const address = { street: application["street"], zip: application["zip"], town: application["town"], language: application["language"] };
  const list = await applicants(port, id);
  const there: Record<string, { person: Row; member?: Row }> = { ...(await startedOn(port, application, list)), ...known };
  const mail = str(application["email"])?.toLowerCase() ?? null;
  const applicant = applicantAmong(application, list);
  const joined = more.from ?? application["wanted_from"] ?? now;
  const contact = async () => ({ email: mail, sign_in_email: await signInWith(port, mail), phone: application["phone"] });
  const [people, members]: [Row[], Row[]] = [[], []];
  // A child whom whoever sent this was shut out from keeps address and payer, unless the office says otherwise.
  const by = there[applicant === undefined ? "applicant" : String(applicant["id"])]?.person;
  const stays = new Set<string>();
  for (const one of by === undefined ? [] : list) {
    const [key, person] = [String(one["id"]), there[String(one["id"])]?.person];
    if (person !== undefined && one !== applicant && isShutOut(await tieOf(port, String(by!["id"]), person))) stays.add(key);
  }
  const moves = (key: string): boolean => !stays.has(key) || more.moves?.has(key) === true;
  for (const one of list) {
    const key = String(one["id"]);
    const person = there[key]?.person ?? { first_name: one["first_name"], last_name: one["last_name"], born_on: one["born_on"], gender: one["gender"], ...address, ...(one === applicant ? await contact() : {}) };
    // Whoever is known keeps what stands about them, and gets the address of today.
    if (known[key] !== undefined) await port.update("people", String(person["id"]), Object.fromEntries(Object.entries({ ...(moves(key) ? address : {}), ...(one === applicant && str(person["email"]) === null ? await contact() : {}), done_on: null }).filter(([c, v]) => str(v) !== null || (c === "done_on" && person[c] != null))));
    const mine = there[key]?.member;
    const made = mine === undefined || !isHere(mine) ? await addMember(port, { person, member: { kind_id: one["kind_id"] ?? kind, joined_on: joined }, departments: listOf(one["departments_wanted"]) }) : { person, member: mine };
    people.push(made.person);
    members.push(made.member);
  }
  // Whoever filled it in without joining is a person too: they pay, and speak for the children.
  const filledIn = applicant !== undefined ? people[list.indexOf(applicant)]! : str(application["last_name"]) === null ? people[0]! : (there["applicant"]?.person ?? (await port.save("people", named({ first_name: application["first_name"], last_name: application["last_name"], ...address, ...(await contact()) }))));
  const payer = application["payer_is"] !== "other" ? filledIn : (there["payer"]?.person ?? (await port.save("people", named({ last_name: application["payer_name"], email: application["payer_email"], sign_in_email: await signInWith(port, application["payer_email"]), ...address }))));
  await needAgain(port, filledIn["id"], payer["id"]);
  const child = (p: Row) => (ageOf(p, now) ?? 99) < 18;
  for (const [i, one] of list.entries()) {
    const by = String(filledIn["id"]);
    // Nor do they speak for that child here.
    const speaks = !stays.has(String(one["id"]));
    for (const purpose of listOf(speaks ? one["consents"] : null).filter((p) => p in PHOTO_PURPOSES)) await answer(port, members[i]!, purpose, true, by, "form");
    // A no in the form is a no: another parent's yes does not go over it later.
    for (const purpose of refusedIn(speaks ? one["consents"] : null).filter((p) => p in PHOTO_PURPOSES)) await answer(port, members[i]!, purpose, false, by, "form");
    // Whom the office has shut out, a form does not let in again: that is a press of the office, on the child's own page.
    if (child(people[i]!) && filledIn !== people[i] && !child(filledIn)) await askGuardian(port, by, people[i]!);
    const groups = more.groups?.[String(one["id"])] ?? [];
    if (groups.length === 0) continue;
    const [places, named] = await Promise.all([port.rows("department_members", { where: [is("member_id", members[i]!["id"])] }), port.rows("groups", { where: [among("id", groups)] })]);
    for (const group of named) {
      const place = places.find((p) => p["department_id"] === group["department_id"]);
      if (place !== undefined) await intoGroup(port, place, String(group["id"]));
    }
  }
  const movers = people.filter((_, i) => moves(String(list[i]!["id"])));
  if (movers.length > 1 || (movers.length === 1 && payer["id"] !== movers[0]!["id"])) {
    const together = movers.map((p) => ({ id: String(p["id"]), as: child(p) ? ("child" as const) : ("adult" as const) }));
    const homes = await port.rows("household_people", { where: [among("person_id", [...together.map((p) => p.id), String(payer["id"])])] });
    const home = homes.find((h) => holds(h, now));
    const name = str(movers[0]!["last_name"]) ?? "";
    if (home === undefined && homes.length === 0) await addHousehold(port, name, String(payer["id"]), together);
    else await intoHousehold(port, String(home?.["household_id"] ?? (await port.save("households", { name, payer_id: payer["id"] }))["id"]), together);
    // In a household somebody else pays for, the ones who joined name their own payer.
    if (home !== undefined) {
      const row = await port.row("households", String(home["household_id"]));
      const joined = members.filter((_, i) => moves(String(list[i]!["id"])));
      if (idOf(row?.["payer_id"]) !== String(payer["id"])) for (const m of joined) if (idOf(m["payer_id"]) !== String(payer["id"])) await port.update("members", String(m["id"]), { payer_id: payer["id"] });
    }
  }
  if (yes(application["mandate_wanted"])) {
    const stands = await port.row("people", String(payer["id"]));
    // One made since the application came is this one, from a press that broke off.
    if (idOf(stands?.["mandate_id"]) === null || known["payer"] !== undefined || known["applicant"] !== undefined) {
      // Adminium copies the account from the application: whoever accepts it never reads it.
      const mandate = await port.save("mandates", { payer_id: payer["id"], application_id: id, how: "form", signed_on: dayAt(port, application["typed_at"] ?? application["created_at"]) });
      await port.update("people", String(payer["id"]), { mandate_id: mandate["id"] });
    }
  }
  await port.update("applications", id, { state: "accepted", member_numbers: members.map((m) => String(m["number_seq"])).join(", ") });
  return { people, members };
}
/** The answer goes out as a mail with this line; what was typed is emptied by the club's rule for applications. */
export const refuse = (port: StaffPort, application: string, line: string): Promise<Row> => port.update("applications", application, { state: "refused", answer_text: line.trim() === "" ? null : line.trim() });

// ── parents, and what they said yes to ───────────────────────────────────────
/** Thirty days before the child is of age Adminium says what changes then. */
const warnOn = (child: Row): string | null => {
  const born = day(child["born_on"]);
  return born === null ? null : addDays(birthdayAt(born, 18), -30);
};
export const tieOf = async (port: StaffPort, guardian: string, child: Row): Promise<Row | undefined> => (await port.rows("guardian_links", { where: [is("guardian_id", guardian), is("person_id", child["id"])], limit: 1 }))[0];
/** Ended by the office, or by the child: no form and no list opens it again. */
export const isShutOut = (tie: Row | undefined): boolean => tie?.["state"] === "ended" && ["office", "student"].includes(String(tie["ended_by"]));
/** The same from a form or a list, where nobody of the office has looked: whoever was shut out stays out. Whether they are asked. */
export async function askGuardian(port: StaffPort, guardian: string, child: Row): Promise<boolean> {
  if (isShutOut(await tieOf(port, guardian, child))) return false;
  await addGuardian(port, guardian, child);
  return true;
}
/**
 * Somebody who says they are a child's parent. It opens nothing until the office has checked it. One that had ended starts from
 * nothing: both proofs of the last time are gone, and are asked for again.
 */
export async function addGuardian(port: StaffPort, guardian: string, child: Row): Promise<Row> {
  await needAgain(port, guardian);
  const there = await tieOf(port, guardian, child);
  if (there === undefined) return port.save("guardian_links", { guardian_id: guardian, person_id: child["id"], warn_on: warnOn(child) });
  return there["state"] === "ended" ? port.update("guardian_links", String(there["id"]), { state: "waiting", warn_on: warnOn(child) }, { state: "ended" }) : there;
}
/** The office knows that they are the parent. The link stands once the parent has also opened the mail: Adminium's word. */
export const checkGuardian = (port: StaffPort, tie: Row): Promise<Row> =>
  port.update("guardian_links", String(tie["id"]), { office_confirmed_at: new Date(port.now()).toISOString(), ...(tie["guardian_proved_at"] != null && tie["state"] === "waiting" ? { state: "active" } : {}) });
export const endGuardian = (port: StaffPort, tie: Row): Promise<Row> => port.update("guardian_links", String(tie["id"]), { state: "ended", ended_at: new Date(port.now()).toISOString(), ended_by: "office" });
/** A no that stands until whoever said it takes it back, or the office does. `by` null: the member themselves. */
const noesOn = (port: StaffPort, member: Row, purpose: string): Promise<Row[]> => port.rows("photo_noes", { where: [is("member_id", member["id"]), is("purpose", purpose), is("state", "stands")] });
/**
 * An answer about photos, as somebody told it to the office. The answer the lists show stands on the member; the consent is
 * the paper trail. A yes is written down before it counts, a no counts before it is written down. A no of anybody who speaks for
 * a child wins, so a yes here takes back every no that stands: the office has asked whoever said it. A form asks nobody: its yes
 * takes back only a no of whoever filled it in.
 */
export async function answer(port: StaffPort, member: Row, purpose: string, given: boolean, by: string | null = null, how: "office" | "form" = "office"): Promise<void> {
  const own = by === String(member["person_id"]) ? null : by;
  const noes = await noesOn(port, member, purpose);
  if (given && how === "form" && noes.some((no) => idOf(no["by_id"]) !== own)) return;
  const standing = await port.rows("consents", { where: [is("person_id", member["person_id"]), is("purpose", purpose), is("state", "given")] });
  if (given) {
    for (const no of noes) await port.update("photo_noes", String(no["id"]), { state: "taken_back" });
    if (standing.length === 0) await port.save("consents", { person_id: member["person_id"], member_id: member["id"], purpose, given_at: new Date(port.now()).toISOString(), given_by_id: by });
  }
  if (yes(member[purpose]) !== given) await port.update("members", String(member["id"]), { [purpose]: given });
  if (given) return;
  if (!noes.some((no) => idOf(no["by_id"]) === own)) await port.save("photo_noes", { person_id: member["person_id"], member_id: member["id"], purpose, by_id: own, how });
  for (const c of standing) await port.update("consents", String(c["id"]), { state: "withdrawn", taken_by_id: by });
}

// ── departments and groups ───────────────────────────────────────────────────
/** Into a department from a day on. Whoever was in it before has their line again. */
export async function join(port: StaffPort, member: Row, department: string, from: string): Promise<Row> {
  const [there] = await port.rows("department_members", { where: [is("member_id", member["id"]), is("department_id", department)] });
  if (there === undefined) return port.save("department_members", { department_id: department, member_id: member["id"], from_on: from });
  return holds(there, from) && day(there["to_on"]) === null ? there : port.update("department_members", String(there["id"]), { from_on: holds(there, from) ? there["from_on"] : from, to_on: null });
}
/** Out of a department after a last day; the places in its groups end when that day is over. */
export async function quit(port: StaffPort, place: Row, last: string): Promise<void> {
  await port.update("department_members", String(place["id"]), { to_on: last });
  if (last < today(port)) await outOfGroups(port, [String(place["id"])]);
}
export async function outOfGroups(port: StaffPort, places: readonly string[]): Promise<void> {
  if (places.length === 0 || !port.has("sport")) return;
  for (const g of await port.rows("group_members", { where: [among("department_member_id", places), is("active", true)] })) await port.update("group_members", String(g["id"]), outNow(port));
}
/** Out of a group from today; back in it, that day is gone, and nothing counts from it any more. */
export const outNow = (port: Pick<StaffPort, "now" | "zone">): Row => ({ active: false, left_on: today(port) });
export const BACK_IN: Readonly<Row> = { active: true, left_on: null };
/** Somebody typed in by hand goes into the group of their years too, as somebody from an application does. */
export async function intoTheirGroups(port: StaffPort, member: Row, departments: readonly string[], groups: Iterable<Row>, born: unknown): Promise<void> {
  if (departments.length === 0 || !port.has("sport")) return;
  const all = [...groups];
  for (const place of await port.rows("department_members", { where: [is("member_id", member["id"]), among("department_id", departments)] })) {
    const group = groupFor(all, String(place["department_id"]), born);
    if (group !== null) await intoGroup(port, place, String(group["id"]));
  }
}
/** Into a group of a department somebody is in; `from` is the place they leave for it. */
export async function intoGroup(port: StaffPort, place: Row, group: string, from: Row | null = null): Promise<void> {
  const [there] = await port.rows("group_members", { where: [is("department_member_id", place["id"]), is("group_id", group)] });
  if (there === undefined) await port.save("group_members", { group_id: group, department_member_id: place["id"] });
  else if (!yes(there["active"])) await port.update("group_members", String(there["id"]), BACK_IN);
  if (from !== null && String(from["group_id"]) !== group) await port.update("group_members", String(from["id"]), outNow(port));
}

// ── leaving ──────────────────────────────────────────────────────────────────
/** Every open place of a member gets a last day, and with `now` the groups let go of them at once. */
async function endPlaces(port: StaffPort, member: string, last: string, now: boolean): Promise<void> {
  const places = (await port.rows("department_members", { where: [is("member_id", member)] })).filter((p) => (day(p["to_on"]) ?? "9999") > last);
  // Whoever is ended before a department began was never in it.
  for (const p of places) await port.update("department_members", String(p["id"]), { to_on: last < day(p["from_on"])! ? p["from_on"] : last });
  if (now) await outOfGroups(port, (await port.rows("department_members", { where: [is("member_id", member)] })).map((p) => String(p["id"])));
}
/** "Yes, your last day is …": the member leaves on it, their departments end with it, and the notice is answered. */
export async function confirmNotice(port: StaffPort, notice: Row, last = day(notice["last_day"])!): Promise<void> {
  const member = (await port.row("members", String(notice["member_id"])))!;
  if (day(notice["last_day"]) !== last) await port.update("notices", String(notice["id"]), { last_day: last });
  if (member["state"] === "active") await port.update("members", String(member["id"]), { state: "leaving", leaves_on: last });
  else if (member["state"] === "leaving" && day(member["leaves_on"]) !== last) await port.update("members", String(member["id"]), { leaves_on: last });
  await endPlaces(port, String(member["id"]), last, false);
  if (notice["state"] === "new") await port.update("notices", String(notice["id"]), { state: "confirmed" });
}
/** The day a notice came: what the office wrote down, or the day it was sent from the members' page. */
export const cameOn = (port: Pick<StaffPort, "now" | "zone">, notice: Row): string => day(notice["received_on"]) ?? dayAt(port, notice["created_at"]) ?? today(port);
/** The statutes' last day, where a notice asks for a sooner one. Whoever leaves later than they have to is nobody's question. */
export function dayByStatutes(port: Pick<StaffPort, "now" | "zone">, club: Row, notice: Row): string | null {
  const by = lastDay(cameOn(port, notice), noticeRule(club)).day;
  return day(notice["last_day"])! < by ? by : null;
}
/** Whoever was leaving stays, with every place that would have ended with them. */
export async function stay(port: StaffPort, member: Row): Promise<void> {
  if (member["state"] !== "leaving") return;
  const last = day(member["leaves_on"]);
  for (const p of await port.rows("department_members", { where: [is("member_id", member["id"])] })) if (last !== null && day(p["to_on"]) === last) await port.update("department_members", String(p["id"]), { to_on: null });
  await port.update("members", String(member["id"]), { state: "active", leaves_on: null }, { state: "leaving" });
  await needAgain(port, member["person_id"]);
}
/** Taken back before the last day. */
export async function withdrawNotice(port: StaffPort, notice: Row): Promise<void> {
  await stay(port, (await port.row("members", String(notice["member_id"])))!);
  await port.update("notices", String(notice["id"]), { state: "withdrawn" });
}
/** A notice that came as a letter or by word: written down, and answered in the same step. */
export async function giveNotice(port: StaffPort, member: Row, { received, last, reason, from, guardian }: { received: string; last: string; reason: string; from: "member" | "guardian" | "office"; guardian?: string }): Promise<void> {
  const [open] = await port.rows("notices", { where: [is("member_id", member["id"]), is("state", "new")], limit: 1 });
  const notice = open ?? (await port.save("notices", { person_id: member["person_id"], member_id: member["id"], received_on: received, from_whom: from, guardian_id: guardian ?? null, last_day: last, reason: reason.trim() === "" ? null : reason.trim() }));
  await confirmNotice(port, notice, last);
}
/** The board ends a membership, with day and reason: Adminium lets nobody else, and tells the member by mail. */
export async function strike(port: StaffPort, member: Row, how: "struck" | "excluded", on: string, reason: string): Promise<void> {
  // Where the statutes send an appeal to the board, it reads the reason later too; else the office alone does.
  const appeals = yes((await club(port))?.["appeal_to_board"]);
  if (member["state"] !== how) await port.update("members", String(member["id"]), { state: how, leaves_on: on, left_reason: reason.trim(), ...(appeals ? { board_reason: reason.trim() } : {}) }, undefined, { state: member["state"] });
  await endPlaces(port, String(member["id"]), on, true);
}
/** The office shows the board the reason of an older decision, because the statutes send an appeal to it. */
export const showBoard = (port: StaffPort, member: Row): Promise<Row> => port.update("members", String(member["id"]), { board_reason: member["left_reason"] });
/** Whether the board may still take it back: a name struck off, within the days for objecting. An exclusion stays. */
export const canTakeBack = (member: Row, on: string): boolean => member["state"] === "struck" && day(member["leaves_on"]) !== null && on <= addDays(day(member["leaves_on"])!, OBJECT_DAYS);
/** The same membership goes on, with its number, its departments and its groups; whoever had given notice is leaving again. */
export async function takeBack(port: StaffPort, member: Row): Promise<void> {
  if (!canTakeBack(member, today(port))) return;
  const last = day(member["leaves_on"])!;
  const id = String(member["id"]);
  const ended = (await port.rows("department_members", { where: [is("member_id", id)] })).filter((p) => day(p["to_on"]) === last || (day(p["to_on"]) === day(p["from_on"]) && day(p["from_on"])! > last));
  if (ended.length > 0 && port.has("sport")) {
    const groups = await port.rows("group_members", { where: [among("department_member_id", ended.map((p) => String(p["id"]))), is("active", false)] });
    // The strike let go of all of them on one day, the newest; the ones left before stay left.
    const then = groups.map((g) => day(g["left_on"]) ?? "").sort().at(-1) ?? "";
    if (then >= last) for (const g of groups) if (day(g["left_on"]) === then) await port.update("group_members", String(g["id"]), BACK_IN);
  }
  for (const p of ended) await port.update("department_members", String(p["id"]), { to_on: null });
  await port.update("members", id, { state: "active", taken_back_at: new Date(port.now()).toISOString() }, { state: "struck" });
  await needAgain(port, member["person_id"]);
  const [notice] = await port.rows("notices", { where: [is("member_id", id), is("state", "confirmed")], limit: 1 });
  if (notice !== undefined && (day(notice["last_day"]) ?? "") >= today(port)) await confirmNotice(port, notice);
}
/** Seen by the office; from then on the fee with this proof counts, until the day it runs out. */
export const PROOF_WARNS = 28;
export async function seenProof(port: StaffPort, member: Row, what: string, until: string): Promise<void> {
  const on = today(port);
  const ahead = addDays(until, -PROOF_WARNS);
  await port.save("proofs", { member_id: member["id"], what, valid_until: until, remind_on: ahead > on ? ahead : null });
}
/** The letter that says so is in the post. */
export const told = (port: StaffPort, member: Row, on: string): Promise<Row> => port.update("members", String(member["id"]), { told_on: on, told_how: "post" });
/**
 * Somebody has died: from this moment nothing goes to them any more, and nobody counts them. They answer for no child, and nobody
 * answers for them. Whom they paid for has no payer now: the next run asks, and what is open the treasurer decides by hand.
 */
export async function died(port: StaffPort, member: Row, on: string): Promise<void> {
  const person = String(member["person_id"]);
  await port.update("people", person, { ...noMail(on, "died"), help_ok: false });
  for (const column of ["guardian_id", "person_id"]) for (const tie of await port.rows("guardian_links", { where: [is(column, person), { column: "state", op: "neq", value: "ended" }] })) await endGuardian(port, tie);
  if (member["state"] !== "died") await port.update("members", String(member["id"]), { state: "died", leaves_on: on });
  await endPlaces(port, String(member["id"]), on, true);
  for (const term of await port.rows("office_terms", { where: [is("person_id", person)] })) if ((day(term["to_on"]) ?? "9999") > on) await port.update("office_terms", String(term["id"]), { to_on: on < day(term["from_on"])! ? term["from_on"] : on });
}

// ── a household and its price ────────────────────────────────────────────────
/** The households with whoever lives in them. */
export async function households(port: StaffPort): Promise<{ household: Row; people: Row[] }[]> {
  const [all, people] = await Promise.all([port.rows("households"), port.rows("household_people")]);
  const of = groupBy(people, "household_id");
  return all.map((household) => ({ household, people: of.get(idOf(household["id"])!) ?? [] }));
}
/** Somebody else pays for one member from the next run on; whoever pays for the whole household anyway needs no name of their own. */
export async function paysFor(port: StaffPort, member: Row, household: Row | null, payer: string): Promise<Row> {
  await needAgain(port, payer);
  return port.update("members", String(member["id"]), { payer_id: payer === idOf(household?.["payer_id"]) || (household === null && payer === String(member["person_id"])) ? null : payer });
}
/** One payer for everybody in the household: whoever had one of their own has none any more. */
export async function paysForAll(port: StaffPort, household: Row, members: readonly Row[], payer: string): Promise<void> {
  await needAgain(port, payer);
  if (idOf(household["payer_id"]) !== payer) await port.update("households", String(household["id"]), { payer_id: payer }, undefined, { payer_id: household["payer_id"] ?? null });
  for (const m of members) if (idOf(m["payer_id"]) !== null) await port.update("members", String(m["id"]), { payer_id: null });
}
/** Out of the household from today: the price goes by who is left, and whoever paid only for being there pays no more. */
export async function outOfHousehold(port: StaffPort, place: Row): Promise<void> {
  await port.update("household_people", String(place["id"]), { to_on: addDays(today(port), -1) });
}
export const priceByHand = (port: StaffPort, household: Row, rule: string, reason: string, until: string | null): Promise<Row> => change(port, "households", household, { price_rule_id: rule, price_reason: reason.trim(), price_until: until });
export const countAgain = (port: StaffPort, household: Row): Promise<Row> => change(port, "households", household, { price_rule_id: null, price_reason: null, price_until: null });

/** One line of what a household pays, in cents: for whom, for what, and by which payer. */
export interface PriceLine { payerId: string; memberId: string | null; code: string; ruleId: string; kind: string; amount: number; single?: number }
export interface Priced { lines: PriceLine[]; price: HouseholdPrice | null }
/**
 * What a year costs a household and how the price came about, worked out as if nothing had been billed yet. Null for whoever
 * may not read what a fee is made of. It reads what a run reads, but for what was billed, in which run, and by which account: neither
 * changes a price, and the secretary sees neither.
 */
export async function priceOf(port: StaffPort, household: Row | null, members: readonly string[], term: string): Promise<Priced | null> {
  if (!["fee_exceptions", "proofs", "fee_rules"].every((t) => port.me().can(t, "read"))) return null;
  const all: StaffPort = { ...port, rows: async (table, query) => (["dues", "mandates", "fee_runs"].includes(table) ? [] : port.rows(table, query)) };
  const result = await preview(all, { term, dueOn: `${term.slice(0, 4)}-12-31` });
  const lines = result.bills.flatMap((b) => b.lines.filter((l) => l.memberId !== null && members.includes(String(l.memberId))).map((l): PriceLine => ({ payerId: b.payerId, memberId: l.memberId, code: l.code, ruleId: l.ruleId, kind: l.kind, amount: l.amount, ...(l.single === undefined ? {} : { single: l.single }) })));
  return { lines, price: household === null ? null : (result.households.find((h) => h.householdId === String(household["id"])) ?? null) };
}

// ── by debit ─────────────────────────────────────────────────────────────────
/** A signed sheet, typed in once. Whoever types it can't read it back; an earlier mandate of the same payer ends, one from a press that broke off too. */
export async function paperMandate(port: StaffPort, payer: Row, sheet: { holder: string; iban: string; last4: string; signedOn: string }): Promise<void> {
  await needAgain(port, payer["id"]);
  const mandate = await port.save("mandates", { payer_id: payer["id"], typed_holder: sheet.holder, typed_iban: sheet.iban, typed_last4: sheet.last4, signed_on: sheet.signedOn, how: "paper" });
  await port.update("people", String(payer["id"]), { mandate_id: mandate["id"] });
}
/** Adminium mails them a link to sign on their own phone; every press asks once more. */
export const askToSign = (port: StaffPort, payer: Row): Promise<Row> => port.update("people", String(payer["id"]), { mandate_asked_at: new Date(port.now()).toISOString() });

// ── people nobody needs any more ─────────────────────────────────────────────
export interface NotNeeded { person: Row; /** The day since when. */ since: string; member: Row | null }
/**
 * Whom the club keeps details of without a reason: they left longer ago than addresses are kept, or pay for nobody any more, owe
 * nothing, look after nobody, and hold no office. A proposal: the board looks through the names and decides.
 */
export async function notNeeded(port: StaffPort, all: Register): Promise<NotNeeded[]> {
  const on = today(port);
  const before = `${String(Number(on.slice(0, 4)) - ADDRESS_YEARS)}${on.slice(4)}`;
  const may = (table: string) => port.me().can(table, "read");
  const [bills, ties, terms, gifts, open] = await Promise.all([
    may("bills") ? port.rows("bills", { where: [is("state", "announced")] }) : [], port.rows("guardian_links", { where: [{ column: "state", op: "neq", value: "ended" }] }), port.rows("office_terms"),
    port.has("gifts") && may("donations") ? port.rows("donations", { where: [{ column: "day", op: "gte", value: before }] }) : [], port.rows("applications", { where: [is("state", "new")] }),
  ]);
  const of = groupBy(all.members, "person_id");
  const here = all.members.filter(isHere);
  /** A child who left long ago needs nobody to answer for them. */
  const longGone = (person: unknown): boolean => { const theirs = of.get(String(person)) ?? []; return theirs.length > 0 && theirs.every((m) => !isHere(m) && (day(m["leaves_on"]) ?? "9999") <= before); };
  const needed = new Set<string>([
    ...here.map((m) => String(m["person_id"])), ...here.flatMap((m) => payerOf(all, m, on) ?? []),
    ...bills.filter((b) => !yes(b["is_paid"]) || (day(b["due_on"]) ?? "") >= before).map((b) => String(b["payer_id"])), ...ties.filter((g) => !longGone(g["person_id"])).map((g) => String(g["guardian_id"])),
    ...terms.filter((t) => (day(t["to_on"]) ?? "9999") >= before).map((t) => String(t["person_id"])), ...gifts.map((g) => String(g["person_id"])),
  ]);
  const asked = new Set(open.map((a) => str(a["email"])?.toLowerCase()));
  return [...all.people.values()].flatMap((person): NotNeeded[] => {
    const id = String(person["id"]);
    if (needed.has(id) || person["done_on"] != null || person["user_id"] != null || asked.has(str(person["email"])?.toLowerCase() ?? "-")) return [];
    const mine = [...(of.get(id) ?? [])].sort((a, b) => String(b["leaves_on"] ?? "").localeCompare(String(a["leaves_on"] ?? "")));
    const since = mine.length === 0 ? dayAt(port, person["created_at"])! : day(mine[0]!["leaves_on"]);
    return since === null || since > before ? [] : [{ person, since, member: mine[0] ?? null }];
  }).sort((a, b) => a.since.localeCompare(b.since));
}
/**
 * Yes, delete them: Adminium empties their details in one of the next nights. Sums and a former member's number stay. The list may
 * have stood open since the morning, so who is needed is asked once more: whoever is by now keeps everything. Answers how many go.
 */
export async function letGo(port: StaffPort, list: readonly NotNeeded[], onPart?: (done: number, of: number) => void): Promise<number> {
  if (list.length === 0) return 0;
  const all = await register(port);
  const still = new Set((await notNeeded(port, all)).map((n) => String(n.person["id"])));
  const going = list.filter((n) => still.has(String(n.person["id"])));
  const ids = new Set(going.map((n) => String(n.person["id"])));
  // What still names them and keeps nobody: a household everybody has left, and the word that they are the parent of a child who has.
  for (const home of all.households.values()) if (ids.has(idOf(home["payer_id"]) ?? "")) await port.update("households", String(home["id"]), { payer_id: null });
  const ties = await port.rows("guardian_links", { where: [{ column: "state", op: "neq", value: "ended" }] });
  for (const tie of ties) if (ids.has(String(tie["guardian_id"]))) await port.update("guardian_links", String(tie["id"]), { state: "ended", ended_at: new Date(port.now()).toISOString(), ended_by: "left" });
  const days = groupBy(going.map((n) => ({ id: n.person["id"], since: n.since })), "since");
  let done = 0;
  for (const [since, rows] of days) {
    await port.updateMany("people", rows.map((r) => String(r["id"])), { done_on: since });
    onPart?.((done += rows.length), going.length);
  }
  return going.length;
}

// ── certificates ─────────────────────────────────────────────────────────────
/** A certificate counts five years from the day it was issued. */
export const seenAgainBy = (issued: string): string => addMonths(issued, 60);
/** That one was shown. The note before it ends with this day and is deleted by the club's rule. */
export async function seenCertificate(port: StaffPort, person: string, issued: string, seen: string, next: string): Promise<void> {
  const before = await port.rows("certificate_notes", { where: [is("person_id", person), { column: "last_duty_on", op: "is_null" }] });
  await port.save("certificate_notes", { person_id: person, issued_on: issued, seen_on: seen, next_on: next });
  for (const old of before) await port.update("certificate_notes", String(old["id"]), { last_duty_on: seen });
}

// ── the club's book, made in one press ──
/** The sample's book stands there: one made on it would hold on to the sample's year, and so to every bill and person in it. */
export const isExampleClub = (kinds: Iterable<Row>): boolean => [...kinds].some((k) => yes(k["example"]));
export const isSampleBook = (years: readonly Row[]): boolean => years.some((y) => yes(y["example"]));
/** The club's own row holds the book; only the board begins it. */
export const mayHaveBook = (port: StaffPort, row: Row | null | undefined): boolean => row != null || port.me().can("settings", "create");
/** The open year with one account and the first categories, and the club's settings told of them. What is there already is taken, so a second press goes on. */
export async function makeBook(port: StaffPort, names: { bank: string; fees: string; gifts: string; costs: string }): Promise<void> {
  const row = await club(port);
  const [years, accounts, categories] = await Promise.all([port.rows("book_years"), port.rows("accounts"), port.rows("categories")]);
  if (isSampleBook(years)) throw new Error("The sample's book is still there.");
  // Nothing is made that the last step could not tell the club of.
  if (!mayHaveBook(port, row)) throw new Error("The board enters the club first.");
  const start = num(row?.["year_starts_month"]) ?? 1;
  const first = Number(termAt("year", today(port), start));
  const name = start === 1 ? String(first) : `${first}/${String(first + 1).slice(2)}`;
  const from = `${first}-${String(start).padStart(2, "0")}-01`;
  const to = addDays(`${first + 1}-${String(start).padStart(2, "0")}-01`, -1);
  const year = years.find((y) => y["state"] === "open") ?? (await makeYear(port, name, from, to));
  const bank = accounts.find((a) => a["kind"] === "bank") ?? (await port.save("accounts", { name: names.bank, kind: "bank" }));
  const category = async (called: string, way: string, position: number) => categories.find((c) => c["name"] === called) ?? port.save("categories", { name: called, area: "purpose", way, position });
  const fees = await category(names.fees, "in", 1);
  const gifts = port.has("gifts") ? await category(names.gifts, "in", 2) : null;
  await category(names.costs, "out", 3);
  await saveClub(port, { open_year_id: year["id"], main_account_id: bank["id"], dues_category_id: fees["id"], ...(gifts === null ? {} : { gifts_category_id: gifts["id"] }) });
}
