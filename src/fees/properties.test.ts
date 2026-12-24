import { describe, expect, it } from "vitest";

import { differences, goOn, inParts, readChargeKey, share, termsOverlap, workOut, type Charge, type FeeInput, type FeeRule, type Line, type Member } from "./index.ts";
import { rule, run } from "./testing/build.ts";

declare const performance: { now(): number };
declare const console: { info(text: string): void };

/** Numbers that look random and are the same in every test run. */
function dice(seed: number) {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (most: number): number => Math.floor(next() * (most + 1));
  return { upTo, odds: (chance: number): boolean => next() < chance, of: <T>(list: readonly T[]): T => list[upTo(list.length - 1)]! };
}
type Dice = ReturnType<typeof dice>;

const two = (value: number): string => String(value).padStart(2, "0");
const RHYTHMS = ["year", "half", "quarter", "month"] as const;
const PARTS = ["full", "months", "quarters", "half_after_half", "none_after_half"] as const;
const DEPARTMENTS = ["swim", "gym"] as const;

function someSheet(d: Dice, from = "2026-01-01"): FeeRule[] {
  const every = d.of(RHYTHMS);
  const partYear = d.of(PARTS);
  const cents = (most: number): number => d.upTo(most);
  return [
    rule("base", cents(200_00), { from, every, partYear, bands: [{ ageTo: 17, amount: cents(90_00) }, { withProof: "student", amount: cents(90_00) }] }),
    rule("supporter", cents(50_00), { from, kindId: "supporter", replaces: "base", every: d.odds(0.8) ? every : d.of(RHYTHMS), partYear: d.of(PARTS) }),
    rule("family", 0, { from, for: "household", replaces: "base", every: d.odds(0.9) ? every : d.of(RHYTHMS), partYear: d.of(PARTS), bands: [
      { adultsFrom: 1, childrenFrom: 1, amount: cents(250_00) }, { adultsFrom: 2, adultsTo: 2, childrenTo: 0, amount: cents(250_00) }, { adultsTo: 0, childrenFrom: 2, amount: cents(120_00) }] }),
    ...DEPARTMENTS.map((id) => rule(id, cents(60_00), { from, for: "department", departmentId: id, every: d.of(RHYTHMS), partYear: d.of(PARTS) })),
    rule("swim-home", cents(90_00), { from, for: "household", replaces: "swim", every: "year", bands: [{ peopleFrom: 2, amount: cents(90_00) }] }),
    rule("join", cents(20_00), { from, for: "joining", every: "once" }),
    rule("hours", cents(15_00), { from, for: "hours", minutesOwed: d.upTo(900), partYear: d.of(PARTS) }),
  ];
}

function someClub(d: Dice, homes = 6): FeeInput {
  const input = {
    club: { yearStartsMonth: d.of([1, 1, 4, 7, 10]) }, sheet: someSheet(d), kinds: [{ id: "full", pays: true }, { id: "supporter", pays: true }], run: run("2027"),
    people: [] as FeeInput["people"][number][], members: [] as Member[], departments: [] as NonNullable<FeeInput["departments"]>[number][],
    households: [] as NonNullable<FeeInput["households"]>[number][], householdPeople: [] as NonNullable<FeeInput["householdPeople"]>[number][],
    proofs: [] as NonNullable<FeeInput["proofs"]>[number][], exceptions: [] as NonNullable<FeeInput["exceptions"]>[number][], hours: [] as NonNullable<FeeInput["hours"]>[number][],
  };
  let count = 0;
  for (let home = 0; home < homes; home++) {
    const householdId = `h${home}`;
    const heads = 1 + d.upTo(5);
    input.households.push({ id: householdId, payerId: d.odds(0.8) ? `p${count}` : null, ...(d.odds(0.1) ? { priceCode: "family", priceReason: "By hand" } : {}) });
    for (let head = 0; head < heads; head++) {
      const id = `p${count}`;
      const memberId = `n${count++}`;
      const child = head > 0 && d.odds(0.6);
      input.people.push({ id, bornOn: d.odds(0.03) ? null : `${child ? 2005 + d.upTo(18) : 1945 + d.upTo(60)}-${two(1 + d.upTo(11))}-${two(1 + d.upTo(27))}` });
      const joinedOn = d.odds(0.7) ? "2020-01-01" : `202${6 + d.upTo(2)}-${two(1 + d.upTo(11))}-${two(1 + d.upTo(27))}`;
      input.members.push({ id: memberId, personId: id, kindId: d.odds(0.1) ? "supporter" : "full", payerId: d.odds(0.25) ? `p${d.upTo(count)}` : null, joinedOn, leavesOn: d.odds(0.1) ? `2028-${two(1 + d.upTo(11))}-15` : null });
      input.householdPeople.push({ householdId, personId: id, as: child ? "child" : "adult" });
      for (const departmentId of DEPARTMENTS) if (d.odds(0.4)) input.departments.push({ memberId, departmentId, from: joinedOn });
      if (d.odds(0.1)) input.proofs.push({ memberId, what: "student", validUntil: `2027-${two(1 + d.upTo(11))}-01` });
      if (d.odds(0.1)) input.exceptions.push({ id: `e${count}`, memberId, code: d.of([null, "base", "swim"]), amount: null, reason: "Because" });
      if (d.odds(0.05)) input.exceptions.push({ id: `f${count}`, memberId, code: "base", amount: d.upTo(200_00), reason: "Because" });
      if (d.odds(0.5)) input.hours.push({ memberId, day: "2027-08-01", minutes: d.upTo(600) });
    }
  }
  return input;
}

