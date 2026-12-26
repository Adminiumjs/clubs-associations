import { addDays, birthday, firstOf, monthOf, type Day } from "./days.ts";
import { collect, groupBy, type Want } from "./collect.ts";
import { bestPrice, type Place } from "./household.ts";
import { isCents, MOST, sum, type Cents } from "./money.ts";
import { checkSheet, rowFor, rowsByCode } from "./sheet.ts";
import { byHand, partOf } from "./single.ts";
import { readChargeKey, spanOf, termsOverlap } from "./terms.ts";
import type { Bill, Charge, FeeInput, FeeResult, FeeRule, Finding, Held, HeldWhy, Household, HouseholdPrice, Line } from "./types.ts";

/** The most rows a bill may have to fit into one save: the bill itself and its lines. */
const ROWS_IN_ONE_SAVE = 1_000;

interface Item extends Want {
  state: "open" | "billed" | "held";
  heldWhy?: HeldWhy;
  heldKeys?: string[];
  rest?: Cents;
  billed: Cents;
  /** The share of a household price, once it is known. */
  amountNow?: Cents;
  payerId: string;
  noPayer: boolean;
  household?: Household;
  as: "adult" | "child";
}

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const LEVELS = { held: 0, look: 1, note: 2 } as const;
const ORDER = { club: 0, household: 0, joining: 1, department: 2, hours: 3 } as const;

/**
 * Works a fee run out: who pays what, for whom and why. Nothing is stored and nothing is remembered; the same input gives
 * the same result, in the same order, so a run that stopped can be worked out again and compared.
 */
export function workOut(input: FeeInput): FeeResult {
  return workOutFor(input);
}

/**
 * For the corrections: works out what was billed, as if it had not been. Members of the same households who were not
 * billed are either priced along (`open`) or only counted as people of the household (`present`).
 */
export interface Again { keys: ReadonlySet<string>; others: "open" | "present" }

