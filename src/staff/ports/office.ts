/** What the office does: who the club is, who belongs to it, and taking in whoever applied. Its screens read and save through here. */
import { groupBy, idOf, str, yes, type Row } from "../../data/rows.ts";
import { ageOn } from "../../fees/index.ts";
import { today, type StaffPort } from "../port.ts";

export const club = async (port: StaffPort): Promise<Row | null> => (await port.rows("settings", { limit: 1 }))[0] ?? null;
/** Adminium keeps one row of settings; whoever sets the club up makes it, everybody after that changes it. */
export async function saveClub(port: StaffPort, patch: Row): Promise<Row> {
  const row = await club(port);
  return row === null ? port.save("settings", patch) : port.update("settings", String(row["id"]), patch);
}

export interface NewMember { person: Row; member?: Row; /** Department ids, each from the day of joining. */ departments?: readonly string[] }
/** Somebody new and their membership. A person who is known already is given as `person.id` and keeps what stands about them. */
export async function addMember(port: StaffPort, { person, member = {}, departments = [] }: NewMember): Promise<{ person: Row; member: Row }> {
  const born = str(person["born_on"]);
  const somebody = person["id"] === undefined ? await port.save("people", { ...person, ...(born === null ? {} : { birth_year: Number(born.slice(0, 4)) }) }) : person;
  const joined = member["joined_on"];
  const made = await port.save("members", { person_id: somebody["id"], ...member }, departments.length === 0 ? {} : { children: { department_members: departments.map((id) => ({ department_id: id, from_on: joined })) } });
  return { person: somebody, member: made };
}
/** People who live and pay together. `payer` pays for all of them, unless a member names somebody else. */
export const addHousehold = (port: StaffPort, name: string, payer: string, people: readonly { id: string; as: "adult" | "child" }[]): Promise<Row> =>
  port.save("households", { name, payer_id: payer }, { children: { household_people: people.map((p) => ({ person_id: p.id, as_what: p.as })) } });

/** Everything of one application: who is on it, what they want, who pays. */
export const applicants = (port: StaffPort, application: string): Promise<Row[]> => port.rows("application_people", { where: [{ column: "application_id", op: "eq", value: application }] });
/**
 * Takes in everybody on an application: people and members first, then the household and the mandate, and only then the word
 * "accepted", which sends the welcome with the numbers. Broken off in the middle it stays "new"; whoever was made by then is
 * passed as `known` (by the row on the application), so nobody is made twice.
 */
export async function accept(port: StaffPort, application: Row, kind: string, known: Readonly<Record<string, { person: Row; member?: Row }>> = {}): Promise<{ people: Row[]; members: Row[] }> {
  const id = String(application["id"]);
  const address = { street: application["street"], zip: application["zip"], town: application["town"], language: application["language"] };
  const [people, members]: [Row[], Row[]] = [[], []];
  const list = await applicants(port, id);
  const mail = str(application["email"])?.toLowerCase() ?? null;
  for (const [i, one] of list.entries()) {
    const there = known[String(one["id"])];
    const own = i === 0 && application["payer_is"] !== "other" ? { email: mail, sign_in_email: mail, phone: application["phone"] } : {};
    const person = there?.person ?? { first_name: one["first_name"], last_name: one["last_name"], born_on: one["born_on"], gender: one["gender"], ...address, ...own };
    const joined = application["wanted_from"] ?? today(port);
    const made = there?.member === undefined ? await addMember(port, { person, member: { kind_id: one["kind_id"] ?? kind, joined_on: joined }, departments: wanted(one) }) : { person, member: there.member };
    people.push(made.person);
    members.push(made.member);
  }
  let payer = people[0]!;
  if (application["payer_is"] === "other") payer = await port.save("people", { last_name: application["payer_name"], email: application["payer_email"], sign_in_email: application["payer_email"], ...address });
  if (people.length > 1 || payer !== people[0]) {
    const child = (p: Row) => str(p["born_on"]) !== null && ageOn(String(p["born_on"]).slice(0, 10), today(port)) < 18;
    await addHousehold(port, str(people[0]!["last_name"]) ?? "", String(payer["id"]), people.map((p) => ({ id: String(p["id"]), as: child(p) ? "child" : "adult" })));
  }
  if (yes(application["mandate_wanted"])) {
    // Adminium copies the account from the application: whoever accepts it never reads it.
    const mandate = await port.save("mandates", { payer_id: payer["id"], application_id: id, how: "form", signed_on: String(application["typed_at"] ?? application["created_at"]).slice(0, 10) });
    await port.update("people", String(payer["id"]), { mandate_id: mandate["id"] });
  }
  await port.update("applications", id, { state: "accepted", member_numbers: members.map((m) => String(m["number_seq"])).join(", ") });
  return { people, members };
}
const wanted = (one: Row): string[] => {
  const list: unknown = typeof one["departments_wanted"] === "string" ? JSON.parse(one["departments_wanted"]) : one["departments_wanted"];
  return Array.isArray(list) ? list.map(String) : [];
};

/** The households with whoever lives in them. */
export async function households(port: StaffPort): Promise<{ household: Row; people: Row[] }[]> {
  const [all, people] = await Promise.all([port.rows("households"), port.rows("household_people")]);
  const of = groupBy(people, "household_id");
  return all.map((household) => ({ household, people: of.get(idOf(household["id"])!) ?? [] }));
}
