import { describe, expect, it } from "vitest";

import { inParts, joinPrice, workOut, type Exception, type FeeInput, type FeeRule } from "./index.ts";
import { rule, run } from "./testing/build.ts";
import { BILLS, HOUSEHOLDS } from "./testing/sample-club.ts";

const SHEET: FeeRule[] = [
  rule("base", 96_00, { partYear: "months", bands: [{ ageTo: 17, amount: 48_00 }, { ageFrom: 18, withProof: "student", amount: 60_00 }] }),
  rule("supporter", 36_00, { kindId: "supporter", replaces: "base", partYear: "months" }),
  rule("family", 180_00, { for: "household", replaces: "base", partYear: "months", bands: [{ adultsFrom: 1, childrenFrom: 1, amount: 180_00 }] }),
  ...([["football", 48_00], ["gym", 36_00], ["swim", 24_00], ["brass", 30_00]] as const).map(([id, amount]) => rule(id, amount, { for: "department", departmentId: id, partYear: "months" })),
  rule("join", 10_00, { for: "joining", every: "once" }),
  rule("hours", 10_00, { for: "hours", minutesOwed: 600, bands: [{ ageTo: 15, amount: 0 }] }),
];
const KINDS = [{ id: "full", pays: true }, { id: "supporter", pays: true }];

function sampleClub(): FeeInput {
  const input = {
    club: { yearStartsMonth: 1 }, sheet: SHEET, kinds: KINDS, run: run("2027"),
    people: [] as { id: string; bornOn: string }[], members: [] as FeeInput["members"][number][], departments: [] as NonNullable<FeeInput["departments"]>[number][],
    households: [] as { id: string; payerId: string }[], householdPeople: [] as NonNullable<FeeInput["householdPeople"]>[number][],
    proofs: [] as NonNullable<FeeInput["proofs"]>[number][], exceptions: [] as Exception[],
    payers: BILLS.map(([personId, , , way, mail]) => ({ personId, email: mail === 1, mandate: way === "debit" ? {} : null })),
    last: new Map(BILLS.flatMap(([payer, , last]) => (last === null ? [] : [[payer, last] as const]))),
  };
  for (const [id, payerId, , free, people, others = []] of HOUSEHOLDS) {
    input.households.push({ id, payerId });
    for (const [no, kind, born, departments] of people) {
      const memberId = String(no);
      input.people.push({ id: `p${no}`, bornOn: `${born}-07-01` });
      const other = others.find(([, numbers]) => numbers.includes(no));
      input.members.push({ id: memberId, personId: `p${no}`, kindId: kind === "supporter" ? "supporter" : "full", payerId: other?.[0] ?? null, joinedOn: "2019-05-01" });
      input.householdPeople.push({ householdId: id, personId: `p${no}`, as: kind === "child" ? "child" : "adult" });
      for (const departmentId of departments) input.departments.push({ memberId, departmentId, from: "2019-05-01" });
      if (kind === "student") input.proofs.push({ memberId, what: "student", validUntil: "2027-09-30" });
      if (free) input.exceptions.push({ id: `free-${no}`, memberId, reason: "Honorary member" });
    }
  }
  return input;
}

