import { sum, type Cents } from "./money.ts";
import { workOutFor } from "./run.ts";
import { billedAs, rowFor, rowsByCode } from "./sheet.ts";
import { readChargeKey, spanOf, termsIn } from "./terms.ts";
import type { Charge, FeeInput, FeeResult, Line, Why } from "./types.ts";

export interface Difference {
  payerId: string;
  code: string;
  term: string;
  /** The line the correction is written for: member and fee. */
  key: string;
  memberId: string;
  was: Cents;
  should: Cents;
  /** `should − was`: below zero, something goes back. */
  amount: Cents;
  why: readonly Why[];
  /** How many lines were taken together. */
  lines: number;
}

/**
 * Compares what was billed with what it would be today: somebody left, a proof came late, a department was wrong. Only
 * lines that were billed are looked at; what was never billed belongs into a run. The lines of one payer for one fee and
 * term are taken together, because a household price stands on one line for all.
 *
 * `run.term` is the time that is compared. Only terms that lie in it completely count, so for a yearly fee it must be the
 * club's year. A joining fee or a levy is never compared.
 *
 * Somebody in the household who was not billed yet may or may not have a share in its price. A bill that is right either
 * way needs no correction; what is missing is for the next run.
 *
 * Whether the statutes give anything back is for the club to say. This only says how much it would be.
 */
export function differences(input: FeeInput): Difference[] {
  const charges = new Map<string, Charge>();
  for (const charge of input.charges ?? []) charges.set(charge.key, charge);
  const keys = new Set(charges.keys());
  const [open, present] = (["open", "present"] as const).map((others) => linesNow(workOutFor({ ...input, answers: {} }, { keys, others })));

  const members = new Map(input.members.map((member) => [member.id, member]));
  const groups = new Map<string, { payerId: string; code: string; term: string; rows: Row[] }>();
  const priced = termsPriced(input);
  for (const charge of charges.values()) {
    const read = readChargeKey(charge.key);
    const member = read && members.get(read.memberId);
    if (!read || !member) continue;
    if (!priced.has(`${read.code}\n${read.term}`)) continue;
    const found = present!.get(charge.key) ?? open!.get(charge.key);
    const payerId = charge.payerId || found?.payerId || member.payerId || member.personId;
    const name = `${payerId}\n${read.code}\n${read.term}`;
    const group = groups.get(name) ?? { payerId, code: read.code, term: read.term, rows: [] };
    group.rows.push({ charge, memberId: read.memberId, open: open!.get(charge.key)?.line, present: present!.get(charge.key)?.line });
    groups.set(name, group);
  }
  return [...groups.values()].flatMap(({ payerId, code, term, rows }) => {
    const was = sum(rows.map(({ charge }) => charge.amount + (charge.corrected ?? 0)));
    const [one, other] = (["open", "present"] as const).map((way) => sum(rows.map((row) => row[way]?.amount ?? 0)));
    if (was >= Math.min(one!, other!) && was <= Math.max(one!, other!)) return [];
    const way = Math.abs(one! - was) < Math.abs(other! - was) ? "open" : "present";
    const should = way === "open" ? one! : other!;
    const row = rows.find((each) => each[way] && each[way].amount !== each.charge.amount + (each.charge.corrected ?? 0)) ?? rows.find((each) => each.charge.amount !== 0) ?? rows[0]!;
    return [{ payerId, code, term, key: row.charge.key, memberId: row.memberId, was, should, amount: should - was, why: row[way]?.why ?? [], lines: rows.length }];
  });
}

interface Row { charge: Charge; memberId: string; open: Line | undefined; present: Line | undefined }

function linesNow(result: FeeResult): Map<string, { line: Line; payerId: string }> {
  if (result.problems.some((problem) => problem.level === "error")) throw new RangeError("the fee sheet has errors");
  const now = new Map<string, { line: Line; payerId: string }>();
  for (const bill of [...result.bills, ...result.nothing]) for (const line of bill.lines) now.set(line.key, { line, payerId: bill.payerId });
  for (const one of result.held) now.set(one.line.key, { line: one.line, payerId: one.payerId ?? one.line.personId });
  return now;
}

/** The fees and terms that the sheet prices and that lie completely in the time compared. */
function termsPriced(input: FeeInput): Set<string> {
  const start = input.club.yearStartsMonth;
  const priced = new Set<string>();
  for (const rows of rowsByCode(input.sheet.filter((rule) => rule.for !== "household")).values()) {
    for (const rule of rows) {
      const term = rule.for === "hours" ? input.run.hours : input.run.fees === false ? null : input.run.term;
      if (!term || rule.every === "once") continue;
      const scope = spanOf(term, start)!;
      for (const one of termsIn(rule.every, scope, start)) {
        const span = spanOf(one, start)!;
        if (span.from >= scope.from && span.to <= scope.to && rowFor(rows, span, scope) === rule) priced.add(`${billedAs(rule)}\n${one}`);
      }
    }
  }
  return priced;
}

export interface BillNow {
  /** The sum of its lines, corrections counted in. */
  total: Cents;
  /** What has come in, by transfer, online or by debit, less what was given back. */
  paid: Cents;
  inFile: boolean;
}

export type Correction =
  /** `open`: what is still owed after it. `credit`: what the club would owe the payer. */
  | { state: "ready"; line: { kind: "correction"; amount: Cents; text: string }; total: Cents; open: Cents; credit: Cents }
  /** The bank is asked for the old sum already: a line can be added once the file is booked. */
  | { state: "wait"; why: "in_bank_file" }
  | { state: "refused"; why: "no_reason" | "no_amount" | "more_than_billed" };

/** A line that puts an announced bill right. The bill itself is never changed. */
export function correction(bill: BillNow, amount: Cents, reason: string): Correction {
  if (reason.trim() === "") return { state: "refused", why: "no_reason" };
  if (!Number.isSafeInteger(amount) || amount === 0) return { state: "refused", why: "no_amount" };
  const total = bill.total + amount;
  if (total < 0) return { state: "refused", why: "more_than_billed" };
  if (bill.inFile) return { state: "wait", why: "in_bank_file" };
  const balance = total - bill.paid;
  return { state: "ready", line: { kind: "correction", amount, text: reason.trim() }, total, open: Math.max(0, balance), credit: Math.max(0, -balance) };
}
