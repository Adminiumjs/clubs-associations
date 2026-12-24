/** The questions a run asks before it is saved: each once, about one payer or member, with the finding it comes from. */
import type { Answers, FeeResult, Finding, FindingKind } from "../../../fees/index.ts";

export interface Said extends Answers {
  later: string[];
  billRest: string[];
  /** Findings somebody has looked at and left as they are. */
  seen: string[];
}
export const NOTHING_SAID: Said = { later: [], billRest: [], seen: [] };
export interface Question { id: string; kind: FindingKind; one: Finding; all: Finding[] }
/** From this many of one kind on they are one question: two hundred higher bills after a new fee sheet are one decision. */
const TOGETHER = 5;
/** A payer whose bill something else explains is not asked about a second time because the sum has moved. */
const EXPLAINS: readonly FindingKind[] = ["turned_18", "proof_ended", "no_band", "no_birth_date", "two_households", "household_price_unknown"];

export function questionsOf(result: FeeResult): Question[] {
  const explained = new Set(result.findings.filter((f) => EXPLAINS.includes(f.kind)).map((f) => f.payerId));
  const list = result.findings.filter((f) => f.level !== "note" && !(f.kind === "far_off_last" && explained.has(f.payerId)) && !free(result, f));
  const kinds = new Map<FindingKind, Finding[]>();
  for (const f of list) kinds.set(f.kind, [...(kinds.get(f.kind) ?? []), f]);
  return [...kinds].flatMap(([kind, all]) => (all.length > TOGETHER || kind === "no_payer" ? [{ id: `${kind}:${String(all.length)}`, kind, one: all[0]!, all }] : all.map((one) => ({ id: one.id, kind, one, all: [one] }))));
}
/** Free by a decision that has its reason: worth a line, not a question. */
export const free = (result: FeeResult, f: Finding): boolean =>
  f.kind === "nothing_to_pay" && (result.nothing.find((n) => n.payerId === f.payerId)?.lines ?? []).every((l) => l.why.some((w) => w.step === "by_hand" && w.reason.trim() !== ""));
export const isAnswered = (q: Question, said: Said): boolean => q.all.every((f) => said.seen.includes(f.id) || (f.payerId !== undefined && said.later.includes(f.payerId)) || (f.key !== undefined && said.billRest.includes(f.key)));

const add = (list: readonly string[], more: readonly string[]): string[] => [...new Set([...list, ...more])];
const less = (list: readonly string[], gone: readonly string[]): string[] => list.filter((x) => !gone.includes(x));
const keysOf = (q: Question): string[] => q.all.flatMap((f) => f.key ?? []);
const payersOf = (q: Question): string[] => q.all.flatMap((f) => f.payerId ?? []);
export const seen = (q: Question, said: Said): Said => ({ ...said, seen: add(said.seen, q.all.map((f) => f.id)) });
export const later = (q: Question, said: Said): Said => ({ ...said, later: add(said.later, payersOf(q)) });
export const rest = (q: Question, said: Said): Said => ({ ...said, billRest: add(said.billRest, keysOf(q)) });
export const again = (q: Question, said: Said): Said => ({ later: less(said.later, payersOf(q)), billRest: less(said.billRest, keysOf(q)), seen: less(said.seen, q.all.map((f) => f.id)) });

/** Somebody answers once and the finding is gone (the rest is billed, the bill waits): the questions of the first look stay on the page, answered. */
export function standing(first: readonly Question[], now: readonly Question[]): Question[] {
  const there = new Set(first.map((q) => q.id));
  return [...first, ...now.filter((q) => !there.has(q.id))];
}
/** Two looks at the same run come to the same bills, line by line. */
export const sameBills = (a: FeeResult, b: FeeResult): boolean => {
  const print = (r: FeeResult) => r.bills.map((x) => `${x.payerId}/${x.way}/${x.lines.map((l) => `${l.key}=${String(l.amount)}`).join(",")}`).join(";");
  return a.problems.length === b.problems.length && print(a) === print(b);
};