const add = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const TERMS = ["2027", "2027-H1", "2027-H2", "2027-Q2", "2027-Q4", "2027-05", "2028", "2028-Q1", "2028-H1"];

describe("no cent lost", () => {
  it("shares any sum among any weights to the cent, nobody more than a cent below their part", () => {
    const d = dice(1);
    for (let turn = 0; turn < 5_000; turn++) {
      const total = d.upTo(d.of([5, 1_000, 100_000_000]));
      const weights = Array.from({ length: 1 + d.upTo(8) }, () => (d.odds(0.2) ? 0 : d.upTo(100_000)));
      const shares = share(total, weights);
      expect(add(shares)).toBe(total);
      const all = add(weights);
      if (all > 0) shares.forEach((part, at) => expect(part > (total * weights[at]!) / all - 1 - 1e-6 && (weights[at]! > 0 || part === 0)).toBe(true));
    }
  }, 60_000);

  it("adds up from the household's price to the lines, the bills, the parts and the run", () => {
    for (let seed = 1; seed <= 600; seed++) {
      const d = dice(seed);
      const input = { ...someClub(d), run: run(d.of(TERMS), d.odds(0.3) ? { hours: "2027", id: "r" } : { id: "r" }) };
      const result = workOut(input);
      const lines: Line[] = [...result.bills, ...result.nothing].flatMap((bill) => bill.lines).concat(result.held.map((one) => one.line));
      for (const line of lines) expect(Number.isSafeInteger(line.amount) && line.amount >= 0).toBe(true);
      for (const bill of result.bills) expect(add(bill.lines.map((line) => line.amount))).toBe(bill.total);
      expect(result.totals.total).toBe(add(result.bills.map((bill) => bill.total)));
      expect(result.totals.debit.total + result.totals.transfer.total).toBe(result.totals.total);

      const homeOf = new Map(input.householdPeople!.map((row) => [row.personId, row.householdId]));
      const waiting = new Set(result.held.filter((one) => one.why !== "no_payer" && one.why !== "later").map((one) => one.line.key));
      for (const price of result.households) {
        const theirs = lines.filter((line) => !waiting.has(line.key) && homeOf.get(line.personId) === price.householdId && line.code === price.code && line.term === price.term);
        expect(add(theirs.map((line) => line.amount))).toBe(price.pays);
        expect(add(theirs.map((line) => line.single))).toBe(price.singles);
        if (price.byHand === undefined) expect(price.pays).toBeLessThanOrEqual(price.singles);
        // What the household pays is the price that was taken, whole, and the single prices of the others.
        const taken = price.options.filter((option) => option.taken);
        if (price.billed === 0) expect(price.pays).toBe(price.singles - add(taken.map((option) => option.singles)) + add(taken.map((option) => option.price)));
        // No price that fits would have been cheaper alone.
        if (price.byHand === undefined) for (const option of price.options) if (option.why === "other_price") expect(price.pays).toBeLessThanOrEqual(price.singles - option.singles + option.price);
      }

      const parts = inParts("r", result.bills, { rows: 1 + d.upTo(20) });
      expect(add(parts.map((part) => part.total))).toBe(result.totals.total);
      expect(parts.flatMap((part) => part.bills)).toEqual(result.bills);
      const saved = result.bills.filter(() => d.odds(0.5));
      const on = goOn({ id: "r", payersWanted: result.totals.payers, wanted: result.totals.total }, result.bills, saved, 9);
      expect(on.saved.total + add(on.parts.map((part) => part.total))).toBe(result.totals.total);
    }
  }, 60_000);

  it("brings what was billed to what it should be, and then finds nothing more", () => {
    let found = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const d = dice(10_000 + seed);
      const before = { ...someClub(d), run: run("2027", { hours: "2027" }) };
      const charges: Charge[] = workOut(before).bills.flatMap((bill) => bill.lines.map((line) => ({ key: line.key, amount: line.amount, payerId: bill.payerId })));
      expect(differences({ ...before, charges }), `seed ${seed}`).toEqual([]);
      const members = before.members.map((one) => (d.odds(0.3) ? { ...one, leavesOn: `2027-${two(1 + d.upTo(11))}-20` } : one));
      const after = { ...before, members, charges };
      const changes = differences(after);
      found += changes.length;
      for (const change of changes) expect(change.was + change.amount).toBe(change.should);
      const corrected = charges.map((charge) => ({ ...charge, corrected: add(changes.filter((one) => one.key === charge.key).map((one) => one.amount)) }));
      expect(differences({ ...after, charges: corrected }), `seed ${seed}`).toEqual([]);
    }
    expect(found).toBeGreaterThan(200);
  }, 60_000);
});

