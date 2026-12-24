/**
 * The letters a bank file may hold. References: a to z, A to Z, 0 to 9 and / - ? : ( ) . , ' + and space. Names and texts
 * also take the German letters and & * $ %. One wrong letter in a name can send the whole file back, so every other
 * letter is written in the nearest allowed way, and the person sees the change before the file is made.
 */

const ALLOWED = /^[A-Za-z0-9/\-?:().,'+ ÄÖÜäöüß&*$%]*$/;
const REFERENCE = /^[A-Za-z0-9/\-?:().,'+ ]+$/;

const spread = (from: string, to: string): [string, string][] => {
  const targets = to.split(" ");
  return [...from].map((letter, i) => [letter, targets[i]!]);
};

/** Letters that don't come apart into a plain letter and an accent. Small letters; capitals follow from them. */
const SMALL = new Map<string, string>([
  ...spread("łøæœđðþħıŋŧſĸ", "l o ae oe d d th h i n t s k"),
  // Greek, as on Greek passports, without the rules for pairs of letters
  ...spread("αβγδεζηθικλμνξοπρσςτυφχψω", "a v g d e z i th i k l m n x o p r s s t y f ch ps o"),
  // Cyrillic: Bulgarian, Ukrainian, Russian, Serbian, Macedonian
  ...spread("абвгдежзийклмнопрстуфхцчшщъыьэюя", "a b v g d e zh z i y k l m n o p r s t u f h ts ch sh sht a y y e yu ya"),
  ...spread("ґєіїёђјљњћџѓќѕў", "g ye i yi yo dj j lj nj c dz g k dz u"),
]);

const SIGNS = new Map<string, string>([
  ...spread("‘’‚‛`´′ʼ", "' ' ' ' ' ' ' '"),
  ...spread('"“”„‟«»‹›″', "' ' ' ' ' ' ' ' ' '"),
  ...spread("‐‑‒–—―−_~", "- - - - - - - - -"),
  ...spread("[]{}<>", "( ) ( ) ( )"),
  ...spread(";!|\\=·•", ", . / / - . ."),
  ["@", "(at)"],
  ["#", "Nr."],
  ["€", "EUR"],
  ["£", "GBP"],
  ["№", "Nr."],
  ["§", "Par."],
  ["°", "."],
  ["×", "x"],
  ["ẞ", "SS"],
]);

export interface Written {
  /** ready for the file */
  text: string;
  /** true when it differs from what was typed: show it */
  changed: boolean;
  /** letters there is no way to write; the person has to type the name in Latin letters */
  lost: string[];
  /** true when the end was cut off */
  cut: boolean;
}

function letter(sign: string): string | null {
  if (ALLOWED.test(sign)) return sign;
  const known = SIGNS.get(sign);
  if (known !== undefined) return known;
  if (/\p{Mark}|\p{Cf}/u.test(sign)) return "";
  if (/\s|\p{Cc}/u.test(sign)) return " ";
  const small = sign.toLowerCase();
  const mapped = SMALL.get(small);
  if (mapped !== undefined) return sign === small ? mapped : mapped.charAt(0).toUpperCase() + mapped.slice(1);
  // "é" is "e" and an accent; the accent goes. "й" and "ї" are found above before they come apart.
  const parts = [...sign.normalize("NFKD")];
  if (parts.length === 1 && parts[0] === sign) return null;
  let text = "";
  for (const part of parts) {
    const one = letter(part);
    if (one === null) return null;
    text += one;
  }
  return text;
}

/** Writes a name (70 letters) or a text for the statement (140) with allowed letters only. */
export function write(typed: string, most: 70 | 140): Written {
  const plain = typed.slice(0, 2000).normalize("NFC").replace(/\s+/g, " ").trim();
  const lost = new Set<string>();
  let text = "";
  for (const sign of plain) {
    const one = letter(sign);
    if (one === null) lost.add(sign);
    else text += one;
  }
  text = text.replace(/ {2,}/g, " ").trim();
  const cut = text.length > most;
  if (cut) text = text.slice(0, most).trimEnd();
  return { text, changed: text !== plain, lost: [...lost], cut };
}

/** True when a name or text can go into the file as it is. */
export const isWritten = (text: string, most: 70 | 140): boolean =>
  text !== "" && text.length <= most && text === text.trim() && ALLOWED.test(text);

/** True for a reference: 1 to 35 allowed letters, no slash at either end, no double slash, no space at either end. */
export const isReference = (text: string, most = 35): boolean =>
  text.length <= most && REFERENCE.test(text) && text === text.trim() && !/^\/|\/$|\/\//.test(text);

/** Two mandate references are the same when only capitals differ. Spaces count. */
export const sameReference = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
