/** Helping hours as tables of cases: what a shift is worth, which season it is for, and what is still open for whom. */
import { describe, expect, it } from "vitest";

import type { FeeInput, FeeRule } from "../fees/index.ts";
import { hoursOfShift, inHours, minutesOf, outOfDate, owing, seasonOf, twice, type HoursRow, type Shift } from "./index.ts";

const rule = (more: Partial<FeeRule> = {}): FeeRule => ({ id: "h", code: "hours", name: "Hours", for: "hours", every: "year", amount: 10_00, minutesOwed: 600, partYear: "months", from: "2020-01-01", bands: [{ ageTo: 15, amount: 0 }], ...more });
type Input = Parameters<typeof owing>[0];
/** Ada, born in 1990, a member since 2020, unless the case says otherwise. */
const club = (more: Partial<Input> = {}, joined: Partial<FeeInput["members"][number]> = {}, born = "1990-05-05"): Input => ({
  club: { yearStartsMonth: 1 }, sheet: [rule()], kinds: [{ id: "full", pays: true }, { id: "free", pays: false }], people: [{ id: "p", bornOn: born }],
  members: [{ id: "m", personId: "p", kindId: "full", joinedOn: "2020-01-01", ...joined }], ...more,
});
const did = (day: string, minutes: number, more = {}) => ({ memberId: "m", day, minutes, ...more });
const of = (input: Input, season = "2027") => { const o = owing(input, season).get("m"); return o === undefined ? null : [o.owed, o.done, o.open]; };

describe("what is still open", () => {
  it.each<[string, Input, string, number[] | null]>([
    ["nothing done", club(), "2027", [600, 0, 600]],
    ["some of it", club({ hours: [did("2027-04-24", 240), did("2027-06-01", 90)] }), "2027", [600, 330, 270]],
    ["more than asked: nothing is left, and nothing is given back", club({ hours: [did("2027-04-24", 900)] }), "2027", [600, 900, 0]],
    // ── over the end of the year ──
    ["the last evening of the year is this year's", club({ hours: [did("2027-12-31", 120)] }), "2027", [600, 120, 480]],
    ["and never the next one's", club({ hours: [did("2027-12-31", 120)] }), "2028", [600, 0, 600]],
    ["more than asked is not carried over", club({ hours: [did("2027-04-24", 900)] }), "2028", [600, 0, 600]],
    ["a year from July: the winter belongs to it", club({ club: { yearStartsMonth: 7 }, hours: [did("2027-06-30", 60), did("2027-12-31", 120), did("2028-01-01", 60), did("2028-06-30", 60), did("2028-07-01", 60)] }), "2027", [600, 240, 360]],
    // ── joined late, leaving early ──
    ["joined in October: three months of twelve", club({}, { joinedOn: "2027-10-01" }), "2027", [150, 0, 150]],
    ["joined on the last day: the month that has begun", club({}, { joinedOn: "2027-12-31" }), "2027", [50, 0, 50]],
    ["joined after the season", club({}, { joinedOn: "2028-01-01" }), "2027", null],
    ["left in March: three months", club({}, { leavesOn: "2027-03-31" }), "2027", [150, 0, 150]],
    ["left before it", club({}, { leavesOn: "2026-12-31" }), "2027", null],
    ["joined late, in a club that asks the whole", club({ sheet: [rule({ partYear: "full" })] }, { joinedOn: "2027-10-01" }), "2027", [600, 0, 600]],
    // ── let off ──
    ["a child", club({}, {}, "2014-05-05"), "2027", null],
    ["a kind of member that pays nothing", club({}, { kindId: "free" }), "2027", null],
    ["let off by the board", club({ exceptions: [{ id: "e", memberId: "m", code: "hours", reason: "Trains three groups" }] }), "2027", null],
    ["let off everything", club({ exceptions: [{ id: "e", memberId: "m", reason: "Honorary member" }] }), "2027", null],
    ["let off for last year only", club({ exceptions: [{ id: "e", memberId: "m", code: "hours", term: "2026", reason: "By the board" }] }), "2027", [600, 0, 600]],
    ["a club that asks for no hours", club({ sheet: [] }), "2027", null],
    // ── departments ──
    ["a department's own hours count there only", club({ sheet: [rule({ departmentId: "tennis", minutesOwed: 120 })], departments: [{ memberId: "m", departmentId: "tennis", from: "2020-01-01" }], hours: [did("2027-05-01", 60, { departmentId: "tennis" }), did("2027-05-02", 60)] }), "2027", [120, 60, 60]],
  ])("%s", (_, input, season, want) => expect(of(input, season)).toEqual(want));

  it("counts an hour for one member only: a father who helped has not helped for his daughter too", () => {
    const family = club({ people: [{ id: "p", bornOn: "1985-01-01" }, { id: "q", bornOn: "2010-01-01" }], hours: [did("2027-04-24", 240)] });
    const both = owing({ ...family, members: [...family.members, { id: "girl", personId: "q", kindId: "full", joinedOn: "2020-01-01" }] }, "2027");
    expect(["m", "girl"].map((id) => [both.get(id)!.done, both.get(id)!.open])).toEqual([[240, 360], [0, 600]]);
  });
  it("counts each hour once where the club and a department both ask for some", () => {
    const sheet = [rule({ id: "t", code: "tennis-hours", departmentId: "tennis", minutesOwed: 120 }), rule()];
    const both = owing(club({ sheet, departments: [{ memberId: "m", departmentId: "tennis", from: "2020-01-01" }], hours: [did("2027-05-01", 300, { departmentId: "tennis" })] }), "2027").get("m")!;
    expect([both.owed, both.open]).toEqual([720, 420]);
  });
});

