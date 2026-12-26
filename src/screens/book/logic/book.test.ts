/** What the lines of the book add up to: accounts, areas, months, moves, corrections and the bank beside them. */
import { describe, expect, it } from "vitest";

import type { Row } from "../../../data/rows.ts";
import { carriedOver, closings, isShut, monthChecks, shutUntil, yearAfter, yearChecks, type CheckInput } from "./closing.ts";
import { countOf } from "./count.ts";
import { accountLines, afterEach, firstBelow, halves, holds, monthRows, monthsOf, rootOf, total, yearSheet } from "./entries.ts";
import { guess, habits, offered } from "./guess.ts";
import { line } from "./make.ts";
import { besideTheBank, expected, payoutOf, unlike, without, type BankLine } from "./missing.ts";
import { needsSlip } from "./slips.ts";

const CATEGORIES: Row[] = ([["fees", "Fees", "purpose", "in"], ["gifts", "Gifts", "purpose", "in"], ["halls", "Halls", "purpose", "out"], ["charges", "Bank charges", "purpose", "out"], ["rent", "Rent", "assets", "in"], ["games", "Entry", "purpose_business", "in"], ["party", "Party", "taxable_business", "both"], ["own", "Between own accounts", "between_own", "both"]] as const).map(([id, name, area, way], position) => ({ id, name, area, way, position, active: true }));
const BETWEEN = new Set(["own"]);

describe("the accounts", () => {
  const list = [line("2027-01-05", 100_00), line("2027-01-05", -30_01), line("2027-02-01", 20_00, { accountId: "box" }), line("2027-02-02", -5_00, { accountId: "box" })];
  it("hold the first day's sum and every line since", () => {
    const openings = new Map([["bank", 10_00], ["box", 1]]);
    expect([...holds(list, openings)]).toEqual([["bank", 79_99], ["box", 15_01]]);
    expect([...holds(list, openings, "2027-01-31")]).toEqual([["bank", 79_99], ["box", 1]]);
    expect([...afterEach(list, openings).values()]).toEqual([110_00, 79_99, 20_01, 15_01]);
  });
  it("name what lies between the book and the statement", () => {
    const lines = accountLines([{ id: "bank", name: "Bank" }, { id: "box", name: "Box" }, { id: "old", name: "Old", active: false }], [{ year_id: "y", account_id: "bank", opening: "10.00", counted: "79.99" }, { year_id: "y", account_id: "box", opening: 0.01, counted: "2.61", difference_note: "miscounted" }], list, "y");
    expect(lines.map((l) => [l.id, l.opening, l.entries, l.should, l.is, l.difference, l.note])).toEqual([["bank", 1000, 6999, 7999, 7999, 0, null], ["box", 1, 1500, 1501, 261, -1240, "miscounted"]]);
    // The next year begins with what was really there.
    expect(carriedOver(lines)).toEqual([{ account: "bank", cents: 7999 }, { account: "box", cents: 261 }]);
  });
  it.each([
    ["never below", 10_00, [["2027-01-01", -10_00]], null], ["below at the end of a day", 10_00, [["2027-01-01", -10_01]], { day: "2027-01-01", cents: -1 }], ["below only within a day", 0, [["2027-01-01", -5_00], ["2027-01-01", 5_00]], null],
    ["below, and later fine", 0, [["2027-01-01", -5_00], ["2027-01-02", 9_00]], { day: "2027-01-01", cents: -500 }], ["from the start", -1, [], { day: "", cents: -1 }],
  ] as const)("a cash box %s", (_, opening, moves, found) => expect(firstBelow(moves.map(([day, cents]) => line(day, cents, { accountId: "box" })), opening, "box")).toEqual(found));
});

