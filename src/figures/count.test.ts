/** The figures as tables of cases: who counts on a day, where, and in which column. */
import { describe, expect, it } from "vitest";

import { bandsOf, figuresOn, honoursIn, membersOn, tableFile, tableText, underAge, type FigureInput, type FigureMember, type FigurePerson } from "./index.ts";

const KINDS = [{ id: "full", counts: true }, { id: "supporter", counts: false }];
const member = (id: string, more: Partial<FigureMember> = {}): FigureMember => ({ id, personId: id, kindId: "full", state: "active", joinedOn: "2020-01-01", ...more });
const person = (id: string, more: Partial<FigurePerson> = {}): FigurePerson => ({ id, name: id, bornOn: "2000-05-05", gender: "female", ...more });
const club = (members: FigureMember[], more: Partial<FigureInput> = {}): FigureInput => ({ people: [...new Set(members.map((m) => m.personId))].map((id) => person(id)), members, kinds: KINDS, places: [], ...more });

describe("whoever belongs to the club on the day", () => {
  it.each<[string, Partial<FigureMember>, string, number]>([
    ["is a member", {}, "2027-01-01", 1],
    ["joins on that very day", { joinedOn: "2027-01-01" }, "2027-01-01", 1],
    ["joins the day after", { joinedOn: "2027-01-02" }, "2027-01-01", 0],
    ["has the last day the evening before", { state: "left", leavesOn: "2026-12-31" }, "2027-01-01", 0],
    ["has the last day on it", { state: "leaving", leavesOn: "2027-01-01" }, "2027-01-01", 1],
    ["has given notice for later", { state: "leaving", leavesOn: "2027-12-31" }, "2027-01-01", 1],
    ["has left since", { state: "left", leavesOn: "2027-02-28" }, "2027-01-01", 1],
    ["was struck off since", { state: "struck", leavesOn: "2027-03-15" }, "2027-01-01", 1],
    ["was struck off before", { state: "struck", leavesOn: "2026-11-15" }, "2027-01-01", 0],
    ["died since", { state: "died", leavesOn: "2027-01-20" }, "2027-01-01", 1],
    ["is a supporter, whom the club does not report", { kindId: "supporter" }, "2027-01-01", 0],
    ["is asked about for a day years ago", { state: "left", leavesOn: "2024-12-31" }, "2024-12-31", 1],
  ])("%s", (_, more, day, all) => expect(figuresOn(club([member("a", more)]), day).total.all).toBe(all));

  it("says who has gone without a last day instead of guessing", () => {
    const { total, noLastDay } = figuresOn(club([member("a", { state: "died" }), member("b")]), "2027-01-01");
    expect([total.all, noLastDay]).toEqual([1, ["a"]]);
  });
  it("counts whoever left and came back once, and in the gap not at all", () => {
    const twice = club([member("m1", { personId: "a", state: "left", leavesOn: "2025-12-31" }), member("m2", { personId: "a", joinedOn: "2026-07-01" }), member("m3", { personId: "a", kindId: "supporter" })]);
    expect(["2025-12-31", "2026-03-01", "2026-07-01"].map((day) => figuresOn(twice, day).total.all)).toEqual([1, 0, 1]);
    expect(figuresOn(twice, "2027-01-01").notReported).toBe(0);
  });
});

describe("the departments", () => {
  const input = club([member("a"), member("b"), member("c", { state: "left", leavesOn: "2026-12-31" }), member("d"), member("e", { kindId: "supporter" })], {
    places: [
      { memberId: "a", departmentId: "swim", from: "2020-01-01" }, { memberId: "a", departmentId: "gym", from: "2027-01-01" },
      { memberId: "b", departmentId: "swim", from: "2020-01-01", to: "2026-12-31" }, { memberId: "b", departmentId: "gym", from: "2027-01-01" },
      { memberId: "c", departmentId: "swim" }, { memberId: "e", departmentId: "swim" },
    ],
  });
  it.each<[string, string, string | null, number]>([
    ["the whole club, somebody in two of them once and somebody in none too", "2027-01-01", null, 3],
    ["one of them", "2027-01-01", "swim", 1],
    ["the other, on the day of the change", "2027-01-01", "gym", 2],
    ["the first, the day before the change", "2026-12-31", "swim", 3],
    ["the other, the day before", "2026-12-31", "gym", 0],
  ])("%s", (_, day, department, all) => expect(figuresOn(input, day, department).total.all).toBe(all));
  it("names whom the club does not report", () => expect([figuresOn(input, "2027-01-01").notReported, figuresOn(input, "2027-01-01", "swim").notReported]).toEqual([1, 1]));
});