/** Somebody in the office changes something between two runs. */
function change(input: FeeInput, d: Dice, step: number): FeeInput {
  const at = d.upTo(input.members.length - 1);
  const member = input.members[at]!;
  const swap = (more: Partial<Member>): FeeInput => ({ ...input, members: input.members.map((one) => (one === member ? { ...one, ...more } : one)) });
  switch (d.upTo(8)) {
    case 0: return swap({ kindId: member.kindId === "full" ? "supporter" : "full" });
    case 1: return swap({ payerId: d.of(input.people).id });
    case 2: return { ...input, householdPeople: input.householdPeople!.map((row) => (row.personId === member.personId ? { ...row, householdId: d.of(input.households!).id, as: d.of(["adult", "child"] as const) } : row)) };
    case 3: return { ...input, sheet: [...input.sheet, ...someSheet(d, `202${7 + d.upTo(1)}-${two(1 + d.upTo(11))}-01`).map((one) => ({ ...one, id: `${one.id}+${step}` }))].filter((one, place, all) => all.findIndex((other) => other.code === one.code && other.from === one.from) === place) };
    case 4: return { ...input, members: [...input.members.map((one) => (one === member ? { ...one, leavesOn: "2027-05-31" } : one)), { ...member, id: `again${step}`, joinedOn: "2027-08-01", leavesOn: null }] };
    case 5: return { ...input, departments: [...input.departments!.filter((row) => row.memberId !== member.id), { memberId: member.id, departmentId: d.of(DEPARTMENTS), from: "2027-03-01" }] };
    case 6: return { ...input, exceptions: [...input.exceptions!, { id: `s${step}`, memberId: member.id, code: "base", amount: d.upTo(99_00), reason: "Later" }] };
    case 7: return { ...input, households: input.households!.map((one) => (d.odds(0.3) ? { ...one, payerId: d.of(input.people).id, priceCode: null } : one)) };
    default: return { ...input, sheet: input.sheet.map((one) => (d.odds(0.3) && one.for !== "joining" ? { ...one, amount: d.upTo(300_00) } : one)) };
  }
}