describe("the year by its areas", () => {
  const wrong = line("2027-03-01", -40_00, { categoryId: "halls" });
  const back = line("2027-03-02", 40_00, { categoryId: "halls", correctsId: wrong.id });
  const right = line("2027-03-02", -45_00, { categoryId: "halls", correctsId: back.id });
  const party = line("2027-04-01", 90_00, { categoryId: "party" });
  const partyBack = line("2027-04-02", -90_00, { categoryId: "party", correctsId: party.id });
  const list = [line("2027-01-05", 500_00), line("2027-02-18", -132_00), line("2027-01-09", 200_00, { categoryId: "gifts" }), line("2027-02-01", 60_00, { categoryId: "rent" }), line("2027-04-17", 350_50, { categoryId: "party" }), line("2027-04-16", -99_99, { categoryId: "party" }), wrong, back, right, party, partyBack,
    line("2027-05-01", -150_00, { categoryId: "own", betweenKey: "k", accountId: "box" }), line("2027-05-03", 150_00, { categoryId: "own", betweenKey: "k" })];
  it("takes what comes back off where it was, and blows neither side up", () => {
    const sheet = yearSheet(list, CATEGORIES);
    expect(sheet.areas.map((a) => [a.area, a.in, a.out])).toEqual([["purpose", 568_00, 45_00], ["assets", 60_00, 0], ["purpose_business", 0, 0], ["taxable_business", 350_50, 99_99]]);
    expect([sheet.now, sheet.result, sheet.underway, sheet.nowhere.length]).toEqual([{ in: 978_50, out: 144_99 }, 833_51, 0, 0]);
  });
  it("adds up to what the accounts moved, with the halves on their way and the lines nobody has sorted", () => {
    const more = [...list, line("2027-06-01", -20_00, { categoryId: "own", betweenKey: "z", accountId: "box" }), line("2027-06-02", 7_77, { sorted: false }), line("2027-06-03", -1_01, { categoryId: null })];
    const sheet = yearSheet(more, CATEGORIES);
    expect([sheet.underway, sheet.nowhere.map((e) => e.cents)]).toEqual([-20_00, [7_77, -1_01]]);
    expect(sheet.result + sheet.underway + total(sheet.nowhere)).toBe(total(more));
  });
  it("sets last year beside it, by category", () => {
    const sheet = yearSheet([line("2027-01-01", 10_00)], CATEGORIES, [line("2026-01-01", 4_00), line("2026-01-01", 6_00, { categoryId: "games" })]);
    expect(sheet.areas.map((a) => [a.before.in, a.categories.map((c) => c.id)])).toEqual([[400, ["fees"]], [0, []], [600, ["games"]], [0, []]]);
    expect([sheet.result, sheet.resultBefore]).toEqual([1000, 1000]);
  });
  it("finds the line everything goes back to", () => expect(rootOf(new Map(list.map((e) => [e.id, e])), right).id).toBe(wrong.id));
  it("names a move of which half is missing", () => {
    expect(halves(list, BETWEEN)).toEqual([]);
    expect(halves([line("2027-03-08", -150_00, { betweenKey: "a", categoryId: "own" }), line("2027-03-09", 5_00, { categoryId: "own" }), line("2027-03-09", 5_00, { categoryId: "own", sorted: false })], BETWEEN).map((h) => h.cents)).toEqual([-150_00, 5_00]);
  });
});

describe("what the book ought to hold", () => {
  const sources = {
    payments: [{ id: 1, paid_on: "2027-02-09", amount: "120.00", account_id: 1 }, { id: 2, paid_on: "2027-02-10", amount: 96, voided: true, account_id: 1 }, { id: 3, paid_on: "2028-01-01", amount: 1, account_id: 1 }],
    files: [{ id: 1, state: "booked", due_on: "2027-02-15", booked_total: "20940.00", bank_ref: "A" }, { id: 2, state: "sent", due_on: "2027-02-22", booked_total: 0 }], returned: [{ id: 7, state: "returned", returned_on: "2027-02-18", amount: "132.00" }, { id: 8, state: "refused", returned_on: "2027-02-18", amount: "10.00" }],
    refunds: [{ id: 4, state: "paid", paid_on: "2027-03-01", amount: "24.00", reason: "paid twice" }, { id: 5, state: "noted", amount: 9 }], events: [],
    gifts: [{ id: 1, way: "bank", day: "2027-01-09", amount: 200, state: "received" }, { id: 2, way: "cash_counted", day: "2027-01-30", amount: 50, state: "returned", returned_on: "2027-02-02" }, { id: 3, way: "waived_expense", day: "2027-01-30", amount: 80, state: "received" }],
  };
  const want = expected(sources, "2027-01-01", "2027-12-31");
  it("is each row's money once, with its sign, and nothing for what moved none", () => expect(want.map((m) => [m.link, m.id, m.day, m.cents])).toEqual([
    ["donation_id", "1", "2027-01-09", 200_00], ["donation_id", "2", "2027-01-30", 50_00], ["donation_back_id", "2", "2027-02-02", -50_00], ["payment_id", "1", "2027-02-09", 120_00], ["payment_id", "2", "2027-02-10", 96_00], ["voided_id", "2", "2027-02-10", -96_00], ["file_id", "1", "2027-02-15", 20940_00], ["line_id", "7", "2027-02-18", -132_00], ["refund_id", "4", "2027-03-01", -24_00],
  ]));
  it("is named where a line is missing, or says another sum", () => {
    const book = [...want.slice(1)].map((m) => line(m.day, m.link === "refund_id" ? -20_00 : m.cents, { from: { link: m.link, id: m.id } }));
    expect(without(want, book).map((m) => `${m.link}/${m.id}`)).toEqual(["donation_id/1"]);
    expect(unlike(want, book).map((u) => [u.entry.from?.link, u.entry.cents, u.cents])).toEqual([["refund_id", -20_00, -24_00]]);
  });
});

