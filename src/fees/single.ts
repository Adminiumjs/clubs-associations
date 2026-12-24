import { ageOn, earlier, later, monthOf, type Day } from "./days.ts";
import { portion, type Cents } from "./money.ts";
import { billedAs } from "./sheet.ts";
import { monthsOf, spanOf, termAt, type Span } from "./terms.ts";
import type { Every, Exception, FeeBand, FeeRule, PartYear, Proof, Why } from "./types.ts";

/** How much of a term somebody was there: `parts` of `of`. Several stretches of time count together. */
export function partOf(how: PartYear, every: Every, term: Span | null, times: readonly Span[]): { parts: number; of: number } {
  if (!term || how === "full") return { parts: 1, of: 1 };
  const length = monthsOf(every);
  if (how === "none_after_half") {
    const lateOnly = times.every((time) => monthOf(time.from) - monthOf(term.from) >= 6);
    return { parts: length === 12 && lateOnly ? 0 : 1, of: 1 };
  }
  const step = how === "months" ? 1 : how === "quarters" ? 3 : 6;
  if (step > length) return { parts: 1, of: 1 };
  const touched = new Set<number>();
  for (const time of times) {
    const last = Math.floor((monthOf(time.to) - monthOf(term.from)) / step);
    for (let at = Math.floor((monthOf(time.from) - monthOf(term.from)) / step); at <= last; at++) touched.add(at);
  }
  return { parts: touched.size, of: length / step };
}

/** The day that decides ages and proofs: the first day of the term, or the day of joining when that is later. */
export const dayOfAge = (term: Span | null, time: Span): Day => (term ? later(term.from, time.from) : time.from);

export function ageFor(rule: FeeRule, born: Day | null | undefined, day: Day, startMonth: number): number | undefined {
  if (!born) return undefined;
  return ageOn(born, rule.ageOn === "year" ? spanOf(termAt("year", day, startMonth), startMonth)!.to : day);
}

export const proofOn = (proofs: readonly Proof[], what: Proof["what"], day: Day): Proof | undefined =>
  proofs.filter((proof) => proof.what === what && proof.validUntil >= day).sort((a, b) => (a.validUntil < b.validUntil ? 1 : -1))[0];

const inAges = (band: FeeBand, age: number | undefined): boolean =>
  (band.ageFrom ?? null) === null && (band.ageTo ?? null) === null
    ? true
    : age !== undefined && age >= (band.ageFrom ?? 0) && age <= (band.ageTo ?? 999);

export interface Listed {
  amount: Cents;
  why: Why[];
  /** Ages decide, and none of them fits. */
  noBand: boolean;
  /** Ages decide, and the birthday is missing. */
  noBirthday: boolean;
  /** A proof that has run out would have given this price. */
  ended?: { proof: Proof; amount: Cents };
}

/** The price on the sheet for one member: the cheapest band that fits, else the fee's own amount. */
export function listed(rule: FeeRule, age: number | undefined, proofs: readonly Proof[], day: Day): Listed {
  const bands = rule.bands ?? [];
  const why: Why[] = [{ step: "rule", ruleId: rule.id, code: rule.code, amount: rule.amount }];
  let best: { band: number; amount: Cents; proof?: Proof } | undefined;
  let ended: Listed["ended"];
  bands.forEach((band, at) => {
    if (!inAges(band, age)) return;
    const proof = band.withProof ? proofOn(proofs, band.withProof, day) : undefined;
    if (band.withProof && !proof) {
      const old = proofs.filter((one) => one.what === band.withProof).sort((a, b) => (a.validUntil < b.validUntil ? 1 : -1))[0];
      if (old && (!ended || band.amount < ended.amount)) ended = { proof: old, amount: band.amount };
      return;
    }
    if (!best || band.amount < best.amount) best = { band: at, amount: band.amount, ...(proof ? { proof } : {}) };
  });
  const found = best as { band: number; amount: Cents; proof?: Proof } | undefined;
  if (found) {
    why.push({
      step: "band", ruleId: rule.id, band: found.band, amount: found.amount,
      ...(age === undefined ? {} : { age }),
      ...(found.proof ? { proof: found.proof.what, validUntil: found.proof.validUntil } : {}),
    });
  }
  const amount = found?.amount ?? rule.amount;
  const byAge = bands.some((band) => (band.ageFrom ?? null) !== null || (band.ageTo ?? null) !== null);
  return {
    amount, why,
    noBand: !found && byAge && age !== undefined && rule.amount === 0,
    noBirthday: byAge && age === undefined,
    ...(ended && ended.amount < amount ? { ended } : {}),
  };
}

export function partly(rule: FeeRule, amount: Cents, term: Span | null, times: readonly Span[], why: Why[]): Cents {
  const { parts, of } = partOf(rule.partYear, rule.every, term, times);
  if (parts === of) return amount;
  const part = portion(amount, parts, of);
  const from = times.reduce((day, time) => earlier(day, time.from), times[0]!.from);
  const to = times.reduce((day, time) => later(day, time.to), times[0]!.to);
  why.push({ step: "part", how: rule.partYear, parts, of, from, to, amount: part });
  return part;
}

/** The price by hand that fits best: for this fee and term before for this fee, before for the term, before for all. */
export function byHand(exceptions: readonly Exception[], rule: FeeRule, term: string, day: Day): { exception?: Exception; several: boolean } {
  const fits = exceptions
    .filter((one) => one.reason.trim() !== "" && (!one.code ? (one.amount ?? null) === null : one.code === rule.code || one.code === billedAs(rule)))
    .filter((one) => (!one.term || one.term === term) && (!one.until || one.until >= day))
    .map((one) => ({ one, rank: (one.code ? 2 : 0) + (one.term ? 1 : 0) }))
    .sort((a, b) => b.rank - a.rank || (a.one.amount ?? 0) - (b.one.amount ?? 0) || (a.one.id < b.one.id ? -1 : 1));
  const first = fits[0];
  if (!first) return { several: false };
  const second = fits[1];
  return { exception: first.one, several: second?.rank === first.rank && (second.one.amount ?? 0) !== (first.one.amount ?? 0) };
}
