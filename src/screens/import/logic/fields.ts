/**
 * What a list of members can say, and which of its columns says it: by the headings (`headings.ts`) and by what stands under them. A
 * column that speaks of somebody's health, or holds the number a state gives each person, is never taken over, whatever it is called.
 */
import { ANOTHER_THING, BARE_NAME, EITHER, HEADINGS, HEALTH, LIKE_STATE_NUMBER, NO_DEPARTMENT, POSTCODE_OR_HOUSE, SECOND, STATE_NUMBER } from "./headings.ts";

export const FIELDS = [
  "number", "first", "last", "name", "born", "gender", "email", "phone", "street", "house", "zip", "town", "place", "country",
  "kind", "joined", "left", "household", "payer", "department", "fee", "proof", "proofUntil",
  "iban", "holder", "reference", "signed", "used", "balance",
] as const;
export type FieldKey = (typeof FIELDS)[number];
/** Said by several columns at once: up to five departments, a phone at home and one in the pocket. */
export const MANY: readonly FieldKey[] = ["department", "phone"];

/** ٠-٩ and ۰-۹ as 0-9, with the marks that go with them; full-width signs as plain ones. */
export const western = (text: string): string =>
  text.normalize("NFKC").replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 15)).replaceAll("٫", ".").replaceAll("٬", ",").replace(/[\u200e\u200f\u061c]/g, "");
/** Letters and digits alone, small, without accents: "Straße / Nr." is "strasse nr". */
export const bareWords = (text: string): string =>
  text.normalize("NFKC").toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue").replaceAll("ß", "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const wordsOf = (line: string): string[] => line.split("|").map(bareWords).filter((x) => x !== "");
const fieldsOf = (table: typeof HEADINGS) => new Map(Object.entries(table).flatMap(([field, lines]) => lines.flatMap(wordsOf).map((words) => [words, field as FieldKey] as const)));
const FIRST_WORDS = fieldsOf(HEADINGS);
const SECOND_WORDS = fieldsOf(SECOND);
const EITHER_WORDS = new Map(EITHER.flatMap(([words, fields]) => wordsOf(words).map((w) => [w, fields] as const)));
const BARE_NAMES = new Set(wordsOf(BARE_NAME));

/** Words of health, in a heading or in a cell. */
export const speaksOfHealth = (text: string): boolean => HEALTH.test(bareWords(text));
const looksOfState = (cell: string): boolean => LIKE_STATE_NUMBER.test(western(cell).trim());
/** A cell nobody but the member should see on the page: about health, or a number of the state. */
export const secret = (cell: string): boolean => speaksOfHealth(cell) || looksOfState(cell);

export type Mapping = (FieldKey | null)[];
/** Columns whose heading can be two things: what each can be. Whoever knows says it, or says that it is not taken over. */
export type Asks = Readonly<Record<number, readonly FieldKey[]>>;
/** Why a column is not brought in: nobody knows it, it holds nothing, it speaks of health, or it holds a number of the state. */
export type LeftOut = "unknown" | "empty" | "health" | "state";

const looksLike: readonly (readonly [FieldKey, RegExp])[] = [
  ["iban", /^[A-Z]{2}\d{2}[A-Z0-9 ]{11,40}$/i],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/],
];
/** The headings of the empty list the app gives out, as this language writes them. */
export type OwnHeadings = ReadonlyMap<string, FieldKey>;
export const ownHeadings = (named: (field: FieldKey) => string): OwnHeadings => new Map(FIELDS.map((field) => [bareWords(named(field)), field]));

