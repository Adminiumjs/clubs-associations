import { describe, expect, it } from "vitest";

import { checkSheet, workOut, type FeeResult, type FeeRule } from "./index.ts";
import { clubOf, rule, run, type Home } from "./testing/build.ts";

/*
 * Five fee sheets, each built the way a German club of its kind builds one. Clubs, people and figures are invented.
 */

const totals = (result: FeeResult): Record<string, number> => Object.fromEntries(result.bills.map((bill) => [bill.payerId, bill.total]));
const clean = (sheet: readonly FeeRule[]): void => expect(checkSheet(sheet)).toEqual([]);

describe("Lifeguards of Erlensee: two family prices by the number of heads", () => {
  // Children 38, grown-ups 50 a year. Family 1 (two and one, or one and two) 78, family 2 (more children) 105.
  // Joining 12 each. Who joins after 30 June pays half.
  const half = { partYear: "half_after_half" } as const;
  const sheet = [
    rule("base", 50_00, { ...half, bands: [{ ageTo: 17, amount: 38_00 }] }),
    rule("honorary", 0, { kindId: "supporter", replaces: "base" }),
    rule("family", 0, { ...half, for: "household", replaces: "base", bands: [
      { adultsFrom: 2, adultsTo: 2, childrenFrom: 1, childrenTo: 1, amount: 78_00 },
      { adultsFrom: 1, adultsTo: 1, childrenFrom: 2, childrenTo: 2, amount: 78_00 },
      { adultsFrom: 2, adultsTo: 2, childrenFrom: 2, amount: 105_00 },
      { adultsFrom: 1, adultsTo: 1, childrenFrom: 3, amount: 105_00 },
    ] }),
    rule("join", 12_00, { for: "joining", every: "once" }),
  ];
  const adult = (id: string) => ({ id, born: "1985-03-01" });
  const child = (id: string, born = "2016-03-01") => ({ id, as: "child" as const, born });
  const price = (home: Home) => workOut({ ...clubOf(sheet, { home }), run: run("2027") }).totals.total;

  it("takes the price that fits the household", () => {
    clean(sheet);
    expect(price({ payerId: "a", people: [adult("a")] })).toBe(50_00);
    expect(price({ payerId: "a", people: [adult("a"), child("c")] })).toBe(88_00);
    expect(price({ payerId: "a", people: [adult("a"), adult("b"), child("c")] })).toBe(78_00);
    expect(price({ payerId: "a", people: [adult("a"), child("c"), child("d")] })).toBe(78_00);
    expect(price({ payerId: "a", people: [adult("a"), child("c"), child("d"), child("e")] })).toBe(105_00);
    expect(price({ payerId: "a", people: [adult("a"), adult("b"), child("c"), child("d"), child("e")] })).toBe(105_00);
  });

  it("lets a child of eighteen fall out, and the smaller family price take over", () => {
    const home = { payerId: "a", people: [adult("a"), adult("b"), child("c"), child("d", "2009-01-01")] };
    const result = workOut({ ...clubOf(sheet, { home }), run: run("2027") });
    expect(totals(result)).toEqual({ a: 78_00 + 50_00 });
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: "turned_18", memberId: "d", day: "2027-01-01" }));
    // Two children fitted no more, because only one of them is still a child.
    expect(result.households[0]!.options.map((option) => option.why ?? "taken")).toEqual(["taken", "adults", "children", "adults"]);
  });

  it("asks half of a family that comes in August, and the whole joining fee", () => {
    const late = { joined: "2027-08-10" };
    const home = { payerId: "a", people: [{ ...adult("a"), ...late }, { ...adult("b"), ...late }, { ...child("c"), ...late }] };
    expect(price(home)).toBe(39_00 + 3 * 12_00);
  });

  it("sends an honorary member no bill", () => {
    const result = workOut({ ...clubOf(sheet, { h: { people: [{ id: "h", kind: "supporter", born: "1940-01-01" }] } }), run: run("2027") });
    expect(result.bills).toEqual([]);
    expect(result.nothing.map((one) => one.payerId)).toEqual(["h"]);
  });
});

