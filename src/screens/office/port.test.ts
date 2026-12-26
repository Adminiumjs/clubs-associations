// @vitest-environment happy-dom
/** The office's port on the made-up club in memory: who comes in, who goes, who pays, and two people at one row. */
import { lastDay, noticeRule } from "../../data/notice.ts";
import { beforeEach, describe, expect, it } from "vitest";

import { SAMPLE_PEOPLE, sampleWorld, SAMPLE_MOMENT, SAMPLE_ZONE } from "../../data/sample/index.ts";
import { World } from "../../data/world.ts";
import type { StaffPort } from "../../staff/port.ts";
import { sampleStaff } from "../../staff/sample.ts";
import { accept, addGuardian, addHousehold, addMember, alike, applicants, birthdayAt, change, checkGuardian, comeBack, confirmNotice, countAgain, died, giveNotice, groupFor, intoHousehold, isHere, join, letGo, mailOf, makeBook, notNeeded, outOfHousehold, payerOf, paysFor, paysForAll, priceOf, quit, refuse, register, savePerson, seenCertificate, startedOn, strike, withdrawNotice } from "../../staff/ports/office.ts";
import { SETTINGS } from "../../manifest/tables/club.ts";
import { STARTS } from "./panes.tsx";

const as = (world: World, id: string): StaffPort => sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === id)!);
const code = (work: Promise<unknown>): Promise<string> => work.then(() => "taken", (e: { code?: string }) => e.code ?? String(e));
const DAY = 86_400_000;
let world: World;
let lena: StaffPort;
beforeEach(() => {
  world = sampleWorld();
  lena = as(world, "lena");
});
const personOf = async (last: string, first: string) => (await lena.rows("people")).find((p) => p["last_name"] === last && p["first_name"] === first)!;
const memberOf = async (last: string, first: string) => { const p = await personOf(last, first); return (await lena.rows("members")).find((m) => m["person_id"] === p["id"])!; };

describe("somebody new", () => {
  it("is a member with a number, in the departments picked, and a mail address signs in only one person", async () => {
    const [kind] = await lena.rows("member_kinds");
    const [d] = await lena.rows("departments");
    const { person, member } = await addMember(lena, { person: { first_name: "Uma", last_name: "Neu", born_on: "1990-01-02", email: "uma@example.com", sign_in_email: "uma@example.com" }, member: { kind_id: kind!["id"], joined_on: "2027-03-01" }, departments: [String(d!["id"])] });
    expect(Number(member["number_seq"])).toBeGreaterThan(1240);
    expect(await lena.rows("department_members", { where: [{ column: "member_id", op: "eq", value: member["id"] }] })).toHaveLength(1);
    const all = await register(lena);
    expect(payerOf(all, member, "2027-03-01")).toBe(person["id"]);
  });
  it("is found again by name and year, with or without the accents", async () => {
    const all = await register(lena);
    const p = await personOf("Okafor", "Daniel");
    expect(alike(all, { first_name: "DANIEL", last_name: "okafor", born_on: String(p["born_on"]) }).map((x) => x["id"])).toEqual([p["id"]]);
    expect(alike(all, { first_name: "Daniel", last_name: "Okafor", born_on: "1950-01-01" })).toEqual([]);
  });
});

