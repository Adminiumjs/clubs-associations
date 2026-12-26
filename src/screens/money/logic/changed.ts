/**
 * What was billed beside what it would be today: somebody left, a proof came late, a department was wrong. The treasurer is told, and
 * nobody's bill changes by itself: whether money goes back is for the statutes to say.
 */
import { idOf, str, type Row } from "../../../data/rows.ts";
import { differences, termAt, type Why } from "../../../fees/index.ts";
import { chargeOf, cents, correct, feeInput, keyOf, setPrice } from "../../../staff/ports/money.ts";
import { today, type StaffPort } from "../../../staff/port.ts";

export interface Changed {
  key: string;
  bill: Row;
  payer: string;
  member: string;
  rule: string | null;
  term: string;
  was: number;
  /** What it would be today. */
  should: number;
  /** What a line that puts it right would say; what was put right by hand is counted in. */
  amount: number;
  why: readonly Why[];
  /** How many lines had put this bill right when it was looked at. */
  right: number;
  /** One line, one member: it can be kept as it is with a price by hand. */
  alone: boolean;
}
/** Everything billed for the club's year that would be another sum today. */
export async function changedSince(port: StaffPort, startMonth: number): Promise<Changed[]> {
  const on = today(port);
  const [input, dues, bills] = await Promise.all([feeInput(port, { term: termAt("year", on, startMonth), dueOn: on }), port.rows("dues"), port.rows("bills", { where: [{ column: "state", op: "eq", value: "announced" }] })]);
  const [billOf, lineOf] = [new Map(bills.map((b) => [String(b["id"]), b])), new Map(dues.flatMap((d) => (str(d["charge_key"]) === null ? [] : [[chargeOf(d), d] as const])))];
  // A sum put right by hand on the page of the bill names no fee. It is taken off the first difference it fits.
  const byHand = new Map<string, number>();
  for (const d of dues) if (d["kind"] === "correction" && (idOf(d["member_id"]) === null || idOf(d["rule_id"]) === null)) byHand.set(String(d["bill_id"]), (byHand.get(String(d["bill_id"])) ?? 0) + cents(d["amount"]));
  return differences(input).flatMap((one): Changed[] => {
    const line = lineOf.get(one.key);
    const bill = billOf.get(String(line?.["bill_id"]));
    if (line === undefined || bill === undefined) return [];
    const [billed, hand] = [String(bill["id"]), byHand.get(String(bill["id"])) ?? 0];
    const taken = Math.sign(hand) === Math.sign(one.amount) ? Math.sign(hand) * Math.min(Math.abs(hand), Math.abs(one.amount)) : 0;
    byHand.set(billed, hand - taken);
    if (one.amount === taken) return [];
    return [{ key: one.key, bill, payer: one.payerId, member: one.memberId, rule: idOf(line["rule_id"]), term: one.term, was: one.was + taken, should: one.should, amount: one.amount - taken, why: one.why, right: dues.filter((d) => d["kind"] === "correction" && String(d["bill_id"]) === billed).length, alone: one.lines === 1 && !one.why.some((w) => w.step === "household" || w.step === "share" || w.step === "with") }];
  });
}
/** A line on the bill for the difference. Pressed twice, or by two people, it is one line; put right in another way meanwhile, it is looked at anew. */
export async function putChanged(port: StaffPort, one: Changed, text: string): Promise<void> {
  const bill = String(one.bill["id"]);
  const right = await corrections(port, bill);
  if (right.length !== one.right) {
    if (right.slice(one.right).some((d) => idOf(d["member_id"]) === one.member && idOf(d["rule_id"]) === one.rule && cents(d["amount"]) === one.amount)) return;
    throw new Error("the bill has changed");
  }
  await correct(port, { bill, member: one.member, rule: one.rule, amount: one.amount, text }, keyOf("changed", bill, one.key, one.right));
}
const corrections = (port: StaffPort, bill: string): Promise<Row[]> => port.rows("dues", { where: [{ column: "bill_id", op: "eq", value: bill }, { column: "kind", op: "eq", value: "correction" }], order: "id.asc" });
/** It stays as it was billed: a price by hand with its reason, which the board and the auditors read. */
export const keepBilled = (port: StaffPort, one: Changed, reason: string): Promise<Row> => setPrice(port, { member: one.member, rule: one.rule!, term: one.term, amount: one.was, reason });