const shift: Shift = { id: "d", title: "Grill", day: "2027-04-24", startsAt: "2027-04-24T09:00:00Z", endsAt: "2027-04-24T13:00:00Z", departmentId: "swim" };
const helper = (memberId: string, here = true) => ({ id: `h${memberId}`, memberId, personId: `p${memberId}`, here });
const row = (more: Partial<HoursRow>): HoursRow => ({ id: "1", memberId: "a", day: "2027-04-24", minutes: 240, state: "confirmed", dutyId: "d", ...more });
describe("a day of helpers", () => {
  it.each<[string, string | null, string | null, number | null]>([
    ["four hours", "2027-04-24T09:00:00Z", "2027-04-24T13:00:00Z", 240], ["over midnight", "2027-04-24T20:00:00Z", "2027-04-25T01:30:00Z", 330], ["no end", "2027-04-24T09:00:00Z", null, null], ["the wrong way round", "2027-04-24T13:00:00Z", "2027-04-24T09:00:00Z", null],
  ])("%s", (_, startsAt, endsAt, minutes) => expect(minutesOf({ startsAt, endsAt })).toBe(minutes));
  it("gives the hours to whoever was here, each once, however often it is pressed", () => {
    const helpers = [helper("a"), helper("b", false), helper("c"), helper("c")];
    const first = hoursOfShift(shift, helpers, [], 1);
    expect(first.map((h) => [h.memberId, h.minutes, h.season, h.what])).toEqual([["a", 240, "2027", "Grill"], ["c", 240, "2027", "Grill"]]);
    // The line broke after the first of them.
    expect(hoursOfShift(shift, helpers, [row({})], 1).map((h) => h.memberId)).toEqual(["c"]);
    expect(hoursOfShift(shift, helpers, [row({}), row({ id: "2", memberId: "c" })], 1)).toEqual([]);
  });
  it("knows the season of a club whose year starts in July", () => expect([seasonOf("2027-06-30", 7), seasonOf("2027-07-01", 7), seasonOf("2027-12-31", 1)]).toEqual(["2026", "2027", "2027"]));
  it("sees what was put down twice: by the club and by the member", () => {
    const note = row({ id: "9", state: "noted", dutyId: null });
    expect(twice(note, [note, row({}), row({ id: "2", day: "2027-04-25" }), row({ id: "3", memberId: "b" }), row({ id: "4", state: "refused" })]).map((h) => h.id)).toEqual(["1"]);
  });
  it("writes only the pages that say something else", () => {
    const owes = new Map([["a", { memberId: "a", owed: 600, done: 0, open: 600 }], ["b", { memberId: "b", owed: 600, done: 600, open: 0 }], ["c", { memberId: "c", owed: 600, done: 0, open: 600 }]]);
    expect([...outOfDate(owes, [{ id: "a", open: null }, { id: "b", open: 0 }, { id: "c", open: 60 }, { id: "freed", open: 600 }, { id: "child", open: null }])]).toEqual([[600, ["a", "c"]], [null, ["freed"]]]);
  });
  it("says hours as people do", () => expect([90, 600, 50].map(inHours)).toEqual([1.5, 10, 0.83]));
});
