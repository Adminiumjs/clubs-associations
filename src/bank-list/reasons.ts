/** Why a debit came back: the codes of the German banks' Annex 3, version 26.11, chapters 2.2.3.10.3 and 7.1.8.5. */

/** What the club can do next. */
export type NextStep =
  /** no money that day: a new notice and another attempt */
  | "again"
  /** the account or the mandate is no good: the mandate ends, the payer transfers or gives a new account */
  | "new-mandate"
  /** the account holder has died: no mail, no debit; a person looks */
  | "stop"
  /** the bank gives no reason, which is usual for lack of money too: ask the payer before trying again */
  | "ask"
  /** a fault in the file or between the banks: look at the file or call the bank */
  | "look";

export interface Reason {
  code: string;
  /** a key for the words on the screen */
  meaning:
    | "no-money"
    | "account-wrong"
    | "account-closed"
    | "account-blocked"
    | "not-allowed"
    | "no-mandate"
    | "mandate-data"
    | "objected"
    | "refused-by-payer"
    | "died"
    | "not-said"
    | "sent-twice"
    | "bank-unknown"
    | "technical"
    | "legal"
    | "unknown";
  next: NextStep;
}

const LIST: [string, Reason["meaning"], NextStep][] = [
  ["AM04", "no-money", "again"],
  ["AC01", "account-wrong", "new-mandate"],
  ["AC04", "account-closed", "new-mandate"],
  ["AC06", "account-blocked", "new-mandate"],
  ["AC13", "not-allowed", "look"],
  ["AG01", "not-allowed", "new-mandate"],
  ["MD01", "no-mandate", "new-mandate"],
  ["MD02", "mandate-data", "look"],
  ["MD06", "objected", "new-mandate"],
  ["MD07", "died", "stop"],
  ["MS02", "refused-by-payer", "new-mandate"],
  ["MS03", "not-said", "ask"],
  ["SL01", "refused-by-payer", "new-mandate"],
  ["AM05", "sent-twice", "look"],
  ["RC01", "bank-unknown", "look"],
  ["DNOR", "bank-unknown", "new-mandate"],
  ["CNOR", "bank-unknown", "look"],
  ["AG02", "technical", "look"],
  ["AM01", "technical", "look"],
  ["AM02", "technical", "look"],
  ["AM09", "technical", "look"],
  ["AM10", "technical", "look"],
  ["AM23", "not-said", "ask"],
  ["BE01", "account-wrong", "new-mandate"],
  ["BE04", "technical", "look"],
  ["BE05", "technical", "look"],
  ["DT01", "technical", "look"],
  ["ED05", "technical", "look"],
  ["FF01", "technical", "look"],
  ["TM01", "technical", "look"],
  ["RR01", "legal", "look"],
  ["RR02", "legal", "look"],
  ["RR03", "legal", "look"],
  ["RR04", "legal", "look"],
];
const BY_CODE = new Map(LIST.map(([code, meaning, next]) => [code, { code, meaning, next }]));

/** Explains a code; an unknown one, or none, means a person has to look or ask. */
export function reasonOf(code: string | null): Reason {
  if (code === null) return { code: "", meaning: "not-said", next: "ask" };
  return BY_CODE.get(code.toUpperCase()) ?? { code: plainCode(code), meaning: "unknown", next: "look" };
}
const plainCode = (code: string): string => code.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toUpperCase();

const CODES = new RegExp(`(?<![A-Za-z0-9])(${LIST.map(([code]) => code).join("|")})(?![A-Za-z0-9])`);

/** The three digits German banks add to the kind of booking ("NRTI+109++906"). */
const EXTENSIONS: Record<string, string> = {
  901: "AC01",
  902: "AC04",
  903: "AC06",
  904: "AG01",
  905: "AG02",
  906: "AM04",
  907: "AM05",
  908: "BE04",
  909: "MD01",
  910: "MD02",
  911: "FF01",
  912: "MD06",
  913: "MD07",
  914: "MS03",
  915: "RC01",
  916: "TM01",
};
export const reasonOfExtension = (digits: string): string | null => EXTENSIONS[digits] ?? null;

const WORDS: [RegExp, string][] = [
  [/mangels\s*deckung|deckung\s*fehlt|insufficient ?funds/i, "AM04"],
  [/konto\s*(ist\s*)?(aufgel(ö|oe)st|erloschen)|closed ?account/i, "AC04"],
  [/konto\s*(ist\s*)?gesperrt|blocked ?account/i, "AC06"],
  [/iban\s*(ist\s*)?(fehlerhaft|ung(ü|ue)ltig|falsch)|kontonummer\s*(fehlerhaft|falsch|ung)/i, "AC01"],
  [/kontoinhaber\s*(ist\s*)?verstorben|deceased/i, "MD07"],
  [/widerspruch|refund ?request/i, "MD06"],
  [/kein\s*g(ü|ue)ltiges\s*mandat|no ?mandate/i, "MD01"],
  [/mandatsdaten/i, "MD02"],
  [/zahlungsart/i, "AG01"],
  [/doppeleinreichung/i, "AM05"],
  [/sonstige\s*gr(ü|ue)nde/i, "MS03"],
];

/** Finds the reason in a bank's text: the code itself, or its usual German words. */
export function reasonIn(text: string): string | null {
  const code = CODES.exec(text)?.[1];
  if (code !== undefined) return code;
  return WORDS.find(([words]) => words.test(text))?.[1] ?? null;
}
