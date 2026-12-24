import { earlier, isDay, type Day } from "./days.ts";
import { isCents, MOST, type Cents } from "./money.ts";
import type { Span } from "./terms.ts";
import type { FeeBand, FeeRule, SheetProblem } from "./types.ts";

/** The code a fee is billed under: a price that stands in for a fee uses that fee's code. */
export const billedAs = (rule: FeeRule): string => rule.replaces || rule.code;

const CODE = /^[a-z0-9][a-z0-9_-]{0,19}$/;
const has = (value: number | null | undefined): value is number => value !== null && value !== undefined;
const both = (a: FeeRule, b: FeeRule): boolean => a.from <= (b.to || "9999-12-31") && b.from <= (a.to || "9999-12-31");

/** Looks a fee sheet through. With an error in it nothing is worked out; a warning is for the treasurer to read. */
export function checkSheet(sheet: readonly FeeRule[]): SheetProblem[] {
  const problems: SheetProblem[] = [];
  const byCode = new Map<string, FeeRule[]>();
  for (const rule of sheet) byCode.set(rule.code, [...(byCode.get(rule.code) ?? []), rule]);
  const days = new Set<string>();

  for (const rule of sheet) {
    const say = (level: SheetProblem["level"], kind: SheetProblem["kind"], more: Partial<SheetProblem> = {}): void => {
      problems.push({ level, kind, ruleId: rule.id, code: rule.code, ...more });
    };
    const bands = rule.bands ?? [];
    // Small letters only: two databases of three would take "Swim" and "swim" for the same key.
    if (!CODE.test(rule.code)) say("error", "code");
    if ([rule.amount, ...bands.map((band) => band.amount)].some((amount) => !isCents(amount) || amount < 0 || amount > MOST)) say("error", "amount");
    if (!isDay(rule.from) || (rule.to && (!isDay(rule.to) || rule.to < rule.from))) say("error", "days");
    if (days.has(`${rule.code}/${rule.from}`)) say("error", "same_code_same_day");
    days.add(`${rule.code}/${rule.from}`);
    if (rule.for === "department" && !rule.departmentId) say("error", "department_missing");
    if (rule.for === "joining" && rule.every !== "once") say("error", "joining_not_once");
    if (rule.for === "hours") {
      if (!has(rule.minutesOwed)) say("error", "minutes_missing");
      else if (!Number.isSafeInteger(rule.minutesOwed) || rule.minutesOwed < 0 || rule.minutesOwed > 600_000) say("error", "minutes_odd");
      if (rule.every === "once") say("error", "other_rhythm");
    }
    for (const band of bands) if (turned(band)) say("error", "band_turned");

    if (rule.for === "household" && !rule.replaces) say("error", "replaces_missing");
    if (rule.replaces) {
      const replaced = byCode.get(rule.replaces) ?? [];
      if (rule.replaces === rule.code || replaced.length === 0) say("error", "replaces_unknown", { other: rule.replaces });
      if (replaced.some((other) => other.replaces)) say("error", "replaces_chain", { other: rule.replaces });
      if (replaced.some((other) => other.for === "hours") !== (rule.for === "hours")) say("error", "replaces_hours", { other: rule.replaces });
      if (rule.for === "household" && replaced.some((other) => both(rule, other) && other.every !== rule.every)) say("warning", "other_rhythm", { other: rule.replaces });
    }
    if (rule.for !== "household" && rule.for !== "hours" && rule.amount === 0) {
      const gap = firstGap(bands);
      if (gap !== null) say("warning", "ages_missing", { age: gap });
    }
    // Two fees for two kinds of member without a link: who changes from one kind to the other would be billed both.
    if (rule.for === "club" && rule.kindId && rule.every !== "once") {
      const other = sheet.find((one) => one !== rule && one.for === "club" && one.kindId && one.kindId !== rule.kindId && billedAs(one) !== billedAs(rule) && one.every !== "once" && both(one, rule));
      if (other) say("warning", "two_prices_for_one_kind", { other: other.code });
    }
  }
  return problems;
}

const turned = (band: FeeBand): boolean =>
  ([[band.ageFrom, band.ageTo], [band.peopleFrom, band.peopleTo], [band.adultsFrom, band.adultsTo], [band.childrenFrom, band.childrenTo]] as const)
    .some(([from, to]) => has(from) && has(to) && from > to);

/** The first age between 0 and 99 that no band without a proof covers. */
function firstGap(bands: readonly FeeBand[]): number | null {
  const plain = bands.filter((band) => !band.withProof);
  if (plain.length === 0) return null;
  for (let age = 0; age < 100; age++) {
    if (!plain.some((band) => age >= (band.ageFrom ?? 0) && age <= (band.ageTo ?? 999))) return age;
  }
  return null;
}

/** The rows of each code, by their first day. */
export function rowsByCode(sheet: readonly FeeRule[]): Map<string, FeeRule[]> {
  const rows = new Map<string, FeeRule[]>();
  for (const rule of sheet) {
    const same = rows.get(rule.code);
    if (same) same.push(rule);
    else rows.set(rule.code, [rule]);
  }
  for (const same of rows.values()) same.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  return rows;
}

/** The row in force on a day. */
export function rowOn(rows: readonly FeeRule[], day: Day): FeeRule | undefined {
  let found: FeeRule | undefined;
  for (const row of rows) if (row.from <= day) found = row;
  return found && (!found.to || found.to >= day) ? found : undefined;
}

/** The row that prices a term in a run: the one in force when both have begun, else the first that starts before they end. */
export function rowFor(rows: readonly FeeRule[], term: Span, run: Span): FeeRule | undefined {
  const day = term.from > run.from ? term.from : run.from;
  const end = earlier(term.to, run.to);
  return rowOn(rows, day) ?? rows.find((row) => row.from > day && row.from <= end);
}

export interface Raise { percent: number; roundTo: Cents }

/**
 * Next year's sheet: a copy of the rows in force on the day before, with the same codes and new dates. The amounts may
 * be raised by a percentage and rounded, to full euros for instance. A levy is over and not copied. The rows come without
 * an id; they are new.
 */
export function nextSheet(sheet: readonly FeeRule[], from: Day, before: Day, raise?: Raise): Omit<FeeRule, "id">[] {
  const amount = (cents: Cents): Cents => {
    if (!raise) return cents;
    const hundredths = Math.round(raise.percent * 100);
    return Math.max(0, Math.floor((cents * (10_000 + hundredths) * 2 + 10_000 * raise.roundTo) / (20_000 * raise.roundTo)) * raise.roundTo);
  };
  return [...rowsByCode(sheet).values()].flatMap((rows) => {
    const row = rowOn(rows, before);
    if (!row || (row.every === "once" && (row.for === "club" || row.for === "department"))) return [];
    const { id: _id, ...rest } = row;
    return [{ ...rest, from, to: null, amount: amount(row.amount), bands: (row.bands ?? []).map((band) => ({ ...band, amount: amount(band.amount) })) }];
  });
}
