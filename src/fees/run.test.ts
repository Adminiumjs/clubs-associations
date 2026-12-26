import { describe, expect, it } from "vitest";

import { correction, differences, goOn, inParts, workOut, type Charge, type FeeInput, type FeeResult } from "./index.ts";
import { clubOf, rule, run, type Home } from "./testing/build.ts";

const SHEET = [
  rule("base", 96_00, { partYear: "months", bands: [{ ageTo: 17, amount: 48_00 }, { ageFrom: 18, withProof: "student", amount: 60_00 }] }),
  rule("supporter", 36_00, { kindId: "supporter", replaces: "base", partYear: "months" }),
  rule("family", 180_00, { for: "household", replaces: "base", partYear: "months" }),
  rule("swim", 24_00, { for: "department", departmentId: "swim", partYear: "months" }),
  rule("join", 10_00, { for: "joining", every: "once" }),
];
const a = { id: "a", born: "1980-01-01" };
const b = { id: "b", born: "1981-01-01" };
const c = { id: "c", as: "child" as const, born: "2015-01-01" };
const d = { id: "d", as: "child" as const, born: "2018-01-01" };
const family: Home = { payerId: "a", people: [a, b, c, d] };
const club = (homes: Record<string, Home>, more: Partial<FeeInput> = {}): FeeInput => ({ ...clubOf(SHEET, homes), run: run("2027"), ...more });
const billed = (result: FeeResult, runId = "r1"): Charge[] => result.bills.flatMap((bill) => bill.lines.map((line) => ({ key: line.key, amount: line.amount, runId, payerId: bill.payerId })));
const kindsOf = (result: FeeResult): string[] => result.findings.map((finding) => finding.kind);
const totals = (result: FeeResult) => Object.fromEntries(result.bills.map((bill) => [bill.payerId, bill.total]));

describe("the same thing twice", () => {
  const first = billed(workOut(club({ home: family })));

  it("is refused in another run, for the family and for one child of it", () => {
    expect(workOut(club({ home: family }, { charges: first })).bills).toEqual([]);
    expect(workOut(club({ home: { payerId: "b", people: [c] } }, { charges: first })).bills).toEqual([]);
  });

  it("is refused when the run asks for a half or a month of what the year has covered", () => {
    const sheet = SHEET.map((one) => (one.code === "base" || one.code === "family" ? { ...one, every: "half" as const } : one));
    const result = workOut({ ...club({ home: { payerId: "a", people: [a, c] } }), sheet, charges: first, run: run("2027-H2") });
    expect(result.bills).toEqual([]);
    expect(result.held.map((one) => [one.why, one.line.key, one.keys, one.rest])).toEqual([["part_billed", "ma/base/2027-H2", ["ma/base/2027"], 0], ["part_billed", "mc/base/2027-H2", ["mc/base/2027"], 48_00]]);
    expect(result.findings.filter((one) => one.level === "held")).toHaveLength(2);
  });

  it("bills what is left of the year after a half, once the treasurer has said so", () => {
    const input = club({ a: { people: [a] } }, { charges: [{ key: "ma/base/2027-H1", amount: 40_00 }] });
    expect(workOut(input).held).toEqual([expect.objectContaining({ why: "part_billed", rest: 56_00 })]);
    const line = workOut({ ...input, answers: { billRest: ["ma/base/2027"] } }).bills[0]!.lines[0]!;
    expect(line.amount).toBe(56_00);
    expect(line.why.at(-1)).toMatchObject({ step: "rest", full: 96_00, billed: 40_00 });
  });

  it("is seen when somebody left and came back as a new member", () => {
    const input = club({ a: { people: [a] } });
    const members = [{ id: "old", personId: "a", kindId: "full", joinedOn: "2020-01-01", leavesOn: "2027-03-31" }, { id: "new", personId: "a", kindId: "full", joinedOn: "2027-09-01" }];
    const charges = [{ key: "mold/base/2027", amount: 24_00 }, { key: "mold/join/once", amount: 10_00 }];
    const result = workOut({ ...input, members, charges });
    expect(result.held.map((one) => [one.why, one.line.key, one.rest])).toEqual([["earlier_membership", "mnew/base/2027", 32_00], ["earlier_membership", "mnew/join/once", 0]]);
    // Both in one run: the first year's fee is billed, the second waits. Joining in 2020 was before this sheet, so joining again is new.
    const both = workOut({ ...input, members });
    expect(both.bills[0]!.lines.map((line) => line.key)).toEqual(["mnew/join/once", "mold/base/2027"]);
    expect(both.held.map((one) => [one.why, one.line.key])).toEqual([["earlier_membership", "mnew/base/2027"]]);
  });

  it("is seen when a grown-up becomes a supporter in the middle of the year", () => {
    const input = club({ a: { people: [{ ...a, kind: "supporter" }] } }, { charges: [{ key: "ma/base/2027", amount: 96_00 }] });
    expect(workOut(input).bills).toEqual([]);
  });

  it("does not count the bills of the run itself, which are worked out again after a stop", () => {
    expect(workOut(club({ home: family }, { charges: first, run: run("2027", { id: "r1" }) })).totals.total).toBe(180_00);
  });

  it("can be billed again when the first bill was cancelled and its keys are free", () => {
    expect(workOut(club({ home: family }, { charges: [] })).totals.total).toBe(180_00);
  });
});