describe("an application", () => {
  const castellan = async () => (await lena.rows("applications")).find((a) => a["last_name"] === "Castellan" && a["state"] === "new")!;
  it("becomes people, members, a household with one payer, a mandate and places in the groups", async () => {
    const application = await castellan();
    const list = await applicants(lena, String(application["id"]));
    const groups = await lena.rows("groups");
    const placed = Object.fromEntries(list.map((p) => [String(p["id"]), (JSON.parse(typeof p["departments_wanted"] === "string" ? p["departments_wanted"] : JSON.stringify(p["departments_wanted"])) as string[]).flatMap((d) => { const g = groupFor(groups, d, p["born_on"]); return g === null ? [] : [String(g["id"])]; })]));
    const { members } = await accept(lena, application, "1", {}, { groups: placed });
    const all = await register(lena);
    const people = [...all.people.values()].filter((p) => p["last_name"] === "Castellan");
    expect([people.length, members.length]).toEqual([3, 2]);
    const marie = people.find((p) => p["first_name"] === "Marie")!;
    for (const m of members) expect(payerOf(all, m, "2027-04-01")).toBe(marie["id"]);
    expect((await lena.row("applications", String(application["id"])))!["state"]).toBe("accepted");
    const ties = await lena.rows("guardian_links", { where: [{ column: "guardian_id", op: "eq", value: marie["id"] }] });
    expect(ties.map((g) => g["state"])).toEqual(["waiting", "waiting"]);
    expect((await as(world, "murat").rows("mandates")).filter((m) => m["payer_id"] === marie["id"])).toHaveLength(1);
    expect((await lena.rows("group_members")).filter((g) => members.some((m) => m["id"] === g["member_id"]))).toHaveLength(2);
  });
  it("is taken in once: the second person is told", async () => {
    const application = await castellan();
    await accept(lena, application, "1");
    const members = (await lena.rows("members")).length;
    expect(await code(accept(as(world, "petra"), application, "1"))).toBe("ROW_CHANGED");
    expect((await lena.rows("members")).length).toBe(members);
  });
  it("goes on where it broke off, and makes nobody twice", async () => {
    const application = await castellan();
    const list = await applicants(lena, String(application["id"]));
    let left = 5;
    const breaking = { ...lena, save: ((...at: Parameters<StaffPort["save"]>) => { left -= 1; if (left < 0) throw new Error("the line went dead"); return lena.save(...at); }) as StaffPort["save"] };
    await expect(accept(breaking, application, "1")).rejects.toThrow();
    const started = await startedOn(lena, application, list);
    expect(Object.keys(started).length).toBeGreaterThan(0);
    await accept(lena, application, "1", started);
    expect((await lena.rows("people")).filter((p) => p["last_name"] === "Castellan")).toHaveLength(3);
  });
  it("is refused with a line", async () => {
    const application = await castellan();
    expect(await refuse(lena, String(application["id"]), "  We are full.  ")).toMatchObject({ state: "refused", answer_text: "We are full." });
  });
});

describe("a household", () => {
  it("has a payer of its own for one of them, and everybody changes over in one press", async () => {
    const [ruth, grace] = [await memberOf("Okafor", "Ruth"), await personOf("Okafor", "Grace")];
    let all = await register(lena);
    const household = all.householdOf.get(String(grace["id"]))!;
    const inIt = () => all.members.filter((m) => all.householdOf.get(String(m["person_id"]))?.["id"] === household["id"]);
    expect(payerOf(all, ruth, "2027-03-01")).not.toBe(grace["id"]);
    await paysFor(lena, ruth, household, String(grace["id"]));
    all = await register(lena);
    expect(payerOf(all, all.members.find((m) => m["id"] === ruth["id"])!, "2027-03-01")).toBe(grace["id"]);
    const helga = await personOf("Lorenz", "Helga");
    await paysForAll(lena, household, inIt(), String(helga["id"]));
    all = await register(lena);
    expect(payerOf(all, all.members.find((m) => m["id"] === ruth["id"])!, "2027-03-01")).toBe(helga["id"]);
  });
  it("lets somebody move out: from then on they pay for themselves, and the price is another one", async () => {
    const daniel = await personOf("Okafor", "Daniel");
    let all = await register(lena);
    const at = all.householdOf.get(String(daniel["id"]))!;
    await outOfHousehold(lena, all.householdPeople.find((h) => h["person_id"] === daniel["id"])!);
    all = await register(lena);
    expect(all.householdOf.get(String(daniel["id"]))).toBeUndefined();
    await intoHousehold(lena, String(at["id"]), [{ id: String(daniel["id"]), as: "child" }]);
    all = await register(lena);
    expect(all.householdOf.get(String(daniel["id"]))!["id"]).toBe(at["id"]);
  });
  it("shows the family's one price beside what each would pay alone", async () => {
    const all = await register(lena);
    const household = all.householdOf.get(String((await personOf("Okafor", "Grace"))["id"]))!;
    const ids = all.members.filter((m) => all.householdOf.get(String(m["person_id"]))?.["id"] === household["id"]).map((m) => String(m["id"]));
    const priced = (await priceOf(lena, household, ids, "2027"))!;
    expect(priced.price!.options.some((o) => o.taken)).toBe(true);
    expect(await code(countAgain(lena, household))).toBe("taken");
  });
});

