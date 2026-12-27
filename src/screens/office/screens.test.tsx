// @vitest-environment happy-dom
/** The office's screens, pressed and typed into as a secretary would, on the made-up club and on an empty one. */
import { afterEach, describe, expect, it } from "vitest";

import type { Row } from "../../data/rows.ts";
import type { World } from "../../data/world.ts";
import { staff } from "../../staff/state.ts";
import { clean, control, dialog, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";
import { groupFor } from "../../staff/ports/office.ts";
import type { StaffView } from "../../surface-nav.ts";

afterEach(clean);
const nobody = (world: World) => { for (const rows of world.rows.values()) rows.length = 0; };
const rows = (world: World, table: string) => world.rows.get(table)!;
const personOf = (world: World, last: string, first: string) => rows(world, "people").find((p) => p["last_name"] === last && p["first_name"] === first)!;
const memberOf = (world: World, last: string, first: string) => rows(world, "members").find((m) => m["person_id"] === personOf(world, last, first)["id"])!;
/** The page's own words, without the frame. */
const main = (page: HTMLElement): HTMLElement => page.querySelector("main")!;
const at = () => [staff.get().view, staff.get().rest];
let sample: World;
const member = async (last: string, first: string, as = "lena") => { const { world } = await openStaff("today", { as }); const id = String(memberOf(world, last, first)["id"]); return openStaff("member", { as, rest: id }); };

describe("an empty club", () => {
  it.each<[StaffView, string | undefined, string, string]>([
    ["today", undefined, "lena", "Add the first member"], ["today", undefined, "petra", "Go to the first steps"], ["members", undefined, "lena", "Add the first member"], ["applications", undefined, "lena", "Add somebody"],
    ["settings", "departments", "petra", "Add the first department"], ["settings", "kinds", "petra", "Make “Member”"], ["settings", "offices", "petra", "Add the first office"], ["settings", "closures", "petra", "Add closed days"], ["settings", "book", "petra", "Make the book"], ["certificates", undefined, "goran", "Note a certificate"],
  ])("has a way on: %s %s as %s", async (view, rest, as, go) => {
    const { page } = await openStaff(view, { as, prepare: nobody, ...(rest === undefined ? {} : { rest }) });
    expect([...page.querySelectorAll("main button, main a")].map(textOf).some((w) => w.includes(go))).toBe(true);
  });
  it("tells the treasurer what the money still needs, and lets go of what is there", async () => {
    const missing = async (prepare: (w: World) => void) => { const { page } = await openStaff("today", { as: "murat", prepare }); return [...main(page).querySelectorAll(".o-wait b")].map(textOf); };
    expect(await missing(nobody)).toEqual(["The club is not set up yet."]);
    const named = (more: Row) => (w: World) => { const club = { id: rows(w, "settings")[0]!["id"], club_name: "TSV", country: "DE", ...more }; nobody(w); rows(w, "settings").push(club); };
    expect(await missing(named({}))).toEqual(["The club’s bank account is missing.", "There is no cash book yet.", "The club has no fees yet.", "The tax office’s notice is missing."]);
    expect(await missing(named({ creditor_name: "TSV", creditor_id: "X", creditor_iban: "X", country: "DK" }))).toEqual(["There is no cash book yet.", "The club has no fees yet."]);
    expect(await missing(() => undefined)).not.toContain("The club has no fees yet.");
  });
  it("takes in its first member in one go, the kind of member with it", async () => {
    const { page, world } = await openStaff("members", { as: "lena", rest: "new", prepare: nobody });
    await press(control(page, /Make “Member”/));
    await type(field(page, "First name"), "Uma");
    await type(field(page, "Last name"), "Neu");
    await type(field(page, "Birthday"), "1990-04-05");
    await press(control(page, /Save$/));
    expect(rows(world, "members")).toHaveLength(1);
    expect(rows(world, "people")[0]).toMatchObject({ first_name: "Uma", last_name: "Neu", born_on: "1990-04-05" });
  });
  it("is set up step by step, and goes on where it was left", async () => {
    const { page, world } = await openStaff("setup", { as: "nils", prepare: nobody });
    await press(control(page, "Save and go on"));
    expect(textOf(main(page))).toContain("This is needed.");
    expect(rows(world, "settings")).toHaveLength(0);
    await type(field(page, "Name of the club"), "SV Example");
    await type(field(page, "Mail address of the club"), "club@example.com");
    await type(field(page, "Country"), "DE");
    await press(control(page, "Save and go on"));
    expect(rows(world, "settings")[0]).toMatchObject({ club_name: "SV Example", country: "DE", kind: "sport", notice_months: 3 });
    expect(control(page, /Departments and groups/).getAttribute("aria-expanded")).toBe("true");
    await press(control(page, "Later"));
    await press(control(page, "Make “Member”"));
    expect(rows(world, "member_kinds")).toHaveLength(1);
    // Another evening: the page opens at the first step that is still open.
    const kept = new Map([...world.rows].map(([k, v]) => [k, [...v]]));
    const again = await openStaff("setup", { as: "nils", prepare: (w) => { for (const [k, v] of kept) w.rows.get(k)!.splice(0, Infinity, ...v); } });
    expect(control(again.page, /Departments and groups/).getAttribute("aria-expanded")).toBe("true");
    expect(textOf(main(again.page))).toContain("3 of 10 done");
  });
});

describe("the first steps", () => {
  it("ask for the currency while Adminium has none, and set it there before the club is saved", async () => {
    const { page, world } = await openStaff("setup", { admin: true, rest: "club", currency: null });
    expect(textOf(main(page))).toContain("9 of 10 done");
    await press(control(page, "Save and go on"));
    expect(textOf(main(page))).toContain("This is needed.");
    await type(field(page, "Currency"), "DKK");
    await press(control(page, "Save and go on"));
    expect(await staff.get().port!.money()).toMatchObject({ currency: "DKK" });
    expect(rows(world, "settings")[0]).toMatchObject({ currency: "DKK" });
    expect(textOf(main(page))).toContain("All done");
  });
  it("only tell whoever cannot set it", async () => {
    const { page } = await openStaff("setup", { as: "petra", rest: "club", currency: null });
    expect(textOf(main(page))).toContain("No currency is set in Adminium yet");
    expect(page.querySelectorAll("main select")).toHaveLength(2);
  });
  it("open at the step the address names", async () => {
    const { page } = await openStaff("setup", { as: "petra", rest: "bank" });
    expect(control(page, /bank account/).getAttribute("aria-expanded")).toBe("true");
  });
  it("stay on the departments after the first one, so that its groups can follow", async () => {
    const { page } = await openStaff("setup", { as: "petra", prepare: (world) => { nobody(world); world.rows.set("settings", [{ id: "1", club_name: "SV Example", country: "DE", email: "club@example.com" }]); } });
    await press(control(page, "Add the first department"));
    await type(field(dialog(), "Name"), "Swimming");
    await press(control(dialog(), "Save"));
    await settle();
    expect(has(page, "Add a group")).toBe(true);
  });
});
describe("somebody new", () => {
  it("is not put into the household of the one before them, unless that is what was pressed", async () => {
    const { page } = await openStaff("members", { as: "lena", rest: "new" });
    await type(field(page, "First name"), "Ida");
    await type(field(page, "Last name"), "Quast");
    await type(field(page, "Birthday"), "1990-05-05");
    await press(control(page, /Save$/));
    await press(control(page, "Back to the members"));
    const { page: again } = await openStaff("members", { as: "lena", rest: "new" });
    expect([field(again, "Last name").value, textOf(main(again)).includes("Lives with")]).toEqual(["", false]);
    await type(field(again, "Last name"), "Quast");
    await type(field(again, "First name"), "Uwe");
    await type(field(again, "Birthday"), "1991-05-05");
    await press(control(again, /Save$/));
    await press(control(again, /One more of the family/));
    expect([field(again, "Last name").value, textOf(main(again)).includes("Lives with Uwe Quast")]).toEqual(["Quast", true]);
    await press(control(again, "Empty the form"));
  });
  it("typed in by hand goes into the group of their years, and a group without years is for all", async () => {
    const prepare = (w: World) => {
      nobody(w);
      rows(w, "member_kinds").push({ id: "1", name: "Member", active: true });
      rows(w, "departments").push({ id: "1", name: "Swimming", active: true });
      rows(w, "groups").push({ id: "1", department_id: "1", name: "Dolphins", born_from: 2016, born_to: 2020, active: true }, { id: "2", department_id: "1", name: "Evening", born_from: 1960, born_to: 2005, active: true });
    };
    const { page, world } = await openStaff("members", { as: "lena", rest: "new", prepare });
    await type(field(page, "First name"), "Ada");
    await type(field(page, "Last name"), "Zimt");
    await type(field(page, "Birthday"), "1990-05-05");
    await press(control(page, "Swimming"));
    await press(control(page, /Save$/));
    expect(rows(world, "group_members").map((g) => String(g["group_id"]))).toEqual(["2"]);
    expect(groupFor([{ id: "1", department_id: "1", active: true }], "1", "1970-01-01")).toMatchObject({ id: "1" });
  });
  it("is asked about when the club knows them, and is not made twice", async () => {
    const { page, world } = await openStaff("members", { as: "lena", rest: "new" });
    const daniel = personOf(world, "Okafor", "Daniel");
    await type(field(page, "First name"), "Daniel");
    await type(field(page, "Last name"), "Okafor");
    await type(field(page, "Birthday"), String(daniel["born_on"]).slice(0, 10));
    expect(textOf(main(page))).toContain("Is it the same person?");
  });
  it("leaves no member behind when only half was typed", async () => {
    const { page, world } = await openStaff("members", { as: "lena", rest: "new" });
    const before = rows(world, "members").length;
    // What was typed for the last one of a family stays, and is emptied by a press.
    if (has(page, "Empty the form")) await press(control(page, "Empty the form"));
    await type(field(page, "First name"), "Only");
    await press(control(page, /Save$/));
    expect(textOf(main(page))).toContain("Please type the last name.");
    expect(rows(world, "members")).toHaveLength(before);
  });
});

describe("an application", () => {
  const open = async (as = "lena", prepare?: (w: World) => void) => {
    const { world } = await openStaff("today", { as });
    const id = String(rows(world, "applications").find((a) => a["last_name"] === "Castellan")!["id"]);
    return openStaff("application", { as, rest: id, ...(prepare === undefined ? {} : { prepare }) });
  };
  it("is taken in with one press, and says what was made", async () => {
    const { page, world } = await open();
    expect(textOf(main(page))).toContain("Marie Castellan wants to join with 2 children");
    await press(control(page, /Take in$/));
    expect(textOf(main(page))).toMatch(/Noé.*Lia are members/);
    expect(rows(world, "applications").find((a) => a["last_name"] === "Castellan")!["state"]).toBe("accepted");
    await press(control(page, "Back to Today"));
    expect(at()).toEqual(["today", null]);
  });
  it("asks about somebody the club knows, and waits for the answer", async () => {
    const was = (w: World) => {
      const who = w.rows.get("application_people")!.find((p) => p["first_name"] === "Noé")!;
      w.rows.get("people")!.push({ ...w.rows.get("people")![0]!, id: "9001", first_name: "Noe", last_name: "Castellan", name: "Noe Castellan", born_on: who["born_on"], birth_year: String(who["born_on"]).slice(0, 4), email: null, sign_in_email: null, user_id: null, created_at: "2024-01-01T00:00:00.000Z" });
      w.rows.get("members")!.push({ ...w.rows.get("members")![0]!, id: "9002", number_seq: 902, person_id: "9001", state: "left", leaves_on: "2025-12-31", payer_id: null });
    };
    const { page, world } = await open("lena", was);
    expect([has(page, /1 question left/), has(page, /Take in$/)]).toEqual([true, false]);
    await press(control(page, "The same person"));
    expect(textOf(main(page))).toContain("The old number 902 stays in the history.");
    const people = rows(world, "people").length;
    await press(control(page, /Take in$/));
    // Marie and Lia are new; Noé is who he was.
    expect(rows(world, "people")).toHaveLength(people + 2);
    expect(rows(world, "members").filter((m) => m["person_id"] === "9001").map((m) => m["state"]).sort()).toEqual(["active", "left"]);
  });
  it("is refused with a line, and the list says so", async () => {
    const { page, world } = await open();
    await press(control(page, "Refuse"));
    await type(document.querySelector("textarea"), "We are full until autumn.");
    await press(control(page, "Refuse and send the line"));
    expect(rows(world, "applications").find((a) => a["last_name"] === "Castellan")).toMatchObject({ state: "refused", answer_text: "We are full until autumn." });
    expect([has(page, "Refuse"), textOf(main(page)).includes("We are full until autumn.")]).toEqual([false, true]);
  });
});

describe("one member", () => {
  it("tells the second of two people that the first was quicker", async () => {
    const { page, world } = await member("Okafor", "Grace");
    await press(control(page, "Change something"));
    await press(control(dialog(), /Name, address/));
    const sheet = dialog();
    await type(field(sheet, "Street and number"), "Elsewhere 2");
    // Somebody else, meanwhile.
    personOf(world, "Okafor", "Grace")["street"] = "Somewhere 1";
    await press(control(sheet, "Save"));
    expect(textOf(dialog())).toContain("Somebody else changed this a moment ago.");
    expect(personOf(world, "Okafor", "Grace")["street"]).toBe("Somewhere 1");
  });
  it("shows the board and the secretary what each may do", async () => {
    const { page: hers } = await member("Okafor", "Grace", "lena");
    const secretary = textOf(hers);
    const { page: chairs } = await member("Okafor", "Grace", "petra");
    expect([/Strike/.test(secretary), /IBAN|DE\d\d/.test(secretary), /IBAN|DE\d\d/.test(textOf(chairs))]).toEqual([false, false, false]);
  });
  it("is only to be read for the treasurer, who says on the household's page who pays", async () => {
    const { page, world } = await member("Okafor", "Grace", "murat");
    expect(has(page, /^Change$/)).toBe(false);
    const home = rows(world, "household_people").find((h) => h["person_id"] === personOf(world, "Okafor", "Grace")["id"])!;
    const { page: his } = await openStaff("household", { as: "murat", rest: String(home["household_id"]) });
    expect([has(his, /^Set a price by hand$|by hand/i), has(his, /moves out|Add/)]).toEqual([true, false]);
    expect(his.querySelectorAll("button.o-pays").length).toBeGreaterThan(0);
  });
  it("has a proof written down by the secretary, with the day a new one is asked for", async () => {
    const { page, world } = await member("Okafor", "Grace", "lena");
    const before = rows(world, "proofs").length;
    await press(control(page, /^Change/));
    await press(control(dialog(), "A proof for a lower fee"));
    await press(control(dialog(), /Student or trainee/));
    await type(field(dialog(), "Good until"), "2027-09-30");
    await press(control(dialog(), "Save"));
    expect(rows(world, "proofs")).toHaveLength(before + 1);
    expect(rows(world, "proofs").at(-1)).toMatchObject({ what: "student", valid_until: "2027-09-30", remind_on: "2027-09-02" });
  });
  it("is linked with the staff account they sign in with, one account to one person", async () => {
    const { page, world } = await member("Hoffmann", "Lena", "lena");
    const mine = () => personOf(world, "Hoffmann", "Lena")["user_id"] ?? null;
    const account = mine();
    const set = async (who: string) => {
      await press(control(page, /^Change/));
      await press(control(dialog(), "Works here: their staff account"));
      // Nobody else's account is offered.
      expect([...dialog().querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Does not work here", "Lena Hoffmann"]);
      await type(field(dialog(), "Signs in as"), who);
      await press(control(dialog(), "Save"));
    };
    await set("");
    expect(mine()).toBeNull();
    await set(String(account));
    expect(mine()).toBe(account);
  });
  it("shows the board that somebody was excluded, and the reason to the office alone", async () => {
    const out = (w: World) => Object.assign(memberOf(w, "Brandt", "Jonas"), { state: "excluded", leaves_on: "2027-02-20", left_reason: "Hit somebody", told_on: "2027-02-21" });
    for (const [as, reads] of [["lena", true], ["petra", false]] as const) {
      const { world } = await openStaff("today", { as });
      const { page } = await openStaff("member", { as, rest: String(memberOf(world, "Brandt", "Jonas")["id"]), prepare: out });
      expect(textOf(main(page)).includes("Hit somebody"), as).toBe(reads);
      expect(textOf(main(page)).includes("The office knows why"), as).toBe(!reads);
    }
  });
  it("is put back on the list by the board alone", async () => {
    const { world } = await openStaff("today", { as: "petra" });
    const grace = memberOf(world, "Okafor", "Grace");
    const id = String(grace["id"]);
    const prepare = (w: World) => { Object.assign(memberOf(w, "Okafor", "Grace"), { state: "struck", leaves_on: "2027-03-01", left_reason: "Two years without a fee" }); };
    const { page: hers } = await openStaff("member", { as: "lena", rest: id, prepare });
    expect(has(hers, "The board has changed its mind")).toBe(false);
    const { page, world: now } = await openStaff("member", { as: "petra", rest: id, prepare });
    await press(control(page, "The board has changed its mind"));
    await press(control(dialog(), "Put the name back"));
    expect(memberOf(now, "Okafor", "Grace")).toMatchObject({ state: "active", left_reason: null, leaves_on: null, number_seq: grace["number_seq"] });
  });
});

describe("the settings", () => {
  it("show each role its own parts", async () => {
    const words = async (as: string) => { const { page } = await openStaff("settings", { as }); return [...main(page).querySelectorAll("li b")].map(textOf); };
    expect(await words("murat")).toEqual(["Bank account and debits", "Joining fee and reminders", "Gifts and the tax office", "Cash book"]);
    expect(await words("petra")).toHaveLength(12);
    expect(await words("lena")).toHaveLength(4);
  });
  it("keep what was typed while somebody looks at another part", async () => {
    const { page } = await openStaff("settings", { as: "petra", rest: "club" });
    await type(field(page, "Phone"), "0400 0000 99");
    const { goStaff } = await import("../../staff/state.ts");
    goStaff("settings");
    await settle();
    expect(textOf(main(page))).toContain("Something you typed is not saved yet.");
    goStaff("settings", "club");
    await settle();
    expect(field(page, "Phone").value).toBe("0400 0000 99");
  });
  it("refuse an account number with a typing mistake, and lock the year once fees were announced", async () => {
    const { page, world } = await openStaff("settings", { as: "murat", rest: "bank" });
    const before = rows(world, "settings")[0]!["creditor_iban"];
    await type(field(page, "Account holder"), "SV Example");
    await type(field(page, "The club's IBAN"), "DE02 5001 0517 0137 0750 31");
    await press(control(page, "Save"));
    expect(textOf(main(page))).toContain("There is a typing mistake in it.");
    expect(rows(world, "settings")[0]!["creditor_iban"]).toBe(before);
    await type(field(page, "The club's IBAN"), "de02 5001 0517 0137 0750 30");
    await press(control(page, "Save"));
    expect(rows(world, "settings")[0]).toMatchObject({ creditor_iban: "DE02500105170137075030", creditor_name: "SV Example" });
    const year = await openStaff("settings", { as: "petra", rest: "year", prepare: (w) => { const [run] = w.rows.get("fee_runs")!; w.rows.get("fee_runs")!.push({ ...(run ?? {}), id: "77", state: "announced" }); } });
    expect((field(year.page, "The club's year starts in") as HTMLInputElement).disabled).toBe(true);
  });
  it("switch a mail off, and say who gets the office's own", async () => {
    const { page, world } = await openStaff("settings", { as: "petra", rest: "mails" });
    const tick = [...main(page).querySelectorAll("label")].find((l) => textOf(l).startsWith("Welcome to the club"))!;
    await press(tick.querySelector("input") ?? tick);
    await press(control(page, "Save"));
    expect(rows(world, "settings")[0]!["welcome_on"]).toBe(false);
  });
  it("make a colour live only by a press, and say when it is moved", async () => {
    const { page, world } = await openStaff("settings", { as: "petra", rest: "look" });
    expect(has(page, /Make it live/)).toBe(false);
    await type(field(page, "Colour"), "#008c42");
    expect(textOf(main(page))).toMatch(/Shown as #\w{6}\. Neither dark nor white text can be read on #008c42\./);
    expect(rows(world, "settings")[0]!["color"]).not.toBe("#008c42");
    await press(control(page, /Make it live/));
    expect(rows(world, "settings")[0]!["color"]).toBe("#008c42");
  });
  it("end the old term when somebody new takes an office", async () => {
    const { page, world } = await openStaff("settings", { as: "petra", rest: "offices" });
    const held = rows(world, "office_terms").length;
    await press(control(page, "Somebody new"));
    await type(field(dialog(), "Person"), "Okafor Grace");
    await press(control(dialog(), "Take Grace Okafor"));
    await press(control(dialog(), "Save"));
    expect(rows(world, "office_terms")).toHaveLength(held + 1);
    expect(rows(world, "office_terms").filter((x) => x["office_id"] === rows(world, "office_terms").at(-1)!["office_id"] && String(x["to_on"]).startsWith("2027-02-28"))).toHaveLength(1);
  });
  it("take over the public holidays that are ticked: none twice, and a training that stays is named", async () => {
    const { page, world } = await openStaff("settings", { as: "lena", rest: "closures", prepare: (w) => void Object.assign(rows(w, "trainings").find((x) => x["state"] === "planned")!, { starts_at: "2027-03-26T16:00:00Z", slot_id: null }) });
    await press(control(page, "Add public holidays"));
    expect(textOf(dialog())).toMatch(/Karfreitag\s*1 training stays planned on this day until somebody calls it off\./);
    expect(textOf(dialog())).toMatch(/Christi Himmelfahrt\s*Already closed/);
    await press(control(dialog(), "Tick all"));
    await press(control(dialog(), "Add days: 7"));
    const made = rows(world, "closures").filter((c) => c["holiday_id"] != null);
    expect(made).toHaveLength(7);
    expect(made[0]).toMatchObject({ from_on: "2027-03-26", to_on: "2027-03-26", reason: "Karfreitag", holiday_id: 1, active: true });
    expect(rows(world, "trainings").find((x) => String(x["starts_at"]).startsWith("2027-03-26T16"))!["state"]).toBe("planned");
    expect(has((await openStaff("settings", { as: "lena", rest: "closures", addOns: [] })).page, "Add public holidays")).toBe(false);
  });
  it("add a department and a group with its years", async () => {
    const { page, world } = await openStaff("settings", { as: "petra", rest: "departments" });
    await press(control(page, "Another department"));
    await type(field(dialog(), "Name"), "Table tennis");
    await press(control(dialog(), "Save"));
    expect(rows(world, "departments").at(-1)).toMatchObject({ name: "Table tennis", active: true });
    await press(control(page, "Add a group"));
    await type(field(dialog(), "Name"), "Young");
    await type(field(dialog(), "Born from"), "2020");
    await type(field(dialog(), "Born until"), "2015");
    expect(textOf(dialog())).toContain("This is before the first year.");
    await type(field(dialog(), "Born until"), "2022");
    await press(control(dialog(), "Save"));
    expect(rows(world, "groups").at(-1)).toMatchObject({ name: "Young", born_from: 2020, born_to: 2022 });
  });
});

describe("the certificates", () => {
  it("are noted with days only, for one role only", async () => {
    const { page, world } = await openStaff("certificates", { as: "goran" });
    const before = rows(world, "certificate_notes").length;
    await press(control(page, "Note a certificate"));
    await type(field(dialog(), "Person"), "okafor gr");
    await press(control(dialog(), "Take Grace Okafor"));
    await type(field(dialog(), "Date on the certificate"), "2027-02-10");
    expect(field(dialog(), "Next one by").value).toBe("2032-02-10");
    await press(control(dialog(), "Save"));
    expect(rows(world, "certificate_notes")).toHaveLength(before + 1);
    const { page: hers } = await openStaff("certificates", { as: "lena" });
    // The page is not hers: she is where her own day begins.
    expect([textOf(hers.querySelector("h1")).startsWith("Today"), textOf(hers).includes("seen on")]).toEqual([true, false]);
  });
});

describe("today", () => {
  it("does not say that nothing waits while the club is still being set up", async () => {
    const { page } = await openStaff("today", { as: "petra", prepare: (w) => { const settings = rows(w, "settings")[0]!; nobody(w); rows(w, "settings").push({ id: settings["id"], club_name: "TSV", country: "DE", email: "club@example.com" }); } });
    expect(textOf(main(page))).not.toContain("Nothing waits");
    expect(textOf(main(page))).toMatch(/first steps|First steps/);
  });
  it("names what waits, and forgets what is done", async () => {
    const { page, world } = await openStaff("today", { as: "lena" });
    sample = world;
    expect(textOf(main(page))).toContain("Castellan");
    rows(sample, "applications").forEach((a) => { if (a["state"] === "new") a["state"] = "refused"; });
    const { page: after } = await openStaff("today", { as: "lena", prepare: (w) => w.rows.get("applications")!.forEach((a) => { a["state"] = "refused"; }) });
    expect(textOf(main(after))).not.toContain("Castellan");
  });
  it("tells the board whose certificate of good conduct does not count, and nobody else", async () => {
    const seen = async (as: string, prepare?: (w: World) => void) => textOf(main((await openStaff("today", { as, ...(prepare === undefined ? {} : { prepare }) })).page));
    const until = (day: string | null) => (w: World) => {
      const tobias = rows(w, "people").find((p) => p["name"] === "Tobias Renk")!["id"];
      w.rows.set("certificate_notes", rows(w, "certificate_notes").flatMap((n) => (n["person_id"] !== tobias ? [n] : day === null ? [] : [{ ...n, next_on: day }])));
    };
    expect(await seen("petra", until("2027-02-20"))).toMatch(/Tobias Renk: the certificate of good conduct ran out on .*20 Feb.*2027/);
    expect(await seen("petra", until(null))).toMatch(/Tobias Renk trains children and has shown no certificate/);
    expect(await seen("petra")).not.toMatch(/Tobias Renk.*certificate/);
    expect(await seen("lena", until(null))).not.toMatch(/certificate/);
  });
  it("counts the letters of a meeting nobody has posted, the mails that did not go, and the minutes nobody has signed", async () => {
    const [seen, now] = [async (prepare: (w: World) => void) => textOf(main((await openStaff("today", { as: "lena", prepare })).page)), "2027-03-01T09:00:00.000Z"];
    const at = (w: World, state: string, more: Row = {}) => {
      const m = rows(w, "meetings").find((x) => x["state"] === "planned")!;
      Object.assign(m, { state, invited_at: now, invite_by: "2027-03-05", ...more });
      rows(w, "members").slice(0, 4).forEach((x, i) => rows(w, "meeting_people").push({ id: 95_000 + i, meeting_id: m["id"], member_id: x["id"], person_id: x["person_id"], told_id: rows(w, "members")[Math.min(i, 2)]!["person_id"], invited_how: i === 0 ? "both" : "post", posted_on: i === 1 ? "2027-03-01" : null }));
      return m;
    };
    const called = await seen((w) => { const m = at(w, "invited"); rows(w, "messages").push({ id: 95_000, kind: "invitation", meeting_id: m["id"], person_id: rows(w, "people")[9]!["id"], state: "failed" }); });
    expect(called).toMatch(/2 people get their invitation by post/);
    expect(called).toMatch(/One invitation could not be sent by mail/);
    expect(await seen((w) => at(w, "called_off", { why: "Water." }))).toMatch(/2 people get a letter that the meeting is off/);
    expect(await seen((w) => at(w, "held", { starts_at: "2027-02-20T18:00:00.000Z" }))).toMatch(/The minutes of the meeting are not signed.*To the minutes/);
    expect(await seen((w) => at(w, "invited", { starts_at: "2027-02-20T18:00:00.000Z" }))).toMatch(/The meeting has not been closed/);
  });
});

describe("how a payer pays", () => {
  it("takes a signed sheet, says what is wrong with it, and never shows the account again", async () => {
    const start = await openStaff("today", { as: "lena" });
    const by = rows(start.world, "people").find((p) => p["mandate_id"] == null && p["email"] != null && rows(start.world, "members").some((m) => m["person_id"] === p["id"] && m["state"] === "active") && !rows(start.world, "household_people").some((h) => h["person_id"] === p["id"]))!;
    await clean();
    const { page, world } = await openStaff("household", { as: "lena", rest: `p${String(by["id"])}` });
    expect(textOf(main(page))).toContain("By bank transfer.");
    await press(control(page, "Ask by mail for a mandate"));
    expect(personOf(world, String(by["last_name"]), String(by["first_name"]))["mandate_asked_at"]).toBeTruthy();
    await press(control(page, "Type in a signed sheet"));
    await type(field(dialog(), "IBAN"), "DE89 3704 0044 0532 0130 01");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("There is a typing mistake in it.");
    await type(field(dialog(), "IBAN"), "de89 3704 0044 0532 0130 00");
    await type(field(dialog(), "Signed on"), "2023-01-01");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("more than three years old");
    await type(field(dialog(), "Signed on"), "2027-02-27");
    await press(control(dialog(), "Save"));
    await settle();
    expect(rows(world, "mandates").filter((m) => m["payer_id"] === by["id"])).toMatchObject([{ iban: "DE89370400440532013000", last4: "3000", how: "paper", signed_on: "2027-02-27", state: "active" }]);
    expect(textOf(main(page))).toContain("By debit. The mandate is signed.");
    expect(textOf(page)).not.toContain("3000");
  });
});