describe("a household", () => {
  it("lets a child that comes later pay only what the family price leaves over", () => {
    const before = billed(workOut(club({ home: { payerId: "a", people: [a, c] } }))); // 144
    const result = workOut(club({ home: { payerId: "a", people: [a, c, d] } }, { charges: before }));
    expect(totals(result)).toEqual({ a: 36_00 });
    expect(result.bills[0]!.lines[0]!.why.at(-1)).toMatchObject({ step: "household", price: 180_00, billed: 144_00, singles: 48_00, saved: 12_00 });
    // In a family that has paid its price already, the next child costs nothing, so there is no bill.
    const full = billed(workOut(club({ home: { payerId: "a", people: [a, b, c] } })));
    expect(workOut(club({ home: family }, { charges: full })).nothing.map((one) => one.lines.map((line) => line.key))).toEqual([["md/base/2027"]]);
  });

  it("shares a price that does not divide evenly, with the cents on the household's payer", () => {
    const sheet = [rule("base", 70_00, { bands: [{ ageTo: 17, amount: 33_33 }] }), rule("family", 100_00, { for: "household", replaces: "base" })];
    const result = workOut({ ...clubOf(sheet, { home: { payerId: "z", people: [{ ...a, payer: "z" }, { ...c, payer: "p" }, { ...d, payer: "q" }] } }), run: run("2027") });
    expect(totals(result)).toEqual({ p: 24_38, q: 24_38, z: 51_24 });
    expect(result.totals.total).toBe(100_00);
  });

  it("takes a price by hand as it is, dearer or not, with its reason", () => {
    const result = workOut(club({ home: { payerId: "a", priceCode: "family", priceReason: "The board, 3 May", people: [a, c] } }));
    expect(totals(result)).toEqual({ a: 180_00 });
    expect(result.households[0]).toMatchObject({ byHand: "The board, 3 May", singles: 144_00, pays: 180_00 });
    expect(totals(workOut(club({ home: { payerId: "a", priceCode: "family", priceReason: "x", priceUntil: "2026-12-31", people: [a, c] } })))).toEqual({ a: 144_00 });
    expect(kindsOf(workOut(club({ home: { payerId: "a", priceCode: "gone", priceReason: "x", people: [a, c] } })))).toContain("household_price_unknown");
  });

  it("keeps a dearer price by hand beside the family price, and a cheaper one never makes the family pay more", () => {
    const more = { exceptions: [{ id: "e", memberId: "b", code: "base", amount: 150_00, reason: "Wants to give more" }] };
    expect(totals(workOut(club({ home: family }, more)))).toEqual({ a: 150_00 + 180_00 });
    const less = { exceptions: [{ id: "e", memberId: "b", code: "base", amount: 50_00, reason: "Hardship" }] };
    expect(totals(workOut(club({ home: family }, less)))).toEqual({ a: 180_00 });
    const free = { exceptions: [{ id: "e", memberId: "b", reason: "Honorary" }, { id: "f", memberId: "a", reason: "Honorary" }] };
    expect(totals(workOut(club({ home: family }, free)))).toEqual({ a: 96_00 });
  });

  it("takes the price a family has agreed on by hand, and asks nobody who comes later for the difference", () => {
    const agreed = { exceptions: [{ id: "e", memberId: "a", code: "family", term: "2027", amount: 150_00, reason: "The board, 3 May" }] };
    const result = workOut(club({ home: { payerId: "a", people: [a, b, c] } }, agreed));
    expect(totals(result)).toEqual({ a: 150_00 });
    expect(result.bills[0]!.lines[0]!.why.at(-1)).toEqual({ step: "by_hand", exceptionId: "e", reason: "The board, 3 May", instead: 180_00, amount: 150_00 });
    expect(workOut(club({ home: family }, { ...agreed, charges: billed(result) })).bills).toEqual([]);
    expect(totals(workOut(club({ home: family }, { exceptions: [{ ...agreed.exceptions[0]!, amount: 200_00 }] }))), "dearer, and not on top").toEqual({ a: 200_00 });
    expect(totals(workOut(club({ home: family }, { ...agreed, run: run("2028", { dueOn: "2028-02-15" }) }))), "for that year alone").toEqual({ a: 180_00 });
  });

  it("asks the family price for the part of the year in which somebody was there", () => {
    const from = { joined: "2027-07-01" };
    expect(workOut(club({ home: { payerId: "a", people: [{ ...a, ...from }, { ...b, ...from }, { ...c, ...from }] } })).totals.total).toBe(90_00 + 30_00);
    // One of them was there all year: the family price is whole, and still cheaper than 96 + 96 + 24.
    expect(workOut(club({ home: { payerId: "a", people: [a, b, { ...c, ...from }] } })).totals.total).toBe(180_00 + 10_00);
  });

  it("works a stop out again to the same bills, whatever order the rows come in", () => {
    const input = club({ home: family, one: { people: [{ ...a, id: "x" }] } });
    const turned = Object.fromEntries(Object.entries(input).map(([name, value]) => [name, Array.isArray(value) ? [...value].reverse() : value])) as unknown as FeeInput;
    expect(workOut(turned)).toEqual(workOut(input));
  });
});

