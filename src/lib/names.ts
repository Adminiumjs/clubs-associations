/**
 * Names as people type them, look for them and put them in order.
 *
 * Chinese, Japanese and Korean set no space between words, one character says as much as two letters elsewhere, and the
 * family's name stands first: "王小明" finds whoever stands in the list as "小明 王".
 */
import { languageStore } from "../i18n/locale.ts";

const PACKED = /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}]/u;

/** From end to end in such characters, and one of them at least no Japanese syllable: those alone write foreign names. */
const FAMILY_FIRST = /^(?=.*[\p{sc=Han}\p{sc=Hangul}])[\p{sc=Han}\p{sc=Hangul}\p{sc=Hiragana}\p{sc=Katakana}ー]+$/u;
const typedIn = (part: unknown): string => (typeof part === "string" ? part.trim() : "");

/** Whether the family's name stands first, with nothing between: a name in Chinese characters. The one place that says so. */
export const familyFirst = (first: unknown, last: unknown): boolean => FAMILY_FIRST.test(typedIn(first) + typedIn(last));
/** The whole name: "Mila Brandt" and 王小明. */
export const wholeName = (first: unknown, last: unknown): string => (familyFirst(first, last) ? typedIn(last) + typedIn(first) : `${typedIn(first)} ${typedIn(last)}`.trim());
/** Somebody to be saved, with the order of their name: Adminium puts the whole name together by it, for every page, mail and paper. */
export const named = <T extends Record<string, unknown>>(person: T): T & { last_first: boolean } => ({ ...person, last_first: familyFirst(person["first_name"], person["last_name"]) });
/** A whole name typed in one field. "王 小明" is 王小明; anywhere else the last word is the last name. */
export function inTwo(typed: string): { first: string | null; last: string } {
  const words = typed.trim().split(/\s+/);
  if (FAMILY_FIRST.test(words.join(""))) return { first: null, last: words.join("") };
  return { first: words.slice(0, -1).join(" ") || null, last: words.at(-1) ?? "" };
}

/** Accents and case say nothing when two names are compared. */
export const plainOf = (text: unknown): string => (typeof text === "string" || typeof text === "number" ? String(text) : "").normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/ł/gi, "l").replace(/ø/gi, "o").toLowerCase().trim();
/** The words of what was typed. */
export const wordsOf = (typed: string): string[] => plainOf(typed).split(/[\s,，、·]+/).filter((w) => w !== "");
/** Enough letters to look for somebody: two, or one character that is a word. */
export const enough = (typed: string): boolean => typed.trim().length >= 2 || PACKED.test(typed);
/** A name and, where it is written without a space, both its orders. */
const readings = (name: string): string => (PACKED.test(name) ? [name, name.replace(/\s+/g, ""), name.split(/\s+/).reverse().join("")].join(" ") : name);
/** Every word typed stands somewhere in the names. */
export function finds(typed: string, ...names: readonly unknown[]): boolean {
  const all = plainOf(names.map((n) => readings(plainOf(n))).join(" "));
  return wordsOf(typed).every((w) => all.includes(w));
}
/** What a database is asked for, each a part of the name: a word, or each character of one that may stand there the other way round. */
export const askFor = (typed: string): string[] => typed.trim().split(/[\s,，、·]+/).filter((w) => w !== "").flatMap((w) => (PACKED.test(w) ? [...w] : [w]));
/** Every word typed is how a name begins, first or last: "bra" is Brandt, and not every Ibrahim. */
export function begins(typed: string, ...names: readonly string[]): boolean {
  const parts = names.flatMap((n) => readings(plainOf(n)).split(/[\s-]+/));
  return wordsOf(typed).every((w) => parts.some((part) => part.startsWith(w)));
}
/** What a list is put in order by: the last word, which is the whole name where there is only one. */
export const lastWord = (name: string): string => name.trim().split(/\s+/).at(-1) ?? "";
/** "MB" of "Mila Brandt"; of a name in one piece its last two characters, as people there are called. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w !== "");
  if (words.length === 1 && PACKED.test(words[0]!)) return [...words[0]!].slice(-2).join("");
  return words.map((w) => [...w][0]!).slice(0, 2).join("").toUpperCase();
}
/** As a list to be signed has it, family name first: "Brandt, Mila" and 王小明. */
export const lastFirst = (last: string | null, first: string | null, comma: string): string => (familyFirst(first, last) ? wholeName(first, last) : [last, first].filter((x) => x !== null).join(comma));
const orders = new Map<string, Intl.Collator>();
/** Two names in the order of the language the page speaks. */
export function byName(a: string, b: string): number {
  const { language } = languageStore.get();
  let order = orders.get(language);
  if (order === undefined) orders.set(language, (order = new Intl.Collator(language)));
  return order.compare(a, b);
}
