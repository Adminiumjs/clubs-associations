// @vitest-environment happy-dom
/** The pages of departments, training, helping and the figures on the made-up club, pressed as a person would. */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { World } from "../../data/world.ts";
import type { Row } from "../../data/rows.ts";
import { clean, control, dialog, field, has, openStaff, press, settle, textOf, type } from "../../testing/render.tsx";

const HALL = Date.parse("2027-03-02T15:58:00Z");
const rows = (world: World, table: string): Row[] => world.rows.get(table)!;
const named = (world: World, table: string, name: string): Row => rows(world, table).find((r) => r["name"] === name)!;
const tick = (page: ParentNode, name: string): HTMLInputElement => [...page.querySelectorAll<HTMLLabelElement>("label.tick")].find((l) => textOf(l).startsWith(name))!.querySelector("input")!;
const footer = (page: ParentNode) => textOf(page.querySelector(".p-foot"));
const number = (page: ParentNode) => textOf(page.querySelector(".shirt .no > span"));
const phone = (narrow: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: !narrow && q.includes("min-width"), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
beforeEach(() => { localStorage.clear(); phone(true); });
afterEach(async () => { await clean(); vi.unstubAllGlobals(); });

describe("training on a phone", () => {
  it("opens the training that is on, and is done in three presses", async () => {
    const { page, world } = await openStaff("training", { as: "tobias", now: HALL });
    expect([textOf(page.querySelector(".shirt .nm")), number(page), footer(page)]).toEqual(["Dolphins", "13", "Done: 13 are here"]);
    expect(textOf(page.querySelector(".sp-list"))).toContain("Mila Brandtcan't come");
    await press(tick(page, "Juna Busch"));
    expect([number(page), footer(page)]).toEqual(["12", "Done: 12 are here"]);
    await press(control(page, /^Done: 12/));
    await vi.waitFor(async () => { await settle(); expect(textOf(page)).toContain("Done at 16:58."); });
    const training = rows(world, "trainings").find((t) => t["group_id"] === named(world, "groups", "Dolphins")["id"] && String(t["starts_at"]).startsWith("2027-03-02"))!;
    const marks = rows(world, "attendance").filter((a) => a["training_id"] === training["id"]);
    expect([training["state"], marks.length, marks.filter((m) => m["mark"] === "here").length, marks.filter((m) => m["mark"] === "excused").length]).toEqual(["held", 14, 12, 1]);
    // Once it is done nothing is pressed by mistake; it can be changed on purpose.
    expect([tick(page, "Zoe Klein").disabled, footer(page)]).toEqual([true, "Change it"]);
    await press(control(page, "Change it"));
    await press(tick(page, "Zoe Klein"));
    expect(footer(page)).toBe("Done: 11 are here");
  });
  it("shows whom to photograph and where, and says who decides", async () => {
    const { page } = await openStaff("training", { as: "tobias", now: HALL });
    await press(control(page, "Photos of Mila: Website"));
    expect(textOf(dialog())).toContain("Photos of MilaWebsiteYesPressNoSocial mediaNo");
    expect(has(page, "Call about Mila Brandt")).toBe(true);
  });
  it("says that there is no signal before anything is pressed, and keeps the list", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { page } = await openStaff("training", { as: "tobias", now: HALL });
    expect(textOf(page)).toContain("No signal here. It is kept on this phone and sent later, by itself.");
    expect(footer(page)).toBe("Keep on this phone");
    vi.restoreAllMocks();
  });
  it("on another day says when the next one is, and asks for the list that is missing", async () => {
    const { page } = await openStaff("training", { as: "tobias" });
    expect(textOf(page.querySelector("h1"))).toBe("No training today");
    expect(textOf(page)).toContain("Today is Mon 1 Mar. Seahorses: next on Tue 2 Mar, 16:00. Dolphins: next on Tue 2 Mar, 17:00.");
    await press(control(page, /Fill in/));
    expect([textOf(page.querySelector(".shirt .nm")), number(page)]).toEqual(["Dolphins", "14"]);
  });
  it("calls a training off with a reason, and shows it", async () => {
    const { page, world } = await openStaff("training", { as: "tobias", now: HALL });
    await press(control(page, "Call it off"));
    expect(dialog().querySelector<HTMLButtonElement>(".btn.p")!.disabled).toBe(true);
    await type(field(dialog(), /^Why\?/), "The pool is closed");
    await press(control(dialog(), "Call it off"));
    expect(rows(world, "trainings").filter((t) => t["state"] === "cancelled").map((t) => t["why"])).toEqual(["The pool is closed"]);
    expect(textOf(page.querySelector("h1"))).toBe("No training today");
    await press(control(page.querySelector(".sp-day")!, "Open"));
    expect(textOf(page)).toContain("Called off The pool is closed");
    expect(page.querySelector(".p-foot")).toBeNull();
  });
  it("moves the place by hand, so that the weekly plan leaves it", async () => {
    const { page, world } = await openStaff("training", { as: "tobias", now: HALL });
    await press(control(page, "Move it"));
    await type(field(dialog(), /^Where/), "Lake");
    await press(control(dialog(), "Move it"));
    expect(rows(world, "trainings").filter((t) => t["place"] === "Lake").map((t) => t["place_by_hand"])).toEqual([true]);
    expect(textOf(page)).toContain("17:00, Lake");
  });
  it("shows a trainer whose last day is over no names", async () => {
    const { page } = await openStaff("training", { as: "tobias", now: Date.parse("2027-03-09T15:58:00Z") });
    expect(textOf(page)).not.toContain("Mila");
    expect(page.querySelector(".sp-list")).toBeNull();
  });
  it("keeps nobody's name in the browser", async () => {
    const { page } = await openStaff("training", { as: "tobias", now: HALL });
    await press(tick(page, "Juna Busch"));
    expect(Object.values({ ...localStorage }).join()).not.toMatch(/Juna|Mila/);
  });
});

