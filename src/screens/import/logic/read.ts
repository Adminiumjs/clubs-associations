/** What single cells say: days in the ways lists write them, sums, numbers, who is meant. A cell that says nothing clear is null. */
import { moneyIn } from "../../../bank-list/csv.ts";
import { isDay } from "../../../sepa/days.ts";
import { bareWords } from "./fields.ts";

const two = (n: number | string): string => String(n).padStart(2, "0");
/** Days as a spreadsheet counts them when a date is saved as a number: 1 January 1950 to 2100. */
const SERIAL = { from: 18_264, to: 73_051 };
const serialDay = (n: number): string => new Date(Date.UTC(1899, 11, 30) + n * 86_400_000).toISOString().slice(0, 10);
const MONTHS: readonly string[] = ["jan", "feb", "mar|mrz|maer", "apr", "may|mai", "jun", "jul", "aug", "sep", "oct|okt", "nov", "dec|dez"];
const monthNamed = (word: string): number => MONTHS.findIndex((names) => names.split("|").some((name) => bareWords(word).startsWith(name))) + 1;

/** `any`: "3/4/2015" can be read both ways, and nothing says which. */
export type DayRead = { day: string } | { year: number } | { fault: "day" | "any" };
/**
 * "31.12.2015", "31/12/15", "2015-12-31", "12/31/2015", "31. Dezember 2015", or a year alone. Two figures for the year are the last
 * such year that is not after `latest`. `monthFirst` null: nobody knows which figure is the month.
 */
export function readDay(cell: string, monthFirst: boolean | null, latest: number): DayRead {
  const text = cell.trim().replace(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/, "$1-$2-$3").replace(/[ T]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?Z?$/, "");
  const fault = { fault: "day" } as const;
  const whole = (year: string, month: number | string, day: number | string): DayRead => {
    let y = Number(year);
    if (year.length <= 2) y += latest - (latest % 100) - ((latest % 100) < y ? 100 : 0);
    const made = `${String(y).padStart(4, "0")}-${two(month)}-${two(day)}`;
    return isDay(made) && y >= 1880 && y <= 2200 ? { day: made } : fault;
  };
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (iso) return whole(iso[1]!, iso[2]!, iso[3]!);
  const dotted = /^(\d{1,2})\s*([./-])\s*(\d{1,2})\s*\2\s*(\d{4}|\d{2})$/.exec(text);
  if (dotted) {
    const [, a, sign, b, year] = dotted as unknown as [string, string, string, string, string];
    if (sign !== "/" || Number(a) > 12) return whole(year, b, a);
    if (Number(b) > 12) return whole(year, a, b);
    if (monthFirst === null && Number(a) !== Number(b)) return { fault: "any" };
    return monthFirst === true ? whole(year, a, b) : whole(year, b, a);
  }
  const written = /^(\d{1,2})\.?\s+(\p{L}+)\.?,?\s+(\d{4})$/u.exec(text) ?? null;
  if (written && monthNamed(written[2]!) > 0) return whole(written[3]!, monthNamed(written[2]!), written[1]!);
  const english = /^(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/u.exec(text);
  if (english && monthNamed(english[1]!) > 0) return whole(english[3]!, monthNamed(english[1]!), english[2]!);
  if (/^(18[89]\d|19\d\d|20\d\d)$/.test(text)) return { year: Number(text) };
  if (/^\d{5}$/.test(text) && Number(text) >= SERIAL.from && Number(text) <= SERIAL.to) return { day: serialDay(Number(text)) };
  return fault;
}
/** Whether a list writes the month first, from every "a/b/year" in it. Null: some of them could be read both ways, and nothing decides. */
export function monthComesFirst(cells: readonly string[]): boolean | null {
  let open = false;
  let [first, second] = [0, 0];
  for (const cell of cells) {
    const found = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})/.exec(cell);
    if (!found) continue;
    if (Number(found[2]) > 12) first += 1;
    else if (Number(found[1]) > 12) second += 1;
    else if (found[1] !== found[2]) open = true;
  }
  if (first !== second) return first > second;
  return open ? null : false;
}

