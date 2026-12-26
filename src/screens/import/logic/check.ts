/**
 * The look at a list before anything is saved: what is wrong with which cell, what happens if nobody says anything, and what else
 * could be done. The same fault in forty rows is one fault with forty cases. Out of it comes the plan: exactly what will be saved.
 *
 * Nothing here asks the club anything: `there` is what was read of it before.
 */
import { checkIban } from "../../../sepa/index.ts";
import { plain, reference as cleanReference } from "../../../bank-list/text.ts";
import { addDays, daysBetween } from "../../../sepa/days.ts";
import { ageOn } from "../../../fees/index.ts";
import { wholeName } from "../../../lib/names.ts";
import { bareWords, crossesOut, lastComesFirst, secret, speaksOfHealth, ticksOf, western, yesNo, type FieldKey, type Mapping } from "./fields.ts";
import type { NewHome, NewMandate, NewMember, NewPerson, Open, Plan, Ref } from "./plan.ts";
import {
  isThree, thousandsIn, countsFrom1912, isMail, listIn, mayBeCutTwice, monthComesFirst, nameKey, paysAlone, readCountry, readDay, readGender, readMoney, readNumber, readPhone, readProof, saysNone, saysNothing, splitName, splitPlace, wasMember,
} from "./read.ts";
import type { Sheet } from "./sheet.ts";

// ── what is here already ─────────────────────────────────────────────────────
export interface Here { id: string; first: string; last: string; born: string | null; birthYear: number | null; number: number | null; mandate: boolean; home: string | null }
export interface There {
  people: readonly Here[];
  /** Addresses that open somebody's page. */
  signIns: ReadonlySet<string>;
  /** Who pays in each household. */
  homes: ReadonlyMap<string, string | null>;
  kinds: readonly string[];
  departments: readonly string[];
  references: ReadonlySet<string>;
  highest: number;
}
export const NOBODY: There = { people: [], signIns: new Set(), homes: new Map(), kinds: [], departments: [], references: new Set(), highest: 0 };

// ── what was answered ────────────────────────────────────────────────────────
export interface Answers {
  monthFirst?: boolean;
  /** "1.200" on this list: twelve hundred, or one twenty. */
  thousands?: boolean;
  /** When the accounts were last debited, for the rows that don't say; `none`: nobody knows. */
  used?: string;
  signed?: string;
  proofUntil?: string;
  homes?: "address" | "single";
  /** What a minus means where the sheet says how much is open. */
  minus?: "owes" | "credit";
  /** The same open sum in two rows of one person: one debt written twice, or two of them. */
  sumTwice?: "once" | "both";
  /** The open sums that stay out were seen: which ones, so that another list of them is asked about anew. */
  sumsOut?: string;
}
export interface Choices {
  map: Mapping;
  /** Cells put right: by line and field. */
  edits: Readonly<Record<string, string>>;
  /** What was chosen for a fault. */
  ways: Readonly<Record<string, string>>;
  answers: Answers;
}
export interface Words {
  /** The note on somebody the club owes money. */
  credit: (cents: number) => string;
  /** The kind of member where the list says none and the club has none. */
  member: string;
  /** What stands between two names. */
  comma?: string;
}
export interface Now { today: string; /** The first day of the club's year. */ yearStart: string; /** The club's money: a sum in another is not taken for it. */ currency?: string; words: Words }

// ── what is wrong ────────────────────────────────────────────────────────────
export type FaultKind =
  | "no_name" | "name_long" | "bad_born" | "twice" | "maybe_here" | "no_joined" | "bad_left" | "too_long"
  | "bad_mail" | "mail_shared" | "mail_taken"
  | "bad_number" | "number_twice" | "number_taken"
  | "new_department" | "new_kind" | "bad_tick" | "not_read"
  | "home_no_payer" | "child_alone" | "payer_unknown" | "two_payers" | "split_home"
  | "bad_fee" | "other_money" | "free" | "proof_health" | "proof_ended"
  | "bad_iban" | "no_iban" | "iban_country" | "two_accounts" | "mandate_old" | "bad_reference"
  | "bad_balance" | "credit";
export interface Case {
  /** The lines in the spreadsheet it is about; the first one is the one put right. */
  lines: number[];
  name: string;
  /** What the cell holds. */
  cell: string;
  /** Somebody or something the sentence names. */
  who?: string;
}
export interface Fault {
  id: string;
  kind: FaultKind;
  /** The cell that can be typed anew. */
  field: FieldKey | null;
  /** The value all of them share (the department nobody knows). */
  value: string;
  cases: Case[];
  /** What can be done, first what happens by itself. `is:` stands for one that is here (`Football`). */
  ways: string[];
  way: string;
  /** Somebody chose. */
  settled: boolean;
  /** The rows stay out of the import. */
  out: boolean;
}
export type QuestionKind = "month" | "thousands" | "used" | "signed" | "proofUntil" | "homes" | "minus" | "sumTwice" | "sumsOut";
export interface Question { kind: QuestionKind; n: number; answered: boolean; example: string }

export type Said = "email" | "phone" | "street" | "zip" | "town" | "number";
/** Why an open sum of the list is billed to nobody. */
export type WhyOut = "here" | "left" | "row" | "twice" | "unread" | "other" | "note" | "credit";
export interface SumOut { line: number; name: string; /** As the list writes it. */ text: string; cents: number | null; why: WhyOut }
export interface Checked {
  plan: Plan;
  faults: Fault[];
  questions: Question[];
  count: {
    rows: number;
    fine: number;
    look: number;
    /** Cannot be read. */
    out: number;
    here: number;
    left: number;
    /** Rows that say more of somebody who is on the list already. */
    merged: number;
    members: number;
    /** Who pays and is no member. */
    payers: number;
  };
  /** Every open sum of the list that no bill is made of. */
  sumsOut: SumOut[];
  /** Which member of the plan came from which line. */
  lineOf: number[];
  /** The sums of the old list by member of the plan, in cents; null where it says none. */
  fees: (number | null)[];
  /** Whoever is here already, by line, and what the list says of them, where it says anything. */
  here: { line: number; id: string; says: Partial<Record<Said, string>> }[];
}