describe("never billed twice", () => {
  it("whatever changes between the runs, and whatever time each run is for", () => {
    let lines = 0;
    let waited = 0;
    for (let seed = 1; seed <= 500; seed++) {
      const d = dice(50_000 + seed);
      let input = someClub(d, 3);
      const charges: Charge[] = [];
      const stands: { person: string; code: string; term: string }[] = [];
      for (let step = 1; step <= 8; step++) {
        const result = workOut({ ...input, charges, run: run(d.of(TERMS), { id: `r${step}`, ...(d.odds(0.2) ? { hours: d.of(["2027", "2028"]) } : {}) }) });
        expect(result.problems.filter((problem) => problem.level === "error")).toEqual([]);
        const personOf = new Map(input.members.map((member) => [member.id, member.personId]));
        for (const line of result.bills.flatMap((bill) => bill.lines)) {
          const { memberId, code, term } = readChargeKey(line.key)!;
          const person = personOf.get(memberId)!;
          const twice = stands.find((one) => one.person === person && one.code === code && termsOverlap(one.term, term, input.club.yearStartsMonth));
          expect(twice, `seed ${seed}, step ${step}: ${line.key}`).toBeUndefined();
          stands.push({ person, code, term });
          charges.push({ key: line.key, amount: line.amount, runId: `r${step}` });
          lines++;
        }
        waited += result.held.filter((one) => one.why === "part_billed" || one.why === "earlier_membership").length;
        for (let times = d.upTo(3); times > 0; times--) input = change(input, d, step * 10 + times);
      }
    }
    // The changes were real: many lines were billed, and many were stopped.
    expect(lines).toBeGreaterThan(5_000);
    expect(waited).toBeGreaterThan(500);
  }, 60_000);

  it("not even when the treasurer bills what is left: a fee never comes to more than its price for the time", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const d = dice(90_000 + seed);
      const amount = 1 + d.upTo(300_00);
      const sheet = (every: (typeof RHYTHMS)[number]): FeeRule[] => [rule("base", amount, { from: "2026-01-01", every })];
      const base = { ...someClub(d, 1), households: [], householdPeople: [], exceptions: [], proofs: [], departments: [] };
      const input = { ...base, club: { yearStartsMonth: 1 }, people: [{ id: "a", bornOn: "1980-01-01" }], members: [{ id: "a", personId: "a", kindId: "full", joinedOn: "2020-01-01" }] };
      const first = d.of(["2027-H1", "2027-Q1", "2027-02"] as const);
      const paid = d.upTo(amount * 2);
      const result = workOut({ ...input, sheet: sheet("year"), charges: [{ key: `ma/base/${first}`, amount: paid }], answers: { billRest: ["ma/base/2027"] } });
      expect(result.totals.total).toBe(Math.max(0, amount - paid));
    }
  }, 60_000);

  it("frees nothing when the rows come in another order", () => {
    for (let seed = 1; seed <= 150; seed++) {
      const d = dice(120_000 + seed);
      const input = { ...someClub(d), run: run(d.of(TERMS), { hours: "2027" }) };
      const mixed = Object.fromEntries(Object.entries(input).map(([name, value]) => [name, Array.isArray(value) ? value.map((row) => [d.upTo(1e9), row] as const).sort((a, b) => a[0] - b[0]).map(([, row]) => row) : value])) as unknown as FeeInput;
      // Problems are told in the order of the sheet; all else must be the same.
      expect({ ...workOut(mixed), problems: [] }, `seed ${seed}`).toEqual({ ...workOut(input), problems: [] });
    }
  }, 60_000);
});

describe("speed", () => {
  it("works out 2,000 members in well under a second", () => {
    const d = dice(7);
    const input = { ...someClub(d, 640), run: run("2027", { hours: "2027" }) };
    expect(input.members.length).toBeGreaterThan(2_000);
    const charges = workOut({ ...input, run: run("2026") }).bills.flatMap((bill) => bill.lines.map((line) => ({ key: line.key, amount: line.amount })));
    const times = Array.from({ length: 3 }, () => {
      const from = performance.now();
      const result = workOut({ ...input, charges });
      inParts("r", result.bills);
      return performance.now() - from;
    });
    console.info(`${input.members.length} members, ${charges.length} earlier lines: ${Math.min(...times).toFixed(0)} ms`);
    expect(Math.min(...times)).toBeLessThan(500);
  }, 60_000);
});