/** A sum in cents. "free" is nothing to pay; a word is none. */
export function readSum(cell: string): number | null {
  const words = bareWords(cell);
  if (/^(frei|beitragsfrei|free|kostenlos|none|keine?r?|nichts|nil|gratuit|exonere|gratis|kontingentfri|zdarma|مجاني|معفي|معفى|免费|免費|免缴|免繳)$/.test(words)) return 0;
  return moneyIn(cell.trim().replace(/^(-?)\s*(?:€|EUR|\$|£|CHF|USD|GBP)\s*/i, "$1").replace(/\s*(?:€|EUR|\$|£|CHF|USD|GBP|,-+|,–)\s*$/i, ""));
}
/** "0012", "12", "M-0012" or "12.0" (as a spreadsheet writes it): 12. */
export function readNumber(cell: string): number | null {
  const found = /^(?:[A-Za-z]{1,6}[-. /]?)?0*(\d{1,9})(?:[.,]0+)?$/.exec(cell.trim());
  const n = found ? Number(found[1]) : 0;
  return n >= 1 && n <= 999_999_999 ? n : null;
}
export type Gender = "female" | "male" | "diverse" | "no_answer";
export function readGender(cell: string): Gender | null {
  const words = bareWords(cell);
  if (/^(w|f|weiblich|female|frau|fraeulein|ms|mrs|miss|woman|girl|maedchen)$/.test(words)) return "female";
  if (/^(m|maennlich|male|herr|mr|man|boy|junge)$/.test(words)) return "male";
  if (/^(d|x|divers|diverse|other|nonbinary|non binary)$/.test(words)) return "diverse";
  return null;
}
const COUNTRIES: Record<string, string> = {
  DE: "deutschland|germany|d|ger|brd", AT: "oesterreich|austria|a", CH: "schweiz|switzerland|suisse", FR: "frankreich|france|f", NL: "niederlande|netherlands|holland", BE: "belgien|belgium", LU: "luxemburg|luxembourg", DK: "daenemark|denmark|danmark",
  PL: "polen|poland|polska", CZ: "tschechien|czechia|czech republic|cesko", IT: "italien|italy|italia", ES: "spanien|spain|espana", PT: "portugal", IE: "irland|ireland", GB: "grossbritannien|united kingdom|uk|england|great britain", US: "usa|united states|vereinigte staaten", SE: "schweden|sweden", NO: "norwegen|norway", FI: "finnland|finland",
};
export function readCountry(cell: string): string | null {
  if (/^[A-Za-z]{2}$/.test(cell.trim()) && cell.trim().toUpperCase() !== "UK") return cell.trim().toUpperCase();
  const words = bareWords(cell);
  return Object.entries(COUNTRIES).find(([, names]) => names.split("|").includes(words))?.[0] ?? null;
}
export const isMail = (cell: string): boolean => cell.length <= 254 && /^[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[^\s@.,;<>()"']{2,}$/.test(cell);
/** A phone keeps its plus and loses what is no part of one. */
export const readPhone = (cell: string): string => cell.normalize("NFKC").replace(/[^\d+()/\-. ]/g, "").replace(/\s+/g, " ").trim().slice(0, 32);

/** Chinese last names of two signs; all the others have one. */
const TWO_SIGNS = /^(欧阳|歐陽|司马|司馬|上官|诸葛|諸葛|东方|東方|皇甫|尉迟|尉遲|公孙|公孫|慕容|令狐|夏侯|司徒|轩辕|軒轅|端木|南宫|南宮)/;
/** "Brandt, Mila", "Mila Brandt" and "陈伟", where the last name comes first. A name of one word is a last name. */
export function splitName(cell: string): { first: string; last: string } {
  const text = cell.replace(/\s+/g, " ").trim();
  const comma = text.indexOf(",");
  if (comma > 0) return { first: text.slice(comma + 1).trim(), last: text.slice(0, comma).trim() };
  if (/^\p{Script=Han}{2,4}$/u.test(text)) { const at = text.length > 2 && TWO_SIGNS.test(text) ? 2 : 1; return { first: text.slice(at), last: text.slice(0, at) }; }
  const words = text.split(" ");
  // "von", "de", "van der" belong to the last name.
  let at = words.length - 1;
  while (at > 1 && /^(von|vom|van|de|den|der|del|della|di|da|zu|zur|ter|la|le|el|al|bin|ben|dos)$/i.test(words[at - 1]!)) at -= 1;
  return { first: words.slice(0, at).join(" "), last: words.slice(at).join(" ") };
}
const PROOFS = { student: /schuel|schul|student|studi|azubi|auszub|lehrling|trainee|apprentic|pupil|fsj|bfd|freiwillig|etudi|eleve|lyceen|apprenti|studerende|laerling|lærling|zak\b|ucen|طالب|تلميذ|学生|學生|学徒|學徒/, unemployed: /arbeitslos|arbeitssuch|ohne arbeit|buergergeld|alg|hartz|unemploy|without work|jobseek|chom|demandeur d emploi|ledig|arbejdsl|nezamestnan|عاطل|失业|失業/ };
export type ProofWhat = "student" | "unemployed" | "other";
/** What a lower fee is given for. Anything the app has no word for is "other", and the word itself is not kept. */
export function readProof(cell: string): ProofWhat | null {
  const yes = bareWords(cell);
  if (yes === "" || /^(nein|n|no|0|keine?r?|none|voll|full)$/.test(yes)) return null;
  return PROOFS.student.test(yes) ? "student" : PROOFS.unemployed.test(yes) ? "unemployed" : "other";
}
/** The names in one cell: "Swimming, Football" are two. */
export const listIn = (cell: string): string[] => [...new Set(cell.split(/[,;/|\n]+/).map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x !== ""))];