export function workOutFor(input: FeeInput, again?: Again): FeeResult {
  const problems = checkSheet(input.sheet);
  if (problems.some((problem) => problem.level === "error")) {
    const zero = { payers: 0, total: 0 };
    return { problems, bills: [], held: [], nothing: [], already: [], households: [], hours: [], findings: [], totals: { ...zero, lines: 0, debit: zero, transfer: zero } };
  }
  checkFigures(input);
  const { club, run } = input;
  const start = club.yearStartsMonth;
  const scope = spanOf(run.term, start);
  if (!scope) throw new RangeError("a run needs a term");
  const findings = new Map<string, Finding>();
  const tell = (finding: Omit<Finding, "id">, ...about: string[]): void => {
    const id = [finding.kind, ...about].join(":");
    if (!findings.has(id)) findings.set(id, { id, ...finding });
  };

  const collected = collect(input);
  const places = householdsOf(input, scope.from, tell);
  const items = collected.wants.map((want): Item => {
    const place = places.get(want.person.id);
    const payerId = want.member.payerId || place?.household.payerId || want.person.id;
    const child = want.person.bornOn ? birthday(want.person.bornOn, 18) > run.dueOn : place?.as === "child";
    return {
      ...want, state: again?.others === "present" && !again.keys.has(want.key) ? "billed" : "open", billed: 0, payerId, noPayer: child && !want.member.payerId && !place?.household.payerId,
      as: place?.as ?? (child ? "child" : "adult"), ...(place ? { household: place.household } : {}),
    };
  });
  items.sort(inOrder);

  if (!again) markBilled(items, input);
  const households = priceHouseholds(items, input);

  // Bills
  const later = new Set(input.answers?.later ?? []);
  const only = run.onlyPayers ? new Set(run.onlyPayers) : null;
  const asked = items.filter((item) => !only || only.has(item.payerId));
  const held: Held[] = [];
  const byPayer = new Map<string, Item[]>();
  // Nobody writes a bill to the dead: whom they paid for needs somebody else first.
  const dead = new Set((input.payers ?? []).flatMap((payer) => (payer.noMail === "died" ? [payer.personId] : [])));
  for (const item of asked) {
    if (item.state === "billed") continue;
    const why: HeldWhy | undefined = item.state === "held" ? item.heldWhy : item.noPayer ? "no_payer" : dead.has(item.payerId) ? "payer_died" : later.has(item.payerId) ? "later" : undefined;
    if (!why) {
      const mine = byPayer.get(item.payerId);
      if (mine) mine.push(item);
      else byPayer.set(item.payerId, [item]);
      continue;
    }
    held.push({
      why, line: lineOf(item), ...(why === "no_payer" ? {} : { payerId: item.payerId }),
      ...(item.heldKeys ? { keys: item.heldKeys } : {}), ...(item.state === "held" ? { rest: item.rest ?? 0 } : {}),
    });
    if (why === "no_payer") tell({ kind: "no_payer", level: "held", memberId: item.member.id }, item.member.id);
    else if (why === "payer_died") tell({ kind: "payer_died", level: "held", memberId: item.member.id, payerId: item.payerId }, item.member.id);
    else if (why !== "later") tell({ kind: why, level: "held", memberId: item.member.id, payerId: item.payerId, code: item.code, term: item.term, key: item.key, amount: item.single, other: item.rest ?? 0 }, item.key);
  }

  const payers = new Map((input.payers ?? []).map((payer) => [payer.personId, payer]));
  const bills: Bill[] = [];
  const nothing: { payerId: string; lines: Line[] }[] = [];
  for (const payerId of [...byPayer.keys()].sort(compare)) {
    const lines = byPayer.get(payerId)!.map(lineOf);
    const total = sum(lines.map((line) => line.amount));
    if (total === 0) {
      nothing.push({ payerId, lines });
      tell({ kind: "nothing_to_pay", level: "look", payerId }, payerId);
      continue;
    }
    const mandate = payers.get(payerId)?.mandate;
    const debit = !!mandate && (!mandate.lapsesOn || mandate.lapsesOn >= run.dueOn);
    const last = input.last?.get(payerId);
    bills.push({ payerId, way: debit ? "debit" : "transfer", lines, total, ...(last === undefined ? {} : { last }) });
    tellAboutBill(payerId, total, lines.length, last);
  }

  function tellAboutBill(payerId: string, total: Cents, lines: number, last: Cents | undefined): void {
    const payer = payers.get(payerId);
    if (payer?.noMail) tell({ kind: "payer_unreachable", level: "look", payerId, text: payer.noMail }, payerId);
    else if (payer && !payer.email) tell({ kind: "payer_no_mail", level: "note", payerId }, payerId);
    if (payer?.mandate?.lapsesOn && payer.mandate.lapsesOn < addDays(run.dueOn, 60)) tell({ kind: "mandate_ends", level: "look", payerId, day: payer.mandate.lapsesOn }, payerId);
    if (lines + 1 > ROWS_IN_ONE_SAVE) tell({ kind: "bill_too_long", level: "look", payerId, other: lines }, payerId);
    if (!input.last) return;
    if (!last) tell({ kind: "nothing_to_compare", level: "note", payerId, amount: total }, payerId);
    else if (Math.abs(total - last) * 100 > last * (club.oddPercent ?? 25)) tell({ kind: "far_off_last", level: "look", payerId, amount: total, other: last }, payerId);
  }

  // Things about members that the treasurer should see before saving
  const back = firstOf(monthOf(scope.from) - (monthOf(scope.to) - monthOf(scope.from) + 1));
  for (const item of asked) {
    if (item.state === "billed") continue;
    const about = { memberId: item.member.id, payerId: item.payerId };
    const fee = { ...about, code: item.code, term: item.term };
    if (item.listed.noBirthday) tell({ kind: "no_birth_date", level: "look", ...about }, item.member.id);
    if (item.listed.noBand) tell({ kind: "no_band", level: "look", ...fee, other: item.age ?? 0 }, item.key);
    if (item.listed.ended) tell({ kind: "proof_ended", level: "look", ...about, proof: item.listed.ended.proof.what, day: item.listed.ended.proof.validUntil, amount: item.listed.amount, other: item.listed.ended.amount }, item.member.id, item.listed.ended.proof.validUntil);
    if (item.severalByHand) tell({ kind: "two_exceptions", level: "look", ...fee }, item.key);
    if (item.rule.for === "hours") continue;
    if (item.person.bornOn) {
      const day = birthday(item.person.bornOn, 18);
      if (day >= back && day <= scope.to) tell(day <= scope.from ? { kind: "turned_18", level: "look", ...about, day } : { kind: "turns_18", level: "note", ...about, day }, item.member.id);
    }
    if (item.member.joinedOn > scope.from && item.member.joinedOn <= scope.to) tell({ kind: "joined", level: "note", ...about, day: item.member.joinedOn }, item.member.id);
    if (item.member.leavesOn && item.member.leavesOn < scope.to) tell({ kind: "left", level: "note", ...about, day: item.member.leavesOn }, item.member.id);
  }
  const billedTo = new Set((input.charges ?? []).flatMap((charge) => { const key = readChargeKey(charge.key); return key?.term === run.term ? [key.memberId] : []; }));
  for (const one of input.died ?? []) if (one.day !== null && one.day >= scope.from && one.day <= scope.to && !billedTo.has(one.memberId)) tell({ kind: "died", level: "note", memberId: one.memberId, day: one.day }, one.memberId);
  for (const one of input.exceptions ?? []) {
    if (one.reason.trim() === "") tell({ kind: "exception_without_reason", level: "look", memberId: one.memberId }, one.id);
    else if (!one.code && (one.amount ?? null) !== null) tell({ kind: "exception_without_fee", level: "look", memberId: one.memberId, amount: one.amount! }, one.id);
  }
  for (const household of households.unknown) tell({ kind: "household_price_unknown", level: "look", householdId: household.id, code: household.priceCode ?? "" }, household.id);

  const runs = new Map((input.charges ?? []).map((charge) => [charge.key, charge.runId]));
  const chosen = (way: Bill["way"]): { payers: number; total: Cents } => {
    const some = bills.filter((bill) => bill.way === way);
    return { payers: some.length, total: sum(some.map((bill) => bill.total)) };
  };
  return {
    problems, bills, held, nothing,
    already: asked.flatMap((item) => {
      if (item.state !== "billed") return [];
      const runId = runs.get(item.key);
      return [{ memberId: item.member.id, key: item.key, amount: item.billed, ...(runId ? { runId } : {}) }];
    }),
    households: households.prices,
    hours: collected.hours.sort((a, b) => compare(a.memberId, b.memberId) || compare(a.code, b.code) || compare(a.term, b.term)),
    findings: [...findings.values()].sort((a, b) => LEVELS[a.level] - LEVELS[b.level] || compare(a.id, b.id)),
    totals: { payers: bills.length, total: sum(bills.map((bill) => bill.total)), lines: bills.reduce((count, bill) => count + bill.lines.length, 0), debit: chosen("debit"), transfer: chosen("transfer") },
  };
}

