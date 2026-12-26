import type { Cents } from "./money.ts";
import type { Day } from "./days.ts";

/** How often a fee falls due. `once` is for a joining fee or a single levy. */
export type Every = "year" | "half" | "quarter" | "month" | "once";

/** What somebody pays who is a member for a part of the term only. */
export type PartYear =
  /** the whole fee */
  | "full"
  /** for every calendar month begun */
  | "months"
  /** for every quarter begun */
  | "quarters"
  /** half of a year's fee for one half of the year */
  | "half_after_half"
  /** nothing in the year of joining, when that was in its second half */
  | "none_after_half";

export type FeeFor = "club" | "department" | "joining" | "hours" | "household";
export type ProofOf = "student" | "unemployed" | "other";

/**
 * A price inside a fee. For a single fee the ages and the proof decide. For a household price the numbers of people do;
 * there `ageTo` is the oldest child that still counts (17 when it is empty), and with a proof it is the oldest child that
 * counts with this proof.
 */
export interface FeeBand {
  ageFrom?: number | null;
  ageTo?: number | null;
  withProof?: ProofOf | null;
  /** What the club calls a price with a proof. */
  name?: string | null;
  peopleFrom?: number | null;
  peopleTo?: number | null;
  /** `adultsTo: 0` makes a price for the children alone: adults then pay beside it. */
  adultsFrom?: number | null;
  adultsTo?: number | null;
  /** `childrenTo: 0` makes a price for a couple: children then pay beside it. */
  childrenFrom?: number | null;
  childrenTo?: number | null;
  amount: Cents;
}

export interface FeeRule {
  id: string;
  /** Stays the same when next year's sheet is copied. */
  code: string;
  name: string;
  for: FeeFor;
  /** The fee this price stands in for: a household price for "base", but also "supporter" for "base". */
  replaces?: string | null;
  departmentId?: string | null;
  kindId?: string | null;
  every: Every;
  /** Holds when no band does. For hours: what one missing hour costs. */
  amount: Cents;
  minutesOwed?: number | null;
  partYear: PartYear;
  /** The day the age is taken: the first day of the term (or of joining), or the age reached in the club's year. */
  ageOn?: "start" | "year" | null;
  from: Day;
  to?: Day | null;
  position?: number | null;
  bands?: readonly FeeBand[] | null;
}

export interface Club {
  /** 1 to 12. Must not change once something has been billed: the terms are named by it. */
  yearStartsMonth: number;
  /** Who joined before this day pays no joining fee here. Empty: only the sheet's first day decides. */
  joiningFrom?: Day | null;
  /** From which difference to the last bill a bill is worth a look. 25 when empty. */
  oddPercent?: number | null;
}

export interface Kind { id: string; pays: boolean }
export interface Person { id: string; bornOn?: Day | null }
export interface Member { id: string; personId: string; kindId: string; payerId?: string | null; joinedOn: Day; leavesOn?: Day | null }
export interface DepartmentMember { memberId: string; departmentId: string; from: Day; to?: Day | null }
export interface Household {
  id: string;
  payerId?: string | null;
  /** A price set by hand: the code of a household price. */
  priceCode?: string | null;
  priceReason?: string | null;
  priceUntil?: Day | null;
}
export interface HouseholdPerson { householdId: string; personId: string; as: "adult" | "child"; to?: Day | null }
export interface Proof { memberId: string; what: ProofOf; validUntil: Day }
/** A price by hand. Without `code`: free of everything. Without `amount`: free of that fee. */
export interface Exception { id: string; memberId: string; code?: string | null; term?: string | null; until?: Day | null; amount?: Cents | null; reason: string }
/** Hours that have been confirmed. */
export interface HoursDone { memberId: string; day: Day; minutes: number; departmentId?: string | null }

/** A line that was billed before and still holds its key. */
export interface Charge {
  key: string;
  amount: Cents;
  /** The sum of the corrections to this line, with their sign. */
  corrected?: Cents | null;
  runId?: string | null;
  payerId?: string | null;
}

export interface Payer {
  personId: string;
  email: boolean;
  noMail?: string | null;
  /** The mandate that is active now. */
  mandate?: { lapsesOn?: Day | null } | null;
}

export interface Run {
  /** Charges of this run are not counted as billed: they are the ones being worked out again. */
  id?: string | null;
  /** `2027`, `2027-H1`, `2027-Q3` or `2027-04`. */
  term: string;
  dueOn: Day;
  /** False for a run of hours alone. */
  fees?: boolean;
  /** The term whose missing hours are billed in this run. */
  hours?: string | null;
  /** Bill these payers only. Prices are still worked out for whole households. */
  onlyPayers?: readonly string[] | null;
  /** Bill these fees only. */
  onlyCodes?: readonly string[] | null;
}

export interface Answers {
  /** Payers whose bill stays out of this run. */
  later?: readonly string[];
  /** Keys of lines that were billed for a part of the time already: bill what is left. */
  billRest?: readonly string[];
}

