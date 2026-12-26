/** What single cells say, in the eight languages of the app: days in the ways lists write them, sums, numbers, who is meant. A cell that says nothing clear is null. */
import { moneyIn } from "../../../bank-list/csv.ts";
import { isDay } from "../../../sepa/days.ts";
import { bareWords, western, yesNo } from "./fields.ts";

const two = (n: number | string): string => String(n).padStart(2, "0");
const HAN = /\p{Script=Han}/u;
const words = (text: string): RegExp => new RegExp(`^(${text})$`);

/** A cell that only says that nobody knows: as good as an empty one. */
const NOBODY_KNOWS = words("k a|n a|keine angabe|unbekannt|unknown|not known|ukendt|oplyses ikke|inconnue?|non renseigne|neznam[ey]|neznamo|neuvedeno|غير معروف|غير معروفة|غير محدد|未知|不详|不詳|不明|暂无|暫無|未填|待补|待補");
const NONE = words("keine?r?|none|nil|nichts|aucune?|ingen|intet|zadn[yae]|nic|لا يوجد|لا شيء|بدون|无|無|没有|沒有");
export const saysNothing = (cell: string): boolean => /^[-–—―/.]*$/.test(cell.trim()) || NOBODY_KNOWS.test(bareWords(cell));
export const saysNone = (cell: string): boolean => NONE.test(bareWords(cell));

/** Days as a spreadsheet counts them when a date is saved as a number: 1 January 1950 to 2100. */
const SERIAL = { from: 18_264, to: 73_051 };
const serialDay = (n: number): string => new Date(Date.UTC(1899, 11, 30) + n * 86_400_000).toISOString().slice(0, 10);
/** Each month by its names, short ones too. "juillet" before "juin" and "červenec" before "červen": they start alike. */
const MONTHS: readonly (readonly [number, string])[] = [
  [1, "jan|led|يناير|كانون الثاني"], [2, "feb|fev|uno|فبراير|شباط"], [3, "mar|mrz|maer|bre|مارس|اذار"], [4, "apr|avr|dub|ابريل|نيسان"], [5, "may|mai|maj|kve|مايو|ماي|ايار"],
  [7, "jul|juil|cervenec|cervence|cvc|يوليو|يوليه|تموز"], [6, "jun|juin|cerven|cervna|cvn|يونيو|يونيه|حزيران"], [8, "aug|aou|srp|اغسطس|اب"], [9, "sep|zar|سبتمبر|ايلول"], [10, "oct|okt|rij|اكتوبر|تشرين الاول"], [11, "nov|lis|نوفمبر|تشرين الثاني"], [12, "dec|dez|pro|ديسمبر|كانون الاول"],
];
const monthNamed = (word: string): number => MONTHS.find(([, names]) => names.split("|").some((name) => (HAN.test(name) || name.length < 3 ? bareWords(word) === name : bareWords(word).startsWith(name))))?.[0] ?? 0;

/** `any`: "3/4/2015" can be read both ways, and nothing says which. `month`: a month of a year, and no day. */
export type DayRead = { day: string } | { month: string } | { year: number } | { fault: "day" | "any" };
/** How a list writes its days. `monthFirst` null: nobody knows which figure is the month. `republic`: years are counted from 1912, as on Taiwan. */
export interface DayWays { monthFirst: boolean | null; republic?: boolean }
/**
 * "31.12.2015", "31/12/15", "2015-12-31", "12/31/2015", "31. Dezember 2015", "31122015", "2015年12月31日", "104/12/31", "٣١/١٢/٢٠١٥", or a month
 * or a year alone. Two figures for the year are the last such year that is not after `latest`.
 */
