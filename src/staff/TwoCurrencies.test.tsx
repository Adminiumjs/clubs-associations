// @vitest-environment happy-dom
/** Two currencies: who is asked, who is only told, and that one answer is written in both places. */
import { afterEach, describe, expect, it } from "vitest";

import type { World } from "../data/world.ts";
import { clean, control, openStaff, press, textOf } from "../testing/render.tsx";
import { saveClub } from "./ports/office.ts";
import { staff } from "./state.ts";

afterEach(clean);
const settings = (world: World) => world.rows.get("settings")![0]!;
const port = () => staff.get().port!;
const buttons = (page: Element) => [...page.querySelectorAll("button")].map((b) => textOf(b)).filter((name) => name.includes("("));

describe("two currencies", () => {
  it("say nothing while there is one", async () => {
    expect(textOf((await openStaff("today")).page)).not.toContain("Two currencies");
  });
  it("ask the board, who can take the one the fees are shown in", async () => {
    const { page, world } = await openStaff("today", { currency: "GBP" });
    expect(textOf(page)).toContain("Your fees are shown in British Pound (GBP), but online payments would ask for Euro (EUR).");
    // The other one is Adminium's own to change, and this board does not look after it.
    expect([buttons(page), textOf(page).includes("has to set it there")]).toEqual([["British Pound (GBP)"], true]);
    await press(control(page, "British Pound (GBP)"));
    expect([settings(world)["currency"], port().currency()]).toEqual(["GBP", "GBP"]);
    expect(textOf(page)).not.toContain("Two currencies");
  });
  it("become the other one in both places, for whoever looks after Adminium", async () => {
    const { page, world } = await openStaff("today", { admin: true, currency: "GBP" });
    await press(control(page, "Euro (EUR)"));
    expect([settings(world)["currency"], port().currency()]).toEqual(["EUR", "EUR"]);
  });
  it("tell the treasurer why nobody can pay, with nothing to press", async () => {
    const { page } = await openStaff("today", { as: "murat", currency: "GBP" });
    expect(textOf(page)).toContain("The board can choose the right one here.");
    expect(buttons(page)).toEqual([]);
  });
  it("are read as Adminium reads them, and what is no currency can only be replaced", async () => {
    const typed = (code: string) => ({ admin: true, currency: "GBP", prepare: (world: World) => { settings(world)["currency"] = code; } });
    expect(textOf((await openStaff("today", typed(" gbp "))).page)).not.toContain("Two currencies");
    for (const code of ["£", "GB", "EURO"]) {
      const { page, world } = await openStaff("today", typed(code));
      expect(textOf(page)).toContain(`but online payments would ask for ${code}.`);
      expect(buttons(page)).toEqual(["British Pound (GBP)"]);
      await press(control(page, "British Pound (GBP)"));
      expect(settings(world)["currency"]).toBe("GBP");
    }
  });
  it("never begin: the club's first row takes Adminium's own", async () => {
    const { world } = await openStaff("today", { currency: "GBP" });
    world.rows.get("settings")!.length = 0;
    await saveClub(port(), { club_name: "Quay Rowing Club" });
    expect(settings(world)["currency"]).toBe("GBP");
  });
});