const WAYS: Record<FaultKind, readonly string[]> = {
  no_name: ["out"], name_long: ["one_sign", "two_signs"], bad_born: ["out", "without"], twice: ["merge", "both"], maybe_here: ["same", "new"], no_joined: ["year", "today"], bad_left: ["stays"], too_long: ["cut"],
  bad_mail: ["without"], mail_shared: ["right"], mail_taken: ["right"],
  bad_number: ["new"], number_twice: ["new"], number_taken: ["new"],
  new_department: ["make", "leave"], new_kind: ["make"], bad_tick: ["is_out", "is_in"], not_read: ["empty"],
  home_no_payer: ["adult", "own"], child_alone: ["later"], payer_unknown: ["make", "self"], two_payers: ["each", "first"], split_home: ["split", "one"],
  bad_fee: ["sheet"], other_money: ["none"], free: ["free", "sheet"], proof_health: ["other", "none"], proof_ended: ["none"],
  bad_iban: ["transfer"], no_iban: ["transfer"], iban_country: ["transfer"], two_accounts: ["own"], mandate_old: ["transfer"], bad_reference: ["new"],
  bad_balance: ["none"], credit: ["note", "none"],
};
const FIELD: Partial<Record<FaultKind, FieldKey>> = {
  no_name: "last", bad_born: "born", no_joined: "joined", bad_left: "left", bad_mail: "email", mail_taken: "email", bad_number: "number", number_twice: "number", number_taken: "number",
  home_no_payer: "payer", child_alone: "payer", payer_unknown: "payer", bad_fee: "fee", free: "fee", credit: "balance", bad_iban: "iban", no_iban: "iban", iban_country: "iban", bad_reference: "reference", bad_balance: "balance",
};
/** Nobody has to look at these: they are told, and that is all. */
const ONLY_TOLD: readonly FaultKind[] = ["mail_taken", "new_department", "new_kind"];
/** One slip of the hand apart: "Schwimen" and "Schwimmen". */
function near(a: string, b: string): boolean {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let from = 0;
  while (a[from] !== undefined && a[from] === b[from]) from += 1;
  let [x, y] = [a.length, b.length];
  while (x > from && y > from && a[x - 1] === b[y - 1]) [x, y] = [x - 1, y - 1];
  const [left, right] = [a.slice(from, x), b.slice(from, y)];
  return left.length <= 1 && right.length <= 1 ? true : left.length === 2 && right === `${left[1]!}${left[0]!}`;
}

/** SEPA forgets a mandate that was not used for three years. */
const GOOD_FOR = 1_095;
/** Until the first debit can be collected a notice and the bank take their time. */
const UNTIL_FIRST = 30;
const NONE = "–";
/** Stands for a cell that speaks of health or holds a number of the state: there is something, and nobody is shown what. */
const HIDDEN = "•••";

interface Line {
  at: number;
  line: number;
  first: string;
  last: string;
  name: string;
  born: string | null;
  birthYear: number | null;
  out: boolean;
  /** Somebody who is here already. */
  here: string | null;
  /** The row this one says more about. */
  into: Line | null;
  person: number;
  member: number;
  home: Home | null;
  /** Said in the payer column; undefined: nothing. */
  payer: Ref | "self" | undefined;
}
/** "Nobody knows" is an answer too. */
export const UNKNOWN = "none";
const given = (answer: string | undefined): string | null => (answer === undefined || answer === UNKNOWN ? null : answer);
interface Home { key: string; lines: Line[]; payer: Ref | null }

/** The very sums somebody has seen: with another one among them it is another list. */
export const seenAs = (sums: readonly SumOut[]): string => sums.map((s) => `${String(s.line)}:${String(s.cents ?? s.text)}:${s.why}`).join(" ");