export function readDay(cell: string, { monthFirst, republic = false }: DayWays, latest: number): DayRead {
  let text = western(cell).trim().replace(/[ T]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?Z?$/, "").replace(/^(seit|since|depuis|siden|od|منذ)\s+(?=.*\d)/i, "").replace(/\s*(م|ميلادي|ميلادية|出生|生)$/, "");
  const fault = { fault: "day" } as const;
  const known = (y: number): boolean => y >= 1880 && y <= 2200;
  const whole = (year: string, month: number | string, day: number | string): DayRead => {
    let y = Number(year);
    if (year.length <= 2) y += latest - (latest % 100) - ((latest % 100) < y ? 100 : 0);
    const made = `${String(y).padStart(4, "0")}-${two(month)}-${two(day)}`;
    return isDay(made) && known(y) ? { day: made } : fault;
  };
  const monthOf = (year: string | number, month: number | string): DayRead => (Number(month) >= 1 && Number(month) <= 12 && known(Number(year)) ? { month: `${String(year)}-${two(month)}` } : fault);
  // Of Taiwan: the year 104 is 2015. Said with the name of the era, or known from the rest of the list.
  const era = /^(?:中[華华])?民[國国]\s*(\d{1,3})\s*(?:年|[-/.])\s*(.*)$/.exec(text);
  if (era) text = `${String(Number(era[1]) + 1911)}年${era[2]!.replace(/^(\d{1,2})[-/.](\d{1,2})$/, "$1月$2日")}`;
  const counted = /^(\d{2,3})\s*([-/.])\s*(\d{1,2})\s*\2\s*(\d{1,2})$/.exec(text) ?? /^(\d{3})()(\d\d)(\d\d)$/.exec(text);
  if (counted && (counted[1]!.length === 3 || republic)) {
    const day = whole(String(Number(counted[1]) + 1911), counted[3]!, counted[4]!);
    // "1122001" may still be the first of December: a spreadsheet took the zero away.
    if ("day" in day || counted[2] !== "") return day;
  }
  const signs = /^(\d{4})\s*年\s*(?:(\d{1,2})\s*月\s*(?:(\d{1,2})\s*[日号號]?)?)?$/.exec(text);
  if (signs) return signs[3] !== undefined ? whole(signs[1]!, signs[2]!, signs[3]) : signs[2] !== undefined ? monthOf(signs[1]!, signs[2]) : known(Number(signs[1])) ? { year: Number(signs[1]) } : fault;
  const iso = /^(\d{4})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{1,2})\.?$/.exec(text);
  if (iso) return whole(iso[1]!, iso[2]!, iso[3]!);
  const dotted = /^(\d{1,2})\s*([./-])\s*(\d{1,2})\s*\2\s*(\d{4}|\d{2})$/.exec(text);
  if (dotted) {
    const [, a, sign, b, year] = dotted as unknown as [string, string, string, string, string];
    if (sign !== "/" || Number(a) > 12) return whole(year, b, a);
    if (Number(b) > 12) return whole(year, a, b);
    if (monthFirst === null && Number(a) !== Number(b)) return { fault: "any" };
    return monthFirst === true ? whole(year, a, b) : whole(year, b, a);
  }
  // "3. maj 2015", "1er février 2015", "31 ديسمبر 2015", "03-Dec-15".
  const written = /^(\d{1,2})(?:er|st|nd|rd|th|[.\-/])?\s*(?:de |of )?\s*(\p{L}[\p{L}\p{M}]*(?: \p{L}[\p{L}\p{M}]*)?)[.,]*[\s\-/]+(\d{4}|\d{2})\.?$/iu.exec(text);
  if (written && monthNamed(written[2]!) > 0) return whole(written[3]!, monthNamed(written[2]!), written[1]!);
  const english = /^(\p{L}+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/u.exec(text);
  if (english && monthNamed(english[1]!) > 0) return whole(english[3]!, monthNamed(english[1]!), english[2]!);
  const months = /^(?:(\d{1,2})\s*[-/.]\s*(\d{4})|(\d{4})\s*[-/.]\s*(\d{1,2}))$/.exec(text);
  if (months) return monthOf((months[2] ?? months[3])!, (months[1] ?? months[4])!);
  const named = /^(\p{L}[\p{L}\p{M}]*(?: \p{L}[\p{L}\p{M}]*)?)\.?\s+(\d{4})$/u.exec(text);
  if (named && monthNamed(named[1]!) > 0) return monthOf(named[2]!, monthNamed(named[1]!));
  if (/^(18[89]\d|19\d\d|20\d\d)$/.test(text)) return { year: Number(text) };
  if (/^\d{5}$/.test(text) && Number(text) >= SERIAL.from && Number(text) <= SERIAL.to) return { day: serialDay(Number(text)) };
  // Eight figures in a row: only one of both ways gives a day. A spreadsheet takes the first zero away.
  const close = /^(\d{1,2})(\d\d)(\d{4})$/.exec(text);
  const far = /^(\d{4})(\d\d)(\d\d)$/.exec(text);
  const read = far ? whole(far[1]!, far[2]!, far[3]!) : fault;
  return "day" in read ? read : close ? whole(close[3]!, close[2]!, close[1]!) : fault;
}
/** Whether a list writes the month first, from every "a/b/year" in it. Null: some of them could be read both ways, and nothing decides. */
export function monthComesFirst(cells: readonly string[]): boolean | null {
  let open = false;
  let [first, second] = [0, 0];
  for (const cell of cells) {
    const found = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/.exec(western(cell));
    if (!found) continue;
    if (Number(found[2]) > 12) first += 1;
    else if (Number(found[1]) > 12) second += 1;
    else if (found[1] !== found[2]) open = true;
  }
  if (first !== second) return first > second;
  return open ? null : false;
}
/** Whether a list counts its years from 1912: a year of three figures says so for the ones of two, "98/5/1". */
export const countsFrom1912 = (cells: readonly string[]): boolean => cells.some((cell) => /^\s*(民[國国]|中[華华]民[國国]|1\d\d\s*[-/.年]\s*\d{1,2}\s*[-/.月]\s*\d{1,2}\D?$)/.test(western(cell)));

