// @vitest-environment happy-dom
/** The office's calls on the made-up club: whoever is needed again, parents, noes to photos, and what a death changes. */
import { beforeEach, describe, expect, it } from "vitest";

import { idOf, yes, type Row } from "../../data/rows.ts";
import { SAMPLE_PEOPLE, sampleWorld } from "../../data/sample/index.ts";
import type { World } from "../../data/world.ts";
import type { StaffPort } from "../port.ts";
import { sampleStaff } from "../sample.ts";
import {
  accept, addGuardian, addHousehold, answer, applicants, askGuardian, checkGuardian, club, comeBack, dayByStatutes, died, endGuardian, isExampleClub, letGo, needAgain, noMail, notNeeded, payerOf, paysFor, refusedIn, register, saveClub, savePerson, strike,
} from "./office.ts";

const as = (world: World, id: string): StaffPort => sampleStaff(world, SAMPLE_PEOPLE.find((p) => p.id === id)!);
let world: World;
let lena: StaffPort;
let petra: StaffPort;
beforeEach(() => {
  world = sampleWorld();
  [lena, petra] = [as(world, "lena"), as(world, "petra")];
});
const person = async (name: string): Promise<Row> => (await lena.rows("people")).find((p) => p["name"] === name)!;
const memberOf = async (name: string): Promise<Row> => { const p = await person(name); return (await lena.rows("members")).find((m) => idOf(m["person_id"]) === idOf(p["id"]))!; };
const tieOf = async (guardian: Row, child: Row): Promise<Row | undefined> => (await lena.rows("guardian_links")).find((g) => idOf(g["guardian_id"]) === idOf(guardian["id"]) && idOf(g["person_id"]) === idOf(child["id"]));
const gone = async (p: Row): Promise<Row> => lena.update("people", String(p["id"]), { done_on: "2027-02-01" });
const done = async (p: Row) => (await lena.row("people", String(p["id"])))!["done_on"] ?? null;

describe("somebody the club had let go, and needs again", () => {
  it.each<[string, (who: Row, child: Row) => Promise<unknown>]>([
    ["pays for somebody", (who, child) => memberOf(String(child["name"])).then((m) => paysFor(lena, m, null, String(who["id"])))],
    ["answers for a child", (who, child) => addGuardian(lena, String(who["id"]), child)],
    ["pays for a household", (who) => addHousehold(lena, "New", String(who["id"]), [])],
    ["gets an address typed", (who) => savePerson(lena, who, { street: "Neuer Weg 3" })],
  ])("is let go no longer once they are one who %s", async (_what, act) => {
    const [who, child] = [await gone(await person("Jonas Brandt")), await person("Mila Brandt")];
    await act(who, child);
    expect(await done(who)).toBeNull();
  });
  it("stays let go when only the note about them changes", async () => {
    const who = await gone(await person("Jonas Brandt"));
    await savePerson(lena, who, { note: "Has a key" });
    expect(await done(who)).toBe("2027-02-01");
  });
  it("is found among many, and nobody else is touched", async () => {
    const [who, other] = [await gone(await person("Jonas Brandt")), await gone(await person("Grace Okafor"))];
    await needAgain(lena, ...(await lena.rows("people")).map((p) => p["id"]).filter((id) => id !== other["id"]));
    expect([await done(who), await done(other)]).toEqual([null, "2027-02-01"]);
  });
  it("comes back without letters if they wanted none, and with them if they had only moved away", async () => {
    for (const [why, mail] of [["asked", false], ["moved_away", true]] as const) {
      const member = await memberOf("Jonas Brandt");
      await lena.update("members", String(member["id"]), { state: "leaving", leaves_on: "2027-02-20" });
      await lena.update("members", String(member["id"]), { state: "left" });
      const who = await lena.update("people", String(member["person_id"]), { ...noMail("2027-02-01", why), done_on: "2027-02-01" });
      await comeBack(lena, who, { kind_id: member["kind_id"], joined_on: "2027-03-01" });
      const now = (await lena.row("people", String(who["id"])))!;
      expect([now["done_on"] ?? null, yes(now["gets_mail"])], why).toEqual([null, mail]);
      world = sampleWorld();
      lena = as(world, "lena");
    }
  });
  it("is not among those nobody needs, while a member hangs on them", async () => {
    const list = (await notNeeded(lena, await register(lena))).map((x) => String(x.person["id"]));
    const payers = new Set((await lena.rows("members", { where: [{ column: "state", op: "eq", value: "active" }] })).map((m) => String(m["payer_id"] ?? m["person_id"])));
    expect(list.filter((id) => payers.has(id))).toEqual([]);
    await letGo(petra, []);
  });
});

