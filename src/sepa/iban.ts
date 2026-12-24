/** Checks for account numbers (IBAN) and creditor numbers. All of them work on text a person typed or a file brought. */

/**
 * The countries whose accounts are debited: the EU, Iceland, Liechtenstein and Norway. Elsewhere in SEPA (Switzerland,
 * the United Kingdom, the small states and others) the payer's address becomes compulsory, so those payers transfer.
 * Behind each country: the pattern of its account numbers after the four first characters, from the IBAN registry.
 */
const DEBITED: Record<string, RegExp> = {
  AT: /^\d{16}$/,
  BE: /^\d{12}$/,
  BG: /^[A-Z]{4}\d{6}[A-Z0-9]{8}$/,
  CY: /^\d{8}[A-Z0-9]{16}$/,
  CZ: /^\d{20}$/,
  DE: /^\d{18}$/,
  DK: /^\d{14}$/,
  EE: /^\d{16}$/,
  ES: /^\d{20}$/,
  FI: /^\d{14}$/,
  FR: /^\d{10}[A-Z0-9]{11}\d{2}$/,
  GR: /^\d{7}[A-Z0-9]{16}$/,
  HR: /^\d{17}$/,
  HU: /^\d{24}$/,
  IE: /^[A-Z]{4}\d{14}$/,
  IS: /^\d{22}$/,
  IT: /^[A-Z]\d{10}[A-Z0-9]{12}$/,
  LI: /^\d{5}[A-Z0-9]{12}$/,
  LT: /^\d{16}$/,
  LU: /^\d{3}[A-Z0-9]{13}$/,
  LV: /^[A-Z]{4}[A-Z0-9]{13}$/,
  MT: /^[A-Z]{4}\d{5}[A-Z0-9]{18}$/,
  NL: /^[A-Z]{4}\d{10}$/,
  NO: /^\d{11}$/,
  PL: /^\d{24}$/,
  PT: /^\d{21}$/,
  RO: /^[A-Z]{4}[A-Z0-9]{16}$/,
  SE: /^\d{20}$/,
  SI: /^\d{15}$/,
  SK: /^\d{20}$/,
};

export const DEBITED_COUNTRIES: readonly string[] = Object.keys(DEBITED);

/** The rest of a number divided by 97, letters counted as A = 10 to Z = 35. */
export function rest97(text: string): number {
  let rest = 0;
  for (const letter of text) {
    const value = Number.parseInt(letter, 36);
    rest = (rest * (value > 9 ? 100 : 10) + value) % 97;
  }
  return rest;
}

/** What a person typed, without spaces (also the narrow ones a web page brings) and in capitals. */
export const bare = (text: string): string => text.normalize("NFKC").replace(/[\s\u200B-\u200F\u2060\uFEFF]/g, "").toUpperCase();

export type IbanFault =
  /** nothing was typed */
  | "empty"
  /** letters or signs an account number never has, or no country in front */
  | "letters"
  /** too short, too long or built differently from that country's numbers */
  | "shape"
  /** the check digits don't fit: a typing mistake */
  | "digits"
  /** a real account number, but of a country that isn't debited: the payer transfers */
  | "country";

export type IbanCheck =
  | { ok: true; iban: string; country: string; last4: string }
  | { ok: false; fault: IbanFault; country: string | null };

/** Checks an account that is to be debited, or the club's own. */
export function checkIban(typed: string): IbanCheck {
  const iban = typed.length > 200 ? "" : bare(typed);
  if (iban === "") return { ok: false, fault: typed.trim() === "" ? "empty" : "shape", country: null };
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]*$/.test(iban)) return { ok: false, fault: "letters", country: null };
  const country = iban.slice(0, 2);
  const shape = Object.hasOwn(DEBITED, country) ? DEBITED[country] : undefined;
  if (shape ? !shape.test(iban.slice(4)) : iban.length < 15 || iban.length > 34) return { ok: false, fault: "shape", country };
  // 00, 01 and 99 pass the division but are never given out.
  const digits = Number(iban.slice(2, 4));
  if (digits < 2 || digits > 98 || rest97(iban.slice(4) + iban.slice(0, 4)) !== 1) return { ok: false, fault: "digits", country };
  if (!shape) return { ok: false, fault: "country", country };
  return { ok: true, iban, country, last4: iban.slice(-4) };
}

/** An account number of any country, for the other side of a booking. Null when it isn't one. */
export function anyIban(text: string): string | null {
  const found = checkIban(text);
  if (found.ok) return found.iban;
  return found.fault === "country" ? bare(text) : null;
}

/** "DE89 3704 0044 0532 0130 00", for reading. */
export const inFours = (iban: string): string => bare(iban).replace(/(.{4})(?=.)/g, "$1 ");

export type CreditorFault = "empty" | "letters" | "shape" | "digits";
export type CreditorCheck = { ok: true; id: string } | { ok: false; fault: CreditorFault };

/**
 * The number a club gets from its central bank before it may debit anybody. Places 5 to 7 are the holder's own and stand
 * outside the check digits. A German one has 18 characters.
 */
export function checkCreditorId(typed: string): CreditorCheck {
  const id = typed.length > 200 ? "" : bare(typed);
  if (id === "") return { ok: false, fault: typed.trim() === "" ? "empty" : "shape" };
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]*$/.test(id)) return { ok: false, fault: "letters" };
  if (id.startsWith("DE") ? !/^DE\d{2}[A-Z0-9]{3}\d{11}$/.test(id) : id.length < 8 || id.length > 35) return { ok: false, fault: "shape" };
  const digits = Number(id.slice(2, 4));
  if (digits < 2 || digits > 98 || rest97(id.slice(7) + id.slice(0, 4)) !== 1) return { ok: false, fault: "digits" };
  return { ok: true, id };
}