/** Marks of money, longest first, and the currencies each can stand for. */
const MARKS: readonly (readonly [RegExp, readonly string[]])[] = ([
  ["eur|euros?|€", "EUR"], ["kč|kc|czk|korun", "CZK"], ["dkk", "DKK"], ["nok", "NOK"], ["sek", "SEK"], ["kr\\.?|kroner", "DKK NOK SEK ISK"], ["gbp|£", "GBP"], ["chf|sfr\\.?|fr\\.?", "CHF"],
  ["nt\\$|ntd|twd|新台[幣币]|臺幣|台[幣币]", "TWD"], ["hk\\$|hkd", "HKD"], ["us\\$|usd", "USD"], ["\\$", "USD TWD HKD CAD AUD NZD SGD MXN"], ["cny|rmb|人民[币幣]", "CNY"], ["¥", "CNY JPY"], ["元整?|圆|圓|块|塊", "CNY TWD HKD"],
  ["ج\\.?\\s?م\\.?|جنيهات|جنيها?ً?|جنيه مصري|egp|l\\.?e\\.?", "EGP"], ["ر\\.?\\s?س\\.?|ريال|sar", "SAR QAR OMR YER"], ["د\\.?\\s?إ\\.?|درهم|aed", "AED MAD"], ["دينار|kwd|bhd|jod", "KWD BHD JOD TND DZD IQD LYD"], ["zł|pln", "PLN"], ["ft|huf", "HUF"],
] as const).map(([mark, codes]) => [new RegExp(`^(?:${mark})(?![\\p{L}])|(?<![\\p{L}])(?:${mark})$`, "iu"), codes.split(" ")] as const);
/** Said behind a sum for a whole year: the fee is one. "10 € im Monat" is left as it is, and then no sum. */
const A_YEAR = /\s*(\/|\s(pro|im|per|a|par|om|za)\s)\s*(jahr|year|an|år|aar|rok|年|سنة|السنة)$|\s*(jährlich|yearly|annually|årligt|par an|ročně|سنويا|سنويًا)$/iu;
const FREE = words("frei|beitragsfrei|befreit|beitragsbefreit|entfaellt|kostenlos|free|exempt|waived|gratuite?|exoneree?|dispensee?|offerte?|gratis|kontingentfri|fritaget|zdarma|osvobozena?|osvobozeno|مجاني|مجانا|معفي|معفى|معفاة|معفي من الاشتراك|免费|免費|免缴|免繳|免交|全免|免");
/** "12.375": three figures behind one mark, which can be thousands or a share somebody worked out. */
const THREE = /^[^\d.,]*[1-9]\d{0,2}([.,])\d{3}[^\d.,]*$/;
/**
 * Whether a mark with three figures behind it groups thousands on this list: a sum with one or two figures behind its last mark, or
 * with two marks, says so for all. Null: some can be read both ways, and nothing decides.
 */