export function check(sheet: Sheet, choices: Choices, there: There, now: Now): Checked {
  const { map, edits, ways, answers } = choices;
  const { today, yearStart, words } = now;
  const latest = Number(today.slice(0, 4));
  const columnsOf = new Map<FieldKey, number[]>();
  map.forEach((field, c) => field !== null && columnsOf.set(field, [...(columnsOf.get(field) ?? []), c]));
  const has = (field: FieldKey): boolean => columnsOf.has(field);
  const NAMES: readonly FieldKey[] = ["first", "last", "name"];
  const SUMS: readonly FieldKey[] = ["fee", "balance"];
  /** Which column a cell is taken from: the first of its kind that says something. "–" and "unknown" say nothing. */
  const columnFor = (at: number, field: FieldKey): number | undefined => (columnsOf.get(field) ?? []).find((c) => {
    const text = sheet.rows[at]![c]!;
    return text !== "" && (NAMES.includes(field) || !(saysNothing(text) || (!SUMS.includes(field) && saysNone(text))));
  });
  const cell = (at: number, field: FieldKey): string => {
    const typed = edits[`${String(sheet.lines[at])}/${field}`];
    if (typed !== undefined) return typed.trim();
    const c = columnFor(at, field);
    if (c !== undefined) return sheet.rows[at]![c]!;
    const place = field === "zip" || field === "town" ? columnFor(at, "place") : undefined;
    return place === undefined ? "" : splitPlace(sheet.rows[at]![place]!)[field as "zip" | "town"];
  };

  // ── faults, one for many rows ──
  const faults = new Map<string, Fault>();
  const tell = (kind: FaultKind, row: Line | Line[], shown: string, more: { value?: string; who?: string; ways?: readonly string[]; field?: FieldKey } = {}): string => {
    const value = more.value ?? "";
    const id = more.field !== undefined ? `${kind}/${more.field}` : value === "" ? kind : `${kind}/${bareWords(value)}`;
    let fault = faults.get(id);
    if (fault === undefined) {
      const list = [...(more.ways ?? WAYS[kind])];
      const chosen = ways[id];
      const known = chosen !== undefined && (list.includes(chosen) || (kind === "no_joined" && /^\d{4}-\d\d-\d\d$/.test(chosen)));
      const way = known ? chosen : list[0]!;
      fault = { id, kind, field: more.field ?? FIELD[kind] ?? null, value, cases: [], ways: list, way, settled: known, out: way === "out" };
      faults.set(id, fault);
    }
    const lines = [row].flat();
    fault.cases.push({ lines: lines.map((l) => l.line), name: lines[0]!.name, cell: shown, ...(more.who === undefined ? {} : { who: more.who }) });
    return fault.way;
  };
  /** A cell with something in it that nobody understands: its place stays empty, and the page says so. */
  const read = <T,>(row: Line, field: FieldKey, text: string, got: T | null): T | null => {
    if (got === null && text !== "") tell("not_read", row, secret(text) ? HIDDEN : text.slice(0, 60), { field });
    return got;
  };
  /** One line of harmless text, cut where the club's column ends. */
  const short = (row: Line, text: string, most: number): string | null => {
    const clean = plain(text, 4_000);
    if (clean.length > most) tell("too_long", row, `${clean.slice(0, 40)}…`);
    return clean === "" ? null : plain(clean, most);
  };

  // ── days ──
  const DAYS = ["born", "joined", "left", "signed", "used", "proofUntil"] as const;
  const slashed = DAYS.filter(has).flatMap((field) => sheet.rows.map((_, at) => cell(at, field)));
  const said = monthComesFirst(slashed);
  const monthFirst = said ?? answers.monthFirst ?? null;
  const questions: Question[] = [];
  if (said === null) questions.push({ kind: "month", n: slashed.filter((x) => /^\d{1,2}\/\d{1,2}\/\d/.test(x)).length, answered: answers.monthFirst !== undefined, example: slashed.find((x) => /^\d{1,2}\/\d{1,2}\/\d/.test(x) && monthComesFirst([x]) === null) ?? "" });
  const daysAs = { monthFirst: monthFirst ?? false, republic: countsFrom1912(slashed) };
  /** `undefined`: there is no such day. While nobody has said which figure is the month, days are read the German way. */
  const dayOf = (text: string, before: number = latest): string | null | undefined => {
    if (text === "") return null;
    const got = readDay(text, daysAs, before);
    return "day" in got ? got.day : "month" in got ? `${got.month}-01` : "year" in got ? `${String(got.year)}-01-01` : undefined;
  };

  // ── who is on the list ──
  const lines: Line[] = sheet.rows.map((_, at) => {
    const line: Line = { at, line: sheet.lines[at]!, first: "", last: "", name: "", born: null, birthYear: null, out: false, here: null, into: null, person: -1, member: -1, home: null, payer: undefined };
    let whole = { first: cell(at, "first"), last: cell(at, "last") };
    if (has("name") && whole.last === "") {
      const text = cell(at, "name");
      line.name = plain(text, 160);
      const signs = mayBeCutTwice(text) && tell("name_long", line, text) === "two_signs" ? 2 : 1;
      const typed = edits[`${String(line.line)}/name`] !== undefined;
      whole = splitName(text, { lastFirst: !typed && lastComesFirst(sheet.heads[columnFor(at, "name") ?? -1] ?? ""), signs });
    }
    line.name = plain(wholeName(whole.first, whole.last), 160);
    line.first = short(line, whole.first, 80) ?? "";
    line.last = short(line, whole.last, 80) ?? "";
    // A company or a name of one word is a last name.
    if (line.last === "" && line.first !== "") [line.first, line.last] = ["", line.first];
    return line;
  });
  let left = 0;
  let merged = 0;
  const gone = new Set<Line>();
  for (const line of lines) {
    if (line.last === "") {
      tell("no_name", line, NONE);
      line.out = true;
      continue;
    }
    const born = cell(line.at, "born");
    if (born !== "") {
      const got = readDay(born, daysAs, latest);
      const [day, year] = "day" in got ? [got.day, Number(got.day.slice(0, 4))] : "month" in got ? [null, Number(got.month.slice(0, 4))] : "year" in got ? [null, got.year] : [null, null];
      if (year === null || year < 1900 || (day ?? `${String(year)}-01-01`) > today) {
        if (tell("bad_born", line, secret(born) ? HIDDEN : born) === "out") line.out = true;
      } else [line.born, line.birthYear] = [day, year];
    }
    if (line.out) continue;
    const last = dayOf(cell(line.at, "left"), latest + 5);
    // Whoever has left is no member any more: their details stay where they are.
    if (last != null ? last < today : wasMember(cell(line.at, "kind"))) {
      line.out = true;
      gone.add(line);
      left += 1;
    }
  }
  const age = (line: Line): number => (line.born !== null ? ageOn(line.born, today) : line.birthYear !== null ? latest - line.birthYear : 99);
  const child = (line: Line): boolean => age(line) < 18;
  const sameName = (first: string, last: string): string => `${nameKey(first)}/${nameKey(last)}`;

  // ── the same person twice, on the list or here ──
  const hereBy = new Map<string, Here[]>();
  for (const p of there.people) hereBy.set(sameName(p.first, p.last), [...(hereBy.get(sameName(p.first, p.last)) ?? []), p]);
  const named = new Map<string, Line[]>();
  for (const line of lines.filter((l) => !l.out)) {
    const key = sameName(line.first, line.last);
    const known = hereBy.get(key) ?? [];
    const number = readNumber(cell(line.at, "number"));
    const sure = known.find((p) => (line.born !== null && p.born === line.born) || (number !== null && p.number === number && (line.born === null || p.born === null)));
    const maybe = sure ?? known.find((p) => (line.birthYear === null || p.birthYear === null || (line.birthYear === p.birthYear && (line.born === null || p.born === null))));
    if (sure !== undefined || (maybe !== undefined && tell("maybe_here", line, line.birthYear === null ? NONE : cell(line.at, "born")) === "same")) {
      line.here = (sure ?? maybe)!.id;
      continue;
    }
    const twin = (named.get(key) ?? []).find((o) => o.birthYear === line.birthYear && o.born === line.born && (cell(o.at, "number") === cell(line.at, "number") || cell(line.at, "number") === "" || line.born !== null));
    if (twin !== undefined && tell("twice", [line, twin], line.born ?? NONE, { who: String(twin.line) }) === "merge") {
      line.into = twin;
      merged += 1;
    } else named.set(key, [...(named.get(key) ?? []), line]);
  }
  /** What a row says, or the row that says more about the same person. */
  const more = new Map<Line, Line[]>();
  for (const line of lines) if (line.into !== null) more.set(line.into, [...(more.get(line.into) ?? []), line]);
  const of = (line: Line, field: FieldKey): string => [line, ...(more.get(line) ?? [])].map((l) => cell(l.at, field)).find((x) => x !== "") ?? "";
  const people = lines.filter((l) => !l.out && l.into === null);
  const fresh = people.filter((l) => l.here === null);

  const plan: Plan = { kinds: [], departments: [], people: [], members: [], homes: [], mandates: [], open: [] };

  // ── numbers ──
  const taken = new Set(there.people.flatMap((p) => (p.number === null ? [] : [p.number])));
  const numbers = new Map<Line, number>();
  for (const line of fresh) {
    const text = of(line, "number");
    const n = readNumber(text);
    if (text === "") continue;
    if (n === null) tell("bad_number", line, text);
    else if (taken.has(n)) tell(there.people.some((p) => p.number === n) ? "number_taken" : "number_twice", line, text);
    else {
      taken.add(n);
      numbers.set(line, n);
    }
  }
  let next = Math.max(there.highest, 0, ...taken);
  for (const line of fresh) if (!numbers.has(line)) numbers.set(line, (next += 1));

  // ── kinds and departments ──
  const kindNames = new Map(there.kinds.map((name) => [bareWords(name), name]));
  const departmentNames = new Map(there.departments.map((name) => [bareWords(name), name]));
  /** How often the list writes each name, so that a slip in one row is told from a department of its own. */
  const written = (names: readonly string[]): Map<string, { name: string; n: number }> => {
    const out = new Map<string, { name: string; n: number }>();
    for (const name of names) if (bareWords(name) !== "") out.set(bareWords(name), { name: out.get(bareWords(name))?.name ?? plain(name, 60), n: (out.get(bareWords(name))?.n ?? 0) + 1 });
    return out;
  };
  const slips = new Set<string>();
  const oneOf = (kind: "new_department" | "new_kind", names: Map<string, string>, all: Map<string, { name: string; n: number }>, made: string[], line: Line, text: string): string | null => {
    const name = plain(text, 60);
    const key = bareWords(name);
    if (key === "") return null;
    if (names.has(key)) return key;
    const meant = [...names.keys(), ...[...all].filter(([, x]) => x.n > (all.get(key)?.n ?? 0) * 2).map(([k]) => k)].find((k) => k !== key && near(k, key));
    if (meant !== undefined) slips.add(`${kind}/${key}`);
    const known = [...new Set([...names.keys(), ...(meant === undefined ? [] : [meant])])].sort((a, b) => Number(b === meant) - Number(a === meant)).map((k) => `is:${k}`);
    const way = tell(kind, line, name, { value: name, ways: meant === undefined ? [...WAYS[kind], ...known] : [known[0]!, ...WAYS[kind], ...known.slice(1)] });
    if (way.startsWith("is:")) {
      const is = way.slice(3);
      if (!names.has(is) && !made.some((m) => bareWords(m) === is)) made.push(all.get(is)!.name);
      return is;
    }
    if (way === "leave") return null;
    if (!made.some((m) => bareWords(m) === key)) made.push(name);
    return key;
  };
  const kindsSaid = written(fresh.map((line) => of(line, "kind")).filter((text) => !wasMember(text)));
  const kindOf = (line: Line): string => { const text = of(line, "kind"); return wasMember(text) ? "" : text; };
  const usual = [...kindNames.keys()][0] ?? bareWords(words.member);
  const departmentColumns = columnsOf.get("department") ?? [];
  const ticks = new Map(departmentColumns.map((c) => [c, ticksOf(sheet.heads[c]!, sheet.rows.map((r) => r[c]!))]));
  /** What is no yes and no no: said, and not taken for either. */
  const unclear = new Map<string, boolean>();
  for (const line of fresh.flatMap((l) => [l, ...(more.get(l) ?? [])])) {
    if (edits[`${String(line.line)}/department`] !== undefined) continue;
    for (const [c, tick] of ticks) {
      const text = sheet.rows[line.at]![c]!;
      if (tick !== null && !saysNothing(text) && yesNo(text, tick.crossed) === null) unclear.set(`${String(line.line)}/${String(c)}`, tell("bad_tick", line, secret(text) ? HIDDEN : text.slice(0, 60), { value: tick.name }) === "is_in");
    }
  }
  const departmentsOf = (line: Line): string[] => {
    const typed = edits[`${String(line.line)}/department`];
    if (typed !== undefined) return listIn(typed);
    return departmentColumns.flatMap((c) => {
      const text = sheet.rows[line.at]![c]!;
      const tick = ticks.get(c) ?? null;
      if (tick === null) return yesNo(text) === false || saysNothing(text) ? [] : listIn(text);
      // A cross stands for the heading it is under; a "no" for nothing.
      const said = saysNothing(text) ? false : yesNo(text, tick.crossed);
      return (said ?? unclear.get(`${String(line.line)}/${String(c)}`) ?? false) ? [tick.name] : [];
    });
  };

  const departmentsSaid = written(fresh.flatMap((line) => [line, ...(more.get(line) ?? [])].flatMap(departmentsOf)));

  // ── people ──
  const personOf = (line: Line): NewPerson => {
    const [street, house] = [of(line, "street"), of(line, "house")];
    return {
      first: line.first === "" ? null : line.first, last: line.last, born: line.born, birthYear: line.birthYear, gender: readGender(of(line, "gender")),
      email: null, signIn: null, phone: readPhone(of(line, "phone")) || null,
      street: short(line, house === "" || street.endsWith(house) ? street : `${street} ${house}`, 120), zip: short(line, western(of(line, "zip")), 12), town: short(line, of(line, "town"), 80), country: readCountry(of(line, "country")), note: null,
    };
  };
  for (const line of fresh) {
    line.person = plan.people.length;
    const person = personOf(line);
    plan.people.push(person);
    for (const [field, got] of [["gender", person.gender], ["country", person.country], ["phone", person.phone]] as const) read(line, field, of(line, field), got);
  }
  const refOf = (line: Line): Ref => line.here ?? line.person;

  // ── who pays: said in the list ──
  const byName = new Map<string, Line>();
  const byNumber = new Map<number, Line>();
  for (const line of people) {
    for (const key of [`${line.first} ${line.last}`, `${line.last} ${line.first}`].map(nameKey)) if (!byName.has(key)) byName.set(key, line);
    const n = readNumber(of(line, "number"));
    if (n !== null && !byNumber.has(n)) byNumber.set(n, line);
  }
  const hereNamed = new Map(there.people.flatMap((p) => [`${p.first} ${p.last}`, `${p.last} ${p.first}`].map((name) => [nameKey(name), p.id] as const)));
  const outside = new Map<string, number>();
  /** Somebody who pays and is on no row: a grandmother, or a parent who is no member. They live where the one lives they pay for. */
  const payerNamed = (name: string, line: Line): Ref | null => {
    const key = nameKey(name);
    if (key === "") return null;
    const known = byName.get(key);
    if (known !== undefined) return refOf(known);
    const here = hereNamed.get(key);
    if (here !== undefined) return here;
    const made = outside.get(key);
    if (made !== undefined) return made;
    const { first, last } = splitName(plain(name, 160));
    if (last === "") return null;
    const { street, zip, town, country } = personOf(line);
    outside.set(key, plan.people.length);
    plan.people.push({ first: first.slice(0, 80) || null, last: last.slice(0, 80), born: null, birthYear: null, gender: null, email: null, signIn: null, phone: null, street, zip, town, country, note: null });
    return plan.people.length - 1;
  };
  const payerCrossed = crossesOut(people.map((l) => of(l, "payer")));
  for (const line of people) {
    const text = of(line, "payer");
    if (text === "") continue;
    const answer = yesNo(text, payerCrossed);
    const n = /^\D{0,4}\d+\D?$/u.test(western(text)) ? readNumber(text) : null;
    if (n !== null && byNumber.has(n)) line.payer = byNumber.get(n) === line ? "self" : refOf(byNumber.get(n)!);
    else if (answer === true || paysAlone(text)) line.payer = "self";
    else if (answer === false) continue;
    else {
      const key = nameKey(text);
      const known = byName.get(key);
      if (known !== undefined) line.payer = known === line ? "self" : refOf(known);
      else if (hereNamed.has(key)) line.payer = hereNamed.get(key)!;
      else {
        const whole = n === null && (key.includes(" ") || /^\p{Script=Han}{2,}$/u.test(key));
        const way = tell("payer_unknown", line, text, whole ? {} : { ways: ["self"], value: "?" });
        line.payer = way === "make" ? (payerNamed(text, line) ?? "self") : child(line) ? undefined : "self";
      }
    }
  }

  // ── households ──
  const homes: Home[] = [];
  const addressOf = (line: Line): string => bareWords(`${of(line, "street")} ${of(line, "house")} ${of(line, "zip")} ${of(line, "town")}`);
  const intoHomes = (key: string, list: Line[]): void => {
    const home: Home = { key, lines: list, payer: null };
    homes.push(home);
    for (const line of list) line.home = home;
  };
  const asksForHomes = !has("household") || people.every((l) => of(l, "household") === "");
  if (!asksForHomes) {
    const groups = new Map<string, Line[]>();
    for (const line of people) {
      const key = bareWords(western(of(line, "household")));
      if (key !== "") groups.set(key, [...(groups.get(key) ?? []), line]);
    }
    for (const [key, list] of groups) {
      const addresses = [...new Set(list.map(addressOf).filter((a) => a !== ""))];
      // Named by a last name alone: two families called Müller are two households when they live at two addresses, each with somebody grown up.
      const parts = /\d/.test(key) || addresses.length < 2 ? [list] : addresses.map((a) => list.filter((l) => addressOf(l) === a || (addressOf(l) === "" && a === addresses[0])));
      if (parts.length > 1 && parts.every((p) => p.some((l) => !child(l))) && tell("split_home", list, of(list[0]!, "household"), { who: String(parts.length) }) === "split") parts.forEach((p, i) => intoHomes(`${key} ${String(i)}`, p));
      else intoHomes(key, list);
    }
  } else {
    // Who lives at one address and shares a last name, a mail address or an account.
    const at = new Map<string, Line[]>();
    for (const line of people) if (of(line, "street") !== "") at.set(addressOf(line), [...(at.get(addressOf(line)) ?? []), line]);
    const traces = (l: Line) => [...bareWords(l.last).split(" ").filter((w, _, all) => w.length > 2 || all.length === 1).map((w) => `n/${w}`), `m/${of(l, "email").toLowerCase()}`, `i/${of(l, "iban").replace(/\s/g, "")}`].filter((x) => x.length > 2);
    const found: [string, Line[]][] = [];
    for (const [address, list] of at) {
      let groups: { traces: Set<string>; lines: Line[] }[] = [];
      for (const line of list) {
        const mine = traces(line);
        const near = groups.filter((g) => mine.some((x) => g.traces.has(x)));
        groups = [...groups.filter((g) => !near.includes(g)), { traces: new Set([...near.flatMap((g) => [...g.traces]), ...mine]), lines: [...near.flatMap((g) => g.lines), line] }];
      }
      groups.filter((g) => g.lines.length > 1).forEach((g, i) => found.push([`${address} ${String(i)}`, g.lines.sort((a, b) => a.at - b.at)]));
    }
    if (found.length > 0) questions.push({ kind: "homes", n: found.length, answered: answers.homes !== undefined, example: "" });
    if (answers.homes === "address") for (const [key, list] of found) intoHomes(key, list);
  }

  // ── accounts, before it is settled who pays: an account says who does ──
  const accounts = new Map<Line, { iban: string; last4: string }>();
  for (const line of people) {
    const text = of(line, "iban");
    if (text === "") continue;
    const got = checkIban(western(text));
    if (got.ok) accounts.set(line, { iban: got.iban, last4: got.last4 });
    else if (got.fault === "country") tell("iban_country", line, `${text.replace(/\s/g, "").slice(0, 2)} … ${text.trim().slice(-4)}`);
    // "123456789/0800": a number of the country's own, and no IBAN that somebody mistyped.
    else if (/^[\d\s/.-]*\d{4}[\d\s/.-]*$/.test(western(text))) tell("no_iban", line, `… ${western(text).trim().slice(-4)}`);
    else tell("bad_iban", line, text.slice(0, 42), { who: got.fault });
  }

  // ── who pays: worked out ──
  for (const home of homes) {
    const marked = home.lines.filter((l) => l.payer === "self");
    const named = home.lines.filter((l) => l.payer !== undefined && l.payer !== "self").map((l) => l.payer as Ref);
    if (marked.length > 0) {
      home.payer = refOf(marked[0]!);
      if (marked.length > 1 && tell("two_payers", marked, marked.map((l) => l.name).join(words.comma ?? ", ")) === "first") for (const l of marked) l.payer = undefined;
    } else if (named.length > 0) {
      const often = [...new Set(named)].map((ref) => [named.filter((x) => x === ref).length, ref] as const).sort((a, b) => b[0] - a[0]);
      home.payer = often[0]![1];
    }
    // Whoever is here already with a household: it has its payer.
    const known = home.lines.map((l) => there.people.find((p) => p.id === l.here)?.home ?? null).find((h) => h !== null);
    if (home.payer === null && known != null) home.payer = there.homes.get(known) ?? null;
    if (home.payer !== null) continue;
    const grown = home.lines.filter((l) => !child(l));
    const withAccount = grown.filter((l) => accounts.has(l));
    const holder = home.lines.filter((l) => accounts.has(l) && of(l, "holder") !== "").map((l) => [of(l, "holder"), l] as const)[0];
    if (withAccount.length > 0) home.payer = refOf(withAccount[0]!);
    else if (holder !== undefined && !(grown.length === 1 && nameKey(holder[0]).includes(nameKey(grown[0]!.last)) && nameKey(holder[0]).includes(nameKey(grown[0]!.first)))) home.payer = payerNamed(...holder);
    else if (grown.length === 0) tell("child_alone", home.lines, NONE);
    else if ((!has("payer") || home.lines.length === 1) && grown.length === 1) home.payer = refOf(grown[0]!);
    else if (tell("home_no_payer", [home.lines.find(child) ?? home.lines[0]!, ...home.lines.filter((l) => l !== (home.lines.find(child) ?? home.lines[0]))], NONE, { who: grown[0]!.name }) === "adult") home.payer = refOf(grown[0]!);
    else {
      // Each for themselves, and the first of them for the children.
      home.payer = refOf(grown[0]!);
      for (const l of grown.slice(1)) l.payer = "self";
    }
  }
  for (const line of people) {
    if (line.home !== null || line.payer !== undefined || !child(line)) continue;
    const holder = of(line, "holder");
    if (accounts.has(line) && holder !== "" && nameKey(holder) !== nameKey(line.name)) line.payer = payerNamed(holder, line) ?? undefined;
    else tell("child_alone", line, NONE);
  }
  /** A day the list need not say: one that is none is told, and stands for nothing. */
  const dayIn = (line: Line, field: FieldKey, before?: number): string | null => { const text = of(line, field); return read(line, field, text, dayOf(text, before) ?? null); };
  /** Who pays for somebody: null for a child nobody pays for yet. */
  const payerFor = (line: Line): Ref | null => (line.payer === "self" ? refOf(line) : (line.payer ?? line.home?.payer ?? (child(line) ? null : refOf(line))));

  // ── mail: one address opens one person's page ──
  const mails = new Map<string, Line[]>();
  for (const line of fresh) {
    const text = of(line, "email").replace(/^mailto:/i, "").toLowerCase();
    if (text === "") continue;
    const first = text.split(/[\s,;]+/)[0]!;
    if (!isMail(first)) {
      tell("bad_mail", line, text.slice(0, 60));
      continue;
    }
    plan.people[line.person]!.email = first;
    mails.set(first, [...(mails.get(first) ?? []), line]);
  }
  for (const [mail, list] of mails) {
    const payer = list.map(payerFor).find((ref) => typeof ref === "number" && list.some((l) => l.person === ref));
    // A child's row with the parent's address, and the parent is on no row: the address is theirs.
    const parent = list.every(child) ? list.map(payerFor).find((ref): ref is number => typeof ref === "number" && ref >= fresh.length) : undefined;
    if (parent !== undefined && plan.people[parent]!.email === null && !there.signIns.has(mail)) {
      Object.assign(plan.people[parent]!, { email: mail, signIn: mail });
      continue;
    }
    const owner = list.find((l) => l.person === payer) ?? list.find((l) => !child(l)) ?? list[0]!;
    if (there.signIns.has(mail)) tell("mail_taken", list, mail);
    else {
      plan.people[owner.person]!.signIn = mail;
      if (list.length > 1) tell("mail_shared", [owner, ...list.filter((l) => l !== owner)], mail, { who: owner.first || owner.last });
    }
  }

  // ── members ──
  const amounts = (["fee", "balance"] as const).filter(has).flatMap((field) => sheet.rows.map((_, at) => cell(at, field)));
  const grouped = thousandsIn(amounts);
  // While nobody has said it, they are read as thousands: the greater sum is the one that is noticed.
  const thousands = grouped ?? answers.thousands ?? true;
  if (grouped === null) questions.push({ kind: "thousands", n: amounts.filter(isThree).length, answered: answers.thousands !== undefined, example: amounts.find(isThree) ?? "" });
  /** A sum in cents; "other" where its mark is of another money than the club's. */
  const moneyOf = (line: Line, field: "fee" | "balance", text: string): number | "other" | null => {
    const got = readMoney(text, thousands);
    if (got === null || got.cents === 0 || got.marks === null || now.currency === undefined || got.marks.includes(now.currency)) return got?.cents ?? null;
    tell("other_money", line, text.slice(0, 60), { field });
    return "other";
  };
  const fees: Checked["fees"] = [];
  const lineOf: number[] = [];
  let noProofDay = 0;
  for (const line of fresh) {
    const both = [line, ...(more.get(line) ?? [])];
    const kind = oneOf("new_kind", kindNames, kindsSaid, plan.kinds, line, kindOf(line)) ?? usual;
    if (kind === usual && kindNames.size === 0 && !plan.kinds.some((k) => bareWords(k) === usual)) plan.kinds.push(words.member);
    const list = [...new Set(both.flatMap(departmentsOf).map((name) => oneOf("new_department", departmentNames, departmentsSaid, plan.departments, line, name)).filter((x) => x !== null))];
    const since = of(line, "joined");
    let joined = dayOf(since, latest + 1) ?? null;
    if (joined === null) {
      const way = tell("no_joined", line, since === "" ? NONE : since);
      joined = way === "year" ? yearStart : way === "today" ? today : way;
    }
    const end = of(line, "left");
    const leaves = dayOf(end, latest + 5);
    if (leaves === undefined) tell("bad_left", line, end);

    const reason = of(line, "proof");
    let what = readProof(reason);
    if (what !== null && speaksOfHealth(reason)) what = tell("proof_health", line, NONE) === "other" ? "other" : null;
    let proof: NewMember["proof"] = null;
    if (what !== null) {
      const until = dayIn(line, "proofUntil", latest + 10) ?? given(answers.proofUntil);
      if (until === null) noProofDay += answers.proofUntil === UNKNOWN ? 0 : 1;
      else if (until < today) tell("proof_ended", line, of(line, "proofUntil") || until);
      else {
        // Its reminder is a mail of its own, a month before: never one that goes out because of the import.
        const [month, soon] = [addDays(until, -30), addDays(today, 14)];
        proof = { what, until, remind: month > soon ? month : until > soon ? soon : addDays(today, 1) > until ? addDays(today, 1) : until };
      }
    }
    const sums = both.map((l) => cell(l.at, "fee")).filter((x) => x !== "");
    const cents = sums.map((text) => {
      const got = moneyOf(line, "fee", text);
      if (got === null) tell("bad_fee", line, text.slice(0, 60));
      return got === "other" ? null : got;
    });
    // Two rows of one person with the same sum say it twice.
    const fee = sums.length === 0 || cents.includes(null) ? null : [...new Set(cents as number[])].reduce((a, b) => a + b, 0);
    const payer = payerFor(line);
    line.member = plan.members.length;
    plan.members.push({ person: line.person, number: numbers.get(line)!, kind, departments: list, joined, leaves: leaves ?? null, payer: payer !== null && payer !== (line.home?.payer ?? refOf(line)) ? payer : null, proof, free: false });
    fees.push(fee);
    lineOf.push(line.line);
  }
  // Nothing to pay. A family's sum may stand on one row and a 0 on the others: free is only who pays for nobody with a sum.
  const billed = new Map<Ref, number>();
  const payerAt = fresh.map((line) => payerFor(line) ?? line.person);
  fees.forEach((fee, i) => billed.set(payerAt[i]!, (billed.get(payerAt[i]!) ?? 0) + (fee ?? 1)));
  fresh.forEach((line, i) => {
    if (fees[i] === 0 && billed.get(payerAt[i]!) === 0) plan.members[i]!.free = tell("free", line, of(line, "fee")) === "free";
  });
  if (noProofDay > 0) questions.push({ kind: "proofUntil", n: noProofDay, answered: false, example: "" });
  else if (answers.proofUntil !== undefined) questions.push({ kind: "proofUntil", n: 0, answered: true, example: "" });

  for (const home of homes) {
    const known = home.lines.map((l) => there.people.find((p) => p.id === l.here)?.home ?? null).find((h) => h !== null) ?? null;
    const joins = home.lines.filter((l) => known === null || l.here === null);
    // One person alone who pays for themselves needs no household.
    if (joins.length === 0 || (known === null && home.lines.length === 1 && home.payer === refOf(home.lines[0]!))) continue;
    const payer = home.lines.find((l) => refOf(l) === home.payer);
    const made: NewHome = { name: ((payer ?? home.lines[0]!).last || home.key).slice(0, 80), there: known, payer: home.payer, people: joins.map((l) => ({ person: refOf(l), as: child(l) ? "child" : "adult" })) };
    plan.homes.push(made);
  }

  // ── mandates ──
  const mandates = new Map<Ref, { line: Line; own: boolean; made: NewMandate }>();
  const references = new Set([...there.references].map((r) => r.toUpperCase()));
  let [noUsed, noSigned] = [0, 0];
  for (const [line, account] of accounts) {
    const payer = payerFor(line);
    if (payer === null || (typeof payer === "string" && there.people.find((p) => p.id === payer)?.mandate === true)) continue;
    const before = mandates.get(payer);
    const own = payer === refOf(line);
    if (before !== undefined && (before.made.iban === account.iban || !own || before.own)) {
      if (before.made.iban !== account.iban) tell("two_accounts", line, `… ${account.last4}`, { who: before.made.last4 });
      continue;
    }
    if (before !== undefined && before.made.iban !== account.iban) tell("two_accounts", before.line, `… ${before.made.last4}`, { who: account.last4 });
    const lastly = dayIn(line, "used");
    const onPaper = dayIn(line, "signed");
    if (lastly === null) noUsed += 1;
    if (onPaper === null) noSigned += 1;
    const used = lastly ?? given(answers.used);
    const signed = onPaper ?? given(answers.signed);
    const since = [used, signed].filter((x) => x !== null && x <= today).sort().at(-1) ?? null;
    // Whether an old one is still good hangs on the last debit: until that is answered nobody is told it ended.
    if (lastly === null && answers.used === undefined) continue;
    if (since !== null && daysBetween(since, today) > GOOD_FOR - UNTIL_FIRST) {
      tell("mandate_old", line, since);
      continue;
    }
    if (signed === null || signed > today) continue;
    const text = of(line, "reference");
    const ref = cleanReference(text);
    let kept = ref;
    if (text !== "" && (ref === null || references.has(ref.toUpperCase()))) {
      tell("bad_reference", line, text.slice(0, 40));
      kept = null;
    }
    if (kept !== null) references.add(kept.toUpperCase());
    const who = typeof payer === "number" ? plan.people[payer]! : there.people.find((p) => p.id === payer)!;
    const holder = plain(of(line, "holder"), 70) || plain(wholeName(who.first ?? "", who.last), 70);
    mandates.set(payer, { line, own, made: { payer, holder, iban: account.iban, last4: account.last4, reference: kept, signed, used: used !== null && used <= today ? used : null } });
  }
  plan.mandates = [...mandates.values()].map((m) => m.made);
  if (noUsed > 0) questions.push({ kind: "used", n: noUsed, answered: answers.used !== undefined, example: "" });
  if (noSigned > 0) questions.push({ kind: "signed", n: noSigned, answered: answers.signed !== undefined, example: "" });

  // ── what was open before ──
  // Every row counts, also the second one of a person and one that stays out: a sum is billed, or it is on the list of those that are not.
  const open = new Map<Ref, Open>();
  const sumsOut: SumOut[] = [];
  const balanceOf = (line: Line): string => cell(line.at, "balance");
  const stays = (line: Line, text: string, cents: number | null, why: WhyOut) => sumsOut.push({ line: line.line, name: line.name, text: secret(text) ? HIDDEN : text.slice(0, 60), cents, why });
  for (const line of lines) {
    if (!line.out && line.here === null) continue;
    const text = balanceOf(line);
    const got = text === "" ? null : readMoney(text, thousands);
    if (text !== "" && got?.cents !== 0) stays(line, text, got?.cents ?? null, line.here !== null ? "here" : gone.has(line) ? "left" : "row");
  }
  const sums = fresh.map((line) => [line, [line, ...(more.get(line) ?? [])].filter((row) => balanceOf(row) !== "").map((row) => ({ row, text: balanceOf(row), cents: moneyOf(row, "balance", balanceOf(row)) }))] as const);
  const below = sums.flatMap(([, own]) => own).filter((x) => typeof x.cents === "number" && x.cents < 0);
  // "Saldo -20" is a debt in one program and money the member has left in the next: nobody guesses that.
  if (below.length > 0) questions.push({ kind: "minus", n: below.length, answered: answers.minus !== undefined, example: below[0]!.text });
  const sign = answers.minus === "owes" ? -1 : 1;
  let twice = 0;
  for (const [line, own] of sums) {
    const seen = new Set<number>();
    let [owes, has] = [0, 0];
    for (const { row, text, cents } of own) {
      if (cents === null) tell("bad_balance", row, text.slice(0, 60));
      if (cents === null || cents === "other") {
        stays(row, text, null, cents === null ? "unread" : "other");
        continue;
      }
      if (cents === 0) continue;
      if (seen.has(cents)) {
        twice += 1;
        if (answers.sumTwice !== "both") {
          stays(row, text, cents, "twice");
          continue;
        }
      }
      seen.add(cents);
      if (cents * sign > 0) owes += cents * sign;
      else {
        const noted = tell("credit", row, text) === "note";
        if (noted) has -= cents * sign;
        stays(row, text, cents, noted ? "note" : "credit");
      }
    }
    if (has > 0) plan.people[line.person]!.note = words.credit(has);
    if (owes === 0) continue;
    const payer = payerFor(line) ?? line.person;
    const mine = open.get(payer) ?? { payer, lines: [] };
    mine.lines.push({ member: line.member, cents: owes });
    open.set(payer, mine);
  }
  if (twice > 0) questions.push({ kind: "sumTwice", n: twice, answered: answers.sumTwice !== undefined, example: "" });
  if (sumsOut.length > 0) questions.push({ kind: "sumsOut", n: sumsOut.length, answered: answers.sumsOut === seenAs(sumsOut), example: "" });
  plan.open = [...open.values()];

  // ── how many ──
  const all = [...faults.values()];
  const number = new Map(sheet.lines.map((line, at) => [line, lines[at]!]));
  // A department the club has yet to make is nothing to look at, unless its name is one letter away from another.
  const told = (f: Fault) => ONLY_TOLD.includes(f.kind) && !slips.has(f.id);
  const looks = new Set(all.filter((f) => !f.settled && !f.out && !told(f)).flatMap((f) => f.cases.map((c) => c.lines[0]!)).filter((l) => number.get(l)?.out !== true));
  const here = people.filter((l) => l.here !== null);
  const unread = lines.filter((l) => l.out && !gone.has(l)).length;
  for (const l of here) if (!all.some((f) => f.kind === "maybe_here" && f.cases.some((c) => c.lines[0] === l.line))) looks.delete(l.line);
  const settledHere = here.filter((l) => !looks.has(l.line)).length;
  return {
    plan, faults: inOrder(all), questions, fees, lineOf, sumsOut,
    here: here.map((l) => {
      const { phone, street, zip, town } = personOf(l);
      const [mail, no] = [of(l, "email").toLowerCase(), readNumber(of(l, "number"))];
      const said: [Said, string | null][] = [["email", isMail(mail) ? mail : null], ["phone", phone], ["street", street], ["zip", zip], ["town", town], ["number", no === null ? null : String(no)]];
      return { line: l.line, id: l.here!, says: Object.fromEntries(said.filter(([, x]) => x !== null)) as Partial<Record<Said, string>> };
    }),
    count: { rows: lines.length, fine: lines.length - unread - left - settledHere - looks.size, look: looks.size, out: unread, here: settledHere, left, merged, members: plan.members.length, payers: plan.people.length - plan.members.length },
  };
}
/** What is about the money first, then what keeps somebody out, then the rest; what is settled goes down. */
const FIRST: readonly FaultKind[] = ["no_name", "name_long", "bad_born", "home_no_payer", "child_alone", "payer_unknown", "two_payers", "bad_fee", "other_money", "free", "bad_iban", "no_iban", "two_accounts", "mandate_old", "bad_balance", "credit", "twice", "maybe_here", "no_joined", "new_department", "new_kind"];
const place = (kind: FaultKind): number => (FIRST.indexOf(kind) < 0 ? FIRST.length : FIRST.indexOf(kind));
const inOrder = (faults: Fault[]): Fault[] => [...faults].sort((a, b) => place(a.kind) - place(b.kind));
