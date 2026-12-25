/** Every language has every word and none English lacks; none says what the app must not. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EN } from "./en.ts";
import { addWords, fill, speak, translator } from "./index.tsx";
import { LANGUAGES } from "./locale.ts";
import { MESSAGES, WORDS, wordsOf } from "./messages.ts";
import { PARTS } from "./parts.ts";
import { formsOf, type Form, type Word } from "./word.ts";

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
const stars = (s: string) => s.match(/\*/g)?.length ?? 0;
const textsOf = (word: Word): string[] => (typeof word === "string" ? [word] : Object.values(word));
/** What is wrong with a word beside the English one; nothing, when all is well. */
function faultOf(word: Word, english: Word, tag: string): string | null {
  const like = typeof english === "string" ? english : english.other!;
  const said = (text: string, spare: boolean): string | null => {
    const [mine, theirs] = [holes(text), holes(like)];
    if (text.trim() === "") return "empty";
    if (stars(text) !== stars(like)) return "bold marks";
    // "One line has no price yet." says its number itself.
    return mine.join() === theirs.join() || (spare && mine.join() === theirs.filter((h) => h !== "{n}").join()) ? null : `holes ${mine.join()}`;
  };
  const forms = formsOf(tag);
  if (typeof english === "string" || forms.size === 1) return typeof word === "string" ? said(word, false) : "forms nobody asks for";
  if (typeof word === "string") return `one text for ${[...forms.keys()].join(", ")}`;
  const lacking = [...forms.keys()].filter((form) => word[form] === undefined);
  if (lacking.length > 0) return `no ${lacking.join(", ")}`;
  const known = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
  for (const [form, text] of Object.entries(word) as [Form, string][]) {
    if (!known.includes(form)) return `this language has no ${form}`;
    const wrong = said(text, forms.get(form)?.length === 1);
    if (wrong !== null) return `${form}: ${wrong}`;
  }
  return null;
}

/** A part whose screens are still being built: a word that is missing there reads English, and one that is there is right. */
const GROWING: readonly string[] = ["import"];
for (const [tag, words] of Object.entries(MESSAGES)) addWords(tag, words);
describe("the words", () => {
  for (const tag of LANGUAGES)
    it(`${tag}: every word and none English lacks, each with its holes, its bold marks and the forms its numbers need`, () => {
      const wrong: string[] = [];
      for (const part of PARTS) {
        const en = WORDS["en-US"]![part];
        const words = WORDS[tag]![part];
        for (const key of new Set([...Object.keys(en), ...Object.keys(words)])) {
          const fault = en[key] === undefined ? "not in English" : words[key] === undefined ? (GROWING.includes(part) ? null : "missing") : faultOf(words[key], en[key], tag);
          if (fault !== null) wrong.push(`${key}: ${fault}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  it("a number picks the form its language has for it", () => {
    addWords("cs-CZ", { "odd.count": { one: "{n} jízda", few: "{n} jízdy", many: "{n} jízdy", other: "{n} jízd" } });
    const cs = translator("cs-CZ");
    expect([1, 3, 5, 1.5].map((n) => cs("odd.count", { n }))).toEqual(["1 jízda", "3 jízdy", "5 jízd", "1,5 jízdy"]);
    expect([1, 2].map((n) => translator("en-US")("odd.count", { n }))).toEqual(["1 thing to look at", "2 things to look at"]);
    // Whatever shows the number: a word, or a mark-up around it.
    expect(renderToStaticMarkup(<>{speak("en-US").rich("odd.count", { n: <b>{1}</b> })}</>)).toBe("<b>1</b> thing to look at");
    expect([...formsOf("ar-EG").keys()].sort()).toEqual(["few", "many", "one", "other", "two", "zero"]);
  });
  it.each(["mail", "manifest"] as const)("%s: each language has every text, with its marks", (part) => {
    const marks = (s: string) => [...s.matchAll(/\{\{.*?\}\}|\{\w+\}/g)].map((m) => m[0]).sort().join();
    const en = wordsOf(part, "en-US");
    for (const tag of LANGUAGES) {
      const words = wordsOf(part, tag);
      expect(Object.keys(en).filter((k) => words[k] === undefined || !words[k].trim() || marks(words[k]) !== marks(en[k]!)), tag).toEqual([]);
      expect(Object.keys(words).filter((k) => !(k in en)), tag).toEqual([]);
    }
  });
  it("each key sits in one part", () => {
    const seen = new Map<string, string>();
    for (const part of PARTS)
      for (const key of Object.keys(WORDS["en-US"]![part])) {
        expect(seen.get(key), key).toBeUndefined();
        seen.set(key, part);
      }
  });
  it("has no dash for a comma in English", () => {
    for (const [k, word] of Object.entries(EN)) for (const v of textsOf(word)) expect(/ — /.test(v), k).toBe(false);
  });
  it("a language with no words reads English, never a key", () => {
    expect(translator("pt-PT")("app.name")).toBe("Clubs & Associations");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});