describe("who is held, and who is told", () => {
  it("holds a child without a payer", () => {
    const result = workOut(club({ c: { people: [c] } }));
    expect(result.bills).toEqual([]);
    expect(result.held.map((one) => one.why)).toEqual(["no_payer"]);
    expect(result.findings[0]).toMatchObject({ kind: "no_payer", level: "held", memberId: "c" });
  });

  it("leaves out who is put off, and bills only who is asked for", () => {
    const homes = { a: { people: [a] }, b: { people: [b] } };
    const result = workOut(club(homes, { answers: { later: ["a"] } }));
    expect([totals(result), result.held.map((one) => [one.why, one.payerId])]).toEqual([{ b: 96_00 }, [["later", "a"]]]);
    expect(totals(workOut(club(homes, { run: run("2027", { onlyPayers: ["a"] }) })))).toEqual({ a: 96_00 });
  });

  it("tells of missing birthdays, reasons and fees in exceptions", () => {
    const exceptions = [{ id: "1", memberId: "a", reason: " " }, { id: "2", memberId: "a", amount: 5_00, reason: "which fee?" }, { id: "3", memberId: "a", code: "base", amount: 5_00, reason: "x" }, { id: "4", memberId: "a", code: "base", amount: 6_00, reason: "y" }];
    const result = workOut(club({ a: { people: [{ id: "a" }] } }, { exceptions }));
    expect(kindsOf(result)).toEqual(expect.arrayContaining(["no_birth_date", "exception_without_reason", "exception_without_fee", "two_exceptions"]));
    expect(result.totals.total).toBe(5_00);
  });

  it("asks a transfer of who has no mandate on the due date", () => {
    const payers = [{ personId: "a", email: true, mandate: { lapsesOn: "2027-02-14" } }, { personId: "b", email: false, noMail: "moved away", mandate: { lapsesOn: "2027-03-12" } }];
    const result = workOut(club({ a: { people: [a] }, b: { people: [b] } }, { payers }));
    expect(result.bills.map((bill) => bill.way)).toEqual(["transfer", "debit"]);
    expect(kindsOf(result)).toEqual(["mandate_ends", "mandate_ends", "payer_unreachable"]);
  });

  it("names whoever died in the term and is billed nothing, once and only then", () => {
    const died = [{ memberId: "a", day: "2027-03-02" }, { memberId: "b", day: "2026-11-02" }, { memberId: "c", day: null }];
    const said = (more: Partial<FeeInput> = {}) => workOut(club({}, { died, ...more })).findings.filter((one) => one.kind === "died").map((one) => [one.memberId, one.level]);
    expect(said()).toEqual([["a", "note"]]);
    expect(said({ charges: [{ key: "ma/base/2027", amount: 96_00 }] })).toEqual([]);
  });
  it("bills nobody who left before the term, whose kind pays nothing, or who joins after it", () => {
    const result = workOut(club({ a: { people: [{ ...a, leaves: "2026-12-31" }] }, b: { people: [{ ...b, kind: "guest" }] }, x: { people: [{ ...b, id: "x", joined: "2028-01-01" }] } }));
    expect([result.bills, result.held, result.nothing]).toEqual([[], [], []]);
  });

  it("works nothing out from a sheet with an error", () => {
    const result = workOut({ ...club({ a: { people: [a] } }), sheet: [rule("Base", 1)] });
    expect([result.problems.length, result.bills]).toEqual([1, []]);
  });

  it("refuses figures that are none", () => {
    const homes = { a: { people: [a] } };
    expect(() => workOut(club(homes, { exceptions: [{ id: "e", memberId: "a", code: "base", amount: -1, reason: "x" }] }))).toThrow(RangeError);
    expect(() => workOut(club(homes, { charges: [{ key: "ma/base/2027", amount: 0.5 }] }))).toThrow(RangeError);
    expect(() => workOut(club(homes, { hours: [{ memberId: "a", day: "2027-01-01", minutes: Number.NaN }] }))).toThrow(RangeError);
    expect(() => workOut(club(homes, { run: run("once") }))).toThrow(RangeError);
  });

  it("takes the joining fee only from who joined since the sheet, or since a day of the club's choice", () => {
    const homes = { a: { people: [{ ...a, joined: "2027-02-01" }] }, b: { people: [b] } };
    expect(totals(workOut(club(homes)))).toEqual({ a: 88_00 + 10_00, b: 96_00 });
    expect(totals(workOut(club(homes, { club: { yearStartsMonth: 1, joiningFrom: "2027-03-01" } })))).toEqual({ a: 88_00, b: 96_00 });
  });

  it("asks a levy once of everybody who is there, and not again next year", () => {
    const sheet = [rule("base", 10_00, { from: "2026-01-01" }), rule("roof", 25_00, { every: "once", from: "2027-01-01", to: "2027-12-31" })];
    const input = { ...clubOf(sheet, { a: { people: [a] } }), run: run("2027") };
    const first = workOut(input);
    expect(first.bills[0]!.lines.map((line) => line.key)).toEqual(["ma/base/2027", "ma/roof/once"]);
    expect(workOut({ ...input, charges: billed(first), run: run("2028") }).totals.total).toBe(10_00);
  });

  it("changes to a new price in the middle of the year for the terms that begin after it", () => {
    const sheet = [rule("base", 30_00, { every: "quarter" }), rule("base", 33_00, { every: "quarter", from: "2027-07-01" })];
    expect(workOut({ ...clubOf(sheet, { a: { people: [a] } }), run: run("2027") }).bills[0]!.lines.map((line) => line.amount)).toEqual([30_00, 30_00, 33_00, 33_00]);
  });
});