describe("the bank's list beside the book", () => {
  const bank = (id: string, day: string, cents: number, state = "matched"): BankLine => ({ id, day, cents, state, name: null, text: null });
  const none = { payments: [], gifts: [], returned: [] };
  it("agrees by what ties a line to an entry, then by sum and nearest day", () => {
    const list = [bank("1", "2027-02-01", 100_00), bank("2", "2027-02-02", 192_00), bank("3", "2027-02-15", 300_00), bank("4", "2027-02-16", 100_00, "ignored")];
    const book = [line("2027-02-01", 100_00, { bankLineId: "1" }), line("2027-02-02", 96_00, { from: { link: "payment_id", id: "a" } }), line("2027-02-02", 96_00, { from: { link: "payment_id", id: "b" } }), line("2027-02-13", 300_00, { from: { link: "file_id", id: "1" } })];
    const found = besideTheBank(list, book, { payments: [{ id: "a", bank_line_id: "2" }, { id: "b", bank_line_id: "2" }], gifts: [], returned: [] }, "bank", "2027-02-20", "2027-01-01");
    expect([found.from, found.to, found.bank, found.book, found.difference, found.onlyBank, found.onlyBook]).toEqual(["2027-02-01", "2027-02-20", 592_00, 592_00, 0, [], []]);
  });
  it("names what stands on one side only", () => {
    const found = besideTheBank([bank("1", "2027-02-01", -480_00), bank("2", "2027-02-03", 10_00)], [line("2027-02-01", -48_00), line("2027-02-03", 10_00)], none, "bank", "2027-02-28", "2027-01-01");
    expect([found.difference, found.onlyBank.map((l) => l.id), found.onlyBook.map((e) => e.cents)]).toEqual([-432_00, ["1"], [-48_00]]);
  });
  it("needs no line of the bank for a line that was taken back, and one for the right one after it", () => {
    const wrong = line("2027-02-11", -120_00, { bankLineId: "1" });
    const back = line("2027-03-01", 120_00, { correctsId: wrong.id });
    const right = line("2027-03-01", -120_00, { correctsId: back.id, categoryId: "halls" });
    expect(besideTheBank([bank("1", "2027-02-11", -120_00)], [wrong, back, right], none, "bank", "2027-02-28", "2027-01-01").difference).toBe(0);
    // Taken back and nothing put in its place: the bank has it, the book doesn't.
    expect(besideTheBank([bank("1", "2027-02-11", -120_00)], [wrong, back], none, "bank", "2027-03-10", "2027-01-01").onlyBank.map((l) => l.id)).toEqual(["1"]);
  });
  it("does not call a pair across the first or last day a difference", () => expect(besideTheBank([bank("1", "2027-03-01", 50_00), bank("0", "2027-02-01", 1)], [line("2027-02-28", 50_00), line("2027-02-01", 1)], none, "bank", "2027-02-28", "2027-01-01").difference).toBe(0));
  it("names the charge the bank kept from a debit that came back, once", () => {
    const back = line("2027-02-18", -60_00, { from: { link: "line_id", id: "7" } });
    const other = line("2027-02-18", -60_00, { from: { link: "line_id", id: "8" } });
    const returned = [{ id: 7, bank_charge: "3.50" }, { id: 8, bank_charge: "3.50" }];
    // The first in one line with its charge; for the second the bank booked them apart.
    const list = [bank("1", "2027-02-18", -63_50), bank("2", "2027-02-18", -60_00), bank("3", "2027-02-18", -3_50)];
    const book = [back, other, line("2027-02-18", -3_50, { bankLineId: "3" })];
    const found = besideTheBank(list, book, { ...none, returned }, "bank", "2027-02-28", "2027-01-01");
    expect([found.difference, found.charges, found.onlyBank, found.onlyBook, found.agrees]).toEqual([-3_50, [{ line: list[0], cents: -3_50 }], [], [], false]);
    const after = besideTheBank(list, [...book, line("2027-02-18", -3_50, { bankLineId: "1" })], { ...none, returned }, "bank", "2027-02-28", "2027-01-01");
    expect([after.difference, after.agrees]).toEqual([0, true]);
  });
  it("knows a debit that came back by its reference, whatever day and charge somebody wrote down by hand", () => {
    const back = line("2027-02-10", -60_00, { from: { link: "line_id", id: "7" } });
    const list = [{ ...bank("1", "2027-02-18", -63_50), ref: "E2E-7" }, bank("2", "2027-02-18", -60_00)];
    for (const charge of [null, "0.00", "3.00", "3.50"]) {
      const found = besideTheBank(list, [back], { ...none, returned: [{ id: 7, end_to_end: "E2E-7", bank_charge: charge }] }, "bank", "2027-02-28", "2027-01-01");
      expect([found.charges.map((c) => [c.line.id, c.cents]), found.onlyBank.map((l) => l.id), found.onlyBook], String(charge)).toEqual([[["1", -3_50]], ["2"], []]);
    }
  });
  it("leaves the lines of another account's list alone", () => expect(besideTheBank([bank("1", "2027-02-01", 50_00), { ...bank("2", "2027-02-02", 7_00), accountId: "other" }], [line("2027-02-01", 50_00)], none, "bank", "2027-02-28", "2027-01-01").agrees).toBe(true));
  it("does not agree because two wrong sums cancel out", () => {
    const found = besideTheBank([bank("1", "2027-02-01", 50_00), bank("2", "2027-02-01", -50_00)], [], none, "bank", "2027-02-28", "2027-01-01");
    expect([found.difference, found.agrees]).toEqual([0, false]);
  });
  it("says nothing where no list was read", () => expect(besideTheBank([], [line("2027-02-01", 1)], none, "bank", null, "2027-01-01").from).toBeNull());
});