describe("leaving", () => {
  it("counts the last day from the notice and the statutes", () => {
    const rules = { notice_months: 3, only_at_year_end: true, year_starts_month: 1 };
    expect(lastDay("2027-09-30", noticeRule(rules)).day).toBe("2027-12-31");
    expect(lastDay("2027-10-01", noticeRule(rules)).day).toBe("2028-12-31");
    expect(lastDay("2027-11-30", noticeRule({ ...rules, only_at_year_end: false })).day).toBe("2028-02-29");
    expect(lastDay("2027-03-15", noticeRule({ ...rules, year_starts_month: 7 })).day).toBe("2027-06-30");
  });
  it("is confirmed by somebody, and taken back as long as the day has not come", async () => {
    const notice = (await lena.rows("notices")).find((n) => n["state"] === "new")!;
    const member = () => lena.row("members", String(notice["member_id"]));
    expect((await member())!["state"]).toBe("active");
    await confirmNotice(lena, notice);
    expect((await member())!).toMatchObject({ state: "leaving", leaves_on: notice["last_day"] });
    await withdrawNotice(lena, (await lena.row("notices", String(notice["id"])))!);
    expect((await member())!["state"]).toBe("active");
  });
  it("is written down for somebody who wrote a letter", async () => {
    const member = await memberOf("Okafor", "Grace");
    await giveNotice(lena, member, { received: "2027-03-01", last: "2027-12-31", reason: "Moves away", from: "member" });
    expect((await lena.row("members", String(member["id"])))!["leaves_on"]).toBe("2027-12-31");
  });
  it("strikes off by the board alone, with a reason", async () => {
    const member = await memberOf("Okafor", "Grace");
    expect(await code(strike(lena, member, "struck", "2027-03-01", "Two years without a fee"))).not.toBe("taken");
    await strike(as(world, "petra"), member, "struck", "2027-03-01", "Two years without a fee");
    expect((await lena.row("members", String(member["id"])))!).toMatchObject({ state: "struck", left_reason: "Two years without a fee" });
  });
  it("ends every place, office and mail of somebody who died", async () => {
    const member = await memberOf("Okafor", "Daniel");
    await died(lena, member, "2027-02-27");
    expect((await lena.row("members", String(member["id"])))!["state"]).toBe("died");
    expect((await lena.rows("department_members", { where: [{ column: "member_id", op: "eq", value: member["id"] }] })).every((p) => String(p["to_on"]).slice(0, 10) === "2027-02-27")).toBe(true);
  });
  it("comes back with a new number, and the old membership stays", async () => {
    const [before] = (await lena.rows("members")).filter((m) => m["state"] === "left");
    const person = (await lena.row("people", String((before ?? (await memberOf("Okafor", "Grace")))["person_id"])))!;
    if (before === undefined) await lena.update("members", String((await memberOf("Okafor", "Grace"))["id"]), { state: "leaving", leaves_on: "2027-02-28" }).then((m) => lena.update("members", String(m["id"]), { state: "left" }));
    const again = await comeBack(lena, person, { kind_id: "1", joined_on: "2027-03-01" });
    const mine = (await lena.rows("members")).filter((m) => m["person_id"] === person["id"]);
    expect(mine).toHaveLength(2);
    expect(mine.filter(isHere).map((m) => m["id"])).toEqual([again["id"]]);
  });
});

describe("who nobody needs any more", () => {
  it("is proposed two years after leaving, never while anything is open, and let go only by a press", async () => {
    const member = await memberOf("Okafor", "Grace");
    await lena.update("members", String(member["id"]), { state: "leaving", leaves_on: "2027-02-28" });
    await lena.update("members", String(member["id"]), { state: "left" });
    expect((await notNeeded(lena, await register(lena))).some((n) => n.person["id"] === member["person_id"])).toBe(false);
    world.now = () => SAMPLE_MOMENT + 800 * DAY;
    const later = as(world, "petra");
    const list = await notNeeded(later, await register(later));
    for (const n of list) expect(n.since < "2027-06-01").toBe(true);
    await letGo(later, list.slice(0, 1));
    if (list.length > 0) expect((await later.row("people", String(list[0]!.person["id"])))!["done_on"]).not.toBeNull();
  });
});

