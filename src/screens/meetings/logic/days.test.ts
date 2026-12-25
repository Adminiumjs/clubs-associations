import { describe, expect, it } from "vitest";

import { arrival, callRules, isHoliday, isPostDay, lastCall, lastForMotions, nextDay, type CallRules } from "./days.ts";

const RULES: CallRules = { days: 14, clear: false, arrives: false, postDays: 3, motionDays: null, country: "DE", holidays: [] };
const both = { mail: true, post: true };
const mails = { mail: true, post: false };

describe("the last day for calling a meeting", () => {
  // Easter 2027 is 28 March. 19 March 2027 is a Friday.
  const CASES: [what: string, meeting: string, rules: Partial<CallRules>, mail: string, post: string][] = [
    ["fourteen days back, sent", "2027-03-19", {}, "2027-03-05", "2027-03-05"],
    ["neither day counts", "2027-03-19", { clear: true }, "2027-03-04", "2027-03-04"],
    ["a letter has to be there", "2027-03-19", { arrives: true }, "2027-03-05", "2027-03-02"],
    ["both at once, the careful way", "2027-03-19", { arrives: true, clear: true }, "2027-03-04", "2027-03-01"],
    ["a mail may go on a Sunday, a letter not", "2027-03-21", {}, "2027-03-07", "2027-03-06"],
    ["post is not delivered on Sundays", "2027-03-22", { arrives: true }, "2027-03-08", "2027-03-04"],
    ["Good Friday and Easter Monday lie between", "2027-04-14", { arrives: true }, "2027-03-31", "2027-03-25"],
    ["the last day is Good Friday: a mail that day, a letter the day before", "2027-04-09", {}, "2027-03-26", "2027-03-25"],
    ["Christmas", "2027-01-11", { arrives: true }, "2026-12-28", "2026-12-22"],
    ["over the turn of the year", "2027-01-15", {}, "2027-01-01", "2026-12-31"],
    ["the clocks change in between, a day stays a day", "2027-04-02", {}, "2027-03-19", "2027-03-19"],
    ["into a February with 29 days", "2028-03-14", {}, "2028-02-29", "2028-02-29"],
    ["four weeks", "2027-03-19", { days: 28 }, "2027-02-19", "2027-02-19"],
    ["no days at all", "2027-03-19", { days: 0 }, "2027-03-19", "2027-03-19"],
    ["no days, but both do not count", "2027-03-19", { days: 0, clear: true }, "2027-03-18", "2027-03-18"],
    ["a holiday of the club's own state", "2027-03-19", { holidays: [{ from: "2027-03-05", to: "2027-03-05" }] }, "2027-03-05", "2027-03-04"],
    ["another country keeps its own holidays", "2027-04-09", { country: "AT" }, "2027-03-26", "2027-03-26"],
    ["a letter that needs one day", "2027-03-19", { arrives: true, postDays: 1 }, "2027-03-05", "2027-03-04"],
  ];
  it.each(CASES)("%s (%s)", (_, meeting, rules, mail, post) => {
    const all = { ...RULES, ...rules };
    expect(lastCall(meeting, all, both)).toEqual({ mail, post, last: post < mail ? post : mail });
    expect(lastCall(meeting, all, mails)).toEqual({ mail, post: null, last: mail });
    expect(lastCall(meeting, all, { mail: false, post: true })).toEqual({ mail: null, post, last: post });
  });
  it("never lets a letter arrive after the last day, on any day of three years", () => {
    const rules = { ...RULES, arrives: true, clear: true };
    for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2029, 0, 1); at += 86_400_000) {
      const meeting = new Date(at).toISOString().slice(0, 10);
      const { mail, post } = lastCall(meeting, rules, both);
      expect(arrival(post!, rules) <= mail!, meeting).toBe(true);
      expect(isPostDay(post!, rules), meeting).toBe(true);
      expect(Date.parse(meeting) - Date.parse(mail!), meeting).toBe(15 * 86_400_000);
    }
  });
});

describe("motions", () => {
  it.each([[null, false, null], [7, false, "2027-03-12"], [7, true, "2027-03-11"], [0, false, "2027-03-19"]] as const)("%s days, whole: %s", (motionDays, clear, last) => {
    expect(lastForMotions("2027-03-19", { ...RULES, motionDays, clear })).toBe(last);
  });
});

describe("another day for a meeting that is called too late", () => {
  it.each([
    ["the same weekday, and Good Friday is none", "2027-03-19", "2027-03-06", {}, "2027-04-02"],
    ["a week is enough", "2027-03-22", "2027-03-09", {}, "2027-03-29", { holidays: [], country: "AT" }],
    ["Easter Monday is no day for it", "2027-03-22", "2027-03-09", {}, "2027-04-05"],
    ["a long way past", "2027-03-19", "2027-05-01", {}, "2027-05-21"],
  ] as [string, string, string, Partial<CallRules>, string, Partial<CallRules>?][])("%s", (_, meeting, today, rules, next, more) => {
    const all = { ...RULES, ...rules, ...more };
    expect(nextDay(meeting, today, all, mails)).toBe(next);
    expect(lastCall(next, all, mails).last >= today).toBe(true);
  });
});

describe("what the club has said", () => {
  it("counts the careful way until the club says otherwise", () => {
    expect(callRules({ invite_days: 21 })).toMatchObject({ days: 21, clear: true, arrives: true, postDays: 3, motionDays: null });
    expect(callRules({ invite_days: 14, invite_whole_days: 0, invite_counts: "sent", post_days: 2, motion_days: 7, country: "AT" })).toMatchObject({ clear: false, arrives: false, postDays: 2, motionDays: 7, country: "AT" });
  });
  it("takes a single closed day for a holiday, and a hall shut for weeks not", () => {
    const rules = callRules({}, [{ from_on: "2027-11-01", to_on: "2027-11-01", active: true }, { from_on: "2027-07-01", to_on: "2027-08-10", active: true }, { from_on: "2027-06-17", to_on: null, active: false }]);
    expect(["2027-11-01", "2027-07-05", "2027-06-17", "2027-05-06", "2027-05-17"].map((d) => isHoliday(d, rules))).toEqual([true, false, false, true, true]);
  });
});