describe("the sample club", () => {
  const input = sampleClub();
  const result = workOut(input);

  it("reaches 150 bills and €22,788.00", () => {
    expect(input.members).toHaveLength(240);
    expect(result.problems).toEqual([]);
    expect(result.held).toEqual([]);
    // 150 households: one member is free, and one household has two payers.
    expect(result.totals).toMatchObject({ payers: 150, total: 22_788_00, debit: { payers: 132, total: 21_036_00 }, transfer: { payers: 18, total: 1_752_00 } });
  });

  it("agrees with the other program on every single bill", () => {
    expect(new Map(result.bills.map((bill) => [bill.payerId, bill.total]))).toEqual(new Map(BILLS.map(([payer, total]) => [payer, total])));
  });

  it("puts the family price on the payer's line and says why", () => {
    const bill = result.bills.find((one) => one.payerId === "p1023")!;
    expect(bill.lines.map((line) => [line.key, line.amount])).toEqual([
      ["m1023/base/2027", 180_00], ["m1024/base/2027", 0], ["m1024/football/2027", 48_00],
      ["m1025/base/2027", 0], ["m1025/gym/2027", 36_00], ["m1025/swim/2027", 24_00], ["m1026/base/2027", 0], ["m1026/football/2027", 48_00],
    ]);
    expect(bill.lines[0]!.why.at(-1)).toMatchObject({ step: "household", code: "family", price: 180_00, singles: 288_00, saved: 108_00, members: ["1023", "1024", "1025", "1026"] });
    expect(bill.lines[1]!.why.at(-1)).toEqual({ step: "with", memberId: "1023" });
  });

  it("shares the family price with the grandmother who pays for one child", () => {
    const [parent, grandmother] = ["p1166", "x-helga-lorenz"].map((payer) => result.bills.find((bill) => bill.payerId === payer)!);
    expect([parent!.total, grandmother!.total]).toEqual([183_00, 75_00]);
    expect(grandmother!.lines[0]).toMatchObject({ key: "m1168/base/2027", amount: 45_00, single: 48_00 });
    expect(grandmother!.lines[0]!.why.at(-1)).toEqual({ step: "share", of: 180_00, mine: 48_00, all: 192_00, amount: 45_00 });
  });

  it("lists what is odd: two bills far off, one member grown up, one with nothing to pay", () => {
    const of = (kind: string) => result.findings.filter((finding) => finding.kind === kind);
    expect(of("far_off_last").map((finding) => [finding.payerId, finding.other, finding.amount])).toEqual([["p1148", 180_00, 252_00], ["p1190", 48_00, 96_00]]);
    expect(of("turned_18").map((finding) => finding.memberId)).toEqual(["1190"]);
    expect(of("nothing_to_pay").map((finding) => finding.payerId)).toEqual(["p1006"]);
    expect(of("payer_no_mail")).toHaveLength(5);
    expect(of("nothing_to_compare")).toHaveLength(7);
  });

  it("bills nothing a second time", () => {
    const charges = result.bills.flatMap((bill) => bill.lines.map((line) => ({ key: line.key, amount: line.amount, runId: "first" })));
    expect(workOut({ ...input, charges }).bills).toEqual([]);
    expect(workOut({ ...input, charges }).already).toHaveLength(result.totals.lines);
  });

  it("is saved in five parts of thirty bills", () => {
    expect(inParts("run", result.bills, { bills: 30 }).map((part) => part.bills.length)).toEqual([30, 30, 30, 30, 30]);
  });

  it("prices two children who join in April, alone and with their mother", () => {
    const children = [{ as: "child", bornOn: "2016-05-14", kindId: "full", departmentIds: ["swim"] }, { as: "child", bornOn: "2019-09-02", kindId: "full", departmentIds: ["gym"] }] as const;
    expect(joinPrice(input.club, SHEET, KINDS, "2027-04-01", children)).toMatchObject({ now: 137_00, joining: 20_00, fees: 117_00, year: 156_00 });
    const mother = { as: "adult", bornOn: "1988-01-01", kindId: "full", departmentIds: [] } as const;
    expect(joinPrice(input.club, SHEET, KINDS, "2027-04-01", [mother, ...children]).now).toBe(210_00);
  });

  it("charges eight missing hours", () => {
    const hours = [{ memberId: "1024", day: "2027-02-06", minutes: 120 }];
    const season = workOut({ ...input, hours, run: run("2027", { fees: false, hours: "2027", dueOn: "2027-12-15", onlyPayers: ["p1023"] }) });
    expect(season.hours.find((one) => one.memberId === "1024")).toMatchObject({ owed: 600, done: 120, missing: 480, amount: 80_00 });
    expect(season.bills[0]!.lines.map((line) => line.key)).toEqual(["m1023/hours/2027", "m1024/hours/2027"]);
  });
});