describe("Rowers of Weidenau: parts of one regular fee, proofs, hours of last year", () => {
  // The regular fee is 360 a year. Under 21: 50 %. In training, with proof: 75 %. From 70: 75 %. Supporters: 35 %.
  // Twelve hours from 15 to 69, 13.00 for each one missing, less for those who pay less.
  const sheet = [
    rule("base", 360_00, { from: "2026-01-01", partYear: "months", bands: [{ ageTo: 20, amount: 180_00 }, { withProof: "student", amount: 270_00 }, { ageFrom: 70, amount: 270_00 }] }),
    rule("supporter", 126_00, { from: "2026-01-01", kindId: "supporter", replaces: "base", partYear: "months" }),
    rule("hours", 0, { from: "2026-01-01", for: "hours", kindId: "full", minutesOwed: 720, partYear: "months", bands: [
      { ageFrom: 15, ageTo: 20, amount: 6_50 }, { ageFrom: 21, ageTo: 69, withProof: "student", amount: 9_75 }, { ageFrom: 21, ageTo: 69, amount: 13_00 }] }),
  ];
  const people = [
    { id: "ben", born: "2010-06-01", payer: "ben" }, { id: "ada", born: "2003-06-01", proofs: { student: "2027-02-03" } }, { id: "tom", born: "2003-06-01", proofs: { student: "2026-12-31" } },
    { id: "eva", born: "1957-01-01" }, { id: "kai", born: "1980-01-01" }, { id: "sue", born: "1980-01-01", kind: "supporter" },
  ];
  const base = clubOf(sheet, Object.fromEntries(people.map((one) => [one.id, { people: [one] }])));

  it("prices by age and proof on the first day of the year", () => {
    clean(sheet);
    const result = workOut({ ...base, run: run("2027") });
    expect(totals(result)).toEqual({ ben: 180_00, ada: 270_00, tom: 360_00, eva: 270_00, kai: 360_00, sue: 126_00 });
    expect(result.bills.find((bill) => bill.payerId === "ada")!.lines[0]!.why).toContainEqual(expect.objectContaining({ step: "band", proof: "student", validUntil: "2027-02-03" }));
    // The proof ran out on New Year's Eve: the treasurer sees what it would save.
    expect(result.findings).toContainEqual(expect.objectContaining({ kind: "proof_ended", memberId: "tom", day: "2026-12-31", amount: 360_00, other: 270_00 }));
  });

  it("bills the hours of last year together with the fees of this one", () => {
    const hours = [{ memberId: "ben", day: "2026-05-02", minutes: 720 }, { memberId: "kai", day: "2026-05-02", minutes: 450 }, { memberId: "kai", day: "2027-01-10", minutes: 600 }];
    const result = workOut({ ...base, hours, run: run("2027", { hours: "2026" }) });
    expect(Object.fromEntries(result.hours.map((one) => [one.memberId, [one.missing, one.amount]]))).toEqual({
      ben: [0, 0], ada: [720, 117_00], tom: [720, 117_00], eva: [720, 156_00], kai: [270, 58_50],
    });
    expect(totals(result)).toMatchObject({ ben: 180_00, kai: 360_00 + 58_50, eva: 270_00 + 156_00, sue: 126_00 });
  });

  it("counts every month begun, for the fee and for the hours", () => {
    const late = clubOf(sheet, { new: { people: [{ id: "new", born: "1990-01-01", joined: "2027-08-31" }] } });
    const result = workOut({ ...late, run: run("2027", { hours: "2027" }) });
    expect(result.bills[0]!.lines.map((line) => line.amount)).toEqual([150_00, 65_00]); // 5 of 12 months; 5 of 12 hours
  });

  it("takes the board's ten per cent for a family as a price by hand", () => {
    const exceptions = [{ id: "e1", memberId: "kai", code: "base", term: "2027", amount: 324_00, reason: "Family, 10 % off" }];
    const line = workOut({ ...base, exceptions, run: run("2027") }).bills.find((bill) => bill.payerId === "kai")!.lines[0]!;
    expect(line.amount).toBe(324_00);
    expect(line.why.at(-1)).toEqual({ step: "by_hand", exceptionId: "e1", reason: "Family, 10 % off", instead: 360_00, amount: 324_00 });
  });
});