const spelled = (heading: string) => {
  const words = bareWords(heading);
  return { words, bare: words.replace(/ ?\d{1,2}$/, "") };
};
/** Without what stands in brackets, unless that makes another thing of it: "E-Mail (privat)" is one, "Beitrag (Zeitraum)" is no fee. */
function without(heading: string): string | null {
  const plain = heading.normalize("NFKC");
  const aside = /[([](.*)$/.exec(plain)?.[1] ?? "";
  if (ANOTHER_THING.test(bareWords(aside))) return null;
  const words = bareWords(plain.replace(/[([].*$/, "").replace(/[€$£¥]/g, " "));
  return words === "" || words === bareWords(heading) ? null : words;
}
type Sure = "own" | "first" | "aside" | "second" | "name";
/** The field a heading names, and how well it does. */
function named(heading: string, own?: OwnHeadings): { field: FieldKey; sure: Sure } | null {
  const { words, bare } = spelled(heading);
  if (words === "") return null;
  if (BARE_NAMES.has(words)) return { field: own?.get(words) ?? (words === "jmeno" ? "first" : /[a-z]/.test(words) ? "last" : "name"), sure: "name" };
  // The app's own come first: an empty list it gave out is known again whatever a column is called.
  const mine = own?.get(words) ?? own?.get(bare);
  if (mine !== undefined) return { field: mine, sure: "own" };
  if (speaksOfHealth(heading) || STATE_NUMBER.test(words)) return null;
  const first = FIRST_WORDS.get(words) ?? FIRST_WORDS.get(bare);
  if (first !== undefined) return { field: first, sure: "first" };
  if (EITHER_WORDS.has(words) || EITHER_WORDS.has(bare) || words === POSTCODE_OR_HOUSE) return null;
  const second = SECOND_WORDS.get(words) ?? SECOND_WORDS.get(bare);
  if (second !== undefined) return { field: second, sure: "second" };
  const less = without(heading);
  const aside = less === null ? undefined : (FIRST_WORDS.get(less) ?? SECOND_WORDS.get(less));
  return aside === undefined ? null : { field: aside, sure: "aside" };
}
/** The field a heading names, or null: "Abteilung 2", "E-Mail (privat)" and "Beitrag €" are known too. */
export const fieldNamed = (heading: string, own?: OwnHeadings): FieldKey | null => named(heading, own)?.field ?? null;
/** One the app has a word for, though it may have to ask which. */
export const knownHeading = (heading: string): boolean => {
  const { words, bare } = spelled(heading);
  return fieldNamed(heading) !== null || words === POSTCODE_OR_HOUSE || EITHER_WORDS.has(words) || EITHER_WORDS.has(bare);
};
/** "Name, Vorname", "Nom et prénom", "Příjmení a jméno": the last name stands first in such a column. */
export const lastComesFirst = (heading: string): boolean => /^(name|nachname|familienname|nom|prijmeni|efternavn|surname|last name)( \S+)? (vorname|prenom|jmeno|fornavn|first name)$/.test(bareWords(heading));

/** Yes or no as a list writes it. Null: neither, and then it is no "no" either. `crossed`: a cross says no here, as beside ticks. */
export function yesNo(cell: string, crossed = false): boolean | null {
  const text = cell.trim();
  if (/^[-–—―/.]*$/.test(text) || /^☐$/u.test(text)) return false;
  if (/^[✓✔☑√✅🗸]\uFE0F?$/u.test(text)) return true;
  if (/^[xX×✗✘❌]$/u.test(text)) return crossed ? false : /^[xX]$/.test(text) ? true : null;
  const words = bareWords(western(text));
  if (/^(ja|j|yes|y|true|wahr|1|oui|o|vrai|ano|a|v|نعم|صح|是|对|對|有)$/.test(words)) return true;
  return /^(nein|n|no|false|falsch|0|non|faux|nej|ne|falsk|لا|否|不|不是|无|無|没有|沒有)$/.test(words) ? false : null;
}
/** Whether a column has ticks and crosses: then a cross is the opposite of a tick. */
export const crossesOut = (cells: readonly string[]): boolean => cells.some((x) => /^[✓✔☑√✅🗸]\uFE0F?$/u.test(x.trim())) && cells.some((x) => /^[xX×✗✘❌]$/u.test(x.trim()));

const DEPARTMENTS = [...FIRST_WORDS].flatMap(([words, field]) => (field === "department" ? [words] : []));
/** The department a heading names by itself: "Sparte: Tischtennis", or "Abteilung Judo" where ticks stand under it. */
function departmentIn(heading: string, ticks: boolean): string | null {
  const [, before, after] = /^([^:]+):\s*(\S.*)$/.exec(heading.normalize("NFKC").trim()) ?? [];
  if (before !== undefined) return DEPARTMENTS.includes(bareWords(before)) ? after!.trim() : null;
  if (!ticks) return null;
  const [word, ...rest] = heading.normalize("NFKC").trim().split(/[\s(–-]+/);
  const name = rest.join(" ").replace(/\)$/, "").trim();
  return DEPARTMENTS.includes(bareWords(word!)) && /\p{L}/u.test(name) ? name : null;
}
export interface Ticks { name: string; crossed: boolean }
/**
 * The department a column of ticks stands for, and how to read them: by a heading that names one, or that is one. Null where the cells
 * themselves say which department.
 */
export function ticksOf(heading: string, column: readonly string[]): Ticks | null {
  const cells = column.filter((x) => x !== "");
  const crossed = crossesOut(cells);
  const ticks = cells.length > 0 && cells.filter((x) => yesNo(x, crossed) !== null).length * 2 > cells.length;
  const name = departmentIn(heading, ticks);
  if (name !== null) return { name, crossed };
  return ticks && fieldNamed(heading) !== "department" ? { name: heading.trim(), crossed } : null;
}

/** A column that may never come in: about health by its heading or by every tenth of its cells, or a number of the state. */
export function kept(heading: string, cells: readonly string[], own?: OwnHeadings): "health" | "state" | null {
  const field = fieldNamed(heading, own);
  // "Abteilung: Reha-Sport" is a department the club has, whatever its name tells.
  if (field === null && speaksOfHealth(heading) && departmentIn(heading, true) === null) return "health";
  if (field === null && STATE_NUMBER.test(bareWords(heading))) return "state";
  if (cells.length === 0) return null;
  const numbered: readonly (FieldKey | null)[] = ["iban", "phone", "number", "reference", "zip", "house"];
  if (!numbered.includes(field) && cells.filter(looksOfState).length * 2 > cells.length) return "state";
  return field === null && cells.filter(speaksOfHealth).length * 10 > cells.length ? "health" : null;
}

export interface Columns {
  map: Mapping;
  asks: Asks;
  left: { column: number; why: LeftOut }[];
}
/**
 * Which column is what. Read from the headings; where one says nothing, from what stands under it. A heading that is the name of a
 * department, with ticks under it, says who is in it. `departments` are the names the club has. What can be two things is asked.
 */
export function guess(heads: readonly string[], rows: readonly (readonly string[])[], departments: readonly string[] = [], own?: OwnHeadings): Columns {
  const known = new Set(departments.map(bareWords));
  const cells = heads.map((_, c) => rows.map((r) => (r[c] ?? "").trim()).filter((x) => x !== ""));
  const taken = new Set<FieldKey>();
  const map: Mapping = heads.map(() => null);
  const never = heads.map((h, c) => kept(h, cells[c]!, own) !== null);
  const free = (field: FieldKey) => !taken.has(field) || MANY.includes(field);
  const take = (c: number, field: FieldKey | null | undefined) => {
    if (field == null || map[c] !== null || never[c] || !free(field)) return;
    map[c] = field;
    taken.add(field);
  };
  const says = heads.map((h) => named(h, own));
  const ticks = heads.map((h, c) => ticksOf(h, cells[c]!));
  heads.forEach((h, c) => { if (ticks[c] !== null && (known.has(bareWords(h)) || ticks[c].name !== h.trim())) take(c, "department"); });
  // "Straße | Nr." : the number of the house, and not the member's.
  heads.forEach((h, c) => { if (c > 0 && says[c - 1]?.field === "street" && /^(nr|nummer|no|number|numero|n|cislo|c|رقم|号|號)$/.test(bareWords(h))) take(c, "house"); });
  for (const sure of ["own", "first", "aside", "second"] as const) says.forEach((x, c) => x?.sure === sure && take(c, x.field));
  // One word for a name: which one the columns beside it say, and where there is none, what stands in it.
  const both = (c: number) => cells[c]!.filter((x) => /[\s,،]/.test(x) || /^\p{Script=Han}{2,}$/u.test(x)).length * 2 > cells[c]!.length;
  says.forEach((x, c) => {
    if (x?.sure !== "name") return;
    const [first, last] = [taken.has("first"), taken.has("last")];
    if (first && last) return;
    take(c, first ? "last" : last ? "first" : taken.has("name") ? null : both(c) ? "name" : heads.length > 1 && cells[c]!.length === 0 ? x.field : "last");
  });
  heads.forEach((_, c) => {
    if (map[c] !== null || cells[c]!.length === 0) return;
    take(c, looksLike.find(([, like]) => cells[c]!.filter((x) => like.test(x)).length * 5 >= cells[c]!.length * 4)?.[0]);
  });
  // "Nachname" beside no first name holds both.
  if (!taken.has("first") && taken.has("last") && !taken.has("name")) {
    const c = map.indexOf("last");
    if (both(c)) map[c] = "name";
  }
  const asks: Record<number, readonly FieldKey[]> = {};
  heads.forEach((h, c) => {
    if (map[c] !== null || never[c] || cells[c]!.length === 0) return;
    const { words, bare } = spelled(h);
    let could = EITHER_WORDS.get(words) ?? EITHER_WORDS.get(bare) ?? EITHER_WORDS.get(without(h) ?? "") ?? [];
    if (words === POSTCODE_OR_HOUSE) {
      const all = (like: RegExp) => cells[c]!.every((x) => like.test(x));
      if (free("zip") && all(/^(\d{5}|\d{3} \d\d)$/)) return take(c, "zip");
      if (free("house") && (!free("zip") || all(/^\d{1,3} ?[a-z]?$/i))) return take(c, "house");
      could = ["zip", "house"];
    }
    const letters = cells[c]!.some((x) => !/^[01]$/.test(x));
    if (could.length === 0 && ticks[c] !== null && letters && says[c] === null && words !== "" && !NO_DEPARTMENT.test(words)) could = ["department"];
    could = could.filter(free);
    if (could.length > 0) asks[c] = could;
  });
  return { map, asks, left: leftOut(heads, rows, map) };
}
export function leftOut(heads: readonly string[], rows: readonly (readonly string[])[], map: Mapping): Columns["left"] {
  return heads.flatMap((h, column) => {
    if (map[column] !== null) return [];
    const cells = rows.map((r) => (r[column] ?? "").trim()).filter((x) => x !== "");
    if (h.trim() === "" && cells.length === 0) return [];
    return [{ column, why: kept(h, cells) ?? (cells.length === 0 ? "empty" : "unknown") } as const];
  });
}
