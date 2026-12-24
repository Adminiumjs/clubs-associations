import { portion, share, sum, type Cents } from "./money.ts";
import { proofOn } from "./single.ts";
import type { Exception, FeeBand, FeeRule, Household, HouseholdOption, HouseholdPrice, NotTaken, Proof, Why } from "./types.ts";

/** One member's place in the price of a household for one fee and one term. */
export interface Place {
  memberId: string;
  payerId: string;
  as: "adult" | "child";
  kindId: string;
  age: number | undefined;
  proofs: readonly Proof[];
  day: string;
  /** What the member alone would pay now; only for open places. */
  single: Cents;
  open: boolean;
  /** What was billed for this fee and time before, with its corrections. */
  billed: Cents;
  /** A price by hand above the sheet: it stays beside any household price. */
  beside: boolean;
}

export interface Change { amount: Cents; why: Why[] }

interface Cover {
  rule: FeeRule;
  band: number;
  amount: Cents;
  price: Cents;
  covered: Place[];
  open: Place[];
  billed: Cents;
  pays: Cents;
  singles: Cents;
  why?: NotTaken;
}

const empty = (value: number | null | undefined): boolean => value === null || value === undefined;
const within = (count: number, from: number | null | undefined, to: number | null | undefined): boolean => count >= (from ?? 0) && count <= (to ?? Number.MAX_SAFE_INTEGER);

function counts(place: Place, band: FeeBand, rule: FeeRule): boolean {
  if (rule.kindId && rule.kindId !== place.kindId) return false;
  if (place.as === "adult") return band.adultsTo !== 0;
  if (band.childrenTo === 0) return false;
  if (place.age === undefined) return true;
  if (place.age < (band.ageFrom ?? 0)) return false;
  if (!band.withProof) return place.age <= (band.ageTo ?? 17);
  return place.age <= 17 || (place.age <= (band.ageTo ?? 999) && proofOn(place.proofs, band.withProof, place.day) !== undefined);
}

function misfit(covered: readonly Place[], band: FeeBand): NotTaken | undefined {
  const adults = covered.filter((place) => place.as === "adult").length;
  const children = covered.length - adults;
  const plain = [band.peopleFrom, band.peopleTo, band.adultsFrom, band.adultsTo, band.childrenFrom, band.childrenTo].every(empty);
  // A price that says nothing about people is for a family: a grown-up and a child.
  if (!within(adults, plain ? 1 : band.adultsFrom, band.adultsTo)) return "adults";
  if (!within(children, plain ? 1 : band.childrenFrom, band.childrenTo)) return "children";
  return within(covered.length, band.peopleFrom, band.peopleTo) && covered.length > 0 ? undefined : "people";
}

/**
 * The best price for one household, one fee and one term. Every household price that fits is held against the single
 * prices of the people it covers; the cheapest wins. Then it is shared among the payers. What was billed before counts:
 * who comes into a family later pays only what the household price leaves over.
 *
 * `places` come in the order of the bill: the first line of a payer carries their share, the others 0.
 */