describe("Sports club Birkenhain: half-yearly, monthly and yearly fees side by side", () => {
  // Club: 118 grown-ups, 70 children a year, paid in halves; three family prices. Water fitness 13.79 a month.
  // Tennis by the year with prices of its own for couples and families, half from 1 July, two hours of work.
  const student = { withProof: "student" as const, ageTo: 27 };
  const halves = { every: "half", partYear: "months" } as const;
  const tennis = { departmentId: "tennis", partYear: "half_after_half" } as const;
  const sheet = [
    rule("base", 59_00, { ...halves, bands: [{ ageTo: 17, amount: 35_00 }, { ageFrom: 18, ...student, amount: 35_00 }] }),
    rule("passive", 12_00, { ...halves, kindId: "supporter", replaces: "base" }),
    rule("family", 0, { ...halves, for: "household", replaces: "base", bands: [
      { adultsFrom: 2, childrenFrom: 1, childrenTo: 1, ...student, amount: 124_00 },
      { adultsFrom: 2, childrenFrom: 2, ...student, amount: 134_00 },
      { adultsFrom: 1, adultsTo: 1, childrenFrom: 2, ...student, amount: 104_00 },
    ] }),
    rule("water", 13_79, { for: "department", departmentId: "water", every: "month" }),
    rule("tennis", 145_00, { ...tennis, for: "department", bands: [{ ageTo: 6, amount: 0 }, { ageFrom: 7, ageTo: 18, amount: 58_00 }, { ageFrom: 19, ...student, amount: 58_00 }] }),
    rule("tennis-home", 0, { for: "household", replaces: "tennis", partYear: "half_after_half", bands: [
      { adultsFrom: 2, adultsTo: 2, childrenTo: 0, amount: 240_00 },
      { adultsFrom: 1, adultsTo: 1, childrenFrom: 1, ageTo: 18, amount: 195_00 },
      { adultsFrom: 2, childrenFrom: 1, ageTo: 18, amount: 290_00 },
    ] }),
    rule("tennis-work", 0, { for: "hours", departmentId: "tennis", minutesOwed: 120, ageOn: "year", bands: [
      { ageFrom: 14, ageTo: 18, amount: 9_00 }, { ageFrom: 19, ...student, amount: 9_00 }, { ageFrom: 19, ageTo: 75, amount: 18_00 }] }),
  ];
  const a = { id: "a", born: "1980-01-01" };
  const b = { id: "b", born: "1981-01-01" };
  const son = { id: "son", as: "child" as const, born: "2005-05-01", proofs: { student: "2027-09-30" } };
  const girl = { id: "girl", as: "child" as const, born: "2013-11-01" };

  it("counts a student at home as a child while the proof holds", () => {
    clean(sheet);
    const input = clubOf(sheet, { home: { payerId: "a", people: [a, b, son, girl] } });
    expect(totals(workOut({ ...input, run: run("2027-H1") }))).toEqual({ a: 134_00 });
    expect(totals(workOut({ ...input, run: run("2028-H1") }))).toEqual({ a: 124_00 + 59_00 });
  });

  it("bills twelve single months of 13.79 in two halves", () => {
    const input = clubOf(sheet, { w: { people: [{ ...a, in: ["water"] }] } });
    const first = workOut({ ...input, run: run("2027-H1") }).bills[0]!;
    expect(first.lines).toHaveLength(7);
    expect(first.total).toBe(59_00 + 82_74);
    const charges = first.lines.map((line) => ({ key: line.key, amount: line.amount }));
    expect(workOut({ ...input, charges, run: run("2027") }).totals.total).toBe(59_00 + 82_74);
  });

  it("bills tennis for the year in the first half and not again in the second", () => {
    const input = clubOf(sheet, { home: { payerId: "a", people: [{ ...a, in: ["tennis"] }, { ...b, in: ["tennis"] }, { ...girl, in: ["tennis"] }] } });
    const first = workOut({ ...input, run: run("2027-H1") });
    expect(totals(first)).toEqual({ a: 124_00 + 290_00 });
    const charges = first.bills[0]!.lines.map((line) => ({ key: line.key, amount: line.amount }));
    expect(totals(workOut({ ...input, charges, run: run("2027-H2") }))).toEqual({ a: 124_00 });
  });

  it("finds the cheapest tennis price for a couple, a mother with a child, and half of it from July", () => {
    const tennisOnly = (people: Home["people"], term = "2027") => workOut({ ...clubOf(sheet, { home: { payerId: "a", people } }), run: run(term, { onlyCodes: ["tennis"] }) }).totals.total;
    expect(tennisOnly([{ ...a, in: ["tennis"] }, { ...b, in: ["tennis"] }])).toBe(240_00);
    expect(tennisOnly([{ ...a, in: ["tennis"] }, { ...girl, in: ["tennis"] }])).toBe(195_00);
    expect(tennisOnly([{ ...a, in: ["tennis"], joined: "2027-07-01" }, { ...b, in: ["tennis"], joined: "2027-07-01" }])).toBe(120_00);
    // Only who plays counts: the father is in the club, but not in this department.
    expect(tennisOnly([{ ...a, in: ["tennis"] }, b])).toBe(145_00);
  });

  it("asks work from the year somebody turns fourteen, at half the price for the young", () => {
    const input = clubOf(sheet, { home: { payerId: "a", people: [{ ...a, in: ["tennis"] }, { ...girl, in: ["tennis"] }, b] } });
    const hours = [{ memberId: "a", day: "2027-05-01", minutes: 90, departmentId: "tennis" }, { memberId: "a", day: "2027-05-02", minutes: 60 }];
    const result = workOut({ ...input, hours, run: run("2027", { fees: false, hours: "2027" }) });
    expect(result.hours.map((one) => [one.memberId, one.missing, one.amount])).toEqual([["a", 30, 9_00], ["girl", 120, 18_00]]);
  });
});

