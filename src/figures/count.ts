/**
 * How many belong to the club on one day, as an association or the town asks it: by department, year of birth and gender.
 *
 * Everybody counts once in the club, however often they joined, and once in each of their departments: the departments
 * together can be more than the club. The day is a whole day: whoever joins on it counts, and whoever has their last day on it.
 */
import { ageOn, type Day } from "../fees/index.ts";

export const ANSWERS = ["female", "male", "diverse", "no_answer"] as const;
export type Answer = (typeof ANSWERS)[number];
export type Counts = Record<Answer, number> & { all: number };

export interface FigurePerson { id: string; name: string; bornOn?: Day | null; birthYear?: number | null; gender?: string | null }
export interface FigureMember { id: string; personId: string; kindId: string; state: string; joinedOn: Day; leavesOn?: Day | null }
export interface FigurePlace { memberId: string; departmentId: string; from?: Day | null; to?: Day | null }
export interface FigureInput {
  people: readonly FigurePerson[];
  members: readonly FigureMember[];
  /** Kinds the club does not report, such as supporters, are left out. */
  kinds: readonly { id: string; counts: boolean }[];
  places: readonly FigurePlace[];
}
export interface Figures {
  day: Day;
  /** Null: the whole club. */
  departmentId: string | null;
  total: Counts;
  /** The youngest first; only years somebody was born in. Null at the end: nobody wrote it down. */
  years: { born: number | null; counts: Counts }[];
  /** Members of that day whose kind the club does not report. */
  notReported: number;
  /** Has gone, and nobody wrote down when: not counted, and to be put right. */
  noLastDay: string[];
}

const none = (): Counts => ({ female: 0, male: 0, diverse: 0, no_answer: 0, all: 0 });
/** What was not asked and what nobody wants to say are one column: a gender is never guessed. */
const answerOf = (gender: string | null | undefined): Answer => (gender === "female" || gender === "male" || gender === "diverse" ? gender : "no_answer");
export const bornIn = (p: FigurePerson): number | null => (p.bornOn ? Number(p.bornOn.slice(0, 4)) : (p.birthYear ?? null));
const within = (day: Day, from: Day | null | undefined, to: Day | null | undefined): boolean => (!from || from <= day) && (!to || day <= to);

const GONE = ["left", "struck", "excluded", "died"];
export function belongs(m: FigureMember, day: Day): "yes" | "no" | "unknown" {
  if (!within(day, m.joinedOn, m.leavesOn)) return "no";
  return GONE.includes(m.state) && !m.leavesOn ? "unknown" : "yes";
}

/** The members of a day, each person once: whoever left and came back has two rows. */
export function membersOn(input: FigureInput, day: Day, departmentId: string | null = null): { people: FigurePerson[]; notReported: number; noLastDay: string[] } {
  const person = new Map(input.people.map((p) => [p.id, p]));
  const counts = new Map(input.kinds.map((k) => [k.id, k.counts]));
  const inside = departmentId === null ? null : new Set(input.places.filter((p) => p.departmentId === departmentId && within(day, p.from, p.to)).map((p) => p.memberId));
  const [found, other, unknown] = [new Set<string>(), new Set<string>(), new Set<string>()];
  for (const m of input.members) {
    if (inside !== null && !inside.has(m.id)) continue;
    const says = belongs(m, day);
    if (says === "no") continue;
    (says === "unknown" ? unknown : counts.get(m.kindId) === false ? other : found).add(m.personId);
  }
  const known = (ids: Set<string>) => [...ids].flatMap((id) => person.get(id) ?? []);
  return { people: known(found), notReported: [...other].filter((id) => !found.has(id)).length, noLastDay: known(unknown).map((p) => p.name).sort((a, b) => a.localeCompare(b)) };
}

function countInto(list: readonly FigurePerson[]): Counts {
  const out = none();
  for (const p of list) {
    out[answerOf(p.gender)] += 1;
    out.all += 1;
  }
  return out;
}
export function figuresOn(input: FigureInput, day: Day, departmentId: string | null = null): Figures {
  const { people, notReported, noLastDay } = membersOn(input, day, departmentId);
  const years = new Map<number | null, FigurePerson[]>();
  for (const p of people) {
    const born = bornIn(p);
    years.set(born, [...(years.get(born) ?? []), p]);
  }
  return {
    day, departmentId, notReported, noLastDay, total: countInto(people),
    years: [...years].sort(([a], [b]) => (b ?? -1) - (a ?? -1)).map(([born, list]) => ({ born, counts: countInto(list) })),
  };
}

/** The ages many associations and towns ask for. The age is the one reached in that year, as they count it. */
export const BANDS: readonly (readonly [from: number, to: number | null])[] = [[0, 6], [7, 14], [15, 18], [19, 26], [27, 40], [41, 60], [61, null]];
export interface Band { from: number; to: number | null; counts: Counts }
export function bandsOf(figures: Figures): Band[] {
  const year = Number(figures.day.slice(0, 4));
  return BANDS.map(([from, to]) => {
    const counts = none();
    for (const { born, counts: some } of figures.years) {
      if (born === null) continue;
      const age = Math.max(0, year - born);
      if (age < from || (to !== null && age > to)) continue;
      for (const k of [...ANSWERS, "all"] as const) counts[k] += some[k];
    }
    return { from, to, counts };
  });
}
/** How many are under 18 on the day itself: what a town gives money for. With only a year known, the birthday counts as over. */
export const underAge = (people: readonly FigurePerson[], day: Day, age = 18): number =>
  people.filter((p) => (p.bornOn ? ageOn(p.bornOn, day) < age : bornIn(p) !== null && Number(day.slice(0, 4)) - bornIn(p)! < age)).length;

// ── long with us ──
export const HONOURED = [25, 40, 50, 60, 70, 75, 80] as const;
export interface Honour { years: number; since: number; people: { memberId: string; name: string; joinedOn: Day }[] }
/** Whoever reaches one of these in the year, the longest first. Time before somebody left and came back is not in it. */
export function honoursIn(input: Pick<FigureInput, "people" | "members">, year: number, day: Day, steps: readonly number[] = HONOURED): Honour[] {
  const name = new Map(input.people.map((p) => [p.id, p.name]));
  return [...steps].sort((a, b) => b - a).flatMap((years) => {
    const since = year - years;
    const people = input.members
      .filter((m) => Number(m.joinedOn.slice(0, 4)) === since && !GONE.includes(m.state) && belongs(m, day > m.joinedOn ? day : m.joinedOn) === "yes")
      .map((m) => ({ memberId: m.id, name: name.get(m.personId) ?? "–", joinedOn: m.joinedOn }))
      .sort((a, b) => a.joinedOn.localeCompare(b.joinedOn) || a.name.localeCompare(b.name));
    return people.length === 0 ? [] : [{ years, since, people }];
  });
}

// ── the table to hand on ──
/** Rows with tabs between them: pasted, each figure lands in a cell of its own, in a sheet and in the form of an association. */
export const tableText = (rows: readonly (readonly (string | number)[])[]): string => rows.map((r) => r.map((c) => String(c).replace(/[\t\r\n]+/g, " ")).join("\t")).join("\n");
/** The same as a file every spreadsheet opens: `;` between the cells, and marked as UTF-8, or Excel shows broken umlauts. */
export const tableFile = (rows: readonly (readonly (string | number)[])[]): string =>
  `\uFEFF${rows.map((r) => r.map((c) => { const text = typeof c === "string" && /^[=+\-@]/.test(c) ? `'${c}` : String(c); return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }).join(";")).join("\r\n")}\r\n`;