export function thousandsIn(cells: readonly string[]): boolean | null {
  const all = cells.map((cell) => western(cell).trim());
  const open = new Set(all.flatMap((cell) => THREE.exec(cell)?.[1] ?? []));
  if (open.size === 0) return true;
  const point = new Set(all.flatMap((cell) => /([.,])\d{1,2}(?!\d)[^\d.,]*$/.exec(cell)?.[1] ?? []));
  for (const cell of all) for (const [, mark] of cell.matchAll(/(?<=\d)([.,])\d{3}(?=[.,]\d)/g)) point.add(mark === "." ? "," : ".");
  if (open.size !== 1 || point.size !== 1) return null;
  return [...open][0] !== [...point][0];
}
export const isThree = (cell: string): boolean => THREE.test(western(cell).trim());
/** A sum in cents, and the currencies its mark can stand for; null where it has none. "free" is nothing to pay; a word is no sum. */
export function readMoney(cell: string, thousands = true): { cents: number; marks: readonly string[] | null } | null {
  const said = bareWords(cell);
  if (FREE.test(said) || NONE.test(said)) return { cents: 0, marks: null };
  // The Arabic mark for thousands stays a comma, the one for cents a point.
  let text = western(cell).trim().replace(A_YEAR, "");
  let marks: readonly string[] | null = null;
  for (let more = true; more; ) {
    const before = text;
    const sign = /^[-−–](?=\D)/.exec(text)?.[0] ?? "";
    let bare = text.slice(sign.length).trim();
    for (const [mark, codes] of MARKS) {
      const less = bare.replace(mark, "").trim();
      if (less !== bare && less !== "") {
        marks ??= codes;
        bare = less;
        break;
      }
    }
    text = `${sign === "" ? "" : "-"}${bare.replace(/(?<=\d)\s*[,.][-–—]+$/, "")}`;
    more = text !== before;
  }
  text = text.replace(/^-\s+/, "-");
  // A share of a sum with a third figure behind the point: to the nearest cent.
  const share = thousands ? null : /^(-?)(\d{1,3})[.,](\d{3})$/.exec(text);
  const cents = share === null ? moneyIn(text) : Math.round(Number(`${share[1]!}${share[2]!}.${share[3]!}`) * 100);
  return cents === null ? null : { cents, marks };
}
export const readSum = (cell: string): number | null => readMoney(cell)?.cents ?? null;

