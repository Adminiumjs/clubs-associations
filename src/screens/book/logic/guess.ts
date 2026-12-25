/** The category a line most likely belongs to, so that sorting it is one press. A guess is only ever offered, never saved by itself. */
import { idOf, str, type Row } from "../../../data/rows.ts";
import { BETWEEN, type Entry } from "./entries.ts";
import { positionOf, type BankLine } from "./missing.ts";

export type Guess = { is: "category"; id: string } | { is: "payout" } | { is: "between" } | null;
/** Words of the bank and of its customers for what they mean, and the words a category of it is called by. Small letters, no accents. */
const TOPICS: readonly { said: RegExp; called: RegExp }[] = [
  { said: /entgelt|gebuhr|kontofuhrung|abschluss|bank charge|account fee|frais|poplat|gebyr/, called: /bank|gebuhr|charge|frais|poplat|gebyr|office|buro|银行|銀行|手续费|手續費|办公|辦公|بنك|رسوم|مكتب/ },
  { said: /spende|zuwendung|gift|donation|\bdon\b|\bdar\b|gave\b/, called: /spende|gift|donation|\bdons?\b|\bdary?\b|gaver|捐|تبرع/ },
  { said: /schiedsrichter|referee|arbitr|rozhodc|dommer/, called: /schiedsrichter|referee|arbitr|rozhodc|dommer|裁判|حكام|تحكيم/ },
  { said: /halle|hall\b|pool|schwimmbad|gymnase|piscine|hala|bazen/, called: /hall|pool|\bbad\b|salle|gymnase|hal[ay]?\b|场馆|場館|场地|場地|泳池|قاع|صال|مسبح/ },
  { said: /ubungsleiter|trainer|entraineur|trener|traener/, called: /ubungsleiter|trainer|entraineur|trener|traener|教练|教練|مدرب/ },
  { said: /verband|association|federation|landessportbund|\blsb\b|svaz|forbund/, called: /verband|verbande|association|federation|svaz|forbund|协会|協會|اتحاد/ },
  { said: /stadt|gemeinde|zuschuss|grant|council|subvention|dotace|tilskud/, called: /zuschuss|grant|subvention|dotace|tilskud|补助|補助|资助|資助|منح|اعان/ },
];
const PAYOUT = /auszahlung|payout|settlement|versement|stripe|paypal|mollie|sumup|adyen/;
const BETWEEN_WORDS = /barkasse|cash ?box|bareinzahlung|cash deposit|umbuchung|ubertrag|own transfer/;
export const simple = (s: string): string => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss");
const goes = (c: Row, cents: number): boolean => c["way"] === "both" || (c["way"] === "in" ? cents > 0 : cents < 0);

export interface Known {
  categories: readonly Row[];
  dues: string | null;
  gifts: string | null;
  /** Lines sorted before, with who they were paid to or by: the same name goes where it went. */
  before: ReadonlyMap<string, string>;
  /** Lines of the bank that stand for a gift somebody noted, come or sent back. */
  given?: ReadonlySet<string>;
}
/** Where lines of each name went the last time. */
export function habits(entries: readonly Entry[], lines: ReadonlyMap<string, BankLine>): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of [...entries].sort((a, b) => a.day.localeCompare(b.day) || a.no - b.no)) {
    const name = e.bankLineId === null ? null : (lines.get(e.bankLineId)?.name ?? null);
    if (e.sorted && e.categoryId !== null && name !== null && e.correctsId === null) out.set(`${simple(name)}/${e.cents > 0 ? "in" : "out"}`, e.categoryId);
  }
  return out;
}
export function guess(e: Entry, line: BankLine | null, known: Known): Guess {
  const active = known.categories.filter((c) => c["active"] !== false && c["active"] !== 0).sort((a, b) => positionOf(a) - positionOf(b));
  const category = (id: string | null): Guess => (id !== null && active.some((c) => String(c["id"]) === id) ? { is: "category", id } : null);
  if (e.betweenKey !== null) return { is: "between" };
  if (e.from !== null) return category(e.from.link === "donation_id" || e.from.link === "donation_back_id" ? known.gifts : known.dues);
  if (e.bankLineId !== null && known.given?.has(e.bankLineId) === true) return category(known.gifts);
  const said = simple([line?.name, line?.text, line === null ? e.text : null].filter((x) => x != null).join(" "));
  if (e.cents > 0 && PAYOUT.test(said)) return { is: "payout" };
  const name = str(line?.name ?? null);
  const habit = name === null ? null : category(known.before.get(`${simple(name)}/${e.cents > 0 ? "in" : "out"}`) ?? null);
  if (habit !== null) return habit;
  if (BETWEEN_WORDS.test(said)) return { is: "between" };
  for (const { said: means, called } of TOPICS) {
    if (!means.test(said)) continue;
    // A gift that goes out again is still the gifts' own line.
    const found = active.find((c) => c["area"] !== BETWEEN && called.test(simple(str(c["name"]) ?? "")) && (goes(c, e.cents) || idOf(c["id"]) === known.gifts));
    if (found !== undefined) return { is: "category", id: String(found["id"]) };
    if (known.gifts !== null && /spende|gift/.test(said)) return category(known.gifts);
  }
  return null;
}
/** The categories worth offering first: those a sum of this kind can go to, the usual ones on top, never the moves between own accounts. */
export const offered = (categories: readonly Row[], cents: number): Row[] => {
  const some = categories.filter((c) => c["active"] !== false && c["active"] !== 0 && c["area"] !== BETWEEN);
  return [...some].sort((a, b) => Number(goes(b, cents)) - Number(goes(a, cents)) || positionOf(a) - positionOf(b));
};
/** Where the bank's and the pay service's charges go. */
export const chargesIn = (categories: readonly Row[]): string | null => idOf(categories.find((c) => c["area"] !== BETWEEN && c["way"] !== "in" && c["active"] !== false && c["active"] !== 0 && TOPICS[0]!.called.test(simple(str(c["name"]) ?? "")))?.["id"]);