export function bestPrice(
  household: Household,
  code: string,
  term: string,
  places: readonly Place[],
  rules: readonly FeeRule[],
  fraction: (rule: FeeRule, covered: readonly Place[]) => { parts: number; of: number },
  rightRhythm: (rule: FeeRule) => boolean,
  handPrice: boolean,
  /** A price agreed by hand for this household price, kept with one of its members. */
  agreed: (memberId: string, rule: FeeRule) => Exception | undefined,
): { price: HouseholdPrice; changes: Map<string, Change>; unknown: boolean } {
  const covers: Cover[] = [];
  const cover = (rule: FeeRule, at: number, band: FeeBand, all: boolean): Cover => {
    const covered = places.filter((place) => all || counts(place, band, rule));
    const { parts, of } = covered.length > 0 ? fraction(rule, covered) : { parts: 1, of: 1 };
    const price = portion(band.amount, parts, of);
    const open = covered.filter((place) => place.open && !place.beside);
    const billed = sum(covered.map((place) => place.billed));
    // A price agreed by hand was the whole price: whoever comes later is not asked for what it was short of the sheet.
    const settled = covered.some((place) => !place.open && agreed(place.memberId, rule) !== undefined);
    const why = rightRhythm(rule) ? (all ? undefined : misfit(covered, band)) : "rhythm";
    return { rule, band: at, amount: band.amount, price, covered, open, billed, pays: settled ? 0 : Math.max(0, price - billed), singles: sum(open.map((place) => place.single)), ...(why ? { why } : {}) };
  };
  for (const rule of rules) {
    const bands = rule.bands?.length ? rule.bands : [{ amount: rule.amount }];
    bands.forEach((band, at) => covers.push(cover(rule, at, band, false)));
  }
  const fitting = covers.filter((one) => !one.why && one.open.length > 0);
  let taken: Cover[] = [];
  const hand = handPrice ? household.priceCode : null;
  let unknown = false;
  if (hand) {
    const own = fitting.filter((one) => one.rule.code === hand).sort((a, b) => a.pays - b.pays)[0];
    const rule = rules.find((one) => one.code === hand);
    if (own) taken = [own];
    else if (rule && rightRhythm(rule) && (rule.bands ?? []).length <= 1) {
      const forced = cover(rule, 0, rule.bands?.[0] ?? { amount: rule.amount }, true);
      covers.push(forced);
      if (forced.open.length > 0) taken = [forced];
    } else unknown = rule === undefined || rightRhythm(rule);
  }
  if (taken.length === 0) {
    const saves = (one: Cover): Cents => one.singles - one.pays;
    let best = 0;
    fitting.forEach((one, at) => {
      if (saves(one) > best) [best, taken] = [saves(one), [one]];
      // A price for the couple and one for the children may stand side by side.
      for (const other of fitting.slice(at + 1)) {
        if (saves(one) > 0 && saves(other) > 0 && saves(one) + saves(other) > best && !one.covered.some((place) => other.covered.includes(place))) {
          [best, taken] = [saves(one) + saves(other), [one, other]];
        }
      }
    });
  }

  const changes = new Map<string, Change>();
  const byHand = hand && taken[0]?.rule.code === hand ? (household.priceReason ?? "") : undefined;
  for (const one of taken) {
    const payers = [...new Set(one.open.map((place) => place.payerId))];
    const first = household.payerId ? payers.indexOf(household.payerId) : -1;
    if (first > 0) payers.unshift(...payers.splice(first, 1));
    const theirs = payers.map((payer) => sum(one.open.filter((place) => place.payerId === payer).map((place) => place.single)));
    const shares = share(one.pays, one.singles > 0 ? theirs : payers.map((payer) => one.open.filter((place) => place.payerId === payer).length));
    payers.forEach((payer, at) => {
      const lines = one.open.filter((place) => place.payerId === payer);
      lines.forEach((place, line) => {
        if (line > 0) {
          changes.set(place.memberId, { amount: 0, why: [{ step: "with", memberId: lines[0]!.memberId }] });
          return;
        }
        const why: Why[] = [{
          step: "household", householdId: household.id, ruleId: one.rule.id, code: one.rule.code, band: one.band, price: one.price, billed: one.billed,
          singles: one.singles, saved: one.singles - one.pays, members: one.covered.map((other) => other.memberId), ...(byHand === undefined ? {} : { byHand }),
        }];
        if (payers.length > 1) why.push({ step: "share", of: one.pays, mine: theirs[at]!, all: one.singles, amount: shares[at]! });
        const own = lines.map((other) => agreed(other.memberId, one.rule)).find((found) => found !== undefined);
        const amount = own === undefined ? shares[at]! : (own.amount ?? 0);
        if (own !== undefined) why.push({ step: "by_hand", exceptionId: own.id, reason: own.reason, instead: shares[at]!, amount });
        changes.set(place.memberId, { amount, why });
      });
    });
  }

  const open = places.filter((place) => place.open);
  const options: HouseholdOption[] = covers.map((one) => {
    const isTaken = taken.includes(one);
    const why = isTaken ? undefined : (one.why ?? (one.open.length === 0 ? "people" : one.singles <= one.pays ? "not_cheaper" : "other_price"));
    return { ruleId: one.rule.id, code: one.rule.code, band: one.band, price: one.price, singles: one.singles, members: one.covered.map((place) => place.memberId), taken: isTaken, ...(why ? { why } : {}) };
  });
  return {
    price: {
      householdId: household.id, code, term, singles: sum(open.map((place) => place.single)),
      pays: sum(open.map((place) => changes.get(place.memberId)?.amount ?? place.single)),
      billed: sum(places.map((place) => place.billed)), options, ...(byHand === undefined ? {} : { byHand }),
    },
    changes, unknown,
  };
}