/** A figure that is no figure is a fault of the program that asks, not something to tell the treasurer. */
function checkFigures(input: FeeInput): void {
  for (const one of input.exceptions ?? []) {
    if ((one.amount ?? null) !== null && (!isCents(one.amount) || one.amount < 0 || one.amount > MOST)) throw new RangeError(`exception ${one.id}: no amount`);
  }
  for (const one of input.charges ?? []) if (!isCents(one.amount) || !isCents(one.corrected ?? 0)) throw new RangeError(`charge ${one.key}: no amount`);
  for (const one of input.hours ?? []) if (!Number.isSafeInteger(one.minutes) || one.minutes < 0) throw new RangeError(`hours of ${one.memberId}: no minutes`);
}

/** The payer's own membership first, then grown-ups, then by age; inside a member club, joining, departments, hours. */
function inOrder(a: Item, b: Item): number {
  return (
    Number(a.person.id !== a.payerId) - Number(b.person.id !== b.payerId) || Number(a.as === "child") - Number(b.as === "child") ||
    compare(a.person.bornOn ?? "9999", b.person.bornOn ?? "9999") || compare(a.member.id, b.member.id) ||
    ORDER[a.rule.for] - ORDER[b.rule.for] || (a.rule.position ?? 0) - (b.rule.position ?? 0) || compare(a.code, b.code) ||
    compare(a.span?.from ?? "", b.span?.from ?? "") || compare(b.span?.to ?? "", a.span?.to ?? "")
  );
}

