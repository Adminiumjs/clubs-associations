// @vitest-environment happy-dom
/** The pages of the book and the gifts, pressed and typed into as on a Sunday evening. */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Row } from "../../data/rows.ts";
import type { World } from "../../data/world.ts";
import { clean, control, dialog, field, has, openStaff, press, textOf as raw, type } from "../../testing/render.tsx";

vi.setConfig({ testTimeout: 120_000 });
afterEach(clean);
const textOf = (el: Element | null | undefined) => raw(el).replace(/\u2060/g, "");
/** The search waits a moment for the next letter. */
const found = () => act(async () => { await new Promise((r) => setTimeout(r, 600)); });
const main = () => document.querySelector("main")!;
const alone = (world: World): Row => world.rows.get("settings")![0]!;
const entries = (world: World) => world.rows.get("entries")!;
const yearId = (world: World, name: string) => String(world.rows.get("book_years")!.find((y) => y["name"] === name)!["id"]);

describe("to sort", () => {
  it("takes nine presses, and then offers to close January", async () => {
    const { world } = await openStaff("book", { as: "murat" });
    expect(textOf(main())).toContain("9");
    for (let i = 0; i < 9; i += 1) await press(main().querySelector<HTMLElement>(".bk-rows .go button")!);
    expect(entries(world).filter((e) => e["sorted"] === false || e["sorted"] === 0)).toEqual([]);
    expect(textOf(main())).toContain("The bank balance agrees with the list of");
    await press(control(main(), /Close January/));
    await press(control(main(), /Close January/));
    expect(world.rows.get("book_months")!.filter((m) => m["state"] === "closed" && String(m["name"]).startsWith("2027")).map((m) => [m["name"], String(m["held"])])).toEqual([["2027-01", expect.stringMatching(/€/)]]);
    expect(textOf(main())).toContain("Everything has its place.");
  });
  it("goes elsewhere where the guess is wrong", async () => {
    const { world } = await openStaff("book", { as: "murat" });
    const row = [...main().querySelectorAll(".bk-rows > li")].find((li) => textOf(li).includes("Schiedsrichter"))!;
    await press(control(row, "Something else"));
    await press(control(main(), "Associations"));
    const feds = world.rows.get("categories")!.find((c) => c["name"] === "Associations")!["id"];
    expect(entries(world).find((e) => Number(e["amount"]) === -120 && String(e["day"]).startsWith("2027"))!["category_id"]).toBe(feds);
  });
});
describe("a line by hand", () => {
  it("asks for what is missing, and warns before the box falls below zero", async () => {
    const { world } = await openStaff("book", { as: "murat", rest: "write" });
    const before = entries(world).length;
    await press(control(main(), /Write it down/));
    expect([textOf(main()).includes("Type a sum."), textOf(main()).includes("Say what it was."), textOf(main()).includes("Choose a category."), entries(world).length]).toEqual([true, true, true, before]);
    await type(field(main(), "Sum"), "285,00");
    await type(field(main(), "What for?"), "Football nets");
    await press(control(main(), "Balls, suits, instruments"));
    await press(control(main(), "Cash box"));
    await press(control(main(), /Write it down/));
    expect([textOf(main()).includes("−€70.70"), entries(world).length]).toEqual([true, before]);
    await type(field(main(), "Sum"), "85,00");
    await press(control(main(), /Write it down/));
    expect(entries(world).slice(before).map((e) => [Number(e["amount"]), e["text"]])).toEqual([[-85, "Football nets"]]);
  });
  it("counts a day once", async () => {
    const { world } = await openStaff("book", { as: "murat", rest: "count" });
    await type(field(main(), "What came into the box?"), "386,50");
    await type(field(main(), "What was it?"), "Spring party");
    await press(control(main(), "Another one"));
    await press(control(main(), "Spring party"));
    expect(textOf(main())).toContain("€600.80");
    await press(control(main(), /Write it down/));
    expect(entries(world).filter((e) => String(e["count_day"] ?? "").startsWith("2027-03-01")).map((e) => Number(e["amount"]))).toEqual([386.5]);
  });
});
describe("gifts", () => {
  it("get a receipt with the next number, and lose it with a reason", async () => {
    const { world } = await openStaff("gifts", { as: "murat" });
    await press(control(main(), "Write a receipt"));
    expect(textOf(main())).toContain("fünfzig Euro");
    await press(control(main(), /Issue it/));
    expect(textOf(main())).toContain("Z-2027-0003");
    await press(control(main(), "Withdraw it"));
    await type(field(dialog(), /Why/), "wrong address");
    await press(control(dialog(), /Withdraw/));
    expect(world.rows.get("receipts")!.at(-1)).toMatchObject({ state: "withdrawn", reason: "wrong address" });
    expect(textOf(main())).toContain("ZURÜCKGEZOGEN");
  });
  it.each([
    ["the notice is missing", { tax_notice_on: null }], ["nobody checked the wording", { receipt_wording_checked_on: null, receipt_wording_checked_by: null, receipts_ok: 0 }], ["the club is not in Germany", { country: "AT" }], ["the notice is too old", { tax_notice_on: "2021-01-01" }],
  ] as const)("get no receipt where %s", async (_, patch) => {
    const { world } = await openStaff("gifts", { as: "murat" });
    const gift = world.rows.get("donations")!.find((g) => Number(g["amount"]) === 50 && String(g["day"]).startsWith("2027") && g["state"] === "received")!;
    await clean();
    const again = await openStaff("gifts", { as: "murat", rest: `r-${String(gift["id"])}`, prepare: (w) => { Object.assign(alone(w), patch); } });
    expect([has(main(), /Issue it/), again.world.rows.get("receipts")!.length]).toEqual([false, 2]);
  });
  it("of a thing say where the value comes from, and get a letter only", async () => {
    const { world } = await openStaff("gifts", { as: "murat", rest: "new" });
    await type(field(main(), "Who gave it?"), "Schreiber");
    await found();
    await press(control(main(), /Schreiber/));
    await press(control(main(), "A thing"));
    await type(field(main(), "Value"), "120");
    await type(field(main(), "What thing?"), "Trumpet");
    await press(control(main(), /Save the gift/));
    expect([textOf(main()).includes("Without this nobody can check the value."), world.rows.get("donations")!.filter((g) => Number(g["amount"]) === 120)]).toEqual([true, []]);
    await type(field(main(), "Where does the value come from?"), "bill of the shop");
    await press(control(main(), /Save the gift/));
    const gift = world.rows.get("donations")!.find((g) => Number(g["amount"]) === 120)!;
    expect([gift["way"], entries(world).some((e) => String(e["donation_id"]) === String(gift["id"]))]).toEqual(["thing", false]);
    expect(gift["value_source"]).toBe("bill of the shop");
    await openStaff("gifts", { as: "murat", rest: `l-${String(world.rows.get("donations")![0]!["id"])}` });
    expect(has(main(), /Issue it/)).toBe(false);
  });
  it("are no fees: whoever asks gets a statement", async () => {
    await openStaff("gifts", { as: "murat", rest: "fees" });
    await type(field(main(), "Who asks?"), "Seifert");
    await found();
    await press(control(main(), /Take/));
    expect([textOf(main()).includes("Fees are not gifts."), textOf(main()).includes("€192.00"), has(main(), /Issue it/)]).toEqual([true, true, false]);
  });
});
describe("the year", () => {
  it("is shut by the board, after one more question", async () => {
    const { world } = await openStaff("year", { as: "petra", rest: "2" });
    await press(control(main(), /Close 2026/));
    expect(textOf(dialog())).toContain("€5,722.20");
    expect(world.rows.get("book_years")!.find((y) => y["name"] === "2026")!["state"]).toBe("checking");
    await press(control(dialog(), "Close 2026 for good"));
    expect(world.rows.get("book_years")!.find((y) => y["name"] === "2026")!["state"]).toBe("closed");
    expect(textOf(main())).toContain("for good, by Petra");
  });
  it("is not shut by the treasurer", async () => {
    await openStaff("year", { as: "murat", rest: "2" });
    expect(has(main(), /Close 2026/)).toBe(false);
  });
});
describe("the auditor", () => {
  it("reads the year and finds nothing to press that changes it", async () => {
    const { world } = await openStaff("audit", { as: "ruth" });
    const text = textOf(main());
    expect([text.includes("€8,626.90"), text.includes("A gift, name left out"), /Schreiber|Lang\b|Sven/.test(text), has(main(), "Correct")]).toEqual([true, true, false, false]);
    await openStaff("audit", { as: "ruth", rest: `sheet-${yearId(world, "2026")}` });
    expect(textOf(main())).toContain("€26,461.00");
  });
  it("whose time is over reads nothing", async () => {
    await openStaff("audit", { as: "ruth", now: Date.parse("2027-04-10T10:00:00Z") });
    expect(textOf(main())).not.toContain("€");
  });
});