describe("a parent", () => {
  it("whom the office has shut out is not asked again by a form, and starts from nothing by the office's hand", async () => {
    const [selin, mila] = [await person("Selin Brandt"), await person("Mila Brandt")];
    await endGuardian(lena, (await tieOf(selin, mila))!);
    expect(await askGuardian(lena, String(selin["id"]), mila)).toBe(false);
    expect((await tieOf(selin, mila))!["state"]).toBe("ended");
    await addGuardian(lena, String(selin["id"]), mila);
    expect(await tieOf(selin, mila)).toMatchObject({ state: "waiting", office_confirmed_at: null, guardian_proved_at: null, ended_by: null });
  });
  it("who applies with a child of theirs that was closed to them gets the membership, and not the child's page", async () => {
    const application = (await lena.rows("applications")).find((a) => a["state"] === "new")!;
    const [noe] = await applicants(lena, String(application["id"]));
    const [grace, mila] = [await person("Grace Okafor"), await person("Mila Brandt")];
    await addGuardian(lena, String(grace["id"]), mila);
    await checkGuardian(lena, (await tieOf(grace, mila))!).catch(() => undefined);
    await endGuardian(lena, (await tieOf(grace, mila))!);
    await accept(lena, application, "1", { applicant: { person: grace }, [String(noe!["id"])]: { person: mila, member: await memberOf("Mila Brandt") } });
    expect((await tieOf(grace, mila))!["state"]).toBe("ended");
  });
  it("is no parent of an adult: a birthday put right ends the link, one of a child moves the mail before eighteen", async () => {
    const [selin, mila, emil] = [await person("Selin Brandt"), await person("Mila Brandt"), await person("Emil Brandt")];
    await savePerson(lena, mila, { born_on: "2005-04-11" });
    expect(await tieOf(selin, mila)).toMatchObject({ state: "ended", ended_by: "age" });
    await savePerson(lena, emil, { born_on: "2016-05-10" });
    expect(await tieOf(selin, emil)).toMatchObject({ state: "active", warn_on: "2034-04-10" });
  });
});

describe("a no to photos", () => {
  const noes = (member: Row) => lena.rows("photo_noes", { where: [{ column: "member_id", op: "eq", value: member["id"] }, { column: "state", op: "eq", value: "stands" }] });
  it("of one parent is not gone over by the other's form, only by the office that asked", async () => {
    const [selin, grace] = [String((await person("Selin Brandt"))["id"]), String((await person("Grace Okafor"))["id"])];
    const mila = async () => (await memberOf("Mila Brandt"));
    await answer(lena, await mila(), "photo_website", false, selin);
    expect([yes((await mila())["photo_website"]), (await noes(await mila())).length]).toEqual([false, 1]);
    await answer(lena, await mila(), "photo_website", true, grace, "form");
    expect(yes((await mila())["photo_website"])).toBe(false);
    await answer(lena, await mila(), "photo_website", true, grace);
    expect([yes((await mila())["photo_website"]), (await noes(await mila())).length]).toEqual([true, 0]);
  });
  it("said twice stands once, and every answer keeps a day of its own", async () => {
    const mila = await memberOf("Mila Brandt");
    for (const on of [false, false, true, false]) await answer(lena, mila, "photo_website", on);
    expect(await noes(mila)).toHaveLength(1);
    expect((await lena.rows("consents")).filter((c) => idOf(c["member_id"]) === idOf(mila["id"]) && c["purpose"] === "photo_website").map((c) => c["state"])).toEqual(["withdrawn", "withdrawn"]);
  });
  it("is told from no answer in the form", () => {
    expect([refusedIn({ photo_website: true, photo_press: false }), refusedIn('{"photo_social":false}'), refusedIn(["photo_website"]), refusedIn(null), refusedIn("")]).toEqual([["photo_press"], ["photo_social"], [], [], []]);
  });
});

describe("somebody has died", () => {
  it("gets nothing, answers for nobody, and pays for nobody", async () => {
    const [selin, mila] = [await memberOf("Selin Brandt"), await person("Mila Brandt")];
    const before = await register(lena);
    expect(payerOf(before, await memberOf("Mila Brandt"), "2027-03-01")).toBe(String(selin["person_id"]));
    await died(lena, selin, "2027-02-28");
    const who = (await lena.row("people", String(selin["person_id"])))!;
    expect(who).toMatchObject({ no_mail_reason: "died", gets_mail: false, help_ok: false });
    expect((await tieOf(who, mila))!["state"]).toBe("ended");
    expect(payerOf(await register(lena), await memberOf("Mila Brandt"), "2027-03-01")).toBeNull();
  });
});

describe("a membership the board ends", () => {
  it("tells the board why only where an appeal goes to it", async () => {
    const [jonas, selin] = [await memberOf("Jonas Brandt"), await memberOf("Selin Brandt")];
    await strike(petra, jonas, "excluded", "2027-03-01", " Hit somebody ");
    expect(await lena.row("members", String(jonas["id"]))).toMatchObject({ state: "excluded", left_reason: "Hit somebody", board_reason: null });
    await saveClub(petra, { appeal_to_board: true });
    await strike(petra, selin, "excluded", "2027-03-01", "The same");
    expect((await lena.row("members", String(selin["id"])))!["board_reason"]).toBe("The same");
  });
  it("a notice that asks for a sooner day than the statutes give is said, a later one is not", async () => {
    const rules = { ...(await club(lena))!, notice_months: 3, only_at_year_end: true };
    const notice = (last_day: string) => dayByStatutes(lena, rules, { created_at: "2027-03-01T10:00:00.000Z", last_day });
    expect([notice("2027-04-01"), notice("2027-12-31"), notice("2028-12-31")]).toEqual(["2027-12-31", null, null]);
  });
});

it("knows the made-up club by the kinds of member it brings", async () => {
  expect([isExampleClub(await lena.rows("member_kinds")), isExampleClub([{ name: "Member", example: false }]), isExampleClub([])]).toEqual([true, false, false]);
});