const lineOf = (item: Item): Line => ({
  key: item.key, memberId: item.member.id, personId: item.person.id, ruleId: item.rule.id, code: item.code, term: item.term,
  kind: item.rule.for === "hours" ? "hours" : item.rule.for === "joining" ? "joining" : "fee",
  amount: item.amountNow ?? item.single, single: item.single, why: item.why,
});

type Tell = (finding: Omit<Finding, "id">, ...about: string[]) => void;

function householdsOf(input: FeeInput, from: Day, tell: Tell): Map<string, { household: Household; as: "adult" | "child" }> {
  const households = new Map((input.households ?? []).map((household) => [household.id, household]));
  const places = new Map<string, { household: Household; as: "adult" | "child" }>();
  const rows = [...(input.householdPeople ?? [])].sort((a, b) => compare(a.householdId, b.householdId));
  for (const row of rows) {
    const household = households.get(row.householdId);
    if (!household || (row.to && row.to < from)) continue;
    const other = places.get(row.personId);
    if (!other) places.set(row.personId, { household, as: row.as });
    else if (other.household !== household) tell({ kind: "two_households", level: "look", payerId: row.personId, householdId: other.household.id, text: household.id }, row.personId);
  }
  return places;
}

/** What is left of a line after its corrections. */
const standing = (charge: Charge): Cents => Math.max(0, charge.amount + (charge.corrected ?? 0));

/** Finds what was billed before: the same key, or the same fee of the same person for a part of the same time. */
function markBilled(items: Item[], input: FeeInput): void {
  const start = input.club.yearStartsMonth;
  const personOf = new Map(input.members.map((member) => [member.id, member.personId]));
  const byKey = new Map<string, Charge>();
  const byFee = new Map<string, { key: string; memberId: string; term: string; amount: Cents }[]>();
  const fee = (memberId: string, code: string): string => `${personOf.get(memberId) ?? `member ${memberId}`}\n${code}`;
  const note = (key: string, amount: Cents): void => {
    const read = readChargeKey(key);
    if (!read) return;
    const name = fee(read.memberId, read.code);
    const known = byFee.get(name);
    const row = { key, memberId: read.memberId, term: read.term, amount };
    if (known) known.push(row);
    else byFee.set(name, [row]);
  };
  for (const charge of input.charges ?? []) {
    if (charge.runId && charge.runId === input.run.id) continue;
    byKey.set(charge.key, charge);
    note(charge.key, standing(charge));
  }
  const rest = new Set(input.answers?.billRest ?? []);
  // Longer terms and earlier memberships first, so that what is held does not depend on the order of the input.
  const turns = [...items].sort((a, b) =>
    compare(a.member.joinedOn, b.member.joinedOn) || compare(a.span?.from ?? "", b.span?.from ?? "") || compare(b.span?.to ?? "", a.span?.to ?? "") || compare(a.key, b.key));
  for (const item of turns) {
    const same = byKey.get(item.key);
    if (same) {
      item.state = "billed";
      item.billed = standing(same);
      continue;
    }
    const others = (byFee.get(fee(item.member.id, item.code)) ?? []).filter((other) => termsOverlap(other.term, item.term, start));
    if (others.length > 0) {
      item.billed = sum(others.map((other) => other.amount));
      item.rest = Math.min(item.single, Math.max(0, item.full - item.billed));
      if (!rest.has(item.key)) {
        item.state = "held";
        item.heldWhy = others.some((other) => other.memberId === item.member.id) ? "part_billed" : "earlier_membership";
        item.heldKeys = others.map((other) => other.key);
        continue;
      }
      item.why.push({ step: "rest", full: item.full, billed: item.billed, keys: others.map((other) => other.key), amount: item.rest });
      item.single = item.rest;
    }
    note(item.key, item.single);
  }
}