describe("saving in parts", () => {
  const homes = Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`h${at}`, { people: [{ ...a, id: `p${String(at).padStart(2, "0")}`, in: ["swim"] }] }]));
  const { bills, totals: all } = workOut(club(homes));
  const wanted = { id: "r1", payersWanted: all.payers, wanted: all.total };

  it("never cuts a bill and loses none", () => {
    const parts = inParts("r1", bills, { rows: 10 });
    expect(parts.map((part) => part.rows)).toEqual([...Array.from({ length: 13 }, () => 9), 3]);
    expect(parts.flatMap((part) => part.bills)).toEqual(bills);
    expect(inParts("r1", bills, { rows: 1 })).toHaveLength(40);
    expect(inParts("r1", [])).toEqual([]);
  });

  it("goes on after a stop with what is missing, under new numbers", () => {
    const parts = inParts("r1", bills, { rows: 30 });
    const saved = parts.slice(0, 2).flatMap((part) => part.bills);
    const on = goOn(wanted, bills, saved, 2, { rows: 30 });
    expect([on.state, on.parts.map((part) => part.no)]).toEqual(["go_on", [3, 4]]);
    expect(on.saved.total + on.parts.reduce((sum, part) => sum + part.total, 0)).toBe(all.total);
    expect(goOn(wanted, bills, bills, 4).state).toBe("done");
  });

  it("starts again when a price or a member has changed since", () => {
    const dearer = workOut({ ...club(homes), sheet: SHEET.map((one) => (one.code === "swim" ? { ...one, amount: 26_00 } : one)) }).bills;
    expect(goOn(wanted, dearer, bills.slice(0, 3), 1)).toMatchObject({ state: "start_again", changed: ["p00", "p01", "p02"], parts: [] });
    expect(goOn(wanted, dearer, [], 0).state).toBe("start_again");
    expect(goOn(wanted, bills.slice(1), bills.slice(0, 1), 1)).toMatchObject({ state: "start_again", changed: ["p00"] });
  });

  it("gives another key to a part with other amounts", () => {
    const [one] = inParts("r1", bills);
    const [other] = inParts("r1", bills.map((bill) => ({ ...bill, lines: bill.lines.map((line) => ({ ...line, amount: line.amount + 1 })) })));
    expect(one!.key).not.toBe(other!.key);
    expect(inParts("r1", bills)[0]!.key).toBe(one!.key);
  });
});