describe("a payout of the pay service", () => {
  const pays = [["2027-02-06", 96_00, 1_65], ["2027-02-10", 48_00, 95], ["2027-03-01", 180_00, 2_90]].map(([at, amount, fee], i) => ({ id: i + 1, method: "online", paid_at: at, amount: Number(amount) / 100, fee: Number(fee) / 100 }));
  it.each([["one payment", 94_35, 0, 0, 1_65], ["two together", 141_40, 0, 0, 2_60], ["the second alone, after the first", 47_05, 94_35, 1_65, 95], ["all the rest", 224_15, 94_35, 1_65, 3_85]])("%s", (_, cameIn, before, fees, kept) => expect(payoutOf(cameIn, pays, before, fees)?.fee).toBe(kept));
  it("is asked for where the payments don't add up", () => expect(payoutOf(94_36, pays, 0, 0)).toBeNull());
});

describe("a guess", () => {
  const known = { categories: CATEGORIES, dues: "fees", gifts: "gifts", before: habits([line("2027-01-01", -9_00, { bankLineId: "b", categoryId: "rent" })], new Map([["b", { id: "b", day: "", cents: -900, state: "", name: "Müller GmbH", text: null }]])) };
  const bank = (name: string | null, text: string): BankLine => ({ id: "x", day: "", cents: 0, state: "", name, text });
  it.each([
    ["the bank's charge", -7_00, bank(null, "Entgelt Januar"), { is: "category", id: "charges" }], ["a hall", -480_00, bank("Sporthalle Ahornfeld", "Januar"), { is: "category", id: "halls" }], ["a gift", 200_00, bank("Metzgerei", "Spende"), { is: "category", id: "gifts" }], ["a gift going back", -50_00, bank("Dora", "Spende zurück"), { is: "category", id: "gifts" }],
    ["a payout", 94_35, bank("Zahlungsdienst", "Auszahlung"), { is: "payout" }], ["where the same name went before", -9_00, bank("Müller GmbH", "Rechnung 7"), { is: "category", id: "rent" }], ["cash paid in", 150_00, bank(null, "Bareinzahlung"), { is: "between" }], ["nothing known", -12_00, bank("X", "Y"), null],
  ])("%s", (_, cents, from, found) => expect(guess(line("2027-01-01", cents, { bankLineId: "x", sorted: false }), from, known)).toEqual(found));
  it("knows the bank's line of a noted gift, whatever it says", () => expect(guess(line("2027-01-01", 5_00, { bankLineId: "x" }), bank("Someone", "Danke"), { ...known, given: new Set(["x"]) })).toEqual({ is: "category", id: "gifts" }));
  it("goes by the row a line came from", () => expect([guess(line("2027-01-01", 1, { from: { link: "payment_id", id: "1" } }), null, known), guess(line("2027-01-01", 1, { from: { link: "donation_id", id: "1" } }), null, known)]).toEqual([{ is: "category", id: "fees" }, { is: "category", id: "gifts" }]));
  it("offers what fits first, and never a move between own accounts", () => expect([offered(CATEGORIES, -1).map((c) => c["id"]), offered(CATEGORIES, 1)[0]!["id"]]).toEqual([["halls", "charges", "party", "fees", "gifts", "rent", "games"], "fees"]));
});