describe("a department", () => {
  it("shows its groups with size, time and trainer, and who joined", async () => {
    phone(false);
    const { page } = await openStaff("department", { as: "ines" });
    expect([textOf(page.querySelector(".shirt .nm")), number(page)]).toEqual(["Swimming", "52"]);
    const table = textOf(page.querySelector(".sp-groups"));
    expect(table).toContain("14Dolphinsborn 2015 to 2018Tuesday 17:00Tobias Renk");
    expect(table).toContain("2Seahorsesborn 2019 to 2021Tuesday 16:00");
    expect(textOf(page)).toContain("Nobody is leaving.");
    expect(textOf(page)).toContain("no addresses and no money");
  });
  it("gives somebody whose last day comes one more year, in all their groups", async () => {
    phone(false);
    const { page, world } = await openStaff("department", { as: "ines" });
    expect(textOf(page.querySelector(".next"))).toBe("2 groups close for Tobias Renk on Sun 7 MarGive one more year");
    await press(control(page, /Give one more year/));
    expect(rows(world, "group_staff").map((s) => String(s["to_on"]).slice(0, 10))).toEqual(["2028-03-07", "2028-03-07"]);
  });
  it("says in red that a group has no trainer, and finds one", async () => {
    phone(false);
    const { page, world } = await openStaff("department", { as: "ines", now: Date.parse("2027-03-08T09:00:00Z") });
    expect(textOf(page.querySelector(".sub-line"))).toContain("16 children have no trainer.");
    expect(textOf(page.querySelector(".sp-groups"))).toContain("nobodysince 8 Mar 2027");
    await press(control(page, /Choose somebody/));
    const who = dialog().querySelector("select")!;
    await type(who, [...who.options].find((o) => o.textContent === "Ines Albers")!.value);
    await press(control(dialog(), "Let them train"));
    expect(rows(world, "group_staff").at(-1)).toMatchObject({ from_on: "2027-03-08", to_on: "2027-12-31" });
  });
  it("puts a child in a group by the year of birth, and all the same in another", async () => {
    phone(false);
    const { page, world } = await openStaff("department", { as: "ines" });
    await press(control(page, "Put a child in a group"));
    await type(field(page, "Which child?"), "sahin");
    await press([...page.querySelectorAll<HTMLElement>(".sp-pick")][0]!);
    expect(textOf(page)).toContain("Seahorsesfits: born 2019 to 2021Take outIn this group");
    expect(textOf(page)).toContain("Dolphinstoo early: born 2015 to 2018");
    await press(control(page, "Put Romy Sahin in Dolphins"));
    expect(rows(world, "group_members").filter((m) => m["name"] === "Romy Sahin" && m["active"] === true)).toHaveLength(2);
  });
  it("shows one group with its list, and lets the head take somebody out", async () => {
    phone(false);
    const { page, world } = await openStaff("department", { as: "ines", rest: undefined });
    await press(control(page, "See the list Dolphins"));
    expect([textOf(page.querySelector(".shirt .nm")), number(page), page.querySelectorAll(".sp-member").length]).toEqual(["Dolphins", "14", 14]);
    await press(control(page, "Take Zoe Klein out of Dolphins"));
    await press(control(dialog(), "Take out"));
    expect([number(page), named(world, "group_members", "Zoe Klein")["active"]]).toEqual(["13", false]);
  });
});

