import { describe, expect, it } from "vitest";

import {
  addBankDays, addMonths, bankDayFrom, canComeBackUntil, daysBetween, dueAfterNotice, easter, fileDays, fileMoment, isBankDay, isDay, mandateLapsesOn,
  mandateOn, nextDue,
} from "./days.ts";

describe("bank days", () => {
  it("knows Easter", () => {
    expect([2024, 2025, 2026, 2027, 2028, 2029, 2030, 2038].map(easter)).toEqual([
      "2024-03-31", "2025-04-20", "2026-04-05", "2027-03-28", "2028-04-16", "2029-04-01", "2030-04-21", "2038-04-25",
    ]);
  });
  it("closes on the six days of the euro banks and at weekends, and not on German holidays", () => {
    for (const day of ["2027-01-01", "2027-03-26", "2027-03-29", "2028-05-01", "2028-12-25", "2028-12-26", "2027-03-06", "2027-03-07"]) expect(isBankDay(day), day).toBe(false);
    for (const day of ["2027-05-06", "2027-05-17", "2028-10-03", "2027-12-24", "2027-12-31"]) expect(isBankDay(day), day).toBe(true);
  });
  it("moves over a long weekend", () => {
    expect(bankDayFrom("2027-03-26")).toBe("2027-03-30");
    expect(addBankDays("2027-03-30", -3)).toBe("2027-03-23");
    expect(addBankDays("2027-12-24", 1)).toBe("2027-12-27");
  });
  it("refuses days that don't exist", () => {
    for (const day of ["2027-02-29", "2027-13-01", "27-01-01", "", null, 5]) expect(isDay(day)).toBe(false);
    expect(() => bankDayFrom("rubbish")).toThrow(RangeError);
  });
  it("goes by the calendar when the clocks change and at the end of a month", () => {
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2027-12-31", 13)).toBe("2029-01-31");
  });
});

describe("dates of a run", () => {
  it("gives the file its days", () => {
    expect(fileDays("2027-03-01")).toEqual({ from: "2027-02-15", lastCall: "2027-02-22", until: "2027-02-24" });
    expect(["2027-02-14", "2027-02-15", "2027-02-22", "2027-02-24", "2027-02-25"].map((day) => fileMoment("2027-03-01", day))).toEqual([
      "too-early", "open", "last-call", "last-call", "too-late",
    ]);
  });
  it("keeps the order of its dates for every bank day of ten years", () => {
    for (let day = bankDayFrom("2026-01-01"); day < "2036-01-01"; day = addBankDays(day, 1)) {
      const { from, lastCall, until } = fileDays(day);
      expect(from <= lastCall && lastCall < until && until < day && isBankDay(until), day).toBe(true);
    }
  });
  it("never lets the notice be shorter than 14 days", () => {
    expect(dueAfterNotice("2027-02-08")).toBe("2027-03-01");
    expect(dueAfterNotice("2027-02-08", 5)).toBe("2027-02-22");
    expect(nextDue("2027-02-08", "2027-02-08")).toBe("2027-02-22");
    expect(nextDue("2027-03-22", "2027-02-08")).toBe("2027-03-25");
  });
  it("ends a mandate after 36 months and says until when a debit can come back", () => {
    expect(mandateLapsesOn("2024-03-01")).toBe("2027-03-01");
    expect(mandateOn("2024-03-01", "2027-03-01")).toBe("lapsed");
    expect(mandateOn("2024-03-15", "2027-03-01")).toBe("ends-soon");
    expect(mandateOn("2026-03-15", "2027-03-01")).toBe("good");
    expect(canComeBackUntil("2027-03-01")).toEqual({ withoutReason: "2027-04-26", withoutMandate: "2028-04-01" });
  });
});
