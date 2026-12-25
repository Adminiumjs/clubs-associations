/** What the first fee run will make of a list, beside what the list itself says each payer pays: worked out before anything is saved. */
import { workOut, type Bill, type Exception, type FeeInput, type Run } from "../../../fees/index.ts";
import type { Checked } from "./check.ts";
import { bareWords } from "./fields.ts";
import type { Plan, Ref } from "./plan.ts";

const idOfPerson = (ref: Ref): string => (typeof ref === "number" ? `new-${String(ref)}` : ref);
const idOfMember = (at: number): string => `new-member-${String(at)}`;
export interface Named { id: string; name: string }

/** The club as it will stand with the list in it. */
export function withPlan(base: FeeInput, plan: Plan, kinds: readonly Named[], departments: readonly Named[]): FeeInput {
  const named = (list: readonly Named[], key: string) => list.find((x) => bareWords(x.name) === key)?.id ?? `new-${key}`;
  const debited = new Set(plan.mandates.map((m) => idOfPerson(m.payer)));
  const exceptions: Exception[] = plan.members.flatMap((m, i) => (m.free ? [{ id: `free-${String(i)}`, memberId: idOfMember(i), code: null, amount: null, reason: "-" }] : []));
  return {
    ...base,
    kinds: [...base.kinds, ...plan.kinds.filter((k) => !kinds.some((x) => bareWords(x.name) === bareWords(k))).map((k) => ({ id: `new-${bareWords(k)}`, pays: true }))],
    people: [...base.people, ...plan.people.map((p, i) => ({ id: idOfPerson(i), bornOn: p.born }))],
    members: [...base.members, ...plan.members.map((m, i) => ({ id: idOfMember(i), personId: idOfPerson(m.person), kindId: named(kinds, m.kind), payerId: m.payer === null ? null : idOfPerson(m.payer), joinedOn: m.joined, leavesOn: m.leaves }))],
    departments: [...(base.departments ?? []), ...plan.members.flatMap((m, i) => m.departments.map((d) => ({ memberId: idOfMember(i), departmentId: named(departments, d), from: m.joined, to: null })))],
    households: [...(base.households ?? []), ...plan.homes.flatMap((h, i) => (h.there === null ? [{ id: `new-home-${String(i)}`, payerId: h.payer === null ? null : idOfPerson(h.payer) }] : []))],
    householdPeople: [...(base.householdPeople ?? []), ...plan.homes.flatMap((h, i) => h.people.map((p) => ({ householdId: h.there ?? `new-home-${String(i)}`, personId: idOfPerson(p.person), as: p.as, to: null })))],
    proofs: [...(base.proofs ?? []), ...plan.members.flatMap((m, i) => (m.proof === null ? [] : [{ memberId: idOfMember(i), what: m.proof.what, validUntil: m.proof.until }]))],
    exceptions: [...(base.exceptions ?? []), ...exceptions],
    payers: [...(base.payers ?? []).map((p) => (debited.has(p.personId) ? { ...p, mandate: {} } : p)), ...plan.people.map((p, i) => ({ personId: idOfPerson(i), email: p.email !== null, mandate: debited.has(idOfPerson(i)) ? {} : null }))],
  };
}

export interface Differs {
  /** The lines of the list this payer pays for. */
  lines: number[];
  list: number;
  sheet: number;
}
export interface Forecast {
  /** The fee sheet is empty or has a fault: there is nothing to compare with. */
  ready: boolean;
  bills: number;
  total: number;
  /** The sum of the list, for those it says one of; null when it says none at all. */
  list: number | null;
  /** The sum of the fee sheet for the same people. */
  same: number;
  differs: Differs[];
}
export function forecast(base: FeeInput, checked: Checked, run: Run, kinds: readonly Named[], departments: readonly Named[]): Forecast {
  const { plan, fees, lineOf } = checked;
  const result = workOut({ ...withPlan(base, plan, kinds, departments), run });
  const nothing: Forecast = { ready: false, bills: 0, total: 0, list: null, same: 0, differs: [] };
  if (base.sheet.length === 0 || result.problems.some((p) => p.level === "error")) return nothing;
  const mine = new Map(plan.members.map((_, i) => [idOfMember(i), i]));
  const bills = result.bills.filter((b) => b.lines.some((l) => mine.has(l.memberId)));
  const total = (list: readonly Bill[]) => list.reduce((sum, b) => sum + b.total, 0);
  const said = fees.some((f) => f !== null);
  // By who pays: a family has one price, however the old list spreads it over its rows.
  const homeOf = new Map(plan.homes.flatMap((h) => h.people.map((p) => [idOfPerson(p.person), h.payer] as const)));
  const byPayer = new Map<string, { lines: number[]; list: number; whole: boolean }>();
  plan.members.forEach((m, i) => {
    const payer = idOfPerson(m.payer ?? homeOf.get(idOfPerson(m.person)) ?? m.person);
    const one = byPayer.get(payer) ?? { lines: [], list: 0, whole: false };
    one.lines.push(lineOf[i]!);
    one.list += fees[i] ?? 0;
    one.whole ||= fees[i] !== null;
    byPayer.set(payer, one);
  });
  const made = new Map(result.bills.map((b) => [b.payerId, b.lines.filter((l) => mine.has(l.memberId)).reduce((sum, l) => sum + l.amount, 0)]));
  const compared = [...byPayer].filter(([, one]) => one.whole).map(([payer, one]) => ({ lines: one.lines, list: one.list, sheet: made.get(payer) ?? 0 }));
  return {
    ready: true, bills: bills.length, total: total(bills), list: said ? compared.reduce((sum, c) => sum + c.list, 0) : null, same: compared.reduce((sum, c) => sum + c.sheet, 0),
    differs: compared.filter((c) => c.list !== c.sheet),
  };
}
