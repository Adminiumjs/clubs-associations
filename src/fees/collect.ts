import { earlier, later, type Day } from "./days.ts";
import { portion, type Cents } from "./money.ts";
import { billedAs, rowFor, rowOn, rowsByCode } from "./sheet.ts";
import { ageFor, byHand, dayOfAge, listed, partly, partOf, type Listed } from "./single.ts";
import { chargeKey, overlaps, spanOf, termsIn, type Span } from "./terms.ts";
import type { DepartmentMember, Exception, FeeInput, FeeRule, HoursDone, HoursResult, Member, Person, Proof, Why } from "./types.ts";

/** One fee of one member for one term, at the price the member alone would pay. */
export interface Want {
  member: Member;
  person: Person;
  rule: FeeRule;
  code: string;
  term: string;
  span: Span | null;
  time: Span;
  day: Day;
  age: number | undefined;
  key: string;
  single: Cents;
  /** The same for the whole term. */
  full: Cents;
  why: Why[];
  listed: Listed;
  beside: boolean;
  severalByHand: boolean;
}

const EVER = "9999-12-31";

export const groupBy = <T>(rows: readonly T[] | undefined, name: (row: T) => string): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const row of rows ?? []) {
    const key = name(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
};

interface Slot { rule: FeeRule; rows: readonly FeeRule[]; term: string; span: Span | null }

/** Every fee that everybody could owe in this run. */
export function collect(input: FeeInput): { wants: Want[]; hours: HoursResult[] } {
  const { club, run } = input;
  const start = club.yearStartsMonth;
  const scope = spanOf(run.term, start)!;
  const sheet = rowsByCode(input.sheet.filter((rule) => rule.for !== "household"));
  const asked = (rule: FeeRule): boolean => !run.onlyCodes || run.onlyCodes.includes(rule.code) || run.onlyCodes.includes(billedAs(rule));

  const slots: Slot[] = [];
  const hourSlots: Slot[] = [];
  const hourScope = run.hours ? spanOf(run.hours, start) : null;
  for (const rows of sheet.values()) {
    for (const rule of rows) {
      if (!asked(rule)) continue;
      const within = rule.for === "hours" ? hourScope : run.fees === false ? null : scope;
      if (!within) continue;
      if (rule.every === "once") {
        if (rule.for === "joining" || rowFor(rows, within, within) === rule) slots.push({ rule, rows, term: "once", span: null });
        continue;
      }
      for (const term of termsIn(rule.every, within, start)) {
        const span = spanOf(term, start)!;
        if (rowFor(rows, span, within) === rule) (rule.for === "hours" ? hourSlots : slots).push({ rule, rows, term, span });
      }
    }
  }
  // Hours done for a department count there first; what is left counts for the club.
  hourSlots.sort((a, b) => Number(!a.rule.departmentId) - Number(!b.rule.departmentId));

  const people = new Map(input.people.map((person) => [person.id, person]));
  const pays = new Map(input.kinds.map((kind) => [kind.id, kind.pays]));
  const departments = groupBy(input.departments, (row) => row.memberId);
  const proofs = groupBy(input.proofs, (row) => row.memberId);
  const exceptions = groupBy(input.exceptions, (row) => row.memberId);
  const done = groupBy(input.hours, (row) => row.memberId);
  const none: readonly never[] = [];
  const wants: Want[] = [];
  const hours: HoursResult[] = [];

  for (const member of input.members) {
    if (pays.get(member.kindId) === false) continue;
    const person = people.get(member.personId) ?? { id: member.personId };
    const active: Span = { from: member.joinedOn, to: member.leavesOn || EVER };
    if (active.to < active.from) continue;
    const mine = { departments: departments.get(member.id) ?? none, proofs: proofs.get(member.id) ?? none, exceptions: exceptions.get(member.id) ?? none };

    if (overlaps(active, scope)) {
      const found = slots.flatMap((slot) => {
        const time = timeOf(slot, member, active, mine.departments, scope, club.joiningFrom ?? null);
        return time ? [{ slot, time }] : [];
      });
      const replaced = new Set(found.flatMap(({ slot }) => (slot.rule.replaces ? [slot.rule.replaces] : [])));
      const own = new Map<string, Want>();
      for (const { slot, time } of found) {
        if (replaced.has(slot.rule.code)) continue;
        const want = price(slot, time, member, person, mine.proofs, mine.exceptions, start);
        const other = own.get(want.key);
        if (!other || want.single < other.single) own.set(want.key, want);
      }
      wants.push(...own.values());
    }

    if (hourScope && overlaps(active, hourScope)) {
      const mineSlots = hourSlots.flatMap((slot) => {
        const time = timeOf(slot, member, active, mine.departments, hourScope, null);
        return time ? [{ slot, time }] : [];
      });
      const replaced = new Set(mineSlots.flatMap(({ slot }) => (slot.rule.replaces ? [slot.rule.replaces] : [])));
      const left = (done.get(member.id) ?? []).map((row) => ({ ...row }));
      for (const { slot, time } of mineSlots) {
        if (replaced.has(slot.rule.code)) continue;
        const { want, result } = priceHours(slot, time, member, person, mine.proofs, mine.exceptions, left, start);
        if (result) hours.push(result);
        if (want) wants.push(want);
      }
    }
  }
  return { wants, hours };
}

/** The days a fee holds for a member, or nothing. */
function timeOf(slot: Slot, member: Member, active: Span, departments: readonly DepartmentMember[], scope: Span, joiningFrom: Day | null): Span | null {
  const { rule, rows, span } = slot;
  if (rule.kindId && rule.kindId !== member.kindId) return null;
  let time = active;
  if (rule.departmentId) {
    const places = departments.filter((row) => row.departmentId === rule.departmentId && row.from <= scope.to && (row.to || EVER) >= scope.from);
    if (places.length === 0) return null;
    time = {
      from: later(active.from, places.reduce((day, row) => earlier(day, row.from), EVER)),
      to: earlier(active.to, places.reduce((day, row) => later(day, row.to || EVER), "0000-01-01")),
    };
  }
  if (rule.for === "joining") {
    const day = time.from;
    if (day > scope.to || time.to < day || (joiningFrom && day < joiningFrom) || rowOn(rows, day) !== rule) return null;
    return { from: day, to: day };
  }
  const row: Span = { from: rule.from, to: rule.to || EVER };
  if (!span) time = { from: later(time.from, row.from), to: earlier(time.to, row.to) };
  else {
    // A fee that is new in the middle of the term counts from its own first day.
    const since = rowOn(rows, span.from) ? span.from : later(span.from, earlier(rule.from, span.to));
    time = { from: later(time.from, since), to: earlier(time.to, span.to) };
  }
  return time.from <= time.to && overlaps(time, scope) ? time : null;
}

function price(slot: Slot, time: Span, member: Member, person: Person, proofs: readonly Proof[], exceptions: readonly Exception[], start: number): Want {
  const { rule, term, span } = slot;
  const day = dayOfAge(span, time);
  const age = ageFor(rule, person.bornOn, day, start);
  const list = listed(rule, age, proofs, day);
  const why = [...list.why];
  let single = partly(rule, list.amount, span, [time], why);
  let full = list.amount;
  let beside = false;
  const { exception, several } = byHand(exceptions, rule, term, day);
  if (exception) {
    const amount = exception.amount ?? 0;
    why.push({ step: "by_hand", exceptionId: exception.id, reason: exception.reason, instead: single, amount });
    beside = amount > single;
    single = full = amount;
  }
  const code = billedAs(rule);
  return { member, person, rule, code, term, span, time, day, age, key: chargeKey(member.id, code, term), single, full, why, listed: list, beside, severalByHand: several };
}

function priceHours(
  slot: Slot, time: Span, member: Member, person: Person, proofs: readonly Proof[], exceptions: readonly Exception[], left: HoursDone[], start: number,
): { want?: Want; result?: HoursResult } {
  const { rule, term, span } = slot;
  const day = dayOfAge(span, time);
  const age = ageFor(rule, person.bornOn, day, start);
  const list = listed(rule, age, proofs, day);
  if (list.amount === 0) return {};
  const { parts, of } = partOf(rule.partYear, rule.every, span, [time]);
  const owed = Math.floor(((rule.minutesOwed ?? 0) * parts) / of);
  let open = owed;
  let did = 0;
  for (const row of left) {
    if (row.day < span!.from || row.day > span!.to || (rule.departmentId && row.departmentId !== rule.departmentId)) continue;
    did += row.minutes;
    const used = Math.min(open, row.minutes);
    open -= used;
    row.minutes -= used;
  }
  const code = billedAs(rule);
  const why = [...list.why];
  if (parts !== of) why.push({ step: "part", how: rule.partYear, parts, of, from: time.from, to: time.to, amount: list.amount });
  let single = portion(list.amount, open, 60);
  let full = portion(list.amount, Math.max(0, (rule.minutesOwed ?? 0) - (owed - open)), 60);
  why.push({ step: "hours", owed, done: did, missing: open, perHour: list.amount, amount: single });
  const { exception, several } = byHand(exceptions, rule, term, day);
  if (exception && open > 0) {
    const amount = exception.amount ?? 0;
    why.push({ step: "by_hand", exceptionId: exception.id, reason: exception.reason, instead: single, amount });
    single = full = amount;
  }
  const result: HoursResult = { memberId: member.id, ruleId: rule.id, code, term, owed, done: did, missing: open, amount: open > 0 ? single : 0 };
  if (open === 0) return { result };
  const listedHours: Listed = { ...list, noBand: false };
  return { result, want: { member, person, rule, code, term, span, time, day, age, key: chargeKey(member.id, code, term), single, full, why, listed: listedHours, beside: false, severalByHand: several } };
}
