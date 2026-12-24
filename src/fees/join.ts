import { addDays, type Day } from "./days.ts";
import { sum, type Cents } from "./money.ts";
import { workOut } from "./run.ts";
import { rowsByCode } from "./sheet.ts";
import { spanOf, termAt } from "./terms.ts";
import type { Club, FeeInput, FeeRule, HouseholdPrice, Kind, Line, ProofOf, SheetProblem } from "./types.ts";

export interface Joiner {
  as: "adult" | "child";
  bornOn?: Day | null;
  kindId: string;
  departmentIds: readonly string[];
  /** Proofs they say they have. The office still has to see them. */
  proofs?: readonly ProofOf[];
}

export interface JoinPrice {
  problems: readonly SheetProblem[];
  /** From the day of joining to the end of the club's year, with the joining fee. */
  now: Cents;
  fees: Cents;
  joining: Cents;
  /** The same people for the whole of the club's next year, with the prices known today and the ages they have then. */
  year: Cents;
  /** Lines of now; `memberId` is the place in the list of people, from 0. */
  lines: readonly Line[];
  households: readonly HouseholdPrice[];
}

/** The price while somebody fills in the form, for one person or a family that has one payer. */
export function joinPrice(club: Club, sheet: readonly FeeRule[], kinds: readonly Kind[], from: Day, people: readonly Joiner[]): JoinPrice {
  const next = addDays(spanOf(termAt("year", from, club.yearStartsMonth), club.yearStartsMonth)!.to, 1);
  const input = (day: Day, prices: readonly FeeRule[]): FeeInput => ({
    club: { ...club, joiningFrom: null }, sheet: prices, kinds,
    people: people.map((one, at) => ({ id: String(at), bornOn: one.bornOn ?? null })),
    members: people.map((one, at) => ({ id: String(at), personId: String(at), kindId: one.kindId, payerId: "payer", joinedOn: day })),
    departments: people.flatMap((one, at) => one.departmentIds.map((departmentId) => ({ memberId: String(at), departmentId, from: day }))),
    households: [{ id: "new", payerId: "payer" }],
    householdPeople: people.map((one, at) => ({ householdId: "new", personId: String(at), as: one.as })),
    proofs: people.flatMap((one, at) => (one.proofs ?? []).map((what) => ({ memberId: String(at), what, validUntil: "9999-12-31" }))),
    run: { term: termAt("year", day, club.yearStartsMonth), dueOn: day },
  });
  const now = workOut(input(from, sheet));
  const whole = workOut(input(next, lasting(sheet, from)));
  const lines = [...now.bills, ...now.nothing].flatMap((bill) => bill.lines);
  const add = (some: readonly Line[], joining: boolean): Cents => sum(some.filter((line) => (line.kind === "joining") === joining).map((line) => line.amount));
  const fees = add(lines, false);
  const joining = add(lines, true);
  return { problems: now.problems, now: fees + joining, fees, joining, year: add([...whole.bills, ...whole.nothing].flatMap((bill) => bill.lines), false), lines, households: now.households };
}

/** The sheet as it goes on when nobody writes a new one: the last row of each fee does not end. Levies are over. */
function lasting(sheet: readonly FeeRule[], day: Day): FeeRule[] {
  return [...rowsByCode(sheet.filter((rule) => rule.every !== "once")).values()].flatMap((rows) =>
    rows.map((row, at) => (at === rows.length - 1 && row.to && row.to >= day ? { ...row, to: null } : row)));
}