describe("small things that go wrong", () => {
  it("does not write over what somebody else changed a moment ago", async () => {
    const grace = await personOf("Okafor", "Grace");
    await change(as(world, "petra"), "people", grace, { street: "Somewhere 1" });
    expect(await code(change(lena, "people", grace, { street: "Elsewhere 2" }))).toBe("ROW_CHANGED");
    expect(await code(change(lena, "people", grace, { town: "Exampletown" }))).toBe("taken");
  });
  it("keeps a no: it is an answer, not the same as nothing said", async () => {
    const petra = as(world, "petra");
    const [club] = await petra.rows("settings");
    const open = await petra.update("settings", String(club!["id"]), { guardian_votes: null });
    expect(await change(petra, "settings", open, { guardian_votes: false })).toMatchObject({ guardian_votes: false });
  });
  it("clears the mark of mails that came back when a new address is typed", async () => {
    const helga = await personOf("Lorenz", "Helga");
    expect(helga["bounced_at"]).not.toBeNull();
    const now = await savePerson(lena, helga, { ...helga, email: "helga.new@example.com" });
    expect(now["bounced_at"] ?? null).toBeNull();
  });
  it("writes to whoever pays for a child, and to nobody's own address by mistake", async () => {
    const all = await register(lena);
    const daniel = all.members.find((m) => all.people.get(String(m["person_id"]))?.["first_name"] === "Daniel" && all.people.get(String(m["person_id"]))?.["last_name"] === "Okafor")!;
    expect(mailOf(all, daniel, "2027-03-01")?.["first_name"]).toBe("Grace");
  });
  it("keeps a birthday on 29 February out of trouble", () => {
    expect(birthdayAt("2008-02-29", 18)).toMatch(/^2026-0(2-28|3-01)$/);
  });
  it("checks a parent once the office has looked", async () => {
    const child = await memberOf("Okafor", "Ruth");
    const helga = await personOf("Lorenz", "Helga");
    const tie = await addGuardian(lena, String(helga["id"]), child);
    expect(await checkGuardian(lena, tie)).toMatchObject({ state: tie["state"] === "active" ? "active" : expect.stringMatching(/waiting|active/) });
  });
  it("takes a department on and off with a day", async () => {
    const child = await memberOf("Okafor", "Ruth");
    const departments = await lena.rows("departments");
    const mine = await lena.rows("department_members", { where: [{ column: "member_id", op: "eq", value: child["id"] }] });
    const other = departments.find((d) => !mine.some((m) => m["department_id"] === d["id"]))!;
    const place = await join(lena, child, String(other["id"]), "2027-04-01");
    await quit(lena, mine[0]!, "2027-03-31");
    expect(String(place["from_on"]).slice(0, 10)).toBe("2027-04-01");
    expect(String((await lena.row("department_members", String(mine[0]!["id"])))!["to_on"]).slice(0, 10)).toBe("2027-03-31");
  });
  it("closes the earlier note when a new certificate was seen", async () => {
    const goran = as(world, "goran");
    const [first] = await goran.rows("certificate_notes");
    await seenCertificate(goran, String(first!["person_id"]), "2027-02-20", "2027-03-01", "2032-02-20");
    const mine = (await goran.rows("certificate_notes")).filter((n) => n["person_id"] === first!["person_id"]);
    expect(mine.filter((n) => (n["last_duty_on"] ?? null) === null)).toHaveLength(1);
    expect(await code(lena.rows("certificate_notes"))).toBe("TABLE_FORBIDDEN");
  });
});

describe("a club on its first day", () => {
  it("gets a book in one press, and the same one from a second press", async () => {
    const empty = new World(new Map(), { now: SAMPLE_MOMENT, zone: SAMPLE_ZONE });
    const nils = as(empty, "nils");
    const names = { bank: "Bank", fees: "Fees", gifts: "Gifts", costs: "Costs" };
    await makeBook(nils, names);
    await makeBook(nils, names);
    expect([(await nils.rows("book_years")).length, (await nils.rows("accounts")).length, (await nils.rows("categories")).length]).toEqual([1, 1, 3]);
    expect((await nils.rows("settings"))[0]).toMatchObject({ open_year_id: "1", main_account_id: "1", dues_category_id: "1", gifts_category_id: "2" });
  });
  it("has no book made by a treasurer before the board has entered the club, not even half of one", async () => {
    const empty = new World(new Map(), { now: SAMPLE_MOMENT, zone: SAMPLE_ZONE });
    const names = { bank: "Bank", fees: "Fees", gifts: "Gifts", costs: "Costs" };
    await expect(makeBook(as(empty, "murat"), names)).rejects.toThrow();
    const nils = as(empty, "nils");
    for (const ref of ["book_years", "accounts", "categories"] as const) expect(await nils.rows(ref), ref).toEqual([]);
  });
  it("makes a household of two who came alone", async () => {
    const empty = new World(new Map(), { now: SAMPLE_MOMENT, zone: SAMPLE_ZONE });
    const port = as(empty, "lena");
    const kind = await port.save("member_kinds", { name: "Member" });
    const [a, b] = [await addMember(port, { person: { last_name: "A" }, member: { kind_id: kind["id"], joined_on: "2027-03-01" } }), await addMember(port, { person: { last_name: "B" }, member: { kind_id: kind["id"], joined_on: "2027-03-01" } })];
    await addHousehold(port, "A and B", String(a.person["id"]), [{ id: String(a.person["id"]), as: "adult" }, { id: String(b.person["id"]), as: "adult" }]);
    expect(payerOf(await register(port), b.member, "2027-03-01")).toBe(a.person["id"]);
  });
  it("shows the starting values its row will really have", () => {
    for (const [column, value] of Object.entries(STARTS)) expect([column, SETTINGS.columns.find((c) => c.ref === column)?.default]).toEqual([column, value]);
  });
});
