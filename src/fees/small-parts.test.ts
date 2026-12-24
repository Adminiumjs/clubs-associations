import { describe, expect, it } from "vitest";

import { ageOn, chargeKey, checkSheet, fromCents, nextSheet, portion, readChargeKey, share, spanOf, termAt, termsIn, termsOverlap, toCents } from "./index.ts";
import { birthday, isDay } from "./days.ts";
import { rule } from "./testing/build.ts";

describe("money", () => {
  it("reads and writes stored amounts, and refuses what is none", () => {
    expect(["120.00", "120.0000", "-3.5", "0", "14.58"].map(toCents)).toEqual([12000, 12000, -350, 0, 1458]);
    expect([12000, -350, 5, 0].map(fromCents)).toEqual(["120.00", "-3.50", "0.05", "0.00"]);
    for (const wrong of ["", "abc", "1,50", "0.005", "1e3", "NaN"]) expect(() => toCents(wrong)).toThrow(RangeError);
    expect(() => fromCents(0.5)).toThrow(RangeError);
  });

  it("rounds a portion once, half a cent up", () => {
    expect(portion(100, 1, 3)).toBe(33);
    expect(portion(101, 1, 2)).toBe(51);
    expect(portion(1000, 480, 60)).toBe(8000);
    expect(portion(999_999_999, 999_999, 1_000_000)).toBe(999_998_999);
    expect(() => portion(-1, 1, 2)).toThrow(RangeError);
  });

  it("gives the cents left over to the first who has a share", () => {
    expect(share(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(share(100, [0, 1, 1, 1])).toEqual([0, 34, 33, 33]);
    expect(share(101, [0, 0])).toEqual([51, 50]);
    expect(share(0, [])).toEqual([]);
    expect(() => share(1, [])).toThrow(RangeError);
    expect(() => share(1, [-1, 2])).toThrow(RangeError);
  });
});

describe("days and terms", () => {
  it("knows birthdays, also on 29 February", () => {
    expect(ageOn("2009-01-01", "2027-01-01")).toBe(18);
    expect(ageOn("2009-01-02", "2027-01-01")).toBe(17);
    expect([ageOn("2008-02-29", "2026-02-28"), ageOn("2008-02-29", "2026-03-01")]).toEqual([17, 18]);
    expect([birthday("2008-02-29", 18), birthday("2008-02-29", 20)]).toEqual(["2026-03-01", "2028-02-29"]);
    expect([isDay("2027-02-29"), isDay("2028-02-29"), isDay("2027-13-01")]).toEqual([false, true, false]);
  });

  it("names a club's year after the year it starts in", () => {
    expect(spanOf("2027", 7)).toEqual({ from: "2027-07-01", to: "2028-06-30" });
    expect(spanOf("2027-Q3", 7)).toEqual({ from: "2028-01-01", to: "2028-03-31" });
    expect(spanOf("2027-H2", 1)).toEqual({ from: "2027-07-01", to: "2027-12-31" });
    expect(spanOf("2028-02", 7)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(spanOf("once", 1)).toBeNull();
    for (const wrong of ["2027-H3", "2027-13", "27", "2027-Q5", ""]) expect(() => spanOf(wrong, 1)).toThrow(RangeError);
  });

  it("finds the term of every day of ten years, for every start of the year", () => {
    for (let start = 1; start <= 12; start++) {
      for (const every of ["year", "half", "quarter", "month"] as const) {
        const terms = termsIn(every, { from: "2024-01-01", to: "2033-12-31" }, start);
        expect(new Set(terms).size).toBe(terms.length);
        terms.forEach((term, at) => {
          const span = spanOf(term, start)!;
          expect([termAt(every, span.from, start), termAt(every, span.to, start)]).toEqual([term, term]);
          if (at > 0) expect(span.from > spanOf(terms[at - 1]!, start)!.to).toBe(true);
        });
      }
    }
  });

  it("sees when two terms share time", () => {
    expect(termsOverlap("2027", "2027-H2", 1)).toBe(true);
    expect(termsOverlap("2027-H1", "2027-Q3", 1)).toBe(false);
    expect(termsOverlap("2027-H1", "2027-Q3", 7)).toBe(false);
    expect(termsOverlap("2027", "2028-03", 7)).toBe(true);
    expect([termsOverlap("once", "once", 1), termsOverlap("once", "2027", 1)]).toEqual([true, false]);
  });

  it("writes and reads charge keys, and refuses what would be unclear", () => {
    expect(chargeKey("1023", "base", "2027-H1")).toBe("m1023/base/2027-H1");
    expect(readChargeKey("m1023/base/2027-H1")).toEqual({ memberId: "1023", code: "base", term: "2027-H1" });
    expect(readChargeKey("something else")).toBeNull();
    expect(() => chargeKey("1/2", "base", "2027")).toThrow(RangeError);
    expect(() => chargeKey("x".repeat(80), "base", "2027")).toThrow(RangeError);
    expect(chargeKey("0b7e4a52-7b1f-4a57-9c1e-2f5a3c1d9e11", "a-code-of-20-letters", "2027-Q1").length).toBeLessThanOrEqual(80);
  });
});

describe("the fee sheet", () => {
  const kinds = (...rules: Parameters<typeof checkSheet>[0][number][]) => checkSheet(rules).map((problem) => [problem.level, problem.kind]);

  it("names what is wrong", () => {
    expect(kinds(rule("Base", 1))).toEqual([["error", "code"]]);
    expect(kinds(rule("base", 0.5))).toEqual([["error", "amount"]]);
    expect(kinds(rule("base", 1, { to: "2026-01-01" }))).toEqual([["error", "days"]]);
    expect(kinds(rule("base", 1), rule("base", 2))).toEqual([["error", "same_code_same_day"]]);
    expect(kinds(rule("swim", 1, { for: "department" }))).toEqual([["error", "department_missing"]]);
    expect(kinds(rule("join", 1, { for: "joining" }))).toEqual([["error", "joining_not_once"]]);
    expect(kinds(rule("hours", 1, { for: "hours" }))).toEqual([["error", "minutes_missing"]]);
    expect(kinds(rule("base", 1, { bands: [{ ageFrom: 18, ageTo: 6, amount: 1 }] }))).toEqual([["error", "band_turned"]]);
    expect(kinds(rule("family", 1, { for: "household" }))).toEqual([["error", "replaces_missing"]]);
    expect(kinds(rule("family", 1, { for: "household", replaces: "base" }))).toEqual([["error", "replaces_unknown"]]);
    expect(kinds(rule("base", 1), rule("a", 1, { replaces: "base" }), rule("b", 1, { replaces: "a" }))).toEqual([["error", "replaces_chain"]]);
  });

  it("warns of a family price in another rhythm, of ages without a price, and of two kinds without a link", () => {
    expect(kinds(rule("base", 1, { every: "half" }), rule("family", 1, { for: "household", replaces: "base" }))).toEqual([["warning", "other_rhythm"]]);
    expect(checkSheet([rule("base", 0, { bands: [{ ageTo: 17, amount: 1 }, { ageFrom: 19, amount: 2 }] })])).toEqual([expect.objectContaining({ kind: "ages_missing", age: 18 })]);
    expect(kinds(rule("full", 2, { kindId: "full" }), rule("supporter", 1, { kindId: "supporter" }))).toEqual([["warning", "two_prices_for_one_kind"], ["warning", "two_prices_for_one_kind"]]);
    expect(kinds(rule("full", 2, { kindId: "full" }), rule("supporter", 1, { kindId: "supporter", replaces: "full" }))).toEqual([]);
  });

  it("copies the sheet for next year, three per cent up to full euros", () => {
    const sheet = [rule("base", 96_00, { bands: [{ ageTo: 17, amount: 48_00 }, { withProof: "student", amount: 60_00 }] }), rule("supporter", 36_00), rule("family", 180_00), rule("swim", 24_00), rule("brass", 30_00), rule("levy", 25_00, { every: "once" })];
    const next = nextSheet(sheet, "2028-01-01", "2027-12-31", { percent: 3, roundTo: 100 });
    expect(next.map((row) => [row.code, row.from, row.amount])).toEqual([["base", "2028-01-01", 99_00], ["supporter", "2028-01-01", 37_00], ["family", "2028-01-01", 185_00], ["swim", "2028-01-01", 25_00], ["brass", "2028-01-01", 31_00]]);
    expect(next[0]!.bands!.map((band) => band.amount)).toEqual([49_00, 62_00]);
    expect(nextSheet(sheet, "2028-01-01", "2027-12-31")[0]!.amount).toBe(96_00);
  });
});