describe("Gymnasts of Falkenau: monthly prices, collected by the quarter", () => {
  // A month: 14 grown-ups, 11 for the second of a couple, 8.50 children and students with proof, 28 families. Joining: one month.
  const quarter = { every: "quarter", partYear: "months" } as const;
  const sheet = [
    rule("base", 42_00, { ...quarter, bands: [{ ageTo: 17, amount: 25_50 }, { withProof: "student", amount: 25_50 }] }),
    rule("home", 0, { ...quarter, for: "household", replaces: "base", bands: [
      { adultsFrom: 2, adultsTo: 2, childrenTo: 0, amount: 75_00 },
      { adultsFrom: 2, adultsTo: 2, childrenFrom: 1, amount: 84_00 },
    ] }),
    rule("join", 14_00, { for: "joining", every: "once", bands: [{ ageTo: 17, amount: 8_50 }] }),
  ];
  const a = { id: "a", born: "1980-01-01" };
  const b = { id: "b", born: "1981-01-01" };
  const child = { id: "c", as: "child" as const, born: "2015-01-01" };
  const quarters = ["2027-Q1", "2027-Q2", "2027-Q3", "2027-Q4"];

  it("comes to the year's price in four quarters", () => {
    clean(sheet);
    const input = clubOf(sheet, { home: { payerId: "a", people: [a, b, child] }, pair: { payerId: "x", people: [{ ...a, id: "x" }, { ...b, id: "y" }] } });
    const each = quarters.map((term) => totals(workOut({ ...input, run: run(term) })));
    expect(each).toEqual(quarters.map(() => ({ a: 84_00, x: 75_00 })));
    expect(totals(workOut({ ...input, run: run("2027") }))).toEqual({ a: 336_00, x: 300_00 });
  });

  it("leaves a mother with one child at single prices, and says that one grown-up is too few", () => {
    const result = workOut({ ...clubOf(sheet, { home: { payerId: "a", people: [a, child] } }), run: run("2027-Q1") });
    expect(totals(result)).toEqual({ a: 67_50 });
    expect(result.households[0]!.options.map((option) => option.why)).toEqual(["adults", "adults"]);
  });

  it("puts the couple's price beside a grown-up student at home", () => {
    const result = workOut({ ...clubOf(sheet, { home: { payerId: "a", people: [a, b, { id: "s", as: "child", born: "2006-01-01", proofs: { student: "2027-12-31" } }] } }), run: run("2027-Q1") });
    expect(totals(result)).toEqual({ a: 75_00 + 25_50 });
  });

  it("asks two of three months from May, and one month for joining", () => {
    const result = workOut({ ...clubOf(sheet, { n: { people: [{ ...a, joined: "2027-05-20" }] } }), run: run("2027-Q2") });
    expect(result.bills[0]!.lines.map((line) => [line.key, line.amount])).toEqual([["ma/base/2027-Q2", 28_00], ["ma/join/once", 14_00]]);
  });

  it("prices a child that turns eighteen in the middle of the year from the next quarter on", () => {
    const input = clubOf(sheet, { k: { payerId: "a", people: [{ id: "k", as: "child", born: "2009-05-20" }] } });
    expect(quarters.map((term) => workOut({ ...input, run: run(term) }).totals.total)).toEqual([25_50, 25_50, 42_00, 42_00]);
  });
});