describe("corrections", () => {
  const homes = { home: family, s: { people: [{ ...a, id: "s", in: ["swim"] }] } };
  const charges = billed(workOut(club(homes)));

  it("finds nothing when nothing has changed", () => {
    expect(differences(club(homes, { charges }))).toEqual([]);
  });

  it("says what goes back when somebody leaves at the end of June", () => {
    const after = club({ home: family, s: { people: [{ ...a, id: "s", in: ["swim"], leaves: "2027-06-30" }] } }, { charges });
    expect(differences(after).map((one) => [one.key, one.was, one.should, one.amount])).toEqual([["ms/base/2027", 96_00, 48_00, -48_00], ["ms/swim/2027", 24_00, 12_00, -12_00]]);
  });

  it("looks at a family as one: a child less changes nothing while the family price stays the cheapest", () => {
    const smaller = club({ home: { payerId: "a", people: [a, b, c, { ...d, leaves: "2027-01-31" }] } }, { charges });
    expect(differences(smaller)).toEqual([]);
    const two = club({ home: { payerId: "a", people: [a, { ...b, leaves: "2026-12-31" }, c, { ...d, leaves: "2026-12-31" }] } }, { charges });
    expect(differences(two).map((one) => [one.payerId, one.amount])).toEqual([["a", 144_00 - 180_00]]);
  });

  it("leaves a bill alone while somebody of the household still waits for the next run", () => {
    const before = billed(workOut(club({ home: { payerId: "a", people: [a, c] } })));
    expect(differences(club({ home: { payerId: "a", people: [a, c, d] } }, { charges: before }))).toEqual([]);
    // An honorary father pays for himself, that is nothing, and still makes it a couple with a child.
    const sheet = SHEET.map((one) => (one.code === "family" ? { ...one, bands: [{ adultsFrom: 2, childrenFrom: 1, amount: 100_00 }] } : one));
    const home = { ...club({ home: { payerId: "a", people: [a, { ...b, payer: "b" }, c] } }, { exceptions: [{ id: "e", memberId: "b", reason: "Honorary" }] }), sheet };
    const first = workOut(home);
    expect([totals(first), first.nothing.map((one) => one.payerId)]).toEqual([{ a: 100_00 }, ["b"]]);
    expect(differences({ ...home, charges: billed(first) })).toEqual([]);
  });

  it("counts earlier corrections, and does not propose the same twice", () => {
    const left = club({ s: { people: [{ ...a, id: "s", in: ["swim"], leaves: "2027-06-30" }] } });
    const done = charges.map((charge) => (charge.key === "ms/base/2027" ? { ...charge, corrected: -48_00 } : charge));
    expect(differences({ ...left, charges: done }).map((one) => one.key)).toEqual(["ms/swim/2027"]);
  });

  it("takes a proof that came late", () => {
    const young = { s: { people: [{ id: "s", born: "2004-01-01" }] } };
    const before = billed(workOut(club(young)));
    const proved = club({ s: { people: [{ id: "s", born: "2004-01-01", proofs: { student: "2027-09-30" } }] } }, { charges: before });
    expect(differences(proved)).toEqual([expect.objectContaining({ amount: -36_00, why: expect.arrayContaining([expect.objectContaining({ step: "band", proof: "student" })]) })]);
  });

  it("does not compare a term of another rhythm", () => {
    expect(differences(club({ a: { people: [a] } }, { charges: [{ key: "ma/base/2027-H1", amount: 40_00 }] }))).toEqual([]);
  });

  it("writes a line for the open bill, waits for the bank, and says when the club owes money", () => {
    expect(correction({ total: 120_00, paid: 0, inFile: false }, -48_00, "Left on 30 June")).toEqual({ state: "ready", line: { kind: "correction", amount: -48_00, text: "Left on 30 June" }, total: 72_00, open: 72_00, credit: 0 });
    expect(correction({ total: 120_00, paid: 120_00, inFile: false }, -48_00, "x")).toMatchObject({ open: 0, credit: 48_00 });
    expect(correction({ total: 120_00, paid: 0, inFile: true }, -48_00, "x")).toEqual({ state: "wait", why: "in_bank_file" });
    expect(correction({ total: 120_00, paid: 0, inFile: false }, -120_01, "x")).toEqual({ state: "refused", why: "more_than_billed" });
    expect(correction({ total: 120_00, paid: 0, inFile: false }, -1, " ")).toEqual({ state: "refused", why: "no_reason" });
    expect(correction({ total: 120_00, paid: 0, inFile: false }, 0, "x")).toEqual({ state: "refused", why: "no_amount" });
  });
});