describe("helping", () => {
  const AFTER = Date.parse("2027-04-25T08:00:00Z");
  it("counts who is still wanted, shift by shift", async () => {
    phone(false);
    const { page } = await openStaff("duties", { as: "ines" });
    expect(number(page)).toBe("5");
    expect(textOf(page.querySelector(".sub-line"))).toBe("people are still wanted on Sat 24 Apr. 11 of 16 places are taken.Club house");
    const table = textOf(page.querySelector(".sp-duties"));
    expect(table).toContain("Putting up tents");
    expect(table).toContain("08:00 to 10:00Wanted 4");
    expect(table).toContain("Jens Keller3 more");
  });
  it("counts the hours of a day once, for whoever was here", async () => {
    phone(false);
    const { page, world } = await openStaff("duties", { as: "ines", now: AFTER });
    expect(number(page)).toBe("29");
    await press(tick(page, "Jens Keller"));
    expect([number(page), textOf(page.querySelector(".sub-line")), textOf(page.querySelector(".next"))]).toEqual(["27", "hours, from 10 people who were here.", "Each gets the hours on their pageCount 27 hours"]);
    const before = rows(world, "hours").length;
    await press(control(page, /Count 27 hours/));
    const made = rows(world, "hours").slice(before);
    expect([made.length, made.reduce((n, h) => n + Number(h["minutes"]), 0) / 60, new Set(made.map((h) => h["season"])).size]).toEqual([10, 27, 1]);
    expect(textOf(page)).toContain("Jens Keller was not here");
    expect(has(page, /Count/)).toBe(false);
  });
  it("offers to move somebody where too many want the same", async () => {
    phone(false);
    const { page, world } = await openStaff("duties", { as: "ines", prepare: (w) => {
      const [grill, tents] = ["Grill", "Taking tents down"].map((x) => rows(w, "duties").find((d) => d["title"] === x)!);
      const list = rows(w, "duty_people");
      const jens = list.find((h) => h["duty_id"] === tents!["id"])!;
      jens["duty_id"] = grill!["id"];
      const simon = named(w, "people", "Simon Richter");
      list.push({ ...jens, id: "9001", ...("name" in jens ? { name: "Simon Richter" } : {}), person_id: simon["id"], member_id: rows(w, "members").find((m) => m["person_id"] === simon["id"])!["id"] });
    } });
    expect(textOf(page)).toContain("Grill: 3 people want to do it, 2 are wanted. 4 more are wanted for: Taking tents down.");
    await press(control(page, "Move Simon Richter"));
    await press(control(dialog(), /^Taking tents down/));
    const tents = rows(world, "duties").find((d) => d["title"] === "Taking tents down")!;
    expect(rows(world, "duty_people").filter((h) => h["duty_id"] === tents["id"]).map((h) => h["id"])).toEqual(["9001"]);
  });
  it("adds a shift to the same day", async () => {
    phone(false);
    const { page, world } = await openStaff("duties", { as: "ines" });
    await press(control(page, "Add a duty"));
    await type(field(dialog(), /^What/), "Drinks");
    await type(field(dialog(), /^To/), "20:00");
    await press(control(dialog(), "Save"));
    expect(rows(world, "duties").at(-1)).toMatchObject({ title: "Drinks", day: "2027-04-24", people_wanted: 2, open: true });
    expect(textOf(page.querySelector(".sp-duties"))).toContain("Drinks");
  });
  it("lets the head look at what a member put down, and the office see who still owes", async () => {
    phone(false);
    const { page, world } = await openStaff("duties", { as: "ines", rest: "hours" });
    expect(textOf(page)).toContain("Rainer Scholz, 1.5 hours");
    await press(control(page, "Count the hours of Rainer Scholz"));
    expect(rows(world, "hours").every((h) => h["state"] === "confirmed")).toBe(true);
    const office = await openStaff("duties", { as: "lena", rest: "hours" });
    expect(textOf(office.page)).toContain("Who still owes hours");
    // What stands on the members' pages is what is worked out, but for the hours nobody has looked at.
    expect(has(office.page, /Bring them up to date/)).toBe(false);
  });
  it("brings the members' pages up to date once hours are counted", async () => {
    phone(false);
    const { page, world } = await openStaff("duties", { as: "lena", rest: "hours" });
    await press(control(page, "Count the hours of Rainer Scholz"));
    await press(control(page, /Bring them up to date/));
    const rainer = named(world, "people", "Rainer Scholz");
    expect(rows(world, "members").find((m) => m["person_id"] === rainer["id"])!["hours_open"]).toBe(510);
    expect(has(page, /Bring them up to date/)).toBe(false);
  });
});