describe("year of birth and gender", () => {
  const asked: Partial<FigurePerson>[] = [
    { bornOn: "2017-03-12", gender: "female" }, { bornOn: "2017-12-31", gender: "male" }, { bornOn: "2017-01-01", gender: null }, { bornOn: "2013-02-02", gender: "diverse" }, { bornOn: "1961-02-02", gender: "no_answer" },
    { bornOn: null, birthYear: 1961, gender: "male" }, { bornOn: null, birthYear: null, gender: "female" }, { bornOn: "1990-01-01", gender: "something new" },
  ];
  const input = club(asked.map((_, i) => member(`p${String(i)}`)), { people: asked.map((p, i) => person(`p${String(i)}`, p)) });
  const f = figuresOn(input, "2027-01-01");
  it("gives each year its line, the youngest first, and nobody's year at the end", () =>
    expect(f.years.map(({ born, counts: c }) => [born, c.female, c.male, c.diverse, c.no_answer, c.all])).toEqual([[2017, 1, 1, 0, 1, 3], [2013, 0, 0, 1, 0, 1], [1990, 0, 0, 0, 1, 1], [1961, 0, 1, 0, 1, 2], [null, 1, 0, 0, 0, 1]]));
  it("puts whoever was not asked and whoever does not say in one column, and never guesses", () => expect(f.total).toEqual({ female: 2, male: 2, diverse: 1, no_answer: 3, all: 8 }));
  it("adds up, down and across", () => {
    for (const k of ["female", "male", "diverse", "no_answer", "all"] as const) expect(f.years.reduce((n, y) => n + y.counts[k], 0)).toBe(f.total[k]);
    for (const { counts: c } of f.years) expect(c.female + c.male + c.diverse + c.no_answer).toBe(c.all);
  });
  it("sorts the ages by the year, as associations do", () => expect(bandsOf(f).map((b) => [b.from, b.to, b.counts.all])).toEqual([[0, 6, 0], [7, 14, 4], [15, 18, 0], [19, 26, 0], [27, 40, 1], [41, 60, 0], [61, null, 2]]));
  it.each<[string, Partial<FigurePerson>, number]>([["turns 18 the day after", { bornOn: "2009-01-02" }, 1], ["turns 18 on it", { bornOn: "2009-01-01" }, 0], ["has only a year", { bornOn: null, birthYear: 2009 }, 0], ["is known by nothing", { bornOn: null }, 0]])(
    "under 18: %s", (_, p, n) => expect(underAge(membersOn(club([member("a")], { people: [person("a", p)] }), "2027-01-01").people, "2027-01-01")).toBe(n));
});

it("counts two thousand people without a pause", () => {
  const many = Array.from({ length: 2_000 }, (_, i) => member(String(i)));
  const input = club(many, { people: many.map((m, i) => person(m.id, { bornOn: `${String(1930 + (i % 92))}-06-01` })), places: many.map((m, i) => ({ memberId: m.id, departmentId: String(i % 7) })) });
  const before = performance.now();
  expect([figuresOn(input, "2027-01-01").total.all, figuresOn(input, "2027-01-01", "3").years.length]).toEqual([2_000, 92]);
  expect(performance.now() - before).toBeLessThan(500);
});

describe("long with us", () => {
  it.each<[string, Partial<FigureMember>, string, number[]]>([
    ["25 years this year, whatever the day", { joinedOn: "2002-11-30" }, "2027-01-11", [25]],
    ["leaves before the day comes", { joinedOn: "2002-11-30", state: "leaving", leavesOn: "2027-06-30" }, "2027-01-11", [25]],
    ["has left", { joinedOn: "2002-11-30", state: "left", leavesOn: "2026-12-31" }, "2027-01-11", []],
    ["24 years", { joinedOn: "2003-01-01" }, "2027-01-11", []],
    ["50 years", { joinedOn: "1977-04-01" }, "2027-01-11", [50]],
  ])("%s", (_, more, day, years) => expect(honoursIn(club([member("a", more)]), 2027, day).map((h) => h.years)).toEqual(years));
  it("names the longest first, by the day they joined", () => {
    const input = club([member("late", { joinedOn: "2002-09-01" }), member("early", { joinedOn: "2002-02-01" }), member("old", { joinedOn: "1977-02-01" })]);
    expect(honoursIn(input, 2027, "2027-01-01").map((h) => [h.years, h.since, h.people.map((p) => p.name)])).toEqual([[50, 1977, ["old"]], [25, 2002, ["early", "late"]]]);
  });
});

describe("the table to hand on", () => {
  it("has a cell for each figure when it is pasted", () => expect(tableText([["Born", "All"], [2017, 3], ["Not\tknown", 1]])).toBe("Born\tAll\n2017\t3\nNot known\t1"));
  it("opens in a spreadsheet, and holds no formula", () => expect(tableFile([["Name", 'The "A" team; 1'], ["=1+1", -2]])).toBe('\uFEFFName;"The ""A"" team; 1"\r\n\'=1+1;-2\r\n'));
});
