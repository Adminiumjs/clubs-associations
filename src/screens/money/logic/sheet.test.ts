/** The fee sheet: what holds on a day, next year's copy, and a save that stopped. */
import { describe, expect, it, vi } from "vitest";

import { sampleWorld } from "../../../data/sample/index.ts";
import { draftSheet, saveSheet, sheetOf, sheetProblems } from "../../../staff/ports/money.ts";
import { losing } from "../testing/slow.ts";
import { as } from "../testing/stories.ts";
import { closeGap, codeFor, fromApril, groupOf, nextYear, pricesOf, setPriceOf, sheetOn, withId, yearsOf, type Fee } from "./sheet.ts";

// A whole club is worked out many times over: slow on a busy machine, and no fault.
vi.setConfig({ testTimeout: 120_000 });

const club = async () => {
  const murat = as(sampleWorld(), "murat");
  const sheet = await sheetOf(murat);
  return { murat, sheet, of: (code: string) => sheetOn(sheet, "2027-03-01").find((r) => r.code === code)! };
};
describe("the fee sheet", () => {
  it("has each fee once, in its place, with its steps as prices", async () => {
    const { sheet, of } = await club();
    const now = sheetOn(sheet, "2027-03-01");
    expect(new Set(now.map((r) => r.code)).size).toBe(now.length);
    expect(now.map((r) => groupOf(r)).filter((g) => g === "departments")).toHaveLength(4);
    expect(pricesOf(of("base")).map((p) => p.amount)).toEqual([96_00, 48_00, 60_00]);
    expect(pricesOf(now.find((r) => r.for === "household")!).map((p) => p.amount), "one price of a household").toEqual([180_00]);
    expect(sheetProblems(now)).toEqual([]);
  });
  it("copies it for next year and changes one price of it", async () => {
    const { sheet, murat, of } = await club();
    expect(nextYear("2027", 1)).toEqual({ term: "2028", from: "2028-01-01" });
    expect(nextYear("2026", 7)).toEqual({ term: "2027", from: "2027-07-01" });
    const draft = draftSheet(sheetOn(sheet, "2027-12-31"), "2028-01-01").map((r) => (r.code === "base" ? setPriceOf(setPriceOf(r, null, 100_00), 0, 50_00) : r)) as Fee[];
    // The answer of the third row is lost; the second press goes on and doubles nothing.
    await expect(saveSheet(losing(murat, "fee_rules", { at: 3 }), draft)).rejects.toThrow();
    await saveSheet(murat, draft);
    const after = await sheetOf(murat);
    expect(after).toHaveLength(sheet.length + draft.length);
    expect(pricesOf(sheetOn(after, "2028-02-01").find((r) => r.code === "base")!).map((p) => p.amount)).toEqual([100_00, 50_00, 60_00]);
    expect(pricesOf(sheetOn(after, "2027-06-01").find((r) => r.code === "base")!), "this year stays").toEqual(pricesOf(of("base")));
    expect(yearsOf(after, "2027-03-01", 1).map((y) => y.term)).toEqual(["2027", "2028"]);
  });
  it("closes a gap between two ages, and says what somebody pays who joins in April", async () => {
    const { of } = await club();
    const torn = { ...of("base"), amount: 0, bands: [{ ageTo: 13, amount: 40_00 }, { ageFrom: 15, amount: 48_00 }] };
    const gap = sheetProblems([torn]).find((p) => p.kind === "ages_missing");
    expect(gap).toBeDefined();
    expect(closeGap(torn, 14).bands![0]!.ageTo).toBe(14);
    expect(sheetProblems(withId([closeGap(torn, 14)])).filter((p) => p.kind === "ages_missing")).toEqual([]);
    expect(closeGap({ ...torn, bands: [torn.bands[1]!] }, 14).bands![0]!.ageFrom).toBe(14);
    expect(fromApril(of("base"), 1, [{ id: "1", pays: true }])).toEqual({ day: "2027-04-01", cents: 72_00 });
  });
  it("gives a new fee a code of its own", () => {
    expect([codeFor("Übungsleiter & Spaß", []), codeFor("Football", ["football"]), codeFor("…", [])]).toEqual(["uebungsleiter-sp", "football-2", "fee"]);
  });
});
