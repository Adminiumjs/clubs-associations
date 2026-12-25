/**
 * The demo's own words, from `translations/demo/<language>.json`. No other build carries them. A word a language has not got
 * yet is the English one, in the page and on the website's card.
 */
import ar from "../../translations/demo/ar-EG.json" with { type: "json" };
import cs from "../../translations/demo/cs-CZ.json" with { type: "json" };
import da from "../../translations/demo/da-DK.json" with { type: "json" };
import de from "../../translations/demo/de-DE.json" with { type: "json" };
import en from "../../translations/demo/en-US.json" with { type: "json" };
import fr from "../../translations/demo/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/demo/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/demo/zh-TW.json" with { type: "json" };

export type DemoWord = keyof typeof en;
type Words = Record<DemoWord, string>;
export const DEMO_WORDS: Record<string, Words> = Object.fromEntries(Object.entries({ "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw } as Record<string, Partial<Words>>).map(([tag, words]) => [tag, { ...en, ...words }]));
export const demoWord = (locale: string, key: DemoWord, values: Record<string, string> = {}): string => (DEMO_WORDS[locale] ?? en)[key].replace(/\{(\w+)\}/g, (mark, name: string) => values[name] ?? mark);

// ── the club's own words: what its people typed, in the page's language ──
/** Each of them by its English text; the years in them are the sample's, and the calendar moves them afterwards. */
const CLUB = new Map(Object.entries(en).flatMap(([key, text]) => (key.startsWith("club.") ? [[text, key as DemoWord] as const] : [])));
export const isClubWord = (text: string): boolean => CLUB.has(text);
const COMMA: Record<string, string> = { "ar-EG": "، ", "zh-CN": "，", "zh-TW": "，" };
const COLON: Record<string, string> = { "fr-FR": "\u00a0: ", "zh-CN": "：", "zh-TW": "：" };
const aside = (locale: string, text: string): string => (locale.startsWith("zh") ? `（${text}）` : ` (${text})`);
/** One word, a line of a bill ("Member: Zofia (Family)"), or two words with a comma ("Hall, January to March"); null for what has no word. */
function inWords(locale: string, text: string): string | null {
  const one = CLUB.get(text);
  if (one !== undefined) return demoWord(locale, one);
  const [, head, rest] = /^([^:]+): (.+)$/.exec(text) ?? [];
  const about = head === undefined ? undefined : CLUB.get(head);
  if (about !== undefined) return `${demoWord(locale, about)}${COLON[locale] ?? ": "}${rest!.replace(/ \((\w+)\)$/, (all, inside: string) => (CLUB.has(inside) ? aside(locale, demoWord(locale, CLUB.get(inside)!)) : all))}`;
  const parts = text.split(", ").map((part) => CLUB.get(part));
  return parts.length > 1 && parts.every((p) => p !== undefined) ? parts.map((p) => demoWord(locale, p)).join(COMMA[locale] ?? ", ") : null;
}
/** A text of the club as it stands there in this language. What is a document (its statutes, its minutes) stays in the language it was written in. */
export const clubWord = (locale: string, [english, german]: readonly [string, string]): string => (locale.startsWith("de") ? german : locale.startsWith("en") ? english : (inWords(locale, english) ?? english));
/** The texts no other language has a word for. */
export const withoutWord = (texts: readonly (readonly [string, string])[]): string[] => texts.flatMap(([english]) => (inWords("en-US", english) === null && !english.includes("\n") ? [english] : []));