/** "0012", "12", "M-0012", "第12号", "Nr. 12" or "12.0" (as a spreadsheet writes it): 12. */
export function readNumber(cell: string): number | null {
  const found = /^(?:第|(?:n°|№|č\.|#)|\p{L}{1,8}\.?)?\s*[-./]?\s*0*(\d{1,9})(?:[.,]0+)?\s*[号號]?$/u.exec(western(cell).replace(/^n[°º]/i, "").trim());
  const n = found ? Number(found[1]) : 0;
  return n >= 1 && n <= 999_999_999 ? n : null;
}

export type Gender = "female" | "male" | "diverse" | "no_answer";
const GENDERS: readonly (readonly [Gender, RegExp])[] = [
  ["female", words("w|f|weibl|weiblich|frau|fraeulein|maedchen|female|ms|mrs|miss|woman|girl|k|kvinde|kvindelig|pige|fru|frk|femme|feminin|mme|mlle|madame|mademoiselle|fille|z|zena|zensk[ey]|pani|slecna|divka|holka|انثي|انثى|امراة|سيدة|السيدة|الانسة|بنت|女|女性|女士|小姐|女孩|女生")],
  ["male", words("m|maennl|maennlich|herrn?|junge|male|mr|man|boy|mand|mandlig|dreng|hr|homme|h|masculin|monsieur|garcon|muz|muzsk[ey]|pan|chlapec|kluk|ذكر|رجل|سيد|السيد|ولد|男|男性|先生|男孩|男生")],
  ["diverse", words("d|x|divers|diverse|other|nonbinary|non binary|andet|ikke binaer|autre|non binaire|jine|jina|nebinarni|اخر|其他|其它")],
];
export const readGender = (cell: string): Gender | null => GENDERS.find(([, said]) => said.test(bareWords(cell)))?.[0] ?? null;

/** Names no language of the app gives its country, and the letters on a car's plate. */
const ALSO: Record<string, string> = {
  DE: "d|ger|brd|bundesrepublik deutschland", AT: "a", CH: "schweiz ch", FR: "f", NL: "holland|the netherlands", BE: "b", LU: "l", DK: "danmark", CZ: "cr|ceska republika|czech republic|tschechische republik|republique tcheque|den tjekkiske republik",
  IT: "i|italia", ES: "e|espana", PT: "p", IE: "irl|ireland", GB: "uk|gb|england|great britain|grossbritannien|angleterre|storbritannien|velka britanie|anglie|انجلترا|بريطانيا|英国|英國", US: "usa|vereinigte staaten von amerika|امريكا|美国|美國", SE: "s", NO: "n", FI: "fin", PL: "polska", HU: "h|magyarorszag", SI: "slo", HR: "hrvatska", CN: "prc|中国大陆|中國大陸", TW: "roc|台灣|臺灣|台湾", EG: "جمهورية مصر العربية|مصر",
};
const NO_COUNTRY = new Set(["EU", "EZ", "UN", "QO", "ZZ", "XA", "XB"]);
let countries: { named: Map<string, string>; codes: Set<string> } | null = null;
/** Every country by its name in the eight languages: the browser knows them. */
function countryNames(): { named: Map<string, string>; codes: Set<string> } {
  if (countries !== null) return countries;
  const named = new Map<string, string>();
  for (const locale of ["en", "de", "da", "fr", "cs", "ar", "zh-CN", "zh-TW"]) {
    const names = new Intl.DisplayNames(locale, { type: "region", fallback: "none" });
    for (let at = 0; at < 676; at += 1) {
      const code = String.fromCharCode(65 + Math.floor(at / 26), 65 + (at % 26));
      const name = NO_COUNTRY.has(code) ? undefined : names.of(code);
      // An old code ("DD") has the name of the country it went into.
      if (name !== undefined && new Intl.Locale(`und-${code}`).maximize().region === code) named.set(bareWords(name), code);
    }
  }
  const codes = new Set(named.values());
  for (const [code, names] of Object.entries(ALSO)) for (const name of names.split("|")) named.set(bareWords(name), code);
  return (countries = { named, codes });
}
export function readCountry(cell: string): string | null {
  const text = cell.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(text) && text !== "UK" && countryNames().codes.has(text)) return text;
  return countryNames().named.get(bareWords(cell)) ?? null;
}
export const isMail = (cell: string): boolean => cell.length <= 254 && /^[^\s@,;<>()"']+@[^\s@,;<>()"']+\.[^\s@.,;<>()"']{2,}$/.test(cell);
/** A phone keeps its plus and loses what is no part of one. */
export const readPhone = (cell: string): string => western(cell).replace(/[^\d+()/\-. ]/g, "").replace(/\s+/g, " ").trim().slice(0, 32);
/** "50667 Köln", "D-50667 Köln", "602 00 Brno", "10617 台北市": the postcode and the town. */
export function splitPlace(cell: string): { zip: string; town: string } {
  const found = /^((?:[A-Z]{1,2}[- ])?\d{2,6}(?: \d{2,3})?)[\s,،，]*(\D.*)$/iu.exec(western(cell).trim());
  return found ? { zip: found[1]!, town: found[2]!.trim() } : { zip: "", town: cell.trim() };
}

/** Chinese last names of two signs; all the others have one. */
const TWO_SIGNS = /^(欧阳|歐陽|司马|司馬|上官|诸葛|諸葛|东方|東方|皇甫|尉迟|尉遲|公孙|公孫|慕容|令狐|夏侯|司徒|轩辕|軒轅|端木|南宫|南宮|长孙|長孫|宇文|钟离|鍾離|司空|百里|呼延|东郭|東郭|西门|西門|独孤|獨孤|拓跋|赫连|赫連)/;
/** Four signs in a row and no last name of two: a married name in front, or a first name of three. Nobody can see which. */
export const mayBeCutTwice = (cell: string): boolean => /^\p{Script=Han}{4}$/u.test(cell.trim()) && !TWO_SIGNS.test(cell.trim());
/** What a name is found by, whoever wrote its spaces and in whichever order. */
export const nameKey = (text: string): string => { const key = bareWords(text); return /^[\p{Script=Han} ]+$/u.test(key) ? key.replaceAll(" ", "") : key; };
export interface NameWays { /** The heading says "Nachname, Vorname". */ lastFirst?: boolean; /** Signs of the last name in a Chinese name of four. */ signs?: 1 | 2 }
/** "Brandt, Mila", "Mila Brandt", "DUPONT Marie" and "陈伟", where the last name comes first. A name of one word is a last name. */
export function splitName(cell: string, { lastFirst = false, signs = 1 }: NameWays = {}): { first: string; last: string } {
  const text = cell.replace(/\s+/g, " ").trim();
  const comma = text.search(/[,،，、]/);
  if (comma > 0) return { first: text.slice(comma + 1).trim(), last: text.slice(0, comma).trim() };
  if (/^[\p{Script=Han} ]+$/u.test(text)) {
    const parts = text.split(" ");
    if (parts.length > 1) {
      // "小明 王" is written the western way round; "王 小明" and "欧阳 娜娜" are not.
      const turned = parts.length === 2 && parts[0]!.length > 1 && parts[1]!.length === 1 && !TWO_SIGNS.test(parts[0]!);
      return turned ? { first: parts[0]!, last: parts[1]! } : { first: parts.slice(1).join(""), last: parts[0]! };
    }
    // Five signs and more are a club or a company.
    if (text.length < 2 || text.length > 4) return { first: "", last: text };
    const at = text.length > 2 && TWO_SIGNS.test(text) ? 2 : text.length === 4 ? signs : 1;
    return { first: text.slice(at), last: text.slice(0, at) };
  }
  // "阿迪力·买买提": the father's name stands behind the point, and there is no last name to put first.
  if (/^\p{Script=Han}+[·•・‧]/u.test(text)) return { first: "", last: text };
  // "عبد الرحمن", "ابو بكر", "نور الدين" are one word each.
  const parts: string[] = [];
  let holds = false;
  for (const word of text.split(" ")) {
    const bare = bareWords(word);
    if (parts.length > 0 && (holds || /^(الدين|الله)$/.test(bare))) parts.push(`${parts.pop()!} ${word}`);
    else parts.push(word);
    holds = /^(عبد|ابو|ابي|ام|بن|ابن|بنت|ال)$/.test(bare);
  }
  if (parts.length === 1) return { first: "", last: parts[0]! };
  const PARTICLE = /^(von|vom|van|de|den|der|del|della|di|da|zu|zur|ter|la|le|el|al|bin|ben|dos|af|du|des|d)$/i;
  const loud = (word: string) => word.length > 1 && /\p{Lu}/u.test(word) && word === word.toUpperCase();
  const shouted = parts.filter(loud);
  // Where some words are all in capitals, those are the last name, wherever they stand.
  if (shouted.length > 0 && shouted.length < parts.length && (loud(parts[0]!) || loud(parts.at(-1)!))) {
    const front = loud(parts[0]!);
    let at = front ? parts.findIndex((w) => !loud(w)) : parts.findIndex(loud);
    if (!front) while (at > 1 && PARTICLE.test(parts[at - 1]!)) at -= 1;
    if (at > 0) return front ? { first: parts.slice(at).join(" "), last: parts.slice(0, at).join(" ") } : { first: parts.slice(0, at).join(" "), last: parts.slice(at).join(" ") };
  }
  if (lastFirst) {
    let at = 0;
    while (at < parts.length - 2 && PARTICLE.test(parts[at]!)) at += 1;
    return { first: parts.slice(at + 1).join(" "), last: parts.slice(0, at + 1).join(" ") };
  }
  // "von", "de", "van der" belong to the last name.
  let at = parts.length - 1;
  while (at > 1 && PARTICLE.test(parts[at - 1]!)) at -= 1;
  return { first: parts.slice(0, at).join(" "), last: parts.slice(at).join(" ") };
}
const SELF = words("selbst|self|selber|eigen|own|zahler|payer|selbstzahler|selv|betaler selv|lui meme|elle meme|soi meme|adherent|sama?|plati sama?|sam sebe|نفسه|نفسها|بنفسه|بنفسها|العضو نفسه|العضو|本人|自己|自付|自缴|自繳|会员本人|會員本人");
/** The member pays for themselves. */
export const paysAlone = (cell: string): boolean => SELF.test(bareWords(cell));

const PROOFS = {
  student: /schuel|schul|student|studi|azubi|auszub|lehrling|trainee|apprentic|pupil|\bfsj\b|\bbfd\b|\bfoej\b|freiwillig|\belev|etudi|eleve|lyceen|collegien|apprenti|studerende|laerling|lærling|\bzak\b|\bzakyne\b|\bucen|\bucnice|طالب|تلميذ|متدرب|学生|學生|学徒|學徒|在读|在學/,
  unemployed: /arbeitslos|arbeitssuch|ohne arbeit|buergergeld|\balg\b|hartz|unemploy|without work|out of work|jobseek|chom|demandeur d emploi|sans emploi|\bledig|arbejdsl|nezamestnan|بلا عمل|عاطل|باحث عن عمل|باحثة عن عمل|失业|失業|待业|待業|下岗|下崗/,
};
export type ProofWhat = "student" | "unemployed" | "other";
/** What a lower fee is given for. Anything the app has no word for is "other", and the word itself is not kept. */
export function readProof(cell: string): ProofWhat | null {
  if (yesNo(cell) === false || saysNothing(cell) || saysNone(cell) || /^(voll|vollzahler|full|full price|plein tarif|fuld|plna|plny|normal)$/.test(bareWords(cell))) return null;
  const said = bareWords(cell);
  return PROOFS.student.test(said) ? "student" : PROOFS.unemployed.test(said) ? "unemployed" : "other";
}
/** Somebody who was a member: no kind of one. */
const GONE = words("ausgetreten|ausgeschieden|verstorben|geloescht|ehemalig|ehemaliges mitglied|former|former member|deceased|resigned|udmeldt|afdoed|død|tidligere medlem|demissionnaire|radiee?|decedee?|ancien membre|ancien adherent|vystoupila?|zemrela?|byval[ya] clen(ka)?|clenstvi ukonceno|منسحب|منسحبة|متوفي|متوفى|متوفاة|عضو سابق|退会|退會|已退会|已退會|去世|已故");
export const wasMember = (cell: string): boolean => GONE.test(bareWords(cell));
/** The names in one cell: "Swimming, Football" are two. */
export const listIn = (cell: string): string[] => [...new Set(cell.split(/[,;/|\n،؛、，；]+/).map((x) => x.replace(/\s+/g, " ").trim()).filter((x) => x !== ""))];