function priceHouseholds(items: readonly Item[], input: FeeInput): { prices: HouseholdPrice[]; unknown: Household[] } {
  const start = input.club.yearStartsMonth;
  const scope = spanOf(input.run.term, start)!;
  const rules = new Map<string, FeeRule[][]>();
  for (const rows of rowsByCode(input.sheet.filter((rule) => rule.for === "household")).values()) {
    for (const code of new Set(rows.map((row) => row.replaces!))) rules.set(code, [...(rules.get(code) ?? []), rows]);
  }
  const codes = new Set(input.sheet.filter((rule) => rule.for === "household").map((rule) => rule.code));
  const proofs = groupBy(input.proofs, (proof) => proof.memberId);
  const exceptions = groupBy(input.exceptions, (one) => one.memberId);
  const prices: HouseholdPrice[] = [];
  const unknown = new Set<Household>();
  const groups = groupBy(items.filter((item) => item.household && item.rule.for !== "hours"), (item) => `${item.household!.id}\n${item.code}\n${item.term}`);
  for (const group of groups.values()) {
    const { household, code, term, span, rule: own } = group[0]!;
    const inForce = (rules.get(code) ?? []).flatMap((rows) => {
      const row = rowFor(rows, span ?? scope, scope);
      return row && row.replaces === code ? [row] : [];
    }).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || compare(a.code, b.code));
    const hand = !!household!.priceCode && !!household!.priceReason?.trim() && (!household!.priceUntil || household!.priceUntil >= group[0]!.day);
    if (hand && !codes.has(household!.priceCode!)) unknown.add(household!);
    if (inForce.length === 0 || !group.some((item) => item.state === "open")) continue;
    const times = new Map(group.map((item) => [item.member.id, item.time]));
    const done = bestPrice(
      household!, code, term,
      group.map((item): Place => ({
        memberId: item.member.id, payerId: item.payerId, as: item.as, kindId: item.member.kindId, age: item.age, proofs: proofs.get(item.member.id) ?? [],
        day: item.day, single: item.state === "open" ? item.single : 0, open: item.state === "open", billed: item.billed, beside: item.beside,
      })),
      inForce,
      (rule, covered) => partOf(rule.partYear, rule.every, span, covered.map((place) => times.get(place.memberId)!)),
      (rule) => rule.every === own.every,
      hand && inForce.some((rule) => rule.code === household!.priceCode),
      (memberId, rule) => byHand((exceptions.get(memberId) ?? []).filter((one) => one.code === rule.code), rule, term, group[0]!.day).exception,
    );
    if (done.unknown) unknown.add(household!);
    prices.push(done.price);
    for (const item of group) {
      const change = done.changes.get(item.member.id);
      if (!change) continue;
      item.amountNow = change.amount;
      item.why.push(...change.why);
    }
  }
  return { prices: prices.sort((a, b) => compare(a.householdId, b.householdId) || compare(a.code, b.code) || compare(a.term, b.term)), unknown: [...unknown] };
}