describe("the figures", () => {
  it("counts the first of January, adds up, and names who is long with the club", async () => {
    phone(false);
    const { page } = await openStaff("figures", { as: "lena" });
    const facts = [...page.querySelectorAll(".sp-facts dd")].map((x) => Number(textOf(x)));
    expect(facts.slice(0, 4).reduce((a, b) => a + b, 0)).toBe(facts[4]);
    expect(number(page)).toBe(String(facts[4]));
    const years = [...page.querySelectorAll(".sp-years tbody tr")].map((r) => Number(textOf(r.lastElementChild)));
    expect(years.reduce((a, b) => a + b, 0)).toBe(facts[4]);
    expect(textOf(page.querySelector(".sp-honours"))).toBe("50 yearssince 1977Dirk NaumannRuth Seidel40 yearssince 1987Goran IlicWalter Pereira25 yearssince 2002Eva SchäferLars BauerThomas HornUwe Zander");
  });
  it("shows whoever may not read who is a woman or a man one column, and calls nobody silent", async () => {
    phone(false);
    const { page } = await openStaff("figures", { as: "petra" });
    expect([...page.querySelectorAll(".sp-facts dt")].map(textOf)).toEqual(["Together"]);
    expect(textOf(page.querySelector(".sp-facts dd"))).toBe(number(page));
    expect(["have not answered", "shows the office alone", "Women"].map((words) => textOf(page).includes(words))).toEqual([false, true, false]);
  });
  it("copies the table of one department, a cell for each figure", async () => {
    phone(false);
    let copied = "";
    vi.stubGlobal("navigator", Object.create(navigator, { clipboard: { value: { writeText: (x: string) => { copied = x; return Promise.resolve(); } } } }) as Navigator);
    const { page } = await openStaff("figures", { as: "lena" });
    await press(control(page, "Swimming"));
    expect([textOf(page.querySelector(".shirt .nm")), number(page)]).toEqual(["Swimming", "52"]);
    await act(async () => control(page, /Copy the table/).click());
    const lines = copied.split("\n").map((l) => l.split("\t"));
    expect(lines[0]).toEqual(["Born", "Women", "Men", "Div.", "No ans.", "All"]);
    expect([lines.at(-1)![0], lines.at(-1)![5], new Set(lines.map((l) => l.length)).size]).toEqual(["Together", "52", 1]);
  });
});