describe("a day's count of the cash box", () => {
  const fee = line("2027-04-17", 36_00, { accountId: "box", from: { link: "payment_id", id: "9" } });
  it("takes off the fees that are lines already", () => expect(countOf([fee], "box", "2027-04-17", 386_50, 214_30 + 36_00)).toMatchObject({ before: 214_30, paid: 36_00, fresh: 350_50, now: 600_80, done: null }));
  it("takes off no fee that was entered by mistake", () => expect(countOf([fee, line("2027-04-17", -36_00, { accountId: "box", from: { link: "voided_id", id: "9" } })], "box", "2027-04-17", 100_00, 214_30)).toMatchObject({ paid: 0, fresh: 100_00, fees: [] }));
  it("finds that day's count", () => expect(countOf([line("2027-04-17", 1, { accountId: "box", countDay: "2027-04-17" })], "box", "2027-04-17", 1, 1).done).not.toBeNull());
});

describe("a month and its closing", () => {
  const at = (more: Partial<CheckInput> = {}): CheckInput => ({ entries: [line("2027-01-05", 10_00), line("2027-02-05", 10_00)], openings: new Map(), accounts: [{ id: "bank", kind: "bank" }, { id: "box", kind: "cash_box" }], between: BETWEEN, closed: new Map(), missing: [], today: "2027-03-01", from: "2027-01-01", to: "2027-12-31", listUntil: "2027-02-28", beside: () => null, ...more });
  it("shuts its days once its row says so", () => {
    const closed = closings([{ name: "2027-01", state: "closed", held: "Bank 1.00", closed_at: "2027-01-31T23:30:00Z" }, { name: "2027-02", state: "open", held: "Bank 2.00" }], "Europe/Berlin");
    expect(closed.get("2027-01")).toEqual({ on: "2027-02-01", held: "Bank 1.00" });
    expect([[...closed.keys()], shutUntil(closed), isShut("2027-01-31", shutUntil(closed)), isShut("2027-02-01", shutUntil(closed)), isShut("2020-01-01", null)]).toEqual([["2027-01"], "2027-01-31", true, false, false]);
  });
  it("can close with nothing open", () => expect(monthChecks("2027-01", at()).ok).toBe(true));
  it.each([
    ["it still runs", "2027-03", {}, "over", false], ["an earlier one is open", "2027-02", {}, "before", "2027-01"],
    ["a line waits", "2027-01", { entries: [line("2027-01-05", 1, { sorted: false })] }, "ok", false], ["the list is old", "2027-01", { listUntil: "2027-01-30" }, "listRead", false],
    ["the box went below zero", "2027-01", { entries: [line("2027-01-05", -1, { accountId: "box" })] }, "ok", false], ["half a move", "2027-01", { entries: [line("2027-01-05", 1, { betweenKey: "q" })] }, "ok", false],
    ["money without a line", "2027-01", { missing: [{ link: "payment_id", id: "1", day: "2027-01-31", cents: 1, accountId: null, text: null }] }, "ok", false],
    ["the bank disagrees", "2027-01", { beside: () => ({ from: "", to: "", bank: 1, book: 0, difference: 1, onlyBank: [], onlyBook: [], charges: [], agrees: false }) }, "ok", false],
  ] as const)("stays open: %s", (_, month, more, key, is) => {
    const checks = monthChecks(month, at(more as Partial<CheckInput>));
    expect([checks[key], checks.ok, checks.quiet]).toEqual([is, false, key === "listRead"]);
  });
  it("is not held up by the month after it, nor by a club without a bank list", () => {
    expect(monthChecks("2027-01", at({ entries: [line("2027-01-05", 1), line("2027-02-05", 1, { sorted: false })], listUntil: null })).ok).toBe(true);
    expect(monthChecks("2027-02", at({ closed: new Map([["2027-01", { on: null, held: null }]]) })).ok).toBe(true);
  });
  it("lie side by side, from the first day of the year to its last", () => {
    expect([monthRows("2027-01-01", "2027-12-31").length, monthRows("2027-01-01", "2027-12-31")[1]]).toEqual([12, { n: 2, name: "2027-02", from_on: "2027-02-01", to_on: "2027-02-28" }]);
    expect(monthRows("2026-07-01", "2027-06-30").map((m) => m["n"])).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});

describe("a year and its closing", () => {
  const year = { id: "y", name: "2026", from_on: "2026-01-01", to_on: "2026-12-31", state: "checking" };
  const more = { missing: [], unseen: false, between: BETWEEN, accounts: [{ id: "box", kind: "cash_box" }], openings: new Map<string, number>(), today: "2027-03-01" };
  const counted = (is: number | null, note: string | null = null) => [{ account: { active: true }, id: "bank", opening: 0, entries: 100, should: 100, is, difference: is === null ? null : is - 100, note, row: null }];
  const next = { id: "n", from_on: "2027-01-01", state: "open" };
  it.each([
    ["everything is there", [next], [], counted(100), true], ["no next year", [], [], counted(100), false], ["nobody counted", [next], [], counted(null), false], ["a difference without a word", [next], [], counted(90), false], ["a difference with one", [next], [], counted(90, "miscounted"), true],
    ["a line of another year", [next], [line("2027-01-04", 1, { fits: false })], counted(100), false], ["a line to sort", [next], [line("2026-01-04", 1, { sorted: false })], counted(100), false],
  ] as const)("%s", (_, years, entries, lines, ready) => expect(yearChecks(year, [year, ...years], entries, lines, more).ready).toBe(ready));
  it("waits for the year before it, and hands over to the one that begins the day after", () => {
    const [y27, y28] = [{ id: "n", name: "2027", from_on: "2027-01-01", to_on: "2027-12-31", state: "checking" }, { id: "o", name: "2028", from_on: "2028-01-01", to_on: "2028-12-31", state: "open" }];
    const late = { ...more, today: "2028-03-01" };
    const at = (of: typeof year, years: readonly (typeof year)[]) => { const c = yearChecks(of, years, [], counted(100), late); return [c.ready, c.before?.["id"] ?? null, c.next?.["id"] ?? null]; };
    expect([at(y27, [year, y27, y28]), at(year, [y28, y27, year]), at(y27, [{ ...year, state: "closed" }, y27, y28]), at(year, [year, y28])]).toEqual([[false, "y", "o"], [true, null, "n"], [true, null, "o"], [false, null, null]]);
  });
  it.each([["2027-01-01", "2027-12-31", { name: "2028", from: "2028-01-01", to: "2028-12-31" }], ["2026-07-01", "2027-06-30", { name: "2027/28", from: "2027-07-01", to: "2028-06-30" }], ["2023-03-01", "2024-02-29", { name: "2024/25", from: "2024-03-01", to: "2025-02-28" }]])("%s is followed by the right days", (from_on, to_on, then) => expect(yearAfter({ from_on, to_on })).toEqual(then));
  it("has the months of a year that begins in July", () => expect([monthsOf("2026-07-01", "2027-06-30").length, monthsOf("2026-07-01", "2027-06-30").at(-1)]).toEqual([12, "2027-06"]));
});
it.each([["money out", line("2027-01-01", -5), true], ["the bank's charge", line("2027-01-01", -5, { categoryId: "charges" }), false], ["money in", line("2027-01-01", 5), false], ["a count", line("2027-01-01", 5, { countDay: "2027-01-01" }), true], ["a move", line("2027-01-01", -5, { categoryId: "own" }), false], ["a refund", line("2027-01-01", -5, { from: { link: "refund_id", id: "1" } }), false], ["a closing", line("2027-01-31", 0, { countDay: "2027-01-31" }), false]])("a slip is asked for: %s", (_, e, is) => expect(needsSlip(e, CATEGORIES, BETWEEN)).toBe(is));