export interface FeeInput {
  club: Club;
  sheet: readonly FeeRule[];
  kinds: readonly Kind[];
  people: readonly Person[];
  members: readonly Member[];
  departments?: readonly DepartmentMember[];
  households?: readonly Household[];
  householdPeople?: readonly HouseholdPerson[];
  proofs?: readonly Proof[];
  exceptions?: readonly Exception[];
  hours?: readonly HoursDone[];
  /** Members who died: they are billed nothing, and whoever makes the run hears of it. */
  died?: readonly { memberId: string; day: Day | null }[];
  charges?: readonly Charge[];
  payers?: readonly Payer[];
  /** What each payer was billed last time. Leave out to compare nothing. */
  last?: ReadonlyMap<string, Cents>;
  run: Run;
  answers?: Answers;
}

/** Why a line is what it is, step by step. The screen puts it into words. */
export type Why =
  | { step: "rule"; ruleId: string; code: string; amount: Cents }
  | { step: "band"; ruleId: string; band: number; age?: number; proof?: ProofOf; validUntil?: Day; amount: Cents }
  | { step: "part"; how: PartYear; parts: number; of: number; from: Day; to: Day; amount: Cents }
  | { step: "hours"; owed: number; done: number; missing: number; perHour: Cents; amount: Cents }
  | { step: "by_hand"; exceptionId: string; reason: string; instead: Cents; amount: Cents }
  | { step: "rest"; full: Cents; billed: Cents; keys: readonly string[]; amount: Cents }
  | { step: "household"; householdId: string; ruleId: string; code: string; band: number; price: Cents; billed: Cents; singles: Cents; saved: Cents; members: readonly string[]; byHand?: string }
  | { step: "share"; of: Cents; mine: Cents; all: Cents; amount: Cents }
  | { step: "with"; memberId: string };

export interface Line {
  key: string;
  memberId: string;
  personId: string;
  ruleId: string;
  code: string;
  term: string;
  kind: "fee" | "joining" | "hours";
  amount: Cents;
  /** What the member alone would pay. */
  single: Cents;
  why: readonly Why[];
}

export interface Bill {
  payerId: string;
  way: "debit" | "transfer";
  lines: readonly Line[];
  total: Cents;
  /** The payer's last bill; missing when there is none. */
  last?: Cents;
}

/** Why a household price was not taken. */
export type NotTaken = "people" | "adults" | "children" | "rhythm" | "not_cheaper" | "other_price";
export interface HouseholdOption { ruleId: string; code: string; band: number; price: Cents; singles: Cents; members: readonly string[]; taken: boolean; why?: NotTaken }
/** The comparison behind the best price of one household for one fee and one term. */
export interface HouseholdPrice {
  householdId: string;
  code: string;
  term: string;
  /** The sum of the single prices of the lines that are open. */
  singles: Cents;
  /** What the household pays for them. */
  pays: Cents;
  /** What was billed for this fee and time before. */
  billed: Cents;
  byHand?: string;
  options: readonly HouseholdOption[];
}

export interface HoursResult { memberId: string; ruleId: string; code: string; term: string; owed: number; done: number; missing: number; amount: Cents }

export type HeldWhy = "no_payer" | "payer_died" | "part_billed" | "earlier_membership" | "later";
export interface Held { why: HeldWhy; payerId?: string; line: Line; keys?: readonly string[]; rest?: Cents }

export type FindingKind =
  | "no_payer" | "payer_died" | "part_billed" | "earlier_membership"
  | "no_birth_date" | "no_band" | "proof_ended" | "turned_18" | "turns_18"
  | "exception_without_reason" | "exception_without_fee" | "two_exceptions"
  | "two_households" | "household_price_unknown"
  | "nothing_to_pay" | "far_off_last" | "nothing_to_compare"
  | "payer_no_mail" | "payer_unreachable" | "mandate_ends" | "bill_too_long"
  | "joined" | "left" | "died";
/** `held`: something stays out until it is settled. `look`: to be settled or ticked. `note`: only told. */
export type FindingLevel = "held" | "look" | "note";
export interface Finding {
  /** The same thing has the same id in the next preview, so a tick can be kept. */
  id: string;
  kind: FindingKind;
  level: FindingLevel;
  payerId?: string;
  memberId?: string;
  householdId?: string;
  code?: string;
  term?: string;
  key?: string;
  day?: Day;
  text?: string;
  proof?: ProofOf;
  amount?: Cents;
  other?: Cents;
}

export interface SheetProblem {
  level: "error" | "warning";
  kind:
    | "code" | "amount" | "days" | "same_code_same_day" | "minutes_missing" | "minutes_odd" | "joining_not_once"
    | "department_missing" | "replaces_missing" | "replaces_unknown" | "replaces_chain" | "replaces_hours"
    | "other_rhythm" | "band_turned" | "ages_missing" | "two_prices_for_one_kind";
  ruleId: string;
  code: string;
  other?: string;
  age?: number;
}

export interface FeeResult {
  /** Errors in the sheet: nothing is worked out while there are any. */
  problems: readonly SheetProblem[];
  bills: readonly Bill[];
  /** Lines that belong to the run but stay out of it. */
  held: readonly Held[];
  /** Payers whose lines come to nothing: they get no bill, and no key is used. */
  nothing: readonly { payerId: string; lines: readonly Line[] }[];
  /** Keys of this run that were billed before. */
  already: readonly { memberId: string; key: string; amount: Cents; runId?: string }[];
  households: readonly HouseholdPrice[];
  hours: readonly HoursResult[];
  findings: readonly Finding[];
  totals: { payers: number; total: Cents; lines: number; debit: { payers: number; total: Cents }; transfer: { payers: number; total: Cents } };
}