describe("Hockey and tennis club Nordufer: a year from April, family prices in every department, a levy a head", () => {
  // By the quarter. Small family: three people. Family: from four. Children in hockey pay more than trainees.
  // Four hours of work from 14 to 65, 11.75 each, by the month for new members.
  const quarter = { every: "quarter", partYear: "months", from: "2026-04-01" } as const;
  const sheet = [
    rule("base", 108_00, { ...quarter, bands: [{ ageTo: 6, amount: 36_00 }, { ageFrom: 7, ageTo: 18, amount: 54_00 }, { ageTo: 27, withProof: "student", amount: 75_00 }] }),
    rule("friend", 75_00, { ...quarter, kindId: "supporter", replaces: "base" }),
    rule("home", 0, { ...quarter, for: "household", replaces: "base", bands: [
      { adultsFrom: 2, adultsTo: 2, childrenTo: 0, amount: 186_00 }, { peopleFrom: 3, peopleTo: 3, ageTo: 18, amount: 195_00 }, { peopleFrom: 4, ageTo: 18, amount: 240_00 }] }),
    rule("hockey", 66_00, { ...quarter, for: "department", departmentId: "hockey", bands: [{ ageTo: 18, amount: 75_00 }, { ageTo: 27, withProof: "student", amount: 63_00 }] }),
    rule("hockey-home", 0, { ...quarter, for: "household", replaces: "hockey", bands: [
      { adultsFrom: 2, adultsTo: 2, childrenTo: 0, amount: 105_00 }, { peopleFrom: 3, peopleTo: 3, ageTo: 18, amount: 126_00 }, { peopleFrom: 4, ageTo: 18, amount: 141_00 }] }),
    rule("turf", 7_20, { ...quarter, for: "department", departmentId: "hockey", position: 1 }),
    rule("work", 0, { from: "2026-04-01", for: "hours", kindId: "full", minutesOwed: 240, partYear: "months", bands: [{ ageFrom: 14, ageTo: 65, amount: 11_75 }] }),
  ];
  const hockey = { in: ["hockey"] };
  const a = { id: "a", born: "1980-01-01" };
  const b = { id: "b", born: "1981-01-01" };
  const c = { id: "c", as: "child" as const, born: "2012-01-01" };
  const d = { id: "d", as: "child" as const, born: "2022-01-01" };
  const start = { yearStartsMonth: 4 };

  it("names the quarters by the club's own year", () => {
    clean(sheet);
    const input = clubOf(sheet, { a: { people: [{ ...a, joined: "2028-02-10" }] } }, start);
    expect(workOut({ ...input, run: run("2027-Q3") }).bills).toEqual([]);
    const last = workOut({ ...input, run: run("2027-Q4", { hours: "2027" }) }); // January to March 2028
    expect(last.bills[0]!.lines.map((line) => [line.key, line.amount])).toEqual([["ma/base/2027-Q4", 72_00], ["ma/work/2027", 7_83]]); // two of three months; 40 minutes
  });

  it("holds each fee's own family price against the single ones", () => {
    const input = clubOf(sheet, { home: { payerId: "a", people: [{ ...a, ...hockey }, b, { ...c, ...hockey }, { ...d, ...hockey }] } }, start);
    const result = workOut({ ...input, run: run("2027-Q1") });
    // Club: 240 for four. Hockey: three play, 126 in place of 216. The levy is a head each.
    expect(totals(result)).toEqual({ a: 240_00 + 126_00 + 3 * 7_20 });
    expect(result.households.map((one) => [one.code, one.singles, one.pays])).toEqual([["base", 306_00, 240_00], ["hockey", 216_00, 126_00]]);
  });

  it("asks the single prices when a family is in different departments", () => {
    const input = clubOf(sheet, { home: { payerId: "a", people: [a, { ...c, ...hockey }] } }, start);
    expect(workOut({ ...input, run: run("2027-Q1") }).totals.total).toBe(108_00 + 54_00 + 75_00 + 7_20);
  });

  it("asks work of nobody who only supports the club", () => {
    const input = clubOf(sheet, { s: { people: [{ ...a, id: "s", kind: "supporter" }] }, a: { people: [a] }, d: { payerId: "a", people: [d] } }, start);
    expect(workOut({ ...input, run: run("2027", { fees: false, hours: "2027" }) }).hours.map((one) => [one.memberId, one.amount])).toEqual([["a", 47_00]]);
  });
});
